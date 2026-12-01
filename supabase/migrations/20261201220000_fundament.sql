-- a—real · Fundament (ADR 0019)
--
-- Grundsätze
-- 1. Mandant: jede Zeile trägt org_id; Primärschlüssel ist (org_id, id), Fremdschlüssel sind zusammengesetzt.
--    Ein Verweis über Mandantengrenzen hinweg ist damit in der Datenbank unmöglich, nicht nur verboten.
-- 2. Lesen: über RLS, nur aktive Mitglieder des Mandanten. Aufträge sieht die Reinigung nur, wenn sie ihr gehören.
-- 3. Schreiben: Die App schreibt nie direkt in Tabellen. Jede Änderung geht über den Postausgang an den Server,
--    der sie mit dem Paket «domain» prüft (gleiche Statusmaschine wie im Client) und mit dem Dienstschlüssel speichert.
--    Für angemeldete Nutzer gibt es deshalb nur SELECT-Rechte; einzige Ausnahme ist das Hochladen von Fotos.
-- 4. Zweites Netz: Prüfregeln (CHECK) und Trigger halten die wichtigsten Regeln auch dann, wenn der Server irrt:
--    Versionen steigen genau um eins, Verlaufstabellen sind unveränderlich, kritische Aufträge brauchen Foto und
--    eine unabhängige Prüfung.

-- ---------------------------------------------------------------------------------------------------------------
-- Schema für interne Hilfsfunktionen: nicht über die API erreichbar.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Wertelisten (entsprechen packages/domain/src/schemas.ts und controls.ts)
create type public.role as enum ('lead', 'caretaker', 'cleaning');
create type public.location_type as enum ('site', 'building', 'zone', 'floor', 'room');
create type public.condition as enum ('unknown', 'good', 'fair', 'poor', 'unsafe');
create type public.asset_lifecycle as enum ('active', 'outOfService', 'retired');
create type public.task_status as enum ('open', 'assigned', 'inProgress', 'blocked', 'review', 'completed', 'cancelled');
create type public.priority as enum ('low', 'normal', 'high', 'critical');
create type public.issue_status as enum ('new', 'triaged', 'linked', 'resolved', 'dismissed');
create type public.issue_kind as enum ('defect', 'dirty', 'missing', 'hazard');
create type public.geo_source as enum ('gwr', 'manual', 'demo');
create type public.asset_event_type as enum ('created', 'moved', 'conditionChanged', 'issueReported', 'orderCompleted', 'edited', 'retired');
create type public.control_kind as enum ('playground', 'safety', 'fire', 'technical', 'grounds', 'cleaning');
create type public.sync_status as enum ('applied', 'rejected');

-- Kennungen kommen vom Gerät (UUID) oder aus der Demo («b01-werk»): kurz, ohne Sonderzeichen.
create domain public.ident as text check (value ~ '^[A-Za-z0-9_-]{1,64}$');

-- ---------------------------------------------------------------------------------------------------------------
-- Mandant
create table public.organizations (
  id public.ident primary key,
  name text not null check (length(btrim(name)) between 1 and 200),
  locale text not null default 'de-CH',
  timezone text not null default 'Europe/Zurich',
  is_demo boolean not null default false,
  day_end text check (day_end ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0)
);

create table public.members (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  -- Leer für Personen ohne eigenes Konto (z. B. nur auf einem geteilten Gerät). Ohne Konto kein Lesezugriff.
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  role public.role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  unique (org_id, user_id)
);
create index members_user_idx on public.members (user_id, org_id) where active;

