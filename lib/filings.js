// Narrative-change pipeline for companies someone holds or watches (SEC filers only).
//
//   poll()     reads EDGAR's "latest filings" feeds (one request per form type) and, for tracked
//              companies that just filed, refreshes their submissions list and queues new filings.
//   sweep()    re-reads each tracked company's submissions list at most once a day (safety net
//              and first-time backfill of the latest 10-K / 10-Q and recent 8-Ks).
//   work()     processes queued filings one at a time within a time budget: 8-K item codes,
//              Risk Factors / management discussion comparison against the comparable earlier
//              filing, earnings-release tone, then AI or template summaries.
import { gzipSync, gunzipSync } from "node:zlib";
import { sql } from "./db.js";
import { cachedValue } from "./global.js";
import { secJson, secText, cikFor, padCik, SecBackoff, secPaused } from "./sec.js";
import { htmlToText, extractSection, formFamily, compareSections, sentences, toneOf, eightKItemText, ITEM_SEVERITY, ITEM_KEY, TONE_JUMP } from "./narrative.js";
import { summarize, templateSummary } from "./ai.js";

const DAY = 86400000;
const PERIODIC = /^(10-K|10-Q|20-F)$/;
const ANNUAL_KEEP = 2;
const QUARTER_KEEP = 6;
const SECTION_LABEL = { risk: "Risk Factors", mdna: "Management's discussion and analysis", release: "Earnings release" };
const iso = (d) => new Date(d).toISOString().slice(0, 10);

// ---------------------------------------------------------------- company info
export async function companyInfo(cik, maxAgeMs = 20 * 3600 * 1000) {
  return cachedValue(`secsub:v1:${cik}`, maxAgeMs, async () => {
    const j = await secJson(`https://data.sec.gov/submissions/CIK${padCik(cik)}.json`);
    const r = j.filings?.recent ?? {};
    const filings = [];
    for (let i = 0; i < (r.form?.length ?? 0) && filings.length < 250; i++) {
      const form = r.form[i];
      if (!/^(10-K|10-Q|20-F|40-F|8-K|6-K)$/.test(form)) continue;
      filings.push({ accession: r.accessionNumber[i], form, filed: r.filingDate[i], reportDate: r.reportDate[i] || null, items: String(r.items?.[i] ?? "").split(",").map((s) => s.trim()).filter(Boolean), doc: r.primaryDocument[i] });
    }
    return { cik, name: j.name, sic: j.sic ? Number(j.sic) : null, sicDescription: j.sicDescription ?? null, tickers: j.tickers ?? [], fiscalYearEnd: j.fiscalYearEnd ?? null, filings };
  });
}

const docUrl = (cik, f) => `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${f.accession.replace(/-/g, "")}/${f.doc}`;

// ---------------------------------------------------------------- tracked companies
export async function trackedTickers() {
  const rows = await sql("select data from portfolios");
  const set = new Set();
  for (const { data } of rows) {
    for (const h of data?.holdings ?? []) if (h?.ticker) set.add(String(h.ticker).toUpperCase());
    for (const w of data?.watchlist ?? []) if (w?.ticker) set.add(String(w.ticker).toUpperCase());
  }
  return [...set];
}

export async function trackedCiks() {
  const out = new Map();
  for (const t of await trackedTickers()) {
    const id = await cikFor(t).catch(() => null);
    if (id && !out.has(id.cik)) out.set(id.cik, t);
  }
  return out;
}

// ---------------------------------------------------------------- queue
function wanted(f, since) {
  if (f.filed < since) return false;
  if (PERIODIC.test(f.form)) return true;
  if (f.form === "8-K") return f.items.some((i) => ITEM_SEVERITY[i] || i === "2.02");
  return false;
}

export async function enqueueFor(cik, info) {
  const since = iso(Date.now() - 120 * DAY);
  const pick = info.filings.filter((f) => wanted(f, since));
  for (const form of ["10-K", "10-Q", "20-F"]) {
    const latest = info.filings.find((f) => f.form === form);
    if (latest && !pick.includes(latest) && latest.filed >= iso(Date.now() - 400 * DAY)) pick.push(latest);
  }
  let added = 0;
  for (const f of pick) {
    const rows = await sql(
      `insert into sec_jobs (accession, cik, form, filed, report_date, items, doc_url) values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (accession) do nothing returning accession`,
      [f.accession, cik, f.form, f.filed, f.reportDate, f.items, docUrl(cik, f)],
    );
    added += rows.length;
  }
  return added;
}

export function parseFeed(xml) {
  const out = [];
  for (const [, body] of String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const title = body.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    const m = title.match(/^(\S+)\s+-\s+.*\((\d{10})\)\s+\((\w+)\)/);
    const acc = body.match(/accession-number=([\d-]+)/)?.[1];
    if (m && acc) out.push({ form: m[1], cik: Number(m[2]), role: m[3], accession: acc });
  }
  return out;
}

