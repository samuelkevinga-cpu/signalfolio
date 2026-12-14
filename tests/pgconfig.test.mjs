import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { pgConfig } from "../lib/pgconfig.js";

test("sslmode=require does not force certificate verification", () => {
  const cfg = pgConfig("postgres://u:p@dpg-abc.oregon-postgres.render.com/signalfolio?sslmode=require&channel_binding=require");
  assert.equal(cfg.ssl.rejectUnauthorized, false);
  assert.equal(cfg.enableChannelBinding, true);
  assert.doesNotMatch(cfg.connectionString, /sslmode=/);
  const client = new pg.Client(cfg);
  assert.equal(client.connectionParameters.ssl.rejectUnauthorized, false);
  assert.equal(client.enableChannelBinding, true);
});

test("a neon host still uses ssl when the url has no sslmode", () => {
  const cfg = pgConfig("postgres://u:p@ep-x.eu-central-1.aws.neon.tech/neondb");
  assert.equal(cfg.ssl.rejectUnauthorized, false);
  assert.equal(cfg.enableChannelBinding, true);
});

test("a local url without sslmode stays non-ssl", () => {
  const cfg = pgConfig("postgres://u:p@127.0.0.1:5432/signalfolio");
  assert.equal(cfg.ssl, undefined);
  assert.equal(cfg.enableChannelBinding, undefined);
});
