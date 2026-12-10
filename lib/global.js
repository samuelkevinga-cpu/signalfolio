// Global market data from free sources:
//   Yahoo Finance (quotes, profiles, annual fundamentals, monthly prices; unofficial, delayed)
//   SEC EDGAR XBRL company facts (10-K, 20-F, 40-F filers; us-gaap or ifrs-full)
//   ECB euro foreign exchange reference rates (FX to USD), Yahoo FX as fallback
// Every metric carries its source and as-of date; anything that cannot be computed is
// returned as unavailable with a reason, never estimated.
import { sql } from "./db.js";
import { secTickerMap } from "./market.js";

const UA = "Mozilla/5.0";
const SEC_UA = process.env.SEC_USER_AGENT || "SignalFolio portfolio-alerts admin@signalfolio.app";
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

export const SOURCES = {
  sec: "SEC EDGAR XBRL",
  yahooFund: "Yahoo Finance fundamentals",
  yahooQuote: "Yahoo Finance quote (delayed)",
  yahooChart: "Yahoo Finance monthly prices",
  yahooChartQuote: "Yahoo Finance chart (delayed)",
  ecb: "ECB reference rates",
  yahooFx: "Yahoo Finance FX",
};

// ---------------------------------------------------------------- cache helpers
async function readCache(keys) {
  if (!keys.length) return new Map();
  const rows = await sql("select cache_key, data, fetched_at from market_cache where cache_key = any($1)", [keys]);
  return new Map(rows.map((r) => [r.cache_key, { data: r.data, at: new Date(r.fetched_at).getTime() }]));
}

async function writeCache(key, data) {
  await sql(
    `insert into market_cache (cache_key, data, fetched_at) values ($1, $2, now())
     on conflict (cache_key) do update set data = excluded.data, fetched_at = now()`,
    [key, JSON.stringify(data)],
  );
}

// Serve fresh cache, otherwise load; on failure fall back to stale cache marked as such.
export async function cachedValue(key, maxAgeMs, load) {
  const hit = (await readCache([key])).get(key);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.data;
  try {
    const data = await load();
    if (data !== undefined) await writeCache(key, data);
    return data;
  } catch (err) {
    if (hit) return { ...hit.data, stale: true, staleSince: new Date(hit.at).toISOString() };
    throw err;
  }
}

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json", ...headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) {
    const err = new Error(`${new URL(url).host} responded ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ---------------------------------------------------------------- Yahoo session (cookie + crumb)
let yahoo = null;
let yahooPending = null;

async function yahooSession(force = false) {
  if (yahoo && !force && Date.now() - yahoo.at < 6 * HOUR) return yahoo;
  if (yahooPending) return yahooPending;
  yahooPending = (async () => {
    const first = await fetch("https://fc.yahoo.com", { headers: { "user-agent": UA }, redirect: "manual", signal: AbortSignal.timeout(15000) }).catch(() => null);
    const cookie = (first?.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
    const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "user-agent": UA, cookie }, signal: AbortSignal.timeout(15000) });
    const crumb = (await res.text()).trim();
    if (!res.ok || !crumb || crumb.includes("<")) throw new Error(`Yahoo crumb unavailable (${res.status})`);
    yahoo = { cookie, crumb, at: Date.now() };
    return yahoo;
  })().finally(() => { yahooPending = null; });
  return yahooPending;
}

// Yahoo blocks or rate-limits the cookie+crumb flow from some hosting IPs (e.g. Render).
// After a failure, skip it for a while and go straight to the crumb-free fallbacks.
const YAHOO_AUTH_BACKOFF = 30 * 60 * 1000;
let yahooAuthBlockedUntil = 0;

async function yahooAuthed(path) {
  if (Date.now() < yahooAuthBlockedUntil) throw Object.assign(new Error("Yahoo crumb flow paused after a recent failure"), { paused: true });
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const s = await yahooSession(attempt > 0);
      const sep = path.includes("?") ? "&" : "?";
      try {
        return await getJson(`https://query2.finance.yahoo.com${path}${sep}crumb=${encodeURIComponent(s.crumb)}`, { cookie: s.cookie });
      } catch (err) {
        if (attempt === 0 && (err.status === 401 || err.status === 403)) continue;
        throw err;
      }
    }
  } catch (err) {
    if (!(err.status === 404)) yahooAuthBlockedUntil = Date.now() + YAHOO_AUTH_BACKOFF;
    throw err;
  }
}

async function yahooPublic(path) {
  return getJson(`https://query1.finance.yahoo.com${path}`).catch(() => getJson(`https://query2.finance.yahoo.com${path}`));
}

export function resetYahooAuth() {
  yahoo = null;
  yahooAuthBlockedUntil = 0;
}

// Yahoo uses "-" for share classes (BRK-B) but "." for exchange suffixes (BIMBOA.MX).
const EXCHANGE_SUFFIXES = new Set(["MX", "SA", "AS", "PA", "DE", "F", "MI", "MC", "LS", "BR", "VI", "HE", "ST", "CO", "OL", "SW", "L", "IR", "HK", "SS", "SZ", "T", "KS", "KQ", "TW", "TWO", "NS", "BO", "AX", "NZ", "TO", "V", "NE", "SI", "JK", "BK", "KL", "TA", "JO", "SN", "BA", "LM", "CL", "IS", "WA", "PR", "AT", "IC", "CN", "SR", "QA", "DU", "AD"]);

