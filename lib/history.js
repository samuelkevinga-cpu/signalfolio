// Valuation vs the company's own history, month by month over up to 10 years.
//   P/E     = market value ÷ net income over the last 12 months
//   EV/FCF  = (market value + debt − cash) ÷ (operating cash flow − capital spending), last 12 months
//   P/B     = market value ÷ shareholders' equity (banks and insurers use this instead)
// Market value at each month = Yahoo's split-adjusted month-end close × the share count from the
// latest SEC cover page filed by then, restated for any later splits. Only figures already filed
// at each month are used. Today's value is ranked as a percentile against the monthly history.
import { cachedValue, getQuotes, toYahoo } from "./global.js";
import { companyFacts, asOf } from "./secfacts.js";
import { companyInfo } from "./filings.js";
import { cikFor } from "./sec.js";

const MIN_MONTHS = 60;
export const CHEAP_PCTL = 20;

export function sicKind(sic) {
  const n = Number(sic);
  if (!Number.isFinite(n)) return "other";
  if (n >= 6000 && n <= 6299) return "bank";
  if (n >= 6300 && n <= 6411) return "insurer";
  if (n >= 6700 && n <= 6799) return "holding";
  return "other";
}

async function monthlyWithSplits(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`hist10y:${ys}`, 24 * 3600 * 1000, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(ys)}?range=10y&interval=1mo&events=split`;
    const res = await fetch(`https://query1.finance.yahoo.com${path}`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) })
      .then((r) => (r.ok ? r : fetch(`https://query2.finance.yahoo.com${path}`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) })));
    if (!res.ok) throw new Error(`Yahoo chart responded ${res.status}`);
    const r = (await res.json())?.chart?.result?.[0];
    const closes = r?.indicators?.quote?.[0]?.close ?? [];
    const points = (r?.timestamp ?? []).map((t, i) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] })).filter((p) => typeof p.close === "number");
    const splits = Object.values(r?.events?.splits ?? {}).map((s) => ({ date: new Date(s.date * 1000).toISOString().slice(0, 10), ratio: s.numerator / s.denominator })).filter((s) => s.ratio > 0);
    return { points, splits, currency: r?.meta?.currency ?? null };
  });
}

const splitFactorAfter = (splits, date) => splits.filter((s) => s.date > date).reduce((f, s) => f * s.ratio, 1);

export function percentile(history, current) {
  const xs = history.filter((x) => Number.isFinite(x));
  if (!xs.length || !Number.isFinite(current)) return null;
  return (xs.filter((x) => x < current).length / xs.length) * 100;
}

export function quantile(history, q) {
  const xs = history.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const pos = (xs.length - 1) * (q / 100);
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo);
}

