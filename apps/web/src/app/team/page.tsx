"use client";
import { roleLabel } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime } from "@/lib/format";
import { Button, Card, Notice, PageHeader, Section } from "@/components/ui";

export default function TeamPage() {
  const { members, me, switchUser, repo, refresh, org } = useApp();
  const outbox = useData((r) => r.outbox());
  return (
    <>
      <PageHeader title="Team" eyebrow={org.name} />
      <Notice>Demo: Das Team wird auf diesem Gerät simuliert. Wechsle die Person, um denselben Auftrag aus einer anderen Rolle zu sehen. Einladungen und echte Konten kommen mit dem Server-Fundament.</Notice>
      <Section title="Personen">
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {members.map((m) => (
            <li key={m.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
              <span className="flex-1"><span className="block font-semibold">{m.displayName}</span><span className="block text-[13px] text-muted">{roleLabel[m.role]}</span></span>
              {m.id === me.id ? <span className="text-[13px] font-semibold text-success">Aktiv auf diesem Gerät</span> : <Button onClick={() => switchUser(m.id)}>Als {m.displayName} arbeiten</Button>}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Postausgang" aside={`${outbox?.length ?? 0} Änderungen`}>
        <Card>
          <p className="mb-3 text-[14px] text-muted">Jede Änderung wird mit eindeutigem Schlüssel festgehalten und später an den Server übertragen. Heute ist kein Server verbunden.</p>
          <ol className="max-h-64 overflow-auto text-[13px]">
            {(outbox ?? []).slice().reverse().map((o) => <li key={o.clientOperationId} className="border-t border-line py-1.5 font-mono">{fmtDateTime(o.createdAt)} · {o.entity} · {o.kind}</li>)}
            {outbox?.length === 0 && <li className="text-muted">Noch keine Änderungen.</li>}
          </ol>
        </Card>
      </Section>
      {org.isDemo && (
        <Section title="Demo zurücksetzen">
          <Button variant="danger" onClick={async () => { if (window.confirm("Alle Demo-Änderungen auf diesem Gerät löschen?")) { await repo.resetDemo(); refresh(); } }}>Demo-Daten zurücksetzen</Button>
        </Section>
      )}
    </>
  );
}
