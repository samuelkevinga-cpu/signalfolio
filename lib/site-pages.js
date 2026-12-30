// Homepage, About, Contact, and the site footer. Copy is EN / ES / PT.
const COPY = {
  en: {
    eyebrow: "Portfolio review",
    h1: "A cold look at a portfolio.",
    lede: "A cold look at a portfolio from fundamentals and filing changes, so you can rebalance, see concentration, and find solid companies at cheap prices.",
    notAdvice: "Not investment advice.",
    create: "Create account",
    signin: "Sign in",
    openKicker: "Open portfolio",
    closedKicker: "Closed portfolio",
    openNote: "Scroll to close the portfolio, one frame at a time. Scroll back up to open it. Example holdings only.",
    closedNote: "The cards fold into the case. The review continues below.",
    whatKicker: "What SignalFolio does",
    whatTitle: "Read the holdings before you act.",
    whatCopy: "SignalFolio is a cold look at a portfolio from fundamentals and filing changes. It is built so you can rebalance, see concentration, and find solid companies at cheap prices. It does not tell you what to buy or sell.",
    cards: [
      ["Fundamentals and filings", "SEC filings for companies you hold or watch, and what changed in the latest report."],
      ["Rebalance", "Compare each holding with the target you set, so drift is visible before you decide."],
      ["Concentration", "See how much sits in one holding, sector, country, or currency."],
      ["Cheap prices", "Valuation against the company’s own history, for solid companies, not a target price."],
      ["Watchlist", "Names you do not own yet, with a price you set. No buy call."],
      ["Not advice", "Information only. You keep the decision. Not investment advice."],
    ],
    howKicker: "How a review reads",
    howTitle: "Same portfolio, colder questions.",
    qTitle: "Questions the product answers",
    questions: [
      "Has this company’s filing language changed since the last report?",
      "Is one name, sector, or currency carrying too much of the portfolio?",
      "Have weights drifted away from the targets you entered?",
      "Is a solid company cheap versus its own history, or only versus a story?",
    ],
    keepTitle: "What stays on the page",
    keepCopy: "Create account and Sign in stay in the header. Language stays EN, ES, and PT. Light and dark stay available.",
    keep: ["Example holdings: Apple, Tesla, NVIDIA", "No target prices, no buy or sell orders", "Not investment advice"],
    aboutUs: "About us",
    aboutTitle: "A quieter way to review a portfolio.",
    aboutCopy: "SignalFolio helps you look at holdings through fundamentals and filing changes. The aim is clearer rebalancing, visible concentration, and a way to find solid companies at cheap prices, without turning the product into advice.",
    contact: "Contact",
    contactTitle: "Write to the team.",
    contactCopy: "The address below is a placeholder. It is not a live inbox.",
    privacy: "Privacy policy",
    terms: "Terms",
    disclaimer: "Disclaimer",
    follow: "Follow us",
    placeholder: "placeholder",
    footBlurb: "A cold look at a portfolio from fundamentals and filing changes. Not investment advice.",
    back: "Back to homepage",
    frameAlt: "Example portfolio of Apple, Tesla, and NVIDIA",
  },
  es: {
    eyebrow: "Revisión de la cartera",
    h1: "Una mirada fría a una cartera.",
    lede: "Una mirada fría a una cartera, a partir de los fundamentales y de los cambios en los informes, para rebalancear, ver la concentración y encontrar empresas sólidas a precios bajos.",
    notAdvice: "No es asesoramiento de inversión.",
    create: "Crear cuenta",
    signin: "Iniciar sesión",
    openKicker: "Cartera abierta",
    closedKicker: "Cartera cerrada",
    openNote: "Desplázate para cerrar la cartera, un fotograma a la vez. Desplázate hacia arriba para abrirla. Solo posiciones de ejemplo.",
    closedNote: "Las tarjetas entran en el estuche. La revisión sigue abajo.",
    whatKicker: "Qué hace SignalFolio",
    whatTitle: "Lee las posiciones antes de actuar.",
    whatCopy: "SignalFolio es una mirada fría a una cartera a partir de fundamentales y cambios en los informes. Sirve para rebalancear, ver la concentración y encontrar empresas sólidas a precios bajos. No dice qué comprar ni vender.",
    cards: [
      ["Fundamentales e informes", "Informes ante la SEC de las empresas que tienes o sigues, y qué cambió en el último informe."],
      ["Rebalancear", "Compara cada posición con el objetivo que fijaste, para ver el desvío antes de decidir."],
      ["Concentración", "Mira cuánto está en una posición, un sector, un país o una moneda."],
      ["Precios bajos", "Valoración frente a la propia historia de la empresa, para empresas sólidas, no un precio objetivo."],
      ["Seguimiento", "Nombres que aún no tienes, con un precio que tú fijas. Sin llamada de compra."],
      ["No es asesoramiento", "Solo información. La decisión es tuya. No es asesoramiento de inversión."],
    ],
    howKicker: "Cómo se lee una revisión",
    howTitle: "La misma cartera, preguntas más frías.",
    qTitle: "Preguntas que responde el producto",
    questions: [
      "¿Cambió el lenguaje del informe de esta empresa desde el informe anterior?",
      "¿Un nombre, un sector o una moneda carga demasiado la cartera?",
      "¿Los pesos se alejaron de los objetivos que ingresaste?",
      "¿Una empresa sólida está barata frente a su propia historia, o solo frente a un relato?",
    ],
    keepTitle: "Qué se queda en la página",
    keepCopy: "Crear cuenta e Iniciar sesión siguen en el encabezado. El idioma sigue en EN, ES y PT. Claro y oscuro siguen disponibles.",
    keep: ["Posiciones de ejemplo: Apple, Tesla, NVIDIA", "Sin precios objetivo, sin órdenes de compra o venta", "No es asesoramiento de inversión"],
    aboutUs: "Sobre nosotros",
    aboutTitle: "Una forma más serena de revisar una cartera.",
    aboutCopy: "SignalFolio ayuda a mirar las posiciones a través de fundamentales y cambios en los informes. El objetivo es un rebalanceo más claro, una concentración visible y una forma de encontrar empresas sólidas a precios bajos, sin convertir el producto en asesoramiento.",
    contact: "Contacto",
    contactTitle: "Escribe al equipo.",
    contactCopy: "La dirección de abajo es un marcador. No es una bandeja real.",
    privacy: "Política de privacidad",
    terms: "Términos",
    disclaimer: "Aviso",
    follow: "Síguenos",
    placeholder: "marcador",
    footBlurb: "Una mirada fría a una cartera a partir de fundamentales y cambios en los informes. No es asesoramiento de inversión.",
    back: "Volver al inicio",
    frameAlt: "Cartera de ejemplo con Apple, Tesla y NVIDIA",
  },
  pt: {
    eyebrow: "Revisão da carteira",
    h1: "Um olhar frio sobre uma carteira.",
    lede: "Um olhar frio sobre uma carteira, a partir dos fundamentos e das mudanças nos relatórios, para rebalancear, ver a concentração e encontrar empresas sólidas a preços baixos.",
    notAdvice: "Não é recomendação de investimento.",
    create: "Criar conta",
    signin: "Entrar",
    openKicker: "Carteira aberta",
    closedKicker: "Carteira fechada",
    openNote: "Role para fechar a carteira, um quadro de cada vez. Role de volta para abri-la. Apenas posições de exemplo.",
    closedNote: "Os cartões entram no estojo. A revisão continua abaixo.",
    whatKicker: "O que o SignalFolio faz",
    whatTitle: "Leia as posições antes de agir.",
    whatCopy: "O SignalFolio é um olhar frio sobre uma carteira a partir de fundamentos e mudanças nos relatórios. Serve para rebalancear, ver a concentração e encontrar empresas sólidas a preços baixos. Não diz o que comprar ou vender.",
    cards: [
      ["Fundamentos e relatórios", "Relatórios na SEC das empresas que você tem ou acompanha, e o que mudou no último informe."],
      ["Rebalancear", "Compare cada posição com a meta que você definiu, para ver o desvio antes de decidir."],
      ["Concentração", "Veja quanto está em uma posição, um setor, um país ou uma moeda."],
      ["Preços baixos", "Valuation contra a própria história da empresa, para empresas sólidas, não um preço-alvo."],
      ["Observação", "Nomes que você ainda não tem, com um preço que você define. Sem chamada de compra."],
      ["Não é recomendação", "Somente informação. A decisão é sua. Não é recomendação de investimento."],
    ],
    howKicker: "Como uma revisão se lê",
    howTitle: "A mesma carteira, perguntas mais frias.",
    qTitle: "Perguntas que o produto responde",
    questions: [
      "A linguagem do relatório desta empresa mudou desde o informe anterior?",
      "Um nome, um setor ou uma moeda carrega demais a carteira?",
      "Os pesos se afastaram das metas que você informou?",
      "Uma empresa sólida está barata contra a própria história, ou só contra uma narrativa?",
    ],
    keepTitle: "O que permanece na página",
    keepCopy: "Criar conta e Entrar permanecem no cabeçalho. O idioma permanece EN, ES e PT. Claro e escuro permanecem disponíveis.",
    keep: ["Posições de exemplo: Apple, Tesla, NVIDIA", "Sem preços-alvo, sem ordens de compra ou venda", "Não é recomendação de investimento"],
    aboutUs: "Sobre nós",
    aboutTitle: "Um jeito mais quieto de revisar uma carteira.",
    aboutCopy: "O SignalFolio ajuda a olhar as posições por fundamentos e mudanças nos relatórios. O objetivo é um rebalanceamento mais claro, concentração visível e um jeito de encontrar empresas sólidas a preços baixos, sem transformar o produto em recomendação.",
    contact: "Contato",
    contactTitle: "Escreva para a equipe.",
    contactCopy: "O endereço abaixo é provisório. Não é uma caixa real.",
    privacy: "Política de privacidade",
    terms: "Termos",
    disclaimer: "Aviso",
    follow: "Siga-nos",
    placeholder: "provisório",
    footBlurb: "Um olhar frio sobre uma carteira a partir de fundamentos e mudanças nos relatórios. Não é recomendação de investimento.",
    back: "Voltar ao início",
    frameAlt: "Carteira de exemplo com Apple, Tesla e NVIDIA",
  },
};

