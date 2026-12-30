-- OAuth credentials and one-time states are accessed exclusively by the
-- server-side function. No browser role has access to either table.
create table public.google_drive_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_account_id text not null,
  encrypted_refresh_token text not null,
  updated_at timestamptz not null default now()
);
create table public.google_drive_oauth_states (
  state text primary key,
  code_verifier text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.google_drive_connections enable row level security;
alter table public.google_drive_oauth_states enable row level security;
revoke all on public.google_drive_connections from public, anon, authenticated;
revoke all on public.google_drive_oauth_states from public, anon, authenticated;
grant select, insert, update, delete on public.google_drive_connections to service_role;
grant select, insert, update, delete on public.google_drive_oauth_states to service_role;
