-- a—real · Wiederkehrende Arbeit (ADR 0026) und freier Ablauf (ADR 0025)
--
-- 1. Kontrollpläne werden zu «wiederkehrender Arbeit»: Checkliste freiwillig (ohne = einfache Arbeit),
--    Rhythmus mit Saison, geschätzter Einsatz, zuständige Person, Objekt, Aussetzen.
-- 2. Durchgänge halten Notiz und tatsächlichen Einsatz fest; nicht beantwortete Punkte heissen «open».
-- 3. Aufträge mit «Wiederholen» gehen darin auf: pro offener Reihe entsteht eine wiederkehrende Arbeit,
--    der laufende Auftrag bleibt als einmaliger Auftrag bestehen.


alter table public.control_plans
  drop constraint if exists control_plans_items_check,
  add constraint control_plans_items_check check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 200),
  add column schedule jsonb check (schedule is null or (
    jsonb_typeof(schedule) = 'object'
    and schedule ->> 'unit' in ('day', 'week', 'month', 'year')
    and (schedule ->> 'every') ~ '^\d{1,2}$' and (schedule ->> 'every')::int between 1 and 52
    and (schedule -> 'monthDay' is null or jsonb_typeof(schedule -> 'monthDay') = 'null' or (schedule ->> 'monthDay')::int between 1 and 31)
    and (schedule -> 'seasonFrom' is null or jsonb_typeof(schedule -> 'seasonFrom') = 'null' or (schedule ->> 'seasonFrom')::int between 1 and 12)
    and (schedule -> 'seasonTo' is null or jsonb_typeof(schedule -> 'seasonTo') = 'null' or (schedule ->> 'seasonTo')::int between 1 and 12)
    and (schedule -> 'workdays' is null or jsonb_typeof(schedule -> 'workdays') in ('boolean', 'null')))),
  add column estimate_minutes integer check (estimate_minutes between 1 and 10000),
  add column owner_id public.ident,
  add column asset_id public.ident,
  add column paused_until timestamptz,
  add foreign key (org_id, owner_id) references public.members (org_id, id),
  add foreign key (org_id, asset_id) references public.assets (org_id, id);

alter table public.control_runs
  add column note text check (length(note) <= 2000),
  add column minutes integer check (minutes between 1 and 10000);

-- Übernahme: je offene Reihe (Auftrag mit «Wiederholen», ohne Nachfolger) eine wiederkehrende Arbeit ohne Checkliste.
-- Erste Fälligkeit: der Termin nach dem laufenden Auftrag. Kennung «r-» plus Auftrag: wiederholbar, ohne Doppel.
insert into public.control_plans (org_id, id, name, kind, location_id, interval_days, items, active, last_run_at, next_due_at,
                                  schedule, owner_id, asset_id)
select w.org_id, 'r-' || w.id,
       case when length(btrim(w.title)) >= 3 then btrim(w.title) else btrim(w.title) || ' …' end,
       'work', w.location_id,
       least(366, (w.repeat ->> 'every')::int * case w.repeat ->> 'unit' when 'day' then 1 when 'week' then 7 else 30 end),
       '[]'::jsonb, true, null,
       coalesce(w.due_at, now()) + ((w.repeat ->> 'every') || ' ' || (w.repeat ->> 'unit'))::interval,
       jsonb_build_object('unit', w.repeat ->> 'unit', 'every', (w.repeat ->> 'every')::int),
       w.owner_id, w.asset_id
  from public.work_orders w
 where w.repeat is not null
   and w.status not in ('completed', 'cancelled')
   and not exists (select 1 from public.work_orders n where n.org_id = w.org_id and n.repeat_of = w.id)
on conflict (org_id, id) do nothing;

update public.work_orders
   set repeat = null, version = version + 1
 where repeat is not null and status not in ('completed', 'cancelled');
