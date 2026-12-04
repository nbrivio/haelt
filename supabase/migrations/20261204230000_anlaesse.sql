-- a—real · Anlässe auf dem Areal (ADR 0033)
--
-- Leichter Belegungsplan: Vermietung, Schulanlass, Sonstiges, mit Ort, Zeit, Veranstalter und Notiz.
-- Gelöscht wird weich (cancelled_at), damit der Prüfpfad vollständig bleibt.

create table public.events (
  org_id public.ident not null references public.organizations (id) on delete cascade,
  id public.ident not null,
  title text not null check (length(title) between 1 and 80),
  kind text not null check (kind in ('rental', 'school', 'other')),
  location_id public.ident not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  organizer text check (length(organizer) <= 80),
  note text check (length(note) <= 500),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  primary key (org_id, id),
  foreign key (org_id, location_id) references public.locations (org_id, id),
  check (ends_at > starts_at)
);
create index events_when on public.events (org_id, starts_at) where cancelled_at is null;
create index events_changes_idx on public.events (org_id, updated_at);

create trigger stamp_insert before insert on public.events for each row execute function private.stamp_insert();
create trigger guard_update before update on public.events for each row execute function private.guard_update();
create trigger zz_audit after insert or update or delete on public.events for each row execute function audit.capture();

alter table public.events enable row level security;
alter table public.events force row level security;
revoke all on public.events from anon, authenticated, public;
grant select on public.events to authenticated;
grant all on public.events to service_role;
create policy "Mitglieder lesen" on public.events for select to authenticated using (private.is_member(org_id));
