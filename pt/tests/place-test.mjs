// 班表上的位置對到時刻表的哪一個。用假的時刻表。跑法：node --test pt/tests/place-test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../place.js'), eq = assert.deepEqual, pos = (name, a, b) => ({ name, shift: '', blocks: [[a, '12:00', ['甲']], ['12:00', b, ['乙']]] });
const D = { days: [{ key: '平日', list: [pos('窗一', '08:00', '17:00'), pos('窗二', '09:00', '17:00'), pos('A1', '09:00', '18:00')] }, { key: '週六', list: [pos('窗 8-4', '08:00', '16:00')] }, { key: '週日', list: [pos('窗一', '09:00', '18:00')] }, { key: '國定假日', list: [pos('窗二', '09:00', '18:00')] }] };
const at = (name, plan, w = 3, kind = 'W') => { const g = P.find(D, { w, kind, plan }, name); return g && g.day + g.p.name; };
test('數字和國字、全形半形都對得上', () => eq([at('窗1', [[480, 1020]]), at('窗二', [[540, 1020]]), at('Ａ1', [[540, 1080]]), at('窗８-4', [[480, 960]], 6)], ['平日窗一', '平日窗二', '平日A1', '週六窗 8-4']));
test('名字一樣但時間對不上（夜診）就不給', () => eq([at('窗1', [[1080, 1320]]), at('窗2', [[1110, 1320]]), at('窗1', [[900, 1260]]), at('窗1', [[780, 1260]])], [null, null, null, '平日窗一']));
test('照那天是平日、週六、週日還是國定假日找', () => eq([at('窗1', [[540, 1080]], 0), at('窗1', [[540, 1080]], 6), at('窗2', [[540, 1080]], 3, 'H'), at('窗1', [[540, 1080]], 3, 'H')], ['週日窗一', null, '國定假日窗二', null]));
test('沒有班、沒有位置、沒有時刻表都不會出錯', () => { eq([at('窗1', []), at('', [[480, 1020]]), at('休假', [[480, 1020]])], [null, null, null]); eq(P.find(null, { w: 3, kind: 'W', plan: [[480, 1020]] }, '窗1'), null); });
test('時段和上班時間', () => { const p = D.days[0].list[0]; eq([P.hours(p), P.hours({ ...p, shift: '8-5' }), P.at(p, '12:00')[1], P.at(p, '17:00')], ['08:00–17:00', '8-5', '17:00', undefined]); });
