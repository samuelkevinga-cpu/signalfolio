import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "./lib/db.js";
import {
  hashPassword, verifyPassword, createSession, userForToken, destroySession,
  normalizeEmail, isValidEmail, rateLimited, clientIp, SESSION_COOKIE,
} from "./lib/auth.js";
import { redact } from "./lib/redact.js";
import { t, pickLang, langFromHeader, LANGS, LANG_LABELS, fmt } from "./lib/i18n.js";
import { getAlertSettings, evaluateUser, sendTestAlert, startScheduler, runAllAlerts, EmailNotConfigured } from "./lib/alerts.js";
import { timingSafeEqual } from "node:crypto";
import { getPriceHistory } from "./lib/market.js";
import { mailProvider } from "./lib/mailer.js";
import { issueCode, verifyCode, hasLiveCode, previewMode } from "./lib/verification.js";
import { searchTickers } from "./lib/tickers.js";
import { getResearch, evaluateRules, getQuotes, fxToUsd, toYahoo, searchSymbol, RULES, SOURCES } from "./lib/global.js";
import { getScreen, runScreen, startScreenScheduler, regionOf, UNIVERSE } from "./lib/screen.js";
import { legal, legalDoc, LEGAL_UPDATED } from "./lib/legal.js";
import { THEMES, THEME_COOKIE, THEME_HEAD, TAILWIND_HEAD, pickTheme } from "./lib/theme.js";
import { cleanPortfolio, targetsValid } from "./lib/portfolio.js";
import { getPerformance, RANGES } from "./lib/performance.js";
import { getNews, getCalendar } from "./lib/feeds.js";
import { runFilings, queueStats } from "./lib/filings.js";
import { signalsForPortfolio } from "./lib/signals.js";
import { evaluateTests, narrativeFlags, defaultTests } from "./lib/thesis.js";
import { aiStatus, providerChain } from "./lib/ai.js";
import { reviewsForJournal } from "./lib/journalreview.js";
import { homeDocument, footerHtml, simplePageBody, siteCopy } from "./lib/site-pages.js";
import { getStockHover, getStockPage } from "./lib/stock.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const MIME = { ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

const PORTFOLIO_KEYS = ["holdings", "decisionJournal", "netInvestedCapital", "contribution", "watchlist", "cashValue"];
const DASHBOARD_STRINGS = ["alertsTitle", "alertsDesc", "alertEmail", "alertsEnabled", "digestEnabled", "urgentEnabled", "journalReviews", "dropPct", "windowDays", "minRoic", "maxDebt", "maxMarginDecline", "sendTest", "runCheck",
  "recentAlerts", "noAlerts", "sending", "testSent", "checkDone", "statusSent", "statusFailed", "statusTest", "save", "saved", "errGeneric", "emailNotConfigured",
  "mailServerConfigured", "mailServerMissing", "wouldAlert", "searchNoMatches", "searchSearching", "searchHint"];
const MONEY_RE = /(?:US)?\$\s?\d[\d,.]*(?:\s?(?:[kKmMbBtT]\b|bn\b|billion\b|million\b|trillion\b))?\+?/g;

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const isHttps = (req) => req.headers["x-forwarded-proto"] === "https" || req.socket.encrypted;

function cookie(req, name, value, maxAge, httpOnly = true) {
  return [`${name}=${encodeURIComponent(value)}`, "Path=/", `Max-Age=${maxAge}`, "SameSite=Lax", httpOnly ? "HttpOnly" : "", isHttps(req) ? "Secure" : ""]
    .filter(Boolean).join("; ");
}

// Tailwind's browser build compiles on the page, and the screens use inline scripts,
// so script-src cannot drop 'unsafe-inline' or 'unsafe-eval' without restyling the site.
// Everything else stays on this origin: no frames, no plugins, no other script hosts.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.tailwindcss.com 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const BODY_MAX = 256 * 1024;

