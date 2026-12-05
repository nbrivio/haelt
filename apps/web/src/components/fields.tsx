"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Button, Calendar, CalendarCell, CalendarGrid, CalendarGridBody, CalendarGridHeader, CalendarHeaderCell, Checkbox, DateInput, DatePicker,
  DateSegment, Dialog, DialogTrigger, Group, Heading, I18nProvider, Label, ListBox, ListBoxItem, Popover, Select, SelectValue, TimeField,
} from "react-aria-components";
import { getLocalTimeZone, isToday, isWeekend, parseDate, parseTime, today, type CalendarDate } from "@internationalized/date";
import { cx, Icon } from "@/components/ui";
import { Tick } from "@/components/motion";

/**
 * Formularfelder (ADR 0036): Datum, Zeit, Auswahl und Häkchen auf React Aria Components.
 * Tastatur, Bildschirmleser und Berührung kommen von dort; Form und Bewegung sind unsere.
 * Nach aussen bleiben die Werte Text, wie bei den Feldern des Browsers: «2026-12-06», «21:00», die ID der Auswahl.
 */

const LOCALE = "de-CH";
const labelCls = "mb-1.5 block text-[13.5px] font-medium";
/** Rahmen eines Felds: gleich hoch wie die Textfelder, mit weichem Ring beim Fokus. */
export const boxCls = "flex min-h-12 w-full items-center rounded-md border border-control bg-surface text-[16px] text-ink transition-[border-color,box-shadow] duration-[160ms] ease-[var(--ar-easing)]";
const boxState = "data-[hovered]:border-ink/60 data-[focus-within]:border-primary data-[focus-within]:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ar-ui-primary)_16%,transparent)] data-[invalid]:border-danger";
const segCls = "tnum rounded-[4px] px-px py-0.5 caret-transparent outline-none data-[type=literal]:px-0 data-[type=literal]:text-muted data-[placeholder]:text-muted data-[focused]:bg-primary data-[focused]:text-on-primary";
const iconBtn = "grid h-12 w-12 shrink-0 place-items-center rounded-md text-muted outline-none transition-[color,transform] duration-[120ms] data-[hovered]:text-ink data-[pressed]:scale-90 data-[focus-visible]:text-ink data-[focus-visible]:shadow-[inset_0_0_0_2px_var(--ar-ui-focus)]";
const popCls = "ar-popover rounded-[14px] border border-line bg-surface text-ink shadow-[0_18px_48px_rgb(10_39_36/0.22)]";
const optCls = "group flex min-h-11 cursor-default items-center gap-3 rounded-md px-3 text-[15px] outline-none transition-colors duration-[100ms] data-[focused]:bg-selected data-[pressed]:bg-selected data-[selected]:font-semibold";

function Under({ hint, error }: { hint?: ReactNode; error?: string | null }) {
  if (error) return <span role="alert" className="mt-1.5 block text-[13.5px] font-medium text-danger">{error}</span>;
  return hint ? <span className="mt-1.5 block text-[12.5px] text-muted">{hint}</span> : null;
}

interface Base { label?: string; ariaLabel?: string; hint?: ReactNode; error?: string | null; className?: string }
const safeDate = (v: string) => { try { return v ? parseDate(v) : null; } catch { return null; } };
const safeTime = (v: string) => { try { return v ? parseTime(v) : null; } catch { return null; } };

