// Opportunities screen over a fixed, published universe of large index constituents per region.
import { getResearch, evaluateRules, getQuotes, RULES, cachedValue } from "./global.js";
import { sql } from "./db.js";

export const REGIONS = ["US", "MX", "EU", "CN", "BR", "OTHER"];

// Large constituents of each region's main index (not the full index, to stay within free-source limits).
export const UNIVERSE = {
  US: { index: "S&P 500 (largest constituents)", symbols: ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "BRK-B", "JPM", "V", "MA", "UNH", "JNJ", "PG", "KO", "PEP", "COST", "HD", "NKE", "ADBE", "CRM", "TXN", "MCD", "ACN", "LLY"] },
  MX: { index: "S&P/BMV IPC", symbols: ["WALMEX.MX", "AMXB.MX", "FEMSAUBD.MX", "GFNORTEO.MX", "GMEXICOB.MX", "CEMEXCPO.MX", "BIMBOA.MX", "GAPB.MX", "ASURB.MX", "OMAB.MX", "KOFUBL.MX", "AC.MX", "GRUMAB.MX", "KIMBERA.MX", "ORBIA.MX", "PINFRAL.MX", "ALSEA.MX", "LIVEPOLC-1.MX", "BBAJIOO.MX", "CHDRAUIB.MX", "GCARSOA1.MX", "PE&OLES.MX"] },
  EU: { index: "EURO STOXX 50 (+ Novo Nordisk)", symbols: ["ASML.AS", "MC.PA", "SAP.DE", "TTE.PA", "SIE.DE", "OR.PA", "RMS.PA", "SAN.PA", "ALV.DE", "AIR.PA", "SU.PA", "IBE.MC", "ITX.MC", "DTE.DE", "BNP.PA", "ADYEN.AS", "EL.PA", "MUV2.DE", "ENEL.MI", "RACE.MI", "CS.PA", "AI.PA", "DG.PA", "NOVO-B.CO"] },
  CN: { index: "Hang Seng / CSI 300 (largest constituents)", symbols: ["0700.HK", "9988.HK", "3690.HK", "1810.HK", "0939.HK", "1398.HK", "2318.HK", "0941.HK", "9618.HK", "1211.HK", "2020.HK", "0883.HK", "600519.SS", "300750.SZ", "0857.HK", "9999.HK", "PDD"] },
  BR: { index: "Ibovespa (largest constituents) + Nu Holdings", symbols: ["PETR4.SA", "VALE3.SA", "ITUB4.SA", "BBDC4.SA", "BBAS3.SA", "ABEV3.SA", "WEGE3.SA", "B3SA3.SA", "RENT3.SA", "SUZB3.SA", "RADL3.SA", "EQTL3.SA", "PRIO3.SA", "BPAC11.SA", "RDOR3.SA", "TOTS3.SA", "LREN3.SA", "NU"] },
  OTHER: { index: "Japan, UK, Switzerland, Canada, Australia, Korea, Taiwan, India (largest names)", symbols: ["7203.T", "6758.T", "8035.T", "2330.TW", "005930.KS", "RELIANCE.NS", "INFY.NS", "SHEL.L", "AZN.L", "ULVR.L", "HSBA.L", "NESN.SW", "NOVN.SW", "UBSG.SW", "RY.TO", "SHOP.TO", "CNR.TO", "BHP.AX", "CSL.AX"] },
};

export const EU_COUNTRIES = new Set(["Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czech Republic", "Denmark", "Estonia", "Finland", "France", "Germany", "Greece", "Hungary", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg", "Malta", "Netherlands", "Poland", "Portugal", "Romania", "Slovakia", "Slovenia", "Spain", "Sweden"]);

export function regionOf(country) {
  if (!country) return "OTHER";
  if (country === "United States") return "US";
  if (country === "Mexico") return "MX";
  if (country === "Brazil") return "BR";
  if (country === "China" || country === "Hong Kong") return "CN";
  if (EU_COUNTRIES.has(country)) return "EU";
  return "OTHER";
}

const SCREEN_KEY = "screen:v1";
const SCREEN_MAX_AGE = 12 * 3600 * 1000;
let running = null;

function summarize(r, region) {
  const e = evaluateRules(r);
  return {
    symbol: r.symbol, name: r.name, country: r.country, region, sector: r.sector, industry: r.industry,
    currency: r.currency, exchange: r.exchange, price: r.price, priceUsd: r.priceUsd, fiscalYear: r.fiscalYear,
    isFinancial: r.isFinancial, metrics: r.metrics, quoteTime: r.quoteTime, fetchedAt: r.fetchedAt, ...e,
  };
}

export async function runScreen() {
  if (running) return running;
  running = (async () => {
    const started = Date.now();
    const rows = [];
    const failed = [];
    const all = Object.entries(UNIVERSE).flatMap(([region, u]) => u.symbols.map((s) => ({ region, s })));
    await getQuotes(all.map((x) => x.s)).catch(() => {});
    let i = 0;
    const worker = async () => {
      while (i < all.length) {
        const { region, s } = all[i++];
        try {
          const r = await getResearch(s);
          rows.push(summarize(r, region));
        } catch (err) {
          failed.push({ symbol: s, region, error: err.message });
        }
        await new Promise((res) => setTimeout(res, 150));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const result = {
      updatedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      rules: RULES.screen,
      universe: Object.fromEntries(Object.entries(UNIVERSE).map(([k, u]) => [k, { index: u.index, count: u.symbols.length }])),
      rows,
      failed,
    };
    await sql(
      `insert into market_cache (cache_key, data, fetched_at) values ($1, $2, now())
       on conflict (cache_key) do update set data = excluded.data, fetched_at = now()`,
      [SCREEN_KEY, JSON.stringify(result)],
    );
    console.log(`screen: ${rows.length} screened, ${rows.filter((r) => r.screen.match).length} match, ${failed.length} failed in ${Math.round(result.durationMs / 1000)}s`);
    return result;
  })().finally(() => { running = null; });
  return running;
}

export async function getScreen() {
  const rows = await sql("select data, fetched_at from market_cache where cache_key = $1", [SCREEN_KEY]);
  if (!rows[0]) return null;
  return { ...rows[0].data, running: Boolean(running) };
}

export function screenRunning() {
  return Boolean(running);
}

export function startScreenScheduler() {
  const tick = async () => {
    try {
      const rows = await sql("select fetched_at from market_cache where cache_key = $1", [SCREEN_KEY]);
      const age = rows[0] ? Date.now() - new Date(rows[0].fetched_at).getTime() : Infinity;
      if (age > SCREEN_MAX_AGE) await runScreen();
    } catch (err) {
      console.error("screen failed:", err.message);
    }
  };
  setTimeout(tick, 5000);
  setInterval(tick, 30 * 60 * 1000);
}

export { cachedValue };
