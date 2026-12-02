-- a—real · Sicherheit für Prüfungen (ADR 0031)
--
-- 1. Feldverschlüsselung: personenbezogene Angaben (Kontakt bei Meldungen von aussen) liegen nur verschlüsselt
--    in der Datenbank (AES-256 über pgcrypto, Schlüssel im Supabase Vault). Lesen nur die Leitung, über eine Funktion,
--    und jedes Lesen wird protokolliert.
-- 2. Prüfpfad: jede Änderung an Fachdaten landet in audit.log, unveränderbar und pro Mandant als Hash-Kette verknüpft.
--    audit.verify() prüft die Kette (für Revision und Datenschutz-Audit).
-- 3. Aufbewahrung: Kontaktangaben werden nach 180 Tagen gelöscht, sobald die Meldung abgeschlossen ist.
-- Verschlüsselung der ganzen Datenbank auf Platte (AES-256) und TLS bei der Übertragung stellt Supabase bereit.

create extension if not exists pgcrypto with schema extensions;

-- ── Schlüssel ─────────────────────────────────────────────────────────────────
do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'a_real_feldschluessel') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'a_real_feldschluessel', 'Feldverschlüsselung personenbezogener Angaben (ADR 0031)');
  end if;
end $$;

create function private.field_key() returns text
language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'a_real_feldschluessel';
  if k is null then raise exception 'field_key_missing' using errcode = '42501'; end if;
  return k;
end $$;
revoke all on function private.field_key() from public, anon, authenticated, service_role;

-- ── Prüfpfad ──────────────────────────────────────────────────────────────────
create schema audit;
revoke all on schema audit from public;
grant usage on schema audit to authenticated, service_role;

create table audit.log (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  org_id text not null,
  tbl text not null,
  row_id text not null,
  op text not null check (op in ('INSERT', 'UPDATE', 'DELETE', 'READ')),
  actor text not null,
  changed jsonb,
  prev_hash bytea,
  hash bytea not null
);
create index audit_log_org on audit.log (org_id, id desc);
create index audit_log_row on audit.log (org_id, tbl, row_id, id desc);
alter table audit.log enable row level security;
revoke all on audit.log from public, anon, authenticated, service_role;
grant select on audit.log to authenticated, service_role;
create policy audit_lead_reads on audit.log for select to authenticated
  using ((select private.member_role(org_id)) = 'lead');

-- Unveränderbar: auch der Eigentümer kann nichts ändern oder löschen.
create function audit.forbid() returns trigger language plpgsql as $$
begin raise exception 'audit_log_unveraenderbar' using errcode = '42501'; end $$;
create trigger audit_log_no_update before update or delete on audit.log for each row execute function audit.forbid();
create trigger audit_log_no_truncate before truncate on audit.log for each statement execute function audit.forbid();

