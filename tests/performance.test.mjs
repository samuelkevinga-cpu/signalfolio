import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), "sf-perf-"));
delete process.env.DATABASE_URL;
const { computeBacktest, rangeStart } = await import("../lib/performance.js");

const calendar = ["2025-12-31", "2026-01-02", "2026-01-05", "2026-01-06"];

test("buy-and-hold of current weights vs benchmark", () => {
  const r = computeBacktest({
    weights: [{ ticker: "A", weight: 50 }, { ticker: "B", weight: 50 }],
    series: { A: [["2025-12-31", 100], ["2026-01-06", 120]], B: [["2025-12-31", 50], ["2026-01-05", 45]] },
    benchmarks: { SPY: calendar.map((d, i) => [d, 100 + i]) },
    calendar,
    start: "2025-12-31",
  });
  assert.equal(r.base, "2025-12-31");
  assert.deepEqual(r.portfolio, [0, 0, -5, 5]); // B forward-fills; A only moves on the last day
  assert.equal(r.returns.SPY, 3);
  assert.equal(r.coveragePct, 100);
  assert.deepEqual(r.contributions.map((c) => [c.ticker, c.contributionPct]), [["A", 10], ["B", -5]]);
});

test("holdings without history at the base date are excluded and reported", () => {
  const r = computeBacktest({
    weights: [{ ticker: "A", weight: 75 }, { ticker: "NEW", weight: 25 }],
    series: { A: [["2025-12-31", 10], ["2026-01-06", 11]], NEW: [["2026-01-05", 5]] },
    calendar,
    start: "2026-01-01",
  });
  assert.equal(r.base, "2025-12-31");
  assert.equal(r.returns.portfolio, 10);
  assert.equal(r.coveragePct, 75);
  assert.deepEqual(r.missing, ["NEW"]);
});

test("range start dates", () => {
  const today = new Date("2026-12-10T15:00:00Z");
  assert.equal(rangeStart("YTD", today), "2025-12-31");
  assert.equal(rangeStart("1M", today), "2026-11-10");
  assert.equal(rangeStart("1Y", today), "2025-12-10");
});
