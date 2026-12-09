import { secTickerMap } from "./market.js";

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

async function yahooSearch(q) {
  if (yahooCache.has(q)) return yahooCache.get(q);
  try {
    const res = await fetch(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`, {
      headers: { "user-agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(4000),
    });
    const json = res.ok ? await res.json() : {};
    const out = (json.quotes ?? [])
      .filter((x) => ["EQUITY", "ETF"].includes(x.quoteType) && x.symbol && !x.symbol.includes("."))
      .map((x) => ({ ticker: displayTicker(x.symbol.toUpperCase()), name: x.longname || x.shortname || x.symbol, exchange: x.exchDisp }));
    if (yahooCache.size > 500) yahooCache.clear();
    yahooCache.set(q, out);
    return out;
  } catch {
    return [];
  }
}

export async function searchTickers(raw, limit = 8) {
  const q = norm(raw).slice(0, 40);
  if (!q) return [];
  const qt = compactTicker(raw).slice(0, 12);
  const qWords = q.split(" ");
  const entries = await getIndex();
  const scored = [];
  for (const e of entries) {
    const s = score(e, q, qt, qWords);
    if (s > 0) scored.push([s, e]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].rank - b[1].rank);
  const results = scored.slice(0, limit).map(([, e]) => ({ ticker: e.ticker, name: e.name }));
  if (results.length < 3 && q.length >= 2) {
    for (const y of await yahooSearch(q)) {
      if (results.length >= limit) break;
      if (!results.some((r) => r.ticker === y.ticker)) results.push({ ticker: y.ticker, name: y.name });
    }
  }
  return results;
}
