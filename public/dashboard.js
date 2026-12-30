// SignalFolio dashboard. Everything shown comes from the signed-in user's portfolio and free data
// sources via the API; nothing is sample data. Missing data is shown as "—" with the reason.
(() => {
  const D = {
    en: {
      skip: 'Skip to content', close: 'Close', cancel: 'Cancel', retry: 'Try again', loading: 'Loading…', save: 'Save', remove: 'Remove', edit: 'Edit', na: '—',
      tabs: { overview: 'Overview', performance: 'Performance', 'risk-radar': 'Risk Radar', opportunities: 'Opportunities', journal: 'Journal', alerts: 'Alerts' },
      settings: 'Settings', signOut: 'Sign out', language: 'Language', theme: 'Theme', themeSystem: 'System', themeLight: 'Light', themeDark: 'Dark',
      strip: {
        value: 'Portfolio value', privacy: 'Display', privacyValue: 'Privacy · % only', today: 'Today', ytd: 'YTD vs SPY', ytdHint: 'Today’s weights held since Jan 1, from daily closes. Not your actual trades.',
        gain: 'Gain vs net invested', holdings: 'Holdings', attention: '{n} need attention', band: '{n} outside target band', allClear: 'All holdings within rules',
      },
      empty: {
        title: 'Your portfolio is empty', body: 'Add your holdings to see allocation, concentration, valuation, filings and news, all from live data.',
        add: '+ Add a holding', settings: 'Enter holdings in Settings',
      },
      alloc: {
        title: 'Allocation vs. target', subtitle: 'Weights from current values. Band: ±5 points or ±25% of the target, whichever is smaller.',
        editTargets: 'Edit targets', saveTargets: 'Save targets', rebalance: 'Cash plan', sum: 'Targets total {v}', sumBad: 'Targets total {v}: must be 100%',
        holding: 'Holding', weightTarget: 'Weight / target', drift: 'Drift', pe: 'P/E', fcfYield: 'FCF yield', status: 'Status',
        above: 'Above band', below: 'Below band', within: 'Within band', none: 'No target', addHolding: '+ Add holding', manage: 'Edit holdings in Settings',
        noTargets: 'No targets set yet. Use “Edit targets” to add them (they must total 100%).',
        valNote: 'P/E is trailing (last 12 months, or last fiscal year). FCF yield = last fiscal-year free cash flow ÷ market value.',
      },
      conc: {
        title: 'Concentration', subtitle: 'Computed from your holdings’ current weights.', largest: 'Largest position', top5: 'Top 5', effective: 'Effective number of holdings',
        effectiveHint: '1 ÷ sum of squared weights', sector: 'Sector', country: 'Country', currency: 'Currency', unknown: 'Not available',
        flagStock: '{label} is {w} of the portfolio (above {limit}).', flagSector: '{label} is {w} of the portfolio (above {limit}).', flagCountry: '{label} is {w} of the portfolio (above {limit}).',
        noFlags: 'No position above {s}, sector above {c} or country above {k}.', waiting: 'Loading sector and country data…',
      },
      events: {
        title: 'Earnings & filings', subtitle: 'Next earnings date and latest SEC filings for each holding.', next: 'Next earnings', last: 'Last results', filing: 'Latest filing',
        est: 'estimated', confirmed: 'announced', inDays: 'in {n} d', today: 'today', none: 'Not available from free sources',
        srcNasdaq: 'Date published by Nasdaq', srcSec: 'Estimated: one year after last year’s matching earnings release (SEC 8-K)',
        footer: 'Sources: Nasdaq (published dates) and SEC EDGAR. Estimated dates can change.',
        items: { results: 'Results', material_agreement: 'Material agreement', bankruptcy: 'Bankruptcy', acquisition: 'Acquisition or sale', restructuring: 'Restructuring', impairment: 'Impairment', auditor_change: 'Auditor change', restatement: 'Restatement', officer_change: 'Director or officer change', shareholder_vote: 'Shareholder vote', reg_fd: 'Disclosure (Reg FD)', other_event: 'Other event' },
        forms: { '10-K': 'Annual report', '10-Q': 'Quarterly report', '8-K': 'Current report', '20-F': 'Annual report', '40-F': 'Annual report', '6-K': 'Foreign issuer report' },
      },
      news: { title: 'News for your holdings', subtitle: 'Latest headlines, newest first.', all: 'All', none: 'No recent headlines for your holdings.', footer: 'Headlines from Yahoo Finance RSS (English). Shown as published; not rated by SignalFolio.', count: '{n} headlines' },
      perf: {
        title: 'Today’s portfolio vs. benchmarks', subtitle: 'How your current weights would have performed if held, unchanged, over the period. Uses adjusted daily closes (dividends reinvested). This is not your actual return: SignalFolio does not record trades or deposits.',
        portfolio: 'Your weights', spy: 'S&P 500 (SPY)', qqq: 'Nasdaq-100 (QQQ)', diff: 'Difference vs SPY', coverage: '{p} of the portfolio has price history for this period. Not included: {list}.',
        local: 'Non-US listings ({list}) are measured in their local currency.', contrib: 'Contribution by holding', ret: 'Return', contribution: 'Contribution', weight: 'Weight',
        unavailable: 'Price history is unavailable right now.', source: 'Source: {s}. Base date {d}.', empty: 'Add holdings to compare your portfolio with the market.',
      },
      journal: {
        title: 'Decision journal', subtitle: 'Record why you buy, sell or hold. Price and P/E are filled in when available. At 6 and 12 months the note is compared with the shares and with SPY.', add: 'Log a decision',
        ticker: 'Ticker', action: 'Action', price: 'Price at entry', note: 'Reason', notePh: 'Why now? What would prove you wrong?', save: 'Save entry',
        actions: { Buy: 'Buy', Add: 'Add', Trim: 'Trim', Sell: 'Sell', Hold: 'Hold', Note: 'Note', Plan: 'Plan' },
        since: 'Since entry', peAt: 'P/E at entry', empty: 'No entries yet. Logging decisions makes it easier to review them honestly later.', del: 'Delete', confirmDel: 'Delete this entry?', saved: 'Entry saved.', required: 'Enter a ticker and a reason.',
        reviewPending: '{m}-month check on {d}.', reviewMissing: '{m}-month comparison is unavailable because a past price is missing.',
        reviewError: 'Past prices could not be loaded. No comparison is shown.', reviewLoading: 'Checking past prices…',
      },
      add: {
        title: 'Add a holding', subtitle: 'It appears in every view as soon as live data loads.', ticker: 'Ticker', target: 'Target (%) · optional', name: 'Company name',
        valueUsd: 'Position value (USD)', valuePct: 'Weight after adding (%)', submit: 'Add holding', err: 'Enter a ticker and a positive value.', errPct: 'Enter a weight between 0.5 and 90.',
        added: 'Added {t}.', targetsNote: 'Added {t}. Targets now total {v}: adjust them so they add up to 100%.',
      },
      drawer: {
        weight: 'Weight', target: 'Target', value: 'Value', price: 'Price', valuation: 'Valuation & quality', filings: 'Recent SEC filings', news: 'Recent headlines', thesis: 'Your thesis',
        why: 'Why I own it', exit: 'Exit rule', noThesis: 'No thesis written yet.', editThesis: 'Edit in Risk Radar', remove: 'Remove holding', confirmRemove: 'Remove {t} from your portfolio?', removed: 'Removed {t}.',
        noFilings: 'No SEC filings (not an SEC filer).', noNews: 'No recent headlines.', open: 'Open',
      },
      plan: {
        title: 'Cash plan', subtitle: 'Where new money would go to move your portfolio toward your targets, without selling anything.', cashUsd: 'New cash (USD)', cashPct: 'New cash (% of portfolio)',
        holding: 'Holding', now: 'Now', after: 'After', target: 'Target', amount: 'Amount', noTargets: 'Set targets first (Overview → Edit targets).',
        nothing: 'Enter an amount to see the plan.', months: 'Without selling, monthly contributions of {a} would bring {t} back to its target in about {n} months.',
        withinAll: 'Every holding is within its target band.', note: 'This is arithmetic on your own targets, not advice. No trades are placed and no taxes are estimated.', log: 'Save plan to journal', logged: 'Plan saved to your journal.',
        monthly: 'Monthly contribution (optional)', planNote: 'Cash plan: {list}',
      },
      thesis: { why: 'Why I own it', exit: 'Exit rule', breached: 'My exit rule has been breached', save: 'Save thesis', edit: 'Edit thesis', empty: 'Not written yet' },
      err: { load: 'Couldn’t load this data.', save: 'Couldn’t save your changes. They will be retried.' },
      toast: { targetsSaved: 'Targets saved.', targetsBad: 'Targets must add up to 100% before saving.' },
    },
    es: {
      skip: 'Saltar al contenido', close: 'Cerrar', cancel: 'Cancelar', retry: 'Reintentar', loading: 'Cargando…', save: 'Guardar', remove: 'Quitar', edit: 'Editar', na: '—',
      tabs: { overview: 'Resumen', performance: 'Rendimiento', 'risk-radar': 'Radar de riesgos', opportunities: 'Oportunidades', journal: 'Diario', alerts: 'Alertas' },
      settings: 'Configuración', signOut: 'Cerrar sesión', language: 'Idioma', theme: 'Tema', themeSystem: 'Sistema', themeLight: 'Claro', themeDark: 'Oscuro',
      strip: {
        value: 'Valor de la cartera', privacy: 'Visualización', privacyValue: 'Privado · solo %', today: 'Hoy', ytd: 'En el año vs SPY', ytdHint: 'Pesos de hoy mantenidos desde el 1 de enero, con cierres diarios. No son tus operaciones reales.',
        gain: 'Ganancia vs capital invertido', holdings: 'Posiciones', attention: '{n} requieren atención', band: '{n} fuera de la banda objetivo', allClear: 'Todas las posiciones dentro de las reglas',
      },
      empty: {
        title: 'Tu cartera está vacía', body: 'Añade tus posiciones para ver asignación, concentración, valoración, informes y noticias con datos en vivo.',
        add: '+ Añadir una posición', settings: 'Introducir posiciones en Configuración',
      },
      alloc: {
        title: 'Asignación vs. objetivo', subtitle: 'Pesos según los valores actuales. Banda: ±5 puntos o ±25 % del objetivo, lo que sea menor.',
        editTargets: 'Editar objetivos', saveTargets: 'Guardar objetivos', rebalance: 'Plan de aportes', sum: 'Objetivos suman {v}', sumBad: 'Objetivos suman {v}: deben sumar 100 %',
        holding: 'Posición', weightTarget: 'Peso / objetivo', drift: 'Desvío', pe: 'PER', fcfYield: 'Rend. FCL', status: 'Estado',
        above: 'Por encima de la banda', below: 'Por debajo de la banda', within: 'Dentro de la banda', none: 'Sin objetivo', addHolding: '+ Añadir posición', manage: 'Editar posiciones en Configuración',
        noTargets: 'Aún no hay objetivos. Usa «Editar objetivos» para añadirlos (deben sumar 100 %).',
        valNote: 'El PER es histórico (últimos 12 meses o último ejercicio). Rend. FCL = flujo de caja libre del último ejercicio ÷ valor de mercado.',
      },
      conc: {
        title: 'Concentración', subtitle: 'Calculada con los pesos actuales de tus posiciones.', largest: 'Mayor posición', top5: 'Top 5', effective: 'Número efectivo de posiciones',
        effectiveHint: '1 ÷ suma de los pesos al cuadrado', sector: 'Sector', country: 'País', currency: 'Divisa', unknown: 'No disponible',
        flagStock: '{label} supone {w} de la cartera (más de {limit}).', flagSector: '{label} supone {w} de la cartera (más de {limit}).', flagCountry: '{label} supone {w} de la cartera (más de {limit}).',
        noFlags: 'Ninguna posición supera {s}, ningún sector {c} y ningún país {k}.', waiting: 'Cargando datos de sector y país…',
      },
      events: {
        title: 'Resultados e informes', subtitle: 'Próxima fecha de resultados y últimos informes ante la SEC de cada posición.', next: 'Próximos resultados', last: 'Últimos resultados', filing: 'Último informe',
        est: 'estimada', confirmed: 'anunciada', inDays: 'en {n} d', today: 'hoy', none: 'No disponible en fuentes gratuitas',
        srcNasdaq: 'Fecha publicada por Nasdaq', srcSec: 'Estimada: un año después de la publicación de resultados equivalente del año pasado (8-K de la SEC)',
        footer: 'Fuentes: Nasdaq (fechas publicadas) y SEC EDGAR. Las fechas estimadas pueden cambiar.',
        items: { results: 'Resultados', material_agreement: 'Acuerdo relevante', bankruptcy: 'Quiebra', acquisition: 'Compra o venta', restructuring: 'Reestructuración', impairment: 'Deterioro', auditor_change: 'Cambio de auditor', restatement: 'Reexpresión', officer_change: 'Cambio de consejero o directivo', shareholder_vote: 'Votación de accionistas', reg_fd: 'Divulgación (Reg FD)', other_event: 'Otro hecho' },
        forms: { '10-K': 'Informe anual', '10-Q': 'Informe trimestral', '8-K': 'Hecho relevante', '20-F': 'Informe anual', '40-F': 'Informe anual', '6-K': 'Informe de emisor extranjero' },
      },
      news: { title: 'Noticias de tus posiciones', subtitle: 'Titulares más recientes primero.', all: 'Todas', none: 'No hay titulares recientes para tus posiciones.', footer: 'Titulares de Yahoo Finance RSS (en inglés). Se muestran tal como se publican; SignalFolio no los califica.', count: '{n} titulares' },
      perf: {
        title: 'Tu cartera actual vs. índices', subtitle: 'Cómo habrían rendido tus pesos actuales si se hubieran mantenido sin cambios durante el periodo. Usa cierres diarios ajustados (dividendos reinvertidos). No es tu rentabilidad real: SignalFolio no registra operaciones ni aportes.',
        portfolio: 'Tus pesos', spy: 'S&P 500 (SPY)', qqq: 'Nasdaq-100 (QQQ)', diff: 'Diferencia vs SPY', coverage: 'El {p} de la cartera tiene historial de precios en este periodo. No incluidos: {list}.',
        local: 'Los valores no estadounidenses ({list}) se miden en su divisa local.', contrib: 'Contribución por posición', ret: 'Rentabilidad', contribution: 'Contribución', weight: 'Peso',
        unavailable: 'El historial de precios no está disponible ahora.', source: 'Fuente: {s}. Fecha base {d}.', empty: 'Añade posiciones para comparar tu cartera con el mercado.',
      },
      journal: {
        title: 'Diario de decisiones', subtitle: 'Anota por qué compras, vendes o mantienes. El precio y el PER se rellenan cuando están disponibles. A los 6 y 12 meses la nota se compara con las acciones y con SPY.', add: 'Anotar una decisión',
        ticker: 'Símbolo', action: 'Acción', price: 'Precio de entrada', note: 'Motivo', notePh: '¿Por qué ahora? ¿Qué demostraría que te equivocas?', save: 'Guardar entrada',
        actions: { Buy: 'Compra', Add: 'Ampliar', Trim: 'Reducir', Sell: 'Venta', Hold: 'Mantener', Note: 'Nota', Plan: 'Plan' },
        since: 'Desde la entrada', peAt: 'PER al entrar', empty: 'Aún no hay entradas. Anotar tus decisiones facilita revisarlas con honestidad más adelante.', del: 'Eliminar', confirmDel: '¿Eliminar esta entrada?', saved: 'Entrada guardada.', required: 'Indica un símbolo y un motivo.',
        reviewPending: 'Revisión a {m} meses el {d}.', reviewMissing: 'La comparación a {m} meses no está disponible porque falta un precio pasado.',
        reviewError: 'No se pudieron cargar los precios pasados. No se muestra una comparación.', reviewLoading: 'Revisando precios pasados…',
      },
      add: {
        title: 'Añadir una posición', subtitle: 'Aparece en todas las vistas en cuanto cargan los datos en vivo.', ticker: 'Símbolo', target: 'Objetivo (%) · opcional', name: 'Nombre de la empresa',
        valueUsd: 'Valor de la posición (USD)', valuePct: 'Peso tras añadirla (%)', submit: 'Añadir posición', err: 'Indica un símbolo y un valor positivo.', errPct: 'Indica un peso entre 0,5 y 90.',
        added: 'Se añadió {t}.', targetsNote: 'Se añadió {t}. Los objetivos suman ahora {v}: ajústalos para que sumen 100 %.',
      },
      drawer: {
        weight: 'Peso', target: 'Objetivo', value: 'Valor', price: 'Precio', valuation: 'Valoración y calidad', filings: 'Informes recientes ante la SEC', news: 'Titulares recientes', thesis: 'Tu tesis',
        why: 'Por qué la tengo', exit: 'Regla de salida', noThesis: 'Aún no has escrito una tesis.', editThesis: 'Editar en Radar de riesgos', remove: 'Quitar posición', confirmRemove: '¿Quitar {t} de tu cartera?', removed: 'Se quitó {t}.',
        noFilings: 'Sin informes ante la SEC (no presenta ante la SEC).', noNews: 'No hay titulares recientes.', open: 'Abrir',
      },
      plan: {
        title: 'Plan de aportes', subtitle: 'Dónde iría el dinero nuevo para acercar tu cartera a tus objetivos, sin vender nada.', cashUsd: 'Dinero nuevo (USD)', cashPct: 'Dinero nuevo (% de la cartera)',
        holding: 'Posición', now: 'Ahora', after: 'Después', target: 'Objetivo', amount: 'Importe', noTargets: 'Primero define objetivos (Resumen → Editar objetivos).',
        nothing: 'Indica un importe para ver el plan.', months: 'Sin vender, aportes mensuales de {a} devolverían {t} a su objetivo en unos {n} meses.',
        withinAll: 'Todas las posiciones están dentro de su banda objetivo.', note: 'Es aritmética sobre tus propios objetivos, no asesoramiento. No se ejecutan operaciones ni se estiman impuestos.', log: 'Guardar plan en el diario', logged: 'Plan guardado en tu diario.',
        monthly: 'Aporte mensual (opcional)', planNote: 'Plan de aportes: {list}',
      },
      thesis: { why: 'Por qué la tengo', exit: 'Regla de salida', breached: 'Mi regla de salida se ha activado', save: 'Guardar tesis', edit: 'Editar tesis', empty: 'Aún sin escribir' },
      err: { load: 'No se pudieron cargar estos datos.', save: 'No se pudieron guardar los cambios. Se reintentará.' },
      toast: { targetsSaved: 'Objetivos guardados.', targetsBad: 'Los objetivos deben sumar 100 % para guardarlos.' },
    },
    pt: {
      skip: 'Pular para o conteúdo', close: 'Fechar', cancel: 'Cancelar', retry: 'Tentar novamente', loading: 'Carregando…', save: 'Salvar', remove: 'Remover', edit: 'Editar', na: '—',
      tabs: { overview: 'Visão geral', performance: 'Desempenho', 'risk-radar': 'Radar de risco', opportunities: 'Oportunidades', journal: 'Diário', alerts: 'Alertas' },
      settings: 'Configurações', signOut: 'Sair', language: 'Idioma', theme: 'Tema', themeSystem: 'Sistema', themeLight: 'Claro', themeDark: 'Escuro',
      strip: {
        value: 'Valor da carteira', privacy: 'Exibição', privacyValue: 'Privado · só %', today: 'Hoje', ytd: 'No ano vs SPY', ytdHint: 'Pesos de hoje mantidos desde 1º de janeiro, com fechamentos diários. Não são suas operações reais.',
        gain: 'Ganho vs capital investido', holdings: 'Posições', attention: '{n} exigem atenção', band: '{n} fora da faixa da meta', allClear: 'Todas as posições dentro das regras',
      },
      empty: {
        title: 'Sua carteira está vazia', body: 'Adicione suas posições para ver alocação, concentração, valuation, relatórios e notícias com dados ao vivo.',
        add: '+ Adicionar uma posição', settings: 'Informar posições em Configurações',
      },
      alloc: {
        title: 'Alocação vs. meta', subtitle: 'Pesos pelos valores atuais. Faixa: ±5 pontos ou ±25% da meta, o que for menor.',
        editTargets: 'Editar metas', saveTargets: 'Salvar metas', rebalance: 'Plano de aportes', sum: 'Metas somam {v}', sumBad: 'Metas somam {v}: devem somar 100%',
        holding: 'Posição', weightTarget: 'Peso / meta', drift: 'Desvio', pe: 'P/L', fcfYield: 'Rend. FCL', status: 'Status',
        above: 'Acima da faixa', below: 'Abaixo da faixa', within: 'Dentro da faixa', none: 'Sem meta', addHolding: '+ Adicionar posição', manage: 'Editar posições em Configurações',
        noTargets: 'Ainda não há metas. Use “Editar metas” para adicioná-las (devem somar 100%).',
        valNote: 'O P/L é histórico (últimos 12 meses ou último exercício). Rend. FCL = fluxo de caixa livre do último exercício ÷ valor de mercado.',
      },
      conc: {
        title: 'Concentração', subtitle: 'Calculada com os pesos atuais das suas posições.', largest: 'Maior posição', top5: 'Top 5', effective: 'Número efetivo de posições',
        effectiveHint: '1 ÷ soma dos pesos ao quadrado', sector: 'Setor', country: 'País', currency: 'Moeda', unknown: 'Não disponível',
        flagStock: '{label} representa {w} da carteira (acima de {limit}).', flagSector: '{label} representa {w} da carteira (acima de {limit}).', flagCountry: '{label} representa {w} da carteira (acima de {limit}).',
        noFlags: 'Nenhuma posição acima de {s}, setor acima de {c} ou país acima de {k}.', waiting: 'Carregando dados de setor e país…',
      },
      events: {
        title: 'Resultados e relatórios', subtitle: 'Próxima data de resultados e últimos relatórios na SEC de cada posição.', next: 'Próximos resultados', last: 'Últimos resultados', filing: 'Último relatório',
        est: 'estimada', confirmed: 'anunciada', inDays: 'em {n} d', today: 'hoje', none: 'Não disponível em fontes gratuitas',
        srcNasdaq: 'Data publicada pela Nasdaq', srcSec: 'Estimada: um ano após a divulgação de resultados equivalente do ano passado (8-K da SEC)',
        footer: 'Fontes: Nasdaq (datas publicadas) e SEC EDGAR. Datas estimadas podem mudar.',
        items: { results: 'Resultados', material_agreement: 'Acordo relevante', bankruptcy: 'Falência', acquisition: 'Compra ou venda', restructuring: 'Reestruturação', impairment: 'Impairment', auditor_change: 'Troca de auditor', restatement: 'Republicação', officer_change: 'Troca de conselheiro ou diretor', shareholder_vote: 'Votação de acionistas', reg_fd: 'Divulgação (Reg FD)', other_event: 'Outro evento' },
        forms: { '10-K': 'Relatório anual', '10-Q': 'Relatório trimestral', '8-K': 'Fato relevante', '20-F': 'Relatório anual', '40-F': 'Relatório anual', '6-K': 'Relatório de emissor estrangeiro' },
      },
      news: { title: 'Notícias das suas posições', subtitle: 'Manchetes mais recentes primeiro.', all: 'Todas', none: 'Nenhuma manchete recente para suas posições.', footer: 'Manchetes do Yahoo Finance RSS (em inglês). Exibidas como publicadas; não avaliadas pelo SignalFolio.', count: '{n} manchetes' },
      perf: {
        title: 'Sua carteira atual vs. índices', subtitle: 'Como seus pesos atuais teriam rendido se mantidos, sem mudanças, no período. Usa fechamentos diários ajustados (dividendos reinvestidos). Não é seu retorno real: o SignalFolio não registra operações nem aportes.',
        portfolio: 'Seus pesos', spy: 'S&P 500 (SPY)', qqq: 'Nasdaq-100 (QQQ)', diff: 'Diferença vs SPY', coverage: '{p} da carteira tem histórico de preços neste período. Não incluídos: {list}.',
        local: 'Ativos fora dos EUA ({list}) são medidos na moeda local.', contrib: 'Contribuição por posição', ret: 'Retorno', contribution: 'Contribuição', weight: 'Peso',
        unavailable: 'O histórico de preços não está disponível agora.', source: 'Fonte: {s}. Data base {d}.', empty: 'Adicione posições para comparar sua carteira com o mercado.',
      },
      journal: {
        title: 'Diário de decisões', subtitle: 'Registre por que você compra, vende ou mantém. Preço e P/L são preenchidos quando disponíveis. Aos 6 e 12 meses a nota é comparada com as ações e com SPY.', add: 'Registrar decisão',
        ticker: 'Ticker', action: 'Ação', price: 'Preço de entrada', note: 'Motivo', notePh: 'Por que agora? O que provaria que você está errado?', save: 'Salvar registro',
        actions: { Buy: 'Compra', Add: 'Aumentar', Trim: 'Reduzir', Sell: 'Venda', Hold: 'Manter', Note: 'Nota', Plan: 'Plano' },
        since: 'Desde a entrada', peAt: 'P/L na entrada', empty: 'Nenhum registro ainda. Registrar decisões facilita revisá-las com honestidade depois.', del: 'Excluir', confirmDel: 'Excluir este registro?', saved: 'Registro salvo.', required: 'Informe um ticker e um motivo.',
        reviewPending: 'Checagem de {m} meses em {d}.', reviewMissing: 'A comparação de {m} meses não está disponível porque falta um preço passado.',
        reviewError: 'Não foi possível carregar os preços passados. Nenhuma comparação é mostrada.', reviewLoading: 'Verificando preços passados…',
      },
      add: {
        title: 'Adicionar uma posição', subtitle: 'Ela aparece em todas as telas assim que os dados ao vivo carregam.', ticker: 'Ticker', target: 'Meta (%) · opcional', name: 'Nome da empresa',
        valueUsd: 'Valor da posição (USD)', valuePct: 'Peso após adicionar (%)', submit: 'Adicionar posição', err: 'Informe um ticker e um valor positivo.', errPct: 'Informe um peso entre 0,5 e 90.',
        added: '{t} adicionada.', targetsNote: '{t} adicionada. As metas agora somam {v}: ajuste-as para somarem 100%.',
      },
      drawer: {
        weight: 'Peso', target: 'Meta', value: 'Valor', price: 'Preço', valuation: 'Valuation e qualidade', filings: 'Relatórios recentes na SEC', news: 'Manchetes recentes', thesis: 'Sua tese',
        why: 'Por que tenho', exit: 'Regra de saída', noThesis: 'Nenhuma tese escrita ainda.', editThesis: 'Editar no Radar de risco', remove: 'Remover posição', confirmRemove: 'Remover {t} da sua carteira?', removed: '{t} removida.',
        noFilings: 'Sem relatórios na SEC (não registrada na SEC).', noNews: 'Nenhuma manchete recente.', open: 'Abrir',
      },
      plan: {
        title: 'Plano de aportes', subtitle: 'Para onde iria o dinheiro novo para aproximar a carteira das suas metas, sem vender nada.', cashUsd: 'Dinheiro novo (USD)', cashPct: 'Dinheiro novo (% da carteira)',
        holding: 'Posição', now: 'Agora', after: 'Depois', target: 'Meta', amount: 'Valor', noTargets: 'Defina metas primeiro (Visão geral → Editar metas).',
        nothing: 'Informe um valor para ver o plano.', months: 'Sem vender, aportes mensais de {a} levariam {t} de volta à meta em cerca de {n} meses.',
        withinAll: 'Todas as posições estão dentro da faixa da meta.', note: 'É aritmética sobre suas próprias metas, não recomendação. Nenhuma operação é feita e nenhum imposto é estimado.', log: 'Salvar plano no diário', logged: 'Plano salvo no seu diário.',
        monthly: 'Aporte mensal (opcional)', planNote: 'Plano de aportes: {list}',
      },
      thesis: { why: 'Por que tenho', exit: 'Regra de saída', breached: 'Minha regra de saída foi acionada', save: 'Salvar tese', edit: 'Editar tese', empty: 'Ainda não escrito' },
      err: { load: 'Não foi possível carregar estes dados.', save: 'Não foi possível salvar as alterações. Vamos tentar de novo.' },
      toast: { targetsSaved: 'Metas salvas.', targetsBad: 'As metas devem somar 100% para salvar.' },
    },
  };

  const LOCALES = { en: 'en-US', es: 'es-ES', pt: 'pt-BR' };
  const ITEM_KEYS = {
    '1.01': 'material_agreement', '1.03': 'bankruptcy', '2.01': 'acquisition', '2.02': 'results', '2.05': 'restructuring', '2.06': 'impairment',
    '4.01': 'auditor_change', '4.02': 'restatement', '5.02': 'officer_change', '5.07': 'shareholder_vote', '7.01': 'reg_fd', '8.01': 'other_event',
  };
  const TABS = ['overview', 'performance', 'risk-radar', 'opportunities', 'journal', 'alerts'];
  const S = window.SF_STRINGS || {};
  let L = D.en;
  let locale = 'en-US';
  let lang = 'en';

  const state = {
    mode: 'usd', email: '', activeTab: 'overview',
    holdings: [], watchlist: [], decisionJournal: [], journalReviews: null, netInvestedCapital: null, contribution: null,
    signals: null, signalsLoading: false,
    quotes: null, quotesError: false, dailyChangePct: null,
    perf: {}, perfRange: 'YTD', perfLoading: false, showSpy: true, showQqq: true,
    news: null, newsError: false, newsFilter: 'All',
    calendar: null, calendarError: false,
    alerts: null, alertEvents: [], alertsStatus: '',
    concTab: 'sector', isEditingTargets: false, draftTargets: null,
    editingThesisTicker: null, selectedRiskFilter: 'All', journalOpen: false,
  };
  window.state = state;

  // ------------------------------------------------------------------ formatting
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
  const get = (path) => path.split('.').reduce((o, k) => o?.[k], L) ?? path;
  const nf = (n, d = 1) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const pct = (n, d = 1, signed = false) => (n == null || !Number.isFinite(n) ? L.na : (signed && n > 0 ? '+' : '') + nf(n, d) + (lang === 'es' ? '\u00a0%' : '%'));
  const isPct = () => state.mode === 'percent';
  const money = (n, opts = {}) => {
    if (isPct()) return '•••';
    if (n == null || !Number.isFinite(n)) return L.na;
    const big = Math.abs(n) >= 100000;
    return new Intl.NumberFormat(locale, { style: 'currency', currency: opts.currency || 'USD', maximumFractionDigits: opts.decimals ?? (big ? 0 : 2), minimumFractionDigits: opts.decimals ?? (big ? 0 : 2) }).format(n);
  };
  const signedMoney = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));
  const fmtDate = (d, opts = { dateStyle: 'medium' }) => (d ? new Intl.DateTimeFormat(locale, opts).format(new Date(String(d).length === 10 ? `${d}T12:00:00` : d)) : L.na);
  const relTime = (d) => {
    if (!d) return '';
    const s = (new Date(d) - Date.now()) / 1000;
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    for (const [u, sec] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), u);
    return rtf.format(0, 'minute');
  };
  const daysUntil = (d) => Math.round((new Date(`${d}T12:00:00`) - new Date(new Date().toDateString() + ' 12:00')) / 86400000);
  const toneCls = (n) => (n == null ? 'text-zinc-500' : n >= 0 ? 'text-emerald-700' : 'text-rose-700');
  const skel = (w = 'w-16', h = 'h-3') => `<span class="skeleton inline-block ${w} ${h} align-middle" aria-hidden="true"></span>`;
  const card = (inner, extra = '') => `<article class="bg-white rounded-xl border border-zinc-200 p-5 ${extra}">${inner}</article>`;
  const cardHead = (title, subtitle, right = '') => `<div class="flex flex-wrap items-start justify-between gap-3 mb-4">
      <div class="min-w-0"><h2 class="text-[15px] font-semibold tracking-tight">${esc(title)}</h2>${subtitle ? `<p class="text-xs text-zinc-500 mt-0.5 leading-relaxed">${esc(subtitle)}</p>` : ''}</div>${right}</div>`;
  const errorBox = (onRetry) => `<div class="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-3 text-xs text-zinc-600 flex items-center justify-between gap-3" role="alert">
      <span>${esc(L.err.load)}</span>${onRetry ? `<button type="button" onclick="${onRetry}" class="font-semibold text-zinc-900 underline underline-offset-2">${esc(L.retry)}</button>` : ''}</div>`;
  const btn = (label, onclick, kind = 'secondary', extra = '') => {
    const cls = kind === 'primary' ? 'bg-zinc-900 hover:bg-zinc-800 text-white border-zinc-900' : 'bg-white hover:bg-zinc-50 text-zinc-800 border-zinc-200';
    return `<button type="button" onclick="${onclick}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${cls} ${extra}">${label}</button>`;
  };

  // ------------------------------------------------------------------ data helpers
  const total = () => state.holdings.reduce((s, h) => s + (Number(h.value) || 0), 0);
  window.getPortfolioTotal = total;
  const weightOf = (h) => (total() > 0 ? ((Number(h.value) || 0) / total()) * 100 : 0);
  const research = () => window.SFResearch?.research;
  const rowFor = (t) => research()?.rows?.find((r) => r.ticker === t) ?? null;
  const hasTargets = () => SFPlan.targetSum(state.holdings) > 0;
  const statusOfHolding = (h) => {
    if (!research()) return 'loading';
    const r = rowFor(h.ticker);
    return !r || r.error ? 'no-data' : r.overall;
  };
  const needsAttention = () => state.holdings.filter((h) => h.exitBreached || ['at-risk', 'monitor'].includes(statusOfHolding(h)));
  const outsideBand = () => hasTargets() ? SFPlan.weights(state.holdings).filter((w) => ['above', 'below'].includes(SFPlan.driftStatus(w.weight, w.target))) : [];

  async function api(path, options = {}) {
    const res = await fetch(path, { credentials: 'same-origin', ...options });
    if (res.status === 401) { location.href = '/signin'; throw new Error('signed out'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.message || data.error || `${path} ${res.status}`), { data, status: res.status });
    return data;
  }
  const post = (path, body, method = 'POST') => api(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });

  // ------------------------------------------------------------------ persistence
  let lastSaved = '';
  let saveTimer = null;
  const serialize = () => JSON.stringify({
    holdings: state.holdings.map(({ ticker, name, value, targetPct, shares, whyIOwn, exitTrigger, exitBreached, thesisTests, thesisReason }) => ({ ticker, name, value, targetPct, shares, whyIOwn, exitTrigger, exitBreached, thesisTests, thesisReason })),
    watchlist: (state.watchlist || []).map(({ ticker, name, buyBelow, note }) => ({ ticker, name, buyBelow, note })),
    decisionJournal: state.decisionJournal,
    ...(isPct() ? {} : { netInvestedCapital: state.netInvestedCapital }),
    ...(state.contribution != null ? { contribution: state.contribution } : {}),
  });
  async function save() {
    const body = serialize();
    if (body === lastSaved) return;
    try {
      await api('/api/portfolio', { method: 'PUT', headers: { 'content-type': 'application/json' }, body });
      lastSaved = body;
    } catch (e) {
      toast(L.err.save, 'error');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 8000);
    }
  }
  function changed() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 500);
    renderAll();
  }

  // ------------------------------------------------------------------ header, tabs, strip
  function renderChrome() {
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = get(el.dataset.t); });
    document.getElementById('tabs').innerHTML = TABS.map((t) => {
      const active = state.activeTab === t;
      const badge = t === 'risk-radar' && research() ? needsAttention().length : null;
      return `<button type="button" id="tab-btn-${t}" onclick="switchTab('${t}')" ${active ? 'aria-current="page"' : ''}
        class="px-3 py-1.5 rounded-md text-[13px] transition-colors inline-flex items-center gap-1.5 ${active ? 'bg-white text-zinc-900 font-semibold shadow-sm' : 'text-zinc-600 hover:text-zinc-900 font-medium'}">
        ${esc(L.tabs[t])}${badge ? `<span class="px-1.5 rounded-full text-[10px] font-mono font-semibold bg-amber-100 text-amber-800 tabular-nums">${badge}</span>` : ''}</button>`;
    }).join('');
    const themeNow = window.sfTheme?.get?.() || 'system';
    const actions = `
      <label for="sf-theme-select-X" class="sr-only">${esc(L.theme)}</label>
      <select id="sf-theme-select-X" translate="no" onchange="sfTheme.set(this.value)" class="h-8 pl-2 pr-6 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800">
        ${[['system', L.themeSystem], ['light', L.themeLight], ['dark', L.themeDark]].map(([v, label]) => `<option value="${v}" ${v === themeNow ? 'selected' : ''}>${esc(label)}</option>`).join('')}
      </select>
      <label for="sf-lang-select-X" class="sr-only">${esc(L.language)}</label>
      <select id="sf-lang-select-X" translate="no" onchange="SF.setLanguage(this.value)" class="h-8 pl-2 pr-6 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800">
        ${['en', 'es', 'pt'].map((l) => `<option value="${l}" ${l === lang ? 'selected' : ''}>${l.toUpperCase()}</option>`).join('')}
      </select>
      <a href="/settings" title="${esc(L.settings)}" class="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700">
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
        <span class="sr-only">${esc(L.settings)}</span>
      </a>
      <form method="post" action="/signout" class="m-0">
        <button type="submit" title="${esc(L.signOut)}" class="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-rose-50 text-zinc-700 hover:text-rose-700">
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
          <span class="sr-only">${esc(L.signOut)}</span>
        </button>
      </form>`;
    document.getElementById('header-actions').innerHTML = actions.replaceAll('sf-lang-select-X', 'sf-lang-select').replaceAll('sf-theme-select-X', 'sf-theme-select');
    document.getElementById('header-actions-mobile').innerHTML = actions.replaceAll('sf-lang-select-X', 'sf-lang-select-m').replaceAll('sf-theme-select-X', 'sf-theme-select-m');
  }

  function stat(label, value, { title = '', cls = '' } = {}) {
    return `<div ${title ? `title="${esc(title)}"` : ''}><span class="text-[11px] font-medium uppercase tracking-wider text-zinc-500 block">${esc(label)}</span>
      <span class="text-sm sm:text-base font-semibold font-mono tabular-nums mt-0.5 block ${cls}">${value}</span></div>`;
  }
  const divider = '<div class="h-8 w-px bg-zinc-200 hidden sm:block" aria-hidden="true"></div>';

  function renderSummary() {
    const el = document.getElementById('summary');
    const t = total();
    const day = state.dailyChangePct;
    const items = [];
    items.push(isPct() ? stat(L.strip.privacy, esc(L.strip.privacyValue)) : stat(L.strip.value, state.holdings.length ? esc(money(t)) : L.na));
    const dayVal = !state.holdings.length ? L.na : state.quotes == null ? skel() : day == null ? L.na : esc(pct(day, 2, true)) + (isPct() ? '' : ` <span class="text-zinc-500 font-normal">${esc(signedMoney((t * day) / 100))}</span>`);
    items.push(stat(L.strip.today, dayVal, { cls: toneCls(day) }));
    const ytd = state.perf.YTD;
    const ytdVal = !state.holdings.length ? L.na : !ytd ? skel('w-28') : !ytd.available || ytd.returns.portfolio == null ? L.na
      : `${esc(pct(ytd.returns.portfolio, 1, true))} <span class="text-zinc-500 font-normal">vs ${esc(pct(ytd.returns.SPY, 1, true))}</span>`;
    items.push(`<button type="button" onclick="switchTab('performance')" class="text-left rounded-md">${stat(L.strip.ytd, ytdVal, { title: L.strip.ytdHint, cls: toneCls(ytd?.returns?.portfolio) })}</button>`);
    if (!isPct() && state.netInvestedCapital > 0 && t > 0) {
      const g = t - state.netInvestedCapital;
      items.push(stat(L.strip.gain, `${esc(signedMoney(g))} <span class="text-zinc-500 font-normal">${esc(pct((g / state.netInvestedCapital) * 100, 1, true))}</span>`, { cls: toneCls(g) }));
    }
    items.push(stat(L.strip.holdings, esc(nf(state.holdings.length, 0))));
    const pills = [];
    if (state.holdings.length) {
      const att = needsAttention().length;
      const band = outsideBand().length;
      if (research() && att) pills.push(`<button type="button" onclick="switchTab('risk-radar'); setRiskFilter('ActionRequired')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200"><span class="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true"></span>${esc(fill(L.strip.attention, { n: att }))}</button>`);
      if (band) pills.push(`<button type="button" onclick="openRebalanceDrawer()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200"><span class="w-1.5 h-1.5 rounded-full bg-sky-500" aria-hidden="true"></span>${esc(fill(L.strip.band, { n: band }))}</button>`);
      if (research() && !att && !band) pills.push(`<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true"></span>${esc(L.strip.allClear)}</span>`);
    }
    el.innerHTML = `<div class="flex flex-wrap items-center gap-x-6 gap-y-3">${items.join(divider)}</div><div class="flex flex-wrap items-center gap-2">${pills.join('')}</div>`;
  }

  // ------------------------------------------------------------------ overview
  function metricCell(r, key) {
    if (!research()) return skel('w-10');
    const m = r?.metrics?.[key];
    if (!m || m.value == null) return `<span class="text-zinc-400" title="${esc(window.SFResearch?.reasonText(m?.reason) ?? '')}">${L.na}</span>`;
    return key === 'pe' ? esc(nf(m.value, 1) + 'x') : esc(pct(m.value, 1));
  }

  function statusChip(st) {
    const map = { above: 'bg-amber-50 text-amber-800 border-amber-200', below: 'bg-sky-50 text-sky-700 border-sky-200', within: 'bg-zinc-100 text-zinc-600 border-zinc-200', none: 'bg-zinc-50 text-zinc-500 border-zinc-200' };
    return `<span class="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold border ${map[st]}">${esc(L.alloc[st])}</span>`;
  }

  function renderAllocation() {
    const ws = SFPlan.weights(state.holdings);
    const targets = state.isEditingTargets ? state.draftTargets : null;
    const tsum = targets ? Object.values(targets).reduce((s, v) => s + (Number(v) || 0), 0) : SFPlan.targetSum(state.holdings);
    const tsumOk = tsum === 0 || Math.abs(tsum - 100) <= 0.1;
    const badge = (state.isEditingTargets || !tsumOk) && tsum > 0
      ? `<span class="text-[11px] font-mono font-semibold px-2 py-1 rounded-md tabular-nums border ${tsumOk ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}">${esc(fill(tsumOk ? L.alloc.sum : L.alloc.sumBad, { v: pct(tsum) }))}</span>` : '';
    const right = `<div class="flex flex-wrap items-center gap-1.5">${badge}
      ${btn(esc(L.alloc.rebalance), 'openRebalanceDrawer()')}
      ${state.isEditingTargets ? btn(esc(L.cancel), 'cancelEditTargets()') + btn(esc(L.alloc.saveTargets), 'saveTargets()', 'primary') : btn(esc(L.alloc.editTargets), 'startEditTargets()')}</div>`;
    const bar = ws.map((w, i) => `<div style="width:${Math.max(w.weight, 1.5)}%;background:var(--seg-${(i % 8) + 1})" class="h-full first:rounded-l-full last:rounded-r-full" title="${esc(w.ticker)} ${esc(pct(w.weight))}"></div>`).join('');
    const legend = ws.map((w, i) => `<span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full" style="background:var(--seg-${(i % 8) + 1})" aria-hidden="true"></span><strong class="text-zinc-700 font-semibold">${esc(w.ticker)}</strong><span class="font-mono">${esc(pct(w.weight))}</span></span>`).join('');
    const rows = state.holdings.map((h, i) => {
      const w = ws[i];
      const r = rowFor(h.ticker);
      const target = targets ? Number(targets[h.ticker]) || 0 : w.target;
      const st = SFPlan.driftStatus(w.weight, target, tsum > 0);
      const drift = w.weight - target;
      const targetCell = state.isEditingTargets
        ? `<label class="sr-only" for="tg-${i}">${esc(h.ticker)} ${esc(L.drawer.target)}</label><input id="tg-${i}" type="number" min="0" max="100" step="0.5" inputmode="decimal" value="${esc(target)}" oninput="draftTarget('${esc(h.ticker)}', this.value)" onclick="event.stopPropagation()" class="w-16 text-right px-1.5 py-1 rounded-md border border-zinc-300 bg-white text-xs font-mono" />`
        : `<span class="text-zinc-500">/ ${tsum > 0 ? esc(pct(target)) : L.na}</span>`;
      return `<tr class="group hover:bg-zinc-50 cursor-pointer" onclick="openHoldingDetailDrawer('${esc(h.ticker)}')">
        <td class="py-2.5 pr-2"><div class="flex items-center gap-2"><span class="w-2 h-2 rounded-full shrink-0" style="background:var(--seg-${(i % 8) + 1})" aria-hidden="true"></span>
          <div class="min-w-0"><button type="button" class="sf-ticker font-semibold text-[13px] text-left" data-stock="${esc(h.ticker)}">${esc(h.ticker)}</button>
          <div class="text-[11px] text-zinc-500 truncate max-w-[120px] sm:max-w-[170px]">${esc(r?.name || h.name || '')}</div></div></div></td>
        <td class="py-2.5 px-2 text-right font-mono text-xs tabular-nums whitespace-nowrap"><strong>${esc(pct(w.weight))}</strong> ${targetCell}</td>
        <td class="py-2.5 px-2 text-right font-mono text-xs tabular-nums ${tsum > 0 ? (Math.abs(drift) < 0.05 ? 'text-zinc-500' : drift > 0 ? 'text-amber-800' : 'text-sky-700') : 'text-zinc-400'}">${tsum > 0 ? esc(pct(drift, 1, true)) : L.na}</td>
        <td class="py-2.5 px-2 text-right font-mono text-xs tabular-nums">${metricCell(r, 'pe')}</td>
        <td class="py-2.5 px-2 text-right font-mono text-xs tabular-nums">${metricCell(r, 'fcfYield')}</td>
        <td class="py-2.5 pl-2 text-right">${statusChip(st)}</td></tr>`;
    }).join('');
    return card(`${cardHead(L.alloc.title, L.alloc.subtitle, right)}
      <div class="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-zinc-100 p-0.5 border border-zinc-200" aria-hidden="true">${bar}</div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 mb-4 text-[11px] text-zinc-500 tabular-nums">${legend}</div>
      ${tsum === 0 && !state.isEditingTargets ? `<p class="mb-3 text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2">${esc(L.alloc.noTargets)}</p>` : ''}
      <div class="overflow-x-auto -mx-5 px-5"><table class="w-full text-left border-collapse">
        <thead><tr class="border-b border-zinc-200 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          <th scope="col" class="pb-2 pr-2">${esc(L.alloc.holding)}</th><th scope="col" class="pb-2 px-2 text-right">${esc(L.alloc.weightTarget)}</th><th scope="col" class="pb-2 px-2 text-right">${esc(L.alloc.drift)}</th>
          <th scope="col" class="pb-2 px-2 text-right">${esc(L.alloc.pe)}</th><th scope="col" class="pb-2 px-2 text-right">${esc(L.alloc.fcfYield)}</th><th scope="col" class="pb-2 pl-2 text-right">${esc(L.alloc.status)}</th></tr></thead>
        <tbody class="divide-y divide-zinc-100 text-sm">${rows}</tbody></table></div>
      <p class="mt-3 text-[11px] text-zinc-500 leading-relaxed">${esc(L.alloc.valNote)}</p>
      <div class="mt-3 pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button type="button" onclick="openAddPositionModal()" class="font-semibold text-zinc-800 hover:underline">${esc(L.alloc.addHolding)}</button>
        <a href="/settings" class="text-zinc-500 hover:text-zinc-900 hover:underline">${esc(L.alloc.manage)}</a></div>`, 'lg:col-span-2');
  }

  function attrsFor() {
    const out = {};
    for (const h of state.holdings) {
      const r = rowFor(h.ticker);
      out[h.ticker] = { sector: r?.sector ?? null, country: r?.country ?? null, currency: r?.currency ?? state.quotes?.[h.ticker]?.currency ?? null };
    }
    return out;
  }

  function renderConcentration() {
    const c = SFPlan.concentration(state.holdings, attrsFor());
    const tabs = ['sector', 'country', 'currency'];
    const seg = `<div class="inline-flex items-center bg-zinc-100 p-0.5 rounded-lg border border-zinc-200" role="group">${tabs.map((t) => `<button type="button" aria-pressed="${state.concTab === t}" onclick="setConcentrationTab('${t}')" class="px-2.5 py-1 rounded-md text-xs ${state.concTab === t ? 'bg-white text-zinc-900 font-semibold shadow-sm' : 'text-zinc-600 hover:text-zinc-900 font-medium'}">${esc(L.conc[t])}</button>`).join('')}</div>`;
    const loading = !research() && state.concTab !== 'currency';
    const groups = c.groups[state.concTab];
    const shown = groups.filter((g) => g.label !== null).slice(0, 6);
    const rest = groups.filter((g) => g.label !== null).slice(6).reduce((s, g) => s + g.weight, 0);
    const unknown = groups.find((g) => g.label === null)?.weight ?? 0;
    const rows = [...shown.map((g) => [g.label, g.weight]), ...(rest > 0 ? [['…', rest]] : []), ...(unknown > 0 ? [[L.conc.unknown, unknown, true]] : [])];
    const bars = loading ? `<p class="text-xs text-zinc-500" role="status">${esc(L.conc.waiting)}</p>${[1, 2, 3].map(() => `<div class="mt-3">${skel('w-full', 'h-2')}</div>`).join('')}`
      : rows.map(([label, w, muted]) => `<div class="tabular-nums"><div class="flex items-center justify-between text-xs mb-1"><span class="font-medium ${muted ? 'text-zinc-500 italic' : 'text-zinc-700'}">${esc(label)}</span><span class="font-mono font-semibold">${esc(pct(w))}</span></div>
          <div class="h-2 w-full rounded-full bg-zinc-100 overflow-hidden"><div style="width:${Math.min(100, w)}%" class="h-full rounded-full ${muted ? 'bg-zinc-300' : 'bg-zinc-700'}"></div></div></div>`).join('');
    const flags = c.flags.map((f) => `<li class="flex items-start gap-2"><span class="mt-1 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true"></span><span>${esc(fill(L.conc[`flag${f.kind[0].toUpperCase()}${f.kind.slice(1)}`], { label: f.label, w: pct(f.weight), limit: pct(f.limit, 0) }))}</span></li>`).join('');
    const box = flags ? `<ul class="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">${flags}</ul>`
      : research() ? `<p class="mt-4 p-3 rounded-lg bg-zinc-50 border border-zinc-200 text-xs text-zinc-600">${esc(fill(L.conc.noFlags, { s: pct(SFPlan.LIMITS.stock, 0), c: pct(SFPlan.LIMITS.sector, 0), k: pct(SFPlan.LIMITS.country, 0) }))}</p>` : '';
    return card(`${cardHead(L.conc.title, L.conc.subtitle)}
      <div class="grid grid-cols-3 gap-3 mb-4 p-3 rounded-lg bg-zinc-50 border border-zinc-200 tabular-nums">
        <div><span class="text-[10px] uppercase tracking-wider text-zinc-500 font-medium block">${esc(L.conc.largest)}</span><span class="text-sm font-semibold font-mono">${c.top1 ? `${esc(c.top1.ticker)} ${esc(pct(c.top1.weight))}` : L.na}</span></div>
        <div><span class="text-[10px] uppercase tracking-wider text-zinc-500 font-medium block">${esc(L.conc.top5)}</span><span class="text-sm font-semibold font-mono">${esc(pct(c.top5))}</span></div>
        <div title="${esc(L.conc.effectiveHint)}"><span class="text-[10px] uppercase tracking-wider text-zinc-500 font-medium block">${esc(L.conc.effective)}</span><span class="text-sm font-semibold font-mono">${esc(nf(c.effectiveN, 1))}</span></div>
      </div>
      <div class="mb-3">${seg}</div>
      <div class="space-y-3">${bars}</div>${box}`);
  }

  function filingLabel(f) {
    const items = (f.items || []).map((x) => L.events.items[ITEM_KEYS[x]]).filter(Boolean);
    return `${f.form}${items.length ? ' · ' + items.join(', ') : ` · ${L.events.forms[f.form] || ''}`}`;
  }

  function renderEvents() {
    let body;
    if (state.calendarError) body = errorBox('SF.reload(\'calendar\')');
    else if (!state.calendar) body = `<div class="space-y-3" role="status" aria-label="${esc(L.loading)}">${state.holdings.slice(0, 4).map(() => `<div class="flex justify-between">${skel('w-24')}${skel('w-32')}</div>`).join('')}</div>`;
    else {
      const rows = [...state.calendar.rows].sort((a, b) => String(a.earnings?.date ?? '9999').localeCompare(String(b.earnings?.date ?? '9999')));
      body = `<ul class="divide-y divide-zinc-100">${rows.map((r) => {
        const e = r.earnings;
        const days = e ? daysUntil(e.date) : null;
        const f = r.filings?.[0];
        const when = e ? `<span class="font-mono font-semibold tabular-nums">${esc(fmtDate(e.date))}</span>
            <span class="ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${e.estimated ? 'bg-zinc-100 text-zinc-600' : 'bg-emerald-50 text-emerald-700'}" title="${esc(e.source === 'Nasdaq' ? L.events.srcNasdaq : L.events.srcSec)}">${esc(e.estimated ? L.events.est : L.events.confirmed)}</span>
            <span class="block text-[11px] text-zinc-500 tabular-nums">${esc(days === 0 ? L.events.today : fill(L.events.inDays, { n: nf(days, 0) }))}</span>`
          : `<span class="text-[11px] text-zinc-500">${esc(L.events.none)}</span>`;
        return `<li class="py-2.5 flex items-start justify-between gap-3">
          <div class="min-w-0"><button type="button" onclick="openHoldingDetailDrawer('${esc(r.ticker)}')" class="font-semibold text-[13px] hover:underline">${esc(r.ticker)}</button>
            ${r.lastResults ? `<p class="text-[11px] text-zinc-500">${esc(L.events.last)}: <span class="tabular-nums">${esc(fmtDate(r.lastResults))}</span></p>` : ''}
            ${f ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-zinc-600 hover:text-zinc-900 underline underline-offset-2 decoration-zinc-300">${esc(filingLabel(f))} · ${esc(fmtDate(f.date))}<span class="sr-only"> (SEC)</span></a>` : ''}</div>
          <div class="text-right text-xs shrink-0"><span class="block text-[10px] uppercase tracking-wider text-zinc-500 font-medium">${esc(L.events.next)}</span>${when}</div></li>`;
      }).join('')}</ul>`;
    }
    return card(`${cardHead(L.events.title, L.events.subtitle)}${body}<p class="mt-3 pt-3 border-t border-zinc-100 text-[11px] text-zinc-500">${esc(L.events.footer)}</p>`);
  }

  function renderNews() {
    let body;
    let right = '';
    if (state.newsError) body = errorBox('SF.reload(\'news\')');
    else if (!state.news) body = `<div class="space-y-4" role="status" aria-label="${esc(L.loading)}">${[1, 2, 3, 4].map(() => `<div>${skel('w-full', 'h-3')}<div class="mt-1.5">${skel('w-32', 'h-2.5')}</div></div>`).join('')}</div>`;
    else {
      const tickers = [...new Set(state.news.items.map((n) => n.ticker))];
      const list = state.news.items.filter((n) => state.newsFilter === 'All' || n.ticker === state.newsFilter).slice(0, 8);
      right = `<span class="text-[11px] font-mono text-zinc-500 tabular-nums">${esc(fill(L.news.count, { n: nf(list.length, 0) }))}</span>`;
      const pills = ['All', ...tickers].map((t) => `<button type="button" aria-pressed="${state.newsFilter === t}" onclick="setNewsFilter('${esc(t)}')" class="px-2.5 py-0.5 rounded-full text-[11px] border ${state.newsFilter === t ? 'bg-zinc-900 text-white border-zinc-900 font-semibold' : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100 font-medium'}">${esc(t === 'All' ? L.news.all : t)}</button>`).join('');
      body = state.news.items.length ? `<div class="flex flex-wrap gap-1.5 mb-3">${pills}</div><ul class="grid grid-cols-1 lg:grid-cols-2 gap-x-8">${list.map((n) => `<li class="py-2.5 border-t border-zinc-100">
          <a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer" class="text-[13px] font-medium leading-snug hover:underline">${esc(n.title)}</a>
          <p class="mt-0.5 text-[11px] text-zinc-500"><span class="font-mono font-semibold text-zinc-700">${esc(n.ticker)}</span> · ${esc(n.source || '')}${n.publishedAt ? ` · <time datetime="${esc(n.publishedAt)}">${esc(relTime(n.publishedAt))}</time>` : ''}</p></li>`).join('')}</ul>`
        : `<p class="text-xs text-zinc-500">${esc(L.news.none)}</p>`;
    }
    return card(`${cardHead(L.news.title, L.news.subtitle, right)}${body}<p class="mt-3 pt-3 border-t border-zinc-100 text-[11px] text-zinc-500">${esc(L.news.footer)}</p>`, 'lg:col-span-2');
  }

  function renderOverview() {
    const el = document.getElementById('view-overview');
    if (!state.holdings.length) {
      el.innerHTML = `<div class="bg-white rounded-xl border border-dashed border-zinc-300 px-6 py-14 text-center">
        <div class="mx-auto w-11 h-11 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-500"><svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></div>
        <h1 class="mt-4 text-lg font-semibold tracking-tight">${esc(L.empty.title)}</h1>
        <p class="mt-1 text-sm text-zinc-500 max-w-md mx-auto">${esc(L.empty.body)}</p>
        <div class="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2">
          <button type="button" onclick="openAddPositionModal()" class="px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold">${esc(L.empty.add)}</button>
          <a href="/settings" class="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold">${esc(L.empty.settings)}</a></div></div>`;
      return;
    }
    el.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">${renderAllocation()}${renderConcentration()}${renderEvents()}${renderNews()}</div>
      <div id="dashboard-opp-spotlight-banner"></div>`;
    window.SFResearch?.renderSpotlight();
    window.SFFeatures?.afterOverview?.();
  }

  // ------------------------------------------------------------------ performance
  function chartSvg(d) {
    const W = 920, H = 300, P = { l: 48, r: 12, t: 12, b: 28 };
    const series = [];
    if (d.portfolio) series.push({ key: 'portfolio', vals: d.portfolio, color: 'rgb(var(--zinc-900))', label: L.perf.portfolio });
    if (state.showSpy && d.benchmarks.SPY) series.push({ key: 'SPY', vals: d.benchmarks.SPY, color: 'var(--seg-1)', label: 'SPY' });
    if (state.showQqq && d.benchmarks.QQQ) series.push({ key: 'QQQ', vals: d.benchmarks.QQQ, color: 'var(--seg-2)', label: 'QQQ' });
    const all = series.flatMap((s) => s.vals).concat([0]);
    let lo = Math.min(...all), hi = Math.max(...all);
    const pad = Math.max(1, (hi - lo) * 0.08);
    lo -= pad; hi += pad;
    const n = d.dates.length;
    const x = (i) => P.l + (i / (n - 1)) * (W - P.l - P.r);
    const y = (v) => P.t + ((hi - v) / (hi - lo)) * (H - P.t - P.b);
    const step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4)));
    const tick = [1, 2, 2.5, 5, 10].map((m) => m * step).find((s) => (hi - lo) / s <= 6) ?? step * 10;
    const grid = [];
    for (let v = Math.ceil(lo / tick) * tick; v <= hi; v += tick) {
      grid.push(`<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="rgb(var(--zinc-200))" stroke-width="1" ${Math.abs(v) < 1e-9 ? '' : 'stroke-dasharray="3 4"'} />
        <text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="rgb(var(--zinc-500))" font-family="Inter, sans-serif">${esc(pct(v, Math.abs(tick) < 1 ? 1 : 0))}</text>`);
    }
    const labels = [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1].map((i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" font-size="11" fill="rgb(var(--zinc-500))">${esc(fmtDate(d.dates[i], { month: 'short', day: 'numeric' }))}</text>`).join('');
    const paths = series.map((s) => `<path class="chart-line" stroke="${s.color}" d="${s.vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}" />`).join('');
    chartSvg.meta = { series, x, y, n, W, P, H };
    return `<svg id="perf-svg" viewBox="0 0 ${W} ${H}" class="w-full h-64 sm:h-80" role="img" aria-label="${esc(L.perf.title)}" onmousemove="perfHover(event)" ontouchmove="perfHover(event)" onmouseleave="perfHoverEnd()">
      ${grid.join('')}${labels}${paths}<g id="perf-hover" class="hidden"><line id="perf-hover-line" y1="${P.t}" y2="${H - P.b}" stroke="rgb(var(--zinc-400))" stroke-width="1" />${series.map((s, i) => `<circle id="perf-dot-${i}" r="3.5" fill="${s.color}" stroke="rgb(var(--c-white))" stroke-width="1.5" />`).join('')}</g></svg>`;
  }

  window.perfHover = (ev) => {
    const d = state.perf[state.perfRange];
    const m = chartSvg.meta;
    if (!d?.available || !m) return;
    const svg = document.getElementById('perf-svg');
    const rect = svg.getBoundingClientRect();
    const cx = ((ev.touches?.[0]?.clientX ?? ev.clientX) - rect.left) * (m.W / rect.width);
    const i = Math.max(0, Math.min(m.n - 1, Math.round(((cx - m.P.l) / (m.W - m.P.l - m.P.r)) * (m.n - 1))));
    const g = document.getElementById('perf-hover');
    g.classList.remove('hidden');
    document.getElementById('perf-hover-line').setAttribute('x1', m.x(i));
    document.getElementById('perf-hover-line').setAttribute('x2', m.x(i));
    m.series.forEach((s, k) => { const c = document.getElementById(`perf-dot-${k}`); c.setAttribute('cx', m.x(i)); c.setAttribute('cy', m.y(s.vals[i])); });
    const tip = document.getElementById('perf-tip');
    tip.innerHTML = `<p class="font-semibold mb-1">${esc(fmtDate(d.dates[i]))}</p>${m.series.map((s) => `<p class="flex justify-between gap-4"><span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-0.5 inline-block" style="background:${s.color}"></span>${esc(s.label)}</span><span class="font-mono font-semibold">${esc(pct(s.vals[i], 2, true))}</span></p>`).join('')}`;
    tip.classList.remove('hidden');
    const left = (m.x(i) / m.W) * rect.width;
    tip.style.left = `${Math.min(Math.max(8, left + 12), rect.width - tip.offsetWidth - 8)}px`;
  };
  window.perfHoverEnd = () => { document.getElementById('perf-hover')?.classList.add('hidden'); document.getElementById('perf-tip')?.classList.add('hidden'); };

  function renderPerformance() {
    const el = document.getElementById('view-performance');
    if (!state.holdings.length) { el.innerHTML = card(`<p class="text-sm text-zinc-500">${esc(L.perf.empty)}</p>`); return; }
    const d = state.perf[state.perfRange];
    const pills = ['1M', '3M', '6M', 'YTD', '1Y'].map((r) => `<button type="button" aria-pressed="${state.perfRange === r}" onclick="setPerfRange('${r}')" class="px-3 py-1 rounded-md text-xs font-mono ${state.perfRange === r ? 'bg-white text-zinc-900 font-semibold shadow-sm' : 'text-zinc-600 hover:text-zinc-900'}">${r}</button>`).join('');
    let body;
    if (!d) body = `<div class="h-72 skeleton" role="status" aria-label="${esc(L.loading)}"></div>`;
    else if (!d.available || !d.portfolio) body = errorBox(`SF.reload('perf')`).replace(esc(L.err.load), esc(L.perf.unavailable));
    else {
      const stats = [[L.perf.portfolio, d.returns.portfolio, 'bg-zinc-900'], [L.perf.spy, d.returns.SPY, 'bg-sky-600'], [L.perf.qqq, d.returns.QQQ, 'bg-violet-600']];
      const diff = d.returns.portfolio != null && d.returns.SPY != null ? d.returns.portfolio - d.returns.SPY : null;
      body = `<div class="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-4">
          <div class="flex flex-wrap gap-x-6 gap-y-3 tabular-nums">${stats.map(([l, v, c]) => `<div><span class="text-[11px] text-zinc-500 font-medium flex items-center gap-1.5"><span class="w-2.5 h-0.5 ${c}" aria-hidden="true"></span>${esc(l)}</span><span class="text-base font-semibold font-mono ${toneCls(v)}">${esc(pct(v, 2, true))}</span></div>`).join('')}
            <div><span class="text-[11px] text-zinc-500 font-medium">${esc(L.perf.diff)}</span><span class="block text-base font-semibold font-mono ${toneCls(diff)}">${esc(pct(diff, 2, true))}</span></div></div>
          <div class="flex gap-4 text-xs">
            <label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" ${state.showSpy ? 'checked' : ''} onchange="toggleBenchmark('spy', this.checked)" class="accent-zinc-900" />SPY</label>
            <label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" ${state.showQqq ? 'checked' : ''} onchange="toggleBenchmark('qqq', this.checked)" class="accent-zinc-900" />QQQ</label></div></div>
        <div class="relative rounded-lg border border-zinc-200 bg-zinc-50 p-2 sm:p-3">${chartSvg(d)}<div id="perf-tip" class="hidden pointer-events-none absolute top-3 z-10 bg-white border border-zinc-200 rounded-lg px-3 py-2 shadow-md text-xs min-w-[180px]"></div></div>
        <div class="mt-3 space-y-1 text-[11px] text-zinc-500 leading-relaxed">
          ${d.coveragePct < 99.95 ? `<p class="text-amber-800">${esc(fill(L.perf.coverage, { p: pct(d.coveragePct), list: d.missing.join(', ') }))}</p>` : ''}
          ${d.nonUsd?.length ? `<p>${esc(fill(L.perf.local, { list: d.nonUsd.join(', ') }))}</p>` : ''}
          <p>${esc(fill(L.perf.source, { s: d.source, d: fmtDate(d.base) }))}</p></div>`;
    }
    const contrib = d?.available && d.contributions?.length ? card(`${cardHead(L.perf.contrib, '')}
      <div class="overflow-x-auto -mx-5 px-5"><table class="w-full text-sm"><thead><tr class="border-b border-zinc-200 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
        <th scope="col" class="pb-2 text-left">${esc(L.alloc.holding)}</th><th scope="col" class="pb-2 text-right">${esc(L.perf.weight)}</th><th scope="col" class="pb-2 text-right">${esc(L.perf.ret)}</th><th scope="col" class="pb-2 text-right">${esc(L.perf.contribution)}</th></tr></thead>
        <tbody class="divide-y divide-zinc-100">${d.contributions.map((c) => `<tr><td class="py-2 font-semibold text-[13px]">${esc(c.ticker)}</td><td class="py-2 text-right font-mono text-xs">${esc(pct(c.weight))}</td>
          <td class="py-2 text-right font-mono text-xs ${toneCls(c.returnPct)}">${esc(pct(c.returnPct, 1, true))}</td><td class="py-2 text-right font-mono text-xs ${toneCls(c.contributionPct)}">${esc(pct(c.contributionPct, 2, true))}</td></tr>`).join('')}</tbody></table></div>`) : '';
    el.innerHTML = card(`<div class="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-4">
        <div class="max-w-3xl"><h1 class="text-lg sm:text-xl font-semibold tracking-tight">${esc(L.perf.title)}</h1><p class="text-xs sm:text-sm text-zinc-500 mt-1 leading-relaxed">${esc(L.perf.subtitle)}</p></div>
        <div class="inline-flex items-center bg-zinc-100 p-0.5 rounded-lg border border-zinc-200 self-start" role="group">${pills}</div></div>${body}`, 'sm:p-6') + contrib;
  }

  async function loadPerf(range) {
    if (!state.holdings.length) return;
    try {
      state.perf[range] = await api(`/api/performance?range=${range}`);
    } catch {
      state.perf[range] = { available: false };
    }
    renderSummary();
    if (state.activeTab === 'performance') renderPerformance();
  }

  // ------------------------------------------------------------------ journal
  function journalPrice(ticker) {
    const q = state.quotes?.[ticker];
    return q?.localPrice != null ? { price: q.localPrice, currency: q.currency || 'USD' } : null;
  }

  function reviewLines(entry) {
    const pack = state.journalReviews?.entries?.find((row) => row.id === entry.id);
    if (!pack?.reviews) return '';
    const lines = pack.reviews.map((review) => {
      if (review.ready && review.text) return `<p class="text-[12px] leading-relaxed text-zinc-700">${esc(review.text)}</p>`;
      if (review.reason === 'not due') return `<p class="text-[11px] text-zinc-500">${esc(fill(L.journal.reviewPending, { m: review.months, d: fmtDate(review.to) }))}</p>`;
      if (review.reason === 'price unavailable') return `<p class="text-[11px] text-zinc-500">${esc(fill(L.journal.reviewMissing, { m: review.months }))}</p>`;
      return '';
    }).join('');
    if (!lines) return '';
    return `<div class="space-y-1 border-t border-zinc-200 pt-2">${lines}</div>`;
  }

  function renderJournal() {
    const el = document.getElementById('view-journal');
    const actions = Object.keys(L.journal.actions);
    const form = state.journalOpen ? `<form id="journal-form" class="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3 anim-pop" novalidate>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label for="j-ticker" class="block text-[11px] font-medium text-zinc-700 mb-1">${esc(L.journal.ticker)}</label>
            <input id="j-ticker" required maxlength="24" autocomplete="off" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm font-mono font-semibold uppercase" /></div>
          <div><label for="j-action" class="block text-[11px] font-medium text-zinc-700 mb-1">${esc(L.journal.action)}</label>
            <select id="j-action" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm">${actions.filter((a) => a !== 'Plan').map((a) => `<option value="${a}">${esc(L.journal.actions[a])}</option>`).join('')}</select></div>
          ${isPct() ? '' : `<div><label for="j-price" class="block text-[11px] font-medium text-zinc-700 mb-1">${esc(L.journal.price)}</label>
            <input id="j-price" type="number" step="any" min="0" inputmode="decimal" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm font-mono" /></div>`}
        </div>
        <div><label for="j-note" class="block text-[11px] font-medium text-zinc-700 mb-1">${esc(L.journal.note)}</label>
          <textarea id="j-note" rows="3" required maxlength="1000" placeholder="${esc(L.journal.notePh)}" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm"></textarea></div>
        <p id="j-error" role="alert" class="hidden text-xs text-rose-700"></p>
        <div class="flex justify-end gap-2">${btn(esc(L.cancel), 'toggleJournalForm()')}<button type="submit" class="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold">${esc(L.journal.save)}</button></div>
      </form>` : '';
    const entries = state.decisionJournal.length ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">${state.decisionJournal.map((e) => {
      const now = journalPrice(e.ticker);
      const since = e.price && now && (!e.currency || e.currency === now.currency) ? (now.price / e.price - 1) * 100 : null;
      return `<article class="p-4 rounded-xl border border-zinc-200 bg-zinc-50 flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2"><span class="font-semibold text-sm">${esc(e.ticker)}</span><span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-zinc-200 text-zinc-700">${esc(L.journal.actions[e.action] ?? e.action)}</span></div>
          <span class="text-[11px] text-zinc-500 tabular-nums">${esc(fmtDate(e.date))}</span></div>
        ${(e.price && !isPct()) || e.pe ? `<div class="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-zinc-500 tabular-nums">
          ${e.price && !isPct() ? `<span>${esc(L.journal.price)}: <strong class="text-zinc-800">${esc(money(e.price, { currency: e.currency || 'USD' }))}</strong></span>` : ''}
          ${e.pe ? `<span>${esc(L.journal.peAt)}: <strong class="text-zinc-800">${esc(nf(e.pe, 1))}x</strong></span>` : ''}
          ${since != null ? `<span>${esc(L.journal.since)}: <strong class="${toneCls(since)}">${esc(pct(since, 1, true))}</strong></span>` : ''}</div>` : ''}
        <p class="text-[13px] text-zinc-700 leading-relaxed whitespace-pre-line">${esc(e.note)}</p>
        ${reviewLines(e)}
        <div class="text-right"><button type="button" onclick="deleteJournalEntry('${esc(e.id)}')" class="text-[11px] font-semibold text-zinc-500 hover:text-rose-700">${esc(L.journal.del)}</button></div></article>`;
    }).join('')}</div>` : `<p class="text-sm text-zinc-500 py-6 text-center">${esc(L.journal.empty)}</p>`;
    const reviewStatus = state.journalReviewsError
      ? `<p class="text-xs text-zinc-500">${esc(L.journal.reviewError)}</p>`
      : (state.decisionJournal.length && !state.journalReviews ? `<p class="text-xs text-zinc-500">${esc(L.journal.reviewLoading)}</p>` : '');
    const reviewSource = !state.journalReviewsError && state.journalReviews?.source
      ? `<p class="text-[11px] leading-relaxed text-zinc-400">${esc(state.journalReviews.source)}</p>` : '';
    el.innerHTML = card(`<div class="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div class="max-w-2xl"><h1 class="text-lg sm:text-xl font-semibold tracking-tight">${esc(L.journal.title)}</h1><p class="text-xs sm:text-sm text-zinc-500 mt-1">${esc(L.journal.subtitle)}</p></div>
        ${state.journalOpen ? '' : btn('+ ' + esc(L.journal.add), 'toggleJournalForm()', 'primary')}</div>
      <div class="space-y-4">${form}${reviewStatus}${reviewSource}${entries}</div>`, 'sm:p-6');
    if (state.journalOpen) {
      const tickerInput = document.getElementById('j-ticker');
      window.SFTicker?.attach(tickerInput, { strings: { noMatches: S.searchNoMatches, searching: S.searchSearching } });
      tickerInput.addEventListener('change', () => {
        const p = journalPrice(tickerInput.value.trim().toUpperCase());
        const priceInput = document.getElementById('j-price');
        if (p && priceInput && !priceInput.value) priceInput.value = Math.round(p.price * 100) / 100;
      });
      document.getElementById('journal-form').addEventListener('submit', submitJournal);
      tickerInput.focus();
    }
  }

  function submitJournal(ev) {
    ev.preventDefault();
    const ticker = document.getElementById('j-ticker').value.trim().toUpperCase();
    const note = document.getElementById('j-note').value.trim();
    const errEl = document.getElementById('j-error');
    if (!ticker || !note) { errEl.textContent = L.journal.required; errEl.classList.remove('hidden'); return; }
    const priceVal = Number(document.getElementById('j-price')?.value);
    const live = journalPrice(ticker);
    addJournal({ ticker, action: document.getElementById('j-action').value, note, price: !isPct() && priceVal > 0 ? priceVal : null, currency: live?.currency ?? 'USD' });
    state.journalOpen = false;
    toast(L.journal.saved);
    loadJournalReviews();
  }

  function addJournal(entry) {
    const pe = rowFor(entry.ticker)?.metrics?.pe?.value ?? null;
    state.decisionJournal.unshift({ id: `j-${Date.now()}`, date: new Date().toISOString().slice(0, 10), pe: pe ? Math.round(pe * 10) / 10 : null, ...entry });
    changed();
  }

  // ------------------------------------------------------------------ alerts tab (real settings)
  function renderAlerts() {
    const el = document.getElementById('view-alerts');
    const a = state.alerts;
    if (!a) { el.innerHTML = card(state.alertsError ? errorBox("SF.reload('alerts')") : `<div class="h-48 skeleton" role="status" aria-label="${esc(L.loading)}"></div>`); return; }
    const field = (id, key, val, step, min, max) => `<div><label for="${id}" class="block text-xs font-medium text-zinc-700 mb-1">${esc(S[key])}</label>
      <input id="${id}" type="number" step="${step}" min="${min}" max="${max}" value="${esc(val)}" inputmode="decimal" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm font-mono" /></div>`;
    const label = { sent: S.statusSent, failed: S.statusFailed, test: S.statusTest };
    el.innerHTML = card(`<form id="alerts-form" class="space-y-5" novalidate>
      <div><h1 class="text-lg sm:text-xl font-semibold tracking-tight">${esc(S.alertsTitle)}</h1><p class="text-xs sm:text-sm text-zinc-500 mt-1 leading-relaxed max-w-3xl">${esc(S.alertsDesc)}</p></div>
      <label class="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 cursor-pointer max-w-xl">
        <span class="text-sm font-semibold">${esc(S.alertsEnabled)}</span>
        <span class="relative inline-flex items-center"><input id="al-enabled" type="checkbox" role="switch" class="peer sr-only" ${a.enabled ? 'checked' : ''} />
          <span class="w-10 h-6 rounded-full bg-zinc-300 peer-checked:bg-emerald-600 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500"></span>
          <span class="absolute left-1 top-1 w-4 h-4 rounded-full shadow transition-transform peer-checked:translate-x-4" style="background:#f4f4f6"></span></span></label>
      <label class="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 cursor-pointer max-w-xl">
        <span class="text-sm font-semibold">${esc(S.digestEnabled)}</span>
        <span class="relative inline-flex items-center"><input id="al-digest" type="checkbox" role="switch" class="peer sr-only" ${a.digest_enabled !== false ? 'checked' : ''} />
          <span class="w-10 h-6 rounded-full bg-zinc-300 peer-checked:bg-emerald-600 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500"></span>
          <span class="absolute left-1 top-1 w-4 h-4 rounded-full shadow transition-transform peer-checked:translate-x-4" style="background:#f4f4f6"></span></span></label>
      <label class="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 cursor-pointer max-w-xl">
        <span class="text-sm font-semibold">${esc(S.journalReviews)}</span>
        <span class="relative inline-flex items-center"><input id="al-journal" type="checkbox" role="switch" class="peer sr-only" ${a.journal_reviews === true ? 'checked' : ''} />
          <span class="w-10 h-6 rounded-full bg-zinc-300 peer-checked:bg-emerald-600 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500"></span>
          <span class="absolute left-1 top-1 w-4 h-4 rounded-full shadow transition-transform peer-checked:translate-x-4" style="background:#f4f4f6"></span></span></label>
      <label class="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 cursor-pointer max-w-xl">
        <span class="text-sm font-semibold">${esc(S.urgentEnabled)}</span>
        <span class="relative inline-flex items-center"><input id="al-urgent" type="checkbox" role="switch" class="peer sr-only" ${a.urgent_enabled !== false ? 'checked' : ''} />
          <span class="w-10 h-6 rounded-full bg-zinc-300 peer-checked:bg-emerald-600 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500"></span>
          <span class="absolute left-1 top-1 w-4 h-4 rounded-full shadow transition-transform peer-checked:translate-x-4" style="background:#f4f4f6"></span></span></label>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div class="sm:col-span-2 lg:col-span-3 max-w-xl"><label for="al-email" class="block text-xs font-medium text-zinc-700 mb-1">${esc(S.alertEmail)}</label>
          <input id="al-email" type="email" required value="${esc(a.email)}" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm" /></div>
        ${field('al-drop', 'dropPct', a.drop_pct, 0.5, 0.5, 90)}${field('al-window', 'windowDays', a.window_days, 1, 1, 60)}${field('al-roic', 'minRoic', a.min_roic, 0.5, 0, 100)}
        ${field('al-debt', 'maxDebt', a.max_net_debt_to_fcf, 0.1, 0, 50)}${field('al-margin', 'maxMarginDecline', a.max_margin_decline_bps, 10, 0, 2000)}
      </div>
      <p class="text-[11px] font-semibold leading-relaxed ${a.mailConfigured ? 'text-emerald-700' : 'text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2'}">${esc(a.mailConfigured ? S.mailServerConfigured : S.mailServerMissing)}</p>
      <div class="flex flex-col sm:flex-row sm:flex-wrap gap-2 pt-3 border-t border-zinc-100">
        <button type="submit" class="px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold">${esc(S.save)}</button>
        <button type="button" onclick="alertAction('test')" class="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold">${esc(S.sendTest)}</button>
        <button type="button" onclick="alertAction('run')" class="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold">${esc(S.runCheck)}</button></div>
      <p id="alerts-status" role="status" class="text-xs text-zinc-600 min-h-[1em]">${esc(state.alertsStatus)}</p>
      <div><h2 class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">${esc(S.recentAlerts)}</h2>
        <ul class="mt-2 divide-y divide-zinc-100 text-xs">${state.alertEvents.length ? state.alertEvents.map((e) => `<li class="py-2 flex flex-wrap gap-x-3 gap-y-0.5"><span class="font-mono font-semibold">${esc(e.ticker)}</span>
          <span class="font-semibold ${e.status === 'failed' ? 'text-rose-700' : 'text-emerald-700'}">${esc(label[e.status] || e.status)}</span><span class="text-zinc-500">${esc(fmtDate(e.created_at, { dateStyle: 'medium', timeStyle: 'short' }))}</span>
          ${e.error ? `<span class="w-full text-rose-700">${esc(e.error)}</span>` : ''}</li>`).join('') : `<li class="py-2 text-zinc-500">${esc(S.noAlerts)}</li>`}</ul></div>
    </form>`, 'sm:p-6');
    document.getElementById('alerts-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      setAlertStatus(S.sending);
      try { await saveAlerts(); setAlertStatus(S.saved); } catch (e) { setAlertStatus(e.data?.message || S.errGeneric); }
    });
    document.getElementById('al-enabled').addEventListener('change', async () => {
      try { await saveAlerts(); setAlertStatus(S.saved); } catch (e) { setAlertStatus(e.data?.message || S.errGeneric); }
    });
  }

  const alertBody = () => ({
    enabled: document.getElementById('al-enabled').checked,
    email: document.getElementById('al-email').value,
    drop_pct: Number(document.getElementById('al-drop').value),
    window_days: Number(document.getElementById('al-window').value),
    min_roic: Number(document.getElementById('al-roic').value),
    max_net_debt_to_fcf: Number(document.getElementById('al-debt').value),
    max_margin_decline_bps: Number(document.getElementById('al-margin').value),
    digest_enabled: document.getElementById('al-digest').checked,
    urgent_enabled: document.getElementById('al-urgent').checked,
    journal_reviews: document.getElementById('al-journal').checked,
  });
  async function saveAlerts() {
    const body = alertBody();
    await post('/api/alerts/settings', body);
    Object.assign(state.alerts, body);
  }
  function setAlertStatus(msg) {
    state.alertsStatus = msg;
    const el = document.getElementById('alerts-status');
    if (el) el.textContent = msg;
  }
  window.alertAction = async (kind) => {
    setAlertStatus(S.sending);
    try {
      await saveAlerts();
      if (kind === 'test') {
        const r = await post('/api/alerts/test');
        setAlertStatus(fill(S.testSent, { email: r.to }));
      } else {
        const r = await post('/api/alerts/run');
        let msg = fill(S.checkDone, { n: r.checked, alerts: r.sent, skipped: r.skipped });
        if (r.wouldAlert?.length) msg += ' · ' + fill(S.wouldAlert, { list: r.wouldAlert.join(', ') });
        if (!r.emailConfigured) msg += ' · ' + S.emailNotConfigured;
        setAlertStatus(msg);
      }
    } catch (e) {
      setAlertStatus(e.data?.error === 'email_not_configured' ? S.emailNotConfigured : (e.data?.message || S.errGeneric));
    }
    loadAlertEvents();
  };
  async function loadJournalReviews() {
    if (!state.decisionJournal.length) {
      state.journalReviews = { entries: [], source: null };
      state.journalReviewsError = false;
      if (state.activeTab === 'journal') renderJournal();
      return;
    }
    try {
      state.journalReviews = await api('/api/journal/reviews');
      state.journalReviewsError = Boolean(state.journalReviews?.error);
    } catch {
      state.journalReviews = state.journalReviews ?? { entries: [], source: null };
      state.journalReviewsError = true;
    }
    if (state.activeTab === 'journal') renderJournal();
  }
  async function loadAlerts() {
    try { state.alerts = await api('/api/alerts/settings'); state.alertsError = false; } catch { state.alertsError = true; }
    await loadAlertEvents(false);
    if (state.activeTab === 'alerts') renderAlerts();
  }
  async function loadAlertEvents(render = true) {
    state.alertEvents = await api('/api/alerts/events').catch(() => []);
    if (render && state.activeTab === 'alerts') renderAlerts();
  }

  // ------------------------------------------------------------------ drawers & modal
  let lastFocus = null;
  window.showDrawer = () => {
    lastFocus = document.activeElement;
    document.getElementById('drawer-backdrop').classList.remove('hidden');
    document.getElementById('slide-over-drawer').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(() => document.getElementById('drawer-close').focus(), 30);
  };
  window.closeDrawer = () => {
    if (document.getElementById('slide-over-drawer').classList.contains('hidden')) return;
    document.getElementById('drawer-backdrop').classList.add('hidden');
    document.getElementById('slide-over-drawer').classList.add('hidden');
    document.body.style.overflow = '';
    lastFocus?.focus?.();
  };

  const kv = (label, value) => `<div><span class="text-[10px] uppercase tracking-wider text-zinc-500 font-medium block">${esc(label)}</span><span class="text-sm font-semibold font-mono tabular-nums">${value}</span></div>`;

  window.openHoldingDetailDrawer = (ticker) => {
    const h = state.holdings.find((x) => x.ticker === ticker);
    if (!h) return window.openOpportunityDrawer?.(ticker);
    const r = rowFor(ticker);
    const w = weightOf(h);
    const q = state.quotes?.[ticker];
    const cal = state.calendar?.rows?.find((x) => x.ticker === ticker);
    const news = (state.news?.items ?? []).filter((n) => n.ticker === ticker).slice(0, 4);
    document.getElementById('drawer-header-content').innerHTML = `<div class="flex items-center gap-2 flex-wrap"><span class="text-lg font-bold">${esc(ticker)}</span>${window.SFResearch?.statusPill(statusOfHolding(h), h.exitBreached) ?? ''}</div>
      <p class="text-xs text-zinc-500 mt-0.5">${esc(r?.name || h.name || '')}${r ? ' · ' + window.SFResearch.listingLine(r) : ''}</p>`;
    const pos = `<div class="grid grid-cols-3 gap-3 p-3 rounded-lg bg-zinc-50 border border-zinc-200">
      ${kv(L.drawer.weight, esc(pct(w)))}${kv(L.drawer.target, hasTargets() ? esc(pct(Number(h.targetPct) || 0)) : L.na)}${isPct() ? kv(L.alloc.drift, hasTargets() ? esc(pct(w - (Number(h.targetPct) || 0), 1, true)) : L.na) : kv(L.drawer.value, esc(money(Number(h.value))))}</div>
      ${!isPct() && q?.localPrice != null ? `<p class="text-[11px] text-zinc-500 mt-1">${esc(L.drawer.price)}: ${esc(money(q.localPrice, { currency: q.currency || 'USD' }))}${q.asOf ? ` · ${esc(fmtDate(q.asOf, { dateStyle: 'medium', timeStyle: 'short' }))}` : ''}</p>` : ''}`;
    const metrics = r?.metrics ? window.SFResearch.metricTable(r, ['pe', 'fcfYield', 'evToFcf', r.isFinancial ? 'roe' : 'roic', 'operatingMargin', 'revenueGrowth', 'netDebtToFcf', 'drawdown52w'])
      : research() ? `<p class="text-xs text-zinc-500">${esc(window.SFResearch.unavailableText())}</p>` : skel('w-full', 'h-24');
    const filings = !state.calendar ? skel('w-full', 'h-12') : cal?.filings?.length ? `<ul class="space-y-1.5 text-xs">${cal.filings.slice(0, 5).map((f) => `<li class="flex justify-between gap-3"><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer" class="underline underline-offset-2 decoration-zinc-300 hover:text-zinc-900 text-zinc-700">${esc(filingLabel(f))}</a><span class="text-zinc-500 tabular-nums shrink-0">${esc(fmtDate(f.date))}</span></li>`).join('')}</ul>`
      : `<p class="text-xs text-zinc-500">${esc(L.drawer.noFilings)}</p>`;
    const newsHtml = news.length ? `<ul class="space-y-2 text-xs">${news.map((n) => `<li><a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer" class="font-medium hover:underline">${esc(n.title)}</a><span class="block text-[11px] text-zinc-500">${esc(n.source || '')} · ${esc(relTime(n.publishedAt))}</span></li>`).join('')}</ul>` : `<p class="text-xs text-zinc-500">${esc(L.drawer.noNews)}</p>`;
    const thesis = h.whyIOwn || h.exitTrigger ? `<dl class="space-y-2 text-xs"><div><dt class="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">${esc(L.drawer.why)}</dt><dd class="text-zinc-700 mt-0.5">${esc(h.whyIOwn || L.na)}</dd></div>
      <div><dt class="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">${esc(L.drawer.exit)}</dt><dd class="mt-0.5 ${h.exitBreached ? 'text-rose-700 font-medium' : 'text-zinc-700'}">${esc(h.exitTrigger || L.na)}</dd></div></dl>` : `<p class="text-xs text-zinc-500">${esc(L.drawer.noThesis)}</p>`;
    const sect = (title, inner) => `<section><h3 class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">${esc(title)}</h3>${inner}</section>`;
    const nextE = cal?.earnings ? `<p class="text-xs text-zinc-600">${esc(L.events.next)}: <strong class="font-mono">${esc(fmtDate(cal.earnings.date))}</strong> (${esc(cal.earnings.estimated ? L.events.est : L.events.confirmed)})</p>` : '';
    document.getElementById('drawer-body').innerHTML = `${pos}${sect(L.drawer.valuation, metrics)}${sect(L.drawer.filings, nextE + filings)}${sect(L.drawer.news, newsHtml)}
      ${sect(L.drawer.thesis, thesis + `<button type="button" onclick="closeDrawer(); switchTab('risk-radar'); startEditThesis('${esc(ticker)}')" class="mt-2 text-xs font-semibold underline underline-offset-2">${esc(L.drawer.editThesis)}</button>`)}`;
    document.getElementById('drawer-footer').innerHTML = `<div class="flex items-center justify-between gap-2">
      <button type="button" onclick="removeHolding('${esc(ticker)}')" class="px-3 py-2 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50">${esc(L.drawer.remove)}</button>
      ${btn(esc(L.close), 'closeDrawer()', 'primary')}</div>`;
    showDrawer();
  };

  window.removeHolding = (ticker) => {
    if (!confirm(fill(L.drawer.confirmRemove, { t: ticker }))) return;
    state.holdings = state.holdings.filter((h) => h.ticker !== ticker);
    closeDrawer();
    changed();
    toast(fill(L.drawer.removed, { t: ticker }));
  };

  let planCash = '';
  window.openRebalanceDrawer = () => {
    document.getElementById('drawer-header-content').innerHTML = `<h2 class="text-lg font-semibold">${esc(L.plan.title)}</h2><p class="text-xs text-zinc-500 mt-0.5">${esc(L.plan.subtitle)}</p>`;
    document.getElementById('drawer-body').innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label for="plan-cash" class="block text-xs font-medium text-zinc-700 mb-1">${esc(isPct() ? L.plan.cashPct : L.plan.cashUsd)}</label>
          <input id="plan-cash" type="number" min="0" step="any" inputmode="decimal" value="${esc(planCash)}" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm font-mono" /></div>
        <div><label for="plan-monthly" class="block text-xs font-medium text-zinc-700 mb-1">${esc(L.plan.monthly)}</label>
          <input id="plan-monthly" type="number" min="0" step="any" inputmode="decimal" value="${esc(state.contribution ?? '')}" class="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm font-mono" /></div></div>
      <div id="plan-out"></div><p class="text-[11px] text-zinc-500 leading-relaxed">${esc(L.plan.note)}</p>`;
    document.getElementById('drawer-footer').innerHTML = `<div class="flex items-center justify-end gap-2">${btn(esc(L.close), 'closeDrawer()')}<button id="plan-log" type="button" onclick="logPlan()" class="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50" disabled>${esc(L.plan.log)}</button></div>`;
    const update = () => {
      planCash = document.getElementById('plan-cash').value;
      const monthly = Number(document.getElementById('plan-monthly').value) || 0;
      state.contribution = monthly > 0 ? monthly : null;
      const out = document.getElementById('plan-out');
      if (!hasTargets()) { out.innerHTML = `<p class="text-sm text-zinc-600">${esc(L.plan.noTargets)}</p>`; return; }
      const cashAmt = isPct() ? (total() * (Number(planCash) || 0)) / 100 : Number(planCash) || 0;
      const monthlyAmt = isPct() ? (total() * monthly) / 100 : monthly;
      const rows = SFPlan.cashPlan(state.holdings, cashAmt);
      const fmtAmount = (a) => (isPct() ? pct(total() > 0 ? (a / total()) * 100 : 0, 2) : money(a, { decimals: 0 }));
      const months = SFPlan.monthsToTarget(state.holdings, monthlyAmt);
      const band = outsideBand();
      out.innerHTML = `${cashAmt > 0 ? `<div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-zinc-200 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          <th scope="col" class="pb-2 text-left">${esc(L.plan.holding)}</th><th scope="col" class="pb-2 text-right">${esc(L.plan.now)}</th><th scope="col" class="pb-2 text-right">${esc(L.plan.after)}</th><th scope="col" class="pb-2 text-right">${esc(L.plan.target)}</th><th scope="col" class="pb-2 text-right">${esc(L.plan.amount)}</th></tr></thead>
          <tbody class="divide-y divide-zinc-100">${rows.map((r) => `<tr><td class="py-2 font-semibold text-[13px]">${esc(r.ticker)}</td><td class="py-2 text-right font-mono text-xs">${esc(pct(r.now))}</td><td class="py-2 text-right font-mono text-xs">${esc(pct(r.after))}</td><td class="py-2 text-right font-mono text-xs text-zinc-500">${esc(pct(r.target))}</td>
            <td class="py-2 text-right font-mono text-xs font-semibold">${r.amount > 0.005 ? esc(fmtAmount(r.amount)) : L.na}</td></tr>`).join('')}</tbody></table></div>` : `<p class="text-sm text-zinc-500">${esc(L.plan.nothing)}</p>`}
        <div class="mt-4 space-y-1.5 text-xs text-zinc-600">${band.length ? months.map((m) => `<p>${esc(fill(L.plan.months, { a: fmtAmount(monthlyAmt), t: m.ticker, n: nf(m.months, 0) }))}</p>`).join('') : `<p>${esc(L.plan.withinAll)}</p>`}</div>`;
      document.getElementById('plan-log').disabled = !(cashAmt > 0);
      document.getElementById('plan-log').onclick = () => {
        const list = rows.filter((r) => r.amount > 0.005).map((r) => `${r.ticker} ${fmtAmount(r.amount)}`).join(', ');
        addJournal({ ticker: '—', action: 'Plan', note: fill(L.plan.planNote, { list }), price: null });
        closeDrawer();
        toast(L.plan.logged);
      };
    };
    document.getElementById('plan-cash').addEventListener('input', update);
    document.getElementById('plan-monthly').addEventListener('input', () => { update(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 800); });
    update();
    showDrawer();
  };

  window.openAddPositionModal = () => {
    const f = document.getElementById('add-position-form');
    f.reset();
    document.getElementById('add-form-error').classList.add('hidden');
    document.getElementById('input-value-label').textContent = isPct() ? L.add.valuePct : L.add.valueUsd;
    const v = document.getElementById('input-value');
    v.min = isPct() ? '0.5' : '0.01';
    v.max = isPct() ? '90' : '';
    document.getElementById('input-ticker').placeholder = S.searchHint || '';
    lastFocus = document.activeElement;
    document.getElementById('add-modal-backdrop').classList.remove('hidden');
    setTimeout(() => document.getElementById('input-ticker').focus(), 30);
  };
  window.closeAddPositionModal = (ev) => {
    if (ev && ev.target !== document.getElementById('add-modal-backdrop')) return;
    if (document.getElementById('add-modal-backdrop').classList.contains('hidden')) return;
    document.getElementById('add-modal-backdrop').classList.add('hidden');
    lastFocus?.focus?.();
  };
  function submitAdd(ev) {
    ev.preventDefault();
    const ticker = document.getElementById('input-ticker').value.trim().toUpperCase();
    const name = document.getElementById('input-name').value.trim();
    const raw = Number(document.getElementById('input-value').value);
    const target = Number(document.getElementById('input-target').value) || 0;
    const err = document.getElementById('add-form-error');
    const bad = (msg) => { err.textContent = msg; err.classList.remove('hidden'); };
    if (!ticker || !(raw > 0)) return bad(L.add.err);
    if (isPct() && (raw < 0.5 || raw > 90)) return bad(L.add.errPct);
    const value = isPct() ? (state.holdings.length ? (total() * raw) / (100 - raw) : raw) : raw;
    const existing = state.holdings.find((h) => h.ticker === ticker);
    if (existing) {
      existing.value = Number(existing.value) + value;
      if (target) existing.targetPct = target;
    } else state.holdings.push({ ticker, name: name || undefined, value: Math.round(value * 10000) / 10000, targetPct: target });
    closeAddPositionModal();
    changed();
    const tsum = SFPlan.targetSum(state.holdings);
    toast(SFPlan.targetsValid(state.holdings) ? fill(L.add.added, { t: ticker }) : fill(L.add.targetsNote, { t: ticker, v: pct(tsum) }));
    refreshData();
  }

  function toast(message, kind = 'ok') {
    const el = document.createElement('div');
    el.className = 'pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-medium shadow-lg anim-pop max-w-sm';
    el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${kind === 'error' ? 'bg-rose-400' : 'bg-emerald-400'} shrink-0" aria-hidden="true"></span><span>${esc(message)}</span>`;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .2s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 3600);
  }
  window.showToast = toast;

  // ------------------------------------------------------------------ global actions
  window.switchTab = (tab) => {
    if (!TABS.includes(tab)) tab = 'overview';
    state.activeTab = tab;
    TABS.forEach((t) => document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab));
    if (location.hash.slice(1) !== tab) history.replaceState(null, '', `#${tab}`);
    renderChrome();
    renderTab();
    if (tab === 'journal') loadJournalReviews();
    window.scrollTo({ top: 0 });
  };
  window.setConcentrationTab = (t) => { state.concTab = t; renderOverview(); };
  window.setNewsFilter = (t) => { state.newsFilter = t; renderOverview(); };
  window.setPerfRange = (r) => { state.perfRange = r; renderPerformance(); if (!state.perf[r]) loadPerf(r); };
  window.toggleBenchmark = (k, on) => { if (k === 'spy') state.showSpy = on; else state.showQqq = on; renderPerformance(); };
  window.setRiskFilter = (f) => { state.selectedRiskFilter = f; window.renderRiskRadarPage?.(); };
  window.toggleJournalForm = () => { state.journalOpen = !state.journalOpen; renderJournal(); };
  window.deleteJournalEntry = (id) => { if (!confirm(L.journal.confirmDel)) return; state.decisionJournal = state.decisionJournal.filter((e) => e.id !== id); changed(); };
  window.startEditTargets = () => { state.isEditingTargets = true; state.draftTargets = Object.fromEntries(state.holdings.map((h) => [h.ticker, Number(h.targetPct) || 0])); renderOverview(); };
  window.cancelEditTargets = () => { state.isEditingTargets = false; state.draftTargets = null; renderOverview(); };
  window.draftTarget = (t, v) => {
    state.draftTargets[t] = Math.max(0, Math.min(100, Number(v) || 0));
    const focused = document.activeElement?.id;
    renderOverview();
    if (focused) { const el = document.getElementById(focused); el?.focus(); const len = el?.value.length; try { el?.setSelectionRange(len, len); } catch {} }
  };
  window.saveTargets = () => {
    const draft = state.holdings.map((h) => ({ ...h, targetPct: state.draftTargets[h.ticker] }));
    if (!SFPlan.targetsValid(draft)) { toast(L.toast.targetsBad, 'error'); return; }
    state.holdings = draft;
    state.isEditingTargets = false;
    state.draftTargets = null;
    changed();
    toast(L.toast.targetsSaved);
  };
  window.startEditThesis = (t) => { state.editingThesisTicker = t; window.renderRiskRadarPage?.(); document.getElementById(`edit-why-${t}`)?.focus(); };
  window.cancelEditThesis = () => { state.editingThesisTicker = null; window.renderRiskRadarPage?.(); };
  window.saveEditedThesis = (t) => {
    const h = state.holdings.find((x) => x.ticker === t);
    if (!h) return;
    h.whyIOwn = document.getElementById(`edit-why-${t}`).value.trim();
    h.exitTrigger = document.getElementById(`edit-exit-${t}`).value.trim();
    h.exitBreached = document.getElementById(`edit-breached-${t}`).checked || undefined;
    state.editingThesisTicker = null;
    changed();
  };

  function renderTab() {
    const t = state.activeTab;
    if (t === 'watchlist' && window.SFFeatures?.renderWatchlist) { window.SFFeatures.renderWatchlist(); return; }
    if (t === 'overview') renderOverview();
    else if (t === 'performance') renderPerformance();
    else if (t === 'risk-radar') window.renderRiskRadarPage?.();
    else if (t === 'opportunities') window.renderOpportunitiesPage?.();
    else if (t === 'journal') renderJournal();
    else if (t === 'alerts') renderAlerts();
  }
  function renderAll() {
    renderChrome();
    renderSummary();
    renderTab();
  }
  window.renderAll = renderAll;

  // ------------------------------------------------------------------ loading
  async function loadQuotes() {
    if (!state.holdings.length) { state.quotes = {}; return; }
    try {
      state.quotes = await api('/api/quotes');
      let weighted = 0, covered = 0;
      for (const h of state.holdings) {
        const q = state.quotes[h.ticker];
        if (!q) continue;
        if (!isPct() && typeof q.price === 'number' && Number(h.shares) > 0) h.value = Math.round(Number(h.shares) * q.price * 100) / 100;
        if (typeof q.dailyChangePct === 'number') { weighted += q.dailyChangePct * (Number(h.value) || 0); covered += Number(h.value) || 0; }
      }
      state.dailyChangePct = covered > 0 ? weighted / covered : null;
    } catch {
      state.quotes = {};
      state.dailyChangePct = null;
    }
  }
  async function loadNews() {
    if (!state.holdings.length) return;
    try { state.news = await api('/api/news'); state.newsError = false; } catch { state.newsError = true; }
  }
  async function loadCalendar() {
    if (!state.holdings.length) return;
    try { state.calendar = await api('/api/calendar'); state.calendarError = false; } catch { state.calendarError = true; }
  }
  function refreshData() {
    state.perf = {};
    state.news = null;
    state.calendar = null;
    loadQuotes().then(renderAll);
    loadNews().then(renderAll);
    loadCalendar().then(renderAll);
    loadPerf('YTD');
    if (state.perfRange !== 'YTD') loadPerf(state.perfRange);
    window.SFResearch?.load();
    window.SFFeatures?.loadSignals?.();
  }

  const SF = {
    get mode() { return state.mode; },
    get language() { return lang; },
    async setLanguage(l) {
      await save();
      await post('/api/language', { language: l }).catch(() => {});
      location.reload();
    },
    reload(what) {
      if (what === 'news') { state.newsError = false; state.news = null; loadNews().then(renderAll); }
      if (what === 'calendar') { state.calendarError = false; state.calendar = null; loadCalendar().then(renderAll); }
      if (what === 'perf') { delete state.perf[state.perfRange]; renderPerformance(); loadPerf(state.perfRange); }
      if (what === 'alerts') { state.alertsError = false; renderAlerts(); loadAlerts(); }
      renderAll();
    },
  };
  window.SF = SF;

  async function boot() {
    const [me, saved] = await Promise.all([api('/api/me'), api('/api/portfolio')]);
    state.mode = me.mode;
    state.email = me.email;
    window.SFFeatures?.mergeLang?.(D);
    lang = ['en', 'es', 'pt'].includes(me.language) ? me.language : 'en';
    L = D[lang];
    locale = LOCALES[lang];
    document.documentElement.lang = lang;
    window.SFFeatures?.install?.({
      TABS, state, api, esc, card, cardHead, errorBox, btn, fmtDate, pct, money,
      get L() { return L; },
      toast, changed, renderAll, refreshData, renderOverview, renderTab,
    });
    state.holdings = Array.isArray(saved.holdings) ? saved.holdings : [];
    state.watchlist = Array.isArray(saved.watchlist) ? saved.watchlist : [];
    state.decisionJournal = Array.isArray(saved.decisionJournal) ? saved.decisionJournal : [];
    state.netInvestedCapital = Number(saved.netInvestedCapital) > 0 ? Number(saved.netInvestedCapital) : null;
    state.contribution = Number(saved.contribution) > 0 ? Number(saved.contribution) : null;
    lastSaved = serialize();

    window.SFResearch?.install(lang, { onUpdate: renderAll, thesis: L.thesis, cancel: L.cancel });
    window.SFTicker?.attach(document.getElementById('input-ticker'), { nameInput: document.getElementById('input-name'), strings: { noMatches: S.searchNoMatches, searching: S.searchSearching } });
    document.getElementById('add-position-form').addEventListener('submit', submitAdd);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawer(); closeAddPositionModal(); } });
    window.addEventListener('pagehide', () => {
      const body = serialize();
      if (body !== lastSaved) fetch('/api/portfolio', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: true });
    });
    window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.includes(t) && t !== state.activeTab) switchTab(t); });

    const initial = location.hash.slice(1);
    state.activeTab = TABS.includes(initial) ? initial : 'overview';
    TABS.forEach((t) => document.getElementById(`view-${t}`).classList.toggle('hidden', t !== state.activeTab));
    renderAll();
    document.getElementById('sf-boot')?.remove();

    refreshData();
    loadAlerts();
    if (state.activeTab === 'journal') loadJournalReviews();
  }

  window.addEventListener('DOMContentLoaded', () => {
    boot().catch((e) => {
      console.error(e);
      const b = document.getElementById('sf-boot');
      if (b) b.innerHTML = `<div class="text-center px-6"><p class="text-sm font-semibold">Couldn’t load your dashboard.</p><button type="button" onclick="location.reload()" class="mt-3 px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-semibold">Reload</button></div>`;
    });
  });
})();
