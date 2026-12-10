// Six- and twelve-month check of a journal note against the shares and SPY.
// Figures are past adjusted closes. Missing prices stay blank. Nothing here is a verdict.
import { cachedValue, toYahoo } from "./global.js";

export const BENCHMARK = "SPY";
export const HORIZONS = [6, 12];
const HOUR = 3600 * 1000;

const ACTIONS = {
  en: { Buy: "Buy", Add: "Add", Trim: "Trim", Sell: "Sell", Hold: "Hold", Note: "Note", Plan: "Plan" },
  es: { Buy: "Compra", Add: "Ampliar", Trim: "Reducir", Sell: "Venta", Hold: "Mantener", Note: "Nota", Plan: "Plan" },
  pt: { Buy: "Compra", Add: "Aumentar", Trim: "Reduzir", Sell: "Venda", Hold: "Manter", Note: "Nota", Plan: "Plano" },
};

export function journalReviewsEnabled(settings) {
  return settings?.journal_reviews === true;
}

export function addMonths(iso, months) {
  const [y, m, d] = String(iso).split("-").map(Number);
  if (!y || !m || !d) return null;
  const index = m - 1 + months;
  const year = y + Math.floor(index / 12);
  const month = ((index % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

export function pctChange(start, end) {
  if (!(start > 0) || !(end > 0)) return null;
  return Math.round(((end / start) - 1) * 1000) / 10;
}

export function formatPct(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  const rounded = Math.round(n * 10) / 10;
  const body = Math.abs(rounded).toFixed(1);
  if (rounded > 0) return `+${body}%`;
  if (rounded < 0) return `-${body}%`;
  return "0.0%";
}

function pick(lang) {
  return lang === "es" || lang === "pt" ? lang : "en";
}

export function normalizeAction(action) {
  const key = String(action ?? "").trim().toLowerCase();
  const known = { buy: "Buy", add: "Add", trim: "Trim", sell: "Sell", hold: "Hold", note: "Note", plan: "Plan" };
  return known[key] ?? "Note";
}

function kindOf(action) {
  if (action === "Sell" || action === "Trim") return "sell";
  if (action === "Buy" || action === "Add") return "buy";
  return "hold";
}

function asPoints(points) {
  if (!Array.isArray(points)) return [];
  return points
    .filter((row) => Array.isArray(row) && typeof row[0] === "string" && typeof row[1] === "number" && row[1] > 0)
    .slice()
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

const STALE_DAYS = 10;

function closeNear(points, date) {
  let found = null;
  for (const [d, close] of asPoints(points)) {
    if (d > date) break;
    found = { date: d, close };
  }
  if (!found) return null;
  const gap = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${found.date}T00:00:00Z`)) / 86400000;
  return gap <= STALE_DAYS ? found.close : null;
}

function isoOrNull(value) {
  const s = String(value ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export function compareHorizon({ date, action, months, today, holding, benchmark }) {
  const from = isoOrNull(date);
  const base = { months, benchmark: BENCHMARK, ready: false };
  if (!from) return { ...base, reason: "no date" };
  const to = addMonths(from, months);
  const day = isoOrNull(today) ?? new Date().toISOString().slice(0, 10);
  if (day < to) return { ...base, from, to, reason: "not due" };
  const h0 = closeNear(holding, from);
  const h1 = closeNear(holding, to);
  const b0 = closeNear(benchmark, from);
  const b1 = closeNear(benchmark, to);
  if (h0 == null || h1 == null || b0 == null || b1 == null) return { ...base, from, to, reason: "price unavailable" };
  const named = normalizeAction(action);
  const kind = kindOf(named);
  const holdingPct = pctChange(h0, h1);
  const benchmarkPct = pctChange(b0, b1);
  return {
    ...base,
    from,
    to,
    ready: true,
    reason: null,
    kind,
    action: named,
    holdingPct,
    benchmarkPct,
    decisionPct: kind === "sell" ? 0 : holdingPct,
    didNothingPct: kind === "buy" ? 0 : holdingPct,
  };
}

const TAIL = {
  en: "Adjusted daily closes from Yahoo Finance (delayed). This compares past prices. It is not a verdict.",
  es: "Cierres diarios ajustados de Yahoo Finance (con retraso). Esto compara precios pasados. No es un veredicto.",
  pt: "Fechamentos diários ajustados do Yahoo Finance (com atraso). Isto compara preços passados. Não é um veredito.",
};

const MANY = {
  en: { subject: (n) => `SignalFolio: ${n} journal price checks`, heading: "Journal price checks" },
  es: { subject: (n) => `SignalFolio: ${n} revisiones de precios del diario`, heading: "Revisiones de precios del diario" },
  pt: { subject: (n) => `SignalFolio: ${n} checagens de preços do diário`, heading: "Checagens de preços do diário" },
};

function sentence(review, { ticker, action, lang }) {
  const language = pick(lang);
  const name = ACTIONS[language][action] ?? action;
  const holding = formatPct(review.holdingPct);
  const bench = formatPct(review.benchmarkPct);
  const share = language === "es" ? "las acciones" : language === "pt" ? "as ações" : "the shares";
  let body;
  if (language === "es") {
    const lead = `Del último cierre en o antes del ${review.from} al último cierre en o antes del ${review.to}, ${ticker} cambió ${holding}. SPY cambió ${bench} en las mismas fechas.`;
    if (review.kind === "sell") body = `${lead} La nota de ${name} se cuenta como efectivo, que cambió 0.0%, porque la nota no registra a dónde fue el dinero. Conservar ${share} cambió ${holding}.`;
    else if (review.kind === "buy") body = `${lead} La nota de ${name} se cuenta como tener ${share}, que cambiaron ${holding}. Quedarse en efectivo cambió 0.0%.`;
    else body = `${lead} La nota de ${name} es conservar ${share}, que cambiaron ${holding}.`;
  } else if (language === "pt") {
    const lead = `Do último fechamento em ou antes de ${review.from} até o último fechamento em ou antes de ${review.to}, ${ticker} mudou ${holding}. SPY mudou ${bench} nas mesmas datas.`;
    if (review.kind === "sell") body = `${lead} A nota de ${name} conta como dinheiro, que mudou 0.0%, porque a nota não registra para onde o dinheiro foi. Manter ${share} mudou ${holding}.`;
    else if (review.kind === "buy") body = `${lead} A nota de ${name} conta como ter ${share}, que mudaram ${holding}. Ficar em dinheiro mudou 0.0%.`;
    else body = `${lead} A nota de ${name} é manter ${share}, que mudaram ${holding}.`;
  } else {
    const lead = `From the last close on or before ${review.from} to the last close on or before ${review.to}, ${ticker} changed ${holding}. SPY changed ${bench} over the same dates.`;
    if (review.kind === "sell") body = `${lead} The recorded ${name} is counted as cash, which changed 0.0%, because the note does not record where the money went. Keeping the shares changed ${holding}.`;
    else if (review.kind === "buy") body = `${lead} The recorded ${name} is counted as owning the shares, which changed ${holding}. Staying in cash changed 0.0%.`;
    else body = `${lead} The recorded ${name} is keeping the shares, which changed ${holding}.`;
  }
  const heading = language === "es"
    ? `${review.months} meses después de la nota de ${name} en ${ticker}`
    : language === "pt"
      ? `${review.months} meses após a nota de ${name} em ${ticker}`
      : `${review.months} months after the ${name} note for ${ticker}`;
  const subject = language === "es"
    ? `SignalFolio: revisión de precios a ${review.months} meses de ${ticker}`
    : language === "pt"
      ? `SignalFolio: checagem de preços de ${review.months} meses de ${ticker}`
      : `SignalFolio: ${review.months}-month price check for ${ticker}`;
  return { subject, heading, body: `${body} ${TAIL[language]}` };
}

export function reviewSentence(review, opts) {
  return sentence(review, { ticker: String(opts.ticker ?? "").toUpperCase(), action: normalizeAction(opts.action ?? review.action), lang: opts.lang });
}

export function reviewEmail(items, lang) {
  const language = pick(lang);
  const blocks = (items ?? []).filter((item) => item?.review?.ready).map((item) => reviewSentence(item.review, { ticker: item.ticker, action: item.action, lang: language }));
  if (!blocks.length) return null;
  if (blocks.length === 1) return { subject: blocks[0].subject, heading: blocks[0].heading, blocks };
  return { subject: MANY[language].subject(blocks.length), heading: MANY[language].heading, blocks };
}

export function sourceLine(lang) {
  const language = pick(lang);
  if (language === "es") return "SPY. Cierres diarios ajustados de Yahoo Finance (con retraso). Comparación de precios pasados, no un veredicto.";
  if (language === "pt") return "SPY. Fechamentos diários ajustados do Yahoo Finance (com atraso). Comparação de preços passados, não um veredito.";
  return "SPY. Yahoo Finance adjusted daily closes (delayed). A comparison of past prices, not a verdict.";
}

function usableTicker(ticker) {
  const s = String(ticker ?? "").trim().toUpperCase();
  return /^[A-Z0-9.]{1,12}$/.test(s) ? s : null;
}

export async function adjustedCloses(symbol) {
  const ys = toYahoo(symbol);
  const data = await cachedValue(`adj5y:${ys}`, 6 * HOUR, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(ys)}?range=5y&interval=1d&includeAdjustedClose=true`;
    const get = (host) => fetch(`https://${host}${path}`, { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, signal: AbortSignal.timeout(20000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${host} responded ${r.status}`))));
    const json = await get("query1.finance.yahoo.com").catch(() => get("query2.finance.yahoo.com"));
    const result = json?.chart?.result?.[0];
    const stamps = result?.timestamp;
    if (!stamps?.length) throw new Error(`No adjusted closes for ${ys}`);
    const adj = result.indicators?.adjclose?.[0]?.adjclose ?? result.indicators?.quote?.[0]?.close ?? [];
    const points = stamps
      .map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), adj[i]])
      .filter(([, close]) => typeof close === "number" && close > 0);
    if (!points.length) throw new Error(`No adjusted closes for ${ys}`);
    return { points };
  });
  const points = Array.isArray(data?.points) ? data.points : null;
  if (!points?.length) throw new Error(`No adjusted closes for ${ys}`);
  return points;
}

export async function reviewsForJournal(entries, { today, lang } = {}) {
  const day = isoOrNull(today) ?? new Date().toISOString().slice(0, 10);
  const language = pick(lang);
  const list = (Array.isArray(entries) ? entries : []).slice(0, 100);
  const due = [];
  for (const entry of list) {
    const date = isoOrNull(entry?.date);
    const ticker = usableTicker(entry?.ticker);
    if (!date || !ticker) continue;
    if (HORIZONS.some((months) => addMonths(date, months) <= day)) due.push(ticker);
  }
  const series = new Map();
  if (due.length) {
    const symbols = [BENCHMARK, ...new Set(due)];
    const loaded = await Promise.all(symbols.map(async (symbol) => {
      try {
        return [symbol, await adjustedCloses(symbol)];
      } catch (error) {
        console.error(`journal prices ${symbol}: ${error.message}`);
        return [symbol, null];
      }
    }));
    for (const [symbol, points] of loaded) series.set(symbol, points);
  }
  return {
    benchmark: BENCHMARK,
    source: sourceLine(language),
    entries: list.map((entry) => {
      const ticker = usableTicker(entry?.ticker);
      const action = normalizeAction(entry?.action);
      const reviews = HORIZONS.map((months) => {
        const review = compareHorizon({
          date: entry?.date,
          action,
          months,
          today: day,
          holding: ticker ? series.get(ticker) ?? null : null,
          benchmark: series.get(BENCHMARK) ?? null,
        });
        if (!review.ready || !ticker) return review;
        const copy = reviewSentence(review, { ticker, action, lang: language });
        return { ...review, heading: copy.heading, text: copy.body };
      });
      return { id: entry?.id ?? null, reviews };
    }),
  };
}
