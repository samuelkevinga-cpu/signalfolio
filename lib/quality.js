// Quality score from annual SEC filings (10-K, 20-F, 40-F):
//   Piotroski F-score   nine yes/no tests on profitability, debt and efficiency (0–9)
//   Median ROIC (5y)    operating income after tax ÷ (equity + debt). Cash is not subtracted, so
//                       cash-rich companies are not inflated; values above 80% are "needs review".
//   Gross margin        standard deviation of the last five years, in percentage points
//   Altman Z            distress warning, non-financial companies only
// "Quality" = F-score ≥ 7, median ROIC ≥ 12% and Z > 2.99. Banks, insurers and holding companies
// use median ROE ≥ 12% instead, and their F-score, ROIC and Z are not shown (they do not apply).
import { companyFacts } from "./secfacts.js";
import { companyInfo } from "./filings.js";
import { sicKind } from "./history.js";
import { cikFor } from "./sec.js";
import { cachedValue, getQuotes, toYahoo, fxToUsd } from "./global.js";

export const QUALITY_RULES = { minF: 7, minRoic: 12, minZ: 2.99, minRoe: 12, maxPlausibleRoic: 80, steadyMarginPts: 3 };

const median = (xs) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const stdev = (xs) => {
  const s = xs.filter(Number.isFinite);
  if (s.length < 3) return null;
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  return Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / (s.length - 1));
};

// Annual records keyed by fiscal year end, with instants matched to the same date (±10 days).
export function annualRecords(facts) {
  const ends = (facts.annual.revenue ?? facts.annual.netIncome ?? []).map((p) => p.end);
  const near = (series, end) => (series ?? []).find((p) => Math.abs(new Date(p.end) - new Date(end)) <= 10 * 86400000)?.val ?? null;
  return ends.map((end) => {
    const r = { end };
    for (const [k, s] of Object.entries(facts.annual)) r[k] = near(s, end);
    for (const [k, s] of Object.entries(facts.annualInstant)) r[k] = near(s, end);
    return r;
  });
}

export function piotroski(recs) {
  const [a, b, c] = [recs.at(-1), recs.at(-2), recs.at(-3)];
  if (!a || !b) return { score: null, tests: [], reason: "needs_two_years" };
  const avgOrEnd = (cur, prev, k) => (prev?.[k] != null ? prev[k] : cur[k]);
  const roa = (cur, prev) => { const ta = avgOrEnd(cur, prev, "assets"); return cur.netIncome != null && ta > 0 ? cur.netIncome / ta : null; };
  const lev = (r) => (r.assets > 0 && r.longTermDebt != null ? r.longTermDebt / r.assets : r.assets > 0 ? 0 : null);
  const cr = (r) => (r.currentLiabilities > 0 && r.currentAssets != null ? r.currentAssets / r.currentLiabilities : null);
  const gm = (r) => (r.revenue > 0 && r.grossProfit != null ? r.grossProfit / r.revenue : null);
  const at = (cur, prev) => { const ta = avgOrEnd(cur, prev, "assets"); return cur.revenue != null && ta > 0 ? cur.revenue / ta : null; };
  const cmp = (x, y, f) => (x != null && y != null ? f(x, y) : null);
  const tests = [
    ["positiveNetIncome", a.netIncome != null ? a.netIncome > 0 : null],
    ["positiveCashFlow", a.operatingCashFlow != null ? a.operatingCashFlow > 0 : null],
    ["risingRoa", cmp(roa(a, b), roa(b, c), (x, y) => x > y)],
    ["cashAboveEarnings", a.operatingCashFlow != null && a.netIncome != null ? a.operatingCashFlow > a.netIncome : null],
    ["lowerLeverage", cmp(lev(a), lev(b), (x, y) => x <= y)],
    ["higherCurrentRatio", cmp(cr(a), cr(b), (x, y) => x > y)],
    ["noDilution", cmp(a.dilutedShares ?? a.sharesOutstanding, b.dilutedShares ?? b.sharesOutstanding, (x, y) => x <= y * 1.005)],
    ["higherGrossMargin", cmp(gm(a), gm(b), (x, y) => x > y)],
    ["higherAssetTurnover", cmp(at(a, b), at(b, c), (x, y) => x > y)],
  ].map(([id, pass]) => ({ id, pass }));
  const known = tests.filter((t) => t.pass !== null).length;
  const score = tests.filter((t) => t.pass === true).length;
  return { score: known === 9 ? score : null, partial: known < 9 ? { score, of: known } : null, tests, fy: a.end, reason: known < 9 ? "missing_fields" : null };
}

export function roicSeries(recs) {
  return recs.map((r) => {
    if (r.operatingIncome == null || r.equity == null) return { end: r.end, value: null };
    const rate = r.incomeTax != null && r.pretaxIncome > 0 ? Math.min(0.5, Math.max(0, r.incomeTax / r.pretaxIncome)) : 0.21;
    const invested = r.equity + (r.longTermDebt ?? 0) + (r.currentDebt ?? 0);
    if (!(invested > 0)) return { end: r.end, value: null, review: "negative_capital" };
    const value = ((r.operatingIncome * (1 - rate)) / invested) * 100;
    return { end: r.end, value, review: value > QUALITY_RULES.maxPlausibleRoic ? "implausible" : null };
  });
}

