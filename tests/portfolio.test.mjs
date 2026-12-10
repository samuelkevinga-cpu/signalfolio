import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPortfolio, targetsValid, isSampleText } from "../lib/portfolio.js";

test("strips the old sample theses, including privacy-scrubbed copies", () => {
  const out = cleanPortfolio({
    holdings: [
      { ticker: "NKE", value: 10, targetPct: 11, whyIOwn: "Global brand heritage and scale marketing budget capable of re-accelerating performance footwear under new CEO leadership.", exitTrigger: "Sell if gross margin drops below 44% or wholesale market share continues shrinking for 2+ quarters.", exitBreached: true },
      { ticker: "BRK.B", value: 20, whyIOwn: "Anti-fragile compounder with ••• in cash liquidity that gains relative strength during market drawdowns and credit crunches." },
      { ticker: "ACN", value: 5, whyIOwn: "Core portfolio holding added at 7.5% target allocation.", fwdPe: 20.5, roic: "21.0%", riskPillLabel: "Thesis Intact", postEarnings: {} },
      { ticker: "AAPL", value: 30, whyIOwn: "My own reason", exitTrigger: "Sell if services growth < 5%", exitBreached: true },
    ],
  });
  const [nke, brk, acn, aapl] = out.holdings;
  assert.equal(nke.whyIOwn, undefined);
  assert.equal(nke.exitTrigger, undefined);
  assert.equal(nke.exitBreached, undefined);
  assert.equal(brk.whyIOwn, undefined);
  assert.deepEqual(Object.keys(acn).sort(), ["ticker", "value"]);
  assert.equal(aapl.whyIOwn, "My own reason");
  assert.equal(aapl.exitBreached, true);
});

test("removes seeded and simulated journal entries, keeps and normalizes the user's own", () => {
  const out = cleanPortfolio({
    decisionJournal: [
      { id: "dec-1", ticker: "BRK.B", actionType: "Buy Zone Deployment", priceAtEntry: "$402.80", rationale: "Deployed $1,200 monthly cash into BRK.B after pullback pushed weight -3.2% below target at 17.1x Fwd P/E." },
      { id: "dec-9", ticker: "V", rationale: "Smart Cash DCA routed $300.00 while underweight at 26.5x Fwd P/E." },
      { id: "dec-7", ticker: "MSFT", actionType: "New Position", priceAtEntry: "$410.50", fwdPeAtEntry: "28.0x", rationale: "Bought after earnings", postMortemLabel: "6M Post-Mortem Scheduled" },
    ],
    alertRules: { "rule-buy-zone": true },
    dcaAmount: 600,
  });
  assert.equal(out.decisionJournal.length, 1);
  const kept = out.decisionJournal[0];
  assert.equal(kept.id, "dec-7");
  assert.equal(kept.ticker, "MSFT");
  assert.equal(kept.note, "Bought after earnings");
  assert.equal(kept.price, 410.5);
  assert.equal(kept.pe, 28);
  assert.equal(out.alertRules, undefined);
  assert.equal(out.dcaAmount, undefined);
});

test("cleans watchlist and thesis test ids", () => {
  const out = cleanPortfolio({
    watchlist: [{ ticker: "nvda", buyBelow: 400, note: "watch" }, { ticker: "" }],
    holdings: [{ ticker: "AAPL", value: 1, thesisTests: [{ id: "roic", threshold: 10 }, { id: "bogus", threshold: 1 }] }],
  });
  assert.equal(out.watchlist.length, 1);
  assert.equal(out.watchlist[0].ticker, "NVDA");
  assert.equal(out.holdings[0].thesisTests.length, 1);
  assert.equal(out.holdings[0].thesisTests[0].id, "roic");
});

test("isSampleText ignores user text", () => {
  assert.equal(isSampleText("Sell if operating margins compress >250 bps or ROIC drops below 14%."), true);
  assert.equal(isSampleText("Sell if margins compress"), false);
  assert.equal(isSampleText(""), false);
});

test("targets must total 100% when set", () => {
  assert.equal(targetsValid([{ targetPct: 60 }, { targetPct: 40 }]), true);
  assert.equal(targetsValid([{ targetPct: 0 }, { targetPct: 0 }]), true);
  assert.equal(targetsValid([{ targetPct: 60 }, { targetPct: 45 }]), false);
  assert.equal(targetsValid([{ targetPct: 33.3 }, { targetPct: 33.3 }, { targetPct: 33.4 }]), true);
});