function securityHeaders(req) {
  const headers = {
    "content-security-policy": CSP,
    "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin",
    "x-frame-options": "DENY",
  };
  if (req && isHttps(req)) headers["strict-transport-security"] = "max-age=15552000";
  return headers;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...securityHeaders(res.req), ...headers });
  res.end(body);
}
const json = (res, status, data, headers = {}) =>
  send(res, status, JSON.stringify(data), { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", ...headers });
const html = (res, body, status = 200, headers = {}) => send(res, status, body, { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", ...headers });
const redirect = (res, to, headers = {}) => send(res, 303, "", { location: to, ...headers });

async function readJson(req, limit = BODY_MAX) {
  const cap = Math.min(limit, BODY_MAX);
  const type = String(req.headers["content-type"] ?? "");
  if (!type.includes("application/json")) throw Object.assign(new Error("Expected JSON"), { status: 415 });
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > cap) throw Object.assign(new Error("Payload too large"), { status: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const PUBLIC_PAGES = new Set(["/", "/signin", "/signup", "/about", "/contact", "/terms", "/privacy", "/disclaimer", "/robots.txt"]);

// ---------------------------------------------------------------------------
// Portfolio storage rules
// ---------------------------------------------------------------------------
function scrubMoney(value) {
  if (typeof value === "string") return value.replace(MONEY_RE, "•••");
  if (Array.isArray(value)) return value.map(scrubMoney);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubMoney(v)]));
  return value;
}

function sanitizePortfolio(input, mode) {
  let data = {};
  for (const key of PORTFOLIO_KEYS) if (input[key] !== undefined) data[key] = input[key];
  data = cleanPortfolio(data);
  data.holdings = (Array.isArray(data.holdings) ? data.holdings : [])
    .filter((h) => h && typeof h.ticker === "string" && h.ticker.trim())
    .slice(0, 100)
    .map((h) => ({ ...h, ticker: h.ticker.trim().toUpperCase().slice(0, 24), value: Math.max(0, Number(h.value) || 0), targetPct: Math.max(0, Math.min(100, Number(h.targetPct) || 0)) }));
  if (mode === "percent") {
    const total = data.holdings.reduce((s, h) => s + h.value, 0);
    data.holdings = data.holdings.map((h) => {
      const { sharePrice, shares, ...rest } = h;
      return { ...rest, value: total > 0 ? Math.round((h.value / total) * 100 * 10000) / 10000 : 0 };
    });
    delete data.netInvestedCapital;
    if (data.contribution !== undefined) data.contribution = Math.min(100, Math.max(0, Number(data.contribution) || 0));
    if (Array.isArray(data.decisionJournal)) data.decisionJournal = data.decisionJournal.map((d) => ({ ...d, price: null, priceAtEntry: null }));
    return scrubMoney(data);
  }
  return data;
}

async function loadPortfolio(userId) {
  return cleanPortfolio((await sql("select data from portfolios where user_id = $1", [userId]))[0]?.data ?? {});
}

async function savePortfolio(userId, data) {
  await sql(
    `insert into portfolios (user_id, data, updated_at) values ($1, $2, now())
     on conflict (user_id) do update set data = excluded.data, updated_at = now()`,
    [userId, JSON.stringify(data)],
  );
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------
const SELECT_CLS = "h-8 pl-2.5 pr-7 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-900 focus:outline-none focus:border-zinc-500";

function langSelect(lang) {
  return `<label class="sr-only" for="lang-select">${esc(t(lang, "language"))}</label>
  <select id="lang-select" onchange="sfSetLang(this.value)" title="${esc(LANG_LABELS[lang])}" class="${SELECT_CLS}">
    ${LANGS.map((l) => `<option value="${l}" ${l === lang ? "selected" : ""}>${l.toUpperCase()}</option>`).join("")}
  </select>`;
}

function themeSelect(lang) {
  return `<label class="sr-only" for="theme-select">${esc(t(lang, "theme"))}</label>
  <select id="theme-select" onchange="sfTheme.set(this.value)" class="${SELECT_CLS}">
    ${THEMES.map((v) => `<option value="${v}">${esc(t(lang, `theme_${v}`))}</option>`).join("")}
  </select>
  <script>document.getElementById('theme-select').value = sfTheme.get();</script>`;
}

const themeAttr = (pref) => (pref ? ` data-theme-pref="${pref}"` : "");

function layout(lang, title, body, { headerRight = "", themePref = null, themeControl = true, pageTitle = null } = {}) {
  return `<!DOCTYPE html>
<html lang="${lang}"${themeAttr(themePref)}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(pageTitle ?? `${title} · SignalFolio`)}</title>
  ${HEAD_META}
  ${THEME_HEAD}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  ${TAILWIND_HEAD}
  <link rel="stylesheet" href="/public/footer.css" />
  <link rel="stylesheet" href="/public/guide.css" />
  <script>
    async function sfSetLang(l){await fetch('/api/language',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({language:l})});location.reload();}
  </script>
</head>
<body class="min-h-screen flex flex-col bg-canvas text-zinc-900">
  <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-zinc-900 focus:text-white focus:text-xs">${esc(t(lang, "skipToContent"))}</a>
  <header class="sf-header">
    <div class="sf-header-inner">
      <a href="/" class="sf-brand">
        <span class="sf-brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>
        </span>
        <span>SignalFolio</span>
      </a>
      <div class="flex items-center gap-2">${headerRight}${themeControl ? themeSelect(lang) : ""}${langSelect(lang)}</div>
    </div>
  </header>
  <div id="main" class="flex-1 flex flex-col">${body}</div>
  ${siteFooter(lang)}
</body>
</html>`;
}

const HEAD_META = `<meta name="description" content="A cold look at a portfolio from fundamentals and filing changes. Information only, not investment advice." />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <meta property="og:title" content="SignalFolio" />
  <meta property="og:description" content="A cold look at a portfolio from fundamentals and filing changes. Not investment advice." />
  <meta property="og:type" content="website" />`;

function siteFooter(lang) {
  return footerHtml(lang);
}

function publicChromePage(lang, themePref, title, body) {
  const c = siteCopy(lang);
  const themeAttr = themePref ? ` data-theme-pref="${themePref}"` : "";
  return `<!DOCTYPE html>
<html lang="${lang}"${themeAttr}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)} · SignalFolio</title>
  ${HEAD_META}
  ${THEME_HEAD}
  <link rel="stylesheet" href="/public/home.css" />
  <link rel="stylesheet" href="/public/footer.css" />
  <link rel="stylesheet" href="/public/guide.css" />
  <script>
    async function sfSetLang(l){await fetch('/api/language',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({language:l})});location.reload();}
  </script>
</head>
<body class="home-page">
  <header class="top">
    <div class="nav">
      <a class="brand" href="/"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></span> SignalFolio</a>
      <div class="nav-right">
        <a class="ghost" href="/signup">${esc(c.create)}</a>
        <a class="ghost" href="/signin">${esc(c.signin)}</a>
        ${themeSelect(lang)}
        ${langSelect(lang)}
      </div>
    </div>
  </header>
  ${body}
  ${footerHtml(lang)}
</body>
</html>`;
}

function legalPage(lang, kind, themePref) {
  const d = legalDoc(lang, kind);
  const L = legal(lang);
  return layout(lang, d.title, `
  <main class="flex-1 px-4 py-10">
    <article class="legal-card max-w-2xl mx-auto bg-white rounded-xl border border-zinc-200 p-6 sm:p-8">
      <h1 class="text-2xl font-semibold tracking-tight">${esc(d.title)}</h1>
      <p class="text-xs text-zinc-500 mt-1">${esc(L.updated)}: ${fmt.date(lang, LEGAL_UPDATED)}</p>
      ${d.sections.map(([h, p], i) => `<section class="mt-6"><h2 class="text-sm font-semibold text-zinc-900">${i + 1}. ${esc(h)}</h2><p class="text-sm text-zinc-600 leading-relaxed mt-1">${esc(p)}</p></section>`).join("")}
      <p class="mt-8"><a href="/" class="text-sm font-semibold text-zinc-900 hover:underline">← ${esc(L.back)}</a></p>
    </article>
  </main>`, { themePref });
}

function errorPage(lang, status, themePref = null) {
  const L = legal(lang);
  const nf = status === 404;
  return layout(lang, nf ? L.notFoundTitle : L.errorTitle, `
  <main class="flex-1 flex items-center justify-center px-4 py-16">
    <div class="text-center max-w-sm">
      <p class="font-mono text-5xl font-bold text-zinc-400">${status}</p>
      <h1 class="mt-3 text-xl font-semibold tracking-tight">${esc(nf ? L.notFoundTitle : L.errorTitle)}</h1>
      <p class="mt-1 text-sm text-zinc-500">${esc(nf ? L.notFoundBody : L.errorBody)}</p>
      <a href="/" class="mt-6 inline-flex px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold">${esc(L.goHome)}</a>
    </div>
  </main>`, { themePref });
}

const HOME_FEATURES = ["Filings", "Valuation", "Concentration", "Watch", "Alerts"];

function homePage(lang, themePref) {
  const features = HOME_FEATURES.map((key) => `<li class="rounded-xl border border-zinc-200 bg-white p-2.5 sm:p-3">
        <h2 class="text-xs font-semibold tracking-tight">${esc(t(lang, `home${key}Title`))}</h2>
        <p class="text-[11px] sm:text-xs text-zinc-500 leading-relaxed mt-1">${esc(t(lang, `home${key}Body`))}</p>
      </li>`).join("");
  return layout(lang, t(lang, "homeNote"), `
  <main class="flex-1 flex flex-col justify-center px-4 sm:px-6 py-4 sm:py-6">
    <div class="max-w-5xl mx-auto w-full">
      <h1 class="text-2xl sm:text-4xl font-semibold tracking-tight leading-tight max-w-3xl">${esc(t(lang, "homeLead"))}</h1>
      <p class="mt-3 text-sm font-medium text-zinc-500">${esc(t(lang, "homeNote"))}</p>
      <div class="mt-6 flex flex-col sm:flex-row gap-2">
        <a href="/signup" class="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold">${esc(t(lang, "signUp"))}</a>
        <a href="/signin" class="inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold">${esc(t(lang, "signIn"))}</a>
      </div>
      <ul class="mt-5 sm:mt-8 grid grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-3">${features}</ul>
    </div>
  </main>`, { themePref, pageTitle: "SignalFolio" });
}

function authPage(lang, kind, themePref) {
  const isUp = kind === "signup";
  const title = isUp ? t(lang, "createTitle") : t(lang, "welcomeBack");
  const errors = { terms: t(lang, "errTerms"), invalid: t(lang, "errInvalid"), email: t(lang, "errEmail"), password: t(lang, "errPassword"), taken: t(lang, "errTaken"), rate: t(lang, "errRate"), generic: t(lang, "errGeneric") };
  return layout(lang, isUp ? t(lang, "signUp") : t(lang, "signIn"), `
  <main class="flex-1 flex items-start sm:items-center justify-center px-4 py-10">
    <div class="w-full max-w-sm">
      <h1 class="text-[22px] font-bold tracking-tight text-center">${esc(title)}</h1>
      <p class="text-sm text-zinc-500 mt-1.5 text-center">${esc(t(lang, "tagline"))}</p>
      <form id="auth-form" class="auth-card mt-6 bg-white rounded-2xl border border-zinc-200 p-7 space-y-4" novalidate>
        <div>
          <label for="email" class="block text-xs font-medium text-zinc-700 mb-1">${esc(t(lang, "email"))}</label>
          <input id="email" name="email" type="email" autocomplete="email" required class="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-500" />
        </div>
        <div>
          <label for="password" class="block text-xs font-medium text-zinc-700 mb-1">${esc(t(lang, "password"))}</label>
          <input id="password" name="password" type="password" autocomplete="${isUp ? "new-password" : "current-password"}" required minlength="8" class="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-500" />
          ${isUp ? `<p class="text-[11px] text-zinc-400 mt-1">${esc(t(lang, "passwordHint"))}</p>` : ""}
        </div>
        ${isUp ? `<label class="flex items-start gap-2.5 text-xs text-zinc-600 leading-relaxed">
          <input id="accept-terms" type="checkbox" required class="mt-0.5 w-4 h-4 accent-zinc-900 shrink-0" />
          <span>${t(lang, "acceptTerms", { terms: `<a class="font-semibold text-zinc-900 underline underline-offset-2" href="/terms" target="_blank">${esc(legal(lang).links.terms)}</a>`, privacy: `<a class="font-semibold text-zinc-900 underline underline-offset-2" href="/privacy" target="_blank">${esc(legal(lang).links.privacy)}</a>`, disclaimer: `<a class="font-semibold text-zinc-900 underline underline-offset-2" href="/disclaimer" target="_blank">${esc(legal(lang).links.disclaimer)}</a>` })}</span>
        </label>` : ""}
        <p id="auth-error" role="alert" class="hidden text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"></p>
        <button id="auth-submit" type="submit" class="w-full py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold disabled:opacity-60 disabled:cursor-wait">${esc(isUp ? t(lang, "signUp") : t(lang, "signIn"))}</button>
      </form>
      <p class="text-sm text-zinc-500 mt-4 text-center">
        ${esc(isUp ? t(lang, "haveAccount") : t(lang, "noAccount"))}
        <a class="font-semibold text-zinc-900 hover:underline" href="${isUp ? "/signin" : "/signup"}">${esc(isUp ? t(lang, "signIn") : t(lang, "signUp"))}</a>
      </p>
    </div>
  </main>
  <script>
    const ERR = ${JSON.stringify(errors)};
    document.getElementById('auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = document.getElementById('auth-error');
      const submit = document.getElementById('auth-submit');
      box.classList.add('hidden');
      const terms = document.getElementById('accept-terms');
      if (terms && !terms.checked) { box.textContent = ERR.terms; box.classList.remove('hidden'); terms.focus(); return; }
      submit.disabled = true;
      const res = await fetch('/api/${isUp ? "signup" : "signin"}', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: document.getElementById('email').value, password: document.getElementById('password').value, language: '${lang}', theme: window.sfTheme?.get(), acceptTerms: Boolean(document.getElementById('accept-terms')?.checked) }) })
        .catch(() => ({ ok: false, json: async () => ({}) }));
      const data = await res.json().catch(() => ({}));
      if (res.ok) { if (data.previewCode) sessionStorage.setItem('sf_preview_code', data.previewCode); location.href = data.redirect; return; }
      box.textContent = ERR[data.error] || ERR.generic;
      box.classList.remove('hidden');
      submit.disabled = false;
    });
  </script>`, { themePref });
}

function maskEmail(email) {
  const [local, domain] = String(email).split("@");
  return `${local.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, local.length - 2)))}@${domain}`;
}

function verifyPage(user, cooldownLeft = 0) {
  const lang = user.language;
  const L = (k, v) => esc(t(lang, k, v));
  const S = Object.fromEntries(["errWrongCode", "errExpired", "errTooManyAttempts", "errNoCode", "errCooldown", "errTooManySends", "errSendFailed", "errRate", "errGeneric", "codeSent", "resendIn", "resendCode"].map((k) => [k, t(lang, k)]));
  return layout(lang, t(lang, "verifyTitle"), `
  <main class="flex-1 flex items-start sm:items-center justify-center px-4 py-10">
    <div class="w-full max-w-sm">
      <h1 class="text-[22px] font-bold tracking-tight text-center">${L("verifyTitle")}</h1>
      <p class="text-sm text-zinc-500 mt-1.5 leading-relaxed text-center">${L("verifyIntro", { email: maskEmail(user.email) })}</p>
      <div id="preview-box" class="hidden mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <p class="text-[11px] text-amber-900 leading-relaxed">${L("previewBanner")}</p>
        <p id="preview-code" class="mt-2 font-mono text-2xl font-bold tracking-[0.35em] text-amber-950" translate="no"></p>
      </div>
      <form id="verify-form" class="auth-card mt-5 bg-white rounded-2xl border border-zinc-200 p-7 space-y-4" novalidate>
        <div>
          <label for="code" class="block text-xs font-medium text-zinc-700 mb-1">${L("verifyCode")}</label>
          <input id="code" name="code" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" maxlength="6" required
            class="w-full px-3 py-3 rounded-lg border border-zinc-200 text-center font-mono text-2xl tracking-[0.5em] focus:outline-none focus:border-zinc-500" placeholder="······" translate="no" />
        </div>
        <p id="verify-error" role="alert" class="hidden text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"></p>
        <p id="verify-info" role="status" class="hidden text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"></p>
        <button id="verify-submit" type="submit" class="w-full py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold">${L("verifySubmit")}</button>
        <button id="resend" type="button" class="w-full py-2.5 rounded-lg border border-zinc-200 bg-white text-sm font-semibold text-zinc-800 disabled:text-zinc-400">${L("resendCode")}</button>
      </form>
      <p class="text-sm text-zinc-500 mt-4 text-center">
        <button form="signout-form" class="font-semibold text-zinc-900 hover:underline">${L("useAnother")}</button>
      </p>
      <form id="signout-form" method="post" action="/signout"></form>
    </div>
  </main>
  <script>
    const S = ${JSON.stringify(S)};
    const err = document.getElementById('verify-error'), info = document.getElementById('verify-info');
    const resendBtn = document.getElementById('resend');
    function say(box, text) { [err, info].forEach((b) => b.classList.add('hidden')); if (text) { box.textContent = text; box.classList.remove('hidden'); } }
    function showPreview(code) {
      if (code) sessionStorage.setItem('sf_preview_code', code);
      const c = sessionStorage.getItem('sf_preview_code');
      if (!c) return;
      document.getElementById('preview-code').textContent = c;
      document.getElementById('preview-box').classList.remove('hidden');
    }
    let timer;
    function cooldown(sec) {
      clearInterval(timer);
      const tick = () => {
        if (sec <= 0) { clearInterval(timer); resendBtn.disabled = false; resendBtn.textContent = S.resendCode; return; }
        resendBtn.disabled = true; resendBtn.textContent = S.resendIn.replace('{s}', sec--);
      };
      tick(); timer = setInterval(tick, 1000);
    }
    function errorText(d) {
      return ({ wrong_code: S.errWrongCode.replace('{n}', d.attemptsLeft), expired: S.errExpired, too_many_attempts: S.errTooManyAttempts,
        no_code: S.errNoCode, cooldown: S.errCooldown.replace('{s}', d.retryAfter), too_many: S.errTooManySends, send_failed: S.errSendFailed, rate: S.errRate })[d.error] || S.errGeneric;
    }
    async function post(url, body) {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
      return { ok: res.ok, data: await res.json().catch(() => ({})) };
    }
    showPreview();
    cooldown(${cooldownLeft});
    if (new URLSearchParams(location.search).get('sent') === 'failed') say(err, S.errSendFailed);
    const codeInput = document.getElementById('code');
    codeInput.addEventListener('input', () => { codeInput.value = codeInput.value.replace(/\\D/g, '').slice(0, 6); });
    document.getElementById('verify-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const { ok, data } = await post('/api/verify', { code: codeInput.value });
      if (ok) { sessionStorage.removeItem('sf_preview_code'); location.href = data.redirect; return; }
      say(err, errorText(data));
      codeInput.select();
    });
    resendBtn.addEventListener('click', async () => {
      const { ok, data } = await post('/api/verify/resend');
      if (ok) { say(info, S.codeSent); showPreview(data.previewCode); codeInput.value = ''; codeInput.focus(); cooldown(data.cooldown || 60); return; }
      say(err, errorText(data));
      if (data.retryAfter && data.error === 'cooldown') cooldown(data.retryAfter);
    });
  </script>`, { themePref: user.theme });
}

function settingsPage(user, portfolio, alertSettings, onboarding) {
  const lang = user.language;
  const holdings = (portfolio.holdings?.length ? portfolio.holdings : [{ ticker: "", name: "", value: 0, targetPct: 0 }]).map((h) => ({ ticker: h.ticker, name: h.name ?? "", value: Number(h.value) || 0, targetPct: Number(h.targetPct) || 0, shares: Number(h.shares) > 0 ? Number(h.shares) : null }));
  const L = (k) => esc(t(lang, k));
  const s = alertSettings;
  const headerRight = onboarding ? "" : `<a href="/app" class="hidden sm:inline-flex h-9 items-center px-3 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800">${L("backToDashboard")}</a>`;
  const strings = Object.fromEntries(["sending", "saved", "errGeneric", "emailNotConfigured", "testSent", "checkDone", "weightsSum", "switchToPctWarning", "statusSent", "statusFailed", "statusTest", "noAlerts", "remove", "wouldAlert", "searchNoMatches", "searching", "errNoHoldings", "errTargets", "targetsSum"].map((k) => [k, t(lang, k)]));
  return layout(lang, onboarding ? t(lang, "onboardingTitle") : t(lang, "settings"), `
  <main class="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold tracking-tight">${L(onboarding ? "onboardingTitle" : "settingsTitle")}</h1>
        <p class="text-xs text-zinc-500 mt-0.5 break-all">${esc(user.email)}</p>
      </div>
      ${onboarding ? "" : `<a href="/app" class="sm:hidden text-xs font-semibold text-zinc-800 underline">${L("backToDashboard")}</a>`}
    </div>

    <section class="bg-white rounded-xl border border-zinc-200 p-4 sm:p-5 shadow-sm" aria-labelledby="appearance-h">
      <h2 id="appearance-h" class="text-[15px] font-semibold">${L("appearance")}</h2>
      <p class="text-xs text-zinc-500 mt-0.5">${L("appearanceDesc")}</p>
      <div class="grid grid-cols-3 gap-2 sm:gap-3 mt-3 max-w-lg" role="radiogroup" aria-labelledby="appearance-h">
        ${THEMES.map((v) => `<label class="flex flex-col items-center gap-2 p-3 rounded-xl border border-zinc-200 cursor-pointer has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sky-500">
          <input type="radio" name="theme" value="${v}" class="sr-only" ${user.theme === v ? "checked" : ""} />
          <span class="w-full h-10 rounded-lg border border-zinc-300 overflow-hidden flex" aria-hidden="true">${v === "system" ? '<span class="flex-1" style="background:#F4F5F7"></span><span class="flex-1" style="background:#0B0D10"></span>' : `<span class="flex-1" style="background:${v === "light" ? "#F4F5F7" : "#0B0D10"}"></span>`}</span>
          <span class="text-xs font-semibold">${L(`theme_${v}`)}</span>
        </label>`).join("")}
      </div>
    </section>

    <form id="portfolio-form" class="bg-white rounded-xl border border-zinc-200 p-4 sm:p-5 space-y-5 shadow-sm">
      <fieldset>
        <legend class="text-[15px] font-semibold">${L("displayMode")}</legend>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <label class="mode-card flex gap-3 p-3.5 rounded-xl border cursor-pointer has-[:checked]:border-zinc-900 has-[:checked]:shadow-sm border-zinc-200">
            <input type="radio" name="mode" value="usd" class="mt-1 accent-zinc-900" ${user.display_mode === "usd" ? "checked" : ""} />
            <span><span class="block text-sm font-semibold">${L("modeUsd")}</span><span class="block text-xs text-zinc-500 mt-0.5">${L("modeUsdDesc")}</span></span>
          </label>
          <label class="mode-card flex gap-3 p-3.5 rounded-xl border cursor-pointer has-[:checked]:border-zinc-900 has-[:checked]:shadow-sm border-zinc-200">
            <input type="radio" name="mode" value="percent" class="mt-1 accent-zinc-900" ${user.display_mode === "percent" ? "checked" : ""} />
            <span><span class="block text-sm font-semibold">${L("modePct")}</span><span class="block text-xs text-zinc-500 mt-0.5">${L("modePctDesc")}</span></span>
          </label>
        </div>
        <p id="pct-warning" class="hidden mt-3 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">${L("switchToPctWarning")}</p>
      </fieldset>

      <div>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-[15px] font-semibold">${L("holdings")}</h2>
          <span id="weights-sum" class="text-[11px] font-mono text-zinc-500 tabular-nums"></span>
        </div>
        <p id="holdings-help" class="text-xs text-zinc-500 mt-0.5"></p>
        <div class="mt-3 space-y-2" id="holding-rows"></div>
        <button type="button" id="add-row" class="mt-3 text-xs font-semibold text-zinc-800 hover:underline">${L("addRow")}</button>
      </div>

      <div id="usd-extra" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div id="total-wrap" class="hidden">
          <label for="total-conv" class="block text-xs font-medium text-zinc-700 mb-1">${L("totalForConversion")}</label>
          <input id="total-conv" type="number" min="1" step="0.01" inputmode="decimal" class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm font-mono" />
        </div>
        <div id="invested-wrap">
          <label for="net-invested" class="block text-xs font-medium text-zinc-700 mb-1">${L("netInvested")}</label>
          <input id="net-invested" type="number" min="0" step="0.01" inputmode="decimal" value="${user.display_mode === "usd" && portfolio.netInvestedCapital ? esc(portfolio.netInvestedCapital) : ""}" class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm font-mono" />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-zinc-100">
        <button type="submit" class="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold">${L(onboarding ? "saveAndContinue" : "save")}</button>
        ${onboarding ? `<button type="button" id="skip-onboarding" class="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-700">${L("skipForNow")}</button>` : ""}
        <span id="portfolio-status" role="status" class="text-xs text-zinc-500"></span>
      </div>
    </form>

    <form id="alerts-form" class="bg-white rounded-xl border border-zinc-200 p-4 sm:p-5 space-y-4 shadow-sm">
      <div>
        <h2 class="text-[15px] font-semibold">${L("alertsTitle")}</h2>
        <p class="text-xs text-zinc-500 mt-1 leading-relaxed">${L("alertsDesc")}</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="sm:col-span-2 flex items-center gap-2">
          <input id="al-enabled" type="checkbox" class="w-4 h-4 accent-zinc-900" ${s.enabled ? "checked" : ""} />
          <label for="al-enabled" class="text-sm font-medium">${L("alertsEnabled")}</label>
        </div>
        <div class="sm:col-span-2">
          <label for="al-email" class="block text-xs font-medium text-zinc-700 mb-1">${L("alertEmail")}</label>
          <input id="al-email" type="email" required value="${esc(s.email ?? user.email)}" class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm" />
        </div>
        ${[["al-drop", "dropPct", s.drop_pct, 0.5, 1, 90], ["al-window", "windowDays", s.window_days, 1, 1, 60], ["al-roic", "minRoic", s.min_roic, 0.5, 0, 100], ["al-debt", "maxDebt", s.max_net_debt_to_fcf, 0.1, 0, 50], ["al-margin", "maxMarginDecline", s.max_margin_decline_bps, 10, 0, 2000]]
          .map(([id, key, val, step, min, max]) => `<div>
          <label for="${id}" class="block text-xs font-medium text-zinc-700 mb-1">${L(key)}</label>
          <input id="${id}" type="number" step="${step}" min="${min}" max="${max}" value="${esc(Number(val))}" inputmode="decimal" class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm font-mono" />
        </div>`).join("")}
        <p id="mail-state" class="sm:col-span-2 text-[11px] font-semibold leading-relaxed ${mailProvider() ? "text-emerald-700" : "text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"}">${L(mailProvider() ? "mailServerConfigured" : "mailServerMissing")}</p>
      </div>
      <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 pt-2 border-t border-zinc-100">
        <button type="submit" class="px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold">${L("save")}</button>
        <button type="button" id="send-test" class="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold">${L("sendTest")}</button>
        <button type="button" id="run-check" class="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold">${L("runCheck")}</button>
      </div>
      <p id="alerts-status" role="status" class="text-xs text-zinc-600"></p>
      <div>
        <h3 class="text-xs font-semibold uppercase tracking-wider text-zinc-400">${L("recentAlerts")}</h3>
        <ul id="alert-events" class="mt-2 divide-y divide-zinc-100 text-xs"></ul>
      </div>
    </form>

    ${onboarding ? "" : `<section class="bg-white rounded-xl border border-zinc-200 p-5 shadow-sm" aria-labelledby="your-data-h">
      <h2 id="your-data-h" class="text-sm font-semibold">${L("yourData")}</h2>
      <p class="text-xs text-zinc-500 mt-1">${L("yourDataHelp")}</p>
      <div class="mt-4 flex flex-col sm:flex-row gap-3 sm:items-start">
        <a id="export-data" href="/api/account/export" download class="inline-flex justify-center h-10 items-center px-4 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50">${L("exportData")}</a>
        <details class="flex-1 rounded-lg border border-rose-200 bg-rose-50/40 px-4 py-2.5">
          <summary class="cursor-pointer text-xs font-semibold text-rose-700">${L("deleteAccount")}</summary>
          <form id="delete-form" class="mt-3 space-y-2">
            <p class="text-xs text-rose-900">${L("deleteWarning")}</p>
            <label for="delete-password" class="block text-xs font-medium text-zinc-700">${L("deletePassword")}</label>
            <input id="delete-password" type="password" autocomplete="current-password" required class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm bg-white" />
            <p id="delete-status" role="alert" class="text-xs text-rose-700"></p>
            <button id="delete-submit" class="w-full sm:w-auto px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold">${L("deleteConfirm")}</button>
          </form>
        </details>
      </div>
    </section>`}

    <form method="post" action="/signout" class="pb-6">
      <button class="text-xs font-semibold text-rose-700 hover:underline">${L("signOut")}</button>
    </form>
  </main>
  <script src="/public/ticker-search.js"></script>
  <script>
    const S = ${JSON.stringify(strings)};
    const LOCALE = ${JSON.stringify({ en: "en-US", es: "es-ES", pt: "pt-BR" }[lang])};
    const LBL = ${JSON.stringify({ ticker: t(lang, "ticker"), name: t(lang, "companyName"), valueUsd: t(lang, "valueUsd"), weightPct: t(lang, "weightPct"), targetPct: t(lang, "targetPct"), helpUsd: t(lang, "holdingsHelpUsd"), helpPct: t(lang, "holdingsHelpPct"), searchHint: t(lang, "searchHint"), shares: t(lang, "sharesLabel"), sharesHelp: t(lang, "sharesHelp") })};
    const ORIGINAL_MODE = ${JSON.stringify(user.display_mode)};
    const ONBOARDING = ${onboarding ? "true" : "false"};
    let currentMode = ORIGINAL_MODE;
    let rows = ${JSON.stringify(holdings).replace(/</g, "\\u003c")};
    const nf = (n, d = 2) => new Intl.NumberFormat(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
    const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

    function renderRows() {
      const box = document.getElementById('holding-rows');
      const unit = currentMode === 'usd' ? LBL.valueUsd : LBL.weightPct;
      const usd = currentMode === 'usd';
      const lab = (txt) => \`<label class="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-0.5">\${e(txt)}</label>\`;
      const inputCls = 'w-full px-2 py-2 rounded-md border border-zinc-200 bg-white text-sm';
      box.innerHTML = rows.map((r, i) => \`
        <div class="grid grid-cols-12 gap-2 items-end p-2.5 rounded-lg border border-zinc-100 bg-zinc-50/60">
          <div class="col-span-4 sm:col-span-2">\${lab(LBL.ticker)}
            <input data-i="\${i}" data-k="ticker" value="\${e(r.ticker)}" required maxlength="40" aria-label="\${e(LBL.ticker)}" placeholder="\${e(LBL.searchHint)}" class="\${inputCls} font-mono uppercase placeholder:normal-case placeholder:font-sans placeholder:text-[11px]" /></div>
          <div class="col-span-8 \${usd ? 'sm:col-span-3' : 'sm:col-span-4'}">\${lab(LBL.name)}
            <input data-i="\${i}" data-k="name" value="\${e(r.name)}" maxlength="80" aria-label="\${e(LBL.name)}" class="\${inputCls}" /></div>
          \${usd ? \`<div class="col-span-4 sm:col-span-2">\${lab(LBL.shares)}
            <input data-i="\${i}" data-k="shares" type="number" step="any" min="0" inputmode="decimal" value="\${r.shares ?? ''}" aria-label="\${e(LBL.shares)}" class="\${inputCls} font-mono" /></div>\` : ''}
          <div class="\${usd ? 'col-span-4' : 'col-span-5'} sm:col-span-2">\${lab(unit)}
            <input data-i="\${i}" data-k="value" type="number" step="0.01" min="0" inputmode="decimal" value="\${r.value || ''}" required aria-label="\${e(unit)}" class="\${inputCls} font-mono" /></div>
          <div class="col-span-4 sm:col-span-2">\${lab(LBL.targetPct)}
            <input data-i="\${i}" data-k="targetPct" type="number" step="0.5" min="0" max="100" inputmode="decimal" value="\${r.targetPct || ''}" aria-label="\${e(LBL.targetPct)}" class="\${inputCls} font-mono" /></div>
          <div class="\${usd ? 'col-span-12' : 'col-span-3'} sm:col-span-1 text-right"><button type="button" data-remove="\${i}" class="px-2 py-2 text-xs font-semibold text-rose-700 hover:underline">\${e(S.remove)}</button></div>
          <p data-quote="\${i}" class="col-span-12 -mt-1 text-[11px] text-zinc-500 tabular-nums min-h-[1em]" aria-live="polite"></p>
        </div>\`).join('');
      rows.forEach((r, i) => loadQuote(i));
      document.getElementById('holdings-help').textContent = currentMode === 'usd' ? LBL.helpUsd : LBL.helpPct;
      box.querySelectorAll('input[data-k=ticker]').forEach((inp) => {
        const nameInput = box.querySelector(\`input[data-k=name][data-i="\${inp.dataset.i}"]\`);
        window.SFTicker.attach(inp, { nameInput, strings: { noMatches: S.searchNoMatches, searching: S.searching } });
      });
      updateSum();
    }
    const quoteCache = {};
    async function loadQuote(i) {
      const r = rows[i];
      const el = document.querySelector(\`[data-quote="\${i}"]\`);
      const sym = String(r?.ticker || '').trim().toUpperCase();
      if (!el || !sym) return;
      try {
        quoteCache[sym] ??= fetch('/api/symbol?s=' + encodeURIComponent(sym)).then((res) => (res.ok ? res.json() : null));
        const q = await quoteCache[sym];
        if (!q || q.found === false || rows[i]?.ticker?.toUpperCase() !== sym) { el.textContent = ''; return; }
        r.quote = q;
        const parts = [q.exchange, q.currency].filter(Boolean);
        if (q.price != null) parts.push(new Intl.NumberFormat(LOCALE, { style: 'currency', currency: q.currency || 'USD' }).format(q.price));
        if (q.priceUsd != null && q.currency !== 'USD') parts.push('≈ ' + new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD' }).format(q.priceUsd) + (q.fx?.source ? ' (' + q.fx.source + (q.fx.asOf ? ' ' + q.fx.asOf : '') + ')' : ''));
        el.textContent = parts.join(' · ');
        applyShares(i);
      } catch { el.textContent = ''; }
    }
    function applyShares(i) {
      const r = rows[i];
      if (currentMode !== 'usd' || !(Number(r.shares) > 0) || r.quote?.priceUsd == null) return;
      r.value = Math.round(Number(r.shares) * r.quote.priceUsd * 100) / 100;
      const inp = document.querySelector(\`input[data-k=value][data-i="\${i}"]\`);
      if (inp && document.activeElement !== inp) inp.value = r.value;
    }
    function updateSum() {
      const total = rows.reduce((s, r) => s + (Number(r.value) || 0), 0);
      const tsum = rows.reduce((s, r) => s + (Number(r.targetPct) || 0), 0);
      const ok = tsum === 0 || Math.abs(tsum - 100) <= 0.1;
      const el = document.getElementById('weights-sum');
      el.textContent = [currentMode === 'percent' ? S.weightsSum + ': ' + nf(total, 1) + '%' : '', S.targetsSum + ': ' + nf(tsum, 1) + '%'].filter(Boolean).join(' · ');
      el.className = 'text-[11px] font-mono tabular-nums ' + (ok ? 'text-zinc-500' : 'text-amber-800 font-semibold');
    }
    document.getElementById('holding-rows').addEventListener('input', (ev) => {
      const el = ev.target; if (!el.dataset.k) return;
      rows[el.dataset.i][el.dataset.k] = el.dataset.k === 'ticker' ? el.value.trim().toUpperCase() : el.dataset.k === 'name' ? el.value : Number(el.value);
      if (el.dataset.k === 'ticker') { clearTimeout(el._qt); el._qt = setTimeout(() => loadQuote(Number(el.dataset.i)), 400); }
      if (el.dataset.k === 'shares') applyShares(Number(el.dataset.i));
      updateSum();
    });
    document.getElementById('holding-rows').addEventListener('click', (ev) => {
      const i = ev.target.dataset.remove; if (i === undefined) return;
      rows.splice(Number(i), 1); renderRows();
    });
    document.getElementById('add-row').addEventListener('click', () => { rows.push({ ticker: '', name: '', value: 0, targetPct: 5 }); renderRows(); });
    document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
      const next = r.value; if (next === currentMode) return;
      const total = rows.reduce((s, x) => s + (Number(x.value) || 0), 0);
      if (next === 'percent') {
        rows = rows.map((x) => ({ ...x, value: total > 0 ? Math.round((x.value / total) * 10000) / 100 : 0 }));
      }
      currentMode = next;
      document.getElementById('pct-warning').classList.toggle('hidden', !(next === 'percent' && ORIGINAL_MODE === 'usd' && !ONBOARDING));
      document.getElementById('total-wrap').classList.toggle('hidden', !(next === 'usd' && ORIGINAL_MODE === 'percent'));
      document.getElementById('invested-wrap').classList.toggle('hidden', next !== 'usd');
      renderRows();
    }));
    document.getElementById('invested-wrap').classList.toggle('hidden', currentMode !== 'usd');

    async function post(url, body) {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data.message || data.error || 'error'), { data });
      return data;
    }
    document.getElementById('portfolio-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const status = document.getElementById('portfolio-status');
      const tsum = rows.filter((r) => String(r.ticker).trim()).reduce((s, r) => s + (Number(r.targetPct) || 0), 0);
      if (tsum !== 0 && Math.abs(tsum - 100) > 0.1) { status.textContent = S.errTargets; return; }
      status.textContent = S.sending;
      let out = rows.filter((r) => String(r.ticker).trim()).map(({ quote, ...r }) => (currentMode === 'usd' ? r : { ...r, shares: null }));
      if (currentMode === 'usd' && ORIGINAL_MODE === 'percent') {
        const total = Number(document.getElementById('total-conv').value);
        if (!(total > 0)) { status.textContent = S.errGeneric; document.getElementById('total-conv').focus(); return; }
        const sum = out.reduce((s, r) => s + (Number(r.value) || 0), 0);
        out = out.map((r) => ({ ...r, value: sum > 0 ? Math.round((r.value / sum) * total * 100) / 100 : 0 }));
      }
      try {
        await post('/api/settings/portfolio', { mode: currentMode, holdings: out, netInvestedCapital: Number(document.getElementById('net-invested').value) || null });
        status.textContent = S.saved;
        location.href = ONBOARDING ? '/app' : '/settings?saved=1';
      } catch (err) { status.textContent = err.data?.error === 'no_holdings' ? S.errNoHoldings : err.data?.error === 'targets' ? S.errTargets : S.errGeneric; }
    });

    document.getElementById('skip-onboarding')?.addEventListener('click', async () => {
      try { await post('/api/settings/portfolio', { mode: currentMode, holdings: [], skip: true }); location.href = '/app'; }
      catch { document.getElementById('portfolio-status').textContent = S.errGeneric; }
    });
    document.getElementById('delete-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const st = document.getElementById('delete-status');
      st.textContent = '';
      try {
        const data = await post('/api/account/delete', { password: document.getElementById('delete-password').value });
        location.href = data.redirect;
      } catch (err) { st.textContent = err.data?.message || S.errGeneric; }
    });

    const alertBody = () => ({
      enabled: document.getElementById('al-enabled').checked,
      email: document.getElementById('al-email').value,
      drop_pct: Number(document.getElementById('al-drop').value),
      window_days: Number(document.getElementById('al-window').value),
      min_roic: Number(document.getElementById('al-roic').value),
      max_net_debt_to_fcf: Number(document.getElementById('al-debt').value),
      max_margin_decline_bps: Number(document.getElementById('al-margin').value),
    });
    const astatus = (m) => { document.getElementById('alerts-status').textContent = m; };
    async function saveAlerts() { await post('/api/alerts/settings', alertBody()); }
    document.getElementById('alerts-form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); astatus(S.sending);
      try { await saveAlerts(); astatus(S.saved); location.reload(); } catch (err) { astatus(err.data?.message || S.errGeneric); }
    });
    document.getElementById('send-test').addEventListener('click', async () => {
      astatus(S.sending);
      try { await saveAlerts(); const r = await post('/api/alerts/test', {}); astatus(S.testSent.replace('{email}', r.to)); }
      catch (err) { astatus(err.data?.error === 'email_not_configured' ? S.emailNotConfigured : (err.data?.message || S.errGeneric)); }
      loadEvents();
    });
    document.getElementById('run-check').addEventListener('click', async () => {
      astatus(S.sending);
      try {
        await saveAlerts();
        const r = await post('/api/alerts/run', {});
        let msg = S.checkDone.replace('{n}', r.checked).replace('{alerts}', r.sent).replace('{skipped}', r.skipped);
        if (r.wouldAlert?.length) msg += ' · ' + S.wouldAlert.replace('{list}', r.wouldAlert.join(', '));
        if (!r.emailConfigured) msg += ' · ' + S.emailNotConfigured;
        if (r.errors?.length) msg += ' · ' + r.errors.join('; ');
        astatus(msg);
      }
      catch (err) { astatus(err.data?.error === 'email_not_configured' ? S.emailNotConfigured : (err.data?.message || S.errGeneric)); }
      loadEvents();
    });
    async function loadEvents() {
      const list = await fetch('/api/alerts/events').then((r) => (r.ok ? r.json() : [])).catch(() => []);
      const label = { sent: S.statusSent, failed: S.statusFailed, test: S.statusTest };
      const df = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });
      document.getElementById('alert-events').innerHTML = list.length ? list.map((ev) => \`<li class="py-2 flex flex-wrap gap-x-3 gap-y-0.5">
        <span class="font-mono font-semibold">\${e(ev.ticker)}</span>
        <span class="\${ev.status === 'failed' ? 'text-rose-700' : 'text-emerald-700'} font-semibold">\${e(label[ev.status] || ev.status)}</span>
        <span class="text-zinc-400">\${e(df.format(new Date(ev.created_at)))}</span>
        \${ev.error ? \`<span class="w-full text-rose-700">\${e(ev.error)}</span>\` : ''}</li>\`).join('') : \`<li class="py-2 text-zinc-400">\${e(S.noAlerts)}</li>\`;
    }
    document.querySelectorAll('input[name=theme]').forEach((r) => r.addEventListener('change', () => window.sfTheme.set(r.value)));
    renderRows(); loadEvents();
  </script>`, { headerRight, themePref: user.theme, themeControl: false });
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------
async function serveFile(res, path, type, cacheControl = "no-cache") {
  try {
    const body = await readFile(path);
    send(res, 200, body, { "content-type": type, "cache-control": cacheControl });
  } catch {
    send(res, 404, "Not found", { "content-type": "text/plain" });
  }
}

async function handle(req, res) {
  res.req = req;
  const url = new URL(req.url, "http://local");
  const path = url.pathname;
  const method = req.method;
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared > BODY_MAX) {
    send(res, 413, "Payload too large\n", { "content-type": "text/plain; charset=utf-8", "connection": "close" });
    req.destroy();
    return;
  }
  if (method === "GET" && (PUBLIC_PAGES.has(path) || path.startsWith("/public/") || path === "/favicon.svg" || path === "/favicon.ico")) {
    const bucket = path.startsWith("/public/") ? "static" : path;
    const limit = bucket === "static" ? 120 : 60;
    if (rateLimited(`get:${clientIp(req)}:${bucket}`, limit, 60_000)) {
      return send(res, 429, "Too many requests\n", { "content-type": "text/plain; charset=utf-8", "retry-after": "60", "cache-control": "no-store" });
    }
  }
  const cookies = parseCookies(req);
  const user = await userForToken(cookies[SESSION_COOKIE]);
  const lang = pickLang(user?.language ?? cookies.sf_lang ?? langFromHeader(req.headers["accept-language"]));
  const themePref = pickTheme(user?.theme) ?? pickTheme(cookies[THEME_COOKIE]);
  if (method !== "GET" && method !== "HEAD" && !sameOrigin(req)) return json(res, 403, { error: "bad_origin" });

  if (method === "GET" && path === "/healthz") {
    return json(res, 200, {
      ok: true,
      commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? null,
      aiProviders: providerChain().length,
    });
  }
  if (method === "GET" && (path === "/favicon.svg" || path === "/favicon.ico")) {
    return serveFile(res, join(ROOT, "public", "favicon.svg"), "image/svg+xml", "public, max-age=86400");
  }
  if (method === "GET" && path === "/robots.txt") {
    return send(res, 200, "User-agent: *\nAllow: /\nAllow: /signin\nAllow: /signup\nAllow: /about\nAllow: /contact\nAllow: /terms\nAllow: /privacy\nAllow: /disclaimer\nDisallow: /api/\nDisallow: /app\n", { "content-type": "text/plain" });
  }
  if (method === "POST" && (path === "/cron/alerts" || path === "/cron/screen" || path === "/cron/filings")) {
    const secret = process.env.CRON_SECRET || "";
    const given = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
    const ok = secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
    if (!ok) return json(res, 401, { error: "unauthorized" });
    if (path === "/cron/alerts") return json(res, 200, { evaluatedUsers: await runAllAlerts() });
    if (path === "/cron/filings") {
      const result = await runFilings({ budgetMs: Number(process.env.FILINGS_BUDGET_MS) || 240000 }).catch((err) => ({ error: err.message }));
      return json(res, 200, result);
    }
    runScreen().catch((err) => console.error("screen failed:", err.message));
    return json(res, 202, { started: true });
  }
  if (method === "GET" && (path === "/terms" || path === "/privacy" || path === "/disclaimer")) {
    return html(res, legalPage(lang, path.slice(1), themePref));
  }
  if (method === "GET" && (path === "/about" || path === "/contact")) {
    const c = siteCopy(lang);
    const title = path === "/about" ? c.aboutUs : c.contact;
    return html(res, publicChromePage(lang, themePref, title, simplePageBody(lang, path.slice(1))));
  }
  const home = (u) => (!u.email_verified ? "/verify" : u.onboarded ? "/app" : "/onboarding");
  if (method === "GET" && path === "/") {
    if (user) return redirect(res, home(user));
    return html(res, homeDocument({ lang, themePref, themeHead: THEME_HEAD, themeSelect: themeSelect(lang), langSelect: langSelect(lang) }));
  }
  if (method === "GET" && (path === "/signin" || path === "/signup")) {
    if (user) return redirect(res, home(user));
    return html(res, authPage(lang, path.slice(1), themePref));
  }
  if (method === "GET" && path.startsWith("/public/")) {
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(join(ROOT, "public"))) return send(res, 404, "");
    return serveFile(res, file, MIME[extname(file)] ?? "application/octet-stream");
  }

  if (method === "POST" && path === "/api/language") {
    const body = await readJson(req);
    const next = pickLang(body.language);
    if (user) await sql("update users set language = $1 where id = $2", [next, user.id]);
    return json(res, 200, { language: next }, { "set-cookie": cookie(req, "sf_lang", next, 365 * 86400, false) });
  }

  if (method === "POST" && path === "/api/theme") {
    const body = await readJson(req, 1000);
    const next = pickTheme(body.theme);
    if (!next) return json(res, 400, { error: "theme" });
    if (user) await sql("update users set theme = $1 where id = $2", [next, user.id]);
    return json(res, 200, { theme: next }, { "set-cookie": cookie(req, THEME_COOKIE, next, 365 * 86400, false) });
  }

  if (method === "POST" && (path === "/api/signup" || path === "/api/signin")) {
    const ip = clientIp(req);
    const authWindow = 15 * 60_000;
    if (rateLimited(`${path}:${ip}`, path === "/api/signin" ? 8 : 5, authWindow)) return json(res, 429, { error: "rate" });
    const body = await readJson(req, 10_000);
    const email = normalizeEmail(body.email);
    if (path === "/api/signin" && rateLimited(`signin-email:${email}`, 8, authWindow)) return json(res, 429, { error: "rate" });
    const password = String(body.password ?? "");
    if (!isValidEmail(email)) return json(res, 400, { error: path === "/api/signup" ? "email" : "invalid" });
    let row;
    if (path === "/api/signup") {
      if (password.length < 8 || password.length > 200) return json(res, 400, { error: "password" });
      if (body.acceptTerms !== true) return json(res, 400, { error: "terms" });
      const hash = await hashPassword(password);
      const rows = await sql(
        "insert into users (email, password_hash, language, email_verified, theme, terms_accepted_at) values ($1, $2, $3, false, $4, now()) on conflict (email) do nothing returning id, email, language, onboarded, email_verified",
        [email, hash, pickLang(body.language ?? lang), pickTheme(body.theme) ?? "system"],
      );
      if (!rows[0]) return json(res, 409, { error: "taken" });
      row = rows[0];
      await sql("insert into alert_settings (user_id, email) values ($1, $2) on conflict do nothing", [row.id, email]);
    } else {
      const rows = await sql("select id, email, language, password_hash, onboarded, email_verified from users where email = $1", [email]);
      const ok = rows[0] ? await verifyPassword(password, rows[0].password_hash) : await verifyPassword(password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==").then(() => false);
      if (!ok) return json(res, 401, { error: "invalid" });
      row = rows[0];
    }
    const session = await createSession(row.id);
    const out = { redirect: home(row) };
    if (!row.email_verified && (path === "/api/signup" || !(await hasLiveCode(row.id)))) {
      try {
        const issued = await issueCode(row, { force: path === "/api/signup" });
        if (issued.previewCode) out.previewCode = issued.previewCode;
      } catch (err) {
        console.error("verification email failed:", redact(err.message));
        out.redirect = "/verify?sent=failed";
      }
    }
    return json(res, 200, out, { "set-cookie": cookie(req, SESSION_COOKIE, session.token, session.maxAge) });
  }

  if (method === "POST" && path === "/signout") {
    await destroySession(cookies[SESSION_COOKIE]);
    return redirect(res, "/signin", { "set-cookie": cookie(req, SESSION_COOKIE, "", 0) });
  }

  // Everything below requires a session.
  if (!user) {
    if (path.startsWith("/api/")) return json(res, 401, { error: "unauthorized" });
    if (!["/app", "/onboarding", "/settings", "/verify"].includes(path) && !path.startsWith("/stock/")) return html(res, errorPage(lang, 404, themePref), 404);
    return redirect(res, "/signin");
  }

  if (!user.email_verified) {
    if (method === "GET" && path === "/verify") {
      const row = (await sql("select greatest(0, ceil(60 - extract(epoch from now() - sent_at)))::int as left from email_codes where user_id = $1", [user.id]))[0];
      return html(res, verifyPage(user, row?.left ?? 0));
    }
    if (method === "POST" && path === "/api/verify") {
      if (rateLimited(`verify:${clientIp(req)}`, 8, 15 * 60_000)) return json(res, 429, { error: "rate" });
      const body = await readJson(req, 1000);
      const result = await verifyCode(user.id, body.code);
      if (!result.ok) return json(res, 400, result);
      return json(res, 200, { redirect: user.onboarded ? "/app" : "/onboarding" });
    }
    if (method === "POST" && path === "/api/verify/resend") {
      if (rateLimited(`resend:${clientIp(req)}`, 4, 15 * 60_000)) return json(res, 429, { error: "rate" });
      try {
        const issued = await issueCode(user);
        if (!issued.ok) return json(res, 429, issued);
        return json(res, 200, { ok: true, previewCode: issued.previewCode, cooldown: 60 });
      } catch (err) {
        console.error("verification email failed:", redact(err.message));
        return json(res, 502, { error: "send_failed" });
      }
    }
    if (path.startsWith("/api/")) return json(res, 403, { error: "unverified" });
    return redirect(res, "/verify");
  }
  if (path === "/verify") return redirect(res, home(user));

  if (method === "GET" && path === "/api/tickers/search") {
    if (rateLimited(`search:${user.id}`, 240, 60_000)) return json(res, 429, { error: "rate" });
    const q = (url.searchParams.get("q") ?? "").slice(0, 60);
    try {
      return json(res, 200, await searchTickers(q));
    } catch (err) {
      console.error("ticker search failed:", err.message);
      return json(res, 200, []);
    }
  }

  if (method === "GET" && (path === "/onboarding" || path === "/settings")) {
    const portfolio = await loadPortfolio(user.id);
    const settings = await getAlertSettings(user.id);
    return html(res, settingsPage(user, portfolio, settings, path === "/onboarding" && !user.onboarded));
  }
  if (method === "GET" && path.startsWith("/stock/")) {
    const symbol = decodeURIComponent(path.slice("/stock/".length)).trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9.\-]{0,15}$/.test(symbol)) return html(res, errorPage(lang, 404, themePref), 404);
    return html(res, layout(lang, symbol, `
    <main class="stock-page" id="stock-root" data-symbol="${esc(symbol)}"></main>
    <link rel="stylesheet" href="/public/stock.css" />
    <link rel="stylesheet" href="/public/guide.css" />
    <script src="/public/stock.js"></script>
    <script src="/public/stock-hover.js"></script>`, { themePref, headerRight: `<a href="/app" class="text-xs font-semibold">${esc(t(lang, "backToDashboard"))}</a>` }));
  }

  if (method === "GET" && path === "/api/stock/hover") {
    if (rateLimited(`stock:${user.id}`, 60, 60_000)) return json(res, 429, { error: "rate" });
    const symbol = String(url.searchParams.get("s") ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9.\-]{0,15}$/.test(symbol)) return json(res, 400, { error: "symbol" });
    try {
      return json(res, 200, await getStockHover(symbol));
    } catch (err) {
      console.error("stock hover failed:", err.message);
      return json(res, 200, { symbol, closes: [], pe: null, gross: null, net: null });
    }
  }
  if (method === "GET" && path === "/api/stock") {
    if (rateLimited(`stockpage:${user.id}`, 30, 60_000)) return json(res, 429, { error: "rate" });
    const symbol = String(url.searchParams.get("s") ?? "").trim().toUpperCase();
    const peer = String(url.searchParams.get("peer") ?? "").trim().toUpperCase() || null;
    if (!/^[A-Z0-9][A-Z0-9.\-]{0,15}$/.test(symbol)) return json(res, 400, { error: "symbol" });
    try {
      return json(res, 200, await getStockPage(symbol, peer));
    } catch (err) {
      console.error("stock page failed:", err.message);
      return json(res, 502, { error: "unavailable" });
    }
  }

  if (method === "GET" && path === "/app") {
    if (!user.onboarded) return redirect(res, "/onboarding");
    const page = (await readFile(join(ROOT, "index.html"), "utf8"))
      .replace('<html lang="en">', `<html lang="${user.language}"${themeAttr(user.theme)}>`)
      .replace("<!--THEME_HEAD-->", () => `${THEME_HEAD}\n  <script>window.SF_STRINGS = ${JSON.stringify(Object.fromEntries(DASHBOARD_STRINGS.map((k) => [k, t(user.language, k)]))).replace(/</g, "\\u003c")};</script>`)
      .replace("<!--TAILWIND_HEAD-->", () => TAILWIND_HEAD)
      .replace("<!--SITE_FOOTER-->", () => footerHtml(user.language));
    return html(res, page);
  }

  if (method === "GET" && path === "/api/me") {
    return json(res, 200, { email: user.email, mode: user.display_mode, language: user.language, theme: user.theme });
  }
  if (method === "GET" && path === "/api/portfolio") {
    return json(res, 200, await loadPortfolio(user.id));
  }
  if (method === "GET" && path === "/api/journal/reviews") {
    if (rateLimited(`journal:${user.id}`, 20, 60_000)) return json(res, 429, { error: "rate" });
    const portfolio = await loadPortfolio(user.id);
    try {
      return json(res, 200, await reviewsForJournal(portfolio.decisionJournal, { lang: user.language }));
    } catch (error) {
      console.error("journal reviews failed:", error.message);
      return json(res, 200, { benchmark: "SPY", source: null, entries: [], error: "unavailable" });
    }
  }
  if (method === "GET" && path === "/api/signals") {
    if (rateLimited(`signals:${user.id}`, 30, 60_000)) return json(res, 429, { error: "rate" });
    const portfolio = await loadPortfolio(user.id);
    return json(res, 200, await signalsForPortfolio(portfolio, { lang: user.language }));
  }
  if (method === "GET" && path === "/api/signals/status") {
    return json(res, 200, { ai: aiStatus(), filings: await queueStats(), aiProviders: providerChain().length });
  }
  if (method === "PUT" && path === "/api/portfolio") {
    const body = await readJson(req);
    const data = sanitizePortfolio(body, user.display_mode);
    await savePortfolio(user.id, data);
    return json(res, 200, { ok: true });
  }

  if (method === "POST" && path === "/api/settings/portfolio") {
    const body = await readJson(req);
    const mode = body.mode === "percent" ? "percent" : "usd";
    const existing = await loadPortfolio(user.id);
    const byTicker = new Map((existing.holdings ?? []).map((h) => [h.ticker, h]));
    const holdings = (Array.isArray(body.holdings) ? body.holdings : []).map((r) => {
      const ticker = String(r.ticker ?? "").trim().toUpperCase();
      const prev = byTicker.get(ticker) ?? {};
      const shares = Number(r.shares) > 0 ? Number(r.shares) : undefined;
      return { ...prev, ticker, name: String(r.name ?? prev.name ?? "").slice(0, 80) || undefined, value: Number(r.value) || 0, targetPct: Number(r.targetPct) || 0, shares };
    }).filter((h) => h.ticker);
    if (mode === "usd") {
      const withShares = holdings.filter((h) => h.shares);
      const quotes = withShares.length ? await getQuotes(withShares.map((h) => h.ticker)).catch(() => ({})) : {};
      for (const h of withShares) {
        const q = quotes[toYahoo(h.ticker)];
        const fx = q ? await fxToUsd(q.currency).catch(() => null) : null;
        if (q?.price && fx) h.value = Math.round(h.shares * q.price * fx.rate * 100) / 100;
      }
    }
    if (!holdings.length && !(body.skip === true && !user.onboarded)) return json(res, 400, { error: "no_holdings" });
    if (!targetsValid(holdings)) return json(res, 400, { error: "targets" });
    const next = { ...existing, holdings };
    if (mode === "usd") {
      const invested = Number(body.netInvestedCapital);
      if (invested > 0) next.netInvestedCapital = invested;
      else delete next.netInvestedCapital;
      if (user.display_mode === "percent") delete next.contribution;
    } else if (user.display_mode === "usd") {
      delete next.contribution;
    }
    await sql("update users set display_mode = $1, onboarded = true where id = $2", [mode, user.id]);
    await savePortfolio(user.id, sanitizePortfolio(next, mode));
    return json(res, 200, { ok: true });
  }

  if (method === "GET" && path === "/api/quotes") {
    const portfolio = await loadPortfolio(user.id);
    const tickers = (portfolio.holdings ?? []).map((h) => h.ticker).slice(0, 40);
    const quotes = await getQuotes(tickers).catch(() => ({}));
    const out = {};
    for (const ticker of tickers) {
      const q = quotes[toYahoo(ticker)];
      if (!q) { out[ticker] = null; continue; }
      const fx = await fxToUsd(q.currency).catch(() => null);
      out[ticker] = {
        dailyChangePct: q.changePct,
        asOf: q.marketTime,
        currency: q.currency,
        exchange: q.exchange,
        stale: Boolean(q.stale),
        ...(user.display_mode === "usd" ? { price: q.price != null && fx ? q.price * fx.rate : null, localPrice: q.price, fx } : {}),
      };
    }
    return json(res, 200, out);
  }

  if (method === "GET" && path === "/api/symbol") {
    const symbol = String(url.searchParams.get("s") ?? "").trim().toUpperCase().slice(0, 24);
    if (!symbol) return json(res, 400, { error: "symbol" });
    const q = (await getQuotes([symbol]).catch(() => ({})))[toYahoo(symbol)];
    if (!q) {
      const s = await searchSymbol(symbol).catch(() => null);
      if (!s?.found) return json(res, 200, { found: false });
      return json(res, 200, { symbol: s.symbol, name: s.name, exchange: s.exchange, currency: null, asOf: null });
    }
    const fx = await fxToUsd(q.currency).catch(() => null);
    const base = { symbol: q.symbol, name: q.name, exchange: q.exchange, currency: q.currency, asOf: q.marketTime };
    if (user.display_mode !== "usd") return json(res, 200, base);
    return json(res, 200, { ...base, price: q.price, priceUsd: q.price != null && fx ? q.price * fx.rate : null, fx });
  }

  if (method === "GET" && path === "/api/research") {
    const portfolio = await loadPortfolio(user.id);
    const tickers = (portfolio.holdings ?? []).map((h) => h.ticker).slice(0, 40);
    const rows = [];
    let i = 0;
    const worker = async () => {
      while (i < tickers.length) {
        const ticker = tickers[i++];
        try {
          const r = await getResearch(ticker);
          rows.push(publicResearch({ ticker, ...r, region: regionOf(r.country), ...evaluateRules(r) }, user));
        } catch (err) {
          rows.push({ ticker, error: "unavailable" });
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return json(res, 200, { rules: RULES, sources: SOURCES, generatedAt: new Date().toISOString(), rows });
  }

  if (method === "GET" && path === "/api/performance") {
    const range = RANGES.includes(url.searchParams.get("range")) ? url.searchParams.get("range") : "YTD";
    const portfolio = await loadPortfolio(user.id);
    return json(res, 200, await getPerformance(portfolio.holdings ?? [], range));
  }

  if (method === "GET" && (path === "/api/news" || path === "/api/calendar")) {
    const portfolio = await loadPortfolio(user.id);
    const tickers = (portfolio.holdings ?? []).map((h) => h.ticker).slice(0, 40);
    return json(res, 200, path === "/api/news" ? await getNews(tickers) : await getCalendar(tickers));
  }

  if (method === "GET" && path === "/api/opportunities") {
    const screen = await getScreen();
    if (!screen) {
      runScreen().catch((err) => console.error("screen failed:", err.message));
      return json(res, 202, { status: "building" });
    }
    return json(res, 200, {
      updatedAt: screen.updatedAt,
      running: screen.running,
      rules: screen.rules,
      universe: screen.universe,
      failed: screen.failed?.length ?? 0,
      rows: screen.rows.map((r) => publicResearch(r, user)),
    });
  }

  if (method === "GET" && path === "/api/account/export") {
    const [account] = await sql("select id, email, language, display_mode, onboarded, email_verified, created_at from users where id = $1", [user.id]);
    const data = {
      exportedAt: new Date().toISOString(),
      account,
      portfolio: await loadPortfolio(user.id),
      alertSettings: (await sql("select email, enabled, journal_reviews, drop_pct, window_days, min_roic, max_net_debt_to_fcf, max_margin_decline_bps, updated_at from alert_settings where user_id = $1", [user.id]))[0] ?? null,
      alertHistory: await sql("select ticker, status, error, created_at from alert_events where user_id = $1 order by created_at desc", [user.id]),
    };
    return send(res, 200, JSON.stringify(data, null, 2), {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="signalfolio-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    });
  }

  if (method === "POST" && path === "/api/account/delete") {
    if (rateLimited(`delete:${user.id}`, 5)) return json(res, 429, { error: "rate" });
    const body = await readJson(req, 2000);
    const [row] = await sql("select password_hash from users where id = $1", [user.id]);
    if (!row || !(await verifyPassword(String(body.password ?? ""), row.password_hash))) return json(res, 403, { error: "password", message: t(lang, "errDeletePassword") });
    await sql("delete from users where id = $1", [user.id]);
    return json(res, 200, { redirect: "/signup" }, { "set-cookie": cookie(req, SESSION_COOKIE, "", 0) });
  }

  if (method === "GET" && path === "/api/alerts/settings") {
    const s = await getAlertSettings(user.id);
    return json(res, 200, {
      email: s.email ?? user.email, enabled: s.enabled, digest_enabled: s.digest_enabled !== false, urgent_enabled: s.urgent_enabled !== false,
      journal_reviews: s.journal_reviews === true,
      drop_pct: Number(s.drop_pct), window_days: Number(s.window_days), min_roic: Number(s.min_roic),
      max_net_debt_to_fcf: Number(s.max_net_debt_to_fcf), max_margin_decline_bps: Number(s.max_margin_decline_bps), mailConfigured: Boolean(mailProvider()),
    });
  }
  if (method === "POST" && path === "/api/alerts/settings") {
    const b = await readJson(req, 20_000);
    const email = normalizeEmail(b.email);
    if (!isValidEmail(email)) return json(res, 400, { error: "email", message: t(lang, "errEmail") });
    const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
    await getAlertSettings(user.id);
    await sql(
      `update alert_settings set email = $2, enabled = $3, digest_enabled = $4, urgent_enabled = $5, journal_reviews = $6, drop_pct = $7, window_days = $8, min_roic = $9,
         max_net_debt_to_fcf = $10, max_margin_decline_bps = $11, updated_at = now()
       where user_id = $1`,
      [user.id, email, Boolean(b.enabled), b.digest_enabled !== false, b.urgent_enabled !== false, b.journal_reviews === true,
        clamp(b.drop_pct, 0.5, 90, 7), Math.round(clamp(b.window_days, 1, 60, 5)), clamp(b.min_roic, 0, 100, 12),
        clamp(b.max_net_debt_to_fcf, 0, 50, 3), clamp(b.max_margin_decline_bps, 0, 2000, 200)],
    );
    return json(res, 200, { ok: true });
  }
  if (method === "POST" && (path === "/api/alerts/test" || path === "/api/alerts/run")) {
    if (rateLimited(`${path}:${user.id}`, 10)) return json(res, 429, { error: "rate", message: t(lang, "errRate") });
    try {
      if (path === "/api/alerts/test") return json(res, 200, await sendTestAlert(user.id));
      return json(res, 200, await evaluateUser(user.id, { force: true }));
    } catch (error) {
      if (error instanceof EmailNotConfigured) return json(res, 400, { error: "email_not_configured" });
      return json(res, 502, { error: "send_failed", message: t(lang, "errGeneric") });
    }
  }
  if (method === "GET" && path === "/api/alerts/events") {
    return json(res, 200, await sql("select ticker, status, error, created_at from alert_events where user_id = $1 order by created_at desc limit 20", [user.id]));
  }

  if (path.startsWith("/api/")) return json(res, 404, { error: "not_found" });
  return html(res, errorPage(lang, 404, themePref), 404);
}

function publicResearch(r, user) {
  if (user.display_mode === "usd") return r;
  const { price, priceUsd, fx, ...rest } = r;
  return rest;
}

createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error(`${req.method} ${String(req.url ?? "").split("?")[0].slice(0, 120)}: ${redact(error.message)}`);
    if (res.headersSent) return;
    if (req.url.startsWith("/api/") || error.status) return json(res, error.status ?? 500, { error: "server_error" });
    const c = parseCookies(req);
    html(res, errorPage(pickLang(c.sf_lang ?? langFromHeader(req.headers["accept-language"])), 500, pickTheme(c[THEME_COOKIE])), 500);
  });
}).listen(PORT, () => {
  console.log(`SignalFolio listening on :${PORT}`);
  console.log(`[mail] provider: ${mailProvider() ?? "none (preview mode unless EMAIL_PREVIEW_CODES=0)"}`);
  if (process.env.DISABLE_ALERT_SCHEDULER !== "1") startScheduler();
  if (process.env.DISABLE_SCREEN_SCHEDULER !== "1") startScreenScheduler();
});
