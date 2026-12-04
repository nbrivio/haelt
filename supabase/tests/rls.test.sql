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

\echo '— Abgleich und Betrieb (Migration 2)'
insert into public.contacts (org_id, id, name, phone) values ('org-a', 'c1', 'Heizung AG', '071 000 00 11'), ('org-b', 'c1', 'Lift AG', null);
insert into public.stock_items (org_id, id, name, unit, quantity, min_quantity, location_id) values ('org-a', 's1', 'WC-Papier', 'Rollen', 10, 20, 'b01');
insert into public.stock_movements (org_id, id, item_id, reason, delta, quantity_after, actor_id) values ('org-a', 'sm1', 's1', 'count', 10, 10, 'm-lead');
insert into public.absences (org_id, id, member_id, deputy_id, starts_at, ends_at) values ('org-a', 'ab1', 'm-clean', 'm-lead', now(), now() + interval '7 days');
select t.eq((select count(*) from public.contacts where updated_at > now() - interval '1 minute'), 2, 'Anlegen setzt den Zeitstempel des Servers');
select t.fails($q$insert into public.contacts (org_id, id, name, phone) values ('org-a', 'c2', 'X AG', 'abc')$q$, '23514', 'Telefonnummer wird geprüft');
select t.fails($q$update public.stock_movements set delta = 99$q$, '42501', 'Lagerbewegungen sind unveränderlich');
select t.fails($q$insert into public.absences (org_id, id, member_id, deputy_id, starts_at, ends_at) values ('org-a', 'ab2', 'm-lead', 'm-lead', now(), now() + interval '1 day')$q$, '23514', 'Vertretung ist eine andere Person');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, status, owner_id, wait_contact_id) values ('org-a', 'w-w', 'b01', 'X', 'assigned', 'm-lead', 'c1')$q$, '23514', '«Wartet auf Firma» nur bei blockierten Aufträgen');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, wait_contact_id, owner_id, status, blocked_reason) values ('org-b', 'w-x', 'site', 'X', 'c9', 'm-lead', 'blocked', 'Firma')$q$, '23503', 'Firma aus fremdem Mandanten unmöglich');
insert into public.work_orders (org_id, id, location_id, title, repeat, repeat_of) values ('org-a', 'w-r1', 'b01', 'Abfall', '{"unit":"week","every":1}', 'w-offen');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, repeat_of) values ('org-a', 'w-r2', 'b01', 'Abfall', 'w-offen')$q$, '23505', 'Wiederholen: genau ein Nachfolger');
select t.fails($q$insert into public.work_orders (org_id, id, location_id, title, repeat) values ('org-a', 'w-r3', 'b01', 'X', '{"unit":"year","every":1}')$q$, '23514', 'Wiederholen: nur Tag, Woche, Monat');
select t.fails($q$update public.locations set report_token = 'kurz', version = version + 1 where org_id = 'org-a' and id = 'b01'$q$, '23514', 'QR-Schlüssel mit Mindestlänge');
select t.as_user('00000000-0000-0000-0000-00000000a002');
set role authenticated;
select t.eq((select count(*) from public.contacts), 1, 'Reinigung A sieht nur Firmen aus A');
select t.eq((select count(*) from public.stock_items), 1, 'Reinigung A sieht das Lager');
select t.eq((select count(*) from public.absences), 1, 'Reinigung A sieht Abwesenheiten');
select t.fails($q$insert into public.stock_movements (org_id, id, item_id, reason, delta, quantity_after, actor_id) values ('org-a', 'sm2', 's1', 'take', -1, 9, 'm-clean')$q$, '42501', 'kein direktes Schreiben ins Lager');
select t.fails('select count(*) from private.external_reports', '42501', 'Mengenbegrenzung nicht lesbar');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select t.fails('select count(*) from public.contacts', '42501', 'anonym: keine Firmen');
reset role;

