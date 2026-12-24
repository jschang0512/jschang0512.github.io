// pt/calc.js 和 pt/xlsx.js。班、打卡、金額和表單都是編的。
// 執行：node --test pt/tests/salary-test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { existsSync, readFileSync } from 'node:fs';
const need = createRequire(import.meta.url), C = need('../calc.js'), X = need('../xlsx.js');
const eq = assert.deepEqual, T = (s) => C.parseRanges(s);
const ROSTER = `日期\t班表\t位置\t上班時間\t檢核\t\n03/02（二）\t夜診\t甲1\t18:00–22:00\t✓\t換班\n03/06（六）\t門診\t休假\t（未設定時間）\t✓\t\n03/09（二）\t門診\t乙2\t09:00–17:00\t✓\n03/11（四）\t門診\t乙1\t09:00–18:00\t✓\n03/16（二）\t夜診\t甲2\t18:30–22:00\t✓`;
const hr = (day, w, shift, data = '', leave = ' ') => `0000\n某部門\t000000\t小張\t116/03/${day}(${w})\t${shift}\t${data.slice(0, 4) || ' '}\t \t \t${leave}\t \t${data}\t `;
const HR = [hr('01', '一', '8-5 H正常班8-5'), hr('02', '二', '8-5 H正常班8-5', '1745,2204'), hr('06', '六', 'T 休息日'), hr('07', '日', 'O 例假日'), '部門\n\n員工編號\n\n姓名', hr('09', '二', '8-5 H正常班8-5', '0852,1703'), hr('11', '四', '8-5 H正常班8-5', '0907,1801'), hr('16', '二', '8-5 H正常班8-5'), hr('17', '三', '8-5 H正常班8-5', '1818,2231')].join('\n');
const make = (more = {}) => C.build({ ym: '2027-03', roster: C.parseRoster(ROSTER, 2026), hr: C.parseHR(HR), today: '2027-04-01', ...more }), day = (b, d) => b.days[d - 1];

