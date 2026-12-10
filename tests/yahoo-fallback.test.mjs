// Yahoo's cookie+crumb flow is blocked from some hosts (Render free). Quotes and profiles
// must then come from the crumb-free chart and search endpoints plus SEC / listing country.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), "sf-test-"));
delete process.env.DATABASE_URL;

const calls = [];
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const META = {
  AAPL: { currency: "USD", fullExchangeName: "NasdaqGS", exchangeName: "NMS", regularMarketPrice: 250.5, chartPreviousClose: 248, regularMarketChangePercent: 1.01, fiftyTwoWeekHigh: 260, fiftyTwoWeekLow: 170, longName: "Apple Inc." },
  ASML: { currency: "USD", fullExchangeName: "NasdaqGS", exchangeName: "NMS", regularMarketPrice: 900, chartPreviousClose: 910, fiftyTwoWeekHigh: 1100, fiftyTwoWeekLow: 600, longName: "ASML Holding N.V." },
  "BIMBOA.MX": { currency: "MXN", fullExchangeName: "Mexico", exchangeName: "MEX", regularMarketPrice: 72.64, chartPreviousClose: 73.28, regularMarketChangePercent: -0.873, fiftyTwoWeekHigh: 76.37, fiftyTwoWeekLow: 53.03, longName: "Grupo Bimbo, S.A.B. de C.V." },
};
const SEARCH = {
  AAPL: { symbol: "AAPL", longname: "Apple Inc.", exchDisp: "NASDAQ", quoteType: "EQUITY", sector: "Technology", industry: "Consumer Electronics" },
  ASML: { symbol: "ASML", longname: "ASML Holding N.V.", exchDisp: "NASDAQ", quoteType: "EQUITY", sector: "Technology", industry: "Semiconductor Equipment & Materials" },
  "BIMBOA.MX": { symbol: "BIMBOA.MX", longname: "Grupo Bimbo, S.A.B. de C.V.", exchDisp: "Mexico", quoteType: "EQUITY", sectorDisp: "Consumer Defensive", industryDisp: "Packaged Foods" },
};
const SUBMISSIONS = {
  "0000320193": { addresses: { business: { stateOrCountry: "CA", stateOrCountryDescription: "CA" } } },
  "0000937966": { addresses: { business: { stateOrCountry: "P7", stateOrCountryDescription: "Netherlands" } } },
};

globalThis.fetch = async (input) => {
  const url = new URL(String(input?.url ?? input));
  calls.push(url.host + url.pathname);
  if (url.host === "fc.yahoo.com") return new Response("", { status: 404 });
  if (url.pathname === "/v1/test/getcrumb") return new Response("Too Many Requests", { status: 429 });
  if (url.pathname.startsWith("/v7/") || url.pathname.startsWith("/v10/")) return new Response("Unauthorized", { status: 401 });
  if (url.pathname.startsWith("/v8/finance/chart/")) {
    const sym = decodeURIComponent(url.pathname.split("/").at(-1));
    const m = META[sym];
    if (!m) return json({ chart: { result: null, error: { code: "Not Found" } } }, 404);
    const now = Math.floor(Date.now() / 1000);
    return json({ chart: { result: [{ meta: { symbol: sym, regularMarketTime: now, ...m }, timestamp: [now], indicators: { quote: [{ close: [m.regularMarketPrice] }] } }] } });
  }
  if (url.pathname === "/v1/finance/search") {
    const q = url.searchParams.get("q");
    return json({ quotes: SEARCH[q] ? [SEARCH[q]] : [] });
  }
  if (url.pathname.includes("fundamentals-timeseries")) return json({ timeseries: { result: [] } });
  if (url.host === "www.sec.gov") return json({ 0: { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." }, 1: { cik_str: 937966, ticker: "ASML", title: "ASML HOLDING NV" } });
  if (url.host === "data.sec.gov" && url.pathname.startsWith("/submissions/")) {
    const cik = url.pathname.match(/CIK(\d+)/)[1];
    return SUBMISSIONS[cik] ? json(SUBMISSIONS[cik]) : new Response("", { status: 404 });
  }
  if (url.host === "data.sec.gov") return json({ facts: {} });
  if (url.host === "www.ecb.europa.eu") {
    return new Response(`<Cube time='2026-12-10'><Cube currency='USD' rate='1.05'/><Cube currency='MXN' rate='19.95'/></Cube>`, { status: 200 });
  }
  throw new Error(`unmocked ${url}`);
};

let G, regionOf;
before(async () => {
  G = await import("../lib/global.js");
  ({ regionOf } = await import("../lib/screen.js"));
});

test("quotes come from the chart endpoint when the crumb flow is blocked", async () => {
  const q = await G.getQuotes(["AAPL", "BIMBOA.MX"]);
  assert.equal(q.AAPL.price, 250.5);
  assert.equal(q.AAPL.currency, "USD");
  assert.equal(q.AAPL.exchange, "NasdaqGS");
  assert.equal(q.AAPL.high52, 260);
  assert.equal(q["BIMBOA.MX"].price, 72.64);
  assert.equal(q["BIMBOA.MX"].currency, "MXN");
  assert.equal(q["BIMBOA.MX"].changePct, -0.873);
  assert.equal(q["BIMBOA.MX"].low52, 53.03);
});

test("quotes are cached and the blocked crumb flow is not retried", async () => {
  const before = calls.length;
  const q = await G.getQuotes(["AAPL", "BIMBOA.MX"]);
  assert.equal(q.AAPL.price, 250.5);
  assert.equal(calls.length, before, "cached quotes should not fetch");
  await G.getQuotes(["ASML"]);
  const fresh = calls.slice(before);
  assert.ok(fresh.some((c) => c.includes("/v8/finance/chart/ASML")));
  assert.ok(!fresh.some((c) => c.includes("getcrumb") || c.includes("/v7/")), "crumb flow should be paused");
});

test("profiles fall back to search sector plus SEC or listing country", async () => {
  assert.deepEqual(await G.getProfile("AAPL"), { country: "United States", sector: "Technology", industry: "Consumer Electronics" });
  assert.equal((await G.getProfile("ASML")).country, "Netherlands");
  assert.deepEqual(await G.getProfile("BIMBOA.MX"), { country: "Mexico", sector: "Consumer Defensive", industry: "Packaged Foods" });
  assert.equal(regionOf((await G.getProfile("ASML")).country), "EU");
  assert.equal(regionOf((await G.getProfile("BIMBOA.MX")).country), "MX");
});

test("research rows get price, USD price, country and sector", async () => {
  const r = await G.getResearch("BIMBOA.MX");
  assert.equal(r.price, 72.64);
  assert.ok(Math.abs(r.priceUsd - 72.64 * (1.05 / 19.95)) < 1e-9);
  assert.equal(r.country, "Mexico");
  assert.equal(r.sector, "Consumer Defensive");
  assert.equal(r.exchange, "Mexico");
  assert.ok(r.metrics.drawdown52w.value < 0);
});

test("symbol search fallback finds exact matches only", async () => {
  assert.equal((await G.searchSymbol("AAPL")).name, "Apple Inc.");
  assert.equal((await G.searchSymbol("NOPE")).found, false);
  assert.deepEqual(await G.getQuotes(["NOPE"]), {});
});
