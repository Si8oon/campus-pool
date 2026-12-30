create table public.pool_rooms (
  id text primary key,
  data jsonb not null,
  rev int not null default 0,
  created_at timestamptz not null default now()
);
-- No public policies: only your server, using the secret key, can read or write.
alter table public.pool_rooms enable row level security;
grant select, insert, update on public.pool_rooms to service_role;
