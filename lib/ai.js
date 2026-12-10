// Plain-language summaries of cited SEC filing text in English, Spanish and Portuguese.
//
// Rules decide what is flagged; the model only rewrites the quoted sentences. Only public filing
// text is sent: never a user id, holding, amount or email. Each output is checked (citations,
// numbers, names, advice wording) and rejected if it fails, in which case the next provider is
// tried and finally a fixed template is used. Providers are enabled only when their key is set:
//   GEMINI_API_KEY                         Google AI Studio free tier (3.5 Flash-Lite, then 3.1 Flash-Lite, then Gemma 4)
//   GROQ_API_KEY                           Groq free tier
//   CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN   Workers AI free allocation
//   OPENROUTER_API_KEY, CEREBRAS_API_KEY, MISTRAL_API_KEY, SAMBANOVA_API_KEY   optional
// AI_PROVIDERS (comma list) overrides the order, e.g. "groq,gemini".

const env = (k) => process.env[k]?.trim() || "";
const LANGS = ["en", "es", "pt"];

function openAiCompatible(name, url, key, model, extra = {}) {
  return {
    name,
    model,
    minIntervalMs: 2500,
    enabled: () => Boolean(key()),
    async call(prompt) {
      const res = await fetch(url(), {
        method: "POST",
        headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
        body: JSON.stringify({ model: model(), temperature: 0.1, max_tokens: 1400, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }], ...extra }),
        signal: AbortSignal.timeout(45000),
      });
      const body = await res.text();
      if (!res.ok) throw providerError(res.status, body);
      const json = JSON.parse(body);
      return json.choices?.[0]?.message?.content ?? "";
    },
  };
}

function gemini(model, { minIntervalMs, jsonMode }) {
  return {
    name: "gemini",
    model: () => model,
    minIntervalMs,
    enabled: () => Boolean(env("GEMINI_API_KEY")),
    async call(prompt) {
      const generationConfig = { temperature: 0.1, maxOutputTokens: 1400, ...(jsonMode ? { responseMimeType: "application/json" } : {}) };
      const body = jsonMode
        ? { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig }
        : { contents: [{ role: "user", parts: [{ text: `${SYSTEM}\n\n${prompt}` }] }], generationConfig };
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": env("GEMINI_API_KEY"), "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45000),
      });
      const text = await res.text();
      if (!res.ok) throw providerError(res.status, text);
      const json = JSON.parse(text);
      return (json.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    },
  };
}

function providerError(status, body) {
  const err = new Error(`provider responded ${status}: ${String(body).slice(0, 200)}`);
  err.status = status;
  err.daily = /per.?day|PerDay|daily|RPD|TPD/i.test(String(body));
  return err;
}

const PROVIDERS = {
  gemini: () => {
    // Dec 2026 free tier: 2.0 Flash-Lite is shut down, Gemma 3 is no longer hosted, and
    // 2.5 Flash-Lite is limited to accounts that already used it. New keys should start on 3.5.
    const models = (env("GEMINI_MODELS") || "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemma-4-26b-a4b-it").split(",").map((s) => s.trim()).filter(Boolean);
    return models.map((m) => gemini(m, { minIntervalMs: /gemma/.test(m) ? 2200 : 4500, jsonMode: !/gemma/.test(m) }));
  },
  groq: () => [openAiCompatible("groq", () => "https://api.groq.com/openai/v1/chat/completions", () => env("GROQ_API_KEY"), () => env("GROQ_MODEL") || "openai/gpt-oss-120b", { reasoning_effort: "low" })],
  cloudflare: () => [openAiCompatible("cloudflare", () => `https://api.cloudflare.com/client/v4/accounts/${env("CLOUDFLARE_ACCOUNT_ID")}/ai/v1/chat/completions`,
    () => (env("CLOUDFLARE_ACCOUNT_ID") ? env("CLOUDFLARE_API_TOKEN") : ""), () => env("CLOUDFLARE_MODEL") || "@cf/openai/gpt-oss-120b")],
  openrouter: () => [openAiCompatible("openrouter", () => "https://openrouter.ai/api/v1/chat/completions", () => env("OPENROUTER_API_KEY"), () => env("OPENROUTER_MODEL") || "openai/gpt-oss-120b:free")],
  cerebras: () => [openAiCompatible("cerebras", () => "https://api.cerebras.ai/v1/chat/completions", () => env("CEREBRAS_API_KEY"), () => env("CEREBRAS_MODEL") || "gpt-oss-120b")],
  mistral: () => [openAiCompatible("mistral", () => "https://api.mistral.ai/v1/chat/completions", () => env("MISTRAL_API_KEY"), () => env("MISTRAL_MODEL") || "mistral-small-latest")],
  sambanova: () => [openAiCompatible("sambanova", () => "https://api.sambanova.ai/v1/chat/completions", () => env("SAMBANOVA_API_KEY"), () => env("SAMBANOVA_MODEL") || "gpt-oss-120b")],
};
// Default: Gemini only, then the template fallback in summarize(). Other providers join only when their env vars are set.
const DEFAULT_ORDER = ["gemini"];

