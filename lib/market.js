import { sql } from "./db.js";

const SEC_UA = process.env.SEC_USER_AGENT || "SignalFolio portfolio-alerts admin@signalfolio.app";
// Yahoo rate-limits full browser and curl user agents from servers; the bare token is accepted.
const BROWSER_UA = "Mozilla/5.0";

async function cached(key, maxAgeMs, load) {
  const rows = await sql("select data, fetched_at from market_cache where cache_key = $1", [key]);
  if (rows[0] && Date.now() - new Date(rows[0].fetched_at).getTime() < maxAgeMs) return rows[0].data;
  try {
    const data = await load();
    await sql(
      `insert into market_cache (cache_key, data, fetched_at) values ($1, $2, now())
       on conflict (cache_key) do update set data = excluded.data, fetched_at = now()`,
      [key, JSON.stringify(data)],
    );
    return data;
  } catch (error) {
    if (rows[0]) return { ...rows[0].data, stale: true };
    throw error;
  }
}

async function getJson(url, ua) {
  const res = await fetch(url, { headers: { "user-agent": ua, accept: "application/json" }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  return res.json();
}

const yahooSymbol = (ticker) => ticker.replace(/\./g, "-");

// Daily closes from Yahoo Finance's public chart endpoint (delayed, end-of-day granularity).
export async function getPriceHistory(ticker) {
  return cached(`price:${ticker}`, 30 * 60 * 1000, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(yahooSymbol(ticker))}?range=3mo&interval=1d`;
    const json = await getJson(`https://query1.finance.yahoo.com${path}`, BROWSER_UA)
      .catch(() => getJson(`https://query2.finance.yahoo.com${path}`, BROWSER_UA));
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error(`No price data for ${ticker}`);
    const closes = result.indicators?.quote?.[0]?.close ?? [];
    const points = result.timestamp
      .map((t, i) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] }))
      .filter((p) => typeof p.close === "number");
    const meta = result.meta ?? {};
    return {
      ticker,
      currency: meta.currency ?? "USD",
      price: meta.regularMarketPrice ?? points.at(-1)?.close,
      previousClose: meta.chartPreviousClose ?? points.at(-2)?.close,
      marketTime: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
      points,
      source: "Yahoo Finance chart API (delayed)",
    };
  });
}

export function priceDrop(history, windowDays) {
  const pts = history.points;
  if (pts.length < 2) return null;
  const window = pts.slice(-(Math.max(1, windowDays) + 1));
  const last = history.price ?? pts.at(-1).close;
  const peak = Math.max(...window.map((p) => p.close));
  const prev = pts.at(-2).close;
  return {
    last,
    peak,
    dropFromPeakPct: ((last / peak) - 1) * 100,
    dailyChangePct: ((last / prev) - 1) * 100,
    asOf: pts.at(-1).date,
  };
}

// rank keeps SEC's file order (roughly by market cap); jsonb does not preserve key order.
export async function secTickerMap() {
  return cached("sec:tickers:v2", 7 * 86400 * 1000, async () => {
    const json = await getJson("https://www.sec.gov/files/company_tickers.json", SEC_UA);
    const map = {};
    Object.values(json).forEach((row, rank) => {
      const key = row.ticker.toUpperCase();
      if (!map[key]) map[key] = { cik: row.cik_str, title: row.title, rank };
    });
    return map;
  });
}

function annualSeries(facts, concepts) {
  let best = [];
  for (const concept of concepts) {
    const units = facts?.[concept]?.units?.USD ?? [];
    const byEnd = new Map();
    for (const f of units) {
      if (f.form !== "10-K" || !f.start) continue;
      const days = (new Date(f.end) - new Date(f.start)) / 86400000;
      if (days < 350 || days > 380) continue;
      byEnd.set(f.end, f.val);
    }
    const series = [...byEnd.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([end, val]) => ({ end, val }));
    if (series.length && (!best.length || series.at(-1).end > best.at(-1).end)) best = series;
  }
  return best;
}

function latestInstant(facts, concepts) {
  let best = null;
  for (const concept of concepts) {
    for (const f of facts?.[concept]?.units?.USD ?? []) {
      if (f.form !== "10-K" || f.start) continue;
      if (!best || f.end > best.end) best = { end: f.end, val: f.val };
    }
  }
  return best;
}