export function toYahoo(symbol) {
  const s = String(symbol ?? "").trim().toUpperCase();
  const m = s.match(/^(.+)\.([A-Z]{1,3})$/);
  if (m && EXCHANGE_SUFFIXES.has(m[2])) return `${m[1]}.${m[2]}`;
  return s.replace(/\./g, "-");
}

export function hasExchangeSuffix(symbol) {
  const m = String(symbol).toUpperCase().match(/\.([A-Z]{1,3})$/);
  return Boolean(m && EXCHANGE_SUFFIXES.has(m[1]));
}

// ---------------------------------------------------------------- quotes
function normQuote(q) {
  return {
    symbol: q.symbol,
    name: q.longName || q.shortName || q.symbol,
    quoteType: q.quoteType,
    currency: q.currency ?? null,
    financialCurrency: q.financialCurrency ?? q.currency ?? null,
    exchange: q.fullExchangeName || q.exchange || null,
    exchangeCode: q.exchange ?? null,
    price: q.regularMarketPrice ?? null,
    previousClose: q.regularMarketPreviousClose ?? null,
    changePct: q.regularMarketChangePercent ?? null,
    high52: q.fiftyTwoWeekHigh ?? null,
    low52: q.fiftyTwoWeekLow ?? null,
    trailingPE: q.trailingPE ?? null,
    marketCap: q.marketCap ?? null,
    marketTime: q.regularMarketTime ? new Date(q.regularMarketTime * 1000).toISOString() : null,
    source: SOURCES.yahooQuote,
  };
}

export async function getQuotes(symbols, maxAgeMs = 15 * 60 * 1000) {
  const ys = [...new Set(symbols.map(toYahoo).filter(Boolean))];
  const keys = ys.map((s) => `gq:${s}`);
  const hits = await readCache(keys);
  const out = {};
  const missing = [];
  for (const s of ys) {
    const hit = hits.get(`gq:${s}`);
    if (hit && Date.now() - hit.at < maxAgeMs) out[s] = hit.data;
    else missing.push(s);
  }
  for (let i = 0; i < missing.length; i += 40) {
    const chunk = missing.slice(i, i + 40);
    try {
      const json = await yahooAuthed(`/v7/finance/quote?symbols=${chunk.map(encodeURIComponent).join(",")}`);
      for (const q of json?.quoteResponse?.result ?? []) {
        const nq = normQuote(q);
        out[q.symbol] = nq;
        await writeCache(`gq:${q.symbol}`, nq);
      }
    } catch (err) {
      if (!err.paused) console.error("yahoo quote failed, using chart fallback:", err.message);
    }
  }
  const viaChart = missing.filter((s) => !out[s]);
  let next = 0;
  const worker = async () => {
    while (next < viaChart.length) {
      const s = viaChart[next++];
      try {
        const nq = await chartQuote(s);
        if (!nq) continue;
        out[s] = nq;
        await writeCache(`gq:${s}`, nq);
      } catch (err) {
        console.error(`yahoo chart quote failed for ${s}:`, err.message);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, viaChart.length) }, worker));
  for (const s of missing) {
    if (!out[s] && hits.get(`gq:${s}`)) out[s] = { ...hits.get(`gq:${s}`).data, stale: true };
  }
  return out;
}

// Crumb-free quote from the chart endpoint's metadata (no P/E or market cap).
async function chartQuote(ys) {
  const json = await yahooPublic(`/v8/finance/chart/${encodeURIComponent(ys)}?range=1d&interval=1d`);
  const m = json?.chart?.result?.[0]?.meta;
  if (!m || m.regularMarketPrice == null) return null;
  const prev = m.chartPreviousClose ?? m.previousClose ?? null;
  return {
    symbol: m.symbol ?? ys,
    name: m.longName || m.shortName || m.symbol || ys,
    quoteType: m.instrumentType ?? null,
    currency: m.currency ?? null,
    financialCurrency: m.currency ?? null,
    exchange: m.fullExchangeName || m.exchangeName || null,
    exchangeCode: m.exchangeName ?? null,
    price: m.regularMarketPrice,
    previousClose: prev,
    changePct: m.regularMarketChangePercent ?? (prev ? (m.regularMarketPrice / prev - 1) * 100 : null),
    high52: m.fiftyTwoWeekHigh ?? null,
    low52: m.fiftyTwoWeekLow ?? null,
    trailingPE: null,
    marketCap: null,
    marketTime: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
    source: SOURCES.yahooChartQuote,
  };
}

// Crumb-free name, exchange, sector and industry for one exact symbol from Yahoo search.
export async function searchSymbol(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`gsearch:${ys}`, 7 * DAY, async () => {
    const json = await yahooPublic(`/v1/finance/search?q=${encodeURIComponent(ys)}&quotesCount=6&newsCount=0`);
    const x = (json?.quotes ?? []).find((r) => String(r.symbol).toUpperCase() === ys);
    if (!x) return { found: false };
    return {
      found: true, symbol: x.symbol, name: x.longname || x.shortname || x.symbol, exchange: x.exchDisp || x.exchange || null,
      sector: x.sectorDisp || x.sector || null, industry: x.industryDisp || x.industry || null,
    };
  });
}

