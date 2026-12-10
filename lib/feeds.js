// Free, real event feeds for holdings:
//   news      Yahoo Finance RSS headlines (English, per symbol)
//   filings   SEC EDGAR submissions (US filers): 10-K, 10-Q, 8-K, 20-F, 40-F, 6-K
//   earnings  Nasdaq's published next date (US listings; often an estimate by Zacks), otherwise
//             estimated as one year after last year's matching SEC earnings release (8-K item 2.02).
// Every date is labelled as confirmed or estimated. No analyst estimates are shown.
import { cachedValue, hasExchangeSuffix, toYahoo } from "./global.js";
import { secTickerMap } from "./market.js";

const SEC_UA = process.env.SEC_USER_AGENT || "SignalFolio portfolio-alerts admin@signalfolio.app";
const HOUR = 3600 * 1000;

async function fetchText(url, headers = {}) {
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0", ...headers }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  return res.text();
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]).catch(() => null);
    }
  }));
  return out;
}

// ---------------------------------------------------------------- news
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
const decode = (s) => String(s ?? "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? m))
  .replace(/<[^>]+>/g, "")
  .trim();

export function parseRss(xml, ticker) {
  const items = [];
  for (const [, body] of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (name) => decode(body.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1]);
    const link = tag("link");
    const title = tag("title");
    if (!title || !/^https?:\/\//.test(link)) continue;
    const date = new Date(tag("pubDate"));
    let source = null;
    try { source = new URL(link).hostname.replace(/^www\./, ""); } catch {}
    items.push({ ticker, title, link, source, publishedAt: Number.isNaN(date.getTime()) ? null : date.toISOString() });
  }
  return items;
}

async function newsFor(ticker) {
  const ys = toYahoo(ticker);
  return cachedValue(`news:${ys}`, 30 * 60 * 1000, async () => {
    const xml = await fetchText(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(ys)}&region=US&lang=en-US`);
    return { items: parseRss(xml, ticker).slice(0, 12) };
  });
}

export async function getNews(tickers) {
  const results = await pool(tickers, 4, newsFor);
  const seen = new Set();
  const items = results.flatMap((r) => r?.items ?? [])
    .filter((n) => !seen.has(n.link) && seen.add(n.link))
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))
    .slice(0, 40);
  return { items, failed: tickers.filter((_, i) => !results[i]), source: "Yahoo Finance RSS", generatedAt: new Date().toISOString() };
}

// ---------------------------------------------------------------- SEC filings
const FORMS = new Set(["10-K", "10-Q", "8-K", "20-F", "40-F", "6-K", "10-K/A", "10-Q/A", "20-F/A"]);
export const EIGHT_K_ITEMS = {
  "1.01": "material_agreement", "1.03": "bankruptcy", "2.01": "acquisition", "2.02": "results", "2.05": "restructuring", "2.06": "impairment",
  "4.01": "auditor_change", "4.02": "restatement", "5.02": "officer_change", "5.07": "shareholder_vote", "7.01": "reg_fd", "8.01": "other_event",
};

export function extractFilings(json, cik) {
  const r = json?.filings?.recent;
  if (!r?.form) return { filings: [], releases: [] };
  const filings = [];
  const releases = [];
  for (let i = 0; i < r.form.length; i++) {
    const form = r.form[i];
    if (!FORMS.has(form)) continue;
    const items = String(r.items?.[i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (form === "8-K" && items.includes("2.02")) releases.push(r.filingDate[i]);
    if (filings.length < 8) {
      const acc = String(r.accessionNumber[i]).replace(/-/g, "");
      filings.push({
        form,
        date: r.filingDate[i],
        items: items.filter((x) => EIGHT_K_ITEMS[x]),
        url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc}/${r.primaryDocument[i]}`,
      });
    }
  }
  return { filings, releases: releases.slice(0, 12) };
}

async function secFilings(ticker) {
  if (hasExchangeSuffix(ticker)) return null;
  const map = await secTickerMap().catch(() => null);
  const entry = map?.[String(ticker).toUpperCase().replace(/\./g, "-")] ?? map?.[String(ticker).toUpperCase()];
  if (!entry) return null;
  return cachedValue(`filings:${entry.cik}`, 6 * HOUR, async () => {
    const json = JSON.parse(await fetchText(`https://data.sec.gov/submissions/CIK${String(entry.cik).padStart(10, "0")}.json`, { "user-agent": SEC_UA, accept: "application/json" }));
    return { cik: entry.cik, ...extractFilings(json, entry.cik) };
  });
}

// ---------------------------------------------------------------- earnings dates
const iso = (d) => d.toISOString().slice(0, 10);

// Next date one year (52 weeks, same weekday) after a past earnings release.
export function estimateFromReleases(releases, today = new Date()) {
  const now = iso(today);
  const candidates = releases
    .map((r) => { const d = new Date(`${r}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 364); return iso(d); })
    .filter((d) => d >= now)
    .sort();
  return candidates[0] ?? null;
}

export function parseNasdaq(json, today = new Date()) {
  const text = json?.data?.announcement ?? "";
  const m = text.match(/:\s*([A-Z][a-z]{2} \d{1,2}, \d{4})/);
  if (!m) return null;
  const d = new Date(`${m[1]} 12:00 UTC`);
  if (Number.isNaN(d.getTime()) || iso(d) < iso(today)) return null;
  return { date: iso(d), estimated: /estimated|derived from an algorithm/i.test(json?.data?.reportText ?? "") };
}

async function nasdaqDate(ticker) {
  if (hasExchangeSuffix(ticker)) return null;
  return cachedValue(`earnings:nasdaq:${ticker}`, 12 * HOUR, async () => {
    const json = JSON.parse(await fetchText(`https://api.nasdaq.com/api/analyst/${encodeURIComponent(ticker)}/earnings-date`, { accept: "application/json" }));
    return { next: parseNasdaq(json) };
  });
}

export async function getCalendar(tickers) {
  const rows = await pool(tickers, 4, async (ticker) => {
    const [sec, nasdaq] = await Promise.all([secFilings(ticker).catch(() => null), nasdaqDate(ticker).catch(() => null)]);
    let earnings = null;
    if (nasdaq?.next) earnings = { ...nasdaq.next, source: "Nasdaq" };
    else {
      const est = sec?.releases?.length ? estimateFromReleases(sec.releases) : null;
      if (est) earnings = { date: est, estimated: true, source: "SEC EDGAR", basis: "lastYearRelease" };
    }
    const lastResults = sec?.releases?.[0] ?? sec?.filings?.find((f) => /^(10-Q|10-K|20-F|40-F)/.test(f.form))?.date ?? null;
    return { ticker, earnings, lastResults, filings: sec?.filings ?? [], secFiler: Boolean(sec) };
  });
  return {
    rows: rows.map((r, i) => r ?? { ticker: tickers[i], earnings: null, lastResults: null, filings: [], secFiler: false }),
    generatedAt: new Date().toISOString(),
  };
}