export function providerChain() {
  const order = (env("AI_PROVIDERS") || DEFAULT_ORDER.join(",")).split(",").map((s) => s.trim().toLowerCase()).filter((s) => PROVIDERS[s]);
  return order.flatMap((name) => PROVIDERS[name]()).filter((p) => p.enabled());
}

const aiLog = (msg) => {
  if (process.env.DEBUG_AI === "1") console.log(`[ai] ${msg}`);
};

export function aiStatus() {
  return providerChain().map((p) => ({ provider: p.name, model: p.model(), coolingDownUntil: cooldown.get(`${p.name}:${p.model()}`) > Date.now() ? new Date(cooldown.get(`${p.name}:${p.model()}`)).toISOString() : null }));
}

// ---------------------------------------------------------------- prompt
const SYSTEM = `You summarise excerpts of public SEC filings for retail readers. Use only facts stated in the numbered source sentences. Write neutral, plain language. Never give advice, never tell the reader what to do, never predict prices, never address the reader as "you". Do not add numbers, dates or names that are not in the sources. Reply with JSON only.`;

export function buildPrompt({ company, form, filed, section, kind, sources }) {
  const list = sources.map((s, i) => `[S${i + 1}] ${s}`).join("\n");
  return `Company: ${company}
Filing: ${form} filed ${filed}${section ? `, section: ${section}` : ""}
What our rules flagged: ${kind}

Source sentences:
${list}

Write 2 or 3 short sentences explaining what the flagged text says, in English ("en"), Spanish ("es") and Brazilian Portuguese ("pt"). Each sentence lists the source ids it is based on.
JSON shape: {"en":[{"text":"...","cite":["S1"]}],"es":[{"text":"...","cite":["S1"]}],"pt":[{"text":"...","cite":["S2"]}]}`;
}

// ---------------------------------------------------------------- guardrails
const ADVICE = [
  /\byou\b|\byour\b/i,
  /\b(should|must)\s+(buy|sell|hold|consider|avoid)/i,
  /\b(we|i)\s+recommend|\brecommend(ed|s)?\s+(buying|selling|holding)|\b(buy|sell)\s+(the\s+)?(stock|shares)\b|\bgood\s+time\s+to\b|\bprice\s+target\b/i,
  /\b(deber[ií]a[sn]?|recomendamos|recomienda|recomiendo|aconsejamos|considere|usted|ustedes|comprar\s+acciones|vender\s+acciones)\b/i,
  /\b(voc[eê]s?|deveria[m]?|recomendamos|recomenda|aconselhamos|considere|comprar\s+a[cç][õo]es|vender\s+a[cç][õo]es)\b/i,
];
const ALLOWED_NAMES = new Set(["SEC", "Risk", "Factors", "Item", "Form", "Management", "Discussion", "Analysis", "The", "This", "These", "In", "It", "Its", "A", "An", "Spanish", "English"]);
const numbersIn = (s) => (String(s).match(/\d[\d,.]*\d|\d/g) ?? []).map((n) => n.replace(/[,.](?=\d{3}\b)/g, "").replace(/,/g, "."));

