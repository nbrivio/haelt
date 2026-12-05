"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { issueKindLabel, type IssueKind } from "@a-real/domain";
import { meldenReady, status, type Status } from "@/lib/melden";
import { fmtWhen } from "@/lib/format";
import { cx } from "@/components/ui";
import { Tick } from "@/components/motion";

const STEPS = [["received", "Angekommen"], ["inProgress", "In Arbeit"], ["done", "Erledigt"]] as const;

/** Stand einer Meldung von aussen: drei Schritte, keine Namen, keine internen Notizen. */
function Stand() {
  const s = useSearchParams().get("s") ?? "";
  const [st, setSt] = useState<Status | "error" | undefined>(undefined);
  useEffect(() => {
    if (!meldenReady || !s) return;
    let alive = true;
    status(s).then((x) => { if (alive) setSt(x); });
    return () => { alive = false; };
  }, [s]);
  const at = st && st !== "error" && st.found ? STEPS.findIndex(([k]) => k === st.state) : -1;
  return (
    <main className="min-h-dvh bg-canvas text-ink">
      <header className="bg-stage px-5 pb-8 pt-5 text-stage-text md:px-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/wordmark-concrete.svg" alt="a—real" width={88} height={25} />
        {st && st !== "error" && st.found && (
          <div className="mt-8">
            <p className="text-[14.5px] text-stage-muted">Meldung{st.kind ? ` · ${issueKindLabel[st.kind as IssueKind]}` : ""} · {fmtWhen(st.createdAt!)}</p>
            <h1 className="mt-3 font-display text-[35px] font-normal leading-none tracking-[-0.03em]">{st.location}</h1>
          </div>
        )}
      </header>
      <div className="mx-auto max-w-xl px-5 pb-16 pt-8 md:px-0">
        {!meldenReady || !s ? <p className="text-[16px]">Kein Stand gefunden.</p>
          : st === undefined ? <p className="text-muted" aria-busy="true">Lädt …</p>
            : st === "error" ? <p className="text-[16px]">Keine Verbindung. Bitte später nochmals.</p>
              : !st.found ? <p className="text-[16px]">Diese Meldung gibt es nicht (mehr).</p>
                : st.state === "closed" ? (
                  <><h2 className="font-display text-[27px] leading-tight">Ohne Auftrag geschlossen</h2><p className="mt-3 text-[16px] text-muted">Zum Beispiel, weil es schon gemeldet oder bereits erledigt war. Fragen? Direkt bei der Hauswartung.</p></>
                ) : (
                  <ol className="relative border-l-2 border-line pl-6">
                    {STEPS.map(([k, l], i) => (
                      <li key={k} className="ar-in relative pb-8 last:pb-0" style={{ animationDelay: `${i * 90}ms` }}>
                        {/* Der Weg bis zum heutigen Stand füllt sich von oben, Abschnitt für Abschnitt */}
                        {i < at && <span aria-hidden className="ar-grow-down absolute -left-[26px] top-2 h-full w-[2px] bg-primary" style={{ animationDelay: `${240 + i * 180}ms` }} />}
                        <span className={cx("absolute -left-[33px] top-0.5 grid h-4 w-4 place-items-center rounded-full", i <= at ? "ar-pop bg-primary" : "border-2 border-line bg-canvas")} style={i <= at ? { animationDelay: `${160 + i * 180}ms` } : undefined} aria-hidden />
                        <p className={cx("font-display text-[22px] leading-tight", i <= at ? "text-ink" : "text-muted")}>{l}{i === at && <Tick size={20} delay={320 + i * 180} className="ml-2 inline" />}</p>
                        {i === at && <p className="mt-1 text-[14.5px] text-muted">seit {fmtWhen(st.updatedAt!)}</p>}
                      </li>
                    ))}
                  </ol>
                )}
      </div>
    </main>
  );
}

export default function StandPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-canvas" />}><Stand /></Suspense>;
}