export async function poll() {
  const tracked = await trackedCiks();
  if (!tracked.size) return { tracked: 0, matched: 0, queued: 0 };
  const hits = new Set();
  for (const [type, count] of [["8-K", 100], ["10-Q", 40], ["10-K", 40], ["20-F", 20]]) {
    const xml = await secText(`https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=${type}&company=&dateb=&owner=include&start=0&count=${count}&output=atom`);
    for (const e of parseFeed(xml)) if (tracked.has(e.cik)) hits.add(e.cik);
  }
  let queued = 0;
  for (const cik of hits) queued += await enqueueFor(cik, await companyInfo(cik, 60_000));
  return { tracked: tracked.size, matched: hits.size, queued };
}

export async function sweep({ maxCompanies = 40 } = {}) {
  const tracked = await trackedCiks();
  let queued = 0, checked = 0;
  for (const cik of tracked.keys()) {
    if (checked >= maxCompanies) break;
    const fresh = (await sql("select fetched_at from market_cache where cache_key = $1", [`secsub:v1:${cik}`]))[0];
    const hasJobs = (await sql("select 1 from sec_jobs where cik = $1 limit 1", [cik])).length > 0;
    if (hasJobs && fresh && Date.now() - new Date(fresh.fetched_at).getTime() < 20 * 3600 * 1000) continue;
    checked++;
    queued += await enqueueFor(cik, await companyInfo(cik, hasJobs ? 60_000 : 20 * 3600 * 1000));
  }
  return { tracked: tracked.size, checked, queued };
}

// ---------------------------------------------------------------- section storage
async function storeSection({ accession, section, cik, family, filed, reportDate, text }) {
  await sql(
    `insert into filing_sections (accession, section, cik, family, filed, report_date, words, body) values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (accession, section) do nothing`,
    [accession, section, cik, family, filed, reportDate, toneOf(text).words, gzipSync(Buffer.from(text, "utf8"))],
  );
  const keep = family === "10-Q" || family === "8-K" ? QUARTER_KEEP : ANNUAL_KEEP;
  await sql(
    `delete from filing_sections where cik = $1 and family = $2 and section = $3 and accession not in (
       select accession from filing_sections where cik = $1 and family = $2 and section = $3 order by report_date desc nulls last, filed desc limit $4)`,
    [cik, family, section, keep],
  );
}

const unzip = (b) => gunzipSync(Buffer.isBuffer(b) ? b : Buffer.from(b)).toString("utf8");

// Comparable earlier filing: prior annual report, or the quarterly report one year earlier.
function comparableWindow(family, reportDate) {
  const t = new Date(reportDate).getTime();
  if (family === "10-Q") return [iso(t - 410 * DAY), iso(t - 320 * DAY)];
  if (family === "8-K") return [iso(t - 200 * DAY), iso(t - 30 * DAY)];
  return [iso(t - 420 * DAY), iso(t - 300 * DAY)];
}

async function storedPrior(cik, family, section, reportDate) {
  const [from, to] = comparableWindow(family, reportDate);
  const row = (await sql(
    `select accession, filed, report_date, body from filing_sections where cik = $1 and family = $2 and section = $3 and report_date between $4 and $5 order by report_date desc limit 1`,
    [cik, family, section, from, to],
  ))[0];
  return row ? { accession: row.accession, filed: iso(row.filed), text: unzip(row.body) } : null;
}

async function fetchSections(url, family) {
  const text = htmlToText(await secText(url, { timeout: 60000 }));
  return { risk: extractSection(text, family, "risk"), mdna: extractSection(text, family, "mdna") };
}

async function priorFromSec(cik, family, job) {
  const info = await companyInfo(cik);
  const [from, to] = comparableWindow(family, job.report_date ?? job.filed);
  const f = info.filings.find((x) => formFamily(x.form) === family && x.accession !== job.accession && (x.reportDate ?? x.filed) >= from && (x.reportDate ?? x.filed) <= to);
  if (!f) return null;
  const s = await fetchSections(docUrl(cik, f), family);
  for (const section of ["risk", "mdna"]) {
    if (s[section]) await storeSection({ accession: f.accession, section, cik, family, filed: f.filed, reportDate: f.reportDate ?? f.filed, text: s[section] });
  }
  return { filing: f, sections: s };
}

// ---------------------------------------------------------------- events
async function addEvent(ev) {
  const summary = templateSummary(ev);
  const rows = await sql(
    `insert into narrative_events (cik, accession, form, filed, kind, key, severity, detail, url, summary, summary_provider)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'template') on conflict (accession, kind, key) do nothing returning id`,
    [ev.cik, ev.accession, ev.form, ev.filed, ev.kind, ev.key, ev.severity, JSON.stringify(ev.detail), ev.url, JSON.stringify(summary)],
  );
  return rows.length;
}