export const PLACEHOLDER_EMAIL = "hello@signalfolio.example";
export const PLACEHOLDER_SOCIAL = [
  ["X", "https://example.com/signalfolio-x"],
  ["LinkedIn", "https://example.com/signalfolio-linkedin"],
  ["YouTube", "https://example.com/signalfolio-youtube"],
];

export function siteCopy(lang) {
  return COPY[lang] ?? COPY.en;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function footerHtml(lang) {
  const c = siteCopy(lang);
  const social = PLACEHOLDER_SOCIAL.map(([name, href]) => `<li><a href="${href}" rel="nofollow noopener">${esc(name)}</a> <span class="placeholder">${esc(c.placeholder)}</span></li>`).join("");
  const mark = `<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></span>`;
  return `<footer class="site" id="site-footer">
    <div class="foot">
      <div class="foot-grid">
        <div class="brand-block">
          <strong>${mark} SignalFolio</strong>
          <p>${esc(c.footBlurb)}</p>
        </div>
        <div>
          <h2>${esc(c.aboutUs)}</h2>
          <ul>
            <li><a href="/about">${esc(c.aboutUs)}</a></li>
            <li><a href="/contact">${esc(c.contact)}</a></li>
            <li><a href="/privacy">${esc(c.privacy)}</a></li>
          </ul>
        </div>
        <div>
          <h2>${esc(c.contact)}</h2>
          <ul>
            <li><a href="/contact">${esc(c.contact)}</a></li>
            <li><a href="mailto:${PLACEHOLDER_EMAIL}">${PLACEHOLDER_EMAIL}</a> <span class="placeholder">${esc(c.placeholder)}</span></li>
          </ul>
        </div>
        <div>
          <h2>${esc(c.follow)}</h2>
          <ul>${social}</ul>
        </div>
      </div>
      <div class="legal">
        <span>© 2026 SignalFolio</span>
        <span class="legal-links">
          <a href="/terms">${esc(c.terms)}</a>
          <a href="/privacy">${esc(c.privacy)}</a>
          <a href="/disclaimer">${esc(c.disclaimer)}</a>
          <span>${esc(c.notAdvice)}</span>
        </span>
      </div>
    </div>
  </footer>`;
}

export function homeDocument({ lang, themePref, themeHead, themeSelect, langSelect }) {
  const c = siteCopy(lang);
  const themeAttr = themePref ? ` data-theme-pref="${themePref}"` : "";
  const cards = c.cards.map(([title, body]) => `<article class="glass"><h3>${esc(title)}</h3><p>${esc(body)}</p></article>`).join("");
  const questions = c.questions.map((q) => `<li>${esc(q)}</li>`).join("");
  const keep = c.keep.map((q) => `<li>${esc(q)}</li>`).join("");
  return `<!DOCTYPE html>
<html lang="${lang}"${themeAttr}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SignalFolio</title>
  <meta name="description" content="${esc(c.lede)}" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  ${themeHead}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/public/home.css" />
  <link rel="stylesheet" href="/public/footer.css" />
  <link rel="stylesheet" href="/public/guide.css" />
  <script>
    async function sfSetLang(l){await fetch('/api/language',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({language:l})});location.reload();}
  </script>
</head>
<body class="home-page">
  <a class="skip" href="#content">${lang === "es" ? "Saltar al contenido" : lang === "pt" ? "Saltar para o conteúdo" : "Skip to content"}</a>
  <header class="top">
    <div class="nav">
      <a class="brand" href="/"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></span> SignalFolio</a>
      <div class="nav-right">
        <a class="ghost" href="/signup">${esc(c.create)}</a>
        <a class="ghost" href="/signin">${esc(c.signin)}</a>
        ${themeSelect}
        ${langSelect}
      </div>
    </div>
  </header>
  <main id="content">
    <div class="stage-wrap" id="close-stage">
      <div class="stage">
        <div class="hero">
          <p class="eyebrow">${esc(c.eyebrow)}</p>
          <h1>${esc(c.h1)}</h1>
          <p class="lede">${esc(c.lede)}</p>
          <p class="disclaimer">${esc(c.notAdvice)}</p>
          <div class="cta">
            <a class="primary" href="/signup">${esc(c.create)}</a>
            <a class="ghost" href="/signin">${esc(c.signin)}</a>
          </div>
        </div>
        <div class="stage-inner">
          <div class="stage-label">
            <p class="kicker" id="stage-kicker" data-open="${esc(c.openKicker)}" data-closed="${esc(c.closedKicker)}">${esc(c.openKicker)}</p>
            <p class="stage-note" id="stage-note" data-open="${esc(c.openNote)}" data-closed="${esc(c.closedNote)}">${esc(c.openNote)}</p>
          </div>
          <div class="sequence">
            <img id="frame" src="/public/home-frames/light-01.png" alt="${esc(c.frameAlt)}" width="820" height="340" />
          </div>
        </div>
      </div>
    </div>
    <div class="explain">
      <p class="section-kicker">${esc(c.whatKicker)}</p>
      <h2>${esc(c.whatTitle)}</h2>
      <p class="section-copy">${esc(c.whatCopy)}</p>
      <div class="grid">${cards}</div>
      <div class="more">
        <p class="section-kicker">${esc(c.howKicker)}</p>
        <h2>${esc(c.howTitle)}</h2>
        <div class="more-grid">
          <div class="panel"><h3>${esc(c.qTitle)}</h3><ul class="list">${questions}</ul></div>
          <div class="panel"><h3>${esc(c.keepTitle)}</h3><p>${esc(c.keepCopy)}</p><ul class="list">${keep}</ul></div>
        </div>
      </div>
    </div>
  </main>
  ${footerHtml(lang)}
  <script src="/public/home.js"></script>
</body>
</html>`;
}

export function simplePageBody(lang, kind) {
  const c = siteCopy(lang);
  if (kind === "about") {
    return `<main class="simple" id="main">
      <a class="back" href="/">← ${esc(c.back)}</a>
      <p class="eyebrow">${esc(c.aboutUs)}</p>
      <h1>${esc(c.aboutTitle)}</h1>
      <p>${esc(c.aboutCopy)}</p>
      <p class="disclaimer">${esc(c.notAdvice)}</p>
    </main>`;
  }
  return `<main class="simple" id="main">
    <a class="back" href="/">← ${esc(c.back)}</a>
    <p class="eyebrow">${esc(c.contact)}</p>
    <h1>${esc(c.contactTitle)}</h1>
    <p>${esc(c.contactCopy)}</p>
    <p><a href="mailto:${PLACEHOLDER_EMAIL}">${PLACEHOLDER_EMAIL}</a> <span class="placeholder">${esc(c.placeholder)}</span></p>
  </main>`;
}
