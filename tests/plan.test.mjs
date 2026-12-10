import { test } from "node:test";
import assert from "node:assert/strict";
import "../public/plan.js";

const P = globalThis.SFPlan;
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("drift uses the 5/25 band", () => {
  assert.equal(P.driftStatus(26, 20), "above"); // +6 pts > 5
  assert.equal(P.driftStatus(24, 20), "within");
  assert.equal(P.driftStatus(5.5, 8), "below"); // -2.5 pts > 25% of 8
  assert.equal(P.driftStatus(6.5, 8), "within");
  assert.equal(P.driftStatus(10, 10, false), "none");
});

test("cash plan fills the largest gaps first and never sells", () => {
  const holdings = [{ ticker: "A", value: 60, targetPct: 50 }, { ticker: "B", value: 40, targetPct: 50 }];
  const plan = P.cashPlan(holdings, 10);
  close(plan.find((r) => r.ticker === "B").amount, 10);
  close(plan.find((r) => r.ticker === "A").amount, 0);
  const big = P.cashPlan(holdings, 100);
  close(big.find((r) => r.ticker === "A").amount, 40);
  close(big.find((r) => r.ticker === "B").amount, 60);
  close(big.reduce((s, r) => s + r.after, 0), 100);
  assert.ok(P.cashPlan(holdings, 50).every((r) => r.amount >= 0));
});

test("cash plan does nothing without targets", () => {
  const plan = P.cashPlan([{ ticker: "A", value: 1 }, { ticker: "B", value: 1 }], 100);
  assert.ok(plan.every((r) => r.amount === 0));
});

test("months for an above-band holding to return to target without selling", () => {
  const holdings = [{ ticker: "A", value: 70, targetPct: 50 }, { ticker: "B", value: 30, targetPct: 50 }];
  assert.deepEqual(P.monthsToTarget(holdings, 10), [{ ticker: "A", months: 4 }]); // 70 / (100 + 4*10) = 0.5
  assert.deepEqual(P.monthsToTarget(holdings, 0), []);
});

test("concentration: top weights, effective number and flags", () => {
  const holdings = [{ ticker: "A", value: 50 }, { ticker: "B", value: 30 }, { ticker: "C", value: 20 }];
  const c = P.concentration(holdings, { A: { sector: "Tech", country: "US", currency: "USD" }, B: { sector: "Tech", country: "US", currency: "USD" }, C: { sector: null, country: "MX", currency: "MXN" } });
  close(c.top1.weight, 50);
  close(c.top5, 100);
  close(c.effectiveN, 1 / (0.25 + 0.09 + 0.04));
  assert.deepEqual(c.groups.sector.map((g) => g.label), ["Tech", null]);
  assert.deepEqual(c.flags.map((f) => f.kind), ["stock", "sector", "country"]);
});
