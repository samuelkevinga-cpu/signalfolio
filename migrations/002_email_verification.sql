alter table users add column email_verified boolean not null default false;
-- Accounts created before verification existed stay usable.
update users set email_verified = true;

create table email_codes (
  user_id integer primary key references users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  sent_at timestamptz not null default now(),
  window_start timestamptz not null default now(),
  sends_in_window integer not null default 1
);

create table app_config (
  key text primary key,
  value text not null
);

-- Email is configured once on the server; per-user provider keys are no longer used.
update alert_settings set resend_api_key = null;
