import { sql } from "./db.js";
import { getPriceHistory, getFundamentals, priceDrop, qualityChecks } from "./market.js";
import { t, fmt, checkName } from "./i18n.js";
import { sendMail, mailProvider, EmailNotConfigured } from "./mailer.js";
import { cleanPortfolio } from "./portfolio.js";
import { cikFor } from "./sec.js";
import { eventsForCiks } from "./filings.js";
import { getQuotes } from "./global.js";
import { journalReviewsEnabled, reviewsForJournal, reviewEmail } from "./journalreview.js";
import { redact } from "./redact.js";

export { EmailNotConfigured };
const APP_URL = () => process.env.PUBLIC_URL || "";

export async function getAlertSettings(userId) {
  await sql(
    `insert into alert_settings (user_id, email)
     select id, email from users where id = $1
     on conflict (user_id) do nothing`,
    [userId],
  );
  return (await sql("select * from alert_settings where user_id = $1", [userId]))[0];
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function buildEmail({ lang, mode, ticker, company, drop, quality, settings, test }) {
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
    .map((c) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #e2e2e7">${esc(checkName(lang, c.name))}</td><td class="${c.pass ? "sf-pass" : c.pass === false ? "sf-fail" : "sf-muted"}" style="padding:6px 8px;border-bottom:1px solid #e2e2e7;font-weight:600;color:${c.pass ? "#047857" : c.pass === false ? "#be123c" : "#62626c"}">${esc(status(c))}</td><td class="sf-muted" style="padding:6px 8px;border-bottom:1px solid #e2e2e7;color:#50505a;font-family:monospace;font-size:12px">${esc(c.detail)}</td></tr>`)
    .join("");
  const link = APP_URL() ? `<p><a class="sf-btn" href="${esc(APP_URL())}/app" style="display:inline-block;background:#1d1d21;color:#fbfbfc;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">${esc(t(lang, "openDashboard"))}</a></p>` : "";
  const html = `<div class="sf-mail" style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#1d1d21">
    <p style="font-weight:700;font-size:15px">SignalFolio</p>
    <h1 style="font-size:20px;margin:8px 0">${esc(heading)}</h1>
    <p style="font-size:14px;line-height:1.5">${esc(intro)}</p>
    ${priceLine ? `<p style="font-size:14px;font-family:monospace">${esc(priceLine)}</p>` : ""}
    <h2 class="sf-muted" style="font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#62626c">${esc(t(lang, "emailChecks"))}</h2>
    <table style="border-collapse:collapse;width:100%;font-size:13px">${rows}</table>
    <p style="font-size:14px;font-weight:600">${esc(verdict)}</p>
    ${link}
    <p class="sf-muted" style="font-size:11px;color:#62626c;line-height:1.5">${esc(t(lang, "emailFooter"))}</p>
  </div>`;
  const text = [heading, "", intro, priceLine, "", t(lang, "emailChecks"),
    ...quality.checks.map((c) => `- ${checkName(lang, c.name)}: ${status(c)} (${c.detail})`), "", verdict, "", t(lang, "emailFooter")]
    .filter((l) => l !== null).join("\n");
  return { subject, html, text };
}

export function watchAlertCopy({ mode, lang, ticker, price, buyBelow }) {
  if (mode === "usd") {
    const vars = { ticker, price: fmt.usd(lang, price), below: fmt.usd(lang, buyBelow) };
    return {
      subject: t(lang, "emailWatchSubject", vars),
      heading: t(lang, "emailWatchHeading", vars),
      body: t(lang, "emailWatchBody", vars),
    };
  }
  const vars = { ticker };
  return {
    subject: t(lang, "emailWatchSubjectPrivate", vars),
    heading: t(lang, "emailWatchHeading", vars),
    body: t(lang, "emailWatchBodyPrivate", vars),
  };
}

async function userContext(userId) {
  const user = (await sql("select id, email, display_mode, language from users where id = $1", [userId]))[0];
  const portfolio = cleanPortfolio((await sql("select data from portfolios where user_id = $1", [userId]))[0]?.data ?? {});
  return {
    user,
    portfolio,
    holdings: Array.isArray(portfolio.holdings) ? portfolio.holdings : [],
    watchlist: Array.isArray(portfolio.watchlist) ? portfolio.watchlist : [],
    journal: Array.isArray(portfolio.decisionJournal) ? portfolio.decisionJournal : [],
  };
}

async function mailOnce({ userId, settings, dedupeKey, ticker, lang, subject, html, text }) {
  const inserted = await sql(
    `insert into alert_events (user_id, ticker, dedupe_key, status, detail) values ($1, $2, $3, 'pending', $4)
     on conflict (dedupe_key) do nothing returning id`,
    [userId, ticker, dedupeKey, JSON.stringify({ kind: "extended" })],
  );
  if (!inserted[0]) return false;
  try {
    await sendMail({ to: settings.email, subject, html, text });
    await sql("update alert_events set status = 'sent' where id = $1", [inserted[0].id]);
    return true;
  } catch (error) {
    await sql("update alert_events set status = 'failed', error = $2 where id = $1", [inserted[0].id, redact(error.message).slice(0, 300)]);
    await sql("update alert_events set dedupe_key = dedupe_key || ':failed:' || id where id = $1", [inserted[0].id]);
    if (error instanceof EmailNotConfigured) throw error;
    throw error;
  }
}

function extendedMail({ lang, heading, body, linkLabel }) {
  const link = APP_URL() ? `<p><a class="sf-btn" href="${esc(APP_URL())}/app" style="display:inline-block;background:#1d1d21;color:#fbfbfc;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">${esc(linkLabel ?? t(lang, "openDashboard"))}</a></p>` : "";
  const html = `<div class="sf-mail" style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#1d1d21">
    <p style="font-weight:700;font-size:15px">SignalFolio</p>
    <h1 style="font-size:20px;margin:8px 0">${esc(heading)}</h1>
    <div style="font-size:14px;line-height:1.5">${body}</div>
    ${link}
    <p class="sf-muted" style="font-size:11px;color:#62626c;line-height:1.5">${esc(t(lang, "emailFooter"))}</p>
  </div>`;
  return { html, text: `${heading}\n\n${body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}\n\n${t(lang, "emailFooter")}` };
}

async function emailJournalReviews(userId, settings, journal, lang) {
  const today = new Date().toISOString().slice(0, 10);
  const pack = await reviewsForJournal(journal, { today, lang });
  const byId = new Map(pack.entries.map((entry) => [entry.id, entry]));
  const ready = [];
  for (const entry of journal) {
    if (!entry?.id || !entry?.ticker) continue;
    for (const review of byId.get(entry.id)?.reviews ?? []) {
      if (review.ready) ready.push({ entry, review });
    }
  }
  const batch = ready.slice(0, 20);
  if (!batch.length) return false;
  const claimed = [];
  for (const item of batch) {
    const dedupeKey = `journalrev:${userId}:${item.entry.id}:${item.review.months}`;
    const inserted = await sql(
      `insert into alert_events (user_id, ticker, dedupe_key, status, detail) values ($1, $2, $3, 'pending', $4)
       on conflict (dedupe_key) do nothing returning id`,
      [userId, item.entry.ticker, dedupeKey, JSON.stringify({
        kind: "journal-review",
        months: item.review.months,
        from: item.review.from,
        to: item.review.to,
        holdingPct: item.review.holdingPct,
        benchmarkPct: item.review.benchmarkPct,
        decisionPct: item.review.decisionPct,
        didNothingPct: item.review.didNothingPct,
        benchmark: item.review.benchmark,
      })],
    );
    if (inserted[0]) claimed.push({ ...item, id: inserted[0].id });
  }
  if (!claimed.length) return false;
  const mailCopy = reviewEmail(claimed.map(({ entry, review }) => ({ ticker: entry.ticker, action: entry.action, review })), lang);
  const body = mailCopy.blocks.map((block) => `<h2 style="font-size:15px;margin:16px 0 6px">${esc(block.heading)}</h2><p>${esc(block.body)}</p>`).join("");
  const ids = claimed.map((item) => item.id);
  try {
    const wrapped = extendedMail({ lang, heading: mailCopy.heading, body });
    await sendMail({ to: settings.email, subject: mailCopy.subject, ...wrapped });
    await sql("update alert_events set status = 'sent' where id = any($1::int[])", [ids]);
    return true;
  } catch (error) {
    const message = redact(error.message ?? error).slice(0, 300);
    for (const id of ids) {
      await sql("update alert_events set status = 'failed', error = $2, dedupe_key = dedupe_key || ':failed:' || id where id = $1", [id, message]);
    }
    throw error;
  }
}

async function evaluateExtended(userId, settings, ctx, summary) {
  const { user, portfolio, watchlist, journal } = ctx;
  if (!settings.email || !mailProvider()) return;
  const priceAlerts = Boolean(settings.enabled);
  if (!priceAlerts && !journalReviewsEnabled(settings)) return;
  const lang = user.language;
  const ciks = [];
  const tickers = new Set();
  for (const h of ctx.holdings) { tickers.add(h.ticker); const id = await cikFor(h.ticker).catch(() => null); if (id) ciks.push(id.cik); }
  for (const w of watchlist) { tickers.add(w.ticker); const id = await cikFor(w.ticker).catch(() => null); if (id) ciks.push(id.cik); }
  const uniqueCiks = [...new Set(ciks)];

  if (priceAlerts && settings.urgent_enabled !== false && uniqueCiks.length) {
    const dayAgo = Date.now() - 86400000;
    const last = settings.last_urgent_at ? new Date(settings.last_urgent_at).getTime() : 0;
    if (last < dayAgo) {
      const events = (await eventsForCiks(uniqueCiks, { days: 21 })).filter((e) => e.severity === "red").slice(0, 3);
      if (events.length) {
        const ev = events[0];
        const ticker = [...tickers][0] ?? "SEC";
        const summaryText = (ev.summary?.[lang] ?? ev.summary?.en ?? []).map((x) => x.text).join(" ");
        const body = `<p>${esc(summaryText || ev.kind)}</p><p class="sf-muted" style="color:#62626c;font-size:12px">${esc(ev.form)} · ${esc(ev.filed)}</p>`;
        const mail = extendedMail({ lang, heading: t(lang, "emailUrgentHeading"), body });
        const sent = await mailOnce({ userId, settings, dedupeKey: `urgent:${userId}:${ev.accession}:${ev.kind}:${ev.key}`, ticker, lang, subject: t(lang, "emailUrgentSubject"), ...mail });
        if (sent) {
          await sql("update alert_settings set last_urgent_at = now() where user_id = $1", [userId]);
          summary.sent += 1;
        }
      }
    }
  }

  if (priceAlerts && watchlist.length) {
    const quotes = await getQuotes(watchlist.map((w) => w.ticker)).catch(() => ({}));
    for (const w of watchlist) {
      if (!w.buyBelow) continue;
      const q = quotes[w.ticker];
      const price = q?.price;
      if (!(price > 0) || price > w.buyBelow) continue;
      const dedupeKey = `watch:${userId}:${w.ticker}:${w.buyBelow}:${Math.floor(Date.now() / 86400000)}`;
      const copy = watchAlertCopy({ mode: user.display_mode, lang, ticker: w.ticker, price, buyBelow: w.buyBelow });
      const body = `<p>${esc(copy.body)}</p>`;
      const mail = extendedMail({ lang, heading: copy.heading, body });
      const sent = await mailOnce({ userId, settings, dedupeKey, ticker: w.ticker, lang, subject: copy.subject, ...mail });
      if (sent) summary.sent += 1;
    }
  }

  if (journalReviewsEnabled(settings)) {
    try {
      const sent = await emailJournalReviews(userId, settings, journal, lang);
      if (sent) summary.sent += 1;
    } catch (error) {
      if (error instanceof EmailNotConfigured) throw error;
      summary.errors.push(`journal: ${redact(error.message)}`);
    }
  }

  const weekMs = 7 * 86400000;
  const lastDigest = settings.last_digest_at ? new Date(settings.last_digest_at).getTime() : 0;
  if (priceAlerts && settings.digest_enabled !== false && uniqueCiks.length && Date.now() - lastDigest > weekMs) {
    const events = (await eventsForCiks(uniqueCiks, { days: 14 })).slice(0, 8);
    if (events.length) {
      const rows = events.map((e) => {
        const txt = (e.summary?.[lang] ?? e.summary?.en ?? []).map((x) => x.text).join(" ") || e.kind;
        return `<li style="margin-bottom:10px"><strong>${esc(e.form)}</strong> (${esc(e.filed)}) — ${esc(txt.slice(0, 240))}</li>`;
      }).join("");
      const body = `<ul style="padding-left:18px;margin:0">${rows}</ul>`;
      const mail = extendedMail({ lang, heading: t(lang, "emailDigestHeading"), body });
      const dedupeKey = `digest:${userId}:${new Date().toISOString().slice(0, 10)}`;
      const sent = await mailOnce({ userId, settings, dedupeKey, ticker: "DIGEST", lang, subject: t(lang, "emailDigestSubject"), ...mail });
      if (sent) {
        await sql("update alert_settings set last_digest_at = now() where user_id = $1", [userId]);
        summary.sent += 1;
      }
    }
  }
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
  const ctx = await userContext(userId);
  const { user, holdings } = ctx;
  const canSend = Boolean(mailProvider());
  const summary = { checked: 0, sent: 0, skipped: 0, errors: [], wouldAlert: [], emailConfigured: canSend };
  const priceAlerts = Boolean(settings.enabled) || force;
  const journalMail = journalReviewsEnabled(settings);
  if (!user || !settings.email || (!priceAlerts && !journalMail)) return summary;
  if (priceAlerts) {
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
      if (!canSend) {
        summary.wouldAlert.push(holding.ticker);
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
        await sendMail({ to: settings.email, ...mail });
        await sql("update alert_events set status = 'sent' where id = $1", [inserted[0].id]);
        summary.sent += 1;
      } catch (error) {
        await sql("update alert_events set status = 'failed', error = $2 where id = $1", [inserted[0].id, redact(error.message).slice(0, 300)]);
        // Let the next run retry delivery instead of suppressing it forever.
        await sql("update alert_events set dedupe_key = dedupe_key || ':failed:' || id where id = $1", [inserted[0].id]);
        summary.errors.push(`${holding.ticker}: ${redact(error.message)}`);
        if (error instanceof EmailNotConfigured) throw error;
      }
    } catch (error) {
      if (error instanceof EmailNotConfigured) throw error;
      summary.errors.push(`${holding.ticker}: ${redact(error.message)}`);
    }
  }
  }
  if (canSend) {
    try {
      await evaluateExtended(userId, settings, ctx, summary);
    } catch (error) {
      if (error instanceof EmailNotConfigured) throw error;
      summary.errors.push(`extended: ${redact(error.message)}`);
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
    const id = await sendMail({ to: settings.email || user.email, ...mail });
    await sql(
      "insert into alert_events (user_id, ticker, dedupe_key, status, detail) values ($1, $2, $3, 'test', $4)",
      [userId, holding.ticker, `test:${userId}:${Date.now()}`, JSON.stringify({ providerId: id, dropPct: drop.dropFromPeakPct, asOf: drop.asOf })],
    );
    return { to: settings.email || user.email };
  } catch (error) {
    if (!(error instanceof EmailNotConfigured)) {
      await sql(
        "insert into alert_events (user_id, ticker, dedupe_key, status, error) values ($1, $2, $3, 'failed', $4)",
        [userId, holding.ticker, `test:${userId}:${Date.now()}`, redact(error.message).slice(0, 300)],
      );
    }
    throw error;
  }
}

export async function runAllAlerts() {
  if (!mailProvider()) return 0;
  const users = await sql(
    "select s.user_id from alert_settings s join users u on u.id = s.user_id where (s.enabled or s.journal_reviews) and s.email is not null and u.email_verified",
  );
  for (const { user_id } of users) {
    await evaluateUser(user_id).catch((e) => console.error(`alerts: user ${user_id}: ${redact(e.message)}`));
  }
  return users.length;
}

export function startScheduler() {
  const tick = async () => {
    const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
    const weekday = ny.getDay() >= 1 && ny.getDay() <= 5;
    if (!weekday) return;
    const n = await runAllAlerts().catch((e) => console.error("alerts: run failed", redact(e.message)));
    console.log(`alerts: evaluated ${n ?? 0} user(s) at ${new Date().toISOString()}`);
  };
  setTimeout(tick, 15000);
  return setInterval(tick, 30 * 60 * 1000);
}