create table public.locations (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  parent_id public.ident,
  type public.location_type not null,
  name text not null check (length(btrim(name)) between 1 and 200),
  code text not null check (length(btrim(code)) between 1 and 40),
  archived_at timestamptz,
  egid text check (egid ~ '^[1-9]\d{0,8}$'),
  lat numeric(9, 6) check (lat between 45.7 and 47.9),
  lon numeric(9, 6) check (lon between 5.8 and 10.6),
  addresses text[] not null default '{}',
  geo_source public.geo_source,
  geo_retrieved_at timestamptz,
  aliases text[] not null default '{}' check (cardinality(aliases) <= 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  foreign key (org_id, parent_id) references public.locations (org_id, id),
  check ((lat is null) = (lon is null)),
  check (egid is null or type = 'building'),
  check ((type = 'site') = (parent_id is null)),
  check (parent_id is distinct from id)
);
create index locations_parent_idx on public.locations (org_id, parent_id);

create table public.assets (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  asset_tag text not null check (length(btrim(asset_tag)) between 1 and 40),
  qr_token text not null check (qr_token ~ '^[A-Za-z0-9]{16,64}$'),
  name text not null check (length(btrim(name)) between 1 and 200),
  category text not null check (length(btrim(category)) between 1 and 80),
  location_id public.ident not null,
  serial_number text check (length(serial_number) <= 120),
  manufacturer text check (length(manufacturer) <= 120),
  condition public.condition not null default 'unknown',
  assessed_at timestamptz,
  lifecycle public.asset_lifecycle not null default 'active',
  notes text check (length(notes) <= 4000),
  acquired_year integer check (acquired_year between 1950 and 2100),
  lifespan_years integer check (lifespan_years between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  unique (org_id, asset_tag),
  unique (org_id, qr_token),
  foreign key (org_id, location_id) references public.locations (org_id, id)
);
create index assets_location_idx on public.assets (org_id, location_id);

create table public.attachments (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  -- Pfad im privaten Speicher «fotos»: <org_id>/<id>
  storage_path text not null,
  mime text not null check (mime in ('image/jpeg', 'image/webp', 'image/png')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_by public.ident not null,
  created_at timestamptz not null default now(),
  primary key (org_id, id),
  unique (storage_path),
  check (storage_path = org_id || '/' || id),
  foreign key (org_id, created_by) references public.members (org_id, id)
);

create table public.work_orders (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  source_issue_id public.ident,
  location_id public.ident not null,
  asset_id public.ident,
  title text not null check (length(btrim(title)) between 1 and 200),
  priority public.priority not null default 'normal',
  status public.task_status not null default 'open',
  owner_id public.ident,
  due_at timestamptz,
  blocked_reason text check (length(blocked_reason) <= 2000),
  completion_summary text check (length(completion_summary) <= 4000),
  evidence_photo_ids text[] not null default '{}',
  reviewed_by_id public.ident,
  cancel_reason text check (length(cancel_reason) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  foreign key (org_id, location_id) references public.locations (org_id, id),
  foreign key (org_id, asset_id) references public.assets (org_id, id),
  foreign key (org_id, owner_id) references public.members (org_id, id),
  foreign key (org_id, reviewed_by_id) references public.members (org_id, id),
  -- Regeln aus ADR 0003, als zweites Netz
  check (status <> 'blocked' or blocked_reason is not null),
  check (status <> 'cancelled' or cancel_reason is not null),
  check (status not in ('assigned', 'inProgress', 'blocked', 'review') or owner_id is not null),
  check (status not in ('review', 'completed') or completion_summary is not null),
  check (priority <> 'critical' or status not in ('review', 'completed') or cardinality(evidence_photo_ids) > 0),
  check (priority <> 'critical' or status <> 'completed' or (reviewed_by_id is not null and reviewed_by_id is distinct from owner_id))
);
create index work_orders_owner_idx on public.work_orders (org_id, owner_id) where status not in ('completed', 'cancelled');
create index work_orders_location_idx on public.work_orders (org_id, location_id);

create table public.issues (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  location_id public.ident not null,
  asset_id public.ident,
  reporter_id public.ident not null,
  description text not null check (length(btrim(description)) between 1 and 4000),
  hazard boolean not null default false,
  kind public.issue_kind,
  status public.issue_status not null default 'new',
  photo_ids text[] not null default '{}',
  related_order_id public.ident,
  dismiss_reason text check (length(dismiss_reason) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  foreign key (org_id, location_id) references public.locations (org_id, id),
  foreign key (org_id, asset_id) references public.assets (org_id, id),
  foreign key (org_id, reporter_id) references public.members (org_id, id),
  foreign key (org_id, related_order_id) references public.work_orders (org_id, id) deferrable initially deferred,
  check (kind is distinct from 'hazard' or hazard),
  check (status <> 'dismissed' or dismiss_reason is not null)
);
create index issues_location_idx on public.issues (org_id, location_id);
create index issues_open_idx on public.issues (org_id, status) where status in ('new', 'triaged');

alter table public.work_orders
  add foreign key (org_id, source_issue_id) references public.issues (org_id, id) deferrable initially deferred;

create table public.order_events (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  order_id public.ident not null,
  action text not null check (action ~ '^[a-zA-Z]{1,40}$'),
  from_status public.task_status,
  to_status public.task_status not null,
  actor_id public.ident not null,
  note text check (length(note) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version = 0),
  primary key (org_id, id),
  foreign key (org_id, order_id) references public.work_orders (org_id, id) on delete cascade,
  foreign key (org_id, actor_id) references public.members (org_id, id)
);
create index order_events_order_idx on public.order_events (org_id, order_id, created_at);

create table public.asset_events (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  asset_id public.ident not null,
  type public.asset_event_type not null,
  summary text not null check (length(summary) <= 2000),
  actor_id public.ident not null,
  related_order_id public.ident,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version = 0),
  primary key (org_id, id),
  foreign key (org_id, asset_id) references public.assets (org_id, id) on delete cascade,
  foreign key (org_id, actor_id) references public.members (org_id, id),
  foreign key (org_id, related_order_id) references public.work_orders (org_id, id)
);
create index asset_events_asset_idx on public.asset_events (org_id, asset_id, created_at);

create table public.control_plans (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  name text not null check (length(btrim(name)) between 3 and 200),
  kind public.control_kind not null,
  location_id public.ident not null,
  interval_days integer not null check (interval_days between 1 and 366),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 200),
  active boolean not null default true,
  last_run_at timestamptz,
  next_due_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  foreign key (org_id, location_id) references public.locations (org_id, id)
);

create table public.control_runs (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  plan_id public.ident not null,
  location_id public.ident not null,
  actor_id public.ident not null,
  finished_at timestamptz not null,
  results jsonb not null check (jsonb_typeof(results) = 'array'),
  defect_order_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version = 0),
  primary key (org_id, id),
  foreign key (org_id, plan_id) references public.control_plans (org_id, id),
  foreign key (org_id, location_id) references public.locations (org_id, id),
  foreign key (org_id, actor_id) references public.members (org_id, id)
);
create index control_runs_plan_idx on public.control_runs (org_id, plan_id, finished_at);

-- Postausgang: jede vom Gerät gesendete Operation genau einmal (Idempotenzschlüssel des Geräts).
-- Die Antwort steht hier, damit ein erneutes Senden dieselbe Antwort bekommt und die App eine
-- Gefahrenmeldung erst nach Bestätigung als zugestellt zeigt (ADR 0002).
create table public.sync_operations (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  client_operation_id uuid not null,
  member_id public.ident not null,
  entity text not null check (entity ~ '^[a-zA-Z]{1,40}$'),
  entity_id public.ident not null,
  kind text not null check (kind ~ '^[a-zA-Z.]{1,60}$'),
  expected_version integer,
  status public.sync_status not null,
  error text check (length(error) <= 200),
  received_at timestamptz not null default now(),
  primary key (org_id, client_operation_id),
  foreign key (org_id, member_id) references public.members (org_id, id)
);
create index sync_operations_member_idx on public.sync_operations (org_id, member_id, received_at desc);

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger
-- Änderungen: Kennung und Mandant bleiben, Version steigt genau um eins, Zeitstempel kommt vom Server.
create function private.guard_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id then
    raise exception 'id_immutable' using errcode = '42501';
  end if;
  if tg_table_name <> 'organizations' and new.org_id is distinct from old.org_id then
    raise exception 'org_immutable' using errcode = '42501';
  end if;
  if new.version <> old.version + 1 then
    raise exception 'version_conflict' using errcode = '40001',
      detail = format('%s %s: erwartet %s, erhalten %s', tg_table_name, old.id, old.version + 1, new.version);
  end if;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

-- Verlauf: wird nur ergänzt, nie geändert oder gelöscht (ausser mit dem ganzen Mandanten).
create function private.append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old; -- Kaskade beim Löschen eines Mandanten oder Auftrags
  end if;
  raise exception '% ist unveränderlich', tg_table_name using errcode = '42501';
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations', 'members', 'locations', 'assets', 'work_orders', 'issues', 'control_plans'] loop
    execute format('create trigger guard_update before update on public.%I for each row execute function private.guard_update()', t);
  end loop;
  foreach t in array array['order_events', 'asset_events', 'control_runs', 'attachments', 'sync_operations'] loop
    execute format('create trigger append_only before update or delete on public.%I for each row execute function private.append_only()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Hilfsfunktionen für RLS. SECURITY DEFINER, damit die Abfrage auf members nicht selbst wieder RLS auslöst.
create function private.member_id(p_org text) returns text
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m
  where m.org_id = p_org and m.user_id = (select auth.uid()) and m.active
$$;

create function private.member_role(p_org text) returns public.role
language sql stable security definer set search_path = '' as $$
  select m.role from public.members m
  where m.org_id = p_org and m.user_id = (select auth.uid()) and m.active
$$;

create function private.is_member(p_org text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.active
  )
$$;

revoke all on function private.member_id(text), private.member_role(text), private.is_member(text) from public;
grant execute on function private.member_id(text), private.member_role(text), private.is_member(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte: zuerst alles weg (Supabase vergibt in public sonst Vollrechte an anon und authenticated), dann nur Lesen.
do $$
declare t text;
begin
  foreach t in array array['organizations', 'members', 'locations', 'assets', 'attachments', 'work_orders', 'issues',
                           'order_events', 'asset_events', 'control_plans', 'control_runs', 'sync_operations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Lesen: Mitglieder des Mandanten
create policy "Mitglieder lesen ihren Mandanten" on public.organizations
  for select to authenticated using (private.is_member(id));

do $$
declare t text;
begin
  foreach t in array array['members', 'locations', 'assets', 'attachments', 'issues', 'asset_events', 'control_plans', 'control_runs'] loop
    execute format('create policy "Mitglieder lesen" on public.%I for select to authenticated using (private.is_member(org_id))', t);
  end loop;
end $$;

-- Aufträge: Leitung und Hauswartung sehen alle, die Reinigung nur die eigenen (Recht order.viewAll).
create policy "Aufträge nach Rolle" on public.work_orders
  for select to authenticated using (
    private.member_role(org_id) in ('lead', 'caretaker')
    or (owner_id is not null and owner_id = private.member_id(org_id))
  );

-- Verlauf eines Auftrags: sichtbar, wenn der Auftrag sichtbar ist (RLS von work_orders greift in der Unterabfrage).
create policy "Verlauf sichtbarer Aufträge" on public.order_events
  for select to authenticated using (
    exists (select 1 from public.work_orders w where w.org_id = order_events.org_id and w.id = order_events.order_id)
  );

-- Postausgang: jede Person sieht nur ihre eigenen Operationen (Zustellbestätigung).
create policy "Eigene Operationen" on public.sync_operations
  for select to authenticated using (member_id = private.member_id(org_id));

-- ---------------------------------------------------------------------------------------------------------------
-- Fotos: privater Speicher, Pfad <org_id>/<attachment_id>. Hochladen dürfen Mitglieder nur in ihren Mandanten,
-- ändern oder löschen niemand ausser dem Server. Ausgeliefert wird nur über signierte Adressen.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 10485760, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Fotos lesen im eigenen Mandanten" on storage.objects
  for select to authenticated using (
    bucket_id = 'fotos' and private.is_member((storage.foldername(name))[1])
  );

create policy "Fotos hochladen in den eigenen Mandanten" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'fotos'
    and array_length(storage.foldername(name), 1) = 1
    and private.is_member((storage.foldername(name))[1])
    and storage.filename(name) ~ '^[A-Za-z0-9_-]{1,64}$'
  );