// ---------------------------------------------------------------- FX (to USD)
const MINOR_UNITS = { GBp: ["GBP", 100], GBX: ["GBP", 100], ZAc: ["ZAR", 100], ILA: ["ILS", 100] };

async function ecbRates() {
  return cachedValue("fx:ecb", 6 * HOUR, async () => {
    const res = await fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`ECB responded ${res.status}`);
    const xml = await res.text();
    const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1] ?? null;
    const perEur = { EUR: 1 };
    for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) perEur[m[1]] = Number(m[2]);
    return { date, perEur };
  });
}

// Returns { rate, source, asOf } where amount_in_currency * rate = USD, or null.
export async function fxToUsd(currency) {
  if (!currency) return null;
  let code = currency;
  let divisor = 1;
  if (MINOR_UNITS[currency]) [code, divisor] = MINOR_UNITS[currency];
  if (code === "USD") return { rate: 1 / divisor, source: null, asOf: null };
  try {
    const ecb = await ecbRates();
    if (ecb.perEur[code] && ecb.perEur.USD) {
      return { rate: ecb.perEur.USD / ecb.perEur[code] / divisor, source: SOURCES.ecb, asOf: ecb.date };
    }
  } catch (err) {
    console.error("ECB FX failed:", err.message);
  }
  const q = (await getQuotes([`${code}USD=X`], 6 * HOUR))[`${code}USD=X`];
  if (q?.price) return { rate: q.price / divisor, source: SOURCES.yahooFx, asOf: q.marketTime?.slice(0, 10) ?? null };
  return null;
}

// ---------------------------------------------------------------- profile (country, sector)
// Listing country by exchange suffix: a proxy for domicile when no profile is available.
const SUFFIX_COUNTRY = {
  MX: "Mexico", SA: "Brazil", AS: "Netherlands", PA: "France", DE: "Germany", F: "Germany", MI: "Italy", MC: "Spain", LS: "Portugal",
  BR: "Belgium", VI: "Austria", HE: "Finland", ST: "Sweden", CO: "Denmark", OL: "Norway", SW: "Switzerland", L: "United Kingdom",
  IR: "Ireland", HK: "Hong Kong", SS: "China", SZ: "China", T: "Japan", KS: "South Korea", KQ: "South Korea", TW: "Taiwan",
  TWO: "Taiwan", NS: "India", BO: "India", AX: "Australia", NZ: "New Zealand", TO: "Canada", V: "Canada", NE: "Canada", CN: "Canada",
  SI: "Singapore", JK: "Indonesia", BK: "Thailand", KL: "Malaysia", TA: "Israel", JO: "South Africa", SN: "Chile", BA: "Argentina",
  LM: "Peru", CL: "Colombia", IS: "Turkey", WA: "Poland", PR: "Czech Republic", AT: "Greece", IC: "Iceland", SR: "Saudi Arabia",
  QA: "Qatar", DU: "United Arab Emirates", AD: "United Arab Emirates",
};
const SEC_COUNTRY_NAMES = { "Korea, Republic of": "South Korea", "Taiwan, Province of China": "Taiwan", "Russian Federation": "Russia" };

// Country from the SEC business address: US filers carry a two-letter state code, others an EDGAR country code.
async function secCountry(symbol) {
  const map = await secTickerMap().catch(() => null);
  const entry = map?.[String(symbol).toUpperCase().replace(/\./g, "-")] ?? map?.[String(symbol).toUpperCase()];
  if (!entry) return null;
  const json = await getJson(`https://data.sec.gov/submissions/CIK${String(entry.cik).padStart(10, "0")}.json`, { "user-agent": SEC_UA });
  const addr = json?.addresses?.business ?? {};
  if (/^[A-Z]{2}$/.test(addr.stateOrCountry ?? "")) return "United States";
  const desc = addr.stateOrCountryDescription;
  if (!desc) return null;
  if (/canada/i.test(desc)) return "Canada";
  return SEC_COUNTRY_NAMES[desc] ?? desc;
}

async function profileFallback(ys) {
  const suffix = hasExchangeSuffix(ys) ? ys.split(".").at(-1) : null;
  const [found, country] = await Promise.all([
    searchSymbol(ys).catch(() => null),
    suffix ? SUFFIX_COUNTRY[suffix] ?? null : secCountry(ys).catch(() => null),
  ]);
  const out = { country, sector: found?.sector ?? null, industry: found?.industry ?? null };
  if (!out.country && !out.sector) throw new Error(`No profile for ${ys}`);
  return out;
}

export async function getProfile(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`gprofile:${ys}`, 30 * DAY, async () => {
    try {
      const json = await yahooAuthed(`/v10/finance/quoteSummary/${encodeURIComponent(ys)}?modules=assetProfile`);
      const p = json?.quoteSummary?.result?.[0]?.assetProfile ?? {};
      if (p.country || p.sector) return { country: p.country ?? null, sector: p.sector ?? null, industry: p.industry ?? null };
    } catch {}
    return profileFallback(ys);
  }).catch(() => ({ country: null, sector: null, industry: null }));
}

