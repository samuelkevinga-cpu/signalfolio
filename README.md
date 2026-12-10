# SignalFolio

Portfolio intelligence dashboard (`index.html`) served as a multi-user web app: accounts, per-user portfolios, a USD or percentages-only privacy mode, "solid company on sale" email alerts, and English / Spanish / Portuguese.

## Run locally

```bash
npm install
npm start            # http://localhost:3000
```

Variables can also go in a `.env` file next to `server.js` (git-ignored; `npm start` loads it).

With no `DATABASE_URL`, the server uses an embedded Postgres (PGlite) stored in `.pglite/`. Set `DATABASE_URL` to use a real Postgres; `npm start` applies `migrations/*.sql` first.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (optional locally) |
| `BREVO_API_KEY` | Email via the [Brevo](https://www.brevo.com) HTTPS API (`xkeysib-…`). Free 300/day, needs only a verified sender address. Recommended on Render free, which blocks outbound SMTP. One server-wide setting; users never enter keys |
| `RESEND_API_KEY` | Email via [Resend](https://resend.com) (`re_…`); used if `BREVO_API_KEY` is unset |
| `SMTP_URL` | Last fallback, e.g. `smtps://user:app-password@smtp.gmail.com:465`. Does not work on hosts that block SMTP ports (Render free) |
| `MAIL_FROM` | Sender, e.g. `SignalFolio <alerts@yourdomain.com>` (must be allowed by the provider) |
| `EMAIL_PREVIEW_CODES=0` | Disable preview mode (see below) |
| `CODE_PEPPER` | Optional secret for hashing verification codes (otherwise generated and stored in the DB) |
| `PUBLIC_URL` | Base URL used for links in alert emails |
| `CRON_SECRET` | Enables `POST /cron/alerts` and `POST /cron/screen` with `Authorization: Bearer <secret>` (for cron-job.org / GitHub Actions) |
| `OPERATOR_NAME`, `CONTACT_EMAIL` | Shown in the Terms and Privacy pages |
| `DISABLE_SCREEN_SCHEDULER=1` | Turn off the 12-hour Opportunities screen |
| `SEC_USER_AGENT` | Contact string sent to SEC EDGAR (required by their fair-access policy) |
| `DISABLE_ALERT_SCHEDULER=1` | Turn off the 30-minute alert job |

## How it works

- **Auth**: email + password, hashed with scrypt (random 16-byte salt per user). Sessions are random 256-bit tokens in an `HttpOnly`, `SameSite=Lax` (and `Secure` over HTTPS) cookie; only the token's SHA-256 is stored. Sign-in and sign-up are rate-limited per IP, and state-changing requests must be same-origin JSON.
- **Email verification**: a new account must enter a 6-digit code sent to its address before anything else works. Codes are stored only as an HMAC, expire after 10 minutes, allow 5 attempts, and can be resent after 60 seconds (at most 5 per hour). Until `BREVO_API_KEY`, `RESEND_API_KEY` or `SMTP_URL` is set, the server runs in a clearly labelled *preview mode* that shows the code on the verification page instead of emailing it, and alert checks report what *would* be sent.
- **Global data** (`lib/global.js`): quotes, currency, exchange, 52-week range and P/E from Yahoo Finance; annual fundamentals from SEC EDGAR XBRL (10-K / 20-F / 40-F, us-gaap or ifrs-full) when the symbol is an SEC filer, otherwise Yahoo Finance fundamentals; FX to USD from ECB reference rates (Yahoo FX fallback). Each metric records its source and fiscal-year date; anything not computable is returned as unavailable with a reason. Everything is cached in `market_cache`, and stale cache is served (and labelled) when a source fails.
- **Risk Radar / Opportunities** (`lib/global.js` `RULES`, `lib/screen.js`): fixed, published thresholds on margin trend, revenue growth, ROIC (ROE for banks), net debt / FCF, interest coverage, drawdown from the 52-week high and earnings multiple vs. the company's own history. Opportunities screens a fixed universe of large index constituents in the US, Mexico, EU, China, Brazil and other markets every 12 hours. Results are rule matches, not recommendations.
- **Sign-up and onboarding**: sign-up requires accepting the Terms (stored as `terms_accepted_at`). New accounts start with an empty portfolio (onboarding can be skipped) and email alerts switched off. Target weights, when set, must total 100%. Content from the old sample dashboard is stripped from existing accounts on read (`lib/portfolio.js`).
- **Account**: Settings offers a JSON export of all stored data and permanent account deletion (password-confirmed). Terms, Privacy and a not-investment-advice Disclaimer are at `/terms`, `/privacy`, `/disclaimer`.
- **Ticker search**: ticker fields (settings, Add Position, decision journal) suggest matches by symbol or company name from SEC `company_tickers.json` (cached 7 days), falling back to Yahoo Finance search.
- **Data**: each account's portfolio is one JSON document in `portfolios` holding only what the user entered (holdings with amount, target, thesis and exit rule; decision journal; net invested capital). Market data is never stored there. Edits autosave.
- **Privacy mode**: the server converts holdings to weights that sum to 100, removes invested capital and share prices, and scrubs any dollar amount from stored text. The dashboard never renders the user's amounts in this mode (they show as `•••`). Switching back to USD asks for a total value and converts the weights.
- **Alerts** (`lib/alerts.js`): every 30 minutes on weekdays, each user's holdings are checked against daily closes from Yahoo Finance and annual 10-K fundamentals from SEC EDGAR. An email is sent when the drop over N trading days exceeds the threshold *and* operating margin is stable, ROIC is above the minimum, net debt / FCF is manageable and the thesis is not flagged. Missing data never passes a check. Alerts are deduplicated per ticker per trading day. All email (codes and alerts) goes through the one server-side config in `lib/mailer.js`. The settings live in both Settings and the dashboard's Alerts tab; "Send test alert" sends a real email built from live data for the first holding.
- **Languages**: server pages and emails use `lib/i18n.js`; the dashboard (`public/dashboard.js`, `public/research.js`) carries its own English / Spanish / Portuguese strings and formats numbers, currency and dates with `Intl` for `en-US`, `es-ES` and `pt-BR`.
- **Themes**: Light, Dark or System, chosen in Settings (or the header selector before sign-in). The choice is saved on the account (`users.theme`), mirrored to `localStorage` and an `sf_theme` cookie, and applied by an inline script in `<head>` before first paint. Every Tailwind color is a CSS variable from `public/theme.css`, generated by `node scripts/build-theme.mjs`; `tests/theme.test.mjs` checks WCAG AA contrast for both themes. Emails declare `color-scheme` and carry dark styles for clients that support them.
- **Dashboard data**: valuation (P/E, FCF yield, EV/FCF) from the same fundamentals as Risk Radar; concentration (top weights, effective number of holdings, sector / country / currency) from the user's own weights; performance compares today's weights held over 1M–1Y with SPY and QQQ using Yahoo adjusted daily closes (labelled as hypothetical, not the user's actual return); news from Yahoo Finance RSS; filings from SEC EDGAR submissions; next earnings dates from Nasdaq where published, otherwise estimated one year after last year's SEC earnings release and labelled as estimated. The cash plan only distributes new money toward the user's targets (5/25 drift band) and never places trades or estimates taxes.

## Deploy

`render.yaml` defines a free Render web service; use a free Neon Postgres for `DATABASE_URL` (Render's free Postgres expires after 30 days). Render free blocks outbound SMTP (ports 25/465/587), so set `BREVO_API_KEY` and `MAIL_FROM` (a Brevo-verified sender) rather than `SMTP_URL`, plus `PUBLIC_URL`. Put the Render service in the same region as the Neon database. Keep the free service awake and monitored with an UptimeRobot ping to `/healthz`, and trigger `/cron/alerts` and `/cron/screen` from cron-job.org. The full $0 step-by-step guide (hosting, database, email, cron, backups, monitoring, domain, data licensing) is kept with the project docs as `signalfolio-setup-guide.md`.
