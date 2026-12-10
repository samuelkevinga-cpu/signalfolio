import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { sql } from "./db.js";
import { sendMail, mailProvider } from "./mailer.js";
import { t } from "./i18n.js";

const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_SENDS_PER_HOUR = 5;

let pepperPromise;
async function pepper() {
  if (process.env.CODE_PEPPER) return process.env.CODE_PEPPER;
  pepperPromise ??= (async () => {
    await sql("insert into app_config (key, value) values ('code_pepper', $1) on conflict (key) do nothing", [randomBytes(32).toString("hex")]);
    return (await sql("select value from app_config where key = 'code_pepper'"))[0].value;
  })();
  return pepperPromise;
}

const hashCode = async (userId, code) => createHmac("sha256", await pepper()).update(`${userId}:${code}`).digest("hex");

// Without a configured mail provider the code cannot be delivered, so the
// sign-up flow shows it on screen instead (clearly labeled) until one is set.
export function previewMode() {
  return !mailProvider() && process.env.EMAIL_PREVIEW_CODES !== "0";
}

export async function issueCode(user, { force = false } = {}) {
  const existing = (await sql("select *, extract(epoch from now() - sent_at) as age, extract(epoch from now() - window_start) as window_age from email_codes where user_id = $1", [user.id]))[0];
  if (existing && !force) {
    if (Number(existing.age) < RESEND_COOLDOWN_SECONDS) {
      return { ok: false, error: "cooldown", retryAfter: Math.ceil(RESEND_COOLDOWN_SECONDS - Number(existing.age)) };
    }
    if (Number(existing.window_age) < 3600 && existing.sends_in_window >= MAX_SENDS_PER_HOUR) {
      return { ok: false, error: "too_many", retryAfter: Math.ceil(3600 - Number(existing.window_age)) };
    }
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = await hashCode(user.id, code);
  await sql(
    `insert into email_codes (user_id, code_hash, expires_at, attempts, sent_at, window_start, sends_in_window)
     values ($1, $2, now() + interval '${CODE_TTL_MINUTES} minutes', 0, now(), now(), 1)
     on conflict (user_id) do update set
       code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now(),
       window_start = case when email_codes.window_start < now() - interval '1 hour' then now() else email_codes.window_start end,
       sends_in_window = case when email_codes.window_start < now() - interval '1 hour' then 1 else email_codes.sends_in_window + 1 end`,
    [user.id, codeHash],
  );
  if (previewMode()) return { ok: true, delivered: false, previewCode: code };
  const lang = user.language;
  const vars = { code, minutes: CODE_TTL_MINUTES };
  await sendMail({
    to: user.email,
    subject: t(lang, "codeEmailSubject", vars),
    text: `${t(lang, "codeEmailIntro", vars)}\n\n${code}\n\n${t(lang, "codeEmailExpiry", vars)}\n${t(lang, "codeEmailIgnore")}`,
    html: `<div class="sf-mail" style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:480px;margin:auto;color:#1d1d21">
      <p style="font-weight:700;font-size:15px">SignalFolio</p>
      <p style="font-size:14px">${t(lang, "codeEmailIntro", vars)}</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:8px;font-family:monospace;margin:16px 0">${code}</p>
      <p class="sf-muted" style="font-size:13px;color:#50505a">${t(lang, "codeEmailExpiry", vars)}</p>
      <p class="sf-muted" style="font-size:12px;color:#62626c">${t(lang, "codeEmailIgnore")}</p></div>`,
  });
  return { ok: true, delivered: true };
}

export async function verifyCode(userId, code) {
  const row = (await sql("select code_hash, attempts, expires_at > now() as live from email_codes where user_id = $1", [userId]))[0];
  if (!row) return { ok: false, error: "no_code" };
  if (!row.live) return { ok: false, error: "expired" };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: "too_many_attempts" };
  await sql("update email_codes set attempts = attempts + 1 where user_id = $1", [userId]);
  const expected = Buffer.from(row.code_hash, "hex");
  const actual = Buffer.from(await hashCode(userId, String(code ?? "").replace(/\D/g, "")), "hex");
  if (!timingSafeEqual(expected, actual)) {
    const left = MAX_ATTEMPTS - row.attempts - 1;
    return { ok: false, error: left > 0 ? "wrong_code" : "too_many_attempts", attemptsLeft: left };
  }
  await sql("update users set email_verified = true where id = $1", [userId]);
  await sql("delete from email_codes where user_id = $1", [userId]);
  return { ok: true };
}

export async function hasLiveCode(userId) {
  return (await sql("select 1 from email_codes where user_id = $1 and expires_at > now() and attempts < $2", [userId, MAX_ATTEMPTS])).length > 0;
}

export const CODE_RULES = { CODE_TTL_MINUTES, RESEND_COOLDOWN_SECONDS };
