"use client";
import Link from "next/link";
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Ban, Check, CircleDashed, CircleHelp, Clock, Eye, Hammer, TriangleAlert, UserCheck, ChevronRight } from "lucide-react";
import { conditionLabel, priorityLabel, statusLabel, type Condition, type Priority, type TaskStatus } from "@haelt/domain";
import { useApp } from "@/lib/app";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-on hover:brightness-95",
  secondary: "bg-surface text-ink border border-line hover:bg-surface-2",
  danger: "bg-surface text-danger border border-danger hover:bg-surface-2",
};
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none";

export function Button({ variant = "secondary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={cx(btn, variants[variant], className)} />;
}
export function LinkButton({ href, variant = "secondary", children, className }: { href: string; variant?: Variant; children: ReactNode; className?: string }) {
  return <Link href={href} className={cx(btn, variants[variant], className)}>{children}</Link>;
}

export function Pill({ tone, icon, children }: { tone: "success" | "warning" | "danger" | "unknown" | "ink"; icon: ReactNode; children: ReactNode }) {
  const tones = { success: "text-success border-success", warning: "text-warning border-warning", danger: "text-danger border-danger", unknown: "text-unknown border-unknown", ink: "text-ink border-line" };
  return <span className={cx("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-semibold", tones[tone])}>{icon}{children}</span>;
}
const I = { size: 14, "aria-hidden": true } as const;
export function StatusPill({ status }: { status: TaskStatus }) {
  const map: Record<TaskStatus, [Parameters<typeof Pill>[0]["tone"], ReactNode]> = {
    open: ["warning", <CircleDashed key="i" {...I} />], assigned: ["ink", <UserCheck key="i" {...I} />], inProgress: ["ink", <Hammer key="i" {...I} />],
    blocked: ["danger", <Ban key="i" {...I} />], review: ["warning", <Eye key="i" {...I} />], completed: ["success", <Check key="i" {...I} />], cancelled: ["unknown", <Ban key="i" {...I} />],
  };
  const [tone, icon] = map[status];
  return <Pill tone={tone} icon={icon}>{statusLabel[status]}</Pill>;
}
export function PriorityPill({ priority }: { priority: Priority }) {
  if (priority === "low" || priority === "normal") return null;
  return <Pill tone={priority === "critical" ? "danger" : "warning"} icon={<TriangleAlert {...I} />}>{priorityLabel[priority]}</Pill>;
}
export function ConditionPill({ condition }: { condition: Condition }) {
  const tone = ({ unknown: "unknown", good: "success", fair: "warning", poor: "warning", unsafe: "danger" } as const)[condition];
  const icon = condition === "unknown" ? <CircleHelp {...I} /> : condition === "good" ? <Check {...I} /> : <TriangleAlert {...I} />;
  return <Pill tone={tone} icon={icon}>{conditionLabel[condition]}</Pill>;
}
export function DuePill({ label }: { label: string }) {
  return <Pill tone="danger" icon={<Clock {...I} />}>{label}</Pill>;
}

export function PageHeader({ title, eyebrow, children }: { title: string; eyebrow?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="text-[13px] font-medium text-muted">{eyebrow}</p>}
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}
export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-8">
      <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {aside && <span className="text-[13px] text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
export function List({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">{children}</ul>;
}
export function RowLink({ href, title, meta, children }: { href: string; title: string; meta?: string; children?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{title}</span>
          {meta && <span className="block truncate text-[13px] text-muted">{meta}</span>}
        </span>
        <span className="flex flex-wrap justify-end gap-1.5">{children}</span>
        <ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-5 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-[14px] text-muted">{children}</div>}
    </div>
  );
}
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-xl border border-line bg-surface p-4", className)}>{children}</div>;
}
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1 block text-[14px] font-semibold">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-[13px] text-muted">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-[13px] font-semibold text-danger">{error}</span>}
    </label>
  );
}
export const inputCls = "block min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[16px] text-ink placeholder:text-muted";

export function Notice({ tone = "ink", children }: { tone?: "ink" | "danger" | "warning"; children: ReactNode }) {
  const t = { ink: "border-line", danger: "border-danger", warning: "border-warning" }[tone];
  return <div role={tone === "danger" ? "alert" : "status"} className={cx("mb-4 rounded-xl border bg-surface px-4 py-3 text-[14px]", t)}>{children}</div>;
}

/** Zeigt ein lokal gespeichertes Foto. */
export function Photo({ id, alt }: { id: string; alt: string }) {
  const { repo } = useApp();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let alive = true;
    repo.photo(id).then((b) => { if (b && alive) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [repo, id]);
  if (!url) return <div className="h-24 w-32 rounded-lg bg-surface-2" aria-label="Foto lädt" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className="h-24 w-32 rounded-lg border border-line object-cover" />;
}
