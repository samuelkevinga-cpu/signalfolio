// Dashboard extensions: narrative timeline, watchlist tab, valuation/quality/thesis in the drawer.
(() => {
  const FE = {
    en: {
      tabs: { watchlist: 'Watchlist' },
      narrative: {
        title: 'Filing narrative',
        subtitle: 'What changed in recent SEC filings for your holdings and watchlist. Rules flag changes; summaries are plain language from the cited filing text.',
        none: 'No narrative changes detected yet for your tickers. New filings are checked on a schedule.',
        footer: 'Summaries from SEC EDGAR text. Not investment advice.',
      },
      watchlist: {
        title: 'Watchlist',
        subtitle: 'Tickers you follow without owning. Set a buy-below price to get an email when the market price reaches it.',
        ticker: 'Ticker', buyBelow: 'Buy below (USD)', note: 'Note', add: '+ Add to watchlist', empty: 'No watchlist tickers yet.', atBuy: 'At or below buy-below', above: 'Above buy-below', noPrice: 'Price unavailable',
        saved: 'Watchlist updated.',
      },
      drawer: { signals: 'Valuation history, quality & thesis', fscore: 'Piotroski F', zscore: 'Altman Z', percentile: 'P/E percentile (10y)', review: 'Needs review', thesisTests: 'Thesis tests' },
      thesis: { pass: 'Pass', fail: 'Fail', open: 'Open' },
    },
    es: {
      tabs: { watchlist: 'Seguimiento' },
      narrative: {
        title: 'Narrativa de informes',
        subtitle: 'Cambios recientes en informes de la SEC para tus posiciones y lista de seguimiento.',
        none: 'Aún no hay cambios narrativos para tus símbolos.',
        footer: 'Resúmenes del texto de la SEC. No es asesoramiento.',
      },
      watchlist: {
        title: 'Lista de seguimiento',
        subtitle: 'Símbolos que sigues sin tener en cartera. Define un precio de compra para recibir un correo.',
        ticker: 'Símbolo', buyBelow: 'Comprar por debajo de (USD)', note: 'Nota', add: '+ Añadir', empty: 'Sin símbolos en seguimiento.', atBuy: 'En o por debajo del nivel', above: 'Por encima del nivel', noPrice: 'Precio no disponible',
        saved: 'Lista actualizada.',
      },
      drawer: { signals: 'Historial, calidad y tesis', fscore: 'Piotroski F', zscore: 'Altman Z', percentile: 'Percentil PER (10 a)', review: 'Revisar', thesisTests: 'Pruebas de tesis' },
      thesis: { pass: 'Cumple', fail: 'No cumple', open: 'Abierto' },
    },
    pt: {
      tabs: { watchlist: 'Observação' },
      narrative: {
        title: 'Narrativa de relatórios',
        subtitle: 'Mudanças recentes em relatórios da SEC para suas posições e lista de observação.',
        none: 'Ainda não há mudanças narrativas para seus tickers.',
        footer: 'Resumos do texto da SEC. Não é recomendação.',
      },
      watchlist: {
        title: 'Lista de observação',
        subtitle: 'Tickers que você acompanha sem posição. Defina um preço de compra para receber e-mail.',
        ticker: 'Ticker', buyBelow: 'Comprar abaixo de (USD)', note: 'Nota', add: '+ Adicionar', empty: 'Nenhum ticker na lista.', atBuy: 'No ou abaixo do nível', above: 'Acima do nível', noPrice: 'Preço indisponível',
        saved: 'Lista atualizada.',
      },
      drawer: { signals: 'Histórico, qualidade e tese', fscore: 'Piotroski F', zscore: 'Altman Z', percentile: 'Percentil P/L (10a)', review: 'Revisar', thesisTests: 'Testes da tese' },
      thesis: { pass: 'Ok', fail: 'Falha', open: 'Aberto' },
    },
  };

  function merge(into, extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && typeof into[k] === 'object') merge(into[k], v);
      else into[k] = v;
    }
  }

  window.SFFeatures = {
    mergeLang(D) {
      for (const lang of ['en', 'es', 'pt']) merge(D[lang], FE[lang]);
    },
    install(h) {
      const { state, api, esc, card, cardHead, errorBox, btn, fmtDate, pct, money, L, toast, changed, renderAll, refreshData } = h;
      if (!h.TABS.includes('watchlist')) h.TABS.splice(h.TABS.length - 1, 0, 'watchlist');

      const signalFor = (ticker) => state.signals?.byTicker?.[ticker];

      function renderSignalBlock(sig) {
        if (!sig || sig.error) return `<p class="text-xs text-zinc-500">${esc(h.L.err.load)}</p>`;
        const v = sig.valuation;
        const q = sig.quality;
        const parts = [];
        if (v?.pe?.percentile != null) parts.push(`<div><span class="text-[10px] uppercase tracking-wider text-zinc-500">${esc(L.drawer.percentile)}</span><span class="block text-sm font-mono font-semibold">${esc(pct(v.pe.percentile))}</span></div>`);
        if (q && (q.quality != null || q.available || q.review?.length || q.fscore?.score != null)) {
          const label = q.quality === true ? "Solid" : q.quality === false ? "Watch" : (q.review?.length ? L.drawer.review : "—");
          parts.push(`<div><span class="text-[10px] uppercase tracking-wider text-zinc-500">Quality</span><span class="block text-sm font-mono font-semibold">${esc(label)}</span></div>`);
        }
        if (q?.fscore?.score != null) parts.push(`<div><span class="text-[10px] uppercase tracking-wider text-zinc-500">${esc(L.drawer.fscore)}</span><span class="block text-sm font-mono">${esc(q.fscore.score)}</span></div>`);
        const tests = sig.thesis?.rows;
        const testHtml = Array.isArray(tests) && tests.length
          ? `<ul class="mt-2 space-y-1 text-xs">${tests.map((t) => `<li class="flex justify-between gap-2"><span>${esc(t.label || t.id)}</span><span class="font-semibold ${t.pass ? 'text-emerald-700' : t.pass === false ? 'text-rose-700' : 'text-zinc-500'}">${esc(t.pass ? L.thesis.pass : t.pass === false ? L.thesis.fail : L.thesis.open)}</span></li>`).join('')}</ul>`
          : '';
        const narr = (sig.narrative?.events ?? []).slice(0, 2).map((e) => `<p class="text-xs text-zinc-700 mt-2 border-l-2 border-zinc-200 pl-2">${esc(e.summaryText || '')}</p>`).join('');
        return `<div class="grid grid-cols-2 gap-3">${parts.join('')}</div>${testHtml ? `<h4 class="mt-3 text-[10px] uppercase tracking-wider text-zinc-500 font-medium">${esc(L.drawer.thesisTests)}</h4>${testHtml}` : ''}${narr}`;
      }

      function renderNarrativeCard() {
        const n = state.signals;
        if (!n && state.signalsLoading) return card(`<div class="h-28 skeleton" role="status"></div>`, 'lg:col-span-2');
        if (n?.error) return card(errorBox('SFFeatures.loadSignals()'), 'lg:col-span-2');
        const items = (n?.timeline ?? []).slice(0, 6);
        if (!items.length) return card(`${cardHead(L.narrative.title, L.narrative.subtitle)}<p class="text-xs text-zinc-500">${esc(L.narrative.none)}</p>`, 'lg:col-span-2');
        const list = items.map((e) => {
          const sev = e.severity === 'red' ? 'bg-rose-100 text-rose-800' : e.severity === 'amber' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-700';
          return `<li class="py-2.5 border-b border-zinc-100 last:border-0"><div class="flex flex-wrap items-center gap-2 mb-1"><span class="font-mono text-xs font-semibold">${esc(e.ticker || '')}</span><span class="px-2 py-0.5 rounded text-[10px] font-semibold ${sev}">${esc(e.form)}</span><span class="text-[11px] text-zinc-500">${esc(fmtDate(e.filed))}</span></div><p class="text-xs text-zinc-700 leading-relaxed">${esc(e.summaryText || '')}</p></li>`;
        }).join('');
        return card(`${cardHead(L.narrative.title, L.narrative.subtitle)}<ul>${list}</ul><p class="mt-3 text-[11px] text-zinc-500">${esc(L.narrative.footer)}</p>`, 'lg:col-span-2');
      }

      function renderWatchlist() {
        const el = document.getElementById('view-watchlist');
        if (!el) return;
        const rows = state.watchlist ?? [];
        const body = rows.length ? `<form id="watchlist-form" class="space-y-4">
          <div class="overflow-x-auto -mx-5 px-5"><table class="w-full text-sm"><thead><tr class="border-b border-zinc-200 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            <th class="pb-2 text-left">${esc(L.watchlist.ticker)}</th><th class="pb-2 text-right">${esc(L.watchlist.buyBelow)}</th><th class="pb-2 text-left">${esc(L.watchlist.note)}</th><th class="pb-2 text-right"></th></tr></thead><tbody class="divide-y divide-zinc-100">
            ${rows.map((w, i) => `<tr><td class="py-2 font-mono font-semibold"><button type="button" class="sf-ticker" data-stock="${esc(w.ticker)}">${esc(w.ticker)}</button></td>
              <td class="py-2 text-right"><input name="buy-${i}" type="number" step="0.01" value="${w.buyBelow ?? ''}" class="w-28 px-2 py-1 rounded border border-zinc-200 text-xs font-mono text-right" /></td>
              <td class="py-2"><input name="note-${i}" type="text" maxlength="300" value="${esc(w.note || '')}" class="w-full px-2 py-1 rounded border border-zinc-200 text-xs" /></td>
              <td class="py-2 text-right"><button type="button" onclick="SFFeatures.removeWatch(${i})" class="text-xs font-semibold text-rose-700">${esc(h.L.remove)}</button></td></tr>`).join('')}
          </tbody></table></div>
          <button type="submit" class="px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-semibold">${esc(h.L.save)}</button></form>`
          : `<p class="text-sm text-zinc-500">${esc(L.watchlist.empty)}</p>`;
        el.innerHTML = card(`<div class="mb-4"><h1 class="text-lg font-semibold">${esc(L.watchlist.title)}</h1><p class="text-xs text-zinc-500 mt-1 max-w-2xl">${esc(L.watchlist.subtitle)}</p></div>
          ${body}
          <form id="watchlist-add" class="mt-6 pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <div><label class="block text-xs font-medium mb-1">${esc(L.watchlist.ticker)}</label><input id="wl-ticker" class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm font-mono uppercase" /></div>
            <div><label class="block text-xs font-medium mb-1">${esc(L.watchlist.buyBelow)}</label><input id="wl-buy" type="number" step="0.01" class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm font-mono" /></div>
            <div class="sm:col-span-2"><label class="block text-xs font-medium mb-1">${esc(L.watchlist.note)}</label><input id="wl-note" class="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm" /></div>
            <button type="submit" class="sm:col-span-4 px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold w-fit">${esc(L.watchlist.add)}</button>
          </form>`, 'sm:p-6');
        document.getElementById('watchlist-form')?.addEventListener('submit', (ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          state.watchlist = rows.map((w, i) => ({
            ...w,
            buyBelow: Number(fd.get(`buy-${i}`)) > 0 ? Number(fd.get(`buy-${i}`)) : undefined,
            note: String(fd.get(`note-${i}`) || '').trim() || undefined,
          }));
          changed();
          toast(L.watchlist.saved);
        });
        document.getElementById('watchlist-add')?.addEventListener('submit', (ev) => {
          ev.preventDefault();
          const ticker = document.getElementById('wl-ticker').value.trim().toUpperCase();
          if (!ticker) return;
          const buyBelow = Number(document.getElementById('wl-buy').value);
          const note = document.getElementById('wl-note').value.trim();
          state.watchlist = [...(state.watchlist || []), { ticker, buyBelow: buyBelow > 0 ? buyBelow : undefined, note: note || undefined }];
          changed();
          renderWatchlist();
        });
      }

      window.SFFeatures.afterOverview = () => {
        const el = document.getElementById('view-overview');
        if (!el || !state.holdings.length) return;
        const banner = el.querySelector('#dashboard-opp-spotlight-banner');
        const cardEl = document.createElement('div');
        cardEl.className = 'mt-5';
        cardEl.innerHTML = renderNarrativeCard();
        if (banner) el.insertBefore(cardEl, banner);
        else el.appendChild(cardEl);
      };
      window.SFFeatures.renderWatchlist = renderWatchlist;

      const origDrawer = window.openHoldingDetailDrawer;
      if (origDrawer) {
        window.openHoldingDetailDrawer = (ticker) => {
          origDrawer(ticker);
          const sig = signalFor(ticker);
          if (!sig) return;
          const body = document.getElementById('drawer-body');
          if (!body) return;
          const sect = (title, inner) => `<section><h3 class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">${esc(title)}</h3>${inner}</section>`;
          body.insertAdjacentHTML('beforeend', sect(L.drawer.signals, renderSignalBlock(sig)));
        };
      }

      async function loadSignals() {
        if (!state.holdings.length && !(state.watchlist || []).length) {
          state.signals = null;
          renderAll();
          return;
        }
        state.signalsLoading = true;
        try {
          state.signals = await api('/api/signals');
        } catch {
          state.signals = { error: true };
        }
        state.signalsLoading = false;
        renderAll();
      }

      window.SFFeatures.loadSignals = loadSignals;
      window.SFFeatures.removeWatch = (i) => {
        state.watchlist = (state.watchlist || []).filter((_, k) => k !== i);
        changed();
        renderWatchlist();
      };

      const origRefresh = refreshData;
      h.refreshData = function patchedRefresh() {
        origRefresh();
        loadSignals();
      };

    },
  };
})();