export function validateSummary(raw, { sources, company }) {
  let json;
  try {
    const text = String(raw ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "");
    json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    return { ok: false, reason: "not_json" };
  }
  const srcText = sources.join(" ");
  const srcNumbers = new Set(numbersIn(srcText));
  const srcLower = `${srcText} ${company}`.toLowerCase();
  const out = {};
  for (const lang of LANGS) {
    const list = Array.isArray(json[lang]) ? json[lang] : null;
    if (!list || list.length < 1 || list.length > 3) return { ok: false, reason: `bad_${lang}` };
    out[lang] = [];
    for (const item of list) {
      const text = String(item?.text ?? "").trim();
      const cite = (Array.isArray(item?.cite) ? item.cite : []).map(String);
      if (!text || text.length > 400) return { ok: false, reason: "bad_length" };
      if (!cite.length || cite.some((c) => !/^S\d+$/.test(c) || Number(c.slice(1)) < 1 || Number(c.slice(1)) > sources.length)) return { ok: false, reason: "bad_citation" };
      if (ADVICE.some((re) => re.test(text))) return { ok: false, reason: "advice_wording" };
      for (const n of numbersIn(text)) if (!srcNumbers.has(n)) return { ok: false, reason: `unsupported_number:${n}` };
      if (lang === "en") {
        const names = text.split(/(?<=[.!?])\s+/).flatMap((s) => (s.match(/(?<=\s)[A-Z][A-Za-z&-]{2,}/g) ?? []));
        for (const name of names) if (!ALLOWED_NAMES.has(name) && !srcLower.includes(name.toLowerCase())) return { ok: false, reason: `unsupported_name:${name}` };
      }
      out[lang].push({ text, cite: [...new Set(cite)] });
    }
  }
  return { ok: true, summary: out };
}

// ---------------------------------------------------------------- template fallback
const T = {
  en: {
    rewrite: (d) => `The ${d.section} section was substantially rewritten compared with the comparable earlier filing (similarity ${d.sim}).`,
    notable: (d) => `The ${d.section} section changed noticeably compared with the comparable earlier filing (similarity ${d.sim}).`,
    tone: (d) => `The ${d.section} section uses more negative or uncertain wording than the comparable earlier filing (${d.neg} negative words per 1,000, previously ${d.negPrior}).`,
    item: (d) => `The company filed an 8-K reporting item ${d.item} (${d.itemName}).`,
    added: (d) => `${d.added} sentences were added and ${d.removed} removed. The quoted sentences below are from the filing.`,
  },
  es: {
    rewrite: (d) => `La sección ${d.section} se reescribió en gran parte frente al informe comparable anterior (similitud ${d.sim}).`,
    notable: (d) => `La sección ${d.section} cambió de forma notable frente al informe comparable anterior (similitud ${d.sim}).`,
    tone: (d) => `La sección ${d.section} usa más palabras negativas o de incertidumbre que el informe comparable anterior (${d.neg} palabras negativas por cada 1.000; antes ${d.negPrior}).`,
    item: (d) => `La empresa presentó un 8-K que informa el punto ${d.item} (${d.itemName}).`,
    added: (d) => `Se añadieron ${d.added} frases y se eliminaron ${d.removed}. Las frases citadas abajo provienen del informe.`,
  },
  pt: {
    rewrite: (d) => `A seção ${d.section} foi amplamente reescrita em relação ao relatório comparável anterior (similaridade ${d.sim}).`,
    notable: (d) => `A seção ${d.section} mudou de forma perceptível em relação ao relatório comparável anterior (similaridade ${d.sim}).`,
    tone: (d) => `A seção ${d.section} usa mais palavras negativas ou de incerteza do que o relatório comparável anterior (${d.neg} palavras negativas por 1.000; antes ${d.negPrior}).`,
    item: (d) => `A empresa apresentou um 8-K informando o item ${d.item} (${d.itemName}).`,
    added: (d) => `Foram adicionadas ${d.added} frases e removidas ${d.removed}. As frases citadas abaixo são do relatório.`,
  },
};
const SECTION_NAMES = { risk: { en: "Risk Factors", es: "Factores de riesgo", pt: "Fatores de risco" }, mdna: { en: "management discussion", es: "análisis de la dirección", pt: "análise da administração" }, release: { en: "earnings release", es: "comunicado de resultados", pt: "comunicado de resultados" } };
const ITEM_NAMES = {
  "1.03": { en: "bankruptcy or receivership", es: "quiebra o administración judicial", pt: "falência ou recuperação judicial" },
  "2.05": { en: "restructuring or exit costs", es: "costes de reestructuración o salida", pt: "custos de reestruturação ou saída" },
  "2.06": { en: "material impairment", es: "deterioro material", pt: "redução ao valor recuperável" },
  "4.01": { en: "change of auditor", es: "cambio de auditor", pt: "troca de auditor" },
  "4.02": { en: "previous financial statements should no longer be relied on", es: "los estados financieros anteriores ya no son fiables", pt: "demonstrações anteriores não devem mais ser consideradas confiáveis" },
  "5.02": { en: "departure or appointment of directors or officers", es: "salida o nombramiento de consejeros o directivos", pt: "saída ou nomeação de conselheiros ou diretores" },
};