test('排班表：用星期幾對出年份，沒有時間的不算班', () => { const r = C.parseRoster(ROSTER, 2026); eq(r.map((x) => x.iso), ['2027-03-02', '2027-03-06', '2027-03-09', '2027-03-11', '2027-03-16']); eq(r[0].ranges, [[1080, 1320]]); eq(r[0].place, '甲1'); eq(r[1].ranges, []); });
test('排班表：同一天兩列合成兩段', () => { const r = C.parseRoster('03/02（二）\t門診\t甲\t08:30–13:00\n03/02（二）\t夜診\t乙\t18:30–22:30', 2027); eq(r.length, 1); eq(C.rangeText(r[0].ranges), '0830-1300/1830-2230'); });
test('排班表：同一天貼到新舊兩筆，時間重疊就用後面那筆，不會加兩次', () => { const line = '03/02（二）\t夜診\t甲\t18:00–22:00'; eq(C.rangeText(C.parseRoster(line + '\n' + line, 2027)[0].ranges), '1800-2200'); const r = C.parseRoster(line + '\n03/02（二）\t夜診\t乙\t18:30–22:30', 2027); eq([C.rangeText(r[0].ranges), r[0].place], ['1830-2230', '乙']); });
test('人資紀錄：班別、打卡、沒打卡，單位代碼不會當成時間', () => { const p = C.parseHR(HR); eq(p.length, 8); eq(p.map((x) => x.kind).join(''), 'WWTOWWWW'); eq(p[1].punches, [1065, 1324]); eq(p[0].punches, []); });
test('人資紀錄：貼過來沒有 tab 也讀得到', () => { const p = C.parseHR('小張 116/03/02(二)  8-5 H正常班8-5  1745  2204  1745,2204\n116/03/06(六)  T 休息日'); eq(p[0].punches, [1065, 1324]); eq(p[0].kind, 'W'); eq(p[1].kind, 'T'); });
test('分得出貼的是哪一種', () => { eq(C.guessType(ROSTER), 'roster'); eq(C.guessType(HR), 'hr'); eq(C.guessType('沒有日期'), ''); });
test('休息：平日 9 小時休 60、8 小時休 30；假日 8-8 休 60、9 小時休 30；5 小時以下不休', () => { const m = (s, off) => C.breakOf(T(s)[0], off).min; eq([m('0800-1700'), m('0900-1700'), m('1800-2200'), m('0830-1300')], [60, 30, 0, 0]); eq([m('0800-2000', 1), m('0900-1800', 1), m('0800-1600', 1), m('0800-1300', 1)], [60, 30, 30, 0]); eq(C.breakOf(T('0900-1600')[0]).known, false); });
test('倍率：超過 8 小時 1.34，超過 10 小時 1.67', () => { eq(C.split('W', 8.5), { n: 8, g: 0.5, h: 0, i: 0, j: 0 }); eq(C.split('W', 11), { n: 8, g: 2, h: 1, i: 0, j: 0 }); });
test('8 小時內最小單位 0.5：只用紅色提醒，時數照實際的不改；8 小時以上照分鐘', () => {
  const act = (s, more) => day(make({ edits: { '2027-03-02': Object.assign({ plan: T(s) }, more) } }), 2), k = (x) => [x.k.n, x.k.g, x.k.h, x.k.i, x.k.j], red = (x) => x.notes.filter((n) => n.red).map((n) => n.level + n.text);
  let x = act('1500-1615/1830-2230'); eq([x.actH, k(x), red(x)], [5.25, [5.25, 0, 0, 0, 0], ['bad8 小時內最小單位是 0.5 小時，現在是 5 小時 15 分，請確認。']]); assert.equal(x.notes.find((n) => n.red).fix, undefined); eq(red(act('1800-1820')), ['bad8 小時內最小單位是 0.5 小時，現在是 20 分，請確認。']);
  for (const s of ['1800-2200', '1830-2200', '1815-2215']) eq(red(act(s)), []);
  x = act('0800-1720'); eq([k(x), red(x)], [[8, 0.33, 0, 0, 0], []]); x = act('0830-1300/1830-2215'); eq([k(x), red(x)], [[8, 0.25, 0, 0, 0], []]);   // 兩段合起來算
  x = act('0900-1312', { kind: 'T' }); eq([k(x), red(x).length], [[0, 2, 6, 0, 0], 1]); x = act('0900-1312', { kind: 'H' }); eq([k(x), red(x)], [[0, 0, 0, 0, 8], []]);
  const own = (kind, o) => red(act('1800-2200', { kind, k: o })); eq(own('W', { n: 3.8 }), ['bad8 小時內最小單位是 0.5 小時，×1 是 3.8 小時，請確認。']); eq([own('W', { n: 8, g: 0.33 }), own('H', { j: 8, g: 0.2 }), own('T', { i: 0.7 })], [[], [], []]); eq([own('H', { j: 7.2 }).length, own('T', { g: 1.2 }).length], [1, 1]);
});
test('實際上班時段一定跟預排一樣；改短沿用原本的休息', () => {
  const t = (d, e) => day(make({ edits: { ['2027-03-' + d]: e } }), +d), two = (x) => [C.rangeText(x.plan), C.rangeText(x.act), x.planH === x.actH, x.rest];
  for (const e of [{}, { plan: T('0930-1800') }, { act: T('0900-1800') }, { act: T('0930-1800') }, { plan: T('0900-1200'), act: T('0900-1800') }, { plan: [] }]) { const x = t('11', e); eq([C.rangeText(x.act), x.actH], [C.rangeText(x.plan), x.planH]); }
  eq(two(t('11', {})), ['0900-1800', '0900-1800', true, 60]); eq(two(t('11', { plan: T('0930-1800') })), ['0930-1800', '0930-1800', true, 60]); eq(two(t('11', { plan: T('0900-1200') })), ['0900-1200', '0900-1200', true, 0]);
  const long = t('11', { plan: T('0900-1820') }); eq([long.rest, long.actH, long.k.g, long.notes.filter((n) => /時刻表/.test(n.text)).length], [60, 8.33, 0.33, 0]);
  eq([t('11', { act: T('0900-1800') }).same, t('11', { act: T('0930-1800') }).same, t('11', { plan: T('0900-1800') }).same], [true, false, false]);
  eq(t('11', { plan: T('0900-1800') }).notes.map((n) => n.level), ['bad']); eq(t('11', { plan: T('0930-1800') }).notes.length, 0);   // 改了還是對不上打卡就繼續提醒，對上就不提醒
});
test('倍率：休息日湊成 4／8／12，國定假日至少 8', () => { eq(C.split('T', 3.5), { n: 0, g: 2, h: 2, i: 0, j: 0 }); eq(C.split('T', 12), { n: 0, g: 2, h: 6, i: 4, j: 0 }); eq(C.split('H', 4), { n: 0, g: 0, h: 0, i: 0, j: 8 }); });
test('打卡對得上就照班表，早到晚走不多算', () => { const b = make(); eq([day(b, 2).actH, day(b, 2).state], [4, 'ok']); eq([day(b, 9).actH, day(b, 9).rest], [7.5, 30]); eq(day(b, 6).kind + day(b, 7).kind, 'TO'); });
test('打卡對不上：時段照班表不動，只說要確認；確認過就不再提醒', () => {
  const b = make(), hrOf = (d, w, data) => C.parseHR(HR.replace(hr('02', '二', '8-5 H正常班8-5', '1745,2204'), hr('02', '二', '8-5 H正常班8-5', data)));
  eq([C.rangeText(day(b, 11).act), day(b, 11).actH, day(b, 11).notes.map((n) => n.level + n.text)], ['0900-1800', 8, ['bad09:07 才上班打卡，晚了 7 分鐘，請確認。']]);   // 遲到
  eq([C.rangeText(day(b, 16).act), day(b, 16).actH, day(b, 16).notes[0].text], ['1830-2200', 3.5, '這天沒有打卡，請確認。']);   // 整天沒打卡
  for (const [data, text] of [['1745,2110', '21:10 就下班打卡，早了 50 分鐘，請確認。'], ['1745', '少了下班的打卡，請確認。']]) { const x = day(make({ hr: hrOf(2, '二', data) }), 2); eq([C.rangeText(x.act), x.actH, x.notes[0].level, x.notes[0].text], ['1800-2200', 4, 'bad', text]); }
  const c = day(make({ edits: { '2027-03-11': day(b, 11).notes[0].fix.set } }), 11); eq([c.actH, c.notes.length, c.same], [8, 0, true]);
  const off = day(make({ edits: { '2027-03-16': { plan: [] } } }), 16); eq([off.actH, off.notes.length, off.same], [0, 0, false]);   // 沒上班：預排清空
  for (const x of b.days) for (const n of x.notes) if (n.level === 'bad') assert.match(n.text, /請確認。$/), assert.doesNotMatch(n.text, /先/);
});
test('還沒到的班先照班表', () => eq([day(make({ today: '2027-03-15' }), 16).actH, day(make({ today: '2027-03-15' }), 16).state, day(make({ today: '2027-03-15' }), 16).notes.length], [3.5, 'plan', 0]));
test('有打卡沒有班：不自動算，給一個可以加上的時段', () => { const x = day(make(), 17); eq(x.actH, 0); eq(C.rangeText(x.notes[0].fix.set.plan), '1830-2230'); });
test('兩段班：四次打卡各自對上；中間沒打卡也算一直在', () => { const plan = T('0830-1300/1830-2230'); eq(C.match(plan, [476, 781, 1102, 1350]).map((x) => [x.in, x.out]), [[476, 781], [1102, 1350]]); eq(C.match(T('0900-1300/1400-1800'), [519, 1081]).every((x) => x.in !== null && x.out !== null), true); });
test('打卡紀錄：帶出姓名和員編；沒有、或有兩個人以上就不猜', () => {
  eq(C.whoIn(HR), { no: '000000', name: '小張' }); eq(C.whoIn(HR.replace(/\t/g, '  ')), { no: '000000', name: '小張' }); eq(C.whoIn(HR.replace(/\t/g, '\n')), { no: '000000', name: '小張' });
  eq(C.whoIn('0000\n某部門\tA01234\t小張 阿明\t116/03/02(二)\t8-5'), { no: 'A01234', name: '小張 阿明' }); eq(C.whoIn('小張 116/03/02(二)  8-5 H正常班8-5  1745  2204  1745,2204\n116/03/06(六)  T 休息日'), null);
  eq(C.whoIn(HR + '\n0000\n某部門\t000001\t阿明\t116/03/18(四)\t8-5'), null); eq(C.whoIn(ROSTER), null); eq(C.whoIn(''), null);
});
test('沒有人資紀錄：先照班表，星期日填 O', () => { const b = make({ hr: [] }); eq(b.hasHR, false); eq(b.sum.n, 23); eq(day(b, 7).kind, 'O'); });
test('固定的國定假日，遇到星期日補星期一', () => { eq(C.holiday(2026, 12, 25), '行憲紀念日'); eq(C.holiday(2027, 2, 28), ''); eq(C.holiday(2027, 3, 1), '和平紀念日補假'); });
test('金額跟表單公式一樣，各欄自己四捨五入', () => eq(C.pay({ n: 55.5, g: 0.5, h: 0, i: 0, j: 0 }, { wage: 200, bonus1: 10, bonus2: 5 }), { n: 11100, g: 134, h: 0, i: 0, j: 0, work: 11234, total: 11249 }));