// ---------------------------------------------------------------- annual fundamentals
const Y_TYPES = {
  revenue: ["TotalRevenue", "OperatingRevenue"],
  grossProfit: ["GrossProfit"],
  operatingIncome: ["OperatingIncome", "EBIT"],
  ebit: ["EBIT", "OperatingIncome"],
  netIncome: ["NetIncomeCommonStockholders", "NetIncome"],
  interestExpense: ["InterestExpense", "InterestExpenseNonOperating"],
  totalDebt: ["TotalDebt"],
  cash: ["CashCashEquivalentsAndShortTermInvestments", "CashAndCashEquivalents"],
  equity: ["StockholdersEquity"],
  operatingCashFlow: ["OperatingCashFlow"],
  capex: ["CapitalExpenditure"],
  freeCashFlow: ["FreeCashFlow"],
  shares: ["OrdinarySharesNumber", "DilutedAverageShares"],
  taxRate: ["TaxRateForCalcs"],
};

async function yahooAnnuals(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`gfund:${ys}`, DAY, async () => {
    const types = [...new Set(Object.values(Y_TYPES).flat())].map((t) => `annual${t}`).join(",");
    const now = Math.floor(Date.now() / 1000);
    const json = await getJson(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(ys)}?type=${types}&period1=${now - 7 * 365 * 86400}&period2=${now}`)
      .catch(() => getJson(`https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(ys)}?type=${types}&period1=${now - 7 * 365 * 86400}&period2=${now}`));
    const raw = {};
    for (const r of json?.timeseries?.result ?? []) {
      const type = r.meta?.type?.[0];
      const pts = (r[type] ?? []).filter((p) => p?.reportedValue?.raw != null);
      if (pts.length) raw[type.replace(/^annual/, "")] = pts.map((p) => ({ end: p.asOfDate, val: p.reportedValue.raw, currency: p.currencyCode ?? null }));
    }
    return { raw };
  });
}

function secSeries(facts, concepts, { instant = false } = {}) {
  let best = [];
  for (const [taxonomy, concept] of concepts) {
    const units = facts?.[taxonomy]?.[concept]?.units ?? {};
    const unit = Object.keys(units).find((u) => /^[A-Z]{3}$/.test(u));
    if (!unit) continue;
    const byEnd = new Map();
    for (const f of units[unit]) {
      if (!/^(10-K|20-F|40-F)/.test(f.form ?? "")) continue;
      if (instant) {
        if (f.start) continue;
      } else {
        if (!f.start) continue;
        const days = (new Date(f.end) - new Date(f.start)) / 86400000;
        if (days < 350 || days > 380) continue;
      }
      byEnd.set(f.end, { end: f.end, val: f.val, currency: unit, form: f.form.slice(0, 4) });
    }
    const series = [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
    if (series.length && (!best.length || series.at(-1).end > best.at(-1).end)) best = series;
  }
  return best;
}

const G = (c) => ["us-gaap", c];
const I = (c) => ["ifrs-full", c];
const SEC_CONCEPTS = {
  revenue: [[G("RevenueFromContractWithCustomerExcludingAssessedTax"), G("Revenues"), G("SalesRevenueNet"), I("Revenue"), I("RevenueFromContractsWithCustomers")]],
  grossProfit: [[G("GrossProfit"), I("GrossProfit")]],
  operatingIncome: [[G("OperatingIncomeLoss"), I("ProfitLossFromOperatingActivities")]],
  netIncome: [[G("NetIncomeLoss"), I("ProfitLossAttributableToOwnersOfParent"), I("ProfitLoss")]],
  interestExpense: [[G("InterestExpense"), G("InterestExpenseNonoperating"), G("InterestExpenseDebt"), I("InterestExpense"), I("FinanceCosts")]],
  operatingCashFlow: [[G("NetCashProvidedByUsedInOperatingActivities"), I("CashFlowsFromUsedInOperatingActivities")]],
  capex: [[G("PaymentsToAcquirePropertyPlantAndEquipment"), G("PaymentsToAcquireProductiveAssets"), I("PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities")]],
  equity: [[G("StockholdersEquity"), I("EquityAttributableToOwnersOfParent"), I("Equity")], true],
  cash: [[G("CashAndCashEquivalentsAtCarryingValue"), I("CashAndCashEquivalents")], true],
  totalDebt: [[G("LongTermDebt"), G("LongTermDebtNoncurrent"), I("Borrowings"), I("NoncurrentBorrowings")], true],
};

async function secAnnuals(symbol) {
  if (hasExchangeSuffix(symbol)) return null;
  const map = await secTickerMap().catch(() => null);
  const entry = map?.[String(symbol).toUpperCase().replace(/\./g, "-")] ?? map?.[String(symbol).toUpperCase()];
  if (!entry) return null;
  return cachedValue(`gsec:${entry.cik}`, DAY, async () => {
    const cik = String(entry.cik).padStart(10, "0");
    const json = await getJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { "user-agent": SEC_UA });
    const out = {};
    for (const [field, [concepts, instant]] of Object.entries(SEC_CONCEPTS)) {
      const s = secSeries(json.facts, concepts, { instant: Boolean(instant) });
      if (s.length) out[field] = s.slice(-6);
    }
    return { title: entry.title, cik: entry.cik, series: out };
  }).catch((err) => {
    console.error(`SEC facts failed for ${symbol}:`, err.message);
    return null;
  });
}

const yearOf = (end) => Number(String(end).slice(0, 4)) - (Number(String(end).slice(5, 7)) <= 3 ? 1 : 0);

// Merge SEC (preferred) with Yahoo by fiscal year. Only fills a field when currencies agree.
async function annualRecords(symbol) {
  const [sec, yah] = await Promise.all([secAnnuals(symbol), yahooAnnuals(symbol).catch((err) => ({ error: err.message, raw: {} }))]);
  const years = new Map();
  const rec = (y) => { if (!years.has(y)) years.set(y, { fy: y, fields: {} }); return years.get(y); };
  if (sec) {
    for (const [field, pts] of Object.entries(sec.series)) {
      for (const p of pts) rec(yearOf(p.end)).fields[field] = { val: p.val, end: p.end, currency: p.currency, source: `${SOURCES.sec} (${p.form})` };
    }
  }
  for (const [field, types] of Object.entries(Y_TYPES)) {
    for (const type of types) {
      for (const p of yah.raw?.[type] ?? []) {
        const r = rec(yearOf(p.end));
        if (r.fields[field]) continue;
        const cur = Object.values(r.fields).find((f) => f.currency)?.currency;
        if (field !== "shares" && field !== "taxRate" && cur && p.currency && cur !== p.currency) continue;
        r.fields[field] = { val: p.val, end: p.end, currency: field === "shares" || field === "taxRate" ? null : p.currency, source: SOURCES.yahooFund };
      }
    }
  }
  const list = [...years.values()].filter((r) => Object.keys(r.fields).length >= 3).sort((a, b) => a.fy - b.fy).slice(-5);
  return { records: list, secTitle: sec?.title ?? null, yahooError: yah.error ?? null };
}

async function monthlyCloses(symbol) {
  const ys = toYahoo(symbol);
  return cachedValue(`gmonthly:${ys}`, DAY, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(ys)}?range=6y&interval=1mo`;
    const json = await getJson(`https://query1.finance.yahoo.com${path}`).catch(() => getJson(`https://query2.finance.yahoo.com${path}`));
    const r = json?.chart?.result?.[0];
    const closes = r?.indicators?.adjclose?.[0]?.adjclose ?? r?.indicators?.quote?.[0]?.close ?? [];
    return { points: (r?.timestamp ?? []).map((t, i) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] })).filter((p) => typeof p.close === "number") };
  }).catch(() => ({ points: [] }));
}

