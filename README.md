# SignalFolio

Portfolio intelligence dashboard (`index.html`) served as a multi-user web app: accounts, per-user portfolios, a USD or percentages-only privacy mode, "solid company on sale" email alerts, and English / Spanish / Portuguese.

## Run locally

```bash
npm install
npm start            # http://localhost:3000
```

With no `DATABASE_URL`, the server uses an embedded Postgres (PGlite) stored in `.pglite/`. Set `DATABASE_URL` to use a real Postgres; `npm start` applies `migrations/*.sql` first.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (optional locally) |
| `RESEND_API_KEY` | Server-wide email key; users can also paste their own in Settings |
| `ALERT_FROM_EMAIL` | Sender, default `SignalFolio Alerts <onboarding@resend.dev>` |
| `PUBLIC_URL` | Base URL used for links in alert emails |
| `SEC_USER_AGENT` | Contact string sent to SEC EDGAR (required by their fair-access policy) |
| `DISABLE_ALERT_SCHEDULER=1` | Turn off the 30-minute alert job |

## How it works

- **Auth**: email + password, hashed with scrypt (random 16-byte salt per user). Sessions are random 256-bit tokens in an `HttpOnly`, `SameSite=Lax` (and `Secure` over HTTPS) cookie; only the token's SHA-256 is stored. Sign-in and sign-up are rate-limited per IP, and state-changing requests must be same-origin JSON.
- **Data**: each account's portfolio is one JSON document in `portfolios`. For the built-in research tickers only the user's own fields (amount, targets, thesis, exit rule) are stored; the dashboard's research content is merged in on load. Edits autosave.
- **Privacy mode**: the server converts holdings to weights that sum to 100, removes invested capital and share prices, and scrubs any dollar amount from stored text. The UI hides dollar views and replaces any remaining dollar figure with `•••`. Switching back to USD asks for a total value and converts the weights.
- **Alerts** (`lib/alerts.js`): every 30 minutes on weekdays, each user's holdings are checked against daily closes from Yahoo Finance and annual 10-K fundamentals from SEC EDGAR. An email is sent when the drop over N trading days exceeds the threshold *and* operating margin is stable, ROIC is above the minimum, net debt / FCF is manageable and the thesis is not flagged. Missing data never passes a check. Alerts are deduplicated per ticker per trading day. Email goes through [Resend](https://resend.com).
- **Languages**: server pages and emails use `lib/i18n.js`. The dashboard is translated at runtime by `public/i18n.js` from `public/i18n/{es,pt}.json`, and numbers, currency and dates are reformatted for `es-ES` / `pt-BR`. To refresh the dictionaries after changing dashboard copy, run `node scripts/i18n-extract.mjs strings.json` against a running server, then `node scripts/i18n-translate.mjs strings.json`. Hand corrections live in `scripts/i18n-overrides.json`.

## Deploy

`render.yaml` defines a free Render web service plus a free Postgres database (Render dashboard → New → Blueprint → this repository). Set `RESEND_API_KEY` and `PUBLIC_URL` there.
