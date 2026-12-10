-- SEC filings job queue: one row per filing we decided to look at.
create table if not exists sec_jobs (
  accession text primary key,
  cik integer not null,
  form text not null,
  filed date not null,
  report_date date,
  items text[] not null default '{}',
  doc_url text,
  status text not null default 'pending' check (status in ('pending', 'done', 'error', 'skipped')),
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists sec_jobs_status_idx on sec_jobs(status, filed);
create index if not exists sec_jobs_cik_idx on sec_jobs(cik, filed desc);

-- Gzipped section text, kept only for the few most recent filings per company and section.
create table if not exists filing_sections (
  accession text not null,
  section text not null,
  cik integer not null,
  family text not null,
  filed date not null,
  report_date date,
  words integer not null,
  body bytea not null,
  primary key (accession, section)
);
create index if not exists filing_sections_lookup_idx on filing_sections(cik, family, section, report_date desc);

-- What the rules flagged. Shared by every user who holds or watches the company.
create table if not exists narrative_events (
  id serial primary key,
  cik integer not null,
  accession text not null,
  form text not null,
  filed date not null,
  kind text not null check (kind in ('item', 'rewrite', 'tone')),
  key text not null,
  severity text not null check (severity in ('red', 'amber', 'info')),
  detail jsonb not null default '{}'::jsonb,
  url text,
  summary jsonb,
  summary_provider text,
  summary_model text,
  summary_attempts integer not null default 0,
  created_at timestamptz not null default now(),
  unique (accession, kind, key)
);
create index if not exists narrative_events_cik_idx on narrative_events(cik, filed desc);

alter table alert_settings add column if not exists digest_enabled boolean not null default true;
alter table alert_settings add column if not exists urgent_enabled boolean not null default true;
alter table alert_settings add column if not exists last_digest_at timestamptz;
alter table alert_settings add column if not exists last_urgent_at timestamptz;