export function altmanZ(r, marketValue) {
  if (!r || !(r.assets > 0) || !(r.liabilities > 0) || marketValue == null) return null;
  const wc = r.currentAssets != null && r.currentLiabilities != null ? r.currentAssets - r.currentLiabilities : null;
  if (wc == null || r.retainedEarnings == null || r.operatingIncome == null || r.revenue == null) return null;
  return 1.2 * (wc / r.assets) + 1.4 * (r.retainedEarnings / r.assets) + 3.3 * (r.operatingIncome / r.assets) + 0.6 * (marketValue / r.liabilities) + 1.0 * (r.revenue / r.assets);
}

export function computeQuality({ facts, kind = "other", marketValue = null }) {
  const recs = annualRecords(facts).slice(-6);
  const last5 = recs.slice(-5);
  const review = [];
  if (!recs.length) return { available: false, reason: "no_annual_reports" };
  const gms = last5.map((r) => (r.revenue > 0 && r.grossProfit != null ? (r.grossProfit / r.revenue) * 100 : null)).filter((x) => x != null);
  const grossMargin = { latest: gms.at(-1) ?? null, stdevPts: stdev(gms), years: gms.length };
  grossMargin.steady = grossMargin.stdevPts != null ? grossMargin.stdevPts <= QUALITY_RULES.steadyMarginPts : null;

  if (kind !== "other") {
    const roes = last5.map((r) => (r.netIncome != null && r.equity > 0 ? (r.netIncome / r.equity) * 100 : null));
    const roe = median(roes);
    if (kind === "insurer" || kind === "holding") review.push({ metric: "roe", reason: "investment_gains" });
    return {
      available: true, kind, fy: recs.at(-1).end, years: recs.length,
      fscore: { score: null, reason: "not_meaningful_financial" },
      roic: { median: null, reason: "not_meaningful_financial" },
      roe: { median: roe, years: roes.filter((x) => x != null).length, review: kind === "bank" ? null : "investment_gains" },
      z: { value: null, reason: "not_meaningful_financial" },
      grossMargin: { latest: null, stdevPts: null, reason: "not_meaningful_financial" },
      quality: roe != null && kind === "bank" ? roe >= QUALITY_RULES.minRoe : null,
      review,
    };
  }
  const f = piotroski(recs);
  const rs = roicSeries(last5);
  const usable = rs.filter((x) => x.value != null && !x.review).map((x) => x.value);
  const roicMedian = median(usable);
  const roicReview = rs.some((x) => x.review === "implausible") ? "implausible" : rs.some((x) => x.review === "negative_capital") ? "negative_capital" : null;
  if (roicReview) review.push({ metric: "roic", reason: roicReview });
  const latest = recs.at(-1);
  const cashHeavy = latest.cash != null && latest.equity > 0 && latest.cash > 0.5 * (latest.equity + (latest.longTermDebt ?? 0));
  if (cashHeavy) review.push({ metric: "roic", reason: "cash_rich" });
  const z = altmanZ(latest, marketValue);
  const roic = { median: roicMedian, years: usable.length, series: rs, review: roicReview };
  const quality = f.score != null && roicMedian != null && z != null && !roicReview
    ? f.score >= QUALITY_RULES.minF && roicMedian >= QUALITY_RULES.minRoic && z > QUALITY_RULES.minZ
    : null;
  return {
    available: true, kind, fy: latest.end, years: recs.length,
    fscore: f,
    roic,
    z: { value: z, zone: z == null ? null : z > 2.99 ? "safe" : z >= 1.81 ? "grey" : "distress" },
    grossMargin,
    quality,
    review,
  };
}

export async function qualityScore(ticker) {
  const id = await cikFor(ticker);
  if (!id) return { available: false, reason: "not_sec_filer" };
  return cachedValue(`quality:v1:${ticker}`, 12 * 3600 * 1000, async () => {
    const [facts, info, quotes] = await Promise.all([companyFacts(id.cik), companyInfo(id.cik).catch(() => null), getQuotes([ticker]).catch(() => ({}))]);
    const q = quotes[toYahoo(ticker)];
    let marketValue = null;
    if (q?.marketCap) {
      if (!facts.currency || facts.currency === q.currency) marketValue = q.marketCap;
      else {
        const [a, b] = await Promise.all([fxToUsd(q.currency).catch(() => null), fxToUsd(facts.currency).catch(() => null)]);
        if (a?.rate && b?.rate) marketValue = (q.marketCap * a.rate) / b.rate;
      }
    }
    return { ...computeQuality({ facts, kind: sicKind(info?.sic), marketValue }), source: "SEC EDGAR companyfacts (annual reports)" };
  });
}
