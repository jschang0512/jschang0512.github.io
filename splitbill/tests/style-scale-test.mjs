// 三個 App（群組、分帳、行程）共用同一套尺寸：字級、圓角、陰影只能用下面列的這些，畫面才會像同一個 App。
// 不用安裝任何東西。失敗的話：改用清單裡最接近的一級；真的需要新的一級再加進清單。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const FILES = ['splitbill/shared.css', 'splitbill/currency.css', 'splitbill/summary.css', 'splitbill/events.css', 'splitbill/settings.css', 'splitbill/recurring.css', 'splitbill/index.css',
  'group/group.css', 'group/members.css', 'group/memory.css', 'group/notice.css', 'group/poll.css', 'group/search.css', 'group/wish.css', 'trip/engine/modern.css', 'trip/engine/edit.css'];
// 不管：債務關係表、節日場景、啟動畫面、年度回顧、動畫的每一格
const SKIP = /matrix|holiday|sb-has-scene|pwa-splash|sb-scene|recap|\brc-stage/i, FRAME = /^\s*(from|to|[\d.]+%)(\s*,\s*(from|to|[\d.]+%))*\s*$/;
const TYPE = [11, 12, 13, 14, 15, 16, 18, 20, 24, 30], RADIUS = [0, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 999];

function* rules() {
  for (const f of FILES) {
    const css = readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) if (!SKIP.test(sel) && !FRAME.test(sel)) yield [f, sel.trim().slice(0, 80), body];
  }
}
// 10px 以下是圖上的小標記，32px 以上是單獨的大數字，不在字級裡
test('type sizes come from the scale', () => {
  const bad = [];
  for (const [f, sel, body] of rules()) for (const m of body.matchAll(/font-size:\s*([\d.]+)px/g)) if (+m[1] >= 10 && +m[1] <= 32 && !TYPE.includes(+m[1])) bad.push(`${f} ${sel}: ${m[1]}px`);
  assert.deepEqual(bad, []);
});
test('corner radii come from the scale', () => {
  const bad = [];
  for (const [f, sel, body] of rules()) for (const m of body.matchAll(/border-radius:\s*([\d.]+)px\s*(?:!important)?\s*(?:;|$)/g)) if (+m[1] <= 28 && !RADIUS.includes(+m[1])) bad.push(`${f} ${sel}: ${m[1]}px`);
  assert.deepEqual(bad, []);
});
test('drop shadows use --sh-1, --sh-2, --sh-3 or --sh-up', () => {
  const bad = [];
  for (const [f, sel, body] of rules()) {
    if (f.startsWith('trip/')) continue;   // 行程頁有自己的 --m-shadow
    for (const m of body.matchAll(/box-shadow:\s*([^;]+)/g)) if (/^0(px)? -?[\d.]*[1-9][\d.]*(px)? /.test(m[1].trim())) bad.push(`${f} ${sel}: ${m[1].trim()}`);
  }
  assert.deepEqual(bad, []);
});
