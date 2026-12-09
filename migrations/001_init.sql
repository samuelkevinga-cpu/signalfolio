create table users (
  id serial primary key,
  email text not null unique,
  password_hash text not null,
  display_mode text not null default 'usd' check (display_mode in ('usd', 'percent')),
  onboarded boolean not null default false,
  language text not null default 'en' check (language in ('en', 'es', 'pt')),
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id integer not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions(user_id);

create table portfolios (
  user_id integer primary key references users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table alert_settings (
  user_id integer primary key references users(id) on delete cascade,
  email text,
  enabled boolean not null default true,
  drop_pct numeric not null default 7,
  window_days integer not null default 5,
  min_roic numeric not null default 12,
  max_net_debt_to_fcf numeric not null default 3,
  max_margin_decline_bps numeric not null default 200,
  resend_api_key text,
  updated_at timestamptz not null default now()
);

create table alert_events (
  id serial primary key,
  user_id integer not null references users(id) on delete cascade,
  ticker text not null,
  dedupe_key text not null unique,
  status text not null,
  detail jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now()
);
create index alert_events_user_idx on alert_events(user_id, created_at desc);

create table market_cache (
  cache_key text primary key,
  data jsonb not null,
  fetched_at timestamptz not null default now()
);