const fragment = (s) => (s ? `#:~:text=${encodeURIComponent(s.split(/\s+/).slice(0, 8).join(" "))}` : "");

async function processPeriodic(job) {
  const family = formFamily(job.form);
  const reportDate = iso(job.report_date ?? job.filed);
  const current = await fetchSections(job.doc_url, family);
  let events = 0;
  let bootstrapped = null;
  for (const section of ["risk", "mdna"]) {
    const text = current[section];
    if (!text) continue;
    let prior = await storedPrior(job.cik, family, section, reportDate);
    if (!prior) {
      bootstrapped ??= await priorFromSec(job.cik, family, job).catch((e) => { if (e instanceof SecBackoff) throw e; return { failed: e.message }; });
      if (bootstrapped?.sections?.[section]) prior = { accession: bootstrapped.filing.accession, filed: bootstrapped.filing.filed, text: bootstrapped.sections[section] };
    }
    await storeSection({ accession: job.accession, section, cik: job.cik, family, filed: iso(job.filed), reportDate, text });
    if (!prior) continue;
    const c = compareSections(prior.text, text);
    const detail = {
      section,
      sectionLabel: SECTION_LABEL[section],
      similarity: Number(c.similarity.toFixed(4)),
      level: c.level,
      tone: { prior: c.tone.prior, current: c.tone.current, negativeRise: c.tone.negativeRise, uncertainRise: c.tone.uncertainRise },
      added: c.added,
      removed: c.removed,
      addedCount: c.addedCount,
      removedCount: c.removedCount,
      priorAccession: prior.accession,
      priorFiled: prior.filed,
    };
    const url = job.doc_url + fragment(c.added[0]);
    if (c.level !== "same") {
      const severity = c.level === "rewrite" ? (section === "risk" ? "red" : "amber") : "info";
      events += await addEvent({ cik: job.cik, accession: job.accession, form: job.form, filed: iso(job.filed), kind: "rewrite", key: section, severity, detail, url });
    }
    if (c.toneJump && c.tone.current.words > 300) {
      events += await addEvent({ cik: job.cik, accession: job.accession, form: job.form, filed: iso(job.filed), kind: "tone", key: section, severity: "amber", detail, url });
    }
  }
  return events;
}

async function releaseText(job) {
  const base = job.doc_url.slice(0, job.doc_url.lastIndexOf("/") + 1);
  const index = await secJson(`${base}index.json`).catch(() => null);
  const ex = (index?.directory?.item ?? []).map((i) => i.name).find((n) => /ex-?99(\.|_)?0?1|ex99|exhibit99/i.test(n) && /\.html?$/i.test(n));
  return ex ? { url: base + ex, text: htmlToText(await secText(base + ex)) } : null;
}

async function processEightK(job) {
  let events = 0;
  const flagged = job.items.filter((i) => ITEM_SEVERITY[i]);
  let text = null;
  if (flagged.length) text = htmlToText(await secText(job.doc_url));
  for (const item of flagged) {
    const body = eightKItemText(text, item);
    events += await addEvent({
      cik: job.cik, accession: job.accession, form: job.form, filed: iso(job.filed), kind: "item", key: item, severity: ITEM_SEVERITY[item],
      detail: { item, itemKey: ITEM_KEY[item], excerpt: sentences(body).slice(0, 8) }, url: job.doc_url,
    });
  }
  if (job.items.includes("2.02")) {
    const rel = await releaseText(job);
    if (rel && toneOf(rel.text).words > 300) {
      const filed = iso(job.filed);
      const prior = await storedPrior(job.cik, "8-K", "release", filed);
      await storeSection({ accession: job.accession, section: "release", cik: job.cik, family: "8-K", filed, reportDate: filed, text: rel.text.slice(0, 200_000) });
      if (prior) {
        const t0 = toneOf(prior.text), t1 = toneOf(rel.text);
        const negativeRise = t0.negative > 0 ? (t1.negative - t0.negative) / t0.negative : 0;
        const uncertainRise = t0.uncertain > 0 ? (t1.uncertain - t0.uncertain) / t0.uncertain : 0;
        if (negativeRise >= TONE_JUMP || uncertainRise >= TONE_JUMP) {
          const neg = sentences(rel.text).map((s) => ({ s, n: toneOf(s).negative })).sort((a, b) => b.n - a.n).slice(0, 5).map((x) => x.s);
          events += await addEvent({
            cik: job.cik, accession: job.accession, form: job.form, filed, kind: "tone", key: "release", severity: "amber",
            detail: { section: "release", sectionLabel: SECTION_LABEL.release, tone: { prior: t0, current: t1, negativeRise, uncertainRise }, added: neg, addedCount: 0, removedCount: 0, priorAccession: prior.accession, priorFiled: prior.filed },
            url: rel.url + fragment(neg[0]),
          });
        }
      }
    }
  }
  return events;
}

