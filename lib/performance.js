// Hypothetical performance of the user's *current* weights held over a past period, against SPY
// and QQQ, from Yahoo Finance adjusted daily closes (dividends reinvested). This is not the user's
// actual return: SignalFolio has no record of trades or deposits.
import { cachedValue, toYahoo } from "./global.js";

export const RANGES = ["1M", "3M", "6M", "YTD", "1Y"];
export const BENCHMARKS = ["SPY", "QQQ"];
const HOUR = 3600 * 1000;

async function dailyCloses(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`daily1y:${ys}`, 6 * HOUR, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(ys)}?range=1y&interval=1d&includeAdjustedClose=true`;
    const get = (host) => fetch(`https://${host}${path}`, { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, signal: AbortSignal.timeout(20000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${host} responded ${r.status}`))));
    const json = await get("query1.finance.yahoo.com").catch(() => get("query2.finance.yahoo.com"));
    const r = json?.chart?.result?.[0];
    if (!r?.timestamp) throw new Error(`No daily prices for ${ys}`);
    const adj = r.indicators?.adjclose?.[0]?.adjclose ?? r.indicators?.quote?.[0]?.close ?? [];
    return {
      currency: r.meta?.currency ?? null,
      points: r.timestamp.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), adj[i]]).filter(([, c]) => typeof c === "number" && c > 0),
    };
  });
}

export function rangeStart(range, today = new Date()) {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  if (range === "YTD") return `${d.getUTCFullYear() - 1}-12-31`;
  const months = { "1M": 1, "3M": 3, "6M": 6, "1Y": 12 }[range] ?? 12;
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

// Last close on or before each date (series sorted by date).
function aligner(points) {
  let i = 0;
  let last = null;
  return (date) => {
    while (i < points.length && points[i][0] <= date) last = points[i++][1];
    return last;
  };
}

// weights: [{ ticker, weight }]; series: { [ticker]: [[date, close], ...] }; calendar: trading dates.
export function computeBacktest({ weights, series, benchmarks = {}, calendar, start }) {
  const base = calendar.filter((d) => d <= start).at(-1) ?? calendar[0];
  const dates = calendar.filter((d) => d >= base);
  if (dates.length < 2) return null;

  const included = [];
  const missing = [];
  for (const w of weights) {
    const pts = series[w.ticker];
    const p0 = pts ? aligner(pts)(base) : null;
    if (!pts || p0 == null || !(w.weight > 0)) missing.push(w.ticker);
    else included.push({ ...w, pts, p0 });
  }
  const totalWeight = weights.reduce((s, w) => s + (w.weight > 0 ? w.weight : 0), 0);
  const coveredWeight = included.reduce((s, w) => s + w.weight, 0);
  const pct = (v) => Math.round(v * 10000) / 100;

  let portfolio = null;
  const contributions = [];
  if (included.length) {
    const at = included.map((w) => aligner(w.pts));
    portfolio = dates.map((d) => {
      const value = included.reduce((s, w, i) => s + (w.weight / coveredWeight) * ((at[i](d) ?? w.p0) / w.p0), 0);
      return pct(value - 1);
    });
    const end = dates.at(-1);
    for (const w of included) {
      const ret = aligner(w.pts)(end) / w.p0 - 1;
      contributions.push({ ticker: w.ticker, weight: pct(w.weight / coveredWeight), returnPct: pct(ret), contributionPct: pct((w.weight / coveredWeight) * ret) });
    }
    contributions.sort((a, b) => b.contributionPct - a.contributionPct);
  }

  const bench = {};
  for (const [sym, pts] of Object.entries(benchmarks)) {
    const at = aligner(pts);
    const p0 = at(base);
    if (p0 == null) continue;
    const at2 = aligner(pts);
    bench[sym] = dates.map((d) => pct((at2(d) ?? p0) / p0 - 1));
  }

  return {
    base,
    dates,
    portfolio,
    benchmarks: bench,
    returns: { portfolio: portfolio?.at(-1) ?? null, ...Object.fromEntries(Object.entries(bench).map(([k, v]) => [k, v.at(-1)])) },
    coveragePct: totalWeight > 0 ? pct(coveredWeight / totalWeight) : 0,
    missing,
    contributions,
  };
}

export async function getPerformance(holdings, range = "YTD") {
  const weights = holdings.filter((h) => h.ticker && Number(h.value) > 0).map((h) => ({ ticker: h.ticker, weight: Number(h.value) }));
  const symbols = [...new Set([...BENCHMARKS, ...weights.map((w) => w.ticker)])].slice(0, 45);
  const series = {};
  const currencies = {};
  let next = 0;
  const worker = async () => {
    while (next < symbols.length) {
      const s = symbols[next++];
      try {
        const d = await dailyCloses(s);
        series[s] = d.points;
        currencies[s] = d.currency;
      } catch (err) {
        console.error(`daily prices failed for ${s}:`, err.message);
      }
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  const calendar = series.SPY?.map(([d]) => d) ?? [];
  if (!calendar.length) return { range, available: false, reason: "benchmark_unavailable" };
  const result = computeBacktest({
    weights,
    series,
    benchmarks: Object.fromEntries(BENCHMARKS.filter((b) => series[b]).map((b) => [b, series[b]])),
    calendar,
    start: rangeStart(range),
  });
  if (!result) return { range, available: false, reason: "not_enough_data" };
  const nonUsd = weights.filter((w) => currencies[w.ticker] && currencies[w.ticker] !== "USD").map((w) => w.ticker);
  return { range, available: true, source: "Yahoo Finance adjusted daily closes (delayed)", nonUsd, ...result, generatedAt: new Date().toISOString() };
}
