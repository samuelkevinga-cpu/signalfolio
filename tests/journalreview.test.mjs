import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), "sf-journal-"));
delete process.env.DATABASE_URL;
const {
  addMonths, compareHorizon, formatPct, journalReviewsEnabled, reviewEmail, reviewSentence,
} = await import("../lib/journalreview.js");

const holding = [["2024-01-02", 100], ["2024-07-02", 110], ["2025-01-02", 80]];
const spy = [["2024-01-02", 100], ["2024-07-02", 105], ["2025-01-02", 120]];

test("six months is the same calendar day, and a short month clamps", () => {
  assert.equal(addMonths("2024-01-02", 6), "2024-07-02");
  assert.equal(addMonths("2024-01-02", 12), "2025-01-02");
  assert.equal(addMonths("2024-08-31", 6), "2025-02-28");
  assert.equal(addMonths("2023-08-31", 6), "2024-02-29");
});

test("a buy is the share-price change, cash is 0, and the later horizon waits", () => {
  const six = compareHorizon({ date: "2024-01-02", action: "Buy", months: 6, today: "2024-07-02", holding, benchmark: spy });
  assert.equal(six.ready, true);
  assert.equal(six.holdingPct, 10);
  assert.equal(six.benchmarkPct, 5);
  assert.equal(six.decisionPct, 10);
  assert.equal(six.didNothingPct, 0);
  const year = compareHorizon({ date: "2024-01-02", action: "Buy", months: 12, today: "2024-07-02", holding, benchmark: spy });
  assert.equal(year.ready, false);
  assert.equal(year.reason, "not due");
  assert.equal(year.holdingPct, undefined);
});

test("after a year the buy uses the later prices, and a sale is counted as cash", () => {
  const buy = compareHorizon({ date: "2024-01-02", action: "Buy", months: 12, today: "2025-01-02", holding, benchmark: spy });
  assert.equal(buy.holdingPct, -20);
  assert.equal(buy.benchmarkPct, 20);
  assert.equal(buy.decisionPct, -20);
  assert.equal(buy.didNothingPct, 0);
  const sale = compareHorizon({ date: "2024-01-02", action: "Sell", months: 6, today: "2025-01-02", holding, benchmark: spy });
  assert.equal(sale.holdingPct, 10);
  assert.equal(sale.benchmarkPct, 5);
  assert.equal(sale.decisionPct, 0);
  assert.equal(sale.didNothingPct, 10);
  const hold = compareHorizon({ date: "2024-01-02", action: "Hold", months: 6, today: "2024-07-02", holding, benchmark: spy });
  assert.equal(hold.decisionPct, 10);
  assert.equal(hold.didNothingPct, 10);
});

test("a missing close stays blank", () => {
  const review = compareHorizon({
    date: "2024-01-02", action: "Add", months: 6, today: "2024-07-02",
    holding, benchmark: [["2024-01-02", 100]],
  });
  assert.equal(review.ready, false);
  assert.equal(review.reason, "price unavailable");
  assert.equal(review.holdingPct, undefined);
  assert.equal(review.benchmarkPct, undefined);
  const weekend = compareHorizon({
    date: "2024-01-06", action: "Buy", months: 6, today: "2024-07-08",
    holding: [["2024-01-05", 100], ["2024-07-05", 110]],
    benchmark: [["2024-01-05", 50], ["2024-07-05", 55]],
  });
  assert.equal(weekend.ready, true);
  assert.equal(weekend.holdingPct, 10);
  assert.equal(weekend.benchmarkPct, 10);
});

test("the note states the holding, the decision and SPY in neutral words", () => {
  const buy = compareHorizon({ date: "2024-01-02", action: "Buy", months: 6, today: "2024-07-02", holding, benchmark: spy });
  const sale = compareHorizon({ date: "2024-01-02", action: "Trim", months: 6, today: "2024-07-02", holding, benchmark: spy });
  const banned = /should|recommend|recomend|deber[ií]as|deveria|aconselh|aconsej|outperform|you were right|better than/i;
  for (const lang of ["en", "es", "pt"]) {
    const buyText = reviewSentence(buy, { ticker: "aapl", action: "Buy", lang });
    const saleText = reviewSentence(sale, { ticker: "AAPL", action: "Trim", lang });
    assert.match(buyText.body, /\+10\.0%/);
    assert.match(buyText.body, /\+5\.0%/);
    assert.match(buyText.body, /0\.0%/);
    assert.match(buyText.body, /SPY/);
    assert.match(saleText.body, /0\.0%/);
    assert.match(saleText.body, /\+10\.0%/);
    assert.doesNotMatch(`${buyText.subject} ${buyText.heading} ${buyText.body}`, banned);
    assert.doesNotMatch(`${saleText.subject} ${saleText.heading} ${saleText.body}`, banned);
  }
  assert.match(reviewSentence(buy, { ticker: "AAPL", action: "Buy", lang: "en" }).body, /owning the shares/);
  assert.match(reviewSentence(sale, { ticker: "AAPL", action: "Trim", lang: "en" }).body, /counted as cash/);
  assert.equal(formatPct(0), "0.0%");
  assert.equal(formatPct(-20), "-20.0%");
});

test("journal review email is off unless the setting is exactly on", () => {
  assert.equal(journalReviewsEnabled(undefined), false);
  assert.equal(journalReviewsEnabled({}), false);
  assert.equal(journalReviewsEnabled({ journal_reviews: false }), false);
  assert.equal(journalReviewsEnabled({ journal_reviews: "true" }), false);
  assert.equal(journalReviewsEnabled({ journal_reviews: 1 }), false);
  assert.equal(journalReviewsEnabled({ journal_reviews: true }), true);
  const review = compareHorizon({ date: "2024-01-02", action: "Buy", months: 6, today: "2024-07-02", holding, benchmark: spy });
  const one = reviewEmail([{ ticker: "AAPL", action: "Buy", review }], "en");
  assert.match(one.subject, /6-month price check for AAPL/);
  const two = reviewEmail([
    { ticker: "AAPL", action: "Buy", review },
    { ticker: "MSFT", action: "Sell", review },
  ], "es");
  assert.match(two.subject, /2 revisiones/);
  assert.equal(two.blocks.length, 2);
  assert.equal(reviewEmail([{ review: { ready: false } }], "en"), null);
});
