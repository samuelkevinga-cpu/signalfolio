// One shared gate for every request to sec.gov. SEC allows 10 requests per second per client and
// asks for a descriptive User-Agent; we stay at 5 per second and back off for 10 minutes when
// SEC answers 403 or 429 (its signal that we went too fast or were not identified).
import { secTickerMap } from "./market.js";

export const SEC_UA = process.env.SEC_USER_AGENT || "SignalFolio portfolio-alerts admin@signalfolio.app";
const RATE = 5;
const BACKOFF_MS = 10 * 60 * 1000;

let nextSlot = 0;
let blockedUntil = 0;

export class SecBackoff extends Error {
  constructor(until) {
    super(`SEC asked us to slow down; paused until ${new Date(until).toISOString()}`);
    this.until = until;
  }
}

async function slot() {
  if (Date.now() < blockedUntil) throw new SecBackoff(blockedUntil);
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + 1000 / RATE;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

export async function secFetch(url, { accept = "application/json", timeout = 20000 } = {}) {
  await slot();
  const res = await fetch(url, { headers: { "user-agent": SEC_UA, accept, "accept-encoding": "gzip, deflate" }, signal: AbortSignal.timeout(timeout) });
  if (res.status === 403 || res.status === 429) {
    blockedUntil = Date.now() + BACKOFF_MS;
    throw new SecBackoff(blockedUntil);
  }
  if (!res.ok) {
    const err = new Error(`sec.gov responded ${res.status} for ${new URL(url).pathname}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

export const secJson = async (url) => (await secFetch(url)).json();
export const secText = async (url, opts) => (await secFetch(url, { accept: "text/html,text/plain,*/*", ...opts })).text();

export function secPaused() {
  return Date.now() < blockedUntil ? new Date(blockedUntil).toISOString() : null;
}

export function resetSecLimiter() {
  nextSlot = 0;
  blockedUntil = 0;
}

const SUFFIX = /\.[A-Z]{1,4}$/;
export async function cikFor(ticker) {
  const t = String(ticker ?? "").toUpperCase();
  if (!t || (SUFFIX.test(t) && !/^[A-Z]+\.[AB]$/.test(t))) return null;
  const map = await secTickerMap().catch(() => null);
  const entry = map?.[t.replace(/\./g, "-")] ?? map?.[t];
  return entry ? { cik: Number(entry.cik), title: entry.title } : null;
}

export const padCik = (cik) => String(cik).padStart(10, "0");