export function templateSummary(event, lang = null) {
  const d = event.detail ?? {};
  const out = {};
  for (const l of LANGS) {
    const v = {
      section: SECTION_NAMES[d.section]?.[l] ?? d.section ?? "",
      sim: d.similarity != null ? d.similarity.toFixed(2) : "",
      neg: d.tone ? d.tone.current.negative.toFixed(1) : "",
      negPrior: d.tone ? d.tone.prior.negative.toFixed(1) : "",
      item: d.item ?? "",
      itemName: ITEM_NAMES[d.item]?.[l] ?? d.item ?? "",
      added: d.addedCount ?? 0,
      removed: d.removedCount ?? 0,
    };
    const lines = [];
    if (event.kind === "item") lines.push(T[l].item(v));
    else if (event.kind === "tone") lines.push(T[l].tone(v));
    else lines.push(T[l][d.level === "rewrite" ? "rewrite" : "notable"](v));
    if (event.kind !== "item" && (d.addedCount || d.removedCount)) lines.push(T[l].added(v));
    out[l] = lines.map((text) => ({ text, cite: [] }));
  }
  return lang ? out[lang] : out;
}

// ---------------------------------------------------------------- chain
const cooldown = new Map();
const lastCall = new Map();

function nextPacificMidnight() {
  const now = new Date();
  const pt = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const ms = 24 * 3600 * 1000 - ((pt.getHours() * 60 + pt.getMinutes()) * 60 + pt.getSeconds()) * 1000;
  return Date.now() + ms + 60_000;
}

export async function summarize(input, { chain = providerChain(), log = aiLog } = {}) {
  const sources = (input.sources ?? []).map((s) => String(s).slice(0, 700)).filter(Boolean).slice(0, 12);
  if (!sources.length) return { provider: "template", summary: templateSummary(input.event), error: "no_sources" };
  const prompt = buildPrompt({ ...input, sources });
  let lastError = chain.length ? "all providers skipped or failed" : "no provider configured";
  for (const p of chain) {
    const id = `${p.name}:${p.model()}`;
    if ((cooldown.get(id) ?? 0) > Date.now()) continue;
    const wait = (lastCall.get(id) ?? 0) + p.minIntervalMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall.set(id, Date.now());
    try {
      const raw = await p.call(prompt);
      const v = validateSummary(raw, { sources, company: input.company ?? "" });
      if (v.ok) return { provider: p.name, model: p.model(), summary: v.summary };
      lastError = `${id} rejected: ${v.reason}`;
      log(lastError);
    } catch (err) {
      if (err.status === 429) cooldown.set(id, err.daily ? nextPacificMidnight() : Date.now() + 60_000);
      else if (err.status === 401 || err.status === 403 || err.status === 402) cooldown.set(id, Date.now() + 6 * 3600 * 1000);
      lastError = `${id} failed: ${err.message}`;
      log(lastError);
      console.error(`[ai] ${lastError}`);
    }
  }
  return { provider: "template", summary: templateSummary(input.event), error: lastError };
}

export function resetAi() {
  cooldown.clear();
  lastCall.clear();
}
