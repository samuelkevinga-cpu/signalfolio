(function () {
  const root = document.getElementById("stock-root");
  if (!root) return;
  const lang = (document.documentElement.lang || "en").slice(0, 2);
  const symbol = root.dataset.symbol;
  const I18N = {
    en: {
      back: "Back to dashboard", graphic: "Graphic", ratios: "Ratios", finance: "Finance",
      compare: "Compare with", latest: "Latest ratios", price: "Price, last year",
      financeTitle: "Finance through time", lastQ: "Last quarter", y1: "1-year average", y5: "5-year average",
      industry: "Industry median", loading: "Loading live figures…", missing: "—",
      note: "Information only, not investment advice. Figures come from Yahoo Finance and SEC EDGAR. A dash means the figure is missing.",
      chartNote: "Last-year closes, rebased to 100 at the start so the stock and a peer in the same industry can share one scale.",
      noPeer: "No same-industry peer is available for this symbol.",
      revenue: "Revenue", gross: "Gross margin", operating: "Operating margin", net: "Net margin", pe: "P/E",
      roe: "ROE", fcf: "FCF yield", growth: "Revenue growth", roic: "ROIC",
    },
    es: {
      back: "Volver al panel", graphic: "Gráfico", ratios: "Ratios", finance: "Finanzas",
      compare: "Comparar con", latest: "Ratios más recientes", price: "Precio, último año",
      financeTitle: "Finanzas en el tiempo", lastQ: "Último trimestre", y1: "Media de 1 año", y5: "Media de 5 años",
      industry: "Mediana de la industria", loading: "Cargando cifras en vivo…", missing: "—",
      note: "Solo información, no es asesoramiento de inversión. Las cifras vienen de Yahoo Finance y SEC EDGAR. Un guion significa que falta el dato.",
      chartNote: "Cierres del último año, rebasados a 100 al inicio para leer la acción y un par de la misma industria en una escala.",
      noPeer: "No hay un par de la misma industria para este símbolo.",
      revenue: "Ingresos", gross: "Margen bruto", operating: "Margen operativo", net: "Margen neto", pe: "P/E",
      roe: "ROE", fcf: "Rentabilidad FCF", growth: "Crecimiento de ingresos", roic: "ROIC",
    },
    pt: {
      back: "Voltar ao painel", graphic: "Gráfico", ratios: "Índices", finance: "Finanças",
      compare: "Comparar com", latest: "Índices mais recentes", price: "Preço, último ano",
      financeTitle: "Finanças ao longo do tempo", lastQ: "Último trimestre", y1: "Média de 1 ano", y5: "Média de 5 anos",
      industry: "Mediana da indústria", loading: "Carregando números ao vivo…", missing: "—",
      note: "Apenas informação, não é recomendação de investimento. Os números vêm do Yahoo Finance e da SEC EDGAR. Um traço significa que o dado falta.",
      chartNote: "Fechamentos do último ano, recolocados em 100 no início para ler a ação e um par da mesma indústria na mesma escala.",
      noPeer: "Não há um par da mesma indústria para este símbolo.",
      revenue: "Receita", gross: "Margem bruta", operating: "Margem operacional", net: "Margem líquida", pe: "P/L",
      roe: "ROE", fcf: "Yield de FCF", growth: "Crescimento da receita", roic: "ROIC",
    },
  };
  const L = I18N[lang] || I18N.en;
  let tab = "graphic";
  let data = null;
  let peer = "";

  const dash = (v, kind) => {
    if (v == null || !Number.isFinite(Number(v))) return L.missing;
    const n = Number(v);
    if (kind === "pe" || kind === "roic") return n.toFixed(1) + (kind === "pe" ? "×" : "%");
    if (kind === "money") return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
    return n.toFixed(1) + "%";
  };
  function rebase(points) {
    if (!points.length) return [];
    const base = points[0][1];
    return points.map(([d, c]) => [d, (c / base) * 100]);
  }
  function draw(svg, a, b) {
    const A = rebase(a), B = rebase(b);
    const all = A.concat(B).map((p) => p[1]);
    if (!all.length) { svg.innerHTML = ""; return; }
    const min = Math.min(...all), max = Math.max(...all), span = max - min || 1;
    const padL = 46, padR = 16, padT = 16, padB = 28, W = 1000, H = 280;
    const xOf = (i, n) => padL + (i / Math.max(1, n - 1)) * (W - padL - padR);
    const yOf = (v) => padT + (1 - (v - min) / span) * (H - padT - padB);
    const line = (pts) => pts.map((p, i) => xOf(i, pts.length).toFixed(1) + "," + yOf(p[1]).toFixed(1)).join(" ");
    const dark = document.documentElement.classList.contains("dark");
    const grid = [0, 0.5, 1].map((r) => {
      const v = max - r * span;
      const y = padT + r * (H - padT - padB);
      return `<line x1="${padL}" x2="${W - padR}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.16" /><text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="currentColor" fill-opacity="0.7" font-size="12" font-family="Inter, sans-serif">${v.toFixed(0)}</text>`;
    }).join("");
    svg.setAttribute("color", dark ? "#94A3B8" : "#475569");
    svg.innerHTML = grid +
      `<polyline fill="none" stroke="${dark ? "#60A5FA" : "#2563EB"}" stroke-width="2.4" stroke-linejoin="round" points="${line(A)}" />` +
      (B.length ? `<polyline fill="none" stroke="${dark ? "#FBBF24" : "#D97706"}" stroke-width="2.4" stroke-linejoin="round" points="${line(B)}" />` : "");
  }
  function render() {
    if (!data) return;
    root.querySelectorAll("[data-tab]").forEach((btn) => btn.setAttribute("aria-selected", btn.dataset.tab === tab ? "true" : "false"));
    document.getElementById("panel-graphic").classList.toggle("hidden", tab !== "graphic");
    document.getElementById("panel-ratios").classList.toggle("hidden", tab !== "ratios");
    document.getElementById("panel-finance").classList.toggle("hidden", tab !== "finance");
    if (tab === "graphic") {
      draw(document.getElementById("price-chart"), data.chart || [], data.peerChart || []);
      const dark = document.documentElement.classList.contains("dark");
      const stockColor = dark ? "#60A5FA" : "#2563EB";
      const peerColor = dark ? "#FBBF24" : "#D97706";
      document.getElementById("chart-legend").innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px"><span style="width:10px;height:2px;background:${stockColor};display:inline-block"></span>${data.symbol}</span>` +
        (data.peer ? ` <span style="display:inline-flex;align-items:center;gap:6px;margin-left:12px"><span style="width:10px;height:2px;background:${peerColor};display:inline-block"></span>${data.peer}</span>` : "");
    }
    if (tab === "ratios") {
      const rows = [["pe", "pe"], ["gross", "pct"], ["operating", "pct"], ["net", "pct"], ["roe", "pct"], ["fcfYield", "pct"], ["revenueGrowth", "pct"], ["roic", "pct"]];
      const labels = { pe: L.pe, gross: L.gross, operating: L.operating, net: L.net, roe: L.roe, fcfYield: L.fcf, revenueGrowth: L.growth, roic: L.roic };
      document.getElementById("ratios-body").innerHTML = rows.map(([key, kind]) => `<tr>
        <td>${labels[key]}</td>
        <td>${dash(data.ratios?.[key], kind === "pe" ? "pe" : "pct")}</td>
        <td>${dash(data.industryMedian?.[key], kind === "pe" ? "pe" : "pct")}</td>
        <td>${dash(data.peerRatios?.[key], kind === "pe" ? "pe" : "pct")}</td>
      </tr>`).join("");
    }
    if (tab === "finance") {
      const keys = [["revenue", "money"], ["gross", "pct"], ["operating", "pct"], ["net", "pct"], ["pe", "pe"]];
      const labels = { revenue: L.revenue, gross: L.gross, operating: L.operating, net: L.net, pe: L.pe };
      const cell = (block, key, slot, kind) => dash(block?.[key]?.[slot], kind);
      document.getElementById("finance-body").innerHTML = keys.map(([key, kind]) => `<tr>
        <td>${labels[key]}</td>
        <td>${cell(data.finance, key, "last", kind)}</td>
        <td>${cell(data.finance, key, "y1", kind)}</td>
        <td>${cell(data.finance, key, "y5", kind)}</td>
        <td>${cell(data.peerFinance, key, "last", kind)}</td>
        <td>${cell(data.peerFinance, key, "y1", kind)}</td>
        <td>${cell(data.peerFinance, key, "y5", kind)}</td>
      </tr>`).join("");
    }
  }
  async function load() {
    root.innerHTML = `<p class="stock-note">${L.loading}</p>`;
    const q = peer ? `&peer=${encodeURIComponent(peer)}` : "";
    const res = await fetch(`/api/stock?s=${encodeURIComponent(symbol)}${q}`);
    if (!res.ok) { root.innerHTML = `<p>${L.missing}</p>`; return; }
    data = await res.json();
    peer = data.peer || "";
    const options = (data.peers || []).map((p) => `<option value="${p}" ${p === peer ? "selected" : ""}>${p}</option>`).join("");
    root.innerHTML = `
      <p class="stock-banner">${L.note}</p>
      <p class="meta">${typeof data.industry === "string" ? data.industry : ""}</p>
      <h1><button type="button" class="sf-ticker" data-stock="${data.symbol}">${data.symbol}</button> <span class="name">${data.name || ""}</span></h1>
      <p class="price">${data.price == null ? L.missing : Number(data.price).toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
      <div class="stock-tabs" role="tablist">
        <button type="button" data-tab="graphic" role="tab">${L.graphic}</button>
        <button type="button" data-tab="ratios" role="tab">${L.ratios}</button>
        <button type="button" data-tab="finance" role="tab">${L.finance}</button>
      </div>
      <section class="stock-panel" id="panel-graphic">
        <div class="stock-toolbar"><h2>${L.price}</h2>
          <label>${L.compare} <select id="chart-peer">${options || `<option>${L.noPeer}</option>`}</select></label>
        </div>
        <svg class="stock-chart" id="price-chart" viewBox="0 0 1000 280" role="img" aria-label="${L.price}"></svg>
        <p class="meta" id="chart-legend"></p>
        <p class="stock-note">${data.peer ? L.chartNote : L.noPeer}</p>
      </section>
      <section class="stock-panel hidden" id="panel-ratios">
        <div class="stock-toolbar"><h2>${L.latest}</h2></div>
        <table><thead><tr><th></th><th>${data.symbol}</th><th>${L.industry}</th><th>${data.peer || L.missing}</th></tr></thead><tbody id="ratios-body"></tbody></table>
        <p class="stock-note">${L.note}</p>
      </section>
      <section class="stock-panel hidden" id="panel-finance">
        <div class="stock-toolbar"><h2>${L.financeTitle}</h2></div>
        <table><thead><tr><th></th><th>${data.symbol} ${L.lastQ}</th><th>${data.symbol} ${L.y1}</th><th>${data.symbol} ${L.y5}</th><th>${data.peer || ""} ${L.lastQ}</th><th>${data.peer || ""} ${L.y1}</th><th>${data.peer || ""} ${L.y5}</th></tr></thead><tbody id="finance-body"></tbody></table>
        <p class="stock-note">${L.note}</p>
      </section>`;
    root.querySelectorAll("[data-tab]").forEach((btn) => btn.addEventListener("click", () => { tab = btn.dataset.tab; render(); }));
    const sel = document.getElementById("chart-peer");
    if (sel && data.peers?.length) sel.addEventListener("change", () => { peer = sel.value; load(); });
    render();
  }
  load();
})();
