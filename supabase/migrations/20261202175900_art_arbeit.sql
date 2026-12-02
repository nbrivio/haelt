-- a—real · Neue Art «work» (wiederkehrende Arbeit ohne Checkliste, ADR 0026).
-- Eigene Migration: ein neuer Enum-Wert darf in derselben Transaktion nicht verwendet werden.
alter type public.control_kind add value if not exists 'work';
