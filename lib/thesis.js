// Measurable thesis tests per holding, re-checked against live figures and narrative flags.
import { cikFor } from "./sec.js";
import { eventsForCiks } from "./filings.js";

export const TEST_LIBRARY = {
  operatingMargin: { field: "operatingMargin", label: "Operating margin", unit: "%", compare: (v, t) => v >= t },
  revenueGrowth: { field: "revenueGrowth", label: "Revenue growth YoY", unit: "%", compare: (v, t) => v >= t },
  roic: { field: "roic", label: "ROIC", unit: "%", compare: (v, t) => v >= t },
  roe: { field: "roe", label: "ROE", unit: "%", compare: (v, t) => v >= t },
  netDebtToFcf: { field: "netDebtToFcf", label: "Net debt / FCF", unit: "x", compare: (v, t) => v <= t, invert: true },
  fscore: { field: "fscore", label: "Piotroski F-score", unit: "", compare: (v, t) => v >= t },
  noRestatement: { field: "noRestatement", label: "No 4.02 restatement (12 mo)", unit: "", compare: (v) => v === true },
};

const metricValue = (research, quality, field) => {
  if (field === "fscore") return quality?.fscore?.score ?? null;
  if (field === "noRestatement") return null;
  const m = research?.metrics?.[field];
  if (field === "netDebtToFcf" && m?.netCash) return 0;
  return m?.value ?? null;
};

export async function narrativeFlags(ticker, { days = 365 } = {}) {
  const id = await cikFor(ticker);
  if (!id) return { restatement: false, redOpen: false, events: [] };
  const events = await eventsForCiks([id.cik], { days });
  const restatement = events.some((e) => e.kind === "item" && e.key === "4.02");
  const redOpen = events.some((e) => e.severity === "red" && (Date.now() - new Date(e.filed).getTime()) / 86400000 < 90);
  return { restatement, redOpen, events };
}

export function evaluateTests(tests, { research, quality, narrative }) {
  const rows = (tests ?? []).slice(0, 5).map((t) => {
    const def = TEST_LIBRARY[t.id];
    if (!def) return { id: t.id, pass: null, detail: "unknown test" };
    if (t.id === "noRestatement") {
      const pass = !narrative?.restatement;
      return { id: t.id, label: def.label, pass, actual: narrative?.restatement ? "yes" : "no", target: "none", detail: pass ? "No 4.02 in the last year" : "4.02 filing in the last year" };
    }
    const actual = metricValue(research, quality, def.field);
    const target = Number(t.threshold);
    if (actual == null || !Number.isFinite(target)) {
      return { id: t.id, label: def.label, pass: null, actual, target: t.threshold, detail: "not enough data" };
    }
    const pass = def.compare(actual, target);
    const unit = def.unit || "";
    return { id: t.id, label: def.label, pass, actual, target, detail: `${actual.toFixed(1)}${unit} vs rule ${def.invert ? "≤" : "≥"} ${target}${unit}` };
  });
  const known = rows.filter((r) => r.pass !== null);
  const fails = known.filter((r) => r.pass === false).length;
  const status = fails >= 2 ? "broken" : fails === 1 ? "watch" : known.length ? "intact" : "no-data";
  return { status, rows, fails, known: known.length };
}

export function defaultTests(research) {
  if (research?.isFinancial) {
    return [{ id: "roe", threshold: 12 }, { id: "noRestatement", threshold: 1 }];
  }
  return [{ id: "operatingMargin", threshold: 15 }, { id: "roic", threshold: 12 }, { id: "noRestatement", threshold: 1 }];
}