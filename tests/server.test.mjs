// End-to-end through the real HTTP server (embedded Postgres, no network): sign-up terms,
// theme persistence, empty onboarding, target validation and the dashboard shell.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3900 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
let server;
let cookie = "";

before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, PORT: String(PORT), PGLITE_DIR: mkdtempSync(join(tmpdir(), "sf-srv-")), DATABASE_URL: "", DISABLE_ALERT_SCHEDULER: "1", DISABLE_SCREEN_SCHEDULER: "1", BREVO_API_KEY: "", RESEND_API_KEY: "", SMTP_URL: "", EMAIL_PREVIEW_CODES: "" },
    stdio: "pipe",
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/healthz`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
});
after(() => server?.kill());

async function call(path, body, method = body ? "POST" : "GET", extra = {}) {
  const res = await fetch(BASE + path, { method, redirect: "manual", headers: { cookie, ...(body ? { "content-type": "application/json" } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.getSetCookie?.() ?? [];
  for (const c of set) {
    const [kv] = c.split(";");
    const [k] = kv.split("=");
    cookie = [...cookie.split("; ").filter((x) => x && !x.startsWith(`${k}=`)), kv].join("; ");
  }
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, text, location: res.headers.get("location") };
}

test("signed-out home is a short landing page", async () => {
  const r = await call("/", null, "GET", { cookie: "", "accept-language": "en" });
  assert.equal(r.status, 200);
  assert.match(r.text, /A cold look at a portfolio from fundamentals and filing changes/);
  assert.match(r.text, /Not investment advice/);
  assert.match(r.text, /href="\/signup"/);
  assert.match(r.text, /href="\/signin"/);
  assert.match(r.text, /id="theme-select"/);
  assert.match(r.text, /id="lang-select"/);
  assert.doesNotMatch(r.text, /id="auth-form"/);
  assert.match(r.text, /id="close-stage"/);
  assert.match(r.text, /home-frames\/light-01\.png/);
  assert.match(r.text, /Scroll to close the portfolio/);
  assert.doesNotMatch(r.text, /Closed portfolio|Cartera cerrada|Carteira fechada|Portfolio closed/);
  const homeJs = await call("/public/home.js", null, "GET", { cookie: "" });
  assert.equal(homeJs.status, 200);
  assert.match(homeJs.text, /requestAnimationFrame/);
  assert.match(homeJs.text, /addEventListener\("scroll"/);
  assert.match(r.text, /About us/);
  assert.match(r.text, /Follow us/);
  assert.match(r.text, /hello@signalfolio\.example/);
  assert.match(r.text, /© 2026 SignalFolio/);
  const about = await call("/about", null, "GET", { cookie: "" });
  assert.equal(about.status, 200);
  assert.match(about.text, /About us/);
  const contact = await call("/contact", null, "GET", { cookie: "" });
  assert.equal(contact.status, 200);
  assert.match(contact.text, /placeholder/);
  const es = await call("/", null, "GET", { cookie: "", "accept-language": "es" });
  assert.match(es.text, /Una mirada fría a una cartera/);
  assert.match(es.text, /lang="es"/);
  assert.doesNotMatch(es.text, /Cartera cerrada|Closed portfolio/);
  const pt = await call("/", null, "GET", { cookie: "", "accept-language": "pt" });
  assert.match(pt.text, /Um olhar frio sobre uma carteira/);
  assert.doesNotMatch(pt.text, /Carteira fechada|Closed portfolio/);
  const dark = await call("/", null, "GET", { cookie: "sf_theme=dark" });
  assert.match(dark.text, /data-theme-pref="dark"/);
  const stock = await fetch(`${BASE}/stock/TSLA`, { redirect: "manual" });
  assert.equal(stock.status, 303);
  assert.equal(stock.headers.get("location"), "/signin");
  const hover = await fetch(`${BASE}/api/stock/hover?s=TSLA`);
  assert.equal(hover.status, 401);
});

test("theme cookie is applied before sign-in", async () => {
  const r = await call("/signin", null, "GET", { cookie: "sf_theme=dark" });
  assert.match(r.text, /<html lang="en" data-theme-pref="dark">/);
  assert.match(r.text, /prefers-color-scheme: dark/);
  assert.match(r.text, /\/public\/theme\.css/);
  const plain = await call("/signin", null, "GET", { cookie: "" });
  assert.match(plain.text, /<html lang="en">/);
});

test("sign-up requires accepting the Terms and stores the chosen theme", async () => {
  const email = `t${Date.now()}@example.com`;
  const no = await call("/api/signup", { email, password: "longenough1", theme: "dark" });
  assert.equal(no.status, 400);
  assert.equal(no.data.error, "terms");
  const ok = await call("/api/signup", { email, password: "longenough1", theme: "dark", acceptTerms: true });
  assert.equal(ok.status, 200);
  const v = await call("/api/verify", { code: ok.data.previewCode });
  assert.equal(v.status, 200);
  const secure = await fetch(`${BASE}/api/signin`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-proto": "https" },
    body: JSON.stringify({ email, password: "longenough1" }),
  });
  const sessionCookie = (secure.headers.getSetCookie?.() ?? []).join("\n");
  assert.equal(secure.status, 200);
  assert.match(sessionCookie, /sf_session=/);
  assert.match(sessionCookie, /HttpOnly/);
  assert.match(sessionCookie, /Secure/);
  assert.doesNotMatch(sessionCookie, /@/);
  assert.equal(v.data.redirect, "/onboarding");
  const me = await call("/api/me");
  assert.equal(me.data.theme, "dark");
});

test("onboarding starts empty and can be skipped to an empty dashboard", async () => {
  const page = await call("/onboarding");
  assert.equal(page.status, 200);
  assert.doesNotMatch(page.text, /Microsoft Corp\.|Berkshire Hathaway|Nike, Inc\./);
  assert.match(page.text, /data-theme-pref="dark"/);
  const skip = await call("/api/settings/portfolio", { mode: "usd", holdings: [], skip: true });
  assert.equal(skip.status, 200);
  const p = await call("/api/portfolio");
  assert.deepEqual(p.data.holdings, []);
  assert.equal(p.data.netInvestedCapital, undefined);
  const alerts = await call("/api/alerts/settings");
  assert.equal(alerts.data.enabled, false);
  assert.equal(alerts.data.journal_reviews, false);
  const ignored = await call("/api/alerts/settings", { email: alerts.data.email, enabled: false, journal_reviews: "yes" });
  assert.equal(ignored.status, 200);
  assert.equal((await call("/api/alerts/settings")).data.journal_reviews, false);
  assert.equal((await call("/api/alerts/settings", { email: alerts.data.email, enabled: false, journal_reviews: true })).status, 200);
  assert.equal((await call("/api/alerts/settings")).data.journal_reviews, true);
  assert.equal((await call("/api/alerts/settings", { email: alerts.data.email, enabled: false, journal_reviews: false })).status, 200);
  assert.equal((await call("/api/alerts/settings")).data.journal_reviews, false);
  const reviews = await call("/api/journal/reviews");
  assert.equal(reviews.status, 200);
  assert.equal(reviews.data.benchmark, "SPY");
  assert.deepEqual(reviews.data.entries, []);
});

test("target weights must add up to 100%", async () => {
  const bad = await call("/api/settings/portfolio", { mode: "usd", holdings: [{ ticker: "AAA", value: 10, targetPct: 60 }, { ticker: "BBB", value: 10, targetPct: 45 }] });
  assert.equal(bad.status, 400);
  assert.equal(bad.data.error, "targets");
  const good = await call("/api/settings/portfolio", { mode: "usd", holdings: [{ ticker: "AAA", value: 10, targetPct: 60 }, { ticker: "BBB", value: 10, targetPct: 40 }] });
  assert.equal(good.status, 200);
});

test("theme changes are saved to the account", async () => {
  const r = await call("/api/theme", { theme: "light" });
  assert.equal(r.status, 200);
  assert.equal((await call("/api/me")).data.theme, "light");
  assert.equal((await call("/api/theme", { theme: "neon" })).status, 400);
  const settings = await call("/settings");
  assert.match(settings.text, /name="theme" value="light"[^>]*checked/);
});

test("dashboard shell has the theme, localized strings and no sample data", async () => {
  const home = await call("/");
  assert.equal(home.status, 303);
  assert.equal(home.location, "/app");
  const r = await call("/app");
  assert.equal(r.status, 200);
  assert.match(r.text, /<html lang="en" data-theme-pref="light">/);
  assert.match(r.text, /window\.SF_STRINGS = \{/);
  assert.match(r.text, /6- and 12-month journal review emails/);
  for (const sample of ["20.5", "investor@signalfolio.app", "Timing Alpha", "Reverse DCF", "Thesis Intact", "Fwd P/E"]) assert.ok(!r.text.includes(sample), sample);
});

test("responses carry security headers and refuse oversized bodies", async () => {
  const https = await fetch(`${BASE}/healthz`, { headers: { "x-forwarded-proto": "https" } });
  assert.match(https.headers.get("content-security-policy"), /default-src 'self'/);
  assert.match(https.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(https.headers.get("x-frame-options"), "DENY");
  assert.equal(https.headers.get("x-content-type-options"), "nosniff");
  assert.equal(https.headers.get("referrer-policy"), "same-origin");
  assert.match(https.headers.get("strict-transport-security") ?? "", /max-age=15552000/);
  const http = await fetch(`${BASE}/healthz`);
  assert.equal(http.headers.get("strict-transport-security"), null);
  const oversized = await fetch(`${BASE}/api/signin`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "a@b.co", password: "x".repeat(300 * 1024) }),
  });
  assert.equal(oversized.status, 413);
});

test("sign-in and public pages are rate limited", async () => {
  const headers = { "content-type": "application/json", "cf-connecting-ip": "203.0.113.50" };
  const body = JSON.stringify({ email: "nobody-rate@example.com", password: "not-a-real-password" });
  for (let i = 0; i < 8; i++) assert.equal((await fetch(`${BASE}/api/signin`, { method: "POST", headers, body })).status, 401);
  assert.equal((await fetch(`${BASE}/api/signin`, { method: "POST", headers, body })).status, 429);
  const pageHeaders = { "cf-connecting-ip": "203.0.113.51" };
  for (let i = 0; i < 60; i++) assert.equal((await fetch(`${BASE}/robots.txt`, { headers: pageHeaders })).status, 200);
  assert.equal((await fetch(`${BASE}/robots.txt`, { headers: pageHeaders })).status, 429);
});
