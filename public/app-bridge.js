// Connects the dashboard's in-memory `state` to the signed-in user's account:
// loads the saved portfolio, merges it with the built-in research content per
// ticker, and autosaves every change back to the server.
window.SF = (() => {
  const SF = { mode: 'usd', language: 'en', email: '' };
  const USER_FIELDS = ['ticker', 'name', 'value', 'targetPct', 'targetPe', 'whyIOwn', 'exitTrigger', 'exitBreached', 'shares'];
  const SEED_TOTAL = 48250;
  const SEED_INVESTED = 41500;
  let seedByTicker = new Map();
  let lastSaved = '';
  let saveTimer = null;

  async function api(path, options = {}) {
    const res = await fetch(path, { credentials: 'same-origin', ...options });
    if (res.status === 401) {
      location.href = '/signin';
      throw new Error('signed out');
    }
    if (!res.ok) throw new Error(`${path} ${res.status}`);
    return res.json();
  }

  function defaultHolding(h) {
    return {
      ticker: h.ticker,
      name: h.name || h.ticker,
      sharePrice: undefined,
      sectorGroup: 'Technology',
      sectorDetail: 'Core Equities',
      value: 0,
      targetPct: 5,
      fwdPe: 20.5,
      targetPe: 22.0,
      roic: '21.0%',
      fcfYield: '4.2%',
      impliedFcfGrowth: 8.5,
      historicalFcfCagr: 12.8,
      geoMix: { na: 60, eu: 22, apac: 18 },
      macroExposures: { enterpriseItAds: 50, consumerSpend: 50, ratesFinancials: 0 },
      riskStatus: 'intact',
      riskPillLabel: 'Thesis Intact',
      riskPillars: {
        moat: { status: 'healthy', metric: 'Gross Margin: Stable', summary: 'Durable competitive advantage in core vertical.' },
        debt: { status: 'healthy', metric: 'Net Debt / FCF: < 1.2x', summary: 'Conservative leverage and strong interest coverage.' },
        stagnation: { status: 'healthy', metric: 'ROIC: 21.0%', summary: 'Disciplined capital reinvestment.' },
      },
      whyIOwn: `Core portfolio holding added at ${Number(h.targetPct) || 5}% target allocation.`,
      exitTrigger: 'Sell if operating margins compress >250 bps or ROIC drops below 14%.',
      exitBreached: false,
      postEarnings: {
        quarter: 'Latest Quarter (Baseline)',
        verdict: 'Thesis Intact',
        verdictTone: 'healthy',
        cashFlowAndRev: 'Revenue and free cash flow tracking in line with consensus.',
        marginAndMoat: 'Operating margins stable YoY.',
        guidanceFlags: 'No new structural red flags reported.',
      },
    };
  }

  function serialize() {
    return {
      holdings: state.holdings.map((h) => {
        if (!seedByTicker.has(h.ticker)) return h;
        return Object.fromEntries(USER_FIELDS.filter((k) => h[k] !== undefined).map((k) => [k, h[k]]));
      }),
      decisionJournal: state.decisionJournal,
      alertRules: Object.fromEntries(state.alertRules.map((r) => [r.id, r.enabled])),
      earningsNotify: Object.fromEntries(state.upcomingEarnings.map((e) => [e.id, e.notify])),
      dcaAmount: state.dcaAmount,
      dcaStrategy: state.dcaStrategy,
      softRebalanceMonthly: state.softRebalanceMonthly,
      ...(SF.mode === 'usd' ? { netInvestedCapital: state.netInvestedCapital } : {}),
    };
  }

  async function save() {
    const body = JSON.stringify(serialize());
    if (body === lastSaved) return;
    lastSaved = body;
    try {
      await api('/api/portfolio', { method: 'PUT', headers: { 'content-type': 'application/json' }, body });
    } catch (error) {
      lastSaved = '';
      console.warn('Autosave failed', error);
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 600);
  }

  function applyQuotes(quotes) {
    let weighted = 0;
    let covered = 0;
    for (const h of state.holdings) {
      const q = quotes[h.ticker];
      if (!q) continue;
      if (SF.mode === 'usd' && typeof q.price === 'number') {
        h.sharePrice = q.price;
        if (Number(h.shares) > 0) h.value = Math.round(Number(h.shares) * q.price * 100) / 100;
      }
      h.currency = q.currency;
      h.exchange = q.exchange;
      if (typeof q.dailyChangePct === 'number') {
        weighted += q.dailyChangePct * Number(h.value || 0);
        covered += Number(h.value || 0);
      }
    }
    if (covered > 0) state.dailyChangePct = weighted / covered;
  }

  SF.boot = async () => {
    const [me, saved] = await Promise.all([api('/api/me'), api('/api/portfolio')]);
    Object.assign(SF, me);
    seedByTicker = new Map(state.holdings.map((h) => [h.ticker, JSON.parse(JSON.stringify(h))]));

    if (Array.isArray(saved.holdings) && saved.holdings.length) {
      state.holdings = saved.holdings.map((h) => {
        const seed = seedByTicker.get(h.ticker);
        return seed ? { ...JSON.parse(JSON.stringify(seed)), ...h } : { ...defaultHolding(h), ...h };
      });
    }
    if (Array.isArray(saved.decisionJournal)) state.decisionJournal = saved.decisionJournal;
    if (saved.alertRules) state.alertRules.forEach((r) => { if (r.id in saved.alertRules) r.enabled = Boolean(saved.alertRules[r.id]); });
    if (saved.earningsNotify) state.upcomingEarnings.forEach((e) => { if (e.id in saved.earningsNotify) e.notify = Boolean(saved.earningsNotify[e.id]); });
    if (saved.dcaStrategy) state.dcaStrategy = saved.dcaStrategy;
    if (saved.dcaAmount !== undefined) state.dcaAmount = saved.dcaAmount;
    if (saved.softRebalanceMonthly !== undefined) state.softRebalanceMonthly = saved.softRebalanceMonthly;

    const total = getPortfolioTotal();
    if (SF.mode === 'percent') {
      state.holdings.forEach((h) => { delete h.sharePrice; });
      state.netInvestedCapital = 0;
      if (saved.dcaAmount === undefined) state.dcaAmount = 1.25;
      if (saved.softRebalanceMonthly === undefined) state.softRebalanceMonthly = 1.25;
    } else {
      state.netInvestedCapital = Number(saved.netInvestedCapital) || Math.round(total * (SEED_INVESTED / SEED_TOTAL) * 100) / 100;
      const scale = total > 0 ? total / SEED_TOTAL : 1;
      const investedScale = state.netInvestedCapital / SEED_INVESTED;
      for (const ds of Object.values(state.performanceDatasets)) {
        if (Array.isArray(ds.portfolioUsd)) ds.portfolioUsd = ds.portfolioUsd.map((v) => Math.round(v * scale * 100) / 100);
        if (Array.isArray(ds.investedUsd)) ds.investedUsd = ds.investedUsd.map((v) => Math.round(v * investedScale * 100) / 100);
      }
    }

    const select = document.getElementById('sf-lang-select');
    if (select) select.value = SF.language;
    window.SFI18N.setTickers([...state.holdings, ...state.opportunities].map((h) => h.ticker));
    window.SFI18N.setLiterals([...state.holdings, ...state.opportunities, ...state.upcomingEarnings].map((h) => h.name || h.company));
    window.SFResearch?.install(SF.language);
    await window.SFI18N.init(SF.language, { privacy: SF.mode === 'percent' });
    const searchStrings = {
      en: { noMatches: 'No matches', searching: 'Searching…' },
      es: { noMatches: 'Sin resultados', searching: 'Buscando…' },
      pt: { noMatches: 'Nenhum resultado', searching: 'Buscando…' },
    }[SF.language] || {};
    window.SFTicker?.attach(document.getElementById('input-ticker'), { nameInput: document.getElementById('input-name'), strings: searchStrings });
    window.SFTicker?.attach(document.getElementById('dec-ticker'), { strings: searchStrings });

    lastSaved = JSON.stringify(serialize());
    const originalRenderAll = window.renderAll;
    const renderWithData = () => { originalRenderAll(); window.SFResearch?.renderSpotlight(); };
    if (window.SFResearch) window.SFResearch.originalRenderAll = renderWithData;
    window.renderAll = function () {
      originalRenderAll.apply(this, arguments);
      window.SFResearch?.renderSpotlight();
      scheduleSave();
    };
    ['click', 'input', 'change'].forEach((type) => document.addEventListener(type, scheduleSave, true));
    window.addEventListener('pagehide', () => {
      const body = JSON.stringify(serialize());
      if (body !== lastSaved) fetch('/api/portfolio', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: true });
    });

    api('/api/quotes').then((quotes) => {
      applyQuotes(quotes);
      renderWithData();
    }).catch(() => {});
    window.SFResearch?.load();
  };

  SF.ready = () => document.getElementById('sf-boot-overlay')?.remove();

  SF.setLanguage = async (language) => {
    await save();
    await api('/api/language', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ language }) });
    location.reload();
  };

  return SF;
})();
