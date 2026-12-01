-- Prüft Mandantentrennung, Rechte und die Regeln als zweites Netz.
-- Läuft auf einem leeren Postgres nach supabase-nachbildung.sql und allen Migrationen (scripts/db-test.sh).
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t;
grant usage on schema t to anon, authenticated, service_role;

-- Erwartet, dass q mit dem SQLSTATE state scheitert.
create function t.fails(q text, state text, label text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlstate <> state then
      raise exception 'FEHLER %: erwartet %, erhalten % (%)', label, state, sqlstate, sqlerrm;
    end if;
    raise notice 'ok  %', label;
    return;
  end;
  raise exception 'FEHLER %: lief durch, erwartet %', label, state;
end $$;

create function t.eq(actual bigint, expected bigint, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FEHLER %: erwartet %, erhalten %', label, expected, actual;
  end if;
  raise notice 'ok  %', label;
end $$;

create function t.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false)
$$;
grant execute on all functions in schema t to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Ausgangslage (als Eigentümer, wie der Server mit dem Dienstschlüssel)
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000a001'), -- Leitung A
  ('00000000-0000-0000-0000-00000000a002'), -- Reinigung A
  ('00000000-0000-0000-0000-00000000a003'), -- Hauswartung A, inaktiv
  ('00000000-0000-0000-0000-00000000b001'), -- Leitung B
  ('00000000-0000-0000-0000-00000000c001'); -- ohne Mandant

insert into public.organizations (id, name) values ('org-a', 'Schule A'), ('org-b', 'Schule B');
insert into public.members (org_id, id, user_id, display_name, role, active) values
  ('org-a', 'm-lead',  '00000000-0000-0000-0000-00000000a001', 'Leitung A', 'lead', true),
  ('org-a', 'm-clean', '00000000-0000-0000-0000-00000000a002', 'Reinigung A', 'cleaning', true),
  ('org-a', 'm-care',  '00000000-0000-0000-0000-00000000a003', 'Hauswart A', 'caretaker', false),
  ('org-a', 'm-ohne',  null, 'Ohne Konto', 'caretaker', true),
  ('org-b', 'm-lead',  '00000000-0000-0000-0000-00000000b001', 'Leitung B', 'lead', true);

insert into public.locations (org_id, id, parent_id, type, name, code) values
  ('org-a', 'site', null, 'site', 'Anlage A', 'A'),
  ('org-a', 'b01', 'site', 'building', 'Haus 1', 'B01'),
  ('org-b', 'site', null, 'site', 'Anlage B', 'B');

insert into public.work_orders (org_id, id, location_id, title, status, owner_id) values
  ('org-a', 'w-clean', 'b01', 'Boden', 'assigned', 'm-clean'),
  ('org-a', 'w-lead', 'b01', 'Storen', 'assigned', 'm-lead'),
  ('org-a', 'w-offen', 'b01', 'Licht', 'open', null),
  ('org-b', 'w-b', 'site', 'Tor', 'open', null);

insert into public.order_events (org_id, id, order_id, action, from_status, to_status, actor_id) values
  ('org-a', 'e1', 'w-clean', 'assign', 'open', 'assigned', 'm-lead'),
  ('org-a', 'e2', 'w-lead', 'assign', 'open', 'assigned', 'm-lead');

insert into public.sync_operations (org_id, client_operation_id, member_id, entity, entity_id, kind, status) values
  ('org-a', '11111111-1111-1111-1111-111111111111', 'm-lead', 'issue', 'i1', 'create', 'applied'),
  ('org-a', '22222222-2222-2222-2222-222222222222', 'm-clean', 'issue', 'i2', 'create', 'applied');

\echo '— Mandantentrennung in der Datenbank'
select t.fails($q$insert into public.locations (org_id, id, parent_id, type, name, code) values ('org-b', 'x', 'b01', 'building', 'X', 'X')$q$,
  '23503', 'Ort in B mit Eltern aus A');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, owner_id, status) values ('org-b', 'w9', 'site', 'X', 'm-clean', 'assigned')$q$,
  '23503', 'Auftrag in B an Person aus A');
select t.fails($q$insert into public.locations (org_id, id, parent_id, type, name, code) values ('org-a', 'b../x', 'site', 'room', 'X', 'X')$q$,
  '23514', 'Kennung mit Sonderzeichen');

\echo '— Regeln als zweites Netz'
select t.fails($q$update public.work_orders set title = 'Neu' where org_id = 'org-a' and id = 'w-lead'$q$, '40001', 'Änderung ohne neue Version');
select t.fails($q$update public.work_orders set title = 'Neu', version = 5 where org_id = 'org-a' and id = 'w-lead'$q$, '40001', 'Version springt');
update public.work_orders set title = 'Storen Zimmer 104', version = 1 where org_id = 'org-a' and id = 'w-lead';
select t.eq((select version from public.work_orders where org_id = 'org-a' and id = 'w-lead'), 1, 'Änderung mit Version +1');
select t.fails($q$update public.work_orders set org_id = 'org-b', version = 2 where org_id = 'org-a' and id = 'w-lead'$q$, '42501', 'Mandant wechseln');
select t.fails($q$update public.order_events set note = 'x' where id = 'e1'$q$, '42501', 'Verlauf ändern');
select t.fails($q$delete from public.order_events where id = 'e1'$q$, '42501', 'Verlauf löschen');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, priority, status, owner_id, completion_summary) values ('org-a', 'k1', 'b01', 'Geländer', 'critical', 'review', 'm-lead', 'erledigt')$q$,
  '23514', 'Kritisch in Prüfung ohne Foto');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, priority, status, owner_id, completion_summary, evidence_photo_ids, reviewed_by_id) values ('org-a', 'k2', 'b01', 'Geländer', 'critical', 'completed', 'm-lead', 'erledigt', '{f1}', 'm-lead')$q$,
  '23514', 'Kritisch abgeschlossen, selbst geprüft');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, status) values ('org-a', 'k3', 'b01', 'X', 'blocked')$q$,
  '23514', 'Blockiert ohne Grund und ohne Person');
