// 中文翻譯按頁面拆開（scripts/i18n-split.js）：每頁的小檔是最新的、頁面有載入它、i18n.min.js 只放核心，
// 而且幾個不好找的 key（藏在跳脫過的 HTML 字串裡、用前半段＋編號挑的台詞）有送到該去的頁面。
// 不用安裝任何東西。失敗的話：node splitbill/scripts/stamp-assets.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const split = createRequire(import.meta.url)('../scripts/i18n-split.js');
const lf = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const hash = (s) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 10);
const pl = split.plan(root);
const page = (name) => pl.pages.find((p) => p.name === name);
const has = (name, k) => pl.core.includes(k) || page(name).pack.includes(k);

test('every page that loads i18n.min.js has a pack, linked right after it', () => {
  assert.ok(pl.pages.length >= 18, 'pages ' + pl.pages.length);
  for (const p of pl.pages) {
    const html = lf(p.html), base = p.name.startsWith('group-') ? '../splitbill/' : '';
    const re = new RegExp('<script src="' + base.replace(/[./]/g, '\\$&') + 'i18n\\.min\\.js\\?v=[^"]*"></script>\\n<script src="' + base.replace(/[./]/g, '\\$&') + 'i18n-zh/' + p.name + '\\.min\\.js\\?v=[^"]*"></script>');
    assert.match(html, re, p.name);
  }
});

test('packs are up to date with i18n.js and the pages that use them', () => {
  for (const p of pl.pages) {
    const f = join(root, 'splitbill/i18n-zh', p.name + '.js');
    assert.ok(existsSync(f), p.name + ' pack missing');
    assert.equal(lf(f), split.packSource(pl, p), p.name + ' pack is out of date');
    const min = join(root, 'splitbill/i18n-zh', p.name + '.min.js');
    assert.equal((lf(min).match(/^\/\*src:([0-9a-f]{10})\*\//) || [])[1], hash(lf(f)), p.name + '.min.js is out of date');
  }
});

test('i18n.min.js holds the core keys and nothing that belongs in a pack', () => {
  const min = lf(join(root, 'splitbill/i18n.min.js')).replace(/\\\n/g, ''); // esbuild breaks long strings with a backslash + newline
  const core = new Set(pl.core);
  for (const k of pl.keys) assert.equal(min.includes(JSON.stringify(k) + ':'), core.has(k), k + (core.has(k) ? ' missing from' : ' should not be in') + ' i18n.min.js');
  assert.ok(pl.core.length < pl.keys.length / 2, 'core ' + pl.core.length + ' of ' + pl.keys.length);
});

test('keys reached in roundabout ways still get to their pages', () => {
  // inside escaped HTML strings (auth.js, settings-ui.js)
  assert.ok(has('index', 'login.usernameLabel'));
  assert.ok(has('group-index', 'login.usernameLabel'));
  assert.ok(has('settings', 'settings.tab.general'));
  // picked as prefix + number (sbNagPickKey, paipai pick)
  for (const name of ['summary', 'currency', 'group-index']) {
    for (const k of ['nag.yay1', 'nag.l1_1', 'nag.roast1', 'pai.tap1', 'pai.drag1', 'pai.cracked1']) assert.ok(has(name, k), name + ' ' + k);
  }
  // built with + (pai.outfit.<id>) and the Add form on every page with the bottom bar
  assert.ok(has('currency', 'pai.outfit.none'));
  for (const name of ['summary', 'currency', 'recurring']) assert.ok(has(name, 'af.editExpense'), name);
});

test('派派 line groups picked by number all have text in zh, ja and en', () => {
  const src = ['paipai.js', 'shared-ui.js'].map((f) => lf(join(root, 'splitbill', f))).join('\n');
  const prefixes = new Set();
  for (const m of src.matchAll(/(?:\bpick|sbNagPickKey)\(\s*\[?([^)\]]*)/g)) for (const q of m[1].matchAll(/"([\w.]+)"/g)) if (!q[1].endsWith('.')) prefixes.add(q[1]);
  assert.ok(prefixes.size >= 10, 'found ' + prefixes.size);
  for (const f of ['i18n.js', 'i18n-ja.js', 'i18n-en.js']) {
    const text = lf(join(root, 'splitbill', f));
    for (const p of prefixes) assert.match(text, new RegExp('"' + p.replace(/\./g, '\\.') + '1?"\\s*:'), f + ': no text for ' + p);
  }
});
