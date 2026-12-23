// 每個位置的工作：時段要接得起來、沒有空的、沒有黏在一起的字。跑法：node --test pt/tests/positions-test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; 
const file = new URL('../private/positions.json', import.meta.url); if (!fs.existsSync(file)) { console.log('沒有 private/positions.json，略過'); process.exit(0); }   // 原檔只在作者的電腦上
const D = JSON.parse(fs.readFileSync(file, 'utf8')), all = D.days.flatMap((d) => d.list.map((p) => [d.key + ' ' + p.name, p]));
test('四種日子都有位置，名字不重複', () => { assert.equal(D.days.map((d) => d.key).join(), '平日,週六,週日,國定假日'); for (const d of D.days) { assert.ok(d.list.length); assert.equal(new Set(d.list.map((p) => p.name)).size, d.list.length); } });
test('每個位置從上班到下班的時段都接得起來', () => { for (const [n, p] of all) p.blocks.forEach((b, i) => { assert.match(b[0] + b[1], /^\d\d:[03]0\d\d:[03]0$/, n); assert.ok(b[0] < b[1], n); if (i) assert.equal(b[0], p.blocks[i - 1][1], n); }); });
test('每一段都有寫要做什麼，沒有黏在一起的編號或沒整理的時間', () => { for (const [n, p] of all) for (const x of [...p.blocks.flatMap((b) => b[2]), ...(p.more ? p.more.items : [])]) { assert.ok(x.trim(), n); assert.ok(!/.\d\.\d|\D\d\. |-->|右側|(^|\D)[01]\d[0-5]\d(\D|$)/.test(x), n + '：' + x); } });
test('每個整天的位置都有休息', () => { for (const [n, p] of all) { const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); if (m(p.blocks.at(-1)[1]) - m(p.blocks[0][0]) >= 480) assert.ok(p.blocks.some((b) => b[2][0] === '休息'), n); } });
test('首頁「時刻表」下面的版本，跟時刻表一樣', () => { const m = D.month.replace(/\s/g, '') + '版'; assert.ok(fs.readFileSync(new URL('../home.html', import.meta.url), 'utf8').includes('<small id="ver">' + m + '</small>')); });
