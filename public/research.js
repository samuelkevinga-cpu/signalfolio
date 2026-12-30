// Data-driven Risk Radar and Opportunities. Replaces the dashboard's demo content with
// metrics from /api/research (holdings) and /api/opportunities (scheduled global screen).
// Everything rendered here is localized directly, so containers carry translate="no".
window.SFResearch = (() => {
  const T = {
    en: {
      rrBadge: 'Rule-based early warning for your holdings',
      rrTitle: 'Portfolio Risk Radar',
      rrIntro: 'Each holding is checked against fixed numeric rules on margins, growth, returns on capital and debt, computed from reported annual financials. Statuses are rule matches, not recommendations.',
      oppBadge: 'Rule-based quality screen',
      oppTitle: 'Opportunities',
      oppIntro: 'Large companies from major indexes in six regions, screened with the same published rules: every quality rule must pass and the price must show at least one discount signal. Matches are information, not buy recommendations.',
      status: { 'at-risk': 'Rules flagged', monitor: 'Monitor', intact: 'Rules pass', 'no-data': 'Insufficient data', loading: 'Loading…' },
      exitBreached: 'Your exit rule breached',
      filters: { All: 'All holdings ({n})', ActionRequired: 'Needs attention ({n})', Intact: 'Rules pass ({n})' },
      pillars: { moat: '1. Margins & growth', debt: '2. Balance sheet', stagnation: '3. Returns & long-term growth' },
      pillarTag: { flag: 'Flagged', monitor: 'Monitor', pass: 'Pass', na: 'No data' },
      metrics: {
        operatingMargin: 'Operating margin', grossMargin: 'Gross margin', revenueGrowth: 'Revenue growth (YoY)',
        revenueCagr3y: 'Revenue growth (3-yr CAGR)', roic: 'ROIC', roe: 'ROE', netDebtToFcf: 'Net debt / FCF',
        interestCoverage: 'Interest coverage', fcfMargin: 'FCF margin', valuationVsHistory: 'Earnings multiple vs own history',
        drawdown52w: 'From 52-week high', peTtm: 'P/E (TTM)', pe: 'P/E', fcfYield: 'FCF yield', evToFcf: 'EV / FCF',
      },
      reasons: {
        not_meaningful_financial: 'Not meaningful for banks and lenders', not_reported: 'Not reported by available sources',
        needs_two_years: 'Needs two fiscal years', needs_four_years: 'Needs four fiscal years', needs_three_years: 'Needs three years of earnings and prices',
        negative_earnings: 'Earnings negative; multiple not meaningful', negative_capital: 'Invested capital not positive', no_price: 'No price data',
        currency_mismatch: 'Listing and report currencies differ; market value not available', negative_fcf: 'Free cash flow negative; multiple not meaningful',
      },
      netCash: 'Net cash', noDebtCost: 'No material interest expense', negativeFcf: 'Negative free cash flow',
      vsPrior: 'vs {v} prior year', bps: 'bps', yrs: '{n} yrs',
      rule: {
        operatingMargin: 'Flag if down > {f} bps; monitor if down > {m} bps', grossMargin: 'Monitor if down > {m} bps',
        revenueGrowth: 'Flag < {f}%; monitor < {m}%', revenueCagr3y: 'Flag < {f}%; monitor < {m}%',
        roic: 'Flag < {f}%; monitor < {m}%', roe: 'Flag < {f}%; monitor < {m}%',
        netDebtToFcf: 'Flag > {f}x or negative FCF; monitor > {m}x', interestCoverage: 'Flag < {f}x; monitor < {m}x',
      },
      screenRule: {
        roic: 'ROIC ≥ {v}%', roe: 'ROE ≥ {v}% (banks and lenders)', operatingMargin: 'Operating margin decline ≤ {v} bps',
        netDebtToFcf: 'Net debt / FCF ≤ {v}x or net cash', interestCoverage: 'Interest coverage ≥ {v}x or no debt cost',
        revenueCagr3y: '3-yr revenue CAGR ≥ {v}%', drawdown52w: 'Price ≥ {v}% below 52-week high', valuationVsHistory: 'Earnings multiple ≥ {v}% below own average',
      },
      priceContext: 'Price context (shown for information)',
      fiscalYear: 'Fiscal year ended {d}', quoteAsOf: 'quote {d}', sources: 'Sources', computedAt: 'computed {d}',
      rulesTitle: 'How these rules work', rulesNote: 'Figures come from the latest annual report. A metric that cannot be computed is shown as "No data" and never counts as a pass. Thresholds are the same for every company.',
      loading: 'Loading live fundamentals…', unavailable: 'No data available for this symbol from free sources.',
      regions: { ALL: 'All regions', US: 'United States', MX: 'Mexico', EU: 'European Union', CN: 'China', BR: 'Brazil', OTHER: 'Others' },
      matchesOnly: 'Matches', allScreened: 'All screened',
      lastUpdated: 'Last updated {d}', universe: '{n} companies screened from {k} regions · refreshes every 12 hours',
      building: 'Building the first screen. This takes about a minute…', refreshing: 'Refresh in progress…',
      match: 'Rule match', noMatch: 'No match', insufficient: 'Insufficient data',
      qualityRules: 'Quality rules (all must pass)', priceRules: 'Price signal (at least one)',
      details: 'Details', add: 'Add to portfolio', inPortfolio: 'In portfolio',
      empty: 'No companies in this view match all rules right now.',
      notAdvice: 'Rule matches are information only, not buy or sell recommendations.',
      spotlightTag: 'Rule matches', spotlightLine: '{n} of {t} screened companies currently match every quality rule plus a price signal.',
      universeBy: 'Universe', failed: '{n} symbols could not be refreshed and use cached data.',
      footer: 'Information only — not investment advice.', terms: 'Terms', privacy: 'Privacy', disclaimer: 'Disclaimer',
      local: 'local', financial: 'Bank / lender: ROE replaces ROIC; debt ratios not applied',
      lastFy: 'last fiscal year earnings', noHoldings: 'Add holdings to run the Risk Radar on them.', rule2: 'Rule',
    },
    es: {
      rrBadge: 'Alerta temprana basada en reglas para tus posiciones',
      rrTitle: 'Radar de riesgos de la cartera',
      rrIntro: 'Cada posición se evalúa con reglas numéricas fijas sobre márgenes, crecimiento, rentabilidad del capital y deuda, calculadas a partir de los estados financieros anuales publicados. Los estados son coincidencias de reglas, no recomendaciones.',
      oppBadge: 'Filtro de calidad basado en reglas',
      oppTitle: 'Oportunidades',
      oppIntro: 'Grandes empresas de los principales índices de seis regiones, filtradas con las mismas reglas publicadas: deben cumplir todas las reglas de calidad y el precio debe mostrar al menos una señal de descuento. Las coincidencias son información, no recomendaciones de compra.',
      status: { 'at-risk': 'Reglas en alerta', monitor: 'Vigilar', intact: 'Cumple las reglas', 'no-data': 'Datos insuficientes', loading: 'Cargando…' },
      exitBreached: 'Tu regla de salida se activó',
      filters: { All: 'Todas las posiciones ({n})', ActionRequired: 'Requieren atención ({n})', Intact: 'Cumplen las reglas ({n})' },
      pillars: { moat: '1. Márgenes y crecimiento', debt: '2. Balance', stagnation: '3. Rentabilidad y crecimiento a largo plazo' },
      pillarTag: { flag: 'Alerta', monitor: 'Vigilar', pass: 'Cumple', na: 'Sin datos' },
      metrics: {
        operatingMargin: 'Margen operativo', grossMargin: 'Margen bruto', revenueGrowth: 'Crecimiento de ingresos (anual)',
        revenueCagr3y: 'Crecimiento de ingresos (TCAC 3 años)', roic: 'ROIC', roe: 'ROE', netDebtToFcf: 'Deuda neta / FCL',
        interestCoverage: 'Cobertura de intereses', fcfMargin: 'Margen de FCL', valuationVsHistory: 'Múltiplo de beneficios vs su historia',
        drawdown52w: 'Desde máximo de 52 semanas', peTtm: 'PER (últimos 12 meses)', pe: 'PER', fcfYield: 'Rentabilidad por FCL', evToFcf: 'VE / FCL',
      },
      reasons: {
        not_meaningful_financial: 'No aplica a bancos y entidades de crédito', not_reported: 'No reportado por las fuentes disponibles',
        needs_two_years: 'Requiere dos ejercicios', needs_four_years: 'Requiere cuatro ejercicios', needs_three_years: 'Requiere tres años de beneficios y precios',
        negative_earnings: 'Beneficios negativos; múltiplo no significativo', negative_capital: 'Capital invertido no positivo', no_price: 'Sin datos de precio',
        currency_mismatch: 'La divisa de cotización y la de los informes difieren; valor de mercado no disponible', negative_fcf: 'Flujo de caja libre negativo; múltiplo no significativo',
      },
      netCash: 'Caja neta', noDebtCost: 'Sin gasto financiero relevante', negativeFcf: 'Flujo de caja libre negativo',
      vsPrior: 'vs {v} el año anterior', bps: 'pb', yrs: '{n} años',
      rule: {
        operatingMargin: 'Alerta si cae > {f} pb; vigilar si cae > {m} pb', grossMargin: 'Vigilar si cae > {m} pb',
        revenueGrowth: 'Alerta < {f} %; vigilar < {m} %', revenueCagr3y: 'Alerta < {f} %; vigilar < {m} %',
        roic: 'Alerta < {f} %; vigilar < {m} %', roe: 'Alerta < {f} %; vigilar < {m} %',
        netDebtToFcf: 'Alerta > {f}x o FCL negativo; vigilar > {m}x', interestCoverage: 'Alerta < {f}x; vigilar < {m}x',
      },
      screenRule: {
        roic: 'ROIC ≥ {v} %', roe: 'ROE ≥ {v} % (bancos y entidades de crédito)', operatingMargin: 'Caída del margen operativo ≤ {v} pb',
        netDebtToFcf: 'Deuda neta / FCL ≤ {v}x o caja neta', interestCoverage: 'Cobertura de intereses ≥ {v}x o sin coste de deuda',
        revenueCagr3y: 'TCAC de ingresos a 3 años ≥ {v} %', drawdown52w: 'Precio ≥ {v} % por debajo del máximo de 52 semanas', valuationVsHistory: 'Múltiplo de beneficios ≥ {v} % por debajo de su media',
      },
      priceContext: 'Contexto de precio (solo informativo)',
      fiscalYear: 'Ejercicio cerrado el {d}', quoteAsOf: 'cotización {d}', sources: 'Fuentes', computedAt: 'calculado {d}',
      rulesTitle: 'Cómo funcionan estas reglas', rulesNote: 'Las cifras provienen del último informe anual. Una métrica que no se puede calcular aparece como "Sin datos" y nunca cuenta como cumplida. Los umbrales son iguales para todas las empresas.',
      loading: 'Cargando fundamentales en vivo…', unavailable: 'No hay datos disponibles para este símbolo en fuentes gratuitas.',
      regions: { ALL: 'Todas las regiones', US: 'Estados Unidos', MX: 'México', EU: 'Unión Europea', CN: 'China', BR: 'Brasil', OTHER: 'Otras' },
      matchesOnly: 'Coincidencias', allScreened: 'Todas las analizadas',
      lastUpdated: 'Última actualización {d}', universe: '{n} empresas analizadas de {k} regiones · se actualiza cada 12 horas',
      building: 'Generando el primer análisis. Tarda alrededor de un minuto…', refreshing: 'Actualización en curso…',
      match: 'Cumple las reglas', noMatch: 'No cumple', insufficient: 'Datos insuficientes',
      qualityRules: 'Reglas de calidad (todas deben cumplirse)', priceRules: 'Señal de precio (al menos una)',
      details: 'Detalles', add: 'Añadir a la cartera', inPortfolio: 'En cartera',
      empty: 'Ninguna empresa de esta vista cumple todas las reglas ahora mismo.',
      notAdvice: 'Las coincidencias son solo información, no recomendaciones de compra o venta.',
      spotlightTag: 'Coincidencias', spotlightLine: '{n} de {t} empresas analizadas cumplen ahora todas las reglas de calidad y una señal de precio.',
      universeBy: 'Universo', failed: '{n} símbolos no se pudieron actualizar y usan datos en caché.',
      footer: 'Solo información — no es asesoramiento de inversión.', terms: 'Términos', privacy: 'Privacidad', disclaimer: 'Aviso legal',
      local: 'local', financial: 'Banco / entidad de crédito: ROE sustituye a ROIC; no se aplican ratios de deuda',
      lastFy: 'beneficio del último ejercicio', noHoldings: 'Añade posiciones para analizarlas con el Radar de riesgos.', rule2: 'Regla',
    },
    pt: {
      rrBadge: 'Alerta antecipado baseado em regras para suas posições',
      rrTitle: 'Radar de risco da carteira',
      rrIntro: 'Cada posição é verificada com regras numéricas fixas sobre margens, crescimento, retorno sobre o capital e dívida, calculadas a partir das demonstrações financeiras anuais divulgadas. Os status são correspondências de regras, não recomendações.',
      oppBadge: 'Filtro de qualidade baseado em regras',
      oppTitle: 'Oportunidades',
      oppIntro: 'Grandes empresas dos principais índices de seis regiões, filtradas com as mesmas regras publicadas: todas as regras de qualidade devem ser atendidas e o preço deve mostrar pelo menos um sinal de desconto. Correspondências são informação, não recomendações de compra.',
      status: { 'at-risk': 'Regras em alerta', monitor: 'Monitorar', intact: 'Atende às regras', 'no-data': 'Dados insuficientes', loading: 'Carregando…' },
      exitBreached: 'Sua regra de saída foi acionada',
      filters: { All: 'Todas as posições ({n})', ActionRequired: 'Exigem atenção ({n})', Intact: 'Atendem às regras ({n})' },
      pillars: { moat: '1. Margens e crescimento', debt: '2. Balanço', stagnation: '3. Retorno e crescimento de longo prazo' },
      pillarTag: { flag: 'Alerta', monitor: 'Monitorar', pass: 'Atende', na: 'Sem dados' },
      metrics: {
        operatingMargin: 'Margem operacional', grossMargin: 'Margem bruta', revenueGrowth: 'Crescimento da receita (anual)',
        revenueCagr3y: 'Crescimento da receita (CAGR 3 anos)', roic: 'ROIC', roe: 'ROE', netDebtToFcf: 'Dívida líquida / FCL',
        interestCoverage: 'Cobertura de juros', fcfMargin: 'Margem de FCL', valuationVsHistory: 'Múltiplo de lucro vs histórico próprio',
        drawdown52w: 'Desde a máxima de 52 semanas', peTtm: 'P/L (12 meses)', pe: 'P/L', fcfYield: 'Rendimento do FCL', evToFcf: 'VE / FCL',
      },
      reasons: {
        not_meaningful_financial: 'Não se aplica a bancos e credores', not_reported: 'Não informado pelas fontes disponíveis',
        needs_two_years: 'Requer dois exercícios', needs_four_years: 'Requer quatro exercícios', needs_three_years: 'Requer três anos de lucros e preços',
        negative_earnings: 'Lucro negativo; múltiplo não significativo', negative_capital: 'Capital investido não positivo', no_price: 'Sem dados de preço',
        currency_mismatch: 'Moedas de cotação e dos relatórios diferem; valor de mercado indisponível', negative_fcf: 'Fluxo de caixa livre negativo; múltiplo não significativo',
      },
      netCash: 'Caixa líquido', noDebtCost: 'Sem despesa de juros relevante', negativeFcf: 'Fluxo de caixa livre negativo',
      vsPrior: 'vs {v} no ano anterior', bps: 'pb', yrs: '{n} anos',
      rule: {
        operatingMargin: 'Alerta se cair > {f} pb; monitorar se cair > {m} pb', grossMargin: 'Monitorar se cair > {m} pb',
        revenueGrowth: 'Alerta < {f}%; monitorar < {m}%', revenueCagr3y: 'Alerta < {f}%; monitorar < {m}%',
        roic: 'Alerta < {f}%; monitorar < {m}%', roe: 'Alerta < {f}%; monitorar < {m}%',
        netDebtToFcf: 'Alerta > {f}x ou FCL negativo; monitorar > {m}x', interestCoverage: 'Alerta < {f}x; monitorar < {m}x',
      },
      screenRule: {
        roic: 'ROIC ≥ {v}%', roe: 'ROE ≥ {v}% (bancos e credores)', operatingMargin: 'Queda da margem operacional ≤ {v} pb',
        netDebtToFcf: 'Dívida líquida / FCL ≤ {v}x ou caixa líquido', interestCoverage: 'Cobertura de juros ≥ {v}x ou sem custo de dívida',
        revenueCagr3y: 'CAGR de receita em 3 anos ≥ {v}%', drawdown52w: 'Preço ≥ {v}% abaixo da máxima de 52 semanas', valuationVsHistory: 'Múltiplo de lucro ≥ {v}% abaixo da média própria',
      },
      priceContext: 'Contexto de preço (apenas informativo)',
      fiscalYear: 'Exercício encerrado em {d}', quoteAsOf: 'cotação {d}', sources: 'Fontes', computedAt: 'calculado {d}',
      rulesTitle: 'Como estas regras funcionam', rulesNote: 'Os números vêm do relatório anual mais recente. Uma métrica que não pode ser calculada aparece como "Sem dados" e nunca conta como atendida. Os limites são iguais para todas as empresas.',
      loading: 'Carregando fundamentos ao vivo…', unavailable: 'Não há dados disponíveis para este ticker em fontes gratuitas.',
      regions: { ALL: 'Todas as regiões', US: 'Estados Unidos', MX: 'México', EU: 'União Europeia', CN: 'China', BR: 'Brasil', OTHER: 'Outras' },
      matchesOnly: 'Correspondências', allScreened: 'Todas analisadas',
      lastUpdated: 'Atualizado em {d}', universe: '{n} empresas analisadas de {k} regiões · atualiza a cada 12 horas',
      building: 'Gerando a primeira análise. Leva cerca de um minuto…', refreshing: 'Atualização em andamento…',
      match: 'Atende às regras', noMatch: 'Não atende', insufficient: 'Dados insuficientes',
      qualityRules: 'Regras de qualidade (todas devem ser atendidas)', priceRules: 'Sinal de preço (pelo menos um)',
      details: 'Detalhes', add: 'Adicionar à carteira', inPortfolio: 'Na carteira',
      empty: 'Nenhuma empresa desta visão atende a todas as regras agora.',
      notAdvice: 'Correspondências são apenas informação, não recomendações de compra ou venda.',
      spotlightTag: 'Correspondências', spotlightLine: '{n} de {t} empresas analisadas atendem agora a todas as regras de qualidade e a um sinal de preço.',
      universeBy: 'Universo', failed: '{n} tickers não puderam ser atualizados e usam dados em cache.',
      footer: 'Apenas informação — não é recomendação de investimento.', terms: 'Termos', privacy: 'Privacidade', disclaimer: 'Aviso legal',
      local: 'local', financial: 'Banco / credor: ROE substitui o ROIC; índices de dívida não aplicados',
      lastFy: 'lucro do último exercício', noHoldings: 'Adicione posições para analisá-las no Radar de risco.', rule2: 'Regra',
    },
  };

  const LOCALES = { en: 'en-US', es: 'es-ES', pt: 'pt-BR' };
  let L = T.en;
  let locale = 'en-US';
  let lang = 'en';
  let research = null;
  let screen = null;
  let screenStatus = 'loading';
  let oppRegion = 'ALL';
  let oppView = 'matches';
  let TH = { why: 'Why I own it', exit: 'Exit rule', breached: 'My exit rule has been breached', save: 'Save thesis', edit: 'Edit thesis', empty: 'Not written yet', cancel: 'Cancel' };
  let onUpdate = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
  const num = (v, d = 1) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const pct = (v, d = 1, signed = false) => (signed && v > 0 ? '+' : '') + num(v, d) + (lang === 'es' ? '\u00a0%' : '%');
  const mult = (v) => num(v, 1) + 'x';
  const fmtDate = (d) => (d ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(String(d).length === 10 ? d + 'T12:00:00' : d)) : '');
  const fmtDateTime = (d) => (d ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(d)) : '');
  const money = (v, cur) => {
    if (v == null || !window.SF || window.SF.mode !== 'usd') return '';
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency: cur || 'USD', maximumFractionDigits: v >= 1000 ? 0 : 2 }).format(v); } catch { return num(v, 2) + ' ' + cur; }
  };

  function metricText(key, m) {
    if (!m) return { text: '—', note: L.reasons.not_reported };
    if (key === 'netDebtToFcf') {
      if (m.netCash) return { text: L.netCash, note: m.value != null ? mult(m.value) : '' };
      if (m.negativeFcf) return { text: L.negativeFcf, note: '' };
    }
    if (key === 'interestCoverage' && m.noDebtCost) return { text: L.noDebtCost, note: '' };
    if (m.value == null) return { text: '—', note: L.reasons[m.reason] || L.reasons.not_reported };
    switch (key) {
      case 'operatingMargin':
      case 'grossMargin': {
        const chg = m.changeBps != null ? ` (${m.changeBps >= 0 ? '+' : ''}${num(m.changeBps, 0)} ${L.bps})` : '';
        return { text: pct(m.value) + chg, note: m.prior != null ? fill(L.vsPrior, { v: pct(m.prior) }) : '' };
      }
      case 'netDebtToFcf':
      case 'interestCoverage':
      case 'evToFcf':
        return { text: mult(m.value), note: '' };
      case 'pe':
        return { text: mult(m.value), note: m.basis === 'lastFy' ? L.lastFy : '' };
      case 'fcfYield':
        return { text: pct(m.value, 1), note: '' };
      case 'valuationVsHistory':
        return { text: pct(m.value, 0, true), note: fill(L.yrs, { n: m.years }) };
      case 'drawdown52w':
        return { text: pct(m.value, 1, true), note: '' };
      case 'revenueGrowth':
      case 'revenueCagr3y':
        return { text: pct(m.value, 1, true), note: '' };
      default:
        return { text: pct(m.value), note: '' };
    }
  }

  function ruleText(key, rules) {
    const r = rules?.[key];
    const tpl = L.rule[key];
    if (!r || !tpl) return '';
    const f = r.flagBps != null ? -r.flagBps : r.flag;
    const m = r.monitorBps != null ? -r.monitorBps : r.monitor;
    return fill(tpl, { f: num(f, 0), m: num(m, 0) });
  }

  const dot = { flag: 'bg-rose-600', monitor: 'bg-amber-500', pass: 'bg-emerald-600', na: 'bg-zinc-300' };
  const tagCls = {
    flag: 'bg-rose-100 text-rose-800', monitor: 'bg-amber-100 text-amber-800', pass: 'bg-emerald-50 text-emerald-700', na: 'bg-zinc-100 text-zinc-500',
  };

  function statusPill(status, exitBreached) {
    if (exitBreached) return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-600 text-white">${esc(L.exitBreached)}</span>`;
    const cls = {
      'at-risk': 'bg-rose-50 text-rose-700 border-rose-200', monitor: 'bg-amber-50 text-amber-800 border-amber-200',
      intact: 'bg-emerald-50 text-emerald-700 border-emerald-200', 'no-data': 'bg-zinc-50 text-zinc-600 border-zinc-200', loading: 'bg-zinc-50 text-zinc-500 border-zinc-200',
    }[status] || 'bg-zinc-50 text-zinc-600 border-zinc-200';
    const d = { 'at-risk': 'bg-rose-600', monitor: 'bg-amber-500', intact: 'bg-emerald-600' }[status] || 'bg-zinc-400';
    return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}"><span class="w-1.5 h-1.5 rounded-full ${d}"></span>${esc(L.status[status] || status)}</span>`;
  }

  function sourcesOf(row) {
    const set = new Set();
    Object.values(row.metrics || {}).forEach((m) => String(m.source || '').split(' + ').filter(Boolean).forEach((s) => set.add(s)));
    if (row.fx?.source) set.add(row.fx.source);
    return [...set];
  }

  function provenance(row) {
    const bits = [];
    if (row.fiscalYear) bits.push(fill(L.fiscalYear, { d: fmtDate(row.fiscalYear) }));
    if (row.quoteTime) bits.push(fill(L.quoteAsOf, { d: fmtDate(row.quoteTime) }));
    const src = sourcesOf(row);
    return `<p class="text-[10.5px] text-zinc-400 leading-relaxed">${esc(bits.join(' · '))}${src.length ? ` · ${esc(L.sources)}: ${esc(src.join(', '))}` : ''}</p>`;
  }

  function listingLine(row) {
    const parts = [...new Set([row.exchange, row.currency, row.country].filter(Boolean))].map(esc);
    const px = money(row.price, row.currency);
    if (px) parts.push(px + (row.currency && row.currency !== 'USD' && row.priceUsd != null ? ` ≈ ${money(row.priceUsd, 'USD')}` : ''));
    return parts.join(' · ');
  }

  function rulesPanel(rules) {
    if (!rules) return '';
    const keys = ['operatingMargin', 'grossMargin', 'revenueGrowth', 'netDebtToFcf', 'interestCoverage', 'roic', 'roe', 'revenueCagr3y'];
    return `<details class="mt-1 text-xs text-zinc-600">
      <summary class="cursor-pointer font-semibold text-zinc-800">${esc(L.rulesTitle)}</summary>
      <p class="mt-2 leading-relaxed">${esc(L.rulesNote)}</p>
      <ul class="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-1">${keys.map((k) => `<li><span class="font-medium text-zinc-800">${esc(L.metrics[k])}:</span> ${esc(ruleText(k, rules))}</li>`).join('')}</ul>
    </details>`;
  }

  // ------------------------------------------------------------ Risk Radar
  const PILLAR_KEYS = (row) => ({
    moat: ['operatingMargin', 'grossMargin', 'revenueGrowth'],
    debt: row.isFinancial ? [] : ['netDebtToFcf', 'interestCoverage'],
    stagnation: [row.isFinancial ? 'roe' : 'roic', 'revenueCagr3y'],
  });

  function pillarHtml(row, pillar) {
    const keys = PILLAR_KEYS(row)[pillar];
    const st = row.pillarStatus?.[pillar] || 'na';
    const box = st === 'flag' ? 'bg-rose-50/40 border-rose-200' : st === 'monitor' ? 'bg-amber-50/40 border-amber-200' : 'bg-zinc-50 border-zinc-200/80';
    const lines = keys.length
      ? keys.map((k) => {
        const s = row.ruleStatus?.[k] || 'na';
        const { text, note } = metricText(k, row.metrics[k]);
        return `<li class="py-1.5 border-t border-zinc-100 first:border-0">
          <div class="flex items-start justify-between gap-2">
            <span class="flex items-center gap-1.5 text-[11px] text-zinc-600"><span class="w-1.5 h-1.5 rounded-full shrink-0 ${dot[s]}" aria-hidden="true"></span>${esc(L.metrics[k])}</span>
            <span class="text-[11px] font-mono font-semibold text-zinc-900 text-right tabular-nums">${esc(text)}</span>
          </div>
          ${note ? `<p class="text-[10.5px] text-zinc-400 pl-3">${esc(note)}</p>` : ''}
          <p class="text-[10.5px] text-zinc-400 pl-3">${esc(ruleText(k, research?.rules))}</p>
        </li>`;
      }).join('')
      : `<li class="text-[11px] text-zinc-500">${esc(L.financial)}</li>`;
    return `<div class="p-3.5 rounded-xl border ${box}">
      <div class="flex items-center justify-between gap-2 mb-1">
        <span class="text-xs font-semibold text-zinc-900">${esc(L.pillars[pillar])}</span>
        <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold ${tagCls[st]}">${esc(L.pillarTag[st])}</span>
      </div>
      <ul>${lines}</ul>
    </div>`;
  }

  function contextHtml(row) {
    const items = ['drawdown52w', 'valuationVsHistory', 'fcfMargin'].map((k) => {
      const { text, note } = metricText(k, row.metrics[k]);
      return `<div><span class="text-[10px] uppercase tracking-wider text-zinc-400 font-medium block">${esc(L.metrics[k])}</span>
        <span class="text-sm font-bold font-mono text-zinc-900 tabular-nums">${esc(text)}</span>
        ${note ? `<span class="block text-[10.5px] text-zinc-400">${esc(note)}</span>` : ''}</div>`;
    }).join('');
    return `<div class="mt-3 p-3 rounded-xl bg-white border border-zinc-200/90">
      <p class="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">${esc(L.priceContext)}</p>
      <div class="grid grid-cols-3 gap-2.5">${items}</div>
    </div>`;
  }

  function thesisHtml(h) {
    const t = TH;
    const id = esc(h.ticker);
    if (state.editingThesisTicker === h.ticker) {
      return `<div class="mt-4 p-4 rounded-xl bg-zinc-50 border border-zinc-300 space-y-3">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label for="edit-why-${id}" class="block text-[11px] font-medium text-zinc-700 mb-1">${esc(t.why)}</label>
            <textarea id="edit-why-${id}" rows="3" maxlength="1000" class="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs">${esc(h.whyIOwn)}</textarea></div>
          <div><label for="edit-exit-${id}" class="block text-[11px] font-medium text-zinc-700 mb-1">${esc(t.exit)}</label>
            <textarea id="edit-exit-${id}" rows="3" maxlength="1000" class="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs">${esc(h.exitTrigger)}</textarea></div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label class="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
            <input id="edit-breached-${id}" type="checkbox" ${h.exitBreached ? 'checked' : ''} class="w-4 h-4 accent-zinc-900" />
            <span>${esc(t.breached)}</span>
          </label>
          <div class="flex items-center gap-2">
            <button type="button" onclick="cancelEditThesis()" class="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700">${esc(t.cancel)}</button>
            <button type="button" onclick="saveEditedThesis('${id}')" class="px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold">${esc(t.save)}</button>
          </div>
        </div>
      </div>`;
    }
    return `<div class="mt-4 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 text-xs">
        <div><span class="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 block mb-0.5">${esc(t.why)}</span>
          <p class="${h.whyIOwn ? 'text-zinc-700' : 'text-zinc-500 italic'} leading-relaxed">${esc(h.whyIOwn || t.empty)}</p></div>
        <div><span class="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 block mb-0.5">${esc(t.exit)}</span>
          <p class="${h.exitBreached ? 'text-rose-700 font-medium' : h.exitTrigger ? 'text-zinc-700' : 'text-zinc-500 italic'} leading-relaxed">${esc(h.exitTrigger || t.empty)}</p></div>
      </div>
      <button type="button" onclick="startEditThesis('${id}')" class="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-800 shrink-0 self-start lg:self-center">${esc(t.edit)}</button>
    </div>`;
  }

  function rowFor(ticker) {
    return research?.rows?.find((r) => r.ticker === ticker) ?? null;
  }

  function statusOf(h) {
    if (!research) return 'loading';
    const r = rowFor(h.ticker);
    if (!r || r.error) return 'no-data';
    return r.overall;
  }

  function renderRiskRadarPage() {
    setText('rr-badge', L.rrBadge);
    setText('rr-title', L.rrTitle);
    setText('rr-intro', L.rrIntro);
    const meta = document.getElementById('rr-meta');
    if (meta) meta.innerHTML = research ? rulesPanel(research.rules) + `<p class="mt-2 text-[11px] text-amber-800">${esc(L.notAdvice)}</p>` : `<p class="text-xs text-zinc-500" role="status">${esc(L.loading)}</p>`;

    const total = getPortfolioTotal();
    const counts = { All: state.holdings.length, ActionRequired: 0, Intact: 0 };
    state.holdings.forEach((h) => {
      const s = statusOf(h);
      if (h.exitBreached || s === 'at-risk' || s === 'monitor') counts.ActionRequired++;
      else if (s === 'intact') counts.Intact++;
    });
    const pills = document.getElementById('risk-filter-pills');
    pills.innerHTML = Object.keys(counts).map((f) => {
      const active = state.selectedRiskFilter === f;
      return `<button onclick="setRiskFilter('${f}')" aria-pressed="${active}" class="px-3 py-1.5 rounded-lg text-xs border ${active ? 'bg-zinc-900 text-white border-zinc-900 font-semibold' : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100 font-medium'}">${esc(fill(L.filters[f], { n: counts[f] }))}</button>`;
    }).join('');

    const priority = { 'at-risk': 0, monitor: 1, 'no-data': 2, loading: 2, intact: 3 };
    let visible = [...state.holdings].sort((a, b) => (a.exitBreached ? -1 : priority[statusOf(a)]) - (b.exitBreached ? -1 : priority[statusOf(b)]));
    if (state.selectedRiskFilter === 'ActionRequired') visible = visible.filter((h) => h.exitBreached || ['at-risk', 'monitor'].includes(statusOf(h)));
    else if (state.selectedRiskFilter === 'Intact') visible = visible.filter((h) => !h.exitBreached && statusOf(h) === 'intact');

    if (!state.holdings.length) {
      document.getElementById('risk-radar-cards-list').innerHTML = `<p class="bg-white rounded-xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500">${esc(L.noHoldings)}</p>`;
      return;
    }
    document.getElementById('risk-radar-cards-list').innerHTML = visible.map((h) => {
      const r = rowFor(h.ticker);
      const s = statusOf(h);
      const weight = total > 0 ? (Number(h.value) / total) * 100 : 0;
      const border = h.exitBreached || s === 'at-risk' ? 'border-rose-300/90' : s === 'monitor' ? 'border-amber-300/80' : 'border-zinc-200';
      let body;
      if (s === 'loading') body = `<div class="mt-4 h-24 rounded-xl bg-zinc-100 animate-pulse" aria-hidden="true"></div>`;
      else if (!r || r.error || !r.metrics) body = `<p class="mt-4 text-xs text-zinc-500">${esc(L.unavailable)}</p>`;
      else {
        body = `<div translate="no">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">${['moat', 'debt', 'stagnation'].map((p) => pillarHtml(r, p)).join('')}</div>
          ${contextHtml(r)}
          <div class="mt-2">${provenance(r)}</div>
        </div>`;
      }
      return `<article class="bg-white rounded-xl border ${border} p-5 shadow-2xs" aria-label="${esc(h.ticker)}">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-100">
          <div class="flex items-center gap-3 flex-wrap min-w-0">
            <button type="button" class="sf-ticker text-base font-bold text-zinc-900" data-stock="${esc(h.ticker)}" translate="no">${esc(h.ticker)}</button>
            <span class="text-sm font-medium text-zinc-700" translate="no">${esc(r?.name || h.name)}</span>
            <span class="px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-zinc-100 text-zinc-700 tabular-nums" translate="no">${esc(pct(weight))}</span>
            <span translate="no">${statusPill(s, h.exitBreached)}</span>
          </div>
          ${r && !r.error ? `<span class="text-[11px] text-zinc-500" translate="no">${listingLine(r)}</span>` : ''}
        </div>
        ${body}
        ${thesisHtml(h)}
      </article>`;
    }).join('');
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  // ------------------------------------------------------------ Opportunities
  function screenRuleLine(id, ok, rules, isPrice) {
    const val = {
      roic: rules.minRoic, roe: rules.minRoe, operatingMargin: rules.maxMarginDeclineBps, netDebtToFcf: rules.maxNetDebtToFcf,
      interestCoverage: rules.minInterestCoverage, revenueCagr3y: rules.minRevenueCagr, drawdown52w: Math.abs(rules.drawdown), valuationVsHistory: Math.abs(rules.discountVsHistory),
    }[id];
    const icon = ok === true ? '<span class="text-emerald-700 font-bold" aria-hidden="true">✓</span>' : ok === false ? '<span class="text-rose-600 font-bold" aria-hidden="true">✗</span>' : '<span class="text-zinc-400 font-bold" aria-hidden="true">?</span>';
    const sr = ok === true ? L.pillarTag.pass : ok === false ? L.noMatch : L.pillarTag.na;
    return `<li class="flex items-start gap-1.5 ${isPrice && ok !== true ? 'text-zinc-400' : ''}">${icon}<span>${esc(fill(L.screenRule[id], { v: num(val, 0) }))}<span class="sr-only"> — ${esc(sr)}</span></span></li>`;
  }

  function oppCard(o, rules) {
    const inPort = state.holdings.some((h) => h.ticker.toUpperCase() === o.symbol.toUpperCase());
    const verdict = o.screen.match ? ['bg-emerald-50 text-emerald-700 border-emerald-200', L.match] : o.screen.unknown.length ? ['bg-zinc-50 text-zinc-600 border-zinc-200', L.insufficient] : ['bg-zinc-50 text-zinc-500 border-zinc-200', L.noMatch];
    const metricKeys = [o.isFinancial ? 'roe' : 'roic', 'operatingMargin', o.isFinancial ? 'fcfMargin' : 'netDebtToFcf', 'revenueCagr3y', 'drawdown52w', 'valuationVsHistory'];
    return `<article class="bg-white rounded-xl border ${o.screen.match ? 'border-emerald-200' : 'border-zinc-200'} p-5 flex flex-col justify-between shadow-2xs">
      <div>
        <div class="flex items-start justify-between gap-3 mb-2">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <button type="button" class="sf-ticker text-base font-bold text-zinc-900" data-stock="${esc(o.symbol)}">${esc(o.symbol)}</button>
              <span class="text-sm font-medium text-zinc-700">${esc(o.name)}</span>
              ${inPort ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">${esc(L.inPortfolio)}</span>` : ''}
            </div>
            <p class="text-[11px] text-zinc-500 mt-0.5">${listingLine(o)}${o.sector ? ' · ' + esc(o.sector) : ''}</p>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${verdict[0]}">${esc(verdict[1])}</span>
        </div>
        <div class="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-zinc-50 border border-zinc-200/80 my-3 tabular-nums">
          ${metricKeys.map((k) => { const { text } = metricText(k, o.metrics[k]); return `<div><span class="text-[10px] uppercase tracking-wider text-zinc-400 font-medium block leading-tight">${esc(L.metrics[k])}</span><span class="text-[13px] font-bold font-mono text-zinc-900 mt-0.5 block">${esc(text)}</span></div>`; }).join('')}
        </div>
        <div class="grid sm:grid-cols-2 gap-3 text-[11px] text-zinc-700">
          <div><p class="font-semibold text-zinc-900 mb-1">${esc(L.qualityRules)}</p><ul class="space-y-0.5">${o.screen.quality.map((x) => screenRuleLine(x.id, x.ok, rules)).join('')}</ul></div>
          <div><p class="font-semibold text-zinc-900 mb-1">${esc(L.priceRules)}</p><ul class="space-y-0.5">${['drawdown52w', 'valuationVsHistory'].map((id) => screenRuleLine(id, o.screen.priceSignals.includes(id) ? true : o.metrics[id]?.value == null ? null : false, rules, true)).join('')}</ul></div>
        </div>
      </div>
      <div class="mt-4 pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0 flex-1">${provenance(o)}</div>
        <button onclick="openOpportunityDrawer('${esc(o.symbol)}')" class="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium shrink-0">${esc(L.details)} →</button>
      </div>
    </article>`;
  }

  function renderOpportunitiesPage() {
    setText('opp-badge', L.oppBadge);
    setText('opp-title', L.oppTitle);
    setText('opp-intro', L.oppIntro);
    const meta = document.getElementById('opp-meta');
    const pills = document.getElementById('opp-filter-pills');
    const grid = document.getElementById('opportunities-grid');
    if (!screen) {
      meta.innerHTML = '';
      pills.innerHTML = '';
      grid.innerHTML = `<div class="md:col-span-2 bg-white rounded-xl border border-zinc-200 p-6 text-sm text-zinc-500" role="status">
        <div class="h-3 w-40 rounded bg-zinc-100 animate-pulse mb-3"></div>${esc(screenStatus === 'building' ? L.building : L.loading)}</div>`;
      return;
    }
    const rules = screen.rules;
    const regionsCount = Object.keys(screen.universe || {}).length;
    meta.innerHTML = `<p class="text-[11px] text-zinc-600"><span class="font-semibold text-zinc-800">${esc(fill(L.lastUpdated, { d: fmtDateTime(screen.updatedAt) }))}</span> · ${esc(fill(L.universe, { n: screen.rows.length, k: regionsCount }))}${screen.running ? ' · ' + esc(L.refreshing) : ''}</p>
      ${screen.failed ? `<p class="text-[11px] text-amber-800">${esc(fill(L.failed, { n: screen.failed }))}</p>` : ''}
      <details class="mt-1 text-xs text-zinc-600"><summary class="cursor-pointer font-semibold text-zinc-800">${esc(L.rulesTitle)}</summary>
        <p class="mt-2 leading-relaxed">${esc(L.rulesNote)}</p>
        <p class="mt-2 font-semibold text-zinc-800">${esc(L.qualityRules)}</p>
        <ul class="list-disc pl-4">${['roic', 'roe', 'operatingMargin', 'netDebtToFcf', 'interestCoverage', 'revenueCagr3y'].map((id) => `<li>${esc(fill(L.screenRule[id], { v: num(Math.abs({ roic: rules.minRoic, roe: rules.minRoe, operatingMargin: rules.maxMarginDeclineBps, netDebtToFcf: rules.maxNetDebtToFcf, interestCoverage: rules.minInterestCoverage, revenueCagr3y: rules.minRevenueCagr }[id]), 0) }))}</li>`).join('')}</ul>
        <p class="mt-2 font-semibold text-zinc-800">${esc(L.priceRules)}</p>
        <ul class="list-disc pl-4"><li>${esc(fill(L.screenRule.drawdown52w, { v: num(Math.abs(rules.drawdown), 0) }))}</li><li>${esc(fill(L.screenRule.valuationVsHistory, { v: num(Math.abs(rules.discountVsHistory), 0) }))}</li></ul>
        <p class="mt-2 font-semibold text-zinc-800">${esc(L.universeBy)}</p>
        <ul class="list-disc pl-4">${Object.entries(screen.universe).map(([k, u]) => `<li>${esc(L.regions[k])}: ${esc(u.index)} (${u.count})</li>`).join('')}</ul>
      </details>
      <p class="mt-2 text-[11px] text-amber-800">${esc(L.notAdvice)}</p>`;

    const inRegion = (r) => oppRegion === 'ALL' || r.region === oppRegion;
    const regions = ['ALL', 'US', 'MX', 'EU', 'CN', 'BR', 'OTHER'];
    pills.innerHTML = `<div class="flex flex-wrap gap-1.5" role="group" aria-label="Region">${regions.map((k) => {
      const n = screen.rows.filter((r) => (k === 'ALL' || r.region === k) && r.screen.match).length;
      const active = oppRegion === k;
      return `<button data-region="${k}" aria-pressed="${active}" onclick="SFResearch.setRegion('${k}')" class="px-3 py-1.5 rounded-lg text-xs border ${active ? 'bg-zinc-900 text-white border-zinc-900 font-semibold' : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100 font-medium'}">${esc(L.regions[k])} <span class="opacity-70">${n}</span></button>`;
    }).join('')}</div>
    <div class="mt-2 inline-flex rounded-lg border border-zinc-200 p-0.5 bg-zinc-50" role="group">
      ${[['matches', L.matchesOnly], ['all', L.allScreened]].map(([v, label]) => `<button data-view="${v}" aria-pressed="${oppView === v}" onclick="SFResearch.setView('${v}')" class="px-2.5 py-1 rounded-md text-[11px] font-semibold ${oppView === v ? 'bg-white shadow-sm text-zinc-900' : 'text-zinc-500'}">${esc(label)}</button>`).join('')}
    </div>`;

    let list = screen.rows.filter(inRegion);
    if (oppView === 'matches') list = list.filter((r) => r.screen.match);
    const rank = (r) => (r.screen.match ? 0 : r.screen.unknown.length ? 2 : 1);
    list.sort((a, b) => rank(a) - rank(b) || (a.metrics.drawdown52w?.value ?? 0) - (b.metrics.drawdown52w?.value ?? 0));
    grid.innerHTML = list.length ? list.map((o) => oppCard(o, rules)).join('') : `<p class="md:col-span-2 bg-white rounded-xl border border-zinc-200 p-6 text-sm text-zinc-500">${esc(L.empty)}</p>`;
  }

  function findOpp(symbol) {
    const s = String(symbol).toUpperCase();
    return screen?.rows?.find((r) => r.symbol.toUpperCase() === s) ?? research?.rows?.find((r) => r.ticker.toUpperCase() === s || r.symbol?.toUpperCase() === s) ?? null;
  }

  function openOpportunityDrawer(symbol) {
    const o = findOpp(symbol);
    if (!o || !o.metrics) return;
    const keys = ['operatingMargin', 'grossMargin', 'revenueGrowth', 'revenueCagr3y', o.isFinancial ? 'roe' : 'roic', 'netDebtToFcf', 'interestCoverage', 'fcfMargin', 'valuationVsHistory', 'drawdown52w'];
    document.getElementById('drawer-header-content').innerHTML = `<div translate="no">
      <div class="flex items-center gap-2 flex-wrap"><span class="text-lg font-bold text-zinc-900">${esc(o.symbol)}</span>${o.screen ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${o.screen.match ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-zinc-100 text-zinc-700 border-zinc-200'}">${esc(o.screen.match ? L.match : o.screen.unknown.length ? L.insufficient : L.noMatch)}</span>` : ''}</div>
      <p class="text-xs text-zinc-500 mt-0.5">${esc(o.name)} · ${listingLine(o)}</p></div>`;
    document.getElementById('drawer-body').innerHTML = `<div translate="no" class="space-y-3">
      <table class="w-full text-xs"><caption class="sr-only">${esc(o.name)}</caption><tbody>
      ${keys.map((k) => {
        const m = o.metrics[k];
        const { text, note } = metricText(k, m);
        const s = o.ruleStatus?.[k];
        return `<tr class="border-b border-zinc-100 align-top">
          <th scope="row" class="py-2 pr-2 text-left font-medium text-zinc-700">${s ? `<span class="inline-block w-1.5 h-1.5 rounded-full mr-1.5 ${dot[s]}" aria-hidden="true"></span>` : ''}${esc(L.metrics[k])}
            ${ruleText(k, research?.rules) ? `<span class="block text-[10.5px] font-normal text-zinc-400">${esc(ruleText(k, research.rules))}</span>` : ''}</th>
          <td class="py-2 text-right"><span class="font-mono font-semibold text-zinc-900">${esc(text)}</span>${note ? `<span class="block text-[10.5px] text-zinc-400">${esc(note)}</span>` : ''}
            ${m?.source ? `<span class="block text-[10px] text-zinc-400">${esc(m.source)}${m.asOf ? ' · ' + esc(fmtDate(m.asOf)) : ''}</span>` : ''}</td></tr>`;
      }).join('')}
      </tbody></table>
      ${provenance(o)}
      <p class="text-[11px] text-amber-800">${esc(L.notAdvice)}</p>
    </div>`;
    const owned = state.holdings.some((h) => h.ticker.toUpperCase() === o.symbol.toUpperCase());
    document.getElementById('drawer-footer').innerHTML = `<div translate="no" class="flex items-center justify-between gap-2">
      ${owned ? `<span class="text-xs font-medium text-emerald-700">✓ ${esc(L.inPortfolio)}</span>` : `<button onclick="SFResearch.addToPortfolio('${esc(o.symbol)}')" class="px-4 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-900">+ ${esc(L.add)}</button>`}
      <button onclick="closeDrawer()" class="px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium">✕</button></div>`;
    showDrawer();
  }

  function addToPortfolio(symbol) {
    const o = findOpp(symbol);
    closeDrawer();
    openAddPositionModal();
    const t = document.getElementById('input-ticker');
    const n = document.getElementById('input-name');
    if (t) t.value = o?.symbol ?? symbol;
    if (n) n.value = o?.name ?? '';
  }

  function renderSpotlight() {
    const el = document.getElementById('dashboard-opp-spotlight-banner');
    if (!el || !screen) return;
    const matches = screen.rows.filter((r) => r.screen.match).sort((a, b) => (a.metrics.drawdown52w?.value ?? 0) - (b.metrics.drawdown52w?.value ?? 0));
    const top = matches.slice(0, 3);
    el.innerHTML = `<div translate="no" class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="px-1.5 rounded text-[10px] font-semibold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200/80">${esc(L.spotlightTag)}</span>
          ${top.map((o) => `<button onclick="openOpportunityDrawer('${esc(o.symbol)}')" class="text-xs font-bold text-zinc-900 hover:underline">${esc(o.symbol)}</button>`).join('<span class="text-zinc-300">·</span>')}
        </div>
        <p class="text-[11px] text-zinc-500 mt-0.5">${esc(fill(L.spotlightLine, { n: matches.length, t: screen.rows.length }))}</p>
      </div>
      <button onclick="switchTab('opportunities')" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-xs font-semibold text-zinc-900 shrink-0 self-start sm:self-center">${esc(L.oppTitle)} →</button>
    </div>`;
  }

  function rerender() {
    try { onUpdate?.(); } catch (e) { console.error(e); }
  }

  function metricTable(row, keys) {
    return `<table class="w-full text-xs"><caption class="sr-only">${esc(row.name)}</caption><tbody>${keys.map((k) => {
      const m = row.metrics?.[k];
      const { text, note } = metricText(k, m);
      const s = row.ruleStatus?.[k];
      return `<tr class="border-b border-zinc-100 last:border-0 align-top">
        <th scope="row" class="py-2 pr-2 text-left font-medium text-zinc-700">${s ? `<span class="inline-block w-1.5 h-1.5 rounded-full mr-1.5 ${dot[s]}" aria-hidden="true"></span>` : ''}${esc(L.metrics[k])}</th>
        <td class="py-2 text-right"><span class="font-mono font-semibold text-zinc-900">${esc(text)}</span>${note ? `<span class="block text-[10.5px] text-zinc-500">${esc(note)}</span>` : ''}
          ${m?.source ? `<span class="block text-[10px] text-zinc-500">${esc(m.source)}${m.asOf ? ' · ' + esc(fmtDate(m.asOf)) : ''}</span>` : ''}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  async function load() {
    const get = (u) => fetch(u, { headers: { accept: 'application/json' } });
    get('/api/research').then((r) => (r.ok ? r.json() : null)).then((d) => { research = d || { rows: [], rules: null }; rerender(); }).catch(() => { research = { rows: [] }; rerender(); });
    const loadScreen = async (attempt = 0) => {
      try {
        const res = await get('/api/opportunities');
        if (res.status === 202) { screenStatus = 'building'; rerender(); if (attempt < 20) setTimeout(() => loadScreen(attempt + 1), 8000); return; }
        screen = res.ok ? await res.json() : null;
        screenStatus = screen ? 'ready' : 'error';
        rerender();
      } catch { screenStatus = 'error'; }
    };
    loadScreen();
  }

  function install(language, opts = {}) {
    onUpdate = opts.onUpdate ?? null;
    if (opts.thesis) TH = { ...TH, ...opts.thesis, cancel: opts.cancel ?? TH.cancel };
    lang = ['en', 'es', 'pt'].includes(language) ? language : 'en';
    L = T[lang];
    locale = LOCALES[lang];
    document.documentElement.lang = lang;
    window.renderRiskRadarPage = renderRiskRadarPage;
    window.renderOpportunitiesPage = renderOpportunitiesPage;
    window.openOpportunityDrawer = openOpportunityDrawer;
    setText('sf-footer-note', L.footer);
    setText('sf-footer-terms', L.terms);
    setText('sf-footer-privacy', L.privacy);
    setText('sf-footer-disclaimer', L.disclaimer);
  }

  return {
    install,
    load,
    renderSpotlight,
    setRegion(k) { oppRegion = k; renderOpportunitiesPage(); },
    setView(v) { oppView = v; renderOpportunitiesPage(); },
    addToPortfolio,
    get research() { return research; },
    metricTable,
    statusPill,
    listingLine,
    reasonText: (r) => (r ? L.reasons[r] ?? '' : ''),
    unavailableText: () => L.unavailable,
    get screen() { return screen; },
  };
})();