// ---------------------------------------------------------------- metrics
const FINANCIAL_INDUSTRY = /bank|credit|capital markets|insurance|mortgage|financial|asset management|brokers/i;

function metric(value, extra) {
  return { value: value == null || !Number.isFinite(value) ? null : value, ...extra };
}
function na(reason, extra = {}) {
  return { value: null, reason, ...extra };
}
function srcOf(...fields) {
  const s = [...new Set(fields.filter(Boolean).map((f) => f.source))];
  return s.join(" + ");
}

export async function getResearch(symbol, { country: knownCountry = null } = {}) {
  const ys = toYahoo(symbol);
  return cachedValue(`research:v3:${ys}`, 12 * HOUR, async () => {
    const [quotes, profile, annual, monthly] = await Promise.all([getQuotes([ys]), getProfile(ys), annualRecords(symbol), monthlyCloses(ys)]);
    const q = quotes[ys] ?? null;
    const recs = annual.records;
    const L = recs.at(-1);
    const P = recs.at(-2);
    const F = recs.length >= 4 ? recs.at(-4) : null;
    const f = (r, k) => r?.fields?.[k] ?? null;
    const v = (r, k) => f(r, k)?.val ?? null;
    const isFinancial = FINANCIAL_INDUSTRY.test(`${profile.industry ?? ""} ${profile.sector === "Financial Services" ? "financial" : ""}`);
    const fyEnd = (r) => (r ? Object.values(r.fields).find((x) => x.end)?.end ?? String(r.fy) : null);
    const m = {};

    const rev = (r) => v(r, "revenue");
    const opMargin = (r) => (rev(r) && v(r, "operatingIncome") != null ? (v(r, "operatingIncome") / rev(r)) * 100 : null);
    const grossMargin = (r) => (rev(r) && v(r, "grossProfit") != null ? (v(r, "grossProfit") / rev(r)) * 100 : null);

    if (isFinancial) {
      m.operatingMargin = na("not_meaningful_financial");
      m.grossMargin = na("not_meaningful_financial");
    } else {
      const a = opMargin(L), b = opMargin(P);
      m.operatingMargin = a != null && b != null
        ? metric(a, { prior: b, changeBps: (a - b) * 100, asOf: fyEnd(L), source: srcOf(f(L, "revenue"), f(L, "operatingIncome"), f(P, "operatingIncome")) })
        : na(a == null ? "not_reported" : "needs_two_years", { value: a });
      const g1 = grossMargin(L), g0 = grossMargin(P);
      m.grossMargin = g1 != null && g0 != null
        ? metric(g1, { prior: g0, changeBps: (g1 - g0) * 100, asOf: fyEnd(L), source: srcOf(f(L, "grossProfit"), f(L, "revenue")) })
        : na("not_reported");
    }

    m.revenueGrowth = rev(L) && rev(P) ? metric((rev(L) / rev(P) - 1) * 100, { asOf: fyEnd(L), source: srcOf(f(L, "revenue"), f(P, "revenue")) }) : na("not_reported");
    m.revenueCagr3y = rev(L) && rev(F) && rev(F) > 0 && rev(L) > 0
      ? metric(((rev(L) / rev(F)) ** (1 / 3) - 1) * 100, { asOf: fyEnd(L), from: fyEnd(F), source: srcOf(f(L, "revenue"), f(F, "revenue")) })
      : na(recs.length < 4 ? "needs_four_years" : "not_reported");

    const fcfOf = (r) => {
      if (v(r, "freeCashFlow") != null) return { val: v(r, "freeCashFlow"), src: [f(r, "freeCashFlow")] };
      if (v(r, "operatingCashFlow") != null && v(r, "capex") != null) return { val: v(r, "operatingCashFlow") - Math.abs(v(r, "capex")), src: [f(r, "operatingCashFlow"), f(r, "capex")] };
      return null;
    };
    const fcf = fcfOf(L);
    const debt = v(L, "totalDebt");
    const cash = v(L, "cash");
    const netDebt = debt != null || cash != null ? (debt ?? 0) - (cash ?? 0) : null;
    const ebit = v(L, "ebit") ?? v(L, "operatingIncome");
    const tax = v(L, "taxRate");
    const taxRate = tax != null && tax >= 0 && tax <= 0.5 ? tax : 0.21;

    if (isFinancial) {
      m.roic = na("not_meaningful_financial");
      m.netDebtToFcf = na("not_meaningful_financial");
      m.interestCoverage = na("not_meaningful_financial");
      const eq = v(L, "equity"), ni = v(L, "netIncome");
      m.roe = eq > 0 && ni != null ? metric((ni / eq) * 100, { asOf: fyEnd(L), source: srcOf(f(L, "netIncome"), f(L, "equity")) }) : na("not_reported");
    } else {
      const eq = v(L, "equity");
      const invested = eq != null ? eq + (debt ?? 0) - (cash ?? 0) : null;
      m.roic = ebit != null && invested > 0
        ? metric((ebit * (1 - taxRate)) / invested * 100, { asOf: fyEnd(L), taxRate, source: srcOf(f(L, "ebit") ?? f(L, "operatingIncome"), f(L, "equity"), f(L, "totalDebt"), f(L, "cash")) })
        : na(eq == null || ebit == null ? "not_reported" : "negative_capital");
      if (netDebt == null) m.netDebtToFcf = na("not_reported");
      else if (netDebt <= 0) m.netDebtToFcf = metric(fcf?.val > 0 ? netDebt / fcf.val : null, { netCash: true, asOf: fyEnd(L), source: srcOf(f(L, "totalDebt"), f(L, "cash")) });
      else if (!fcf) m.netDebtToFcf = na("not_reported");
      else if (fcf.val <= 0) m.netDebtToFcf = metric(null, { negativeFcf: true, asOf: fyEnd(L), source: srcOf(f(L, "totalDebt"), ...fcf.src) });
      else m.netDebtToFcf = metric(netDebt / fcf.val, { asOf: fyEnd(L), source: srcOf(f(L, "totalDebt"), f(L, "cash"), ...fcf.src) });
      const interest = v(L, "interestExpense");
      if (ebit == null) m.interestCoverage = na("not_reported");
      else if (interest == null || Math.abs(interest) < 1e-9) {
        m.interestCoverage = (debt ?? 0) <= 0 || (netDebt ?? 0) <= 0 ? metric(null, { noDebtCost: true, asOf: fyEnd(L), source: srcOf(f(L, "ebit") ?? f(L, "operatingIncome")) }) : na("not_reported");
      } else m.interestCoverage = metric(ebit / Math.abs(interest), { asOf: fyEnd(L), source: srcOf(f(L, "ebit") ?? f(L, "operatingIncome"), f(L, "interestExpense")) });
    }
    m.fcfMargin = fcf && rev(L) ? metric((fcf.val / rev(L)) * 100, { asOf: fyEnd(L), source: srcOf(...fcf.src, f(L, "revenue")) }) : na("not_reported");

    // Valuation vs own history: earnings multiple at each fiscal year end vs today. Constant
    // factors (ADR ratio, currency) cancel in the ratio, so only the relative figure is shown.
    const priceAt = (end) => {
      const pts = monthly.points.filter((p) => p.date <= end);
      return pts.at(-1)?.close ?? null;
    };
    const sharesL = v(L, "shares");
    const multiples = [];
    for (const r of recs) {
      const ni = v(r, "netIncome");
      const px = priceAt(fyEnd(r));
      const sh = v(r, "shares") ?? sharesL;
      if (ni > 0 && px && sh) multiples.push({ fy: r.fy, mult: (px * sh) / ni });
    }
    const niL = v(L, "netIncome");
    const priceNow = q?.price ?? monthly.points.at(-1)?.close ?? null;
    if (multiples.length >= 3 && niL > 0 && priceNow && sharesL) {
      const nowMult = (priceNow * sharesL) / niL;
      const avg = multiples.reduce((s, x) => s + x.mult, 0) / multiples.length;
      m.valuationVsHistory = metric((nowMult / avg - 1) * 100, { years: multiples.length, peTtm: q?.trailingPE ?? null, asOf: fyEnd(L), source: `${srcOf(f(L, "netIncome"), f(L, "shares"))} + ${SOURCES.yahooChart}` });
    } else {
      m.valuationVsHistory = na(niL != null && niL <= 0 ? "negative_earnings" : "needs_three_years", { peTtm: q?.trailingPE ?? null });
    }

    Object.assign(m, await valuation({ q, L, fcf, netDebt, sharesL, niL, isFinancial, finCurrency: f(L, "revenue")?.currency ?? q?.financialCurrency ?? null, asOf: fyEnd(L), src: { ni: f(L, "netIncome"), shares: f(L, "shares"), fcf: fcf?.src ?? [], debt: [f(L, "totalDebt"), f(L, "cash")] } }));

    m.drawdown52w = q?.price && q?.high52 ? metric((q.price / q.high52 - 1) * 100, { high: q.high52, asOf: q.marketTime?.slice(0, 10) ?? null, source: q.source ?? SOURCES.yahooQuote }) : na("no_price");

    const fx = q?.currency ? await fxToUsd(q.currency) : null;
    return {
      symbol: ys,
      name: q?.name ?? annual.secTitle ?? ys,
      country: knownCountry ?? profile.country,
      sector: profile.sector,
      industry: profile.industry,
      isFinancial,
      currency: q?.currency ?? null,
      financialCurrency: f(L, "revenue")?.currency ?? q?.financialCurrency ?? null,
      exchange: q?.exchange ?? null,
      price: q?.price ?? null,
      priceUsd: q?.price != null && fx ? q.price * fx.rate : null,
      fx: fx && fx.source ? fx : null,
      changePct: q?.changePct ?? null,
      quoteTime: q?.marketTime ?? null,
      fiscalYear: fyEnd(L),
      yearsAvailable: recs.length,
      metrics: m,
      fetchedAt: new Date().toISOString(),
    };
  });
}

