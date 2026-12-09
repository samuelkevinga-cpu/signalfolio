import { sql } from "./db.js";
import { getPriceHistory, getFundamentals, priceDrop, qualityChecks } from "./market.js";
import { t, fmt, checkName } from "./i18n.js";

const FROM = process.env.ALERT_FROM_EMAIL || "SignalFolio Alerts <onboarding@resend.dev>";
const APP_URL = () => process.env.PUBLIC_URL || "";

export class EmailNotConfigured extends Error {}

export async function getAlertSettings(userId) {
  await sql(
    `insert into alert_settings (user_id, email)
     select id, email from users where id = $1
     on conflict (user_id) do nothing`,
    [userId],
  );
  return (await sql("select * from alert_settings where user_id = $1", [userId]))[0];
}

async function sendEmail(settings, { to, subject, html, text }) {
  const key = settings.resend_api_key || process.env.RESEND_API_KEY;
  if (!key) throw new EmailNotConfigured("No email provider key");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message || `Resend responded ${res.status}`);
  return body.id;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function buildEmail({ lang, mode, ticker, company, drop, quality, settings, test }) {
  const vars = {
    ticker,
    company: company || ticker,
    drop: test ? fmt.pct(lang, drop.dropFromPeakPct) : fmt.pct(lang, Math.abs(drop.dropFromPeakPct)).replace(/^\+/, ""),
    days: settings.window_days,
    date: fmt.date(lang, drop.asOf),
    threshold: fmt.pct(lang, -Number(settings.drop_pct)),
  };
  const subject = t(lang, test ? "emailTestSubject" : "emailSubject", vars);
  const heading = t(lang, test ? "emailTestHeading" : "emailHeading", vars);
  const intro = t(lang, test ? "emailTestIntro" : "emailIntro", vars);
  const priceLine = mode === "usd" ? t(lang, "emailPrice", { price: fmt.usd(lang, drop.last), peak: fmt.usd(lang, drop.peak) }) : null;
  const status = (c) => (c.pass === true ? t(lang, "emailPass") : c.pass === false ? t(lang, "emailFail") : t(lang, "emailUnknown"));
  const verdict = quality.solid ? t(lang, "emailVerdictSolid") : t(lang, "emailVerdictNot");
  const rows = quality.checks
    .map((c) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(checkName(lang, c.name))}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;font-weight:600;color:${c.pass ? "#047857" : c.pass === false ? "#be123c" : "#71717a"}">${esc(status(c))}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;color:#52525b;font-family:monospace;font-size:12px">${esc(c.detail)}</td></tr>`)
    .join("");
  const link = APP_URL() ? `<p><a href="${esc(APP_URL())}/app" style="display:inline-block;background:#18181b;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">${esc(t(lang, "openDashboard"))}</a></p>` : "";
  const html = `<div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#18181b">
    <p style="font-weight:700;font-size:15px">SignalFolio</p>
    <h1 style="font-size:20px;margin:8px 0">${esc(heading)}</h1>
    <p style="font-size:14px;line-height:1.5">${esc(intro)}</p>
    ${priceLine ? `<p style="font-size:14px;font-family:monospace">${esc(priceLine)}</p>` : ""}
    <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#71717a">${esc(t(lang, "emailChecks"))}</h2>
    <table style="border-collapse:collapse;width:100%;font-size:13px">${rows}</table>
    <p style="font-size:14px;font-weight:600">${esc(verdict)}</p>
    ${link}
    <p style="font-size:11px;color:#a1a1aa;line-height:1.5">${esc(t(lang, "emailFooter"))}</p>
  </div>`;
  const text = [heading, "", intro, priceLine, "", t(lang, "emailChecks"),
    ...quality.checks.map((c) => `- ${checkName(lang, c.name)}: ${status(c)} (${c.detail})`), "", verdict, "", t(lang, "emailFooter")]
    .filter((l) => l !== null).join("\n");
  return { subject, html, text };
}

async function userContext(userId) {
  const user = (await sql("select id, email, display_mode, language from users where id = $1", [userId]))[0];
  const portfolio = (await sql("select data from portfolios where user_id = $1", [userId]))[0]?.data ?? {};
  return { user, holdings: Array.isArray(portfolio.holdings) ? portfolio.holdings : [] };
}

async function evaluateHolding(holding, settings) {
  const history = await getPriceHistory(holding.ticker);
  const drop = priceDrop(history, Number(settings.window_days));
  const fundamentals = await getFundamentals(holding.ticker).catch((e) => ({ available: false, reason: e.message }));
  const quality = qualityChecks(fundamentals, holding, settings);
  return { drop, fundamentals, quality };
}

export async function evaluateUser(userId, { force = false } = {}) {
  const settings = await getAlertSettings(userId);
  const { user, holdings } = await userContext(userId);
  const summary = { checked: 0, sent: 0, skipped: 0, errors: [] };
  if (!user || (!settings.enabled && !force) || !settings.email) return summary;
  for (const holding of holdings) {
    if (!holding?.ticker) continue;
    summary.checked += 1;
    try {
      const { drop, fundamentals, quality } = await evaluateHolding(holding, settings);
      const triggered = drop && drop.dropFromPeakPct <= -Number(settings.drop_pct) && quality.solid;
      if (!triggered) {
        summary.skipped += 1;
        continue;
      }
      const dedupeKey = `${userId}:${holding.ticker}:${drop.asOf}:${settings.drop_pct}:${settings.window_days}`;
      const inserted = await sql(
        `insert into alert_events (user_id, ticker, dedupe_key, status, detail) values ($1, $2, $3, 'pending', $4)
         on conflict (dedupe_key) do nothing returning id`,
        [userId, holding.ticker, dedupeKey, JSON.stringify({ dropPct: drop.dropFromPeakPct, asOf: drop.asOf, checks: quality.checks })],
      );
      if (!inserted[0]) {
        summary.skipped += 1;
        continue;
      }
      try {
        const mail = buildEmail({ lang: user.language, mode: user.display_mode, ticker: holding.ticker, company: fundamentals.company, drop, quality, settings });
        await sendEmail(settings, { to: settings.email, ...mail });
        await sql("update alert_events set status = 'sent' where id = $1", [inserted[0].id]);
        summary.sent += 1;
      } catch (error) {
        await sql("update alert_events set status = 'failed', error = $2 where id = $1", [inserted[0].id, error.message.slice(0, 300)]);
        // Let the next run retry delivery instead of suppressing it forever.
        await sql("update alert_events set dedupe_key = dedupe_key || ':failed:' || id where id = $1", [inserted[0].id]);
        summary.errors.push(`${holding.ticker}: ${error.message}`);
        if (error instanceof EmailNotConfigured) throw error;
      }
    } catch (error) {
      if (error instanceof EmailNotConfigured) throw error;
      summary.errors.push(`${holding.ticker}: ${error.message}`);
    }
  }
  return summary;
}

export async function sendTestAlert(userId) {
  const settings = await getAlertSettings(userId);
  const { user, holdings } = await userContext(userId);
  const holding = holdings[0] ?? { ticker: "MSFT" };
  const { drop, fundamentals, quality } = await evaluateHolding(holding, settings);
  const mail = buildEmail({ lang: user.language, mode: user.display_mode, ticker: holding.ticker, company: fundamentals.company, drop, quality, settings, test: true });
  try {
    const id = await sendEmail(settings, { to: settings.email || user.email, ...mail });
    await sql(
      "insert into alert_events (user_id, ticker, dedupe_key, status, detail) values ($1, $2, $3, 'test', $4)",
      [userId, holding.ticker, `test:${userId}:${Date.now()}`, JSON.stringify({ providerId: id, dropPct: drop.dropFromPeakPct, asOf: drop.asOf })],
    );
    return { to: settings.email || user.email };
  } catch (error) {
    if (!(error instanceof EmailNotConfigured)) {
      await sql(
        "insert into alert_events (user_id, ticker, dedupe_key, status, error) values ($1, $2, $3, 'failed', $4)",
        [userId, holding.ticker, `test:${userId}:${Date.now()}`, error.message.slice(0, 300)],
      );
    }
    throw error;
  }
}

export async function runAllAlerts() {
  const users = await sql(
    "select s.user_id from alert_settings s where s.enabled and s.email is not null and (s.resend_api_key is not null or $1::boolean)",
    [Boolean(process.env.RESEND_API_KEY)],
  );
  for (const { user_id } of users) {
    await evaluateUser(user_id).catch((e) => console.error(`alerts: user ${user_id}: ${e.message}`));
  }
  return users.length;
}

export function startScheduler() {
  const tick = async () => {
    const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
    const weekday = ny.getDay() >= 1 && ny.getDay() <= 5;
    if (!weekday) return;
    const n = await runAllAlerts().catch((e) => console.error("alerts: run failed", e.message));
    console.log(`alerts: evaluated ${n ?? 0} user(s) at ${new Date().toISOString()}`);
  };
  setTimeout(tick, 15000);
  return setInterval(tick, 30 * 60 * 1000);
}
