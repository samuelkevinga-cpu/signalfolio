// Point-in-time fundamentals from SEC EDGAR "companyfacts" (free XBRL data for every SEC filer).
//
// Quarterly figures are rebuilt from what each 10-Q / 10-K reported: three-month values where a
// filing gives them, otherwise the difference between year-to-date values (cash-flow statements
// are only reported year to date). Each quarter keeps the date it was first filed, so history
// only uses numbers that were public at the time. Annual figures (10-K, 20-F, 40-F) keep the
// latest filed value so restated years compare like for like.
import { cachedValue } from "./global.js";
import { secJson, padCik } from "./sec.js";

const DAY_MS = 86400000;
const days = (a, b) => (new Date(b) - new Date(a)) / DAY_MS;

const G = (c) => ["us-gaap", c];
const I = (c) => ["ifrs-full", c];
const D = (c) => ["dei", c];

export const FLOW = {
  revenue: [G("RevenueFromContractWithCustomerExcludingAssessedTax"), G("Revenues"), G("SalesRevenueNet"), G("RevenueFromContractWithCustomerIncludingAssessedTax"), I("Revenue"), I("RevenueFromContractsWithCustomers")],
  grossProfit: [G("GrossProfit"), I("GrossProfit")],
  operatingIncome: [G("OperatingIncomeLoss"), I("ProfitLossFromOperatingActivities")],
  netIncome: [G("NetIncomeLoss"), G("ProfitLoss"), I("ProfitLossAttributableToOwnersOfParent"), I("ProfitLoss")],
  pretaxIncome: [G("IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest"), G("IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"), I("ProfitLossBeforeTax")],
  incomeTax: [G("IncomeTaxExpenseBenefit"), I("IncomeTaxExpenseContinuingOperations")],
  operatingCashFlow: [G("NetCashProvidedByUsedInOperatingActivities"), G("NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"), I("CashFlowsFromUsedInOperatingActivities")],
  capex: [G("PaymentsToAcquirePropertyPlantAndEquipment"), G("PaymentsToAcquireProductiveAssets"), I("PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities")],
  dilutedShares: [G("WeightedAverageNumberOfDilutedSharesOutstanding"), I("AdjustedWeightedAverageShares")],
};
export const INSTANT = {
  assets: [G("Assets"), I("Assets")],
  currentAssets: [G("AssetsCurrent"), I("CurrentAssets")],
  currentLiabilities: [G("LiabilitiesCurrent"), I("CurrentLiabilities")],
  liabilities: [G("Liabilities"), I("Liabilities")],
  equity: [G("StockholdersEquity"), G("StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"), I("EquityAttributableToOwnersOfParent"), I("Equity")],
  cash: [G("CashAndCashEquivalentsAtCarryingValue"), G("CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"), I("CashAndCashEquivalents")],
  longTermDebt: [G("LongTermDebt"), G("LongTermDebtNoncurrent"), G("LongTermDebtAndCapitalLeaseObligations"), I("NoncurrentBorrowings"), I("Borrowings")],
  currentDebt: [G("LongTermDebtCurrent"), G("DebtCurrent"), I("CurrentBorrowings")],
  retainedEarnings: [G("RetainedEarningsAccumulatedDeficit"), I("RetainedEarnings")],
  sharesOutstanding: [D("EntityCommonStockSharesOutstanding")],
};

const QUARTERLY_FORMS = /^(10-K|10-Q)/;
const ANNUAL_FORMS = /^(10-K|20-F|40-F)/;

function unitsOf(facts, [taxonomy, concept]) {
  const units = facts?.[taxonomy]?.[concept]?.units;
  if (!units) return null;
  const key = units.shares ? "shares" : units["USD/shares"] ? null : Object.keys(units).find((u) => /^[A-Z]{3}$/.test(u));
  return key ? { unit: key, list: units[key] } : null;
}

// Quarter values from one concept. Returns [{ start, end, val, filed }] sorted by end.
export function quarterlyFromFacts(list) {
  const first = new Map();
  for (const f of list) {
    if (!f.start || !QUARTERLY_FORMS.test(f.form ?? "")) continue;
    const k = `${f.start}|${f.end}`;
    const prev = first.get(k);
    if (!prev || f.filed < prev.filed) first.set(k, f);
  }
  const quarters = new Map();
  const groups = new Map();
  for (const f of first.values()) {
    const len = days(f.start, f.end);
    if (len >= 80 && len <= 100) quarters.set(f.end, { start: f.start, end: f.end, val: f.val, filed: f.filed });
    if (!groups.has(f.start)) groups.set(f.start, []);
    groups.get(f.start).push({ ...f, len });
  }
  for (const g of groups.values()) {
    g.sort((a, b) => a.end.localeCompare(b.end));
    for (let i = 1; i < g.length; i++) {
      const a = g[i - 1], b = g[i];
      const step = b.len - a.len;
      if (step < 80 || step > 100 || quarters.has(b.end)) continue;
      const start = new Date(new Date(a.end).getTime() + DAY_MS).toISOString().slice(0, 10);
      quarters.set(b.end, { start, end: b.end, val: b.val - a.val, filed: b.filed });
    }
  }
  return [...quarters.values()].sort((a, b) => a.end.localeCompare(b.end));
}

