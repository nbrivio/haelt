-- a—real · Absprünge des Areals (ADR 0028)
--
-- Die Leitung hinterlegt beim Areal Absprünge zu anderen Werkzeugen (Gebäudeleittechnik, Schulkalender, Shop).
-- Alle im Team sehen sie auf der Startseite. Nur https, höchstens 12, Name höchstens 40 Zeichen.

alter table public.locations
  add column links jsonb not null default '[]'::jsonb;

alter table public.locations
  add constraint locations_links_check check (
    jsonb_typeof(links) = 'array'
    and jsonb_array_length(links) <= 12
    and (type = 'site' or jsonb_array_length(links) = 0)
    and length(links::text) <= 8000
    and not jsonb_path_exists(links, '$[*] ? (!(@.url like_regex "^https://[^\\s]+$") || !(@.title.type() == "string"))')
  );
