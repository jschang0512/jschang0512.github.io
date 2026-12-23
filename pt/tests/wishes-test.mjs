// 預排班表的規則。跑法：node --test pt/tests/wishes-test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const W = createRequire(import.meta.url)('../wishes.js'), eq = assert.deepEqual;
test('平日有白班和夜診，週六有週六班，週日不能選', () => eq([1, 2, 3, 4].map((d) => W.kindsOn('2027-01', d).join('')), ['dn', 's', '', 'dn']));
test('月份加減會跨年', () => eq([W.addMonths('2026-12', 1), W.addMonths('2027-01', -1), W.addMonths('2026-12', 12)], ['2027-01', '2026-12', '2027-12']));
test('只留下那一天真的有的班，不重複、照日期排', () => { eq(W.clean('2027-02', ['05n', '01d', '05n', '06s', '06n', '07d', '29d', '00d', 'xx', '05s', 7, null]), ['01d', '05n', '06s']); eq(W.clean('2027-02', undefined), []); eq(W.clean('2027-02', '01d'), []); });
test('幾個班', () => { eq(W.words(['01d', '04d', '05n', '02s']), '白班 2、夜診 1、週六班 1'); eq(W.words([]), ''); });
test('備註：沒寫就是全排，太長會截掉', () => { eq(W.cleanNotes(), { n: '全排', d: '全排', s: '全排' }); eq(W.cleanNotes({ n: ' 排 4 個  班就好 ', d: '   ', s: 5 }), { n: '排 4 個 班就好', d: '全排', s: '全排' }); eq(W.cleanNotes({ n: '長'.repeat(200) }).n.length, 80); });
test('圖片只寫有選的班，或改過的備註', () => { eq(W.notesFor(['04d'], W.cleanNotes()), ['d']); eq(W.notesFor(['04d', '05n', '09s'], W.cleanNotes()), ['n', 'd', 's']); eq(W.notesFor([], W.cleanNotes({ s: '第一週都可以' })), ['s']); eq(W.notesFor([], W.cleanNotes()), []); });
const holidaysIn = (ym) => Array.from({ length: W.daysIn(ym) }, (_, i) => i + 1).filter((d) => W.holiday(ym, d)).map((d) => [d, W.holiday(ym, d).name]);
const all = (y) => Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0')).flatMap((ym) => holidaysIn(ym).map(([d, n]) => +ym.slice(5) + '/' + d + n)).join(' ');
test('115 年的國定假日和補假（人事行政總處的日曆）', () => eq(all(2026), '1/1元旦 2/15小年夜 2/16除夕 2/17春節初一 2/18春節初二 2/19春節初三 2/20春節補假 2/27和平紀念日補假 2/28和平紀念日 4/3兒童節補假 4/4兒童節 4/5清明節 4/6清明節補假 5/1勞動節 6/19端午節 9/25中秋節 9/28教師節 10/9國慶日補假 10/10國慶日 10/25臺灣光復節 10/26臺灣光復節補假 12/25行憲紀念日'));
test('116 年的國定假日和補假（人事行政總處的日曆）', () => eq(all(2027), '1/1元旦 2/4小年夜 2/5除夕 2/6春節初一 2/7春節初二 2/8春節初三 2/9春節補假 2/10春節補假 2/28和平紀念日 3/1和平紀念日補假 4/4兒童節 4/5清明節 4/6兒童節補假 4/30勞動節補假 5/1勞動節 6/9端午節 9/15中秋節 9/28教師節 10/10國慶日 10/11國慶日補假 10/25臺灣光復節 12/24行憲紀念日補假 12/25行憲紀念日 12/31元旦補假'));
test('兒童節和清明同一天，另外放一天', () => eq([2028, 2029, 2032, 2033, 2036].map((y) => holidaysIn(y + '-04').filter(([d]) => d < 10).map((x) => x.join('')).join(' ')), ['3兒童節補假 4兒童節、清明節', '3兒童節補假 4兒童節、清明節', '2兒童節補假 4兒童節、清明節 5清明節補假', '4兒童節、清明節 5兒童節補假', '3兒童節補假 4兒童節、清明節']));
test('補假都在平日，月曆到 125 年底', () => { for (let y = 2026; y <= 2036; y++) for (let m = 1; m <= 12; m++) { const ym = y + '-' + String(m).padStart(2, '0'); for (const [d, n] of holidaysIn(ym)) if (n.endsWith('補假')) assert.ok(![0, 6].includes(W.dow(ym, d)), ym + '-' + d); } eq(W.LAST, '2036-12'); });
test('一整排：同一個星期幾的同一種班，過去的不算', () => { eq(W.column('2027-01', 3, 'n'), ['06n', '13n', '20n', '27n']); eq(W.column('2027-01', 6, 's'), ['02s', '09s', '16s', '23s', '30s']); eq(W.column('2027-01', 0, 'd'), []); eq(W.column('2027-01', 6, 'n'), []); eq(W.column('2026-12', 3, 'd', '2026-12-23'), ['23d', '30d']); eq(W.column('2026-12', 1, 'd', '2026-12-29'), []); });