// Pure: given SEC facts, monthly closes, splits and today's price, compute the series.
export function computeHistory({ facts, monthly, splits = [], priceNow, today = new Date().toISOString().slice(0, 10), kind = "other" }) {
  const { ttm, instant } = facts;
  const debtAt = (d) => (asOf(instant.longTermDebt, d)?.val ?? 0) + (asOf(instant.currentDebt, d)?.val ?? 0);
  const pointAt = (date, close) => {
    const sh = asOf(instant.sharesOutstanding, date);
    if (!sh || !(close > 0)) return null;
    const mv = close * sh.val * splitFactorAfter(splits, sh.end);
    const ni = asOf(ttm.netIncome, date)?.val;
    const op = asOf(ttm.operatingIncome, date)?.val;
    const ocf = asOf(ttm.operatingCashFlow, date)?.val;
    const capex = asOf(ttm.capex, date)?.val;
    const eq = asOf(instant.equity, date)?.val;
    const cash = asOf(instant.cash, date)?.val ?? 0;
    const fcf = ocf != null && capex != null ? ocf - Math.abs(capex) : null;
    return {
      date,
      mv,
      ni,
      op,
      eq,
      sharesAdj: sh.val * splitFactorAfter(splits, sh.end),
      pe: ni > 0 ? mv / ni : null,
      evFcf: fcf > 0 ? (mv + debtAt(date) - cash) / fcf : null,
      pb: eq > 0 ? mv / eq : null,
    };
  };
  const months = monthly.filter((p) => p.date < today.slice(0, 7) + "-01").slice(-120).map((p) => pointAt(p.date, p.close)).filter(Boolean);
  const now = pointAt(today, priceNow);
  if (!now) return { available: false, reason: "no_shares_or_price" };

  const review = [];
  const metric = (key) => {
    const hist = months.map((m) => m[key]).filter((x) => x != null && x > 0 && x < 1000);
    const value = now[key];
    if (value == null) return { value: null, reason: key === "pe" ? "negative_earnings" : key === "evFcf" ? "negative_fcf" : "negative_equity" };
    if (hist.length < MIN_MONTHS) return { value, months: hist.length, percentile: null, reason: "needs_five_years" };
    return { value, months: hist.length, percentile: percentile(hist, value), p20: quantile(hist, CHEAP_PCTL), median: quantile(hist, 50), from: months[0]?.date };
  };
  const out = { pe: metric("pe"), evFcf: metric("evFcf"), pb: metric("pb") };

  if (kind === "insurer" || kind === "holding") {
    out.pe = { value: null, reason: "not_meaningful_insurer", hidden: out.pe.value };
    out.evFcf = { value: null, reason: "not_meaningful_financial" };
    review.push({ metric: "pe", reason: "insurer_holding" });
  } else if (kind === "bank") {
    out.evFcf = { value: null, reason: "not_meaningful_financial" };
  }
  if (out.pe.value != null) {
    if (now.op > 0 && now.ni > 1.5 * now.op) { out.pe.review = "non_operating_gains"; review.push({ metric: "pe", reason: "non_operating_gains" }); }
    if (out.pe.value > 150 || out.pe.value < 3) { out.pe.review ??= "extreme"; review.push({ metric: "pe", reason: "extreme" }); }
  }
  const primary = kind === "other" ? "pe" : "pb";
  const p = out[primary];
  const buyBelow = p.p20 != null && !p.review
    ? (primary === "pe" ? (p.p20 * now.ni) / now.sharesAdj : (p.p20 * now.eq) / now.sharesAdj)
    : null;
  return {
    available: true,
    kind,
    primary,
    asOf: today,
    ...out,
    cheap: p.percentile != null && !p.review ? p.percentile < CHEAP_PCTL : null,
    buyBelow: buyBelow > 0 ? buyBelow : null,
    review,
    series: months.map((m) => ({ date: m.date, pe: m.pe, evFcf: m.evFcf, pb: m.pb })),
  };
}

export async function valuationHistory(ticker) {
  const id = await cikFor(ticker);
  if (!id) return { available: false, reason: "not_sec_filer" };
  return cachedValue(`valhist:v1:${ticker}`, 12 * 3600 * 1000, async () => {
    const [facts, info, chart, quotes] = await Promise.all([companyFacts(id.cik), companyInfo(id.cik).catch(() => null), monthlyWithSplits(ticker), getQuotes([ticker]).catch(() => ({}))]);
    const q = quotes[toYahoo(ticker)];
    const priceNow = q?.price ?? chart.points.at(-1)?.close ?? null;
    if (!facts.ttm.netIncome?.length) return { available: false, reason: "needs_quarterly_reports" };
    if (facts.currency && chart.currency && facts.currency !== chart.currency) return { available: false, reason: "currency_mismatch" };
    const r = computeHistory({ facts, monthly: chart.points, splits: chart.splits, priceNow, kind: sicKind(info?.sic) });
    return { ...r, currency: chart.currency, price: priceNow, source: "SEC EDGAR companyfacts + Yahoo Finance monthly closes" };
  });
}
