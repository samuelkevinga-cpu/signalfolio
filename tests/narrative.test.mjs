import test from "node:test";
import assert from "node:assert/strict";
import { htmlToText, toneOf, compareSections, sentences } from "../lib/narrative.js";

test("htmlToText strips tags", () => {
  assert.equal(htmlToText("<p>Hello <b>world</b></p>"), "Hello world");
});

test("sentences returns non-empty chunks from prose", () => {
  const long = "Revenue grew in all major regions during the quarter ended March. Operating margin expanded compared with the prior year period.";
  const s = sentences(long);
  assert.ok(s.length >= 1);
  assert.match(s[0], /Revenue/i);
});

test("toneOf counts negative words", () => {
  const t = toneOf("loss impairment bankruptcy concern");
  assert.ok(t.negative > 0);
});

test("compareSections detects rewrite", () => {
  const prior = "Stable revenue growth across all segments with modest margin expansion.";
  const current = "Material uncertainty, restructuring charges, impairment and delayed filings across segments.";
  const c = compareSections(prior, current);
  assert.ok(c.similarity < 0.5);
  assert.ok(c.added.length + c.removed.length > 0);
});