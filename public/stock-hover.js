(function () {
  const lang = (document.documentElement.lang || "en").slice(0, 2);
  const T = {
    en: { pe: "P/E", gross: "Gross margin", net: "Net margin", foot: "Last year. Information only, not investment advice. Click the ticker to open the stock page.", missing: "—" },
    es: { pe: "P/E", gross: "Margen bruto", net: "Margen neto", foot: "Último año. Solo información, no es asesoramiento de inversión. Pulsa el símbolo para abrir la página.", missing: "—" },
    pt: { pe: "P/L", gross: "Margem bruta", net: "Margem líquida", foot: "Último ano. Apenas informação, não é recomendação de investimento. Clique no ticker para abrir a página.", missing: "—" },
  }[lang] || null;
  const L = T || { pe: "P/E", gross: "Gross margin", net: "Net margin", foot: "Last year. Information only, not investment advice.", missing: "—" };
  const card = document.createElement("aside");
  card.className = "sf-hover";
  card.id = "sf-hover";
  card.setAttribute("role", "tooltip");
  document.body.appendChild(card);
  const cache = new Map();
  let hideTimer = null;
  let active = null;

  const dash = (v, kind) => {
    if (v == null || !Number.isFinite(v)) return L.missing;
    if (kind === "pe") return v.toFixed(1) + "×";
    return v.toFixed(1) + "%";
  };
  function spark(values) {
    if (!values || values.length < 2) return "";
    const w = 268, h = 92, pad = 4;
    const min = Math.min(...values), max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = pad + (1 - (v - min) / span) * (h - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    const up = values.at(-1) >= values[0];
    const dark = document.documentElement.classList.contains("dark");
    const stroke = up ? (dark ? "#34D399" : "#059669") : (dark ? "#F87171" : "#DC2626");
    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Last year"><polyline fill="none" stroke="${stroke}" stroke-width="2" points="${pts}" /></svg>`;
  }
  function place(anchor) {
    const r = anchor.getBoundingClientRect();
    const width = 292;
    let left = Math.min(window.innerWidth - width - 12, Math.max(12, r.left));
    let top = r.bottom + 8;
    if (top + 250 > window.innerHeight) top = Math.max(12, r.top - 258);
    card.style.left = left + "px";
    card.style.top = top + "px";
  }
  function hide() {
    card.classList.remove("open");
    active = null;
  }
  async function show(ticker, anchor) {
    active = ticker;
    card.innerHTML = `<p class="muted">…</p>`;
    card.classList.add("open");
    place(anchor);
    let data = cache.get(ticker);
    if (!data) {
      const res = await fetch("/api/stock/hover?s=" + encodeURIComponent(ticker));
      data = res.ok ? await res.json() : null;
      if (data) cache.set(ticker, data);
    }
    if (active !== ticker) return;
    if (!data) {
      card.innerHTML = `<p class="muted">${L.missing}</p>`;
      return;
    }
    const price = data.price == null ? L.missing : Number(data.price).toLocaleString(undefined, { maximumFractionDigits: 2 });
    card.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px">
      <div><h3><button type="button" class="sf-ticker" data-stock="${ticker}">${ticker}</button></h3><div class="muted">${data.name || ""}</div></div>
      <div class="price">${price}</div>
    </div>${spark(data.closes)}
    <div class="stats">
      <div class="stat"><span>${L.pe}</span><strong>${dash(data.pe, "pe")}</strong></div>
      <div class="stat"><span>${L.gross}</span><strong>${dash(data.gross, "pct")}</strong></div>
      <div class="stat"><span>${L.net}</span><strong>${dash(data.net, "pct")}</strong></div>
    </div>
    <p class="foot">${L.foot}</p>`;
    place(anchor);
    bind(card);
  }
  function bind(root) {
    root.querySelectorAll("[data-stock]").forEach((el) => {
      if (el.dataset.stockBound) return;
      el.dataset.stockBound = "1";
      const ticker = el.dataset.stock;
      el.addEventListener("mouseenter", () => { clearTimeout(hideTimer); show(ticker, el); });
      el.addEventListener("mouseleave", () => { hideTimer = setTimeout(hide, 180); });
      el.addEventListener("focus", () => show(ticker, el));
      el.addEventListener("blur", () => { hideTimer = setTimeout(hide, 180); });
      el.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        location.href = "/stock/" + encodeURIComponent(ticker);
      });
    });
  }
  card.addEventListener("mouseenter", () => clearTimeout(hideTimer));
  card.addEventListener("mouseleave", () => { hideTimer = setTimeout(hide, 140); });
  const scan = () => bind(document);
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
})();