// ---------------------------------------------------------------- valuation
// Market value in the reporting currency: Yahoo's market cap when available (correct for ADRs),
// otherwise price × shares, which is only safe when the listing and the reports share a currency.
export async function marketValue({ q, sharesL, finCurrency, fx = fxToUsd }) {
  if (!q?.price) return null;
  if (q.marketCap) {
    if (!finCurrency || q.currency === finCurrency) return { value: q.marketCap, basis: "marketCap" };
    const [a, b] = await Promise.all([fx(q.currency), fx(finCurrency)]);
    return a?.rate && b?.rate ? { value: (q.marketCap * a.rate) / b.rate, basis: "marketCap" } : null;
  }
  if (sharesL && (!finCurrency || q.currency === finCurrency)) return { value: q.price * sharesL, basis: "priceXshares" };
  return null;
}

export async function valuation({ q, fcf, netDebt, sharesL, niL, isFinancial, finCurrency, asOf, src = {}, fx = fxToUsd }) {
  const out = {};
  const mv = await marketValue({ q, sharesL, finCurrency, fx });
  const why = !q?.price ? "no_price" : "currency_mismatch";
  const fcfSrc = (src.fcf ?? []).filter(Boolean);
  if (q?.trailingPE > 0) out.pe = metric(q.trailingPE, { basis: "ttm", source: q.source ?? SOURCES.yahooQuote });
  else if (niL != null && niL <= 0) out.pe = na("negative_earnings");
  else if (mv && niL > 0) out.pe = metric(mv.value / niL, { basis: "lastFy", asOf, source: srcOf(src.ni, src.shares) || SOURCES.yahooFund });
  else out.pe = na(niL == null ? "not_reported" : why);

  if (isFinancial) {
    out.fcfYield = na("not_meaningful_financial");
    out.evToFcf = na("not_meaningful_financial");
    return out;
  }
  if (!fcf) {
    out.fcfYield = na("not_reported");
    out.evToFcf = na("not_reported");
  } else if (!mv) {
    out.fcfYield = na(why);
    out.evToFcf = na(why);
  } else {
    const source = srcOf(...fcfSrc, src.shares) || SOURCES.yahooFund;
    out.fcfYield = metric((fcf.val / mv.value) * 100, { asOf, source });
    const ev = mv.value + (netDebt ?? 0);
    out.evToFcf = fcf.val > 0 && ev > 0 ? metric(ev / fcf.val, { asOf, source: srcOf(...fcfSrc, ...(src.debt ?? [])) || source }) : na(fcf.val <= 0 ? "negative_fcf" : "not_reported");
  }
  return out;
}

