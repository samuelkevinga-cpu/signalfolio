import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), "sf-sec-"));
delete process.env.DATABASE_URL;

const { clientIp, createSession, userForToken } = await import("../lib/auth.js");
const { sql } = await import("../lib/db.js");
const { redact } = await import("../lib/redact.js");
const { buildEmail, watchAlertCopy } = await import("../lib/alerts.js");

test("the visitor address is the one Cloudflare or our proxy saw", () => {
  const req = { headers: { "cf-connecting-ip": "203.0.113.8", "x-forwarded-for": "1.2.3.4, 10.0.0.1" }, socket: { remoteAddress: "127.0.0.1" } };
  assert.equal(clientIp(req), "203.0.113.8");
  const forwarded = { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.8" }, socket: {} };
  assert.equal(clientIp(forwarded), "10.0.0.8");
});

test("log text drops email addresses and secrets", () => {
  const line = redact("SMTP failed for ada@example.com password=hunter2 Bearer abc.def");
  assert.equal(line.includes("ada@example.com"), false);
  assert.equal(line.includes("hunter2"), false);
  assert.equal(line.includes("abc.def"), false);
  assert.match(line, /\[email\]/);
});

test("a session is stored as a hash and the cookie value is not the hash", async () => {
  const [user] = await sql(
    "insert into users (email, password_hash) values ($1, $2) returning id",
    ["session-check@example.com", "hash"],
  );
  const session = await createSession(user.id);
  const [row] = await sql("select token_hash from sessions where user_id = $1", [user.id]);
  assert.equal(row.token_hash, createHash("sha256").update(session.token).digest("hex"));
  assert.notEqual(row.token_hash, session.token);
  assert.equal((await userForToken(session.token)).id, user.id);
  assert.equal(await userForToken(row.token_hash), null);
});

test("privacy mode emails do not print dollar amounts", () => {
  const drop = { dropFromPeakPct: -8, asOf: "2026-04-10", last: 180.25, peak: 200 };
  const quality = { solid: true, checks: [] };
  const settings = { window_days: 5, drop_pct: 7 };
  const hidden = buildEmail({ lang: "en", mode: "percent", ticker: "AAPL", drop, quality, settings });
  assert.doesNotMatch(`${hidden.subject}\n${hidden.text}`, /\$|USD|180/);
  const shown = buildEmail({ lang: "en", mode: "usd", ticker: "AAPL", drop, quality, settings });
  assert.match(shown.text, /\$/);
  const watch = watchAlertCopy({ mode: "percent", lang: "en", ticker: "MSFT", price: 400, buyBelow: 410 });
  assert.doesNotMatch(`${watch.subject} ${watch.heading} ${watch.body}`, /\$|400|410/);
  assert.match(watch.body, /MSFT/);
  for (const lang of ["es", "pt"]) {
    const copy = watchAlertCopy({ mode: "percent", lang, ticker: "MSFT", price: 400, buyBelow: 410 });
    assert.doesNotMatch(`${copy.subject} ${copy.body}`, /\$|400|410/);
  }
});
