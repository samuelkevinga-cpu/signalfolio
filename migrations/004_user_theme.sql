alter table users add column if not exists theme text not null default 'system' check (theme in ('system', 'light', 'dark'));
alter table users add column if not exists terms_accepted_at timestamptz;
-- Alerts are opt-in for new accounts; existing settings are left as they are.
alter table alert_settings alter column enabled set default false;
