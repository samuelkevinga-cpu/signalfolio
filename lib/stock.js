// Stock page data from the free sources SignalFolio already uses:
// Yahoo Finance quotes and daily closes, SEC EDGAR company facts, and Yahoo industry.
// Missing figures stay null so the page can show a dash. Nothing here is a recommendation.
import { cachedValue, getQuotes, getProfile, getResearch, toYahoo } from "./global.js";
import { companyFacts, asOf } from "./secfacts.js";
import { cikFor } from "./sec.js";

const HOUR = 3600 * 1000;

// Same-industry peers used when Yahoo names the industry. The stock itself is removed.
export const INDUSTRY_PEERS = {
  "Auto Manufacturers": ["TSLA", "GM", "F", "HMC", "TM", "STLA", "RACE"],
  "Consumer Electronics": ["AAPL", "SONY", "DELL", "HPQ"],
  Semiconductors: ["NVDA", "AMD", "AVGO", "TSM", "INTC", "QCOM", "TXN", "MU", "AMAT"],
  "Semiconductor Equipment & Materials": ["AMAT", "LRCX", "KLAC", "ASML"],
  "Software—Infrastructure": ["MSFT", "ORCL", "ADBE", "CRM"],
  "Software - Infrastructure": ["MSFT", "ORCL", "ADBE", "CRM"],
  "Software—Application": ["ADBE", "CRM", "INTU", "NOW"],
  "Software - Application": ["ADBE", "CRM", "INTU", "NOW"],
  "Internet Content & Information": ["GOOGL", "META", "BIDU"],
  "Internet Retail": ["AMZN", "BABA", "JD", "MELI"],
  "Banks—Diversified": ["JPM", "BAC", "WFC", "C"],
  "Banks - Diversified": ["JPM", "BAC", "WFC", "C"],
  "Credit Services": ["V", "MA", "AXP"],
  "Drug Manufacturers—General": ["JNJ", "LLY", "PFE", "MRK", "ABBV"],
  "Drug Manufacturers - General": ["JNJ", "LLY", "PFE", "MRK", "ABBV"],
  "Household & Personal Products": ["PG", "KO", "CL"],
  "Beverages—Non-Alcoholic": ["KO", "PEP"],
  "Beverages - Non-Alcoholic": ["KO", "PEP"],
  "Discount Stores": ["WMT", "COST", "TGT"],
  "Home Improvement Retail": ["HD", "LOW"],
  Restaurants: ["MCD", "SBUX", "CMG"],
  "Footwear & Accessories": ["NKE", "DECK"],
};

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function margin(income, revenue) {
  const a = num(income);
  const b = num(revenue);
  if (a == null || b == null || b === 0) return null;
  return (a / b) * 100;
}

function average(values) {
  const xs = values.map(num).filter((v) => v != null);
  if (!xs.length) return null;
  return xs.reduce((s, v) => s + v, 0) / xs.length;
}

function median(values) {
  const xs = values.map(num).filter((v) => v != null).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

async function dailyCloses(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`stock1y:${ys}`, 6 * HOUR, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(ys)}?range=1y&interval=1d&includeAdjustedClose=true`;
    const get = (host) => fetch(`https://${host}${path}`, { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, signal: AbortSignal.timeout(20000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${host} responded ${r.status}`))));
    const json = await get("query1.finance.yahoo.com").catch(() => get("query2.finance.yahoo.com"));
    const r = json?.chart?.result?.[0];
    if (!r?.timestamp) return { currency: null, points: [] };
    const adj = r.indicators?.adjclose?.[0]?.adjclose ?? r.indicators?.quote?.[0]?.close ?? [];
    return {
      currency: r.meta?.currency ?? null,
      points: r.timestamp.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), adj[i]]).filter(([, c]) => typeof c === "number" && c > 0),
    };
  });
}

async function monthlyCloses(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`stock6y:${ys}`, 24 * HOUR, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(ys)}?range=6y&interval=1mo`;
    const get = (host) => fetch(`https://${host}${path}`, { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, signal: AbortSignal.timeout(20000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${host} responded ${r.status}`))));
    const json = await get("query1.finance.yahoo.com").catch(() => get("query2.finance.yahoo.com"));
    const r = json?.chart?.result?.[0];
    if (!r?.timestamp) return [];
    const closes = r.indicators?.quote?.[0]?.close ?? [];
    return r.timestamp.map((t, i) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] })).filter((p) => typeof p.close === "number" && p.close > 0);
  });
}

