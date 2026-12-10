// Pure text tools for narrative-change detection in SEC filings: HTML to text, section
// extraction (Risk Factors, management discussion), cosine similarity of word counts,
// added/removed sentences, and negative/uncertain word rates per 1,000 words.
//
// The word lists are SignalFolio's own short lists of common negative and uncertainty terms in
// filings. They follow the idea of the Loughran-McDonald research lists without copying them.

export const NEGATIVE = new Set(`abandon abandoned adverse adversely against allegation allegations bankruptcy breach breached burden cease ceased claim claims closure closures collapse concern concerns condemn conflict conflicts constrain constrained constraint constraints contamination crisis curtail curtailed damage damages decline declined declines declining default defaults deficiency deficiencies deficit delay delayed delays delinquent deteriorate deteriorated deteriorating deterioration difficult difficulties difficulty diminish diminished disadvantage disclose discontinue discontinued dispute disputes disruption disruptions doubt downgrade downgraded downturn drop exposure fail failed failing fails failure failures fines fraud harm harmed hinder impair impaired impairment impairments inability inadequate incorrect ineffective infringe infringement injunction insolvency instability interruption interruptions investigation investigations lawsuit lawsuits layoffs liabilities liability litigation lose loses losing loss losses misconduct misstatement negative negatively noncompliance obsolete outage outages penalties penalty plaintiff plaintiffs problem problems prosecution recall recalls recession reduce reduced reduction reductions restate restated restatement restatements restructuring restructurings risk severe shortage shortages shortfall slowdown subpoena substantial suspend suspended suspension terminate terminated termination threat threats unable uncollectible unfavorable unfavourable unprofitable unsuccessful violation violations volatile volatility weak weakened weakness weaknesses worse worsen worsening writedown writedowns`.split(/\s+/));

export const UNCERTAIN = new Set(`almost ambiguity anticipate anticipated appear appears approximate approximately assume assumed assumes assumption assumptions believe believed contingency contingent could depend depended dependent depending depends doubt estimate estimated estimates eventual exposure fluctuate fluctuated fluctuates fluctuating fluctuation fluctuations hidden imprecise indefinite likelihood may maybe might nearly occasionally pending perhaps possible possibly precaution predict predicted prediction predictions preliminary presume probable probably random reassess reconsider risk risks roughly seem seems somewhat speculative sudden suddenly suggest tentative uncertain uncertainties uncertainty unclear unknown unpredictable unpredictability unproven untested usually variability variable variation vary varying volatile`.split(/\s+/));

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", bull: "•", hellip: "…", reg: "®", trade: "™", copy: "©", sect: "§" };

export function htmlToText(html) {
  return String(html ?? "")
    .replace(/<ix:header[\s\S]*?<\/ix:header>/gi, " ")
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d|\/table)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
      }
      return ENT[e.toLowerCase()] ?? " ";
    })
    .replace(/[\u00a0\u2002-\u200b]/g, " ")
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