export async function processJob(job) {
  if (job.form === "8-K") return processEightK(job);
  if (PERIODIC.test(job.form)) return processPeriodic(job);
  return 0;
}

async function summarizePending(deadline, log) {
  let done = 0;
  let provider = null;
  let model = null;
  let lastError = null;
  while (Date.now() < deadline) {
    const ev = (await sql(
      `select * from narrative_events where summary_provider = 'template' and summary_attempts < 3 and created_at > now() - interval '30 days'
       order by (severity = 'red') desc, filed desc limit 1`,
    ))[0];
    if (!ev) break;
    const info = await companyInfo(ev.cik, 7 * 86400000).catch(() => null);
    const d = ev.detail ?? {};
    const sources = ev.kind === "item" ? d.excerpt ?? [] : [...(d.added ?? []), ...(d.removed ?? []).slice(0, 3).map((s) => `(removed) ${s}`)];
    const out = await summarize({
      company: info?.name || info?.tickers?.[0] || `CIK ${ev.cik}`,
      form: ev.form,
      filed: iso(ev.filed),
      section: d.sectionLabel ?? null,
      kind: ev.kind === "item" ? `8-K item ${d.item}` : ev.kind === "tone" ? "more negative or uncertain wording" : `section rewrite (similarity ${d.similarity})`,
      sources,
      event: ev,
    }, { log });
    await sql(
      `update narrative_events set summary_attempts = summary_attempts + 1, summary = case when $2 <> 'template' then $3::jsonb else summary end,
         summary_provider = case when $2 <> 'template' then $2 else summary_provider end, summary_model = $4 where id = $1`,
      [ev.id, out.provider, JSON.stringify(out.summary), out.model ?? null],
    );
    if (out.provider === "template") {
      lastError = out.error || "template fallback";
      break;
    }
    provider = out.provider;
    model = out.model ?? null;
    done++;
  }
  return { done, provider, model, lastError };
}

let running = null;

export async function work({ budgetMs = 4 * 60 * 1000, log = (m) => console.log(`[filings] ${m}`) } = {}) {
  if (running) return running;
  running = (async () => {
    const deadline = Date.now() + budgetMs;
    let processed = 0, failed = 0, events = 0;
    try {
      while (Date.now() < deadline - 20_000) {
        const job = (await sql(
          `select * from sec_jobs where status = 'pending' or (status = 'error' and attempts < 3 and done_at < now() - interval '1 hour')
           order by (form = '8-K') desc, filed desc limit 1`,
        ))[0];
        if (!job) break;
        try {
          const n = await processJob(job);
          events += n;
          processed++;
          await sql("update sec_jobs set status = 'done', attempts = attempts + 1, error = null, done_at = now() where accession = $1", [job.accession]);
        } catch (err) {
          if (err instanceof SecBackoff) { log(err.message); break; }
          failed++;
          log(`${job.form} ${job.accession} failed: ${err.message}`);
          await sql("update sec_jobs set status = 'error', attempts = attempts + 1, error = $2, done_at = now() where accession = $1", [job.accession, err.message.slice(0, 300)]);
        }
      }
      const summary = await summarizePending(deadline, log);
      return {
        processed, failed, events,
        summarized: summary.done,
        summaryProvider: summary.provider,
        summaryModel: summary.model,
        ...(summary.lastError ? { summaryError: summary.lastError } : {}),
      };
    } finally {
      running = null;
    }
  })();
  return running;
}

export function workRunning() {
  return Boolean(running);
}

export async function queueStats() {
  const rows = await sql("select status, count(*)::int as n from sec_jobs group by status");
  const ev = (await sql("select count(*)::int as n, count(*) filter (where summary_provider <> 'template')::int as ai from narrative_events"))[0];
  return { jobs: Object.fromEntries(rows.map((r) => [r.status, r.n])), events: ev?.n ?? 0, aiSummaries: ev?.ai ?? 0, secPausedUntil: secPaused() };
}

export async function eventsForCiks(ciks, { days = 180 } = {}) {
  if (!ciks.length) return [];
  return sql(
    `select id, cik, accession, form, filed, kind, key, severity, detail, url, summary, summary_provider, summary_model from narrative_events
     where cik = any($1) and filed >= current_date - $2::int order by filed desc, id desc limit 200`,
    [ciks, days],
  );
}

export async function runFilings({ budgetMs } = {}) {
  const polled = await poll().catch((e) => ({ error: e.message }));
  const swept = await sweep().catch((e) => ({ error: e.message }));
  const worked = await work({ budgetMs });
  return { polled, swept, worked };
}
