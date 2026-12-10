import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "./db.js";

const scryptAsync = promisify(scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const SESSION_DAYS = 30;
export const SESSION_COOKIE = "sf_session";

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, n, r, p, saltB64, keyB64] = String(stored).split("$");
  if (scheme !== "scrypt") return false;
  const expected = Buffer.from(keyB64, "base64");
  const key = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p),
  });
  return timingSafeEqual(key, expected);
}

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  await sql(
    "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + ($3 || ' days')::interval)",
    [sha256(token), userId, String(SESSION_DAYS)],
  );
  return { token, maxAge: SESSION_DAYS * 86400 };
}

export async function userForToken(token) {
  if (!token) return null;
  const rows = await sql(
    `select u.id, u.email, u.display_mode, u.onboarded, u.language, u.email_verified, u.theme
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  );
  return rows[0] ?? null;
}

export async function destroySession(token) {
  if (token) await sql("delete from sessions where token_hash = $1", [sha256(token)]);
}

export function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

const attempts = new Map();
export function rateLimited(key, limit = 10, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  if (attempts.size > 5000) {
    for (const [stored, entry] of attempts) if (now - entry.start > entry.windowMs) attempts.delete(stored);
  }
  const entry = attempts.get(key);
  if (!entry || now - entry.start > windowMs) {
    attempts.set(key, { start: now, count: 1, windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

// Prefer the address Cloudflare sets. Otherwise use the hop our own proxy added,
// not a client-supplied address at the front of X-Forwarded-For.
export function clientIp(req) {
  const cf = String(req.headers?.["cf-connecting-ip"] ?? "").trim();
  if (/^[0-9a-fA-F:.]+$/.test(cf)) return cf.slice(0, 64);
  const forwarded = String(req.headers?.["x-forwarded-for"] ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => /^[0-9a-fA-F:.]+$/.test(part));
  return (forwarded.at(-1) || String(req.socket?.remoteAddress ?? "")).slice(0, 64);
}
