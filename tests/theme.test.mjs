// Both themes must meet WCAG AA for the color pairs the UI actually uses, and avoid pure black/white.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../public/theme.css", import.meta.url), "utf8");

function vars(selector) {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(\d+) (\d+) (\d+);/g)].map((m) => [m[1], [m[2], m[3], m[4]].map(Number)]));
}

const lum = (rgb) => {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [foreground, background, minimum ratio]
const PAIRS = [
  ["zinc-900", "c-white", 7], ["zinc-900", "c-canvas", 7], ["zinc-800", "c-white", 7],
  ["zinc-700", "c-white", 4.5], ["zinc-600", "c-white", 4.5], ["zinc-500", "c-white", 4.5], ["zinc-500", "c-canvas", 4.5],
  ["zinc-400", "c-white", 4.5], ["zinc-400", "zinc-50", 4.5], ["zinc-500", "zinc-100", 4.5],
  ["c-white", "zinc-900", 7], ["c-white", "emerald-600", 3], ["c-white", "rose-700", 4.5],
  ["emerald-700", "emerald-50", 4.5], ["emerald-700", "c-white", 4.5], ["rose-700", "rose-50", 4.5], ["rose-700", "c-white", 4.5],
  ["amber-800", "amber-50", 4.5], ["amber-900", "amber-50", 4.5], ["sky-700", "sky-50", 4.5], ["violet-700", "violet-50", 4.5],
  ["zinc-200", "c-white", 1.15],
];

for (const theme of [":root", "html.dark"]) {
  const v = vars(theme);
  test(`${theme} meets contrast targets`, () => {
    for (const [fg, bg, min] of PAIRS) {
      assert.ok(v[fg] && v[bg], `missing ${fg} or ${bg}`);
      const ratio = contrast(v[fg], v[bg]);
      assert.ok(ratio >= min, `${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
    }
  });
  test(`${theme} avoids pure black and white`, () => {
    for (const [name, rgb] of Object.entries(v)) {
      assert.notDeepEqual(rgb, [255, 255, 255], `${name} is pure white`);
      assert.notDeepEqual(rgb, [0, 0, 0], `${name} is pure black`);
    }
  });
}

test("dark theme is actually dark and light is light", () => {
  assert.ok(lum(vars("html.dark")["c-canvas"]) < 0.03);
  assert.ok(lum(vars(":root")["c-canvas"]) > 0.8);
});