test('統計：天數、時數、班別、每週、位置，加起來都等於總時數', () => {
  const add = (o) => C.round2(o.reduce((n, x) => n + x.hours, 0)), whole = (b, today = '2027-04-01') => { const s = C.stats(b, today); eq([add(s.sorts), add(s.weeks), s.sorts.reduce((n, x) => n + x.times, 0), s.weeks.reduce((n, w) => n + w.days, 0)], [b.sum.plan, b.sum.plan, b.days.reduce((n, x) => n + x.plan.length, 0), s.days]); for (const w of s.weeks) eq(C.round2(Object.values(w.by).reduce((n, x) => n + x, 0)), w.hours); for (const o of s.sorts) eq(C.round2(s.weeks.reduce((n, w) => n + w.by[o.key], 0)), o.hours); return s; };
  let b = make(), s = whole(b); eq([s.days, s.ahead, s.hours, s.paid, s.rest, s.streak], [4, 0, 23, 23, 90, 1]); eq(s.sorts, [{ key: 'day', times: 2, hours: 15.5 }, { key: 'night', times: 2, hours: 7.5 }]);
  eq(s.weeks.map((w) => [w.from, w.to, w.days, w.hours]), [[1, 6, 1, 4], [7, 13, 2, 15.5], [14, 20, 1, 3.5], [21, 27, 0, 0], [28, 31, 0, 0]]); eq(s.places.reduce((n, x) => n + x[1], 0), 4);
  const e = (o) => Object.fromEntries(Object.entries(o).map(([d, x]) => ['2027-03-' + d, x]));
  s = whole(make({ edits: e({ '06': { plan: T('0900-1300'), kind: 'T' }, '07': { plan: T('0900-1200'), kind: 'W' }, '08': { plan: T('0830-1300/1830-2230') }, 10: { plan: T('1800-2200'), kind: 'H' } }) }));   // 6 日週六休息日、7 日週日、10 日國定假日
  eq([s.streak, s.sorts.map((x) => [x.key, x.times, x.hours])], [6, [['day', 3, 20], ['night', 3, 11.5], ['sat', 1, 4], ['off', 2, 7]]]); eq(s.paid - s.hours, 4);   // 國定假日不到 8 小時算 8；一天兩段 8.5 小時
  for (const rest of [0, 30, 90]) { b = make({ edits: e({ '09': { plan: T('0820-1300/1815-2230'), rest } }) }); s = whole(b); eq(day(b, 9).cuts, [Math.min(rest, 280), 0]); eq(s.rest, 60 + rest); }   // 自己改的休息從最長那段扣
  b = make({ edits: e({ '01': { plan: T('0800-1720') }, '02': { plan: T('0800-1720') }, '03': { plan: T('0800-1720') } }) }); whole(b);   // 8.33 × 3，不會變成 25
  eq([C.stats(b, '2027-03-09').ahead, C.stats(b, '2027-03-31').ahead], [2, 0]); s = C.stats(make({ hr: [], today: '2027-03-09' }), '2027-03-09'); eq(s.ahead, 3); s = C.stats(make({ roster: [], hr: [] }), '2027-03-09'); eq([s.days, s.hours, s.sorts, s.places], [0, 0, [], []]);
});

