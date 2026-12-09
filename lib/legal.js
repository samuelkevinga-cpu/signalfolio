// Legal pages and site chrome strings (EN / ES / PT). Plain-language templates; the operator
// should fill in OPERATOR_NAME / CONTACT_EMAIL via env and have them reviewed for their jurisdiction.
const OPERATOR = () => process.env.OPERATOR_NAME || "the SignalFolio operator";
const CONTACT = () => process.env.CONTACT_EMAIL || process.env.MAIL_FROM?.match(/<([^>]+)>/)?.[1] || process.env.MAIL_FROM || "the contact address shown on this site";
export const LEGAL_UPDATED = "2026-12-09";

const DOCS = {
  en: {
    terms: {
      title: "Terms of Service",
      sections: [
        ["What SignalFolio is", "SignalFolio is a personal portfolio-tracking and research tool. It shows data from public, free sources and applies rules that you can read on every screen. It is operated by {operator}."],
        ["Not investment advice", "Nothing on SignalFolio is a recommendation to buy, sell or hold any security. Rule matches, alerts and metrics are informational only. See the Disclaimer."],
        ["Your account", "You must provide a valid email address and keep your password secure. You are responsible for activity under your account. You must be at least 18 years old."],
        ["Acceptable use", "Do not attempt to break, overload or scrape the service, access other users' data, or use it for unlawful purposes. We may suspend accounts that do."],
        ["Data accuracy and availability", "Market data comes from third parties (Yahoo Finance, SEC EDGAR, European Central Bank) and may be delayed, incomplete or wrong. The service is provided \"as is\" without warranties, and may change or be unavailable at any time."],
        ["Limitation of liability", "To the maximum extent permitted by law, the operator is not liable for any investment losses or indirect damages arising from use of the service."],
        ["Ending your account", "You can export your data and delete your account at any time from Settings. Deletion is immediate and permanent."],
        ["Changes", "We may update these terms; the date above shows the latest version. Continued use means you accept the updated terms. Questions: {contact}."],
      ],
    },
    privacy: {
      title: "Privacy Policy",
      sections: [
        ["What we store", "Your email address, a salted scrypt hash of your password (never the password itself), your language and display preference, the portfolio you enter (tickers, amounts or percentages, notes), your alert settings and a log of alerts sent. In privacy mode, dollar amounts are not stored at all."],
        ["Sessions and cookies", "We set one essential session cookie (HttpOnly, Secure) and one language cookie. No advertising or analytics cookies, no third-party trackers."],
        ["Email", "We send email only for account verification codes and the alerts you turn on, through the email provider configured by the operator."],
        ["Who sees your data", "Only you. We do not sell or share your data. Market-data requests to Yahoo Finance, SEC EDGAR and the ECB contain ticker symbols only, never your identity or amounts."],
        ["Where data lives", "In the operator's Postgres database and backups. Verification codes are stored only as hashes and expire after 10 minutes."],
        ["Your rights", "Export all your data as JSON or delete your account and all associated data at any time from Settings. Contact {contact} for any other request (access, correction, GDPR/LGPD/LFPDPPP rights)."],
        ["Retention", "Data is kept while your account exists and deleted immediately when you delete it; backups roll over within 7 days."],
      ],
    },
    disclaimer: {
      title: "Disclaimer — Not Investment Advice",
      sections: [
        ["Information only", "SignalFolio is not a broker, investment adviser or financial planner. Nothing here is personalized advice or a recommendation to buy, sell or hold any security."],
        ["Rule matches are not signals to trade", "Risk Radar statuses and Opportunities matches only say whether published numeric rules are met by reported data. Companies can meet every rule and still lose value."],
        ["Data limitations", "Data comes from free public sources: Yahoo Finance (unofficial, delayed), SEC EDGAR filings and ECB exchange rates. It can be late, incomplete, restated or wrong. Metrics that cannot be computed are shown as unavailable rather than estimated."],
        ["Your responsibility", "Do your own research and consider consulting a licensed professional before making investment decisions. Past performance does not guarantee future results."],
      ],
    },
    footer: "Information only — not investment advice.",
    links: { terms: "Terms", privacy: "Privacy", disclaimer: "Disclaimer" },
    updated: "Last updated",
    back: "Back",
    notFoundTitle: "Page not found",
    notFoundBody: "The page you are looking for does not exist or has moved.",
    errorTitle: "Something went wrong",
    errorBody: "An unexpected error occurred. Please try again in a moment.",
    goHome: "Go to SignalFolio",
  },
  es: {
    terms: {
      title: "Términos del servicio",
      sections: [
        ["Qué es SignalFolio", "SignalFolio es una herramienta personal de seguimiento de cartera e investigación. Muestra datos de fuentes públicas y gratuitas y aplica reglas que puedes leer en cada pantalla. La opera {operator}."],
        ["No es asesoramiento de inversión", "Nada en SignalFolio es una recomendación de comprar, vender o mantener un valor. Las coincidencias de reglas, alertas y métricas son solo informativas. Consulta el Aviso legal."],
        ["Tu cuenta", "Debes usar un correo válido y proteger tu contraseña. Eres responsable de la actividad de tu cuenta. Debes tener al menos 18 años."],
        ["Uso aceptable", "No intentes romper, sobrecargar o extraer datos masivamente del servicio, acceder a datos de otros usuarios ni usarlo con fines ilícitos. Podemos suspender las cuentas que lo hagan."],
        ["Exactitud y disponibilidad de los datos", "Los datos de mercado provienen de terceros (Yahoo Finance, SEC EDGAR, Banco Central Europeo) y pueden estar retrasados, incompletos o ser incorrectos. El servicio se ofrece \"tal cual\", sin garantías, y puede cambiar o no estar disponible en cualquier momento."],
        ["Limitación de responsabilidad", "En la máxima medida permitida por la ley, el operador no es responsable de pérdidas de inversión ni de daños indirectos derivados del uso del servicio."],
        ["Cierre de la cuenta", "Puedes exportar tus datos y eliminar tu cuenta en cualquier momento desde Ajustes. La eliminación es inmediata y permanente."],
        ["Cambios", "Podemos actualizar estos términos; la fecha indica la versión vigente. Seguir usando el servicio implica aceptarlos. Dudas: {contact}."],
      ],
    },
    privacy: {
      title: "Política de privacidad",
      sections: [
        ["Qué guardamos", "Tu correo, un hash scrypt con sal de tu contraseña (nunca la contraseña), tu idioma y modo de visualización, la cartera que introduces (tickers, importes o porcentajes, notas), tu configuración de alertas y un registro de alertas enviadas. En modo privado no se guardan importes en dólares."],
        ["Sesiones y cookies", "Usamos una cookie de sesión esencial (HttpOnly, Secure) y una de idioma. Sin cookies publicitarias ni de analítica, sin rastreadores de terceros."],
        ["Correo", "Solo enviamos correos con códigos de verificación y las alertas que actives, mediante el proveedor de correo configurado por el operador."],
        ["Quién ve tus datos", "Solo tú. No vendemos ni compartimos tus datos. Las consultas a Yahoo Finance, SEC EDGAR y el BCE solo contienen símbolos bursátiles, nunca tu identidad ni tus importes."],
        ["Dónde se guardan", "En la base de datos Postgres del operador y sus copias de seguridad. Los códigos de verificación se guardan solo como hash y caducan a los 10 minutos."],
        ["Tus derechos", "Exporta todos tus datos en JSON o elimina tu cuenta y todos sus datos en cualquier momento desde Ajustes. Para cualquier otra solicitud (acceso, rectificación, derechos RGPD/LGPD/LFPDPPP) escribe a {contact}."],
        ["Conservación", "Los datos se conservan mientras exista tu cuenta y se eliminan al borrarla; las copias de seguridad se renuevan en 7 días."],
      ],
    },
    disclaimer: {
      title: "Aviso legal — No es asesoramiento de inversión",
      sections: [
        ["Solo información", "SignalFolio no es un bróker, asesor de inversiones ni planificador financiero. Nada aquí es asesoramiento personalizado ni una recomendación de comprar, vender o mantener un valor."],
        ["Una coincidencia de reglas no es una señal para operar", "Los estados del Radar de riesgos y las coincidencias de Oportunidades solo indican si los datos reportados cumplen reglas numéricas publicadas. Una empresa puede cumplirlas todas y aun así perder valor."],
        ["Limitaciones de los datos", "Los datos provienen de fuentes públicas gratuitas: Yahoo Finance (no oficial, con retraso), informes de la SEC (EDGAR) y tipos de cambio del BCE. Pueden llegar tarde, estar incompletos, ser reexpresados o contener errores. Las métricas que no se pueden calcular se muestran como no disponibles en lugar de estimarse."],
        ["Tu responsabilidad", "Investiga por tu cuenta y considera consultar a un profesional autorizado antes de invertir. La rentabilidad pasada no garantiza resultados futuros."],
      ],
    },
    footer: "Solo información — no es asesoramiento de inversión.",
    links: { terms: "Términos", privacy: "Privacidad", disclaimer: "Aviso legal" },
    updated: "Última actualización",
    back: "Volver",
    notFoundTitle: "Página no encontrada",
    notFoundBody: "La página que buscas no existe o se ha movido.",
    errorTitle: "Algo salió mal",
    errorBody: "Se produjo un error inesperado. Inténtalo de nuevo en un momento.",
    goHome: "Ir a SignalFolio",
  },
  pt: {
    terms: {
      title: "Termos de serviço",
      sections: [
        ["O que é o SignalFolio", "O SignalFolio é uma ferramenta pessoal de acompanhamento de carteira e pesquisa. Mostra dados de fontes públicas e gratuitas e aplica regras que você pode ler em cada tela. É operado por {operator}."],
        ["Não é recomendação de investimento", "Nada no SignalFolio é recomendação de compra, venda ou manutenção de qualquer ativo. Correspondências de regras, alertas e métricas são apenas informativos. Veja o Aviso legal."],
        ["Sua conta", "Use um e-mail válido e mantenha sua senha segura. Você é responsável pela atividade da sua conta. É preciso ter pelo menos 18 anos."],
        ["Uso aceitável", "Não tente quebrar, sobrecarregar ou extrair dados em massa do serviço, acessar dados de outros usuários ou usá-lo para fins ilícitos. Podemos suspender contas que o façam."],
        ["Precisão e disponibilidade dos dados", "Os dados de mercado vêm de terceiros (Yahoo Finance, SEC EDGAR, Banco Central Europeu) e podem estar atrasados, incompletos ou incorretos. O serviço é fornecido \"no estado em que se encontra\", sem garantias, e pode mudar ou ficar indisponível a qualquer momento."],
        ["Limitação de responsabilidade", "Na máxima extensão permitida por lei, o operador não se responsabiliza por perdas de investimento ou danos indiretos decorrentes do uso do serviço."],
        ["Encerramento da conta", "Você pode exportar seus dados e excluir sua conta a qualquer momento em Configurações. A exclusão é imediata e permanente."],
        ["Alterações", "Podemos atualizar estes termos; a data indica a versão vigente. Continuar usando o serviço significa aceitá-los. Dúvidas: {contact}."],
      ],
    },
    privacy: {
      title: "Política de privacidade",
      sections: [
        ["O que armazenamos", "Seu e-mail, um hash scrypt com sal da sua senha (nunca a senha), seu idioma e modo de exibição, a carteira que você informa (tickers, valores ou percentuais, notas), suas configurações de alerta e um registro dos alertas enviados. No modo privado, valores em dólar não são armazenados."],
        ["Sessões e cookies", "Usamos um cookie de sessão essencial (HttpOnly, Secure) e um de idioma. Sem cookies de publicidade ou análise, sem rastreadores de terceiros."],
        ["E-mail", "Enviamos e-mails apenas com códigos de verificação e os alertas que você ativar, pelo provedor de e-mail configurado pelo operador."],
        ["Quem vê seus dados", "Só você. Não vendemos nem compartilhamos seus dados. As consultas ao Yahoo Finance, SEC EDGAR e BCE contêm apenas tickers, nunca sua identidade ou valores."],
        ["Onde ficam os dados", "No banco Postgres do operador e em seus backups. Códigos de verificação são guardados apenas como hash e expiram em 10 minutos."],
        ["Seus direitos", "Exporte todos os seus dados em JSON ou exclua sua conta e todos os dados associados a qualquer momento em Configurações. Para outros pedidos (acesso, correção, direitos LGPD/GDPR) escreva para {contact}."],
        ["Retenção", "Os dados são mantidos enquanto sua conta existir e excluídos imediatamente quando você a exclui; os backups são renovados em 7 dias."],
      ],
    },
    disclaimer: {
      title: "Aviso legal — Não é recomendação de investimento",
      sections: [
        ["Apenas informação", "O SignalFolio não é corretora, consultor de investimentos nem planejador financeiro. Nada aqui é recomendação personalizada ou indicação de compra, venda ou manutenção de ativos."],
        ["Correspondência de regras não é sinal para operar", "Os status do Radar de risco e as correspondências de Oportunidades apenas indicam se os dados reportados atendem a regras numéricas publicadas. Uma empresa pode atender a todas e ainda assim perder valor."],
        ["Limitações dos dados", "Os dados vêm de fontes públicas gratuitas: Yahoo Finance (não oficial, com atraso), documentos da SEC (EDGAR) e câmbio do BCE. Podem atrasar, estar incompletos, ser reapresentados ou conter erros. Métricas que não podem ser calculadas aparecem como indisponíveis em vez de estimadas."],
        ["Sua responsabilidade", "Faça sua própria pesquisa e considere consultar um profissional habilitado antes de investir. Rentabilidade passada não garante resultados futuros."],
      ],
    },
    footer: "Apenas informação — não é recomendação de investimento.",
    links: { terms: "Termos", privacy: "Privacidade", disclaimer: "Aviso legal" },
    updated: "Última atualização",
    back: "Voltar",
    notFoundTitle: "Página não encontrada",
    notFoundBody: "A página que você procura não existe ou foi movida.",
    errorTitle: "Algo deu errado",
    errorBody: "Ocorreu um erro inesperado. Tente novamente em instantes.",
    goHome: "Ir para o SignalFolio",
  },
};

export function legal(lang) {
  return DOCS[lang] ?? DOCS.en;
}

export function legalDoc(lang, kind) {
  const d = legal(lang)[kind];
  const fill = (s) => s.replace("{operator}", OPERATOR()).replace("{contact}", CONTACT());
  return { title: d.title, sections: d.sections.map(([h, p]) => [h, fill(p)]) };
}
