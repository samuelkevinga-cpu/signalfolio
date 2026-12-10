import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), "sf-val-"));
delete process.env.DATABASE_URL;
const { valuation } = await import("../lib/global.js");
const fx = async (c) => ({ USD: { rate: 1 }, TWD: { rate: 0.03 } })[c] ?? null;

test("uses Yahoo's trailing P/E when present and computes FCF yield and EV/FCF", async () => {
  const v = await valuation({ q: { price: 100, trailingPE: 25, marketCap: 1000, currency: "USD" }, fcf: { val: 50, src: [] }, netDebt: 100, sharesL: 10, niL: 40, finCurrency: "USD", fx });
  assert.equal(v.pe.value, 25);
  assert.equal(v.pe.basis, "ttm");
  assert.equal(v.fcfYield.value, 5);
  assert.equal(v.evToFcf.value, 22);
});

test("falls back to last fiscal year P/E from price × shares when currencies match", async () => {
  const v = await valuation({ q: { price: 20, currency: "USD" }, fcf: { val: 10, src: [] }, netDebt: -50, sharesL: 10, niL: 8, finCurrency: "USD", fx });
  assert.equal(v.pe.value, 25);
  assert.equal(v.pe.basis, "lastFy");
  assert.equal(v.fcfYield.value, 5);
  assert.equal(v.evToFcf.value, 15);
});

test("does not mix currencies without a market cap (ADRs)", async () => {
  const v = await valuation({ q: { price: 200, currency: "USD" }, fcf: { val: 1000, src: [] }, netDebt: 0, sharesL: 26e9, niL: 1e12, finCurrency: "TWD", fx });
  assert.equal(v.pe.value, null);
  assert.equal(v.pe.reason, "currency_mismatch");
  assert.equal(v.fcfYield.reason, "currency_mismatch");
});

test("converts a market cap into the reporting currency", async () => {
  const v = await valuation({ q: { price: 200, currency: "USD", marketCap: 900 }, fcf: { val: 3000, src: [] }, netDebt: 0, sharesL: 1, niL: 1000, finCurrency: "TWD", fx });
  assert.equal(Math.round(v.fcfYield.value * 100) / 100, 10); // 900 USD = 30,000 TWD
});

test("negative earnings and financials", async () => {
  const neg = await valuation({ q: { price: 10, currency: "USD" }, fcf: { val: -5, src: [] }, netDebt: 0, sharesL: 10, niL: -1, finCurrency: "USD", fx });
  assert.equal(neg.pe.reason, "negative_earnings");
  assert.equal(neg.evToFcf.reason, "negative_fcf");
  const bank = await valuation({ q: { price: 10, trailingPE: 9, currency: "USD" }, isFinancial: true, niL: 5, fx });
  assert.equal(bank.pe.value, 9);
  assert.equal(bank.fcfYield.reason, "not_meaningful_financial");
});