// Annual 10-K fundamentals from SEC EDGAR XBRL company facts.
export async function getFundamentals(ticker) {
  return cached(`fundamentals:${ticker}`, 24 * 3600 * 1000, async () => {
    const map = await secTickerMap();
    const entry = map[ticker.toUpperCase()] ?? map[yahooSymbol(ticker).toUpperCase()];
    if (!entry) return { ticker, available: false, reason: "Not an SEC filer" };
    const cik = String(entry.cik).padStart(10, "0");
    const json = await getJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, SEC_UA);
    const g = json.facts?.["us-gaap"] ?? {};
    const revenue = annualSeries(g, ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"]);
    const gross = annualSeries(g, ["GrossProfit"]);
    const opInc = annualSeries(g, ["OperatingIncomeLoss", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest"]);
    const cfo = annualSeries(g, ["NetCashProvidedByUsedInOperatingActivities"]);
    const capex = annualSeries(g, ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets", "PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets"]);
    const debt = latestInstant(g, ["LongTermDebt", "LongTermDebtNoncurrent"]);
    const cash = latestInstant(g, ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"]);
    const equity = latestInstant(g, ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"]);

    const at = (series, end) => series.find((p) => p.end === end)?.val;
    const years = revenue.slice(-2).map((p) => p.end);
    const margin = (series, end) => {
      const r = at(revenue, end);
      const v = at(series, end);
      return r && v != null ? (v / r) * 100 : null;
    };
    const [prevEnd, lastEnd] = years.length === 2 ? years : [null, years[0]];
    const opMarginLast = lastEnd ? margin(opInc, lastEnd) : null;
    const opMarginPrev = prevEnd ? margin(opInc, prevEnd) : null;
    const grossMarginLast = lastEnd ? margin(gross, lastEnd) : null;
    const grossMarginPrev = prevEnd ? margin(gross, prevEnd) : null;
    const fcf = lastEnd && at(cfo, lastEnd) != null && at(capex, lastEnd) != null ? at(cfo, lastEnd) - at(capex, lastEnd) : null;
    const netDebt = debt || cash ? (debt?.val ?? 0) - (cash?.val ?? 0) : null;
    const nopat = lastEnd && at(opInc, lastEnd) != null ? at(opInc, lastEnd) * (1 - 0.21) : null;
    const investedCapital = equity ? equity.val + (debt?.val ?? 0) - (cash?.val ?? 0) : null;
    const roic = nopat != null && investedCapital > 0 ? (nopat / investedCapital) * 100 : null;

    return {
      ticker,
      available: true,
      company: entry.title,
      fiscalYearEnd: lastEnd ?? null,
      priorFiscalYearEnd: prevEnd ?? null,
      operatingMarginPct: opMarginLast,
      operatingMarginPriorPct: opMarginPrev,
      grossMarginPct: grossMarginLast,
      grossMarginPriorPct: grossMarginPrev,
      roicPct: roic,
      netDebtToFcf: fcf && fcf > 0 && netDebt != null ? netDebt / fcf : null,
      netCash: netDebt != null && netDebt <= 0,
      fcfPositive: fcf != null ? fcf > 0 : null,
      source: "SEC EDGAR XBRL company facts (annual 10-K)",
    };
  });
}

// Deterministic "solid company" checks. Missing data abstains instead of passing.
export function qualityChecks(f, holding, settings) {
  const checks = [];
  const add = (name, pass, detail) => checks.push({ name, pass, detail });
  if (!f?.available) {
    return { solid: false, insufficient: true, checks: [{ name: "Fundamentals", pass: null, detail: f?.reason ?? "Unavailable" }] };
  }
  const maxDecline = Number(settings.max_margin_decline_bps) / 100;
  if (f.operatingMarginPct != null && f.operatingMarginPriorPct != null) {
    const delta = f.operatingMarginPct - f.operatingMarginPriorPct;
    add("Operating margin stable or rising", delta >= -maxDecline,
      `${f.operatingMarginPct.toFixed(1)}% vs ${f.operatingMarginPriorPct.toFixed(1)}% prior year (${delta >= 0 ? "+" : ""}${(delta * 100).toFixed(0)} bps)`);
  } else {
    add("Operating margin stable or rising", null, "Not reported in filings");
  }
  if (f.roicPct != null) {
    add("Healthy ROIC", f.roicPct >= Number(settings.min_roic), `${f.roicPct.toFixed(1)}% (min ${Number(settings.min_roic)}%)`);
  } else {
    add("Healthy ROIC", null, "Not computable from filings");
  }
  if (f.netCash) {
    add("Manageable debt", true, "Net cash position");
  } else if (f.netDebtToFcf != null) {
    add("Manageable debt", f.netDebtToFcf <= Number(settings.max_net_debt_to_fcf),
      `Net debt / FCF ${f.netDebtToFcf.toFixed(1)}x (max ${Number(settings.max_net_debt_to_fcf)}x)`);
  } else {
    add("Manageable debt", null, "Not computable from filings");
  }
  const thesisBroken = holding?.exitBreached === true || holding?.riskStatus === "at-risk";
  add("Thesis intact (your exit rule not breached)", !thesisBroken, thesisBroken ? "Your thesis is flagged at risk" : "No thesis break flagged");

  const unknown = checks.some((c) => c.pass === null);
  return { solid: !unknown && checks.every((c) => c.pass), insufficient: unknown, checks };
}
