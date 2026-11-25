"use client";
import { roleLabel } from "@a-real/domain";
import type { SyncOperation } from "@a-real/data";
import { useApp, useData } from "@/lib/app";
import { fmtWhen } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
import { initials } from "@/components/shell";
import { Button, Card, cx, Icon, PageHeader, Section } from "@/components/ui";

const entityLabel: Record<SyncOperation["entity"], string> = { asset: "Objekt", issue: "Meldung", workOrder: "Auftrag", attachment: "Foto", location: "Ort", controlPlan: "Kontrolle", controlRun: "Kontrolle" };
const kindLabel: Record<string, string> = {
  create: "erfasst", assess: "beurteilt", dismiss: "geschlossen", link: "zu Auftrag gemacht", transition: "Status geändert",
  assign: "zugewiesen", start: "gestartet", submit: "zur Prüfung gegeben", complete: "abgeschlossen", approve: "bestätigt",
  reject: "zurückgewiesen", reopen: "wieder eröffnet", cancel: "abgebrochen", block: "blockiert", unblock: "weitergeführt",
};

/** Wer im Team ist, wer was offen hat, und ehrlich: was nur auf diesem Gerät liegt. */
export default function TeamPage() {
  const { members, me, switchUser, repo, refresh, org } = useApp();
  const data = useData(async (r) => ({ outbox: await r.outbox(), orders: await r.orders() }));
  const pending = (data?.outbox ?? []).filter((o) => o.status === "pending");
  const load = (id: string) => (data?.orders ?? []).filter((o) => o.ownerId === id && !isTerminal(o));
  return (
    <>
      <PageHeader title="Team" eyebrow={org.name} />

      <Section title="Personen" aside={`${members.filter((m) => m.active).length}`}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => {
            const mine = load(m.id);
            const started = mine.filter((o) => o.status === "inProgress").length;
            return (
              <li key={m.id} className={cx("flex flex-col gap-4 rounded-lg border bg-surface p-4", m.id === me.id ? "border-ground" : "border-line")}>
                <div className="flex items-center gap-3">
                  <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-full text-[15px] font-semibold", m.id === me.id ? "bg-growth text-ground" : "bg-ground text-concrete")}>{initials(m.displayName)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-semibold">{m.displayName}{m.id === me.id && <span className="font-normal text-muted"> · du</span>}</span>
                    <span className="block text-[14px] text-muted">{roleLabel[m.role]}</span>
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line">
                  <div className="bg-surface px-3 py-2"><dd className="tnum text-[20px] font-bold leading-none">{mine.length}</dd><dt className="mt-1 text-[12px] text-muted">offen</dt></div>
                  <div className="bg-surface px-3 py-2"><dd className="tnum text-[20px] font-bold leading-none">{started}</dd><dt className="mt-1 text-[12px] text-muted">in Arbeit</dt></div>
                </dl>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Nur auf diesem Gerät" aside={pending.length ? `${pending.length} Änderungen` : undefined}>
        <Card>
          <p className="mb-4 flex gap-2 text-[15px]">
            <Icon name="offline" size={20} className="mt-0.5 text-muted" />
            <span>Es ist noch kein Server verbunden. Alles, was ihr erfasst, liegt sicher auf diesem Gerät und wird übertragen, sobald die Verbindung steht. Niemand sonst sieht es bis dahin.</span>
          </p>
          {pending.length === 0 ? <p className="text-[15px] text-muted">Keine offenen Änderungen.</p> : (
            <ol className="max-h-72 overflow-auto rounded-md border border-line">
              {pending.slice().reverse().map((o) => (
                <li key={o.clientOperationId} className="flex items-center gap-3 border-t border-line px-3 py-2 text-[14px] first:border-t-0">
                  <span className="min-w-0 flex-1 truncate">{entityLabel[o.entity]} {kindLabel[o.kind.split(":").at(-1) ?? o.kind] ?? "geändert"}</span>
                  <span className="tnum shrink-0 text-muted">{fmtWhen(o.createdAt)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </Section>

      {org.isDemo && (
        <Section title="Demo">
          <Card className="bg-concrete">
            <p className="mb-4 text-[15px]">Das Team wird auf diesem Gerät simuliert. Wechsle die Person, um denselben Auftrag aus einer anderen Rolle zu sehen. Einladungen und eigene Konten kommen mit dem Server.</p>
            <p className="mb-2 text-[14px] font-medium">Arbeiten als</p>
            <div role="radiogroup" aria-label="Arbeiten als" className="mb-5 flex flex-wrap gap-2">
              {members.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={m.id === me.id} onClick={() => switchUser(m.id)}
                  className={cx("inline-flex min-h-12 items-center gap-2 rounded-full border pl-1.5 pr-4 text-[15px] font-semibold transition-colors duration-[120ms]", m.id === me.id ? "border-ground bg-ground text-concrete" : "border-control bg-surface hover:bg-selected")}>
                  <span className={cx("grid h-9 w-9 place-items-center rounded-full text-[12px]", m.id === me.id ? "bg-growth text-ground" : "bg-concrete text-ground")}>{initials(m.displayName)}</span>
                  {m.displayName}<span className="font-normal opacity-75">· {roleLabel[m.role]}</span>
                </button>
              ))}
            </div>
            <Button variant="quiet" className="-ml-3 !text-danger hover:!bg-[#fbeeee]"
              onClick={async () => { if (window.confirm("Alle Demo-Änderungen auf diesem Gerät löschen? Das lässt sich nicht rückgängig machen.")) { await repo.resetDemo(); refresh(); } }}>
              Demo-Daten zurücksetzen
            </Button>
          </Card>
        </Section>
      )}
    </>
  );
}
