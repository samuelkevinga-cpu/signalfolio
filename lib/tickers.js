import { secTickerMap } from "./market.js";
import { cachedValue } from "./global.js";

let index = null;
let indexBuiltAt = 0;
const yahooCache = new Map();

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const compactTicker = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
// SEC and Yahoo write share classes as BRK-B; the app uses BRK.B.
const displayTicker = (t) => (/^[A-Z]+-[A-Z]$/.test(t) ? t.replace("-", ".") : t);

function prettyName(title) {
  if (title !== title.toUpperCase()) return title;
  return title
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Ii|Iii|Iv)\b/g, (m) => m.toUpperCase());
}

async function getIndex() {
  if (index && Date.now() - indexBuiltAt < 6 * 3600 * 1000) return index;
  const map = await secTickerMap();
  index = Object.entries(map).map(([ticker, v]) => {
    const name = prettyName(v.title);
    return { ticker: displayTicker(ticker), name, t: compactTicker(ticker), n: norm(name), words: norm(name).split(" "), rank: v.rank ?? 99999 };
  });
  indexBuiltAt = Date.now();
  return index;
}

function score(entry, q, qt, qWords) {
  if (qt && entry.t === qt) return 1000;
  let s = 0;
  if (qt && entry.t.startsWith(qt)) s = Math.max(s, 800 - (entry.t.length - qt.length) * 10);
  if (entry.n.startsWith(q)) s = Math.max(s, 700);
  if (qWords.length > 1 && qWords.every((w) => entry.words.some((x) => x.startsWith(w)))) s = Math.max(s, 650);
  if (entry.words.some((w) => w.startsWith(q))) s = Math.max(s, 600);
  if (q.length >= 3 && entry.n.includes(q)) s = Math.max(s, 300);
  return s;
}

const OTC = new Set(["PNK", "OQX", "OQB", "OEM", "OGM", "OBB"]);

async function yahooSearch(q) {
  if (yahooCache.has(q)) return yahooCache.get(q);
  const load = async () => {
    const path = `/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`;
    const get = async (host) => {
      const res = await fetch(`https://${host}${path}`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(`Yahoo search ${res.status}`);
      return res.json();
    };
    const json = await Promise.any([get("query1.finance.yahoo.com"), get("query2.finance.yahoo.com")]);
    return (json.quotes ?? [])
      .filter((x) => ["EQUITY", "ETF"].includes(x.quoteType) && x.symbol && !OTC.has(x.exchange))
      .map((x) => ({ ticker: displayTicker(x.symbol.toUpperCase()), name: x.longname || x.shortname || x.symbol, exchange: x.exchDisp || x.exchange || null }));
  };
  try {
    const out = await cachedValue(`ysearch:${q}`, 7 * 86400 * 1000, async () => ({ items: await load() }));
    if (yahooCache.size > 500) yahooCache.clear();
    yahooCache.set(q, out.items);
    return out.items;
  } catch (err) {
    console.error("yahoo search failed:", err.errors?.map((e) => e.message).join("; ") || err.message);
    return [];
  }
}

// US symbols come from SEC's ticker list (fast, local); global listings (BIMBOA.MX, ASML.AS,
// PETR4.SA, 0700.HK...) come from Yahoo search. Results are interleaved by relevance.
export async function searchTickers(raw, limit = 8) {
  const q = norm(raw).slice(0, 40);
  if (!q) return [];
  const qt = compactTicker(raw).slice(0, 12);
  const qWords = q.split(" ");
  const [entries, yahoo] = await Promise.all([getIndex().catch(() => []), q.length >= 2 ? yahooSearch(q) : []]);
  const scored = [];
  for (const e of entries) {
    const s = score(e, q, qt, qWords);
    if (s > 0) scored.push([s, e]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].rank - b[1].rank);
  const sec = scored.slice(0, limit).map(([s, e]) => ({ ticker: e.ticker, name: e.name, exchange: "US", s }));
  const out = [];
  const add = (r) => {
    if (out.length < limit && r && !out.some((x) => x.ticker === r.ticker)) out.push({ ticker: r.ticker, name: r.name, exchange: r.exchange });
  };
  const exact = (r) => compactTicker(r.ticker) === qt || compactTicker(r.ticker.split(".")[0]) === qt;
  sec.filter((r) => r.s >= 1000).forEach(add);
  yahoo.filter(exact).forEach(add);
  // 5-letter symbols ending in F/Y are usually OTC copies of foreign listings; prefer the primary.
  const otcCopy = (r) => /^[A-Z]{4}[FY]$/.test(r.ticker);
  const secMain = sec.filter((r) => !otcCopy(r));
  for (let i = 0; i < limit; i++) {
    add(yahoo[i]);
    if (secMain[i] && secMain[i].s >= 600) add(secMain[i]);
  }
  secMain.forEach(add);
  sec.forEach(add);
  return out;
}