async function factsFor(symbol) {
  const hit = await cikFor(symbol).catch(() => null);
  if (!hit) return null;
  return companyFacts(hit.cik).catch(() => null);
}

function latest(series) {
  return series?.length ? series[series.length - 1] : null;
}

function ttmAt(facts, key, date) {
  return asOf(facts?.ttm?.[key], date, { filedBy: false });
}

function marginsFromQuarter(facts, indexFromEnd) {
  const rev = facts?.quarterly?.revenue ?? [];
  const point = rev[rev.length - 1 - indexFromEnd];
  if (!point) return null;
  const at = (key) => (facts.quarterly[key] ?? []).find((p) => p.end === point.end)?.val ?? null;
  return {
    end: point.end,
    revenue: num(point.val),
    gross: margin(at("grossProfit"), point.val),
    operating: margin(at("operatingIncome"), point.val),
    net: margin(at("netIncome"), point.val),
    netIncome: num(at("netIncome")),
  };
}

function annualMargins(facts) {
  const rev = facts?.annual?.revenue ?? [];
  return rev.slice(-5).map((point) => {
    const at = (key) => (facts.annual[key] ?? []).find((p) => p.end === point.end)?.val ?? null;
    return {
      end: point.end,
      revenue: num(point.val),
      gross: margin(at("grossProfit"), point.val),
      operating: margin(at("operatingIncome"), point.val),
      net: margin(at("netIncome"), point.val),
    };
  });
}

function peOn(date, price, facts) {
  const ni = ttmAt(facts, "netIncome", date);
  const shares = asOf(facts?.instant?.sharesOutstanding, date, { filedBy: false })
    ?? asOf(facts?.quarterly?.dilutedShares, date, { filedBy: false });
  if (!ni || !(ni.val > 0) || !shares?.val || !(price > 0)) return null;
  return (price * shares.val) / ni.val;
}

function peAverages(monthly, facts) {
  if (!facts || !monthly.length) return { y1: null, y5: null };
  const series = monthly.map((p) => peOn(p.date, p.close, facts)).filter((v) => v != null && v > 0 && v < 10000);
  return {
    y1: series.length >= 6 ? average(series.slice(-12)) : null,
    y5: series.length >= 24 ? average(series.slice(-60)) : null,
  };
}

function financeBlock(facts, quote, monthly) {
  const lastQ = marginsFromQuarter(facts, 0);
  const quarters = [0, 1, 2, 3].map((i) => marginsFromQuarter(facts, i)).filter(Boolean);
  const years = annualMargins(facts);
  const yearAvg = (key) => (quarters.length === 4 ? average(quarters.map((q) => q[key])) : null);
  const fiveAvg = (key) => (years.length >= 3 ? average(years.map((q) => q[key])) : null);
  const pe = peAverages(monthly, facts);
  const latestPe = quote?.trailingPE > 0 ? quote.trailingPE : null;
  return {
    quarterEnd: lastQ?.end ?? null,
    revenue: { last: lastQ?.revenue ?? null, y1: yearAvg("revenue"), y5: fiveAvg("revenue") },
    gross: { last: lastQ?.gross ?? null, y1: yearAvg("gross"), y5: fiveAvg("gross") },
    operating: { last: lastQ?.operating ?? null, y1: yearAvg("operating"), y5: fiveAvg("operating") },
    net: { last: lastQ?.net ?? null, y1: yearAvg("net"), y5: fiveAvg("net") },
    pe: { last: latestPe, y1: pe.y1, y5: pe.y5 },
  };
}

function roeFromFacts(facts) {
  const ni = latest(facts?.ttm?.netIncome)?.val ?? latest(facts?.annual?.netIncome)?.val;
  const equity = latest(facts?.instant?.equity)?.val ?? latest(facts?.annualInstant?.equity)?.val;
  if (ni == null || !(equity > 0)) return null;
  return (ni / equity) * 100;
}

