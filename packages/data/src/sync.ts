import { fromRow, PULL_ORDER, TABLES, type EntityKind } from "@a-real/domain";
import type { LocalRepository } from "./local";
import type { SyncOperation } from "./types";

/**
 * Verbindung zum Server (Supabase). Im Browser über supabase-js, in Tests nachgebildet.
 * Fehler im Netz werfen; fachliche Antworten kommen als Ergebnis.
 */
export interface Remote {
  push(orgId: string, operations: { clientOperationId: string; at: string; command: unknown }[]): Promise<{ clientOperationId: string; status: "applied" | "rejected" | "retry"; error?: string; message?: string }[]>;
  /** Zeilen einer Tabelle mit updated_at ≥ since, sortiert, ab Position offset. */
  pull(table: string, orgId: string, since: string | null, offset: number, limit: number): Promise<Record<string, unknown>[]>;
  /** Foto hochladen; «schon vorhanden» gilt als Erfolg. */
  uploadPhoto(path: string, blob: Blob): Promise<void>;
  downloadPhoto(path: string): Promise<Blob | undefined>;
}

export interface SyncState {
  phase: "idle" | "syncing" | "offline" | "error";
  /** Letzter vollständiger Abgleich (ISO). */
  lastSyncAt: string | null;
  pending: number;
  /** Vom Server abgelehnte Änderungen, bis sie jemand gesehen hat. */
  rejected: SyncOperation[];
  message: string | null;
}

const PAGE = 1000;
/** Überlappung beim Lesen: Zeilen, die in einer langen Transaktion früher gestempelt wurden, gehen nicht verloren. */
const OVERLAP_MS = 2 * 60_000;

/**
 * Abgleich eines echten Areals (ADR 0020):
 * 1. Fotos hochladen, dann den Postausgang in Reihenfolge senden.
 * 2. Abgelehnte Operationen: neu Angelegtes entfernen, danach den vollen Stand neu lesen.
 * 3. Änderungen seit dem letzten Abgleich lesen; Einträge mit eigenen offenen Änderungen bleiben unberührt.
 * Läuft nie doppelt; ohne Netz bleibt alles auf dem Gerät und wird beim nächsten Mal gesendet.
 */
export class Sync {
  private running: Promise<SyncState> | null = null;
  private listeners = new Set<(s: SyncState) => void>();
  state: SyncState = { phase: "idle", lastSyncAt: null, pending: 0, rejected: [], message: null };

  constructor(private repo: LocalRepository, private remote: Remote) {
    repo.photoFetcher = (id) => remote.downloadPhoto(`${repo.orgId}/${id}`);
  }

  subscribe(fn: (s: SyncState) => void) { this.listeners.add(fn); fn(this.state); return () => { this.listeners.delete(fn); }; }
  private set(patch: Partial<SyncState>) { this.state = { ...this.state, ...patch }; for (const l of this.listeners) l(this.state); }

  /** Stand ohne Abgleich (für die Anzeige nach dem Start). */
  async refreshState() {
    const ops = await this.repo.outbox();
    this.set({ pending: ops.filter((o) => o.status === "pending").length, rejected: ops.filter((o) => o.status === "failed"), lastSyncAt: (await this.repo.meta<string>("lastSyncAt")) ?? null });
  }

  /** Hat das Gerät schon einmal einen vollständigen Stand vom Server? */
  async hasData() { return !!(await this.repo.meta<string>("lastSyncAt")); }

  run(): Promise<SyncState> {
    this.running ??= this.cycle().finally(() => { this.running = null; });
    return this.running;
  }

  /** Abgelehnte Änderungen als gesehen markieren (sie verschwinden aus dem Hinweis). */
  async acknowledge() {
    for (const o of this.state.rejected) await this.repo.markOperation(o.clientOperationId, "synced", o.error ?? null, o.message ?? null);
    await this.refreshState();
  }

  private async cycle(): Promise<SyncState> {
    this.set({ phase: "syncing", message: null });
    try {
      const { blocked, rejected } = await this.pushAll();
      if (rejected) await this.repo.setMeta("fullPull", true);
      await this.pullAll(!!(await this.repo.meta<boolean>("fullPull")));
      await this.repo.setMeta("fullPull", false);
      const now = new Date().toISOString();
      await this.repo.setMeta("lastSyncAt", now);
      await this.repo.pruneOutbox();
      await this.refreshState();
      this.set({ phase: blocked ? "error" : "idle", message: blocked ? "Der Server hat nicht alles angenommen. Neuer Versuch später." : null });
    } catch (e) {
      await this.refreshState().catch(() => undefined);
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      this.set({ phase: offline || isNetwork(e) ? "offline" : "error", message: e instanceof Error ? e.message : String(e) });
    }
    return this.state;
  }

  private async pushAll(): Promise<{ blocked: boolean; rejected: boolean }> {
    let rejected = false;
    for (;;) {
      const pending = await this.repo.pending();
      if (!pending.length) return { blocked: false, rejected };
      const batch = pending.slice(0, 25);
      // Fotos zuerst: der Server nimmt ein Foto erst an, wenn die Datei da ist.
      for (const op of batch) {
        if (op.command.type !== "photo.add") continue;
        const meta = await this.repo.photoMeta(op.command.photoId);
        if (meta?.blob) await this.remote.uploadPhoto(`${this.repo.orgId}/${op.command.photoId}`, meta.blob);
      }
      const results = await this.remote.push(this.repo.orgId, batch.map((o) => ({ clientOperationId: o.clientOperationId, at: o.at, command: o.command })));
      let progressed = false;
      for (const r of results) {
        const op = batch.find((o) => o.clientOperationId === r.clientOperationId);
        if (!op) continue;
        if (r.status === "applied") { await this.repo.markOperation(op.clientOperationId, "synced"); progressed = true; }
        else if (r.status === "rejected") {
          // Was nur auf dem Gerät entstand, verschwindet; der volle Stand vom Server zeigt danach die Wahrheit.
          await this.repo.markOperation(op.clientOperationId, "failed", r.error ?? "rejected", r.message ?? null);
          await this.repo.removeLocal(op.inserted.filter((k) => !k.startsWith("attachment:")));
          rejected = true; progressed = true;
        } else return { blocked: true, rejected };
      }
      if (!progressed) return { blocked: true, rejected };
    }
  }

  private async pullAll(full: boolean) {
    const keep = new Set((await this.repo.pending()).flatMap((o) => o.touched));
    for (const kind of PULL_ORDER) await this.pull(kind, full, keep);
  }

  private async pull(kind: EntityKind, full: boolean, keep: ReadonlySet<string>) {
    const key = `cursor:${kind}`;
    const cursor = full ? null : (await this.repo.meta<string>(key)) ?? null;
    const since = cursor ? new Date(new Date(cursor).getTime() - OVERLAP_MS).toISOString() : null;
    let offset = 0;
    let max = cursor;
    for (;;) {
      const rows = await this.remote.pull(TABLES[kind], this.repo.orgId, since, offset, PAGE);
      const entities = rows.map((r) => fromRow(kind, r));
      await this.repo.applyRemote(kind, entities, keep);
      for (const e of entities) if (!max || e.updatedAt > max) max = e.updatedAt;
      if (rows.length < PAGE) break;
      offset += PAGE;
    }
    if (max) await this.repo.setMeta(key, max);
  }
}

function isNetwork(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /fetch|network|netz|offline|Failed to fetch|Load failed|timeout/i.test(m);
}
