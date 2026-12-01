-- a—real · Erstes echtes Team anlegen (im Supabase-Dashboard unter «SQL Editor» ausführen).
--
-- Vorher: unter Authentication → Users jede Person mit «Add user» anlegen (E-Mail, Passwort, «Auto Confirm»).
-- Dann hier die drei Werte oben anpassen und ausführen. Danach meldet sich die Leitung in der App an,
-- richtet unter «Areal» das Areal ein, und alle Geräte gleichen sich ab.
--
-- Das Skript ist wiederholbar: bestehende Einträge bleiben, fehlende kommen dazu.

do $$
declare
  v_org_id   text := 'roggwil';                     -- kurz, nur a–z, 0–9, Bindestrich; ändert sich nie mehr
  v_org_name text := 'Primarschule Roggwil';        -- Name des Teams, wie er in der App steht
  v_people   jsonb := '[
    {"email": "leitung@example.ch",  "name": "M. Keller",  "role": "lead"},
    {"email": "hauswart@example.ch", "name": "A. Brunner", "role": "caretaker"}
  ]';                                               -- role: lead (Leitung), caretaker (Hauswartung), cleaning (Reinigung)
  p jsonb;
  v_user uuid;
begin
  insert into public.organizations (id, name) values (v_org_id, v_org_name) on conflict (id) do nothing;
  for p in select * from jsonb_array_elements(v_people) loop
    select id into v_user from auth.users where lower(email) = lower(p ->> 'email');
    if v_user is null then
      raise exception 'Kein Konto für % – zuerst unter Authentication → Users anlegen', p ->> 'email';
    end if;
    insert into public.members (org_id, id, user_id, display_name, role)
    values (v_org_id, 'p-' || substr(replace(v_user::text, '-', ''), 1, 12), v_user, p ->> 'name', (p ->> 'role')::public.role)
    on conflict (org_id, user_id) do nothing;
    raise notice 'ok  % (%)', p ->> 'name', p ->> 'email';
  end loop;
end $$;
