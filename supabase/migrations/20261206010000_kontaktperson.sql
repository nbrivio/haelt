-- Firmen: Kontaktperson (ADR 0041, Nachtrag). Freiwillig; bestehende Zeilen bleiben leer.
alter table public.contacts add column if not exists person text check (length(person) <= 120);
