"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { roleLabel } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { addFeedback, feedbackKindLabel, type FeedbackKind } from "@/lib/feedback";
import { APP_VERSION } from "@/lib/version";
import { Sheet } from "./sheet";
import { Button, cx, inputCls } from "./ui";

/** Rückmeldung im Test: in zwei Tipps festhalten, mit Seite, Rolle und Bildschirm als Zusammenhang. */
export function FeedbackSheet({ onClose }: { onClose(): void }) {
  const { me } = useApp();
  const page = usePathname();
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [text, setText] = useState("");
  const [done, setDone] = useState(false);
  const save = () => {
    addFeedback({
      id: crypto.randomUUID(), at: new Date().toISOString(), kind, text: text.trim(), page: `${page}${location.search}`,
      role: roleLabel[me.role], person: me.displayName, viewport: `${innerWidth}×${innerHeight}`,
      theme: document.documentElement.dataset.theme === "dark" ? "dunkel" : "hell", version: APP_VERSION,
    });
    setDone(true);
  };
  if (done) {
    return (
      <Sheet title="Rückmeldung" onClose={onClose} footer={<Button variant="primary" className="w-full" onClick={onClose}>Fertig</Button>}>
        <p className="px-2 py-3 text-[15px]"><span className="font-semibold">Danke, ist notiert.</span> Sie bleibt auf diesem Gerät, bis sie unter «Team und Gerät» kopiert oder geteilt wird.</p>
      </Sheet>
    );
  }
  return (
    <Sheet title="Rückmeldung geben" onClose={onClose}
      footer={<Button variant="primary" className="w-full" disabled={!text.trim()} onClick={save}>Rückmeldung speichern</Button>}>
      <div className="px-2 pt-1">
        <p className="mb-2 text-[13.5px] font-medium">Worum geht es?</p>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {(Object.keys(feedbackKindLabel) as FeedbackKind[]).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}
              className={cx("inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors duration-[120ms]", kind === k ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected")}>
              {feedbackKindLabel[k]}
            </button>
          ))}
        </div>
        <label htmlFor="fb-text" className="mb-1.5 block text-[13.5px] font-medium">Was ist dir aufgefallen?</label>
        <textarea id="fb-text" data-autofocus rows={4} value={text} onChange={(e) => setText(e.target.value)} className={cx(inputCls, "resize-y")}
          placeholder="z. B. Am Morgen finde ich den Raum nicht unter seiner Nummer" />
        <p className="mt-1.5 text-[12.5px] text-muted">Seite, Rolle und Bildschirmgrösse werden mitgespeichert. Keine Fotos, keine Namen von Kindern.</p>
      </div>
    </Sheet>
  );
}
