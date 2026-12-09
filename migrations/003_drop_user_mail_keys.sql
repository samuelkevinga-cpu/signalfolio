-- Per-user email keys are no longer supported; mail is configured once on the server.
alter table alert_settings drop column if exists resend_api_key;