-- Ein Eintrag mit Hash-Kette pro Mandant (gesperrt pro Mandant, damit die Reihenfolge eindeutig bleibt).
create function audit.append(p_org text, p_tbl text, p_row text, p_op text, p_changed jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_prev bytea; v_at timestamptz := clock_timestamp();
  v_actor text := coalesce(nullif(current_setting('a_real.actor', true), ''), (select auth.uid())::text, current_user);
  v_payload text;
begin
  perform pg_advisory_xact_lock(hashtextextended('audit:' || p_org, 0));
  select l.hash into v_prev from audit.log l where l.org_id = p_org order by l.id desc limit 1;
  v_payload := concat_ws('|', to_char(v_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), p_org, p_tbl, p_row, p_op, v_actor, coalesce(p_changed::text, ''));
  insert into audit.log (at, org_id, tbl, row_id, op, actor, changed, prev_hash, hash)
  values (v_at, p_org, p_tbl, p_row, p_op, v_actor, p_changed, v_prev,
          extensions.digest(coalesce(v_prev, '\x'::bytea) || convert_to(v_payload, 'UTF8'), 'sha256'));
end $$;
revoke all on function audit.append(text, text, text, text, jsonb) from public, anon, authenticated, service_role;

create function audit.capture() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  v_changed jsonb;
  v_org text := coalesce(r ->> 'org_id', case when tg_table_name = 'organizations' then r ->> 'id' end, '');
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(e.key, e.value) into v_changed
      from jsonb_each(r) e where e.key not in ('updated_at', 'version') and (o -> e.key) is distinct from e.value;
    if v_changed is null then return null; end if;
  else
    v_changed := r - 'created_at' - 'updated_at';
  end if;
  -- Verschlüsseltes bleibt verschlüsselt, auch im Prüfpfad
  if v_changed ? 'reporter_contact_enc' then v_changed := jsonb_set(v_changed, '{reporter_contact_enc}', '"[verschlüsselt]"'); end if;
  v_changed := v_changed - 'reporter_contact';
  perform audit.append(v_org, tg_table_name, coalesce(r ->> 'id', ''), tg_op, v_changed);
  return null;
end $$;
revoke all on function audit.capture() from public, anon, authenticated, service_role;

-- Auf allen Fachtabellen (die Befehlsliste sync_operations ist selbst ein Protokoll)
do $$ declare t text; begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'sync_operations' loop
    execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function audit.capture()', t);
  end loop;
end $$;

-- Prüfung der Kette: zählt die Einträge und nennt den ersten, der nicht passt.
create function audit.verify(p_org text) returns table (entries bigint, ok boolean, first_broken bigint)
language plpgsql stable security definer set search_path = '' as $$
declare rec record; v_prev bytea; v_n bigint := 0; v_payload text;
begin
  -- In einer Definer-Funktion ist current_user der Eigentümer; massgebend ist die Rolle der Anfrage (SET ROLE)
  if coalesce(current_setting('role', true), 'none') in ('authenticated', 'anon') and coalesce((select private.member_role(p_org)) = 'lead', false) = false then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  for rec in select * from audit.log l where l.org_id = p_org order by l.id loop
    v_n := v_n + 1;
    v_payload := concat_ws('|', to_char(rec.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), rec.org_id, rec.tbl, rec.row_id, rec.op, rec.actor, coalesce(rec.changed::text, ''));
    if rec.prev_hash is distinct from v_prev
       or rec.hash <> extensions.digest(coalesce(v_prev, '\x'::bytea) || convert_to(v_payload, 'UTF8'), 'sha256') then
      entries := v_n; ok := false; first_broken := rec.id; return next; return;
    end if;
    v_prev := rec.hash;
  end loop;
  entries := v_n; ok := true; first_broken := null; return next;
end $$;
revoke all on function audit.verify(text) from public, anon;
grant execute on function audit.verify(text) to authenticated, service_role;

-- ── Feldverschlüsselung: Kontakt bei Meldungen von aussen ─────────────────────
alter table public.issues add column reporter_contact_enc bytea;

create function private.encrypt_issue_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reporter_contact is not null then
    new.reporter_contact_enc := extensions.pgp_sym_encrypt(new.reporter_contact, private.field_key(), 'cipher-algo=aes256, compress-algo=0');
    new.reporter_contact := null;
  end if;
  return new;
end $$;
revoke all on function private.encrypt_issue_contact() from public, anon, authenticated, service_role;
create trigger aa_issue_contact_encrypt before insert or update of reporter_contact on public.issues
  for each row execute function private.encrypt_issue_contact();

-- Bestand verschlüsseln (Version hochzählen, damit Geräte neu abgleichen)
update public.issues set reporter_contact = reporter_contact, version = version + 1 where reporter_contact is not null;

-- Lesen nur für die Leitung, jedes Lesen im Prüfpfad
create function public.reporter_contact(p_org text, p_issue text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_enc bytea;
begin
  if coalesce((select private.member_role(p_org)) = 'lead', false) = false then return null; end if;
  select i.reporter_contact_enc into v_enc from public.issues i where i.org_id = p_org and i.id = p_issue;
  if v_enc is null then return null; end if;
  perform audit.append(p_org, 'issues', p_issue, 'READ', '{"feld": "reporter_contact"}'::jsonb);
  return extensions.pgp_sym_decrypt(v_enc, private.field_key());
end $$;
revoke all on function public.reporter_contact(text, text) from public, anon;
grant execute on function public.reporter_contact(text, text) to authenticated;

-- ── Aufbewahrung ──────────────────────────────────────────────────────────────
create function private.purge_contacts(p_days integer default 180) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.issues set reporter_contact_enc = null, version = version + 1
   where reporter_contact_enc is not null and status <> 'new' and created_at < now() - make_interval(days => p_days);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.purge_contacts(integer) from public, anon, authenticated;
grant execute on function private.purge_contacts(integer) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('a-real-kontakte-loeschen', '17 3 * * *', 'select private.purge_contacts(180)');
  end if;
end $$;
