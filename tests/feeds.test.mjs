import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), "sf-feeds-"));
delete process.env.DATABASE_URL;
const { parseRss, extractFilings, estimateFromReleases, parseNasdaq } = await import("../lib/feeds.js");

test("parses Yahoo RSS items and drops non-http links", () => {
  const xml = `<rss><channel><item><title>Apple &amp; Co. beat &#39;estimates&#39;</title><link>https://www.example.com/a?x=1</link><pubDate>Thu, 10 Dec 2026 17:45:33 +0000</pubDate></item>
    <item><title><![CDATA[Bad link]]></title><link>javascript:alert(1)</link></item></channel></rss>`;
  assert.deepEqual(parseRss(xml, "AAPL"), [{ ticker: "AAPL", title: "Apple & Co. beat 'estimates'", link: "https://www.example.com/a?x=1", source: "example.com", publishedAt: "2026-12-10T17:45:33.000Z" }]);
});

test("extracts SEC filings and earnings releases", () => {
  const json = { filings: { recent: {
    form: ["4", "8-K", "10-Q", "8-K"], filingDate: ["2026-12-08", "2026-10-28", "2026-10-28", "2025-10-29"],
    accessionNumber: ["0001-26-1", "0001193125-26-000001", "0000950170-26-000002", "0001193125-25-000003"],
    primaryDocument: ["x.xml", "d1.htm", "q.htm", "d0.htm"], items: ["", "2.02,9.01", "", "2.02"],
  } } };
  const out = extractFilings(json, 789019);
  assert.deepEqual(out.releases, ["2026-10-28", "2025-10-29"]);
  assert.equal(out.filings.length, 3);
  assert.deepEqual(out.filings[0], { form: "8-K", date: "2026-10-28", items: ["2.02"], url: "https://www.sec.gov/Archives/edgar/data/789019/000119312526000001/d1.htm" });
});

test("estimates the next earnings date one year after last year's release", () => {
  const today = new Date("2026-12-10T12:00:00Z");
  assert.equal(estimateFromReleases(["2026-10-28", "2026-07-29", "2026-01-28", "2025-10-29"], today), "2027-01-27");
  assert.equal(estimateFromReleases(["2025-01-02"], today), null);
});

test("parses Nasdaq's announcement and flags estimates", () => {
  const today = new Date("2026-12-10T12:00:00Z");
  const est = { data: { announcement: "Earnings announcement* for MSFT: Jan 27, 2027", reportText: "is estimated to report earnings on 01/27/2027" } };
  assert.deepEqual(parseNasdaq(est, today), { date: "2027-01-27", estimated: true });
  assert.deepEqual(parseNasdaq({ data: { announcement: "Earnings announcement* for X: Dec 18, 2026", reportText: "will report" } }, today), { date: "2026-12-18", estimated: false });
  assert.equal(parseNasdaq({ data: { announcement: "Earnings announcement* for BRK/B: " } }, today), null);
  assert.equal(parseNasdaq({ data: { announcement: "for X: Jan 2, 2026" } }, today), null);
});
