// Client-side translation and locale formatting for the dashboard.
// Rendered English text is split into a template ("{0} Buy Zones Active") plus
// numeric/date tokens; the template is looked up in /public/i18n/<lang>.json and
// tokens are re-formatted for the active locale. In privacy mode every dollar
// token is replaced with "•••" regardless of language.
window.SFI18N = (() => {
  const LOCALES = { en: 'en-US', es: 'es-ES', pt: 'pt-BR' };
  const MONTHS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
  const DATE_SRC = `\\b(?:${MONTHS}) \\d{1,2}, \\d{4}\\b`;
  const NUM_SRC = '[-+\u2212]?(?:US)?\\$?\\d[\\d,]*(?:\\.\\d+)?(?:%|x\\b|[kKMB]\\b)?';
  let TOKEN_RE = new RegExp(`${DATE_SRC}|${NUM_SRC}`, 'g');
  const tickers = new Set(['SPY', 'QQQ']);
  const literals = new Set(['SignalFolio']);

  function setLiterals(list) {
    list.forEach((t) => t && literals.add(String(t).trim()));
  }

  function setTickers(list) {
    list.forEach((t) => t && tickers.add(String(t).toUpperCase()));
    const alt = [...tickers].sort((a, b) => b.length - a.length).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    TOKEN_RE = new RegExp(`${DATE_SRC}|(?<![A-Za-z0-9.])(?:${alt})(?![A-Za-z0-9]|\\.[A-Za-z])|${NUM_SRC}`, 'g');
  }
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);

  let lang = 'en';
  let dict = {};
  let privacy = false;
  let observer = null;
  const collected = new Set();
  const orig = new WeakMap();
  const out = new WeakMap();

  function templatize(text) {
    const tokens = [];
    const template = text.replace(TOKEN_RE, (m) => {
      tokens.push(m);
      return `{${tokens.length - 1}}`;
    });
    return { template, tokens };
  }

  function formatToken(raw) {
    if (tickers.has(raw)) return raw;
    if (new RegExp(`^${DATE_SRC}$`).test(raw)) {
      if (lang === 'en') return raw;
      const d = new Date(raw);
      return isNaN(d) ? raw : new Intl.DateTimeFormat(LOCALES[lang], { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
    }
    const isCurrency = raw.includes('$');
    if (isCurrency && privacy) return '•••';
    if (lang === 'en') return raw;
    const sign = /^[-+\u2212]/.test(raw) ? raw[0] : '';
    const suffix = (raw.match(/(%|x|[kKMB])$/) || [''])[0];
    const body = raw.slice(sign.length).replace(/^US/, '').replace('$', '').slice(0, suffix ? -suffix.length : undefined);
    const hasDecimals = body.includes('.');
    if (!isCurrency && !hasDecimals && !body.includes(',') && suffix !== '%') return raw;
    const n = parseFloat(body.replace(/,/g, ''));
    if (!isFinite(n)) return raw;
    const decimals = hasDecimals ? body.split('.')[1].length : 0;
    const locale = LOCALES[lang];
    if (isCurrency && !suffix) {
      return sign + new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
    }
    const num = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
    if (isCurrency) return `${sign}US$ ${num}${suffix}`;
    if (suffix === '%') return `${sign}${num}${lang === 'es' ? '\u00a0%' : '%'}`;
    return `${sign}${num}${suffix}`;
  }

  function localize(text) {
    if (!text || !/\S/.test(text)) return text;
    const lead = text.match(/^\s*/)[0];
    const trail = text.match(/\s*$/)[0];
    const core = text.trim();
    const { template, tokens } = templatize(core);
    const translatable = !literals.has(core) && /[A-Za-z]{2,}/.test(template.replace(/\{\d+\}/g, ''));
    if (translatable && window.SFI18N.collecting) collected.add(template);
    let target = template;
    if (translatable && lang !== 'en' && typeof dict[template] === 'string') target = dict[template];
    if (!tokens.length && target === template) return text;
    const result = target.replace(/\{(\d+)\}/g, (_, i) => (tokens[i] !== undefined ? formatToken(tokens[i]) : ''));
    return lead + result + trail;
  }

  function skipNode(el) {
    for (let e = el; e; e = e.parentElement) {
      if (SKIP.has(e.tagName) || e.getAttribute?.('translate') === 'no') return true;
    }
    return false;
  }

  function processText(node) {
    if (skipNode(node.parentElement)) return;
    const current = node.nodeValue;
    if (out.get(node) !== current) orig.set(node, current);
    const next = localize(orig.get(node));
    out.set(node, next);
    if (next !== current) node.nodeValue = next;
  }

  function processAttrs(el) {
    if (skipNode(el)) return;
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const key = `data-sf-${a}`;
      const current = el.getAttribute(a);
      if (el.getAttribute(`${key}-out`) !== current) el.setAttribute(key, current);
      const next = localize(el.getAttribute(key));
      el.setAttribute(`${key}-out`, next);
      if (next !== current) el.setAttribute(a, next);
    }
  }

  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) return processText(root);
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    processAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === Node.TEXT_NODE) processText(n);
      else processAttrs(n);
    }
  }

  async function init(language, opts = {}) {
    lang = LOCALES[language] ? language : 'en';
    privacy = Boolean(opts.privacy);
    document.documentElement.lang = lang;
    if (lang !== 'en') {
      try {
        dict = await (await fetch(`/public/i18n/${lang}.json`, { cache: 'no-cache' })).json();
      } catch {
        dict = {};
      }
    }
    walk(document.body);
    document.title = localize(document.title);
    observer?.disconnect();
    observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'characterData') processText(r.target);
        else if (r.type === 'attributes') processAttrs(r.target);
        else r.addedNodes.forEach(walk);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  return { init, localize, setTickers, setLiterals, collected, collecting: false, get lang() { return lang; } };
})();