// Section rules by form family. The longest span wins, which skips the table of contents.
const RULES = {
  "10-K": {
    risk: { start: /item\s*1a\.?\s*[\-–—:]?\s*risk\s+factors/gi, end: /item\s*1b\.?|item\s*1c\.?|item\s*2\.?\s*[\-–—:]?\s*(description\s+of\s+)?propert/gi },
    mdna: { start: /item\s*7\.?\s*[\-–—:]?\s*management[’'`s]*\s+discussion/gi, end: /item\s*7a\.?|item\s*8\.?\s*[\-–—:]?\s*financial\s+statements/gi },
  },
  "10-Q": {
    mdna: { start: /item\s*2\.?\s*[\-–—:]?\s*management[’'`s]*\s+discussion/gi, end: /item\s*3\.?\s*[\-–—:]?\s*quantitative|item\s*4\.?\s*[\-–—:]?\s*controls/gi },
    risk: { start: /item\s*1a\.?\s*[\-–—:]?\s*risk\s+factors/gi, end: /item\s*2\.?\s*[\-–—:]?\s*unregistered|item\s*3\.?\s*[\-–—:]?\s*defaults|item\s*5\.?\s*[\-–—:]?\s*other\s+information|item\s*6\.?\s*[\-–—:]?\s*exhibits/gi },
  },
  "20-F": {
    risk: { start: /(?:^|\n)\s*(?:item\s*3\.?\s*)?d\.?\s*risk\s+factors/gi, end: /item\s*4\.?\s*[\-–—:]?\s*information\s+on\s+the\s+company/gi },
    mdna: { start: /item\s*5\.?\s*[\-–—:]?\s*operating\s+and\s+financial\s+review/gi, end: /item\s*6\.?\s*[\-–—:]?\s*directors/gi },
  },
};

export const formFamily = (form) => (/^10-K/.test(form) ? "10-K" : /^10-Q/.test(form) ? "10-Q" : /^(20-F|40-F)/.test(form) ? "20-F" : null);

export function extractSection(text, family, section, { min = 1200 } = {}) {
  const rule = RULES[family]?.[section];
  if (!rule) return null;
  let best = null;
  for (const m of text.matchAll(rule.start)) {
    const from = m.index + m[0].length;
    rule.end.lastIndex = from;
    let to = text.length;
    for (const e of text.matchAll(rule.end)) {
      if (e.index >= from + 200) { to = e.index; break; }
    }
    const body = text.slice(from, to).trim();
    if (body.length >= min && (!best || body.length > best.length)) best = body;
  }
  return best ? best.slice(0, 400_000) : null;
}

export function words(text) {
  return String(text ?? "").toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? [];
}

function counts(ws) {
  const m = new Map();
  for (const w of ws) m.set(w, (m.get(w) || 0) + 1);
  return m;
}

export function cosine(a, b) {
  const A = counts(words(a)), B = counts(words(b));
  let dot = 0, na = 0, nb = 0;
  for (const [w, x] of A) { na += x * x; const y = B.get(w); if (y) dot += x * y; }
  for (const y of B.values()) nb += y * y;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function sentences(text) {
  return String(text ?? "")
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z“"(])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 40 && s.length <= 700 && /[a-z]/.test(s));
}

const normSentence = (s) => s.toLowerCase().replace(/\d[\d,.]*/g, "#").replace(/[^a-z#]+/g, " ").trim();

export function toneOf(text) {
  const ws = words(text);
  let neg = 0, unc = 0;
  for (const w of ws) { if (NEGATIVE.has(w)) neg++; if (UNCERTAIN.has(w)) unc++; }
  return { words: ws.length, negative: ws.length ? (neg / ws.length) * 1000 : 0, uncertain: ws.length ? (unc / ws.length) * 1000 : 0 };
}

const riskScore = (s) => words(s).reduce((n, w) => n + (NEGATIVE.has(w) ? 2 : 0) + (UNCERTAIN.has(w) ? 1 : 0), 0);

export function diffSentences(prior, current, top = 5) {
  const P = sentences(prior), C = sentences(current);
  const pSet = new Set(P.map(normSentence));
  const cSet = new Set(C.map(normSentence));
  const rank = (list) => list.map((s) => ({ s, score: riskScore(s) })).sort((a, b) => b.score - a.score || b.s.length - a.s.length).slice(0, top).map((x) => x.s);
  const added = C.filter((s) => !pSet.has(normSentence(s)));
  const removed = P.filter((s) => !cSet.has(normSentence(s)));
  return { added: rank(added), removed: rank(removed), addedCount: added.length, removedCount: removed.length, total: C.length };
}

export const REWRITE = 0.9;
export const NOTABLE = 0.97;
export const TONE_JUMP = 0.25;

export function compareSections(prior, current) {
  const similarity = cosine(prior, current);
  const t0 = toneOf(prior), t1 = toneOf(current);
  const rise = (a, b) => (a > 0 ? (b - a) / a : 0);
  const diff = diffSentences(prior, current);
  return {
    similarity,
    level: similarity < REWRITE ? "rewrite" : similarity < NOTABLE ? "notable" : "same",
    tone: { prior: t0, current: t1, negativeRise: rise(t0.negative, t1.negative), uncertainRise: rise(t0.uncertain, t1.uncertain) },
    toneJump: rise(t0.negative, t1.negative) >= TONE_JUMP || rise(t0.uncertain, t1.uncertain) >= TONE_JUMP,
    ...diff,
  };
}

export const ITEM_SEVERITY = { "1.03": "red", "4.01": "red", "4.02": "red", "2.06": "red", "2.05": "amber", "5.02": "amber" };
export const ITEM_KEY = { "1.03": "bankruptcy", "4.01": "auditor_change", "4.02": "restatement", "2.06": "impairment", "2.05": "restructuring", "5.02": "officer_change" };

// The part of an 8-K that discusses one item: from "Item x.xx" to the next item heading.
export function eightKItemText(text, item) {
  const re = new RegExp(`item\\s*${item.replace(".", "\\.")}`, "gi");
  let best = "";
  for (const m of text.matchAll(re)) {
    const rest = text.slice(m.index + m[0].length);
    const next = rest.search(/item\s*\d\.\d\d|signatures?\b/i);
    const body = (next > 0 ? rest.slice(0, next) : rest.slice(0, 6000)).trim();
    if (body.length > best.length) best = body;
  }
  return best.slice(0, 8000);
}
