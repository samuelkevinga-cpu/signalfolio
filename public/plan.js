// Pure portfolio math shared by the dashboard and the tests: weights, drift bands, a new-cash
// plan and concentration. Holding values are USD amounts or, in privacy mode, weights.
(() => {
  const sum = (xs) => xs.reduce((s, x) => s + x, 0);
  const valueOf = (h) => Math.max(0, Number(h.value) || 0);

  function weights(holdings) {
    const total = sum(holdings.map(valueOf));
    return holdings.map((h) => ({ ticker: h.ticker, weight: total > 0 ? (valueOf(h) / total) * 100 : 0, target: Math.max(0, Number(h.targetPct) || 0) }));
  }

  const targetSum = (holdings) => sum(holdings.map((h) => Math.max(0, Number(h.targetPct) || 0)));
  const targetsValid = (holdings) => {
    const s = targetSum(holdings);
    return s === 0 || Math.abs(s - 100) <= 0.1;
  };

  // "5/25" band: outside when drift exceeds 5 percentage points or 25% of the target.
  const band = (target) => Math.min(5, 0.25 * target);

  function driftStatus(weight, target, hasTargets = true) {
    if (!hasTargets) return 'none';
    const drift = weight - target;
    if (target === 0) return weight > 0 ? 'above' : 'within';
    if (drift > band(target)) return 'above';
    if (drift < -band(target)) return 'below';
    return 'within';
  }

  // New cash goes to holdings below target, largest gap first in proportion to the gaps; anything
  // left after every gap is closed is spread by target weight. Never sells.
  function cashPlan(holdings, cash) {
    const amount = Math.max(0, Number(cash) || 0);
    const total = sum(holdings.map(valueOf));
    const hasTargets = targetSum(holdings) > 0;
    const after = total + amount;
    const rows = holdings.map((h) => {
      const target = Math.max(0, Number(h.targetPct) || 0);
      const scale = hasTargets ? targetSum(holdings) : 100;
      return { ticker: h.ticker, value: valueOf(h), target: (target / scale) * 100, gap: Math.max(0, ((target / scale) * after) - valueOf(h)) };
    });
    const gaps = sum(rows.map((r) => r.gap));
    for (const r of rows) {
      if (!hasTargets || amount === 0) r.amount = 0;
      else if (gaps >= amount) r.amount = gaps > 0 ? (r.gap / gaps) * amount : 0;
      else r.amount = r.gap + ((amount - gaps) * r.target) / 100;
    }
    return rows.map((r) => ({
      ticker: r.ticker,
      amount: r.amount,
      now: total > 0 ? (r.value / total) * 100 : 0,
      after: after > 0 ? ((r.value + r.amount) / after) * 100 : 0,
      target: r.target,
    }));
  }

  // Months of steady contributions (none to this holding) until an above-band holding falls back
  // to its target weight without selling: value / (total + n * monthly) <= target.
  function monthsToTarget(holdings, monthly) {
    const m = Number(monthly) || 0;
    const total = sum(holdings.map(valueOf));
    if (m <= 0 || total <= 0 || targetSum(holdings) === 0) return [];
    return weights(holdings)
      .filter((w) => driftStatus(w.weight, w.target) === 'above' && w.target > 0)
      .map((w) => {
        const value = (w.weight / 100) * total;
        return { ticker: w.ticker, months: Math.max(0, Math.ceil((value / (w.target / 100) - total) / m)) };
      });
  }

  const LIMITS = { stock: 15, sector: 30, country: 60 };

  // attrs: { [ticker]: { sector, country, currency } } (missing values group as null = unknown).
  function concentration(holdings, attrs = {}) {
    const w = weights(holdings).filter((x) => x.weight > 0).sort((a, b) => b.weight - a.weight);
    const hhi = sum(w.map((x) => (x.weight / 100) ** 2));
    const group = (key) => {
      const map = new Map();
      for (const x of w) {
        const label = attrs[x.ticker]?.[key] || null;
        map.set(label, (map.get(label) || 0) + x.weight);
      }
      return [...map.entries()].map(([label, weight]) => ({ label, weight })).sort((a, b) => (a.label === null) - (b.label === null) || b.weight - a.weight);
    };
    const groups = { sector: group('sector'), country: group('country'), currency: group('currency') };
    const flags = [];
    if (w[0] && w[0].weight > LIMITS.stock) flags.push({ kind: 'stock', label: w[0].ticker, weight: w[0].weight, limit: LIMITS.stock });
    for (const [kind, limit] of [['sector', LIMITS.sector], ['country', LIMITS.country]]) {
      const top = groups[kind].find((g) => g.label !== null);
      if (top && top.weight > limit) flags.push({ kind, label: top.label, weight: top.weight, limit });
    }
    return {
      count: w.length,
      top1: w[0] ? { ticker: w[0].ticker, weight: w[0].weight } : null,
      top5: sum(w.slice(0, 5).map((x) => x.weight)),
      effectiveN: hhi > 0 ? 1 / hhi : 0,
      groups,
      flags,
    };
  }

  globalThis.SFPlan = { weights, targetSum, targetsValid, band, driftStatus, cashPlan, monthsToTarget, concentration, LIMITS };
})();
