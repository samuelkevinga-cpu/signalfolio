import { sql } from "./db.js";
import { getResearch, toYahoo } from "./global.js";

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

const yahooSymbol = (ticker) => toYahoo(ticker);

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

// Annual fundamentals for any listing: SEC XBRL (10-K / 20-F) where filed, Yahoo otherwise.
export async function getFundamentals(ticker) {
  const r = await getResearch(ticker);
  const m = r.metrics;
  if (r.yearsAvailable === 0) return { ticker, available: false, reason: "No annual financial statements available from free sources" };
  if (r.isFinancial) return { ticker, available: false, reason: "Margin, ROIC and debt checks do not apply to banks and lenders" };
  return {
    ticker,
    available: true,
    company: r.name,
    fiscalYearEnd: r.fiscalYear,
    operatingMarginPct: m.operatingMargin.value ?? null,
    operatingMarginPriorPct: m.operatingMargin.prior ?? null,
    roicPct: m.roic.value ?? null,
    netDebtToFcf: m.netDebtToFcf.netCash ? null : m.netDebtToFcf.value ?? null,
    netCash: Boolean(m.netDebtToFcf.netCash),
    fcfPositive: m.netDebtToFcf.negativeFcf ? false : m.fcfMargin.value != null ? m.fcfMargin.value > 0 : null,
    source: [...new Set([m.operatingMargin.source, m.roic.source, m.netDebtToFcf.source].filter(Boolean))].join("; "),
  };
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
  const thesisBroken = holding?.exitBreached === true;
  add("Thesis intact (your exit rule not breached)", !thesisBroken, thesisBroken ? "You marked your exit rule as breached" : "No thesis break flagged");

  const unknown = checks.some((c) => c.pass === null);
  return { solid: !unknown && checks.every((c) => c.pass), insufficient: unknown, checks };
}
