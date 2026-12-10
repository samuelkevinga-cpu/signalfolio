// Portfolio document rules shared by the API and the alert job.
//
// Earlier versions of the dashboard shipped sample content (theses, journal entries, placeholder
// fundamentals) that autosave copied into every account. cleanPortfolio() strips it on read so
// only what the user wrote remains; the next save persists the cleaned document.

const HOLDING_FIELDS = ["ticker", "name", "value", "targetPct", "shares", "whyIOwn", "exitTrigger", "exitBreached", "thesisTests", "thesisReason"];
const TEST_LIBRARY_IDS = new Set(["operatingMargin", "revenueGrowth", "roic", "roe", "netDebtToFcf", "fscore", "noRestatement"]);

// Normalized so privacy mode's "•••" scrubbing of dollar amounts still matches.
const norm = (s) => String(s ?? "").replace(/(?:US)?\$\s?\d[\d,.]*\s?[kKmMbBtT]?\+?|•••/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const SAMPLE_TEXT = new Set([
  "Mission-critical enterprise software and cloud infrastructure monopoly with unmatched pricing power and recurring cash flow.",
  "Anti-fragile compounder with $325B in cash liquidity that gains relative strength during market drawdowns and credit crunches.",
  "Trading at a trough 18.2x forward earnings despite owning dominant global distribution in Search, YouTube, Android, and a scaling Cloud profit engine.",
  "Inflation-protected global commerce tollbooth with >65% operating margins and decades-long secular runway in B2B and cross-border flows.",
  "Best-in-class retail flywheel where membership fees generate the majority of operating profit and traffic compounds regardless of macro cycles.",
  "Global brand heritage and scale marketing budget capable of re-accelerating performance footwear under new CEO leadership.",
  "Sell if Azure commercial cloud growth decelerates below 18% YoY for two consecutive quarters or operating margins compress >300 bps.",
  "Re-evaluate if valuation exceeds 23x operating earnings without deploying excess cash or if insurance underwriting losses persist.",
  "Sell if Core Search paid click growth turns negative YoY for two quarters or DOJ remedies force default distribution bans without cost savings.",
  "Sell if cross-border volume growth stalls below 4% ex-FX or regulatory fee caps materially compress net revenue yields.",
  "Trim if weight exceeds 21% at >50x P/E; exit fundamentally only if North American membership renewal drops below 89%.",
  "Sell if gross margin drops below 44% or wholesale market share continues shrinking for 2+ quarters.",
  "Sell if operating margins compress >250 bps or ROIC drops below 14%.",
  "Sell if ROIC drops below 15% or core competitive moat deteriorates.",
  "Deferred discretionary DIY maintenance weighed on comps while commercial mega-hubs scale into an aging 12.6-year U.S. car fleet.",
  "Market fears GenAI will cannibalize consulting hours, overlooking $3B+ in enterprise AI architecture bookings.",
  "Priced as an AI victim despite Firefly workflows driving record Creative Cloud net-new ARR and enterprise seat upgrades.",
  "Softer used-car auction ASPs compressed near-term margins, even as insurance total-loss frequency keeps climbing.",
  "Valued like a legacy bank-tech processor despite Clover’s rapid shift toward higher-margin SMB software & payments.",
].map(norm));
const SAMPLE_PATTERNS = [/^core portfolio holding added at [\d.]+% target allocation\.$/];

const SAMPLE_JOURNAL = new Set([
  "Deployed $1,200 monthly cash into BRK.B after pullback pushed weight -3.2% below target at 17.1x Fwd P/E.",
  "Bought Google during antitrust headline dip when implied FCF growth dropped to 7.4% despite 28%+ ROIC.",
  "Held position despite initial Risk Radar gross-margin compression warning, betting on Olympic marketing boost.",
  "Raised MSFT target weight to 20% and deployed cash ahead of Azure AI enterprise backlog acceleration.",
].map(norm));
// Entries the old dashboard wrote itself when it simulated trades.
const GENERATED_JOURNAL = [/^smart cash dca routed/, /^initiated tax-free soft rebalance/, /from opportunities at .*reverse dcf margin of safety/];

export function isSampleText(text) {
  const n = norm(text);
  return n !== "" && (SAMPLE_TEXT.has(n) || SAMPLE_PATTERNS.some((re) => re.test(n)));
}

function isSampleJournal(entry) {
  const n = norm(entry?.note ?? entry?.rationale);
  return SAMPLE_JOURNAL.has(n) || GENERATED_JOURNAL.some((re) => re.test(n));
}

const num = (v) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

function cleanHolding(h) {
  const out = {};
  for (const k of HOLDING_FIELDS) if (h[k] !== undefined && h[k] !== null) out[k] = h[k];
  const sampleExit = isSampleText(out.exitTrigger);
  if (isSampleText(out.whyIOwn)) delete out.whyIOwn;
  if (sampleExit) {
    delete out.exitTrigger;
    delete out.exitBreached;
  }
  if (out.exitBreached !== true) delete out.exitBreached;
  if (Array.isArray(h.thesisTests)) {
    out.thesisTests = h.thesisTests.filter((t) => t && TEST_LIBRARY_IDS.has(t.id)).slice(0, 5).map((t) => ({
      id: t.id,
      threshold: Number(t.threshold),
    }));
  }
  if (h.thesisReason) out.thesisReason = String(h.thesisReason).slice(0, 500);
  return out;
}

function cleanJournalEntry(e) {
  const out = {
    id: String(e.id ?? `j-${Date.now()}`),
    date: e.date ?? new Date().toISOString().slice(0, 10),
    ticker: String(e.ticker ?? "").toUpperCase(),
    action: e.action ?? e.actionType ?? "Note",
    note: e.note ?? e.rationale ?? "",
    price: num(e.price ?? e.priceAtEntry),
    currency: e.currency ?? (e.priceAtEntry ? "USD" : null),
    pe: num(e.pe ?? e.fwdPeAtEntry),
  };
  if (e.wrongProof) out.wrongProof = String(e.wrongProof).slice(0, 500);
  if (e.confidence === "low" || e.confidence === "medium" || e.confidence === "high") out.confidence = e.confidence;
  if (e.reviewDue) out.reviewDue = String(e.reviewDue).slice(0, 10);
  if (e.reviewedAt) out.reviewedAt = String(e.reviewedAt).slice(0, 10);
  for (const k of ["returnPct", "benchPct", "holdPct"]) if (Number.isFinite(Number(e[k]))) out[k] = Number(e[k]);
  return out;
}

function cleanWatch(w) {
  return {
    ticker: String(w.ticker ?? "").toUpperCase().slice(0, 24),
    name: String(w.name ?? "").slice(0, 80) || undefined,
    buyBelow: num(w.buyBelow),
    note: String(w.note ?? "").slice(0, 300) || undefined,
  };
}

export function cleanPortfolio(data) {
  const out = { ...(data ?? {}) };
  for (const k of ["alertRules", "earningsNotify", "dcaAmount", "dcaStrategy", "softRebalanceMonthly"]) delete out[k];
  out.holdings = (Array.isArray(out.holdings) ? out.holdings : []).filter((h) => h && h.ticker && String(h.ticker).toUpperCase() !== "CASH").map(cleanHolding);
  if (Array.isArray(out.watchlist)) out.watchlist = out.watchlist.filter((w) => w?.ticker).map(cleanWatch).slice(0, 40);
  else delete out.watchlist;
  if (Number(out.cashValue) > 0) out.cashValue = Number(out.cashValue);
  else delete out.cashValue;
  if (Array.isArray(out.decisionJournal)) {
    out.decisionJournal = out.decisionJournal.filter((e) => e && !isSampleJournal(e)).map(cleanJournalEntry);
  }
  return out;
}

// Targets are optional, but once any are set they must total 100%.
export function targetsValid(holdings) {
  const sum = (holdings ?? []).reduce((s, h) => s + (Number(h.targetPct) || 0), 0);
  return sum === 0 || Math.abs(sum - 100) <= 0.1;
}