\echo '— Wiederkehrende Arbeit (Migration 3)'
insert into public.control_plans (org_id, id, name, kind, location_id, interval_days, items, next_due_at, schedule, estimate_minutes, owner_id)
values ('org-a', 'rw1', 'Rasen mähen', 'work', 'b01', 7, '[]', now(), '{"unit":"week","every":1,"seasonFrom":4,"seasonTo":10}', 90, 'm-lead');
select t.eq((select count(*) from public.control_plans where id = 'rw1'), 1, 'Arbeit ohne Checkliste möglich');
select t.fails($q$insert into public.control_plans (org_id, id, name, kind, location_id, interval_days, items, next_due_at, schedule) values ('org-a', 'rw2', 'X Y', 'work', 'b01', 7, '[]', now(), '{"unit":"fortnight","every":1}')$q$, '23514', 'Rhythmus nur Tag, Woche, Monat, Jahr');
select t.fails($q$insert into public.control_plans (org_id, id, name, kind, location_id, interval_days, items, next_due_at, owner_id) values ('org-b', 'rw3', 'X Y', 'work', 'site', 7, '[]', now(), 'm-clean')$q$, '23503', 'Zuständige Person aus fremdem Mandanten unmöglich');
select t.fails($q$insert into public.control_plans (org_id, id, name, kind, location_id, interval_days, items, next_due_at, estimate_minutes) values ('org-a', 'rw4', 'X Y', 'work', 'b01', 7, '[]', now(), 0)$q$, '23514', 'Einsatz mindestens eine Minute');
insert into public.control_plans (org_id, id, name, kind, location_id, interval_days, items, next_due_at, schedule)
values ('org-a', 'rw5', 'Öffnungsrunde', 'work', 'b01', 1, '[]', now(), '{"unit":"day","every":1,"workdays":true}');
select t.eq((select count(*) from public.control_plans where id = 'rw5'), 1, 'Nur werktags möglich');
select t.fails($q$insert into public.control_plans (org_id, id, name, kind, location_id, interval_days, items, next_due_at, schedule) values ('org-a', 'rw6', 'X Y', 'work', 'b01', 1, '[]', now(), '{"unit":"day","every":1,"workdays":"ja"}')$q$, '23514', 'Werktage nur ja oder nein');

\echo '— Absprünge des Areals (Migration 4)'
update public.locations set links = '[{"title":"Heizung","url":"https://heizung.example.ch/anlage"}]', version = version + 1 where org_id = 'org-a' and id = 'site';
select t.eq((select jsonb_array_length(links) from public.locations where org_id = 'org-a' and id = 'site'), 1, 'Absprung beim Areal');
select t.fails($q$update public.locations set links = '[{"title":"X","url":"javascript:alert(1)"}]', version = version + 1 where org_id = 'org-a' and id = 'site'$q$, '23514', 'Absprung nur mit https');
select t.fails($q$update public.locations set links = '[{"title":"X","url":"https://a.ch"}]', version = version + 1 where org_id = 'org-a' and id = 'b01'$q$, '23514', 'Absprünge nur beim Areal');