// ---------------------------------------------------------------- rules
// Thresholds are shown verbatim to users; status per rule is pass | monitor | flag | na.
export const RULES = {
  operatingMargin: { monitorBps: -100, flagBps: -200 },
  grossMargin: { monitorBps: -150 },
  revenueGrowth: { monitor: 0, flag: -10 },
  revenueCagr3y: { monitor: 3, flag: 0 },
  roic: { monitor: 12, flag: 8 },
  roe: { monitor: 12, flag: 8 },
  netDebtToFcf: { monitor: 2, flag: 3 },
  interestCoverage: { monitor: 8, flag: 4 },
  screen: { minRoic: 12, minRoe: 12, maxMarginDeclineBps: 200, maxNetDebtToFcf: 3, minInterestCoverage: 5, minRevenueCagr: 0, drawdown: -15, discountVsHistory: -15 },
};

export function evaluateRules(r) {
  const m = r.metrics;
  const st = {};
  const set = (k, status) => { st[k] = status; };
  const om = m.operatingMargin;
  set("operatingMargin", om.changeBps == null ? "na" : om.changeBps < RULES.operatingMargin.flagBps ? "flag" : om.changeBps < RULES.operatingMargin.monitorBps ? "monitor" : "pass");
  const gm = m.grossMargin;
  set("grossMargin", gm.changeBps == null ? "na" : gm.changeBps < RULES.grossMargin.monitorBps ? "monitor" : "pass");
  const rg = m.revenueGrowth.value;
  set("revenueGrowth", rg == null ? "na" : rg < RULES.revenueGrowth.flag ? "flag" : rg < RULES.revenueGrowth.monitor ? "monitor" : "pass");
  const rc = m.revenueCagr3y.value;
  set("revenueCagr3y", rc == null ? "na" : rc < RULES.revenueCagr3y.flag ? "flag" : rc < RULES.revenueCagr3y.monitor ? "monitor" : "pass");
  if (r.isFinancial) {
    const roe = m.roe?.value;
    set("roe", roe == null ? "na" : roe < RULES.roe.flag ? "flag" : roe < RULES.roe.monitor ? "monitor" : "pass");
  } else {
    const roic = m.roic.value;
    set("roic", roic == null ? "na" : roic < RULES.roic.flag ? "flag" : roic < RULES.roic.monitor ? "monitor" : "pass");
    const nd = m.netDebtToFcf;
    set("netDebtToFcf", nd.netCash ? "pass" : nd.negativeFcf ? "flag" : nd.value == null ? "na" : nd.value > RULES.netDebtToFcf.flag ? "flag" : nd.value > RULES.netDebtToFcf.monitor ? "monitor" : "pass");
    const ic = m.interestCoverage;
    set("interestCoverage", ic.noDebtCost ? "pass" : ic.value == null ? "na" : ic.value < RULES.interestCoverage.flag ? "flag" : ic.value < RULES.interestCoverage.monitor ? "monitor" : "pass");
  }
  const pillars = {
    moat: ["operatingMargin", "grossMargin", "revenueGrowth"],
    debt: r.isFinancial ? [] : ["netDebtToFcf", "interestCoverage"],
    stagnation: [r.isFinancial ? "roe" : "roic", "revenueCagr3y"],
  };
  const worst = (keys) => {
    const s = keys.map((k) => st[k]);
    if (!s.length) return "na";
    if (s.includes("flag")) return "flag";
    if (s.includes("monitor")) return "monitor";
    if (s.every((x) => x === "na")) return "na";
    return "pass";
  };
  const pillarStatus = Object.fromEntries(Object.entries(pillars).map(([k, keys]) => [k, worst(keys)]));
  const all = Object.values(st);
  const known = all.filter((x) => x !== "na").length;
  const overall = all.includes("flag") ? "at-risk" : all.includes("monitor") ? "monitor" : known >= 3 ? "intact" : "no-data";

  // Screen: every quality rule must positively pass (unknown = no match), plus one price signal.
  const S = RULES.screen;
  const q = [];
  const need = (id, ok) => q.push({ id, ok });
  if (r.isFinancial) need("roe", m.roe?.value != null ? m.roe.value >= S.minRoe : null);
  else {
    need("roic", m.roic.value != null ? m.roic.value >= S.minRoic : null);
    need("operatingMargin", om.changeBps != null ? om.changeBps >= -S.maxMarginDeclineBps : null);
    const nd = m.netDebtToFcf;
    need("netDebtToFcf", nd.netCash ? true : nd.negativeFcf ? false : nd.value != null ? nd.value <= S.maxNetDebtToFcf : null);
    const ic = m.interestCoverage;
    need("interestCoverage", ic.noDebtCost ? true : ic.value != null ? ic.value >= S.minInterestCoverage : null);
  }
  need("revenueCagr3y", rc != null ? rc >= S.minRevenueCagr : null);
  const dd = m.drawdown52w.value;
  const vh = m.valuationVsHistory.value;
  const priceSignals = [];
  if (dd != null && dd <= S.drawdown) priceSignals.push("drawdown52w");
  if (vh != null && vh <= S.discountVsHistory) priceSignals.push("valuationVsHistory");
  const qualityOk = q.every((x) => x.ok === true);
  const unknown = q.filter((x) => x.ok === null).map((x) => x.id);
  return {
    ruleStatus: st,
    pillarStatus,
    overall,
    screen: {
      quality: q,
      qualityOk,
      unknown,
      priceSignals,
      match: qualityOk && priceSignals.length > 0,
    },
  };
}
