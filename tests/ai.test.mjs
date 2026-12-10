import test from "node:test";
import assert from "node:assert/strict";
import { validateSummary, templateSummary, providerChain, buildPrompt } from "../lib/ai.js";

test("validateSummary accepts citations from sources", () => {
  const sources = ["Revenue fell 12% year over year in the quarter."];
  const raw = JSON.stringify({
    en: [{ text: "Revenue fell 12% year over year in the quarter.", cite: ["S1"] }],
    es: [{ text: "Los ingresos cayeron 12% interanual en el trimestre.", cite: ["S1"] }],
    pt: [{ text: "A receita caiu 12% no ano no trimestre.", cite: ["S1"] }],
  });
  const v = validateSummary(raw, { sources, company: "Example Corp" });
  assert.equal(v.ok, true);
  assert.equal(v.summary.en[0].cite[0], "S1");
});

test("validateSummary rejects advice wording", () => {
  const sources = ["Margins improved."];
  const raw = JSON.stringify({
    en: [{ text: "You should buy the stock because margins improved.", cite: ["S1"] }],
    es: [{ text: "Los márgenes mejoraron.", cite: ["S1"] }],
    pt: [{ text: "As margens melhoraram.", cite: ["S1"] }],
  });
  const v = validateSummary(raw, { sources, company: "Example" });
  assert.equal(v.ok, false);
});

test("templateSummary returns three languages", () => {
  const s = templateSummary({ kind: "item", detail: { item: "4.02" } });
  assert.ok(s.en?.[0]?.text);
  assert.ok(s.es?.[0]?.text);
  assert.ok(s.pt?.[0]?.text);
});

test("providerChain defaults to gemini only when key unset", () => {
  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.AI_PROVIDERS;
  assert.equal(providerChain().length, 0);
  if (prev) process.env.GEMINI_API_KEY = prev;
});

test("buildPrompt includes source list", () => {
  const p = buildPrompt({ company: "ACME", form: "8-K", filed: "2024-01-01", kind: "item", sources: ["Line one."] });
  assert.match(p, /\[S1\] Line one\./);
});