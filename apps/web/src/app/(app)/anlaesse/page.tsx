"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can, type AreaEvent } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { dayKey, dayLabel, EventLine, EventSheet } from "@/components/anlaesse";
import { UndoToast, useUndoDelete } from "@/components/open-list";
import { ArealInhalt, ArealKopf } from "@/components/areal-kopf";
import { SwipeRow } from "@/components/swipe";
import { Empty, Loading } from "@/components/ui";
import { Action } from "@/components/action";
import { useFlip } from "@/components/motion";

/**
 * Anlässe (ADR 0033): leichter Belegungsplan des Areals. Kommende nach Tag, Vergangene auf Wunsch.
 * Erfassen im Blatt, ändern mit einem Tipp, löschen per Wischen nach links (mit Rückgängig).
 */
function Anlaesse() {
  const { me, repo } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const data = useData(async (r) => ({ events: await r.events(), locations: await r.locations() }));
  const [past, setPast] = useState(false);
  const wipe = useUndoDelete();
  const flip = useFlip<HTMLDivElement>();
  const editId = params.get("id");
  const adding = params.get("neu") === "1";
  const may = can(me.role, "event.manage");
  const closeSheet = () => router.replace("/anlaesse", { scroll: false });
  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;

  const now = new Date();
  const all = data.events.filter((e) => e.id !== wipe.hidden);
  const coming = all.filter((e) => new Date(e.endsAt) > now);
  const before = all.filter((e) => new Date(e.endsAt) <= now).reverse().slice(0, 30);
  const list = past ? before : coming;
  const days = [...new Set(list.map((e) => dayKey(e.startsAt)))];
  const editing = editId ? data.events.find((e) => e.id === editId) : undefined;
  const del = (e: AreaEvent) => wipe.remove(e.id, e.title, async () => {
    const cur = (await repo.events()).find((x) => x.id === e.id);
    return cur ? (await repo.deleteEvent(cur.id, cur.version, me)).ok : true;
  });

  return (
    <>
      <ArealKopf current="anlaesse" title="Anlässe" eyebrow="Belegung auf dem Areal"
        actions={may && <Action icon="plus" tone="lime" label="Anlass erfassen" onClick={() => router.replace("/anlaesse?neu=1", { scroll: false })} />} />
      <ArealInhalt>
      <div ref={flip} className="relative">
      {list.length === 0 ? (
        past
          ? <Empty art="besen" title="Nichts Vergangenes">Erledigte Anlässe erscheinen hier.</Empty>
          : <Empty art="kaffee" title="Nichts geplant">Vermietungen, Elternabende und Turniere erscheinen hier und auf «Start».</Empty>
      ) : days.map((d) => (
        <section key={d} className="mb-6">
          <h2 data-flip={`d-${d}`} className="px-3 pb-1.5 text-[13.5px] font-semibold uppercase tracking-[0.08em] text-muted">{dayLabel(d)}</h2>
          <ul className="border-t border-line">
            {list.filter((e) => dayKey(e.startsAt) === d).map((e, i) => (
              <li key={e.id} data-flip={e.id} className="ar-in border-b border-line" style={{ animationDelay: `${Math.min(i, 12) * 18}ms` }}>
                <SwipeRow onDelete={may ? () => del(e) : undefined}>
                  <div className="bg-canvas">
                    <EventLine e={e} place={data.locations.find((l) => l.id === e.locationId)} onOpen={may ? () => router.replace(`/anlaesse?id=${e.id}`, { scroll: false }) : undefined} />
                  </div>
                </SwipeRow>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button type="button" data-flip="umschalten" onClick={() => setPast(!past)} className="mx-1 min-h-11 rounded-full border border-control px-5 text-[13.5px] font-semibold transition-[background-color,transform] duration-[160ms] hover:bg-selected active:scale-95">
        {past ? "Kommende zeigen" : "Vergangene zeigen"}
      </button>
      </div>
      {may && (adding || editing) && <EventSheet key={editing?.id ?? "neu"} event={editing} locations={data.locations} onClose={closeSheet} onDelete={del} />}
      <UndoToast pending={wipe.pending} failed={wipe.failed} onUndo={wipe.undo} />
      </ArealInhalt>
    </>
  );
}

export default function AnlaessePage() {
  return <Suspense fallback={<Loading />}><Anlaesse /></Suspense>;
}
