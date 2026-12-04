"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type DependencyList, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LocalRepository, Sync, type Repository, type SyncState } from "@a-real/data";
import type { Member, Organization } from "@a-real/domain";
import { confirmSession, needsPerson, readMode, readSession, writeMode, writeSession, type DeviceSession, type ShareMode } from "./device";
import { authOpenForDev, signOut } from "./auth";
import { chooseDemo, demoChosen, membership, supabaseRemote, type Membership } from "./remote";
import { WhoWorks } from "@/components/who";

interface AppState {
  repo: Repository;
  org: Organization;
  members: Member[];
  me: Member;
  switchUser(id: string): void;
  /** Gerät übergeben: fragt sofort «Wer arbeitet?». */
  handOver(): void;
  shareMode: ShareMode;
  setShareMode(m: ShareMode): void;
  /** Nach jeder Änderung aufrufen: alle Ansichten laden neu. */
  refresh(): void;
  tick: number;
  /** Echtes Team mit Abgleich (ADR 0020); sonst Demo auf diesem Gerät. */
  team: boolean;
  sync: SyncState | null;
  syncNow(): void;
  /** Abgelehnte Änderungen als gesehen markieren. */
  acknowledgeRejected(): void;
}
const Ctx = createContext<AppState | null>(null);
const ACTIVITY_SAVE_MS = 60_000;

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [repo, setRepo] = useState<Repository | null>(null);
  const [org, setOrg] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  // «Wer arbeitet?»: nötig (Start, Pause, neuer Tag) lässt sich nicht wegklicken, freiwillig (Gerät übergeben) schon.
  const [asking, setAsking] = useState(false);
  const [required, setRequired] = useState(false);
  const [shareMode, setMode] = useState<ShareMode>("geteilt");
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const session = useRef<DeviceSession | null>(null);
  const [sessionState, setSessionTick] = useState<DeviceSession | null>(null);
  useEffect(() => { if (sessionState) session.current = sessionState; }, [sessionState]);
  const lastSaved = useRef(0);

  const [boot, setBoot] = useState<"loading" | "first" | "firstOffline" | "noTeam" | "inactive" | "ready">("loading");
  const [team, setTeam] = useState<Membership | null>(null);
  const [syncer, setSyncer] = useState<Sync | null>(null);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [remoteTick, setRemoteTick] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // Echtes Team: angemeldet, Konto einem Team zugeordnet, nicht bewusst die Demo gewählt.
        const m = authOpenForDev || demoChosen() ? null : await membership();
        if (!alive) return;
        if (m === "offline") { setBoot("firstOffline"); return; }
        if (!authOpenForDev && !demoChosen() && m === null) { setBoot("noTeam"); return; }
        if (m) {
          const r = new LocalRepository(m.orgId, m.userId);
          const remote = supabaseRemote();
          if (!remote) { setBoot("noTeam"); return; }
          const sync = new Sync(r, remote);
          setSyncer(sync);
          sync.subscribe((st) => { if (alive) setSyncState(st); });
          if (!(await sync.hasData())) {
            setBoot("first");
            await sync.run();
            if (!alive) return;
            if (!(await sync.hasData())) { setBoot("firstOffline"); return; }
          } else {
            await sync.refreshState();
            void sync.run().then(() => { if (alive) setRemoteTick((t) => t + 1); });
          }
          const [o, ms] = await Promise.all([r.org(), r.members()]);
          if (!alive) return;
          const self = ms.find((x) => x.id === m.memberId && x.active);
          if (!o || !self) { setBoot("inactive"); return; }
          setTeam(m); setRepo(r); setOrg(o); setMembers(ms); setMeId(self.id); setRequired(false); setAsking(false);
          setBoot("ready");
          return;
        }
        const r = new LocalRepository();
        const [o, ms] = await Promise.all([r.org(), r.members()]);
        if (!alive) return;
        const mode = readMode();
        const s = readSession();
        const active = ms.filter((x) => x.active).map((x) => x.id);
        session.current = s;
        setRepo(r); setOrg(o); setMembers(ms); setMode(mode);
        // Kein Rückfall auf die Leitung: ohne gültige Person wird gefragt.
        setMeId(s && active.includes(s.personId) ? s.personId : null);
        const need = needsPerson(mode, s, active, new Date());
        setRequired(need); setAsking(need);
        setBoot("ready");
      } catch (e) {
        if (alive) setFailed(e instanceof Error ? e.message : "Unbekannter Fehler");
      }
    })();
    return () => { alive = false; };
  }, [attempt]);

  // Abgleich: nach eigenen Änderungen (kurz verzögert), regelmässig im Vordergrund, beim Wiederverbinden.
  const [syncWanted, setSyncWanted] = useState(0);
  const runSync = useCallback(() => {
    if (!syncer) return;
    void syncer.run().then(() => setRemoteTick((t) => t + 1));
  }, [syncer]);
  useEffect(() => {
    if (!team) return;
    const visible = () => { if (document.visibilityState === "visible") runSync(); };
    window.addEventListener("online", runSync);
    document.addEventListener("visibilitychange", visible);
    const iv = window.setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) runSync(); }, 45_000);
    return () => { window.removeEventListener("online", runSync); document.removeEventListener("visibilitychange", visible); window.clearInterval(iv); };
  }, [team, runSync]);

  // Team-Einstellungen und Personen nach Änderungen neu lesen (Tagesende, Demo zurücksetzen).
  useEffect(() => {
    if (!repo || tick + remoteTick === 0) return;
    let alive = true;
    Promise.all([repo.org(), repo.members()]).then(([o, ms]) => { if (alive) { setOrg(o); setMembers(ms); } });
    return () => { alive = false; };
  }, [repo, tick, remoteTick]);

  // Bedienung merken; nach einer Pause (geteilt) oder an einem neuen Tag (pro Schicht) erneut fragen.
  useEffect(() => {
    if (!members.length || team) return;
    const active = members.filter((m) => m.active).map((m) => m.id);
    const touch = () => {
      const s = session.current;
      if (!s || asking) return;
      const now = new Date();
      if (needsPerson(shareMode, s, active, now)) { setRequired(true); setAsking(true); return; }
      s.activeAt = now.toISOString();
      if (now.getTime() - lastSaved.current > ACTIVITY_SAVE_MS) { writeSession(s); lastSaved.current = now.getTime(); }
    };
    const check = () => {
      const s = session.current;
      if (!asking && needsPerson(shareMode, s, active, new Date())) { setRequired(true); setAsking(true); }
    };
    const onVisible = () => { if (document.visibilityState === "visible") check(); else if (session.current) writeSession(session.current); };
    window.addEventListener("pointerdown", touch, { capture: true });
    window.addEventListener("keydown", touch, { capture: true });
    document.addEventListener("visibilitychange", onVisible);
    const iv = window.setInterval(check, 60_000);
    return () => {
      window.removeEventListener("pointerdown", touch, { capture: true });
      window.removeEventListener("keydown", touch, { capture: true });
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(iv);
    };
  }, [members, shareMode, asking, team]);

  const refresh = useCallback(() => {
    setTick((t) => t + 1);
    setSyncWanted((n) => n + 1);
  }, []);
  // Kurz nach der letzten eigenen Änderung abgleichen (mehrere Tipps hintereinander ergeben einen Abgleich).
  useEffect(() => {
    if (!syncer || syncWanted === 0) return;
    const t = window.setTimeout(runSync, 1200);
    return () => window.clearTimeout(t);
  }, [syncWanted, syncer, runSync]);
  const acknowledgeRejected = useCallback(() => { void syncer?.acknowledge().then(() => setTick((t) => t + 1)); }, [syncer]);
  const switchUser = useCallback((id: string) => {
    // Mit Anmeldung arbeitet jede Person als sie selbst: kein Wechsel, auch nicht über Umwege (der Server prüft zusätzlich)
    if (team) return;
    // Die Sitzung beginnt mit der Bestätigung neu. Vorher blieb «since» bei derselben Person auf dem alten Tag stehen:
    // «Pro Schicht» fragte dann bei jedem Tipp erneut.
    const next = confirmSession(id, new Date());
    writeSession(next);
    setSessionTick(next);
    // Andere Person: zurück zum Start, damit keine halbfertige Eingabe der vorherigen Person stehen bleibt.
    if (meId && meId !== id) router.push("/");
    setMeId(id);
    setRequired(false);
    setAsking(false);
    setTick((t) => t + 1);
  }, [router, meId, team]);
  const handOver = useCallback(() => { if (team) return; setRequired(false); setAsking(true); }, [team]);
  const setShareMode = useCallback((m: ShareMode) => { writeMode(m); setMode(m); }, []);

  const me = members.find((m) => m.id === meId && m.active);
  const allTicks = tick + remoteTick;
  const value = useMemo(() => (repo && org && me ? {
    repo, org, members, me, switchUser, handOver, shareMode, setShareMode, refresh, tick: allTicks,
    team: !!team, sync: syncState, syncNow: runSync, acknowledgeRejected,
  } : null), [repo, org, members, me, switchUser, handOver, shareMode, setShareMode, refresh, allTicks, team, syncState, runSync, acknowledgeRejected]);

  if (failed) {
    return (
      <div role="alert" className="m-6 max-w-xl rounded-lg border border-line bg-surface p-6">
        <h1 className="text-[20px] font-semibold">Der Browserspeicher ist gesperrt</h1>
        <p className="mt-2 text-muted">a—real legt die Demo-Daten auf diesem Gerät ab. Im privaten Modus oder bei gesperrtem Speicher geht das nicht. Öffne die App in einem normalen Fenster. Details: {failed}</p>
      </div>
    );
  }
  if (boot === "first" || boot === "firstOffline" || boot === "noTeam" || boot === "inactive") {
    return <BootScreen state={boot} onRetry={() => { setBoot("loading"); setAttempt((a) => a + 1); }} />;
  }
  if (!repo || !org) {
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="a—real lädt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/mark-ground.svg" alt="" width={48} height={48} className="animate-pulse dark:invert" />
      </div>
    );
  }
  if (team && value) return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
  const who = <WhoWorks repo={repo} org={org} members={members} current={meId} mode={shareMode} onPick={switchUser} onCancel={me && !required ? () => setAsking(false) : undefined} />;
  // Ohne Person gibt es nichts darunter; mit Person bleibt die Arbeit stehen (gleiche Person: weiter, wo sie war).
  if (!me || !value) return who;
  return (
    <Ctx.Provider value={value}>
      <div inert={asking || undefined} aria-hidden={asking || undefined}>{children}</div>
      {asking && who}
    </Ctx.Provider>
  );
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp ausserhalb von AppProvider");
  return v;
}