select t.fails($q$insert into public.issues (org_id, id, location_id, reporter_id, description, hazard, kind) values ('org-a', 'i9', 'b01', 'm-lead', 'Kabel', false, 'hazard')$q$,
  '23514', 'Art Gefahr ohne Gefahrenmeldung');
select t.fails($q$insert into public.attachments (org_id, id, storage_path, mime, size_bytes, created_by) values ('org-a', 'f1', 'org-b/f1', 'image/jpeg', 100, 'm-lead')$q$,
  '23514', 'Foto mit Pfad in fremdem Mandanten');
select t.fails($q$insert into public.attachments (org_id, id, storage_path, mime, size_bytes, created_by) values ('org-a', 'f2', 'org-a/f2', 'image/svg+xml', 100, 'm-lead')$q$,
  '23514', 'Foto als SVG');

\echo '— Leitung A'
select t.as_user('00000000-0000-0000-0000-00000000a001');
set role authenticated;
select t.eq((select count(*) from public.organizations), 1, 'sieht nur den eigenen Mandanten');
select t.eq((select count(*) from public.locations where org_id = 'org-b'), 0, 'sieht keine Orte von B');
select t.eq((select count(*) from public.work_orders), 3, 'sieht alle Aufträge von A');
select t.eq((select count(*) from public.order_events), 2, 'sieht den ganzen Verlauf');
select t.eq((select count(*) from public.sync_operations), 1, 'sieht nur eigene Operationen');
select t.fails($q$insert into public.locations (org_id, id, parent_id, type, name, code) values ('org-a', 'b02', 'site', 'building', 'Haus 2', 'B02')$q$,
  '42501', 'schreibt nicht direkt in Tabellen');
select t.fails($q$update public.work_orders set title = 'x', version = 2 where id = 'w-lead'$q$, '42501', 'ändert nicht direkt');
select t.fails($q$delete from public.work_orders where id = 'w-offen'$q$, '42501', 'löscht nicht direkt');
select t.eq((select count(*) from public.members where org_id = 'org-b'), 0, 'Hilfsfunktion verrät keinen fremden Mandanten');
reset role;

\echo '— Reinigung A'
select t.as_user('00000000-0000-0000-0000-00000000a002');
set role authenticated;
select t.eq((select count(*) from public.work_orders), 1, 'sieht nur den eigenen Auftrag');
select t.eq((select count(*) from public.order_events), 1, 'sieht nur den Verlauf des eigenen Auftrags');
select t.eq((select count(*) from public.locations), 2, 'sieht alle Orte von A');
reset role;

\echo '— Inaktiv, ohne Mandant, anonym'
select t.as_user('00000000-0000-0000-0000-00000000a003');
set role authenticated;
select t.eq((select count(*) from public.locations), 0, 'inaktive Person sieht nichts');
reset role;
select t.as_user('00000000-0000-0000-0000-00000000c001');
set role authenticated;
select t.eq((select count(*) from public.organizations), 0, 'ohne Mandant sieht nichts');
select t.eq((select count(*) from public.members), 0, 'ohne Mandant sieht keine Personen');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select t.fails('select count(*) from public.organizations', '42501', 'anonym: kein Zugriff');
select t.fails('select count(*) from public.work_orders', '42501', 'anonym: keine Aufträge');
reset role;

\echo '— Fotos'
select t.as_user('00000000-0000-0000-0000-00000000a001');
set role authenticated;
insert into storage.objects (bucket_id, name) values ('fotos', 'org-a/f-1');
select t.eq((select count(*) from storage.objects), 1, 'lädt in den eigenen Mandanten hoch');
select t.fails($q$insert into storage.objects (bucket_id, name) values ('fotos', 'org-b/f-2')$q$, '42501', 'nicht in fremden Mandanten');
select t.fails($q$insert into storage.objects (bucket_id, name) values ('fotos', 'org-a/sub/f-3')$q$, '42501', 'keine Unterordner');
select t.fails($q$insert into storage.objects (bucket_id, name) values ('fotos', 'org-a/../org-b/f')$q$, '42501', 'kein Ausbruch aus dem Pfad');
update storage.objects set name = 'org-a/f-9';
delete from storage.objects;
reset role;
select t.eq((select count(*) from storage.objects where name = 'org-a/f-1'), 1, 'ändert und löscht keine Fotos');
set role authenticated;
reset role;
select t.as_user('00000000-0000-0000-0000-00000000b001');
set role authenticated;
select t.eq((select count(*) from storage.objects), 0, 'Leitung B sieht Fotos von A nicht');
reset role;

\echo '— Der Speicher ist privat'
select t.eq((select count(*) from storage.buckets where id = 'fotos' and not public and file_size_limit = 10485760), 1, 'Fotos privat, höchstens 10 MB');

\echo 'Alle Prüfungen bestanden.'