// Trailing twelve months at each quarter end where four consecutive quarters exist.
export function ttmSeries(quarters) {
  const out = [];
  for (let i = 3; i < quarters.length; i++) {
    const w = quarters.slice(i - 3, i + 1);
    const span = days(w[0].start, w[3].end);
    if (span < 350 || span > 380) continue;
    out.push({ end: w[3].end, val: w.reduce((s, q) => s + q.val, 0), filed: w.reduce((m, q) => (q.filed > m ? q.filed : m), w[0].filed) });
  }
  return out;
}

export function instantFromFacts(list, forms = QUARTERLY_FORMS, { sumSameFiling = false } = {}) {
  const byEnd = new Map();
  for (const f of list) {
    if (f.start || !forms.test(f.form ?? "")) continue;
    const prev = byEnd.get(f.end);
    if (sumSameFiling && prev && prev.accn === f.accn) { prev.val += f.val; continue; }
    if (!prev || f.filed < prev.filed) byEnd.set(f.end, { end: f.end, val: f.val, filed: f.filed, accn: f.accn });
  }
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end)).map(({ accn, ...r }) => r);
}

export function annualFromFacts(list) {
  const byEnd = new Map();
  for (const f of list) {
    if (!f.start || !ANNUAL_FORMS.test(f.form ?? "")) continue;
    const len = days(f.start, f.end);
    if (len < 350 || len > 380) continue;
    const prev = byEnd.get(f.end);
    if (!prev || f.filed > prev.filed) byEnd.set(f.end, { end: f.end, val: f.val, filed: f.filed });
  }
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
}

function annualInstant(list) {
  const byEnd = new Map();
  for (const f of list) {
    if (f.start || !ANNUAL_FORMS.test(f.form ?? "")) continue;
    const prev = byEnd.get(f.end);
    if (!prev || f.filed > prev.filed) byEnd.set(f.end, { end: f.end, val: f.val, filed: f.filed });
  }
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
}

// Pick the concept with the most recent data; merge older points from fallbacks.
function pick(facts, concepts, build) {
  let best = null;
  let currency = null;
  for (const c of concepts) {
    const u = unitsOf(facts, c);
    if (!u) continue;
    const s = build(u.list);
    if (!s.length) continue;
    if (!best || s.at(-1).end > best.at(-1).end) {
      const older = best ? best.filter((p) => p.end < s[0].end) : [];
      best = [...older, ...s];
      currency = u.unit;
    } else {
      best = [...s.filter((p) => p.end < best[0].end), ...best];
    }
  }
  return best ? { series: best, unit: currency } : null;
}

export function extractFacts(json) {
  const facts = json?.facts ?? {};
  const out = { quarterly: {}, ttm: {}, instant: {}, annual: {}, annualInstant: {}, currency: null };
  for (const [k, concepts] of Object.entries(FLOW)) {
    const q = pick(facts, concepts, quarterlyFromFacts);
    if (q) {
      out.quarterly[k] = q.series.slice(-48);
      out.ttm[k] = ttmSeries(q.series).slice(-44);
      if (k === "revenue" || k === "netIncome") out.currency ??= q.unit;
    }
    const a = pick(facts, concepts, annualFromFacts);
    if (a) out.annual[k] = a.series.slice(-11);
  }
  for (const [k, concepts] of Object.entries(INSTANT)) {
    const sumSameFiling = k === "sharesOutstanding";
    const s = pick(facts, concepts, (list) => instantFromFacts(list, k === "sharesOutstanding" ? /^(10-K|10-Q|20-F|40-F)/ : QUARTERLY_FORMS, { sumSameFiling }));
    if (s) out.instant[k] = s.series.slice(-48);
    const a = pick(facts, concepts, annualInstant);
    if (a) out.annualInstant[k] = a.series.slice(-11);
  }
  // Quarterly diluted share counts are averages; TTM sums of them are meaningless.
  delete out.ttm.dilutedShares;
  out.currency ??= Object.keys(facts["us-gaap"]?.Assets?.units ?? facts["ifrs-full"]?.Assets?.units ?? {})[0] ?? null;
  return out;
}

export async function companyFacts(cik) {
  return cachedValue(`secx:v1:${cik}`, 24 * 3600 * 1000, async () => {
    const json = await secJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${padCik(cik)}.json`);
    return { cik, name: json.entityName ?? null, ...extractFacts(json), fetchedAt: new Date().toISOString() };
  });
}

// Latest value at or before a date (by period end), optionally only if already filed by then.
export function asOf(series, date, { filedBy = true } = {}) {
  let hit = null;
  for (const p of series ?? []) {
    if (p.end > date) break;
    if (filedBy && p.filed > date) continue;
    hit = p;
  }
  return hit;
}
