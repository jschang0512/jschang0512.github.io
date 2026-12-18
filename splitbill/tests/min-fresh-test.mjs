// 網頁載入的是 .min 檔：確認每個 .min 檔都是從現在的原始檔產生的，而且網址上的指紋對得上內容。
// 不用安裝任何東西。失敗的話：node splitbill/scripts/stamp-assets.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const lf = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const hash = (s) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 10);

test('every .min file was built from the current source', () => {
  let n = 0;
  for (const d of ['splitbill', 'group']) for (const f of readdirSync(join(root, d)).filter((x) => /\.min\.(js|css)$/.test(x))) {
    const src = join(root, d, f.replace('.min.', '.'));
    assert.ok(existsSync(src), f + ' has no source');
    assert.equal((lf(join(root, d, f)).match(/^\/\*src:([0-9a-f]{10})\*\//) || [])[1], hash(lf(src)), d + '/' + f + ' is out of date');
    n++;
  }
  assert.ok(n > 30, 'found ' + n);
});
test('pages link to .min files with the right fingerprint', () => {
  for (const d of ['splitbill', 'group']) for (const h of readdirSync(join(root, d)).filter((x) => x.endsWith('.html'))) {
    for (const m of lf(join(root, d, h)).matchAll(/(?:src|href)="([^":?#]+\.(?:js|css))\?v=([^"]*)"/g)) {
      assert.match(m[1], /\.min\./, h + ' links ' + m[1]);
      assert.equal(m[2], hash(lf(resolve(root, d, m[1]))), h + ': ' + m[1]);
    }
  }
});
test('files loaded later have the right fingerprint too', () => {
  for (const [f, name, fix] of [['version.js', 'SB_ASSET_V', (k) => k.replace(/\.(js|css)$/, '.min.$1')], ['i18n.js', 'SB_LANG_V', (k) => 'i18n-' + k + '.min.js']]) {
    const o = JSON.parse(lf(join(root, 'splitbill', f)).match(new RegExp('const ' + name + ' = (\\{[^}]*\\})'))[1]);
    for (const k of Object.keys(o)) assert.equal(o[k], hash(lf(join(root, 'splitbill', fix(k)))), k);
  }
});
