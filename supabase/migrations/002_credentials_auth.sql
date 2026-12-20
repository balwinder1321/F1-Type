-- FORMULA TYPING - Migration 002: Secure Credential Authentication
-- Adds optional email & scrypt password_hash columns for credential sign-in
-- alongside Firebase Google Sign-In. Protected by RLS (service_role only).

alter table public.players
  add column if not exists email text unique,
  add column if not exists password_hash text;

alter table public.players
  alter column firebase_uid drop not null;

create index if not exists idx_players_email on public.players(email);