/** Lädt Daten aus dem Repository und lädt nach jeder Änderung neu. undefined = lädt noch. */
export function useData<T>(load: (repo: Repository) => Promise<T>, deps: DependencyList = []): T | undefined {
  const { repo, tick } = useApp();
  const [data, setData] = useState<T | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    load(repo).then((d) => { if (alive) setData(d); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, tick, ...deps]);
  return data;
}

/** Vor der App: erster Abgleich, kein Netz beim ersten Start, Konto ohne Team. */
function BootScreen({ state, onRetry }: { state: "first" | "firstOffline" | "noTeam" | "inactive"; onRetry(): void }) {
  const text = {
    first: ["Dein Areal wird geladen", "Beim ersten Start holt a—real den Stand deines Teams auf dieses Gerät. Danach geht es auch ohne Netz."],
    firstOffline: ["Erste Verbindung nötig", "Beim ersten Start braucht a—real einmal Netz, um den Stand deines Teams zu holen. Danach geht es auch ohne."],
    noTeam: ["Dein Konto gehört noch zu keinem Team", "Die Leitung deines Teams ordnet dein Konto zu. Bis dahin kannst du die Demo ansehen."],
    inactive: ["Dein Zugang ist nicht aktiv", "Die Leitung deines Teams kann ihn wieder freischalten."],
  }[state];
  return (
    <main className="grid min-h-dvh place-items-center bg-stage px-6 text-stage-text" aria-busy={state === "first" || undefined}>
      <div className="max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/wordmark-concrete.svg" alt="a—real" width={120} height={34} className={state === "first" ? "animate-pulse" : undefined} />
        <h1 className="mt-10 font-display text-[30px] font-normal leading-tight tracking-[-0.02em]">{text[0]}</h1>
        <p className="mt-3 text-[16px] text-stage-muted">{text[1]}</p>
        {state !== "first" && (
          <div className="mt-8 flex flex-wrap gap-3">
            {state === "firstOffline" && <button type="button" onClick={onRetry} className="min-h-12 rounded-full bg-lime px-6 font-semibold text-[#0A2724]">Nochmals versuchen</button>}
            {state === "noTeam" && <button type="button" onClick={() => { chooseDemo(true); window.location.replace("/"); }} className="min-h-12 rounded-full bg-lime px-6 font-semibold text-[#0A2724]">Demo ansehen</button>}
            <button type="button" onClick={async () => { await signOut(); window.location.replace("/login/"); }} className="min-h-12 rounded-full border border-stage-line px-6 font-semibold">Abmelden</button>
          </div>
        )}
      </div>
    </main>
  );
}