// 一份很小的假表單
const enc = new TextEncoder(), dec = new TextDecoder(), cell = (r, v, s = 1) => typeof v === 'number' ? `<c r="${r}" s="${s}"><v>${v}</v></c>` : `<c r="${r}" s="${s}" t="inlineStr"><is><t>${v}</t></is></c>`, sumOf = (c) => `<c r="${c}47" s="1"><f>SUM(${c}16:${c}46)</f><v>9</v></c>`;
function blank(){
  const row = (n, x) => `<row r="${n}">${x}</row>`, body = [row(1, cell('A1', '(  )年(  )月申請單')), row(3, cell('F3', '小張')), row(15, cell('A15', '日期'))];
  for (let d = 1; d <= 31; d++) body.push(row(15 + d, cell('A' + (15 + d), d) + [...'BCDEFGHIJ'].map((c) => d === 4 && c === 'B' ? cell(c + (15 + d), '0800-1200', 2) : `<c r="${c}${15 + d}" s="1"/>`).join('')));
  body.push(row(47, cell('A47', '總計') + ['C', 'F', 'G', 'H', 'I', 'J'].map(sumOf).join('')), row(48, cell('C48', 30) + cell('E48', 10) + '<c r="F48"><f>ROUND(F47*B49,0)</f><v>9</v></c>'), row(49, cell('B49', 200) + '<c r="F49"><f>SUM(F48:J48)</f><v>9</v></c>'), row(50, '<c r="E50"><f>C48+E48+F49</f><v>9</v></c>'));
  const f = { '[Content_Types].xml': '<Types/>', 'xl/workbook.xml': '<workbook><sheets><sheet name="別張" sheetId="1" r:id="r1"/><sheet name="部份工時申請表" sheetId="2" r:id="r2"/></sheets><calcPr calcId="1"/></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/></Relationships>', 'xl/styles.xml': '<styleSheet><cellXfs count="3"><xf fontId="0"/><xf fontId="1"><alignment horizontal="center"/></xf><xf fontId="2"/></cellXfs></styleSheet>', 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="3"><c r="E3" t="str"><f>部份工時申請表!F3</f><v>小張</v></c><c r="G3"><f>部份工時申請表!F47</f><v>9</v></c></row></sheetData></worksheet>', 'xl/worksheets/sheet2.xml': `<worksheet><sheetData>${body.join('')}</sheetData></worksheet>` };
  return X.zip(Object.entries(f).map(([name, s]) => ({ name, data: enc.encode(s) })));
}
test('填表：只動標題的年月、員編、姓名和 1 到 31 日的 B 到 J 欄；時薪、獎勵金和其他工作表的內容照原檔', async () => {
  const form = await X.readForm(await blank()); eq([form.info.wage, form.info.bonus1, form.info.bonus2, form.info.name, form.top, form.sum], [200, 30, 10, '小張', 16, 47]);
  const info = { name: '阿明 <b>$&', no: '00123' };
  const b = make({ edits: { '2027-03-02': { plan: T('0830-1300/1830-2230'), act: T('0830-1300/1830-2230') }, '2027-03-09': { job: ' 盤點 ' } } }), pay = C.pay(b.sum, form.info);
  const done = await X.unzip(await X.fill(form, { rows: b.days.map((x) => C.cells(x, '調劑')), sum: b.sum, pay, info, y: b.y, m: b.m })), get = (n) => dec.decode(done.find((x) => x.name === n).data), old = (n) => dec.decode(form.files.find((x) => x.name === n).data);
  const now = X.readCells(get('xl/worksheets/sheet2.xml'), []), was = X.readCells(old('xl/worksheets/sheet2.xml'), []);
  for (const k of new Set([...Object.keys(now), ...Object.keys(was)])) { const n = +k.replace(/\D/g, ''); if (!['A1', 'E3', 'F3'].includes(k) && (n < 16 || k[0] === 'A' || ['B49', 'C48', 'E48'].includes(k))) assert.equal(now[k], was[k], k); }
  eq([now.B17, now.F17, now.G17, now.D17, now.B21, now.B19], ['0830-1300/\n1830-2230', 8, 0.5, '調劑', 'T', undefined]); assert.equal(now.D24, '盤點');
  eq([now.A1, now.E3, now.F3], ['(   116   )年(   03   )月申請單', '00123', '阿明 <b>$&']);
  eq([now.F47, now.E50], [b.sum.n, pay.total]); assert.ok(get('xl/worksheets/sheet1.xml').includes('<f>部份工時申請表!F3</f><v>阿明 &lt;b&gt;$&amp;</v>')); assert.match(get('xl/worksheets/sheet1.xml'), new RegExp('<f>部份工時申請表!F47</f><v>' + b.sum.n + '</v>'));
  assert.match(get('xl/styles.xml'), /count="4".*<xf fontId="1"><alignment wrapText="1" horizontal="center"\/><\/xf><\/cellXfs>/); for (const f of ['F47', 'F48', 'F49', 'E50']) assert.ok(new RegExp(`r="${f}"[^>]*><f>`).test(get('xl/worksheets/sheet2.xml')), f);
});
test('不是薪資單就說清楚', async () => { await assert.rejects(X.readForm(enc.encode('hello, this is not a zip file at all')), /xlsx/); await assert.rejects(X.readForm(await X.zip([{ name: 'xl/workbook.xml', data: enc.encode('<workbook/>') }])), /部份工時申請表/); });
test('空白表單：沒有任何人的姓名和員編，每天也是空的；時薪要有預設值', { skip: !existsSync(new URL('../private/form.xlsx', import.meta.url)) }, async () => {
  const form = await X.readForm(new Uint8Array(readFileSync(new URL('../private/form.xlsx', import.meta.url)))), i = form.info; eq([i.name, i.no], ['', '']); assert.match(form.title, /\(\s*\)年\(\s*\)月/); assert.ok(i.wage > 0 && i.unit && i.title);
  const get = (n) => dec.decode(form.files.find((x) => x.name === n).data), strings = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => m[1].replace(/<[^>]+>/g, '')), c = X.readCells(get(form.path), strings);
  for (let r = form.top; r < form.sum; r++) for (const k of 'BCDEFGHIJ') assert.equal(c[k + r], undefined, k + r);
  assert.doesNotMatch(get('docProps/core.xml'), /lastModifiedBy>[^<]/); assert.doesNotMatch(get('xl/workbook.xml'), /absPath/); assert.ok(!form.files.some((f) => /printerSettings/.test(f.name)));
});
test('下載的檔案用標準模式從最上面打開，列印設定不變', { skip: !existsSync(new URL('../private/form.xlsx', import.meta.url)) }, async () => {
  const form = await X.readForm(new Uint8Array(readFileSync(new URL('../private/form.xlsx', import.meta.url)))), zero = { n: 0, g: 0, h: 0, i: 0, j: 0 }, out = await X.unzip(await X.fill(form, { rows: [], sum: { ...zero, plan: 0 }, pay: { ...zero, work: 0, total: 0 }, info: { name: '小張', no: '00123' }, y: 2027, m: 3 }));
  const view = (s) => s.match(/<sheetView\b[^>]*>/)[0], print = (s) => (s.match(/<(pageMargins|pageSetup|printOptions|sheetPr|rowBreaks|colBreaks)\b[^>]*>/g) || []).join(''); let sheets = 0;
  for (const f of out.filter((x) => /^xl\/worksheets\/[^/]+\.xml$/.test(x.name))) { const now = dec.decode(f.data), old = dec.decode(form.files.find((x) => x.name === f.name).data); sheets++; assert.ok(!/\sview=|topLeftCell|zoomScale="(?!100")/.test(view(now)), view(now)); eq(print(now), print(old)); eq(/tabSelected="1"/.test(view(now)), /tabSelected="1"/.test(view(old))); } assert.ok(sheets >= 4);
});
test('自己填各倍率的時數：照填的算錢和填表，加起來不對就提醒，拿掉就回到規則', () => {
  const iso = '2027-03-02', k = { n: 3, g: 1, h: 0, i: 0, j: 0 }, rule = day(make(), 2), own = day(make({ edits: { [iso]: { k } } }), 2); eq(rule.k, { n: 4, g: 0, h: 0, i: 0, j: 0 }); eq([rule.own, own.own, own.actH], [false, true, 4]); eq(own.k, k);
  const c = C.cells(own, '發藥'); eq([c.C, c.F, c.G, c.H, c.I, c.J], [4, 3, 1, null, null, null]); assert.ok(!own.notes.some((n) => /各倍率/.test(n.text)));
  const a = make().sum, b = make({ edits: { [iso]: { k } } }).sum; eq([b.n - a.n, b.g - a.g], [-1, 1]);
  const off = day(make({ edits: { [iso]: { k: { n: 2 } } } }), 2), note = off.notes.find((n) => /各倍率加起來是 2 小時，照規則是 4 小時/.test(n.text)); assert.equal(note.level, 'warn'); eq(note.fix.set, { k: null }); eq(off.k, { n: 2, g: 0, h: 0, i: 0, j: 0 });
});
