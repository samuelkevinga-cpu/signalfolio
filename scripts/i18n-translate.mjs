import { readFileSync, writeFileSync, existsSync } from 'node:fs';

// Usage: node scripts/i18n-translate.mjs <strings.json>  (output of i18n-extract.mjs)
const strings = JSON.parse(readFileSync(process.argv[2] || 'strings.json', 'utf8'));
const OUT = new URL('../public/i18n', import.meta.url).pathname;
const OVERRIDES = JSON.parse(readFileSync(new URL('./i18n-overrides.json', import.meta.url), 'utf8'));

async function mt(text, tl) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      return json[0].map((seg) => seg[0]).join('');
    }
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  throw new Error('mt failed');
}

function valid(src, out) {
  const need = src.match(/\{\d+\}/g) ?? [];
  const got = out.match(/\{\d+\}/g) ?? [];
  return need.length === got.length && need.every((p) => got.includes(p));
}

for (const tl of ['es', 'pt']) {
  const file = `${OUT}/${tl}.json`;
  const dict = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const todo = strings.filter((s) => !(s in dict));
  let failed = 0;
  const queue = [...todo];
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const src = queue.shift();
      try {
        let out = (await mt(src, tl)).replace(/\{\s*(\d+)\s*\}/g, '{$1}');
        if (src.includes('SignalFolio')) out = out.replace(/Se[ñn]al ?Folio|Folio de (se[ñn]al|sinal)|Sinal ?Folio|SinalFólio/gi, 'SignalFolio');
        if (!valid(src, out)) { failed++; continue; }
        dict[src] = out;
      } catch {
        failed++;
      }
    }
  }));
  Object.assign(dict, OVERRIDES[tl] ?? {});
  const sorted = Object.fromEntries(Object.keys(dict).sort().map((k) => [k, dict[k]]));
  writeFileSync(file, JSON.stringify(sorted, null, 1) + '\n');
  console.log(tl, 'entries', Object.keys(sorted).length, 'new', todo.length - failed, 'failed', failed);
}
