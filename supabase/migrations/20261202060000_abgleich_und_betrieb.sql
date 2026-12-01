-- a—real · Abgleich und Betrieb (ADR 0020 bis 0023)
--
-- 1. Abgleich: jede Zeile bekommt beim Anlegen den Zeitstempel des Servers (updated_at), damit Geräte mit
--    «geändert seit» nichts verpassen, auch wenn die Handlung offline und früher geschah (created_at bleibt die Zeit vom Gerät).
-- 2. Tagesablauf: Runden, Winterdienst, Zählerstände (Kontrollarten), Wiederholen und «Wartet auf Firma» bei Aufträgen.
-- 3. Fachfirmen, Verbrauchsmaterial, Abwesenheiten mit Stellvertretung.
-- 4. Meldungen von aussen: QR-Schlüssel pro Ort, Status-Schlüssel pro Meldung, Mengenbegrenzung.
-- Alles nur lesbar für Mitglieder; geschrieben wird weiterhin nur über die Server-Funktionen.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Abgleich
create function private.stamp_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

alter table public.attachments
  add column updated_at timestamptz not null default now(),
  add column version integer not null default 0 check (version = 0);

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Tagesablauf
alter type public.control_kind add value if not exists 'rounds';
alter type public.control_kind add value if not exists 'winter';
alter type public.control_kind add value if not exists 'meter';

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Fachfirmen
create table public.contacts (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  name text not null check (length(btrim(name)) between 2 and 120),
  trade text check (length(trade) <= 80),
  phone text check (phone ~ '^[+0-9 ()/.-]{6,40}$'),
  email text check (length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  note text check (length(note) <= 500),
  location_ids text[] not null default '{}' check (cardinality(location_ids) <= 50),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id)
);

alter table public.work_orders
  add column repeat jsonb check (repeat is null or (
    jsonb_typeof(repeat) = 'object' and repeat ->> 'unit' in ('day', 'week', 'month')
    and (repeat ->> 'every') ~ '^\d{1,2}$' and (repeat ->> 'every')::int between 1 and 12)),
  add column repeat_of public.ident,
  add column wait_contact_id public.ident,
  add column wait_until timestamptz,
  add foreign key (org_id, repeat_of) references public.work_orders (org_id, id),
  add foreign key (org_id, wait_contact_id) references public.contacts (org_id, id),
  add check (status = 'blocked' or (wait_contact_id is null and wait_until is null));
-- Ein wiederkehrender Auftrag hat genau einen Nachfolger, auch wenn zwei Geräte gleichzeitig abschliessen.
create unique index work_orders_repeat_once on public.work_orders (org_id, repeat_of) where repeat_of is not null;

-- Verbrauchsmaterial: Bestand und Bewegungen (Bewegungen sind Verlauf und unveränderlich).
create table public.stock_items (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  name text not null check (length(btrim(name)) between 2 and 120),
  unit text not null check (length(btrim(unit)) between 1 and 20),
  quantity numeric(14, 3) not null default 0,
  min_quantity numeric(14, 3) not null default 0 check (min_quantity >= 0),
  location_id public.ident not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  foreign key (org_id, location_id) references public.locations (org_id, id)
);

create table public.stock_movements (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  item_id public.ident not null,
  reason text not null check (reason in ('take', 'add', 'count')),
  delta numeric(14, 3) not null,
  quantity_after numeric(14, 3) not null,
  order_id public.ident,
  actor_id public.ident not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version = 0),
  primary key (org_id, id),
  foreign key (org_id, item_id) references public.stock_items (org_id, id) on delete cascade,
  foreign key (org_id, order_id) references public.work_orders (org_id, id),
  foreign key (org_id, actor_id) references public.members (org_id, id)
);
create index stock_movements_item_idx on public.stock_movements (org_id, item_id, created_at);

-- Abwesenheit mit Stellvertretung
create table public.absences (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  member_id public.ident not null,
  deputy_id public.ident not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text check (length(note) <= 500),
  order_ids text[] not null default '{}',
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  foreign key (org_id, member_id) references public.members (org_id, id),
  foreign key (org_id, deputy_id) references public.members (org_id, id),
  check (member_id <> deputy_id),
  check (ends_at > starts_at)
);

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Meldungen von aussen
alter table public.locations
  add column report_token text check (report_token ~ '^[A-Za-z0-9]{20,64}$');
create unique index locations_report_token on public.locations (report_token) where report_token is not null;

alter table public.issues
  add column reporter_contact text check (length(reporter_contact) <= 120),
  add column status_token text check (status_token ~ '^[A-Za-z0-9]{20,64}$');
create unique index issues_status_token on public.issues (status_token) where status_token is not null;

-- Mengenbegrenzung für das öffentliche Formular. Nur der Server liest und schreibt; keine Adressen, nur Prüfsummen.
create table private.external_reports (
  org_id text not null,
  location_id text not null,
  client_hash text not null check (length(client_hash) = 64),
  created_at timestamptz not null default now()
);
create index external_reports_recent on private.external_reports (client_hash, created_at);
create index external_reports_location on private.external_reports (org_id, location_id, created_at);
revoke all on private.external_reports from public, anon, authenticated;
grant all on private.external_reports to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger, Rechte, Lesen
do $$
declare t text;
begin
  foreach t in array array['organizations', 'members', 'locations', 'assets', 'attachments', 'work_orders', 'issues', 'order_events',
                           'asset_events', 'control_plans', 'control_runs', 'contacts', 'stock_items', 'stock_movements', 'absences'] loop
    execute format('create trigger stamp_insert before insert on public.%I for each row execute function private.stamp_insert()', t);
  end loop;
  foreach t in array array['contacts', 'stock_items', 'absences'] loop
    execute format('create trigger guard_update before update on public.%I for each row execute function private.guard_update()', t);
  end loop;
  execute 'create trigger append_only before update or delete on public.stock_movements for each row execute function private.append_only()';
  foreach t in array array['contacts', 'stock_items', 'stock_movements', 'absences'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "Mitglieder lesen" on public.%I for select to authenticated using (private.is_member(org_id))', t);
  end loop;
  -- Abgleich: «geändert seit» pro Mandant
  foreach t in array array['members', 'locations', 'assets', 'attachments', 'work_orders', 'issues', 'order_events',
                           'asset_events', 'control_plans', 'control_runs', 'contacts', 'stock_items', 'stock_movements', 'absences'] loop
    execute format('create index %I on public.%I (org_id, updated_at)', t || '_changes_idx', t);
  end loop;
end $$;
