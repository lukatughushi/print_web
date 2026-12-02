import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './helpers.mjs';

const src = join(root, 'src');
const en = (await import(pathToFileURL(join(src, 'i18n/en.js')))).default;
const ru = (await import(pathToFileURL(join(src, 'i18n/ru.js')))).default;
const GEORGIAN = /[\u10D0-\u10FF]/;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!['acrhi', 'i18n', 'assets'].includes(name)) yield* files(p);
    } else if (/\.(jsx?|mjs)$/.test(name)) yield p;
  }
}

/** Georgian string literals passed straight to t('…'). */
function translatedLiterals() {
  const found = new Map();
  for (const file of files(src)) {
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/\bt\(\s*(['"])((?:(?!\1)[^\\\n]|\\.)+)\1\s*[,)]/g)) {
      const key = m[2].replace(/\\(['"\\])/g, '$1');
      if (GEORGIAN.test(key) && !found.has(key)) found.set(key, relative(root, file));
    }
  }
  return found;
}

test('English and Russian dictionaries have the same keys', () => {
  const onlyEn = Object.keys(en).filter((k) => !(k in ru));
  const onlyRu = Object.keys(ru).filter((k) => !(k in en));
  assert.deepEqual({ onlyEn, onlyRu }, { onlyEn: [], onlyRu: [] });
});

test('no empty translations', () => {
  const empty = [...Object.entries(en), ...Object.entries(ru)].filter(([, v]) => typeof v !== 'string' || !v.trim()).map(([k]) => k);
  assert.deepEqual(empty, []);
});

test("every Georgian t('…') text has an English and a Russian translation", () => {
  const missing = [...translatedLiterals()].filter(([k]) => !(k in en) || !(k in ru)).map(([k, f]) => `${f}: ${k}`);
  assert.deepEqual(missing, []);
});