function ratioSnapshot(research, facts) {
  const m = research?.metrics ?? {};
  const lastQ = marginsFromQuarter(facts, 0);
  const ttmRev = latest(facts?.ttm?.revenue)?.val;
  const ttmNi = latest(facts?.ttm?.netIncome)?.val;
  const ttmGross = latest(facts?.ttm?.grossProfit)?.val;
  const ttmOp = latest(facts?.ttm?.operatingIncome)?.val;
  return {
    pe: num(m.pe?.value) ?? (research ? null : null),
    gross: margin(ttmGross, ttmRev) ?? num(m.grossMargin?.value) ?? lastQ?.gross ?? null,
    operating: margin(ttmOp, ttmRev) ?? num(m.operatingMargin?.value) ?? lastQ?.operating ?? null,
    net: margin(ttmNi, ttmRev) ?? lastQ?.net ?? null,
    roe: num(m.roe?.value) ?? roeFromFacts(facts),
    fcfYield: num(m.fcfYield?.value),
    revenueGrowth: num(m.revenueGrowth?.value),
    roic: num(m.roic?.value),
  };
}

export function peersFor(industry, symbol) {
  const list = INDUSTRY_PEERS[industry] ?? [];
  const self = toYahoo(symbol);
  return list.filter((s) => s !== self);
}

async function snapshot(symbol) {
  const ys = toYahoo(symbol);
  const [quotes, profile, research, facts, monthly] = await Promise.all([
    getQuotes([ys]).catch(() => ({})),
    getProfile(ys).catch(() => ({})),
    getResearch(ys).catch(() => null),
    factsFor(ys),
    monthlyCloses(ys).catch(() => []),
  ]);
  const quote = quotes[ys] ?? null;
  return {
    symbol: ys,
    name: quote?.name ?? research?.name ?? ys,
    industry: profile?.industry ?? research?.industry ?? null,
    sector: profile?.sector ?? research?.sector ?? null,
    currency: quote?.currency ?? research?.currency ?? null,
    price: num(quote?.price) ?? num(research?.price),
    changePct: num(quote?.changePct) ?? num(research?.changePct),
    high52: num(quote?.high52),
    low52: num(quote?.low52),
    marketCap: num(quote?.marketCap),
    quoteTime: quote?.marketTime ?? null,
    ratios: {
      ...ratioSnapshot(research, facts),
      pe: num(quote?.trailingPE) > 0 ? num(quote.trailingPE) : num(research?.metrics?.pe?.value),
    },
    finance: financeBlock(facts, quote, monthly),
  };
}

export async function getStockHover(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`stockhover:v1:${ys}`, 30 * 60 * 1000, async () => {
    const [snap, closes] = await Promise.all([snapshot(ys), dailyCloses(ys).catch(() => ({ points: [] }))]);
    const points = closes.points ?? [];
    const first = points[0]?.[1];
    const last = points.at(-1)?.[1];
    return {
      symbol: ys,
      name: snap.name,
      price: snap.price,
      currency: snap.currency,
      yearChangePct: first && last ? (last / first - 1) * 100 : null,
      closes: points.map((p) => p[1]),
      pe: snap.ratios.pe,
      gross: snap.ratios.gross,
      net: snap.ratios.net,
      asOf: snap.quoteTime,
    };
  });
}

export async function getStockPage(symbol, peerSymbol = null) {
  const ys = toYahoo(symbol);
  const base = await snapshot(ys);
  const peers = peersFor(base.industry, ys);
  const peer = peerSymbol && peers.includes(toYahoo(peerSymbol)) ? toYahoo(peerSymbol) : (peers[0] ?? null);
  const [chart, peerChart, peerSnap, peerRows] = await Promise.all([
    dailyCloses(ys).catch(() => ({ points: [] })),
    peer ? dailyCloses(peer).catch(() => ({ points: [] })) : Promise.resolve({ points: [] }),
    peer ? snapshot(peer).catch(() => null) : Promise.resolve(null),
    Promise.all(peers.slice(0, 8).map((s) => snapshot(s).catch(() => null))),
  ]);
  const industryRows = peerRows.filter(Boolean);
  const industryMedian = {};
  for (const key of ["pe", "gross", "operating", "net", "roe", "fcfYield", "revenueGrowth", "roic"]) {
    industryMedian[key] = median(industryRows.map((row) => row.ratios[key]));
  }
  return {
    ...base,
    peers,
    peer,
    chart: chart.points ?? [],
    peerChart: peerChart.points ?? [],
    peerName: peerSnap?.name ?? null,
    peerRatios: peerSnap?.ratios ?? null,
    peerFinance: peerSnap?.finance ?? null,
    industryMedian,
    industryCount: industryRows.length,
    sources: "Yahoo Finance and SEC EDGAR",
  };
}
