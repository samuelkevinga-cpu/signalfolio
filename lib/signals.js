// Valuation history, quality score and narrative events for a user's holdings and watchlist.
import { cikFor } from "./sec.js";
import { valuationHistory } from "./history.js";
import { qualityScore } from "./quality.js";
import { eventsForCiks } from "./filings.js";
import { getResearch } from "./global.js";
import { evaluateTests, narrativeFlags, defaultTests } from "./thesis.js";
import { aiStatus } from "./ai.js";
import { queueStats } from "./filings.js";

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length || 1) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]).catch((e) => ({ ticker: items[k], error: e.message }));
    }
  }));
  return out;
}

export async function tickerSignal(ticker, { research = null, lang = "en" } = {}) {
  const id = await cikFor(ticker);
  const [val, qual, r, narr] = await Promise.all([
    valuationHistory(ticker),
    qualityScore(ticker),
    research ?? getResearch(ticker).catch((e) => ({ error: e.message, ticker })),
    narrativeFlags(ticker),
  ]);
  const tests = evaluateTests(
    defaultTests(r?.error ? null : r),
    { research: r?.error ? null : r, quality: qual, narrative: narr },
  );
  const summaryLine = (ev) => {
    const s = ev.summary?.[lang] ?? ev.summary?.en ?? [];
    return s.map((x) => x.text).join(" ");
  };
  let events = [];
  if (id) events = (await eventsForCiks([id.cik], { days: 400 })).map((e) => ({ ...e, summaryText: summaryLine(e) }));
  return {
    ticker,
    cik: id?.cik ?? null,
    valuation: val,
    quality: qual,
    narrative: { ...narr, events },
    thesis: tests,
    researchFetchedAt: r?.fetchedAt ?? null,
  };
}

export async function signalsForPortfolio(portfolio, { lang = "en" } = {}) {
  const tickers = [...new Set([
    ...(portfolio.holdings ?? []).map((h) => h.ticker),
    ...(portfolio.watchlist ?? []).map((w) => w.ticker),
  ].filter(Boolean).map((t) => String(t).toUpperCase()))];
  const researchRows = await pool(tickers, 2, (t) => getResearch(t));
  const researchMap = Object.fromEntries(researchRows.map((r) => [r.ticker ?? r.symbol, r]));
  const rows = await pool(tickers, 2, (t) => tickerSignal(t, { research: researchMap[t], lang }));
  const byTicker = Object.fromEntries(rows.map((r) => [r.ticker, r]));
  const ciks = [...new Set(rows.map((r) => r.cik).filter(Boolean))];
  const timeline = ciks.length ? (await eventsForCiks(ciks, { days: 120 })).map((e) => ({
    ...e,
    ticker: rows.find((r) => r.cik === e.cik)?.ticker,
    summaryText: (e.summary?.[lang] ?? e.summary?.en ?? []).map((x) => x.text).join(" "),
  })) : [];
  return {
    generatedAt: new Date().toISOString(),
    byTicker,
    timeline: timeline.slice(0, 40),
    meta: { ai: aiStatus(), filings: await queueStats() },
  };
}