/** Datum: tippen (Tag, Monat, Jahr als Abschnitte) oder im Kalender wählen. Wert «JJJJ-MM-TT» oder leer. */
export function DateBox({ value, onChange, min, label, ariaLabel, hint, error, className }: Base & { value: string; onChange(v: string): void; min?: string }) {
  const v = safeDate(value);
  const now = today(getLocalTimeZone());
  const [focus, setFocus] = useState<CalendarDate>(v ?? now);
  const grid = useRef<HTMLDivElement>(null);
  const month = `${focus.year}-${focus.month}`;
  const last = useRef({ month, n: focus.year * 12 + focus.month });
  // Monatswechsel: das Blatt kommt aus der Richtung, in die geblättert wird
  useEffect(() => {
    const n = focus.year * 12 + focus.month;
    if (last.current.month !== month && grid.current && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const dir = n > last.current.n ? 1 : -1;
      grid.current.animate([{ opacity: 0, transform: `translateX(${dir * 14}px)` }, { opacity: 1, transform: "none" }], { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    }
    last.current = { month, n };
  }, [month, focus]);
  const set = (d: CalendarDate | null) => onChange(d ? d.toString() : "");
  const quick: [string, CalendarDate][] = [["Heute", now], ["Morgen", now.add({ days: 1 })], ["In einer Woche", now.add({ weeks: 1 })]];
  return (
    <I18nProvider locale={LOCALE}>
      <DatePicker value={v} onChange={set} shouldForceLeadingZeros minValue={min ? safeDate(min) ?? undefined : undefined} isInvalid={!!error} aria-label={label ? undefined : ariaLabel}
        onOpenChange={(open) => { if (open) setFocus(v ?? now); }} className={cx("mb-5 block", className)}>
        {label && <Label className={labelCls}>{label}</Label>}
        <Group className={cx(boxCls, boxState)}>
          <DateInput className="flex min-w-0 flex-1 items-center pl-3">{(s) => <DateSegment segment={s} className={segCls} />}</DateInput>
          <Button className={iconBtn}><Icon name="calendar" size={20} /></Button>
        </Group>
        <Under hint={hint} error={error} />
        <Popover offset={6} placement="bottom start" className={popCls}>
          <Dialog className="p-3 outline-none">
            {({ close }) => (
              <>
                <Calendar focusedValue={focus} onFocusChange={setFocus} aria-label={label ?? ariaLabel ?? "Datum"}>
                  <header className="flex items-center gap-1 pb-2 pl-2">
                    <Heading className="flex-1 font-display text-[19px] tracking-[-0.02em]" />
                    <Button slot="previous" className={cx(iconBtn, "h-10 w-10 rounded-full data-[hovered]:bg-selected")}><Icon name="chevron-right" size={20} className="rotate-180" /></Button>
                    <Button slot="next" className={cx(iconBtn, "h-10 w-10 rounded-full data-[hovered]:bg-selected")}><Icon name="chevron-right" size={20} /></Button>
                  </header>
                  <div ref={grid}>
                    <CalendarGrid weekdayStyle="short" className="border-separate border-spacing-0">
                      <CalendarGridHeader>{(d) => <CalendarHeaderCell className="h-8 w-11 text-[11.5px] font-medium text-muted">{d}</CalendarHeaderCell>}</CalendarGridHeader>
                      <CalendarGridBody>
                        {(date) => (
                          <CalendarCell date={date} className={cx(
                            "tnum relative mx-auto grid h-10 w-10 cursor-default place-items-center rounded-full text-[14.5px] outline-none transition-[background-color,color,transform] duration-[120ms]",
                            "data-[outside-month]:invisible data-[disabled]:text-muted/50 data-[hovered]:bg-selected data-[pressed]:scale-90",
                            "data-[selected]:bg-primary data-[selected]:font-semibold data-[selected]:text-on-primary data-[focus-visible]:shadow-[0_0_0_2px_var(--ar-ui-surface),0_0_0_4px_var(--ar-ui-focus)]",
                            isWeekend(date, LOCALE) && "text-muted data-[selected]:text-on-primary")}>
                            {({ formattedDate, isSelected }) => (
                              <>
                                {formattedDate}
                                {isToday(date, getLocalTimeZone()) && <span aria-hidden className={cx("absolute bottom-[5px] h-[3px] w-[3px] rounded-full", isSelected ? "bg-on-primary" : "bg-primary")} />}
                              </>
                            )}
                          </CalendarCell>
                        )}
                      </CalendarGridBody>
                    </CalendarGrid>
                  </div>
                </Calendar>
                <div className="mt-2 flex flex-wrap gap-1.5 border-t border-line pt-3">
                  {quick.map(([l, d]) => (
                    <Button key={l} onPress={() => { set(d); close(); }} isDisabled={!!min && d.toString() < min}
                      className={cx("min-h-9 rounded-full border px-3 text-[13px] font-semibold outline-none transition-[background-color,border-color,transform] duration-[120ms] data-[pressed]:scale-95 data-[disabled]:opacity-40 data-[focus-visible]:border-primary",
                        v && d.compare(v) === 0 ? "border-primary bg-primary text-on-primary" : "border-control data-[hovered]:bg-selected")}>{l}</Button>
                  ))}
                </div>
              </>
            )}
          </Dialog>
        </Popover>
      </DatePicker>
    </I18nProvider>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Zeit: tippen (Stunde, Minute) oder aus der Liste wählen. Wert «HH:MM» oder leer. `step` in Minuten für die Liste. */
export function TimeBox({ value, onChange, step = 30, from = 5, to = 23, label, ariaLabel, hint, error, className }: Base & { value: string; onChange(v: string): void; step?: number; from?: number; to?: number }) {
  const v = safeTime(value);
  const [open, setOpen] = useState(false);
  const times = useMemo(() => {
    const out: string[] = [];
    for (let m = from * 60; m <= to * 60; m += step) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
    return out;
  }, [step, from, to]);
  // Nächstliegende Zeit, damit die Liste dort aufgeht, wo man ist
  const near = useMemo(() => {
    if (!v) return "07:00";
    const m = v.hour * 60 + v.minute;
    return times.reduce((a, t) => (Math.abs(Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) - m) < Math.abs(Number(a.slice(0, 2)) * 60 + Number(a.slice(3)) - m) ? t : a), times[0] ?? "07:00");
  }, [v, times]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) requestAnimationFrame(() => list.current?.querySelector(`[data-key="${near}"]`)?.scrollIntoView({ block: "center" })); }, [open, near]);
  return (
    <I18nProvider locale={LOCALE}>
      <TimeField value={v} onChange={(t) => onChange(t ? t.toString().slice(0, 5) : "")} hourCycle={24} granularity="minute" shouldForceLeadingZeros isInvalid={!!error} aria-label={label ? undefined : ariaLabel} className={cx("mb-5 block", className)}>
        {label && <Label className={labelCls}>{label}</Label>}
        <Group className={cx(boxCls, boxState)}>
          <DateInput className="flex min-w-0 flex-1 items-center pl-3">{(s) => <DateSegment segment={s} className={segCls} />}</DateInput>
          <DialogTrigger isOpen={open} onOpenChange={setOpen}>
            <Button aria-label={`${label ?? ariaLabel ?? "Zeit"}: aus der Liste wählen`} className={iconBtn}><Icon name="clock" size={20} /></Button>
            <Popover offset={6} placement="bottom end" className={cx(popCls, "w-32")}>
              <Dialog aria-label="Zeit wählen" className="outline-none">
                <div ref={list} className="max-h-64 overflow-auto overscroll-contain p-1.5">
                  <ListBox aria-label="Zeit" selectionMode="single" autoFocus disallowEmptySelection selectedKeys={value && times.includes(value) ? [value] : []}
                    onSelectionChange={(k) => { const t = [...(k as Set<string>)][0]; if (t) { onChange(t); setOpen(false); } }} className="outline-none">
                    {times.map((t) => (
                      <ListBoxItem key={t} id={t} textValue={t} className={cx(optCls, "tnum justify-center data-[selected]:bg-primary data-[selected]:text-on-primary", t.endsWith(":00") ? "" : "text-muted data-[selected]:text-on-primary")}>{t}</ListBoxItem>
                    ))}
                  </ListBox>
                </div>
              </Dialog>
            </Popover>
          </DialogTrigger>
        </Group>
        <Under hint={hint} error={error} />
      </TimeField>
    </I18nProvider>
  );
}

export interface Option { id: string; label: string; /** Kurzcode vor dem Namen, in Mono (z. B. «B02»). */ code?: string; hint?: string }
const NONE = "__leer";

/** Auswahl aus einer Liste. Tippen springt zum Eintrag; der gewählte trägt einen Haken. */
export function SelectBox({ value, onChange, options, placeholder = "Wählen", label, ariaLabel, hint, error, className, compact }: Base & { value: string; onChange(v: string): void; options: Option[]; placeholder?: string; /** Schmal, so breit wie der Inhalt (für Felder in einem Satz). */ compact?: boolean }) {
  const key = (id: string) => id || NONE;
  return (
    <Select selectedKey={options.some((o) => o.id === value) ? key(value) : null} onSelectionChange={(k) => onChange(k === NONE || k === null ? "" : String(k))} isInvalid={!!error}
      aria-label={label ? undefined : ariaLabel} placeholder={placeholder} className={cx(compact ? "inline-block" : "mb-5 block", className)}>
      {label && <Label className={labelCls}>{label}</Label>}
      <Button className={cx(boxCls, "cursor-default gap-2 pl-3 pr-2 text-left outline-none data-[hovered]:border-ink/60 data-[pressed]:border-primary data-[focus-visible]:border-primary data-[focus-visible]:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ar-ui-primary)_16%,transparent)]", "group", compact && "w-auto", error && "border-danger")}>
        <SelectValue className="min-w-0 flex-1 truncate data-[placeholder]:text-muted">
          {({ isPlaceholder }) => { const o = options.find((x) => x.id === value); return isPlaceholder || !o ? placeholder : <>{o.code && <span className="mr-2.5 font-mono text-[13px] text-muted">{o.code}</span>}{o.label}</>; }}
        </SelectValue>
        <Icon name="chevron-right" size={20} className="shrink-0 rotate-90 text-muted transition-transform duration-[160ms] ease-[var(--ar-easing)] group-aria-expanded:-rotate-90" />
      </Button>
      <Under hint={hint} error={error} />
      <Popover offset={6} className={cx(popCls, "min-w-[var(--trigger-width)] max-w-[min(92vw,28rem)]")}>
        <ListBox className="max-h-[min(22rem,60vh)] overflow-auto overscroll-contain p-1.5 outline-none">
          {options.map((o) => (
            <ListBoxItem key={key(o.id)} id={key(o.id)} textValue={o.code ? `${o.code} ${o.label}` : o.label} className={optCls}>
              {({ isSelected }) => (
                <>
                  {o.code && <span className="w-14 shrink-0 font-mono text-[12.5px] font-normal text-muted">{o.code}</span>}
                  <span className="min-w-0 flex-1"><span className="block truncate">{o.label}</span>{o.hint && <span className="block truncate text-[12.5px] font-normal text-muted">{o.hint}</span>}</span>
                  {isSelected ? <Tick className="text-primary" /> : <span className="w-4" />}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** Häkchen mit gezeichnetem Haken. */
export function CheckBox({ checked, onChange, children, className }: { checked: boolean; onChange(v: boolean): void; children: ReactNode; className?: string }) {
  return (
    <Checkbox isSelected={checked} onChange={onChange} className={cx("group flex min-h-11 cursor-default items-center gap-3 text-[14.5px]", className)}>
      <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[6px] border-[1.5px] border-control bg-surface text-on-primary transition-[background-color,border-color,transform] duration-[160ms] ease-[var(--ar-easing)] group-data-[hovered]:border-ink/60 group-data-[pressed]:scale-90 group-data-[selected]:border-primary group-data-[selected]:bg-primary group-data-[focus-visible]:shadow-[0_0_0_2px_var(--ar-ui-surface),0_0_0_4px_var(--ar-ui-focus)]">
        {checked && <Tick size={16} />}
      </span>
      <span>{children}</span>
    </Checkbox>
  );
}