\echo '— Sicherheit: Verschlüsselung und Prüfpfad (Migration 5)'
reset role;
select set_config('request.jwt.claims', '', false);
insert into public.issues (org_id, id, location_id, reporter_id, description, hazard, reporter_contact)
values ('org-a', 'i-ext', 'b01', 'm-lead', 'Fenster klemmt', false, 'R. Muster, 071 000 00 00');
select t.eq((select count(*) from public.issues where id = 'i-ext' and reporter_contact is null and reporter_contact_enc is not null), 1, 'Kontakt liegt nur verschlüsselt vor');
select t.eq((select count(*) from public.issues where id = 'i-ext' and position('Muster' in encode(reporter_contact_enc, 'escape')) > 0), 0, 'Kein Klartext im verschlüsselten Feld');
select t.as_user('00000000-0000-0000-0000-00000000a001');
set role authenticated;
select t.eq((select count(*) from (select public.reporter_contact('org-a', 'i-ext') as c) x where c = 'R. Muster, 071 000 00 00'), 1, 'Leitung liest den Kontakt');
select t.eq((select count(*) from audit.log where org_id = 'org-a' and op = 'READ' and row_id = 'i-ext'), 1, 'Lesen des Kontakts ist protokolliert');
select t.eq((select count(*) from audit.log where org_id = 'org-b'), 0, 'Leitung A sieht keinen Prüfpfad von B');
select t.eq((select count(*) from audit.verify('org-a') v where v.ok), 1, 'Hash-Kette von A ist intakt');
select t.fails($q$select * from audit.verify('org-b')$q$, '42501', 'Kette von B nur für Leitung B');
reset role;
select t.as_user('00000000-0000-0000-0000-00000000a002');
set role authenticated;
select t.eq((select count(*) from (select public.reporter_contact('org-a', 'i-ext') as c) x where c is null), 1, 'Reinigung liest keinen Kontakt');
select t.eq((select count(*) from audit.log), 0, 'Reinigung sieht keinen Prüfpfad');
select t.fails($q$insert into audit.log (org_id, tbl, row_id, op, actor, hash) values ('org-a', 'x', 'x', 'INSERT', 'x', '\x00')$q$, '42501', 'Niemand schreibt direkt in den Prüfpfad');
reset role;
select set_config('request.jwt.claims', '', false);
select t.eq((select count(*) from audit.log where org_id = 'org-a' and tbl = 'issues' and row_id = 'i-ext' and op = 'INSERT' and changed ->> 'reporter_contact_enc' = '[verschlüsselt]'), 1, 'Prüfpfad enthält keinen Kontakt');
select t.fails($q$update audit.log set actor = 'x' where org_id = 'org-a'$q$, '42501', 'Prüfpfad unveränderbar (ändern)');
select t.fails($q$delete from audit.log where org_id = 'org-a'$q$, '42501', 'Prüfpfad unveränderbar (löschen)');
select t.fails($q$truncate audit.log$q$, '42501', 'Prüfpfad unveränderbar (leeren)');
-- Manipulation wird erkannt: Schutz kurz aus (nur ein Superuser kann das), Eintrag ändern, Kette prüfen
alter table audit.log disable trigger audit_log_no_update;
update audit.log set actor = 'gefälscht' where id = (select min(id) from audit.log where org_id = 'org-a');
alter table audit.log enable trigger audit_log_no_update;
select t.eq((select count(*) from audit.verify('org-a') v where not v.ok and v.first_broken is not null), 1, 'Manipulation wird erkannt');

\echo '— Anlässe (Migration 6)'
reset role;
select set_config('request.jwt.claims', '', false);
insert into public.events (org_id, id, title, kind, location_id, starts_at, ends_at) values ('org-a', 'ev1', 'Training', 'rental', 'b01', now(), now() + interval '2 hours');
select t.fails($q$insert into public.events (org_id, id, title, kind, location_id, starts_at, ends_at) values ('org-a', 'ev2', 'X', 'rental', 'b01', now(), now() - interval '1 hour')$q$, '23514', 'Ende nach Beginn');
select t.fails($q$insert into public.events (org_id, id, title, kind, location_id, starts_at, ends_at) values ('org-b', 'ev3', 'X', 'rental', 'b01', now(), now() + interval '1 hour')$q$, '23503', 'Ort aus fremdem Mandanten unmöglich');
select t.eq((select count(*) from audit.log where org_id = 'org-a' and tbl = 'events' and row_id = 'ev1'), 1, 'Anlass im Prüfpfad');
select t.as_user('00000000-0000-0000-0000-00000000b001');
set role authenticated;
select t.eq((select count(*) from public.events), 0, 'Leitung B sieht keine Anlässe von A');
select t.fails($q$insert into public.events (org_id, id, title, kind, location_id, starts_at, ends_at) values ('org-b', 'ev4', 'X', 'rental', 'site', now(), now() + interval '1 hour')$q$, '42501', 'Geräte schreiben nicht direkt');
reset role;

\echo 'Alle Prüfungen bestanden.'
