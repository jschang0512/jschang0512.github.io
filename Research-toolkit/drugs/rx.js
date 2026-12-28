/* What a pharmacist looks at before a drug is handed over: what it is, how it may be taken, what else has the same ingredient, how much is
 * needed, whether a prescription repeats itself, and when it can be filled. For the Taiwan drug lookup (drugs.js, which loads after this file
 * and calls it). All of it comes from the two public lists and from what the reader types. It points out and works out; it never decides.
 * After editing, change the ?v= on its <script> tag in index.html. */

/* ---------- reading the lists ---------- */
// swallowed forms whose coat or matrix does something: from the form as filed, or from the name when the form field only says 膜衣錠
const RX_ORAL = /錠|膠囊|丸|顆粒|散劑|內服|口服/, RX_NOT = /注射|植入|陰道|外用|貼|膠布|眼|耳|鼻|吸入|栓|透析|輸注|用粉|用顆粒|用液/;
const RX_EC = /腸溶|腸衣錠|\bENTERIC\b|GASTRO[- ]?RESIST|\bE\.\s?(?:F\.\s?)?C\.(?=\s|$)/i, RX_SR = /持續|緩釋|長效|徐放|控釋|持效|\b(?:RETARD|SLOW|SUSTAINED|EXTENDED|PROLONGED|CONTROLLED|MODIFIED|DELAYED)\b|CONTINUS|\bS\.R\./i;
function rxRel(form, name) {
  const f = String(form || ''); if (!RX_ORAL.test(f) || RX_NOT.test(f)) return '';
  const t = f + ' ' + (name || ''); return RX_EC.test(t) ? 'ec' : RX_SR.test(t) ? 'sr' : '';
}
const RX_FAM = [[/注射|輸注|植入/, '注射', 'injection'], [/透析/, '透析液', 'dialysis fluid'], [/眼/, '眼用', 'eye'], [/耳/, '耳用', 'ear'], [/鼻/, '鼻用', 'nasal'], [/吸入|氣化/, '吸入', 'inhaler'], [/陰道|子宮/, '陰道用', 'vaginal'], [/貼|膠布/, '貼片', 'patch'], [/栓/, '栓劑', 'suppository'],
  [/口溶|崩散/, '口溶錠', 'orodispersible'], [/發泡/, '發泡錠', 'effervescent'], [/咀嚼/, '咀嚼錠', 'chewable'], [/舌下/, '舌下錠', 'sublingual'], [/口頰|溶片|口腔錠/, '口頰用', 'buccal'], [/口內膏/, '口內膏', 'oral paste'], [/膠囊/, '膠囊', 'capsule'], [/外用/, '外用', 'topical'], [/錠|丸/, '錠', 'tablet'],
  [/乳膏|軟膏|凝膠|乳膠|膠劑|霜|洗|油|泡沫|酊/, '外用', 'topical'], [/糖漿|內服液|口服液|懸|酏|液|滴|乳劑/, '口服液', 'oral liquid'], [/顆粒|散|粉/, '粉粒', 'powder']];
function rxFam(form, name) {
  const f = String(form || ''), x = RX_FAM.find((a) => a[0].test(f)), rel = rxRel(f, name), zh = x ? x[1] : f, en = x ? x[2] : f;
  return { k: zh + rel, rel, zh: (rel === 'ec' ? '腸溶' : rel === 'sr' ? '緩釋' : '') + zh, en: (rel === 'ec' ? 'enteric ' : rel === 'sr' ? 'slow-release ' : '') + en };
}
const rxFamR = (r) => rxFam(r[N.form], r[N.zh] + ' ' + r[N.en]);
// the strength of a drug with one ingredient (5 MG, 24 MG/ML, 25 MCG/HR); the last amount counts: "ESOMEPRAZOLE PELLET 22% 40 MG" is 40 mg
const RX_U = { MG: 'mg', GM: 'g', G: 'g', MCG: 'mcg', UG: 'mcg', IU: 'IU', U: 'U', KIU: 'KIU', MIU: 'MIU', MEQ: 'mEq', MMOL: 'mmol', '%': '%' }, RX_PER = { ML: 'mL', GM: 'g', G: 'g', L: 'L', HR: 'hr', DOSE: 'dose' };
function rxStr(ing) {
  const s = halfW(ing); if (!s || /[+;]/.test(s)) return null;
  const l = [...s.matchAll(/(\d*\.?\d+)\s*(MCG|UG|MG|GM|G|KIU|MIU|IU|MEQ|MMOL|U|%)(?![A-Z])(?:\s*\/\s*(ML|GM|G|L|HR|DOSE)(?![A-Z]))?/gi)], m = l.length ? l[l.length - 1] : null; if (!m) return null;
  const v = parseFloat(m[1]), u = RX_U[m[2].toUpperCase()], per = m[3] ? RX_PER[m[3].toUpperCase()] : ''; if (!(v > 0)) return null;
  return { v, u, per, text: `${rxN(v)} ${u}${per ? '/' + per : ''}` };
}
const rxN = (v, d = 4) => (+(+v).toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d });
const rxOne = (r) => !/\+/.test(r[N.ingredient] || '');
// characters the NHI list could not write arrive as "?"; the licence of the same drug has the name in full
const RX_BAD = /[?？\uFFFD\uE000-\uF8FF]/;
function rxNames() {
  if (!fdaD || !nhiD) return;
  nhiD.rows.forEach((r, i) => {
    if (!RX_BAD.test(r[N.zh])) return;
    const f = licOf(r), z = f ? f[F.zh] : ''; if (!z || RX_BAD.test(z)) return;
    r[N.zh] = z; if (i < hay.length) { zF[i] = TW.fold(z); hay[i] += ' \u0001 ' + zF[i]; }
  });
}

/* ---------- what to look at before it is handed over ---------- */
/* Kinds of drug that do more harm when a mistake reaches the patient. The classes follow the ISMP lists as Taiwanese hospitals use them,
   found here by ATC code and route; each hospital keeps its own list, and that one counts. */
const RX_HA = [
  [(a) => /^A10A/.test(a), '胰島素', 'insulin'], [(a, i, top, ing) => /^A10BB/.test(a) || (/^A10BD/.test(a) && /GLIMEPIRIDE|GLYBURIDE|GLIBENCLAMIDE|GLIPIZIDE|GLICLAZIDE/.test(ing)), '磺醯尿素類降血糖藥', 'sulfonylureas'],
  [(a, i, top) => /^B01A[ABDEF]|^B01AX05|^B01AC(13|16|17)/.test(a) && !top, '抗凝血與血栓溶解藥', 'anticoagulants and thrombolytics'],
  [(a) => /^N02A|^N01AH|^N07BC/.test(a), '鴉片類藥品', 'opioids'], [(a, i, top) => /^L01/.test(a) && !top, '抗腫瘤藥', 'antineoplastics'], [(a, i) => /^L04AX03/.test(a) && !i, '口服 methotrexate', 'oral methotrexate'],
  [(a, i) => i && /^C01C|^C01AA/.test(a), '靜脈強心與升壓藥', 'IV inotropes and vasopressors'], [(a, i) => i && /^C01B/.test(a), '靜脈抗心律不整藥', 'IV antiarrhythmics'], [(a, i) => i && /^C07/.test(a), '靜脈乙型阻斷劑', 'IV beta blockers'],
  [(a, i) => /^N01AB/.test(a) || (i && /^N01AX|^N01AF|^N05CD08|^N05CM18/.test(a)), '麻醉與鎮靜藥', 'anaesthetics and IV sedatives'], [(a) => /^M03A[BC]/.test(a), '神經肌肉阻斷劑', 'neuromuscular blockers'],
  [(a, i) => i && /^H01BB02|^H01BA01/.test(a), '催產素、血管加壓素', 'oxytocin and vasopressin'],
  [(a, i, top, ing) => { if (!i || !/^B05XA|^A12CC02/.test(a)) return false; const s = rxStr(ing); if (!s) return /POTASSIUM (CHLORIDE|PHOSPHATE)/.test(ing); if (/^SODIUM CHLORIDE/.test(ing)) return s.per === 'mL' && s.u === 'mg' && s.v > 9; if (/^POTASSIUM CHLORIDE/.test(ing)) return (s.u === 'mg' && s.v >= 100) || (s.u === 'mEq' && (s.per === 'mL' ? s.v >= 1 : s.v >= 1000)); return /^MAGNESIUM SULFATE|^POTASSIUM PHOSPHATE/.test(ing); }, '高濃度電解質', 'concentrated electrolytes'],
  [(a, i, top, ing) => { const s = i && /^B05BA03/.test(a) && /^(DEXTROSE|GLUCOSE)/.test(ing) ? rxStr(ing) : null; return !!s && s.per === 'mL' && s.v >= 200; }, '高濃度葡萄糖', 'dextrose 20% or more'],
];
function rxHA(atc, form, ing) {
  const a = String(atc || ''), f = String(form || ''), i = /注射|輸注/.test(f), top = /乳膏|軟膏|凝膠|外用|貼|眼|耳|鼻|洗|陰道|栓/.test(f); if (!a) return null;
  return RX_HA.find((x) => x[0](a, i, top, String(ing || '').toUpperCase())) || null;
}
// the score line in the TFDA's appearance record; '' when there is none to read
function rxScore(f) {
  const l = looksOf(f); if (!l.length) return ''; const i = extraD.lookCols.indexOf('score'), s = l.map((x) => String(x[i] || '')).filter(Boolean); if (!s.length) return '';
  return s.some((x) => /十字/.test(x)) ? 'cross' : s.some((x) => !/^無/.test(x)) ? 'line' : 'none';
}
// brand names of three characters or more that differ in one, for a drug with another ingredient (立脂定 a statin, 立舒定 a sedative)
const rxCore = (z) => halfW(z).replace(/^[\s"“”〝〞'‘’「」]*["“〝「'‘][^"”〞」'’]*["”〞」'’]\s*/, '').replace(/[（(].*$/, '').replace(/[0-9.\/%].*$/, '').replace(/(持續性藥效|持續性|腸溶|長效|緩釋|微粒|膜衣|糖衣|口溶|咀嚼|發泡|軟|凍晶|乾粉|靜脈|肌肉|皮下|點眼|外用|內服|口服|鼻用|注射|懸|乳)*(錠|膠囊|膠囊劑|注射液|注射劑|液|膏|劑|栓劑|糖漿|凝膠|顆粒|粉|散|貼片)?$/, '').trim();
let rxNear = null;
function rxAlike(r) {
  const me = rxCore(r[N.zh]); if (!usageD || !/^[\u4e00-\u9fff]{3,6}$/.test(me)) return [];
  if (!rxNear || rxNear.n !== nhiD.rows.length) {
    const yi = usageD.years.reduce((a, y, i) => (y.partial ? a : i), 0), m = new Map();
    nhiD.rows.forEach((x) => { if (!(x[N.price] > 0)) return; const c = rxCore(x[N.zh]); if (!/^[\u4e00-\u9fff]{3,6}$/.test(c)) return; const u = ((usageD.q[x[N.code]] || [])[yi] || [0])[0] || 0, h = m.get(c); if (!h) m.set(c, { c, u, top: u, r: x, atc: new Set([x[N.atc]]) }); else { h.u += u; h.atc.add(x[N.atc]); if (u > h.top) { h.top = u; h.r = x; } } });
    rxNear = { n: nhiD.rows.length, l: [...m.values()].filter((x) => x.u > 2e5) };
  }
  const own = baseName(r[N.ingredient]);
  return rxNear.l.filter((x) => { if (x.c.length !== me.length || x.c === me || x.atc.has(r[N.atc]) || baseName(x.r[N.ingredient]) === own) return false; let d = 0; for (let i = 0; i < me.length; i++) if (x.c[i] !== me[i] && ++d > 1) return false; return d === 1; }).sort((a, b) => b.u - a.u).slice(0, 4);
}
const rxLaw = (p, n) => `https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=${p}&flno=${n}`;
const rxA = (url, zh, en) => `<a href="${url}" target="_blank" rel="noopener">${T(zh, en)} ↗</a>`;
// what the two lists say about one drug, once, for the box below and for the clinician's medication card
function rxFacts(r, f) {
  const form = r ? r[N.form] : f[F.form], name = r ? r[N.zh] + ' ' + r[N.en] : f[F.zh] + ' ' + f[F.en], ing = r ? r[N.ingredient] : f[F.ingredients], atc = (r ? r[N.atc] : licAtc(f)) || '';
  const lv = f ? +TW.ctrlLevel(f[F.controlled]) : 0, rel = rxRel(form, name), oral = RX_ORAL.test(form) && !RX_NOT.test(form), solid = oral && /錠|膠囊|丸/.test(form);
  // proton pump inhibitors: acid destroys them, so a tablet or capsule of one is usually enteric even when the name does not say so
  return { form, name, ing, atc, lv, rel, oral, solid, chem: /^L01/.test(atc) && oral, ha: rxHA(atc, form, ing), ppi: solid && !rel && /^A02BC0[1-7]/.test(atc), rmp: !!(safetyD && f && safetyD.rmp.has(f[F.licence])) };
}
// the same facts as short marks: what to check about a drug, not its price rules
function rxFlags(r, f) {
  const x = rxFacts(r, f);
  return [x.ha && T(`高警訊：${x.ha[1]}`, `High-alert: ${x.ha[2]}`), x.lv && T(`第${'一二三四'[x.lv - 1]}級管制`, `Schedule ${x.lv}`), x.rel && (x.rel === 'ec' ? T('腸溶', 'Enteric') : T('緩釋', 'Slow release')), x.ppi && T('可能是腸溶', 'Likely enteric'), x.chem && !/抗腫瘤/.test((x.ha || [])[1] || '') && T('抗腫瘤藥', 'Antineoplastic'), x.rmp && T('風險管理計畫', 'Risk plan')].filter(Boolean);
}
/* the lines of the box: [tone, short name, text]. care: something to act on; note: good to know. ok: looked for and not there */
function rxNotes(r, f) {
  const { form, ing, atc, lv, rel, solid, chem, ha, ppi, rmp } = rxFacts(r, f), care = [], note = [], ok = [];
  if (lv && lv < 4) care.push([T(`第${'一二三'[lv - 1]}級管制`, `Schedule ${lv}`), T(`憑管制藥品專用處方箋調劑，領受人要憑身分證明簽名領受${lv < 3 ? '；專用處方箋調劑一次為限，不能開連續處方箋' : ''}。`, `Dispensed on the special controlled-drug prescription only; the person collecting it signs with proof of identity.${lv < 3 ? ' That prescription is filled once, and no refill prescription may be written.' : ''}`) + ' ' + rxA(rxLaw('L0030010', 10), '管制藥品管理條例第 10 條', 'Controlled Drugs Act, Art. 10')]);
  if (ha) care.push([T('高警訊類別', 'High-alert class'), T(`${ha[1]}。參考 ISMP 類別，以自己醫院的清單為準。`, `${ha[2][0].toUpperCase() + ha[2].slice(1)}. After the ISMP classes; your hospital’s own list counts.`)]);
  if (rel) care.push([rel === 'ec' ? T('腸溶', 'Enteric') : T('緩釋', 'Slow release'), rel === 'ec' ? T('到腸道才釋放。剝半、磨粉或管灌前，先看仿單。', 'Released in the intestine. Check the leaflet before it is split, crushed or given by tube.') : T('靠劑型慢慢釋放。剝半、磨粉或管灌前，先看仿單。', 'The form releases it slowly. Check the leaflet before it is split, crushed or given by tube.')]);
  if (ppi) care.push([T('可能是腸溶', 'Likely enteric'), T('名稱沒有寫，但這類成分怕胃酸，通常做成腸溶顆粒或腸溶膜衣。剝半、磨粉或管灌前，先看仿單。', 'The name does not say so, but acid destroys this kind of drug, so it usually comes as enteric granules or with an enteric coat. Check the leaflet before it is split, crushed or given by tube.')]);
  if (chem) care.push([T('抗腫瘤藥', 'Antineoplastic'), T('拆包、剝半或磨粉前，先看仿單和院內的處理規定。', 'Check the leaflet and your handling rules before it is repacked, split or crushed.')]);
  if (rmp) care.push([T('風險管理計畫', 'Risk plan'), T('食藥署要求執行風險管理計畫，使用前後有指定的衛教或監測。', 'The TFDA requires a risk management plan: set teaching or monitoring around its use.')]);
  if (r && r[N.ruleChapters]) {
    const cs = r[N.ruleChapters].split(',').filter(Boolean), pre = rulesD ? cs.some((c) => /事前審查/.test((rulesD.files || {})[ruleFile(r, c)] || '')) : false;
    (pre ? care : note).push([pre ? T('事前審查', 'Prior review') : T('給付規定', 'NHI rules'), `${pre ? T('規定內文提到事前審查，看清楚適用哪個適應症。', 'The rule text mentions prior review; see which indication it is for.') : T('有條件，', 'Under conditions: ')}<button type="button" class="lnk" data-tab="rules">${T(`看第 ${esc(cs.slice(0, 2).join('、'))} 章${cs.length > 2 ? ` 等 ${cs.length} 章` : ''}`, `Chapter ${esc(cs.slice(0, 2).join(', '))}${cs.length > 2 ? ` +${cs.length - 2}` : ''}`)}</button>`]);
  }
  if (solid && /錠/.test(form)) {
    const s = rxScore(f); if (s) note.push([T('刻痕', 'Score line'), s === 'none' ? T('外觀資料寫沒有刻痕。', 'The appearance record says there is none.') : T(`${s === 'cross' ? '十字刻痕' : '一條刻痕'}。能不能剝半，以仿單為準。`, `${s === 'cross' ? 'A cross' : 'One line'}. Whether it may be split is for the leaflet to say.`)]);
  }
  if (lv === 4) note.push([T('第四級管制', 'Schedule 4'), T('專用處方箋只規定用在第一到第三級。', 'The special prescription is required for schedules 1 to 3 only.')]);
  const al = r ? rxAlike(r) : []; if (al.length) care.push([T('名稱相近', 'Similar name'), T('只差一個字，成分不同：', 'One character apart, another ingredient: ') + al.map((x) => `<button type="button" class="lnk" data-go="${esc(x.r[N.code])}">${esc(x.c)}</button>（${esc(rxCap(baseName(x.r[N.ingredient])))}）`).join(T('、', ', '))]);
  // looked for, and nothing on record
  if (f && !lv) ok.push(T('不是管制藥', 'not a controlled drug'));
  if (solid && !rel && !ppi) ok.push(T('名稱和劑型沒有寫緩釋或腸溶', 'neither name nor form says slow-release or enteric'));
  if (r && !r[N.ruleChapters]) ok.push(T('沒有給付規定', 'no NHI rule'));
  if (f && alertIdx && !isShort(f)) { const rc = lastRecall(f), old = !rc || rc[0] < yearsAgo(2); ok.push(old ? T('沒有缺藥公告，近兩年沒有回收', 'no shortage notice, no recall in two years') + (rc ? T(`（<button type="button" class="lnk" data-rcold>${esc(rc[0].slice(0, 7))} 回收過</button>）`, ` (<button type="button" class="lnk" data-rcold>recalled in ${esc(rc[0].slice(0, 7))}</button>)`) : '') : T('沒有缺藥公告', 'no shortage notice')); }
  return { care, note, ok };
}
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-rcold]'), d = b && b.closest('.detail').querySelector('.rc-old'); if (!d) return; e.stopPropagation(); d.open = true; d.scrollIntoView({ block: 'center', behavior: motionOK() ? 'smooth' : 'auto' }); }, true);
const rxCap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
function rxBox(r, f) {
  if (!r && !f) return '';
  const n = rxNotes(r, f), li = (tone) => ([k, x]) => `<li class="${tone}"><b>${k}</b><span>${x}</span></li>`, c = n.care.length + n.note.length;
  // they arrive a moment later: the rules' text, last year's claims (for the names), the appearance record
  if (r && r[N.ruleChapters] && !rulesD && !rxBox.p) rxBox.p = TW.rules().then((d) => { rulesD = d; refreshShown(); }).catch(() => { rxBox.p = null; });
  return `<section class="bx rxb"><h3>${T('調劑重點', 'Before dispensing')}</h3>${c ? `<ul class="rxn">${n.care.map(li('care')).join('')}${n.note.map(li('note')).join('')}</ul>` : ''}${n.ok.length ? `<p class="rx-ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span>${rxCap(n.ok.join(T('、', ', ')))}${T('。', '.')}</span></p>` : ''}</section>`;
}
// under the name: what is in it, in which form, and what it looks like
function rxIdent(ing, form, f) {
  const l = looksOf(f)[0], C = {}; let look = '';
  if (l && extraD) { extraD.lookCols.forEach((c, i) => (C[c] = i)); const mk = [lkV(l, C.mark1), lkV(l, C.mark2)].filter(Boolean); look = [lkV(l, C.colour), lkV(l, C.shape), lkV(l, C.size) ? lkV(l, C.size) + ' mm' : '', /錠/.test(form) || !lkV(l, C.score) ? '' : /^無/.test(lkV(l, C.score)) ? T('無刻痕', 'no score line') : T(lkV(l, C.score) + '刻痕', 'scored')].filter(Boolean).map(esc).join('　') + (mk.length ? `　${T('標記', 'imprint')} <b>${mk.map(esc).join(' / ')}</b>` : ''); }
  return `<p class="d-ing"><b>${esc(ingTidy(ing))}</b>${form ? ` <span>${esc(fmN(form))}</span>` : ''}</p>${look ? `<p class="d-look">${look}</p>` : ''}`;
}

/* ---------- the medication card: what a drug is for, in plain words, and what people are often told about it ----------
   Purposes go by ATC class, never by the licence text, which lists every approved use (methotrexate: leukaemia, for a person who takes it for
   their joints). [codes, fill it in?, purposes]: 1 when one use covers nearly everyone, so the card may say it unasked; 0 when the class is
   used for several things, or for something a person may not want printed (cancer, HIV, psychiatry): then it is offered and somebody picks.
   The first line that fits counts, so the exceptions stand before their class. */
const RX_PU = { 腸胃絞痛: 'Stomach cramps', 減少胃酸: 'Less stomach acid', 中和胃酸: 'Antacid', 保護胃黏膜: 'Protects the stomach', 緩解胃痛: 'Stomach pain', 消脹氣: 'Bloating', '幫助腸胃蠕動、止吐': 'Helps the stomach empty, nausea', 止吐: 'Nausea', 幫助膽汁流動: 'Bile flow', 保護肝臟: 'Liver', 降血氨: 'Lowers blood ammonia',
  '口腔破洞、發炎': 'Mouth sores', 口腔或腸道黴菌感染: 'Thrush', 腸道感染: 'Bowel infection', 止瀉: 'Diarrhoea', 腸道發炎: 'Bowel inflammation', 調整腸道菌: 'Gut bacteria', 幫助消化: 'Digestion', 減重: 'Weight', '補充維生素 D': 'Vitamin D', 補充維生素: 'Vitamins', 補充鈣質: 'Calcium', 補充鉀: 'Potassium', 補充鋅: 'Zinc', 補充鎂: 'Magnesium', 補充鐵: 'Iron', 補充葉酸: 'Folic acid', '補充維生素 B12': 'Vitamin B12', 改善貧血: 'Anaemia',
  預防血栓: 'Prevents clots', 預防和治療血栓: 'Prevents and treats clots', 改善腿部血液循環: 'Circulation in the legs', 促進血液循環: 'Circulation', 止血: 'Bleeding', 肺動脈高壓: 'Pulmonary hypertension', 心臟衰竭: 'Heart failure', 心律不整: 'Heart rhythm', 心絞痛: 'Angina', 減慢心跳: 'Slows the heart rate', '利尿、消水腫': 'Water tablet, swelling', 保護腎臟: 'Protects the kidneys', 攝護腺肥大: 'Enlarged prostate', 預防腦血管痙攣: 'Prevents spasm of brain vessels', 痔瘡: 'Haemorrhoids', '消腫、散瘀血': 'Swelling and bruises', 靜脈循環: 'Veins', 預防偏頭痛: 'Prevents migraine', 手抖: 'Tremor',
  皮膚黴菌感染: 'Fungal skin infection', '皮膚、指甲黴菌感染': 'Fungal skin or nail infection', 滋潤皮膚: 'Dry skin', 幫助傷口癒合: 'Wound healing', 止癢: 'Itching', 乾癬: 'Psoriasis', 皮膚細菌感染: 'Skin infection', 皰疹: 'Herpes', '皮膚發炎、癢': 'Skin inflammation, itching', 皮膚消毒: 'Antiseptic', 青春痘: 'Acne', 異位性皮膚炎: 'Eczema', 生髮: 'Hair growth', 陰道感染: 'Vaginal infection', 降低泌乳激素: 'Lowers prolactin', 幫助子宮收縮: 'Womb contraction', 避孕: 'Contraception', 調整月經: 'Periods', 補充雌激素: 'Oestrogen', 補充黃體素: 'Progestogen', 更年期症狀: 'Menopause', 幫助排卵: 'Ovulation', 補充男性荷爾蒙: 'Testosterone',
  預防尿路結石: 'Prevents kidney stones', 膀胱過動: 'Overactive bladder', 緩解排尿疼痛: 'Painful urination', 勃起功能障礙: 'Erections', 幫助排尿: 'Passing urine', 夜尿: 'Bed-wetting, night urine', 尿崩症: 'Diabetes insipidus', 減輕發炎或過敏: 'Inflammation or allergy', 補充甲狀腺素: 'Thyroid hormone', 甲狀腺亢進: 'Overactive thyroid', 副甲狀腺亢進: 'Overactive parathyroid', 細菌或寄生蟲感染: 'Bacteria or parasites', 結核病: 'Tuberculosis', 預防結核病發病: 'Prevents tuberculosis', 矯正低血鈉: 'Low sodium', 黴菌感染: 'Fungal infection', 抗病毒: 'Antiviral', 流感: 'Influenza', '抗病毒（B 型肝炎）': 'Antiviral (hepatitis B)', '抗病毒（C 型肝炎）': 'Antiviral (hepatitis C)',
  抗腫瘤: 'Cancer treatment', 荷爾蒙治療: 'Hormone treatment', 類風濕性關節炎: 'Rheumatoid arthritis', 免疫疾病: 'Immune disease', 預防器官排斥: 'Prevents rejection', 增加白血球: 'White blood cells', 增加食慾: 'Appetite', 瘧疾: 'Malaria', 消炎止痛: 'Pain and inflammation', 退燒止痛: 'Fever and pain', 外用消炎止痛: 'Pain, used on the skin', 放鬆肌肉: 'Relaxes muscles', 消腫: 'Swelling', 骨質疏鬆: 'Osteoporosis', 癌症骨轉移: 'Cancer in the bones', 神經痛: 'Nerve pain', 癲癇: 'Epilepsy', 穩定情緒: 'Steadies mood', 偏頭痛: 'Migraine', 巴金森症: 'Parkinson’s disease', '藥物引起的手抖、僵硬': 'Shaking or stiffness from other drugs', 腿部不寧: 'Restless legs', 精神症狀: 'Psychiatric symptoms', 緩解焦慮: 'Anxiety', 改善情緒: 'Mood', 提升專注力: 'Attention', 嗜睡症: 'Narcolepsy', 記憶力退化: 'Memory', 改善腦部功能: 'Brain function', '頭暈、眩暈': 'Dizziness', '止暈、暈車': 'Travel sickness, dizziness', 戒菸: 'Stopping smoking', 戒酒: 'Stopping alcohol', 驅蟲: 'Worms',
  '鼻過敏、鼻塞': 'Hay fever, blocked nose', 鼻塞: 'Blocked nose', 喉嚨痛: 'Sore throat', '打開氣管、幫助呼吸': 'Opens the airways', 控制氣喘: 'Controls asthma', 化痰: 'Loosens phlegm', 止咳: 'Cough', 止咳化痰: 'Cough and phlegm', 感冒症狀: 'Cold symptoms', 眼睛感染: 'Eye infection', 眼睛發炎: 'Eye inflammation', '眼睛發炎、感染': 'Eye inflammation and infection', '降眼壓（青光眼）': 'Eye pressure (glaucoma)', 控制近視: 'Slows short sight', 散瞳: 'Widens the pupil', '眼睛過敏、癢': 'Itchy eyes', '滋潤眼睛、乾眼': 'Dry eyes', '耳朵感染、發炎': 'Ear infection', 排除過多的鐵: 'Removes iron', 降血鉀: 'Lowers potassium', 降血磷: 'Lowers phosphate' };
const RX_FOR = [
  [/^A01AC/, 1, '口腔破洞、發炎'], [/^A02AA0[24]|^A06AD02/, 0, '便秘', '中和胃酸'], [/^A02A/, 1, '中和胃酸'], [/^A02B[ACD]/, 1, '減少胃酸'], [/^A02BB/, 0, '保護胃黏膜'], [/^A02BX02/, 1, '保護胃黏膜'], [/^A02X/, 1, '緩解胃痛'], [/^A03AX13/, 1, '消脹氣'], [/^A03BA01/, 0, '腸胃絞痛'], [/^A03[ABCD]/, 1, '腸胃絞痛'], [/^A03FA/, 1, '幫助腸胃蠕動、止吐'], [/^A04/, 1, '止吐'],
  [/^A05AA/, 1, '幫助膽汁流動'], [/^A05BA/, 1, '保護肝臟'], [/^A06AD1[12]/, 0, '便秘', '降血氨'], [/^A06/, 1, '便秘'], [/^A07AA02/, 1, '口腔或腸道黴菌感染'], [/^A07A/, 1, '腸道感染'], [/^A07[BD]/, 1, '止瀉'], [/^A07EC01/, 0, '腸道發炎', '類風濕性關節炎'], [/^A07E/, 1, '腸道發炎'], [/^A07FA/, 1, '調整腸道菌'], [/^A08/, 0, '減重'], [/^A09/, 1, '幫助消化'],
  [/^A10BK/, 0, '降血糖', '心臟衰竭', '保護腎臟'], [/^A10BJ/, 0, '降血糖', '減重'], [/^A10/, 1, '降血糖'], [/^A11CC/, 1, '補充維生素 D'], [/^A11/, 1, '補充維生素'], [/^A12A/, 1, '補充鈣質'], [/^A12B/, 1, '補充鉀'], [/^A12CB/, 1, '補充鋅'], [/^A12CC/, 0, '補充鎂', '便秘'],
  [/^B01AC(11|21|27)/, 1, '肺動脈高壓'], [/^B01AC23/, 1, '改善腿部血液循環'], [/^B01AC/, 1, '預防血栓'], [/^B01A[ABEF]|^B01AX05/, 1, '預防和治療血栓'], [/^B02/, 1, '止血'], [/^B03A/, 1, '補充鐵'], [/^B03BA/, 1, '補充維生素 B12'], [/^B03BB/, 1, '補充葉酸'], [/^B03X/, 1, '改善貧血'],
  [/^C01AA/, 0, '心臟衰竭', '心律不整'], [/^C01B/, 1, '心律不整'], [/^C01D/, 1, '心絞痛'], [/^C01EB17/, 0, '減慢心跳', '心臟衰竭', '心絞痛'], [/^C02CA/, 0, '降血壓', '攝護腺肥大'], [/^C02KX/, 1, '肺動脈高壓'], [/^C02DC/, 0, '降血壓', '生髮'], [/^C02/, 1, '降血壓'], [/^C03BA11/, 1, '降血壓'], [/^C03CA/, 1, '利尿、消水腫'], [/^C03DA/, 0, '利尿、消水腫', '心臟衰竭', '降血壓'], [/^C03XA/, 0, '矯正低血鈉', '保護腎臟'], [/^C03/, 0, '降血壓', '利尿、消水腫'], [/^C04/, 1, '促進血液循環'], [/^C05A/, 1, '痔瘡'], [/^C05B/, 1, '消腫、散瘀血'], [/^C05C/, 1, '靜脈循環'],
  [/^C07AA05/, 0, '降血壓', '心律不整', '預防偏頭痛', '手抖'], [/^C07/, 0, '降血壓', '心律不整', '心絞痛', '心臟衰竭'], [/^C08CA06/, 1, '預防腦血管痙攣'], [/^C08C/, 1, '降血壓', '心絞痛'], [/^C08/, 0, '降血壓', '心絞痛', '心律不整'], [/^C09DX04/, 1, '心臟衰竭', '降血壓'], [/^C09/, 1, '降血壓', '心臟衰竭', '保護腎臟'], [/^C10/, 1, '降血脂'],
  [/^D01B/, 1, '皮膚、指甲黴菌感染'], [/^D01/, 1, '皮膚黴菌感染'], [/^D02/, 1, '滋潤皮膚'], [/^D03/, 1, '幫助傷口癒合'], [/^D04/, 1, '止癢'], [/^D05/, 1, '乾癬'], [/^D06BB0[36]/, 1, '皰疹'], [/^D06B[BX]/, 0], [/^D06/, 1, '皮膚細菌感染'], [/^D07/, 1, '皮膚發炎、癢'], [/^D08/, 1, '皮膚消毒'], [/^D10/, 1, '青春痘'], [/^D11AH/, 1, '異位性皮膚炎'], [/^D11AX01/, 1, '生髮'],
  [/^G01/, 1, '陰道感染'], [/^G02CB/, 0, '降低泌乳激素', '巴金森症'], [/^G02AB/, 1, '幫助子宮收縮'], [/^G03A/, 0, '避孕', '調整月經'], [/^G03B/, 0, '補充男性荷爾蒙'], [/^G03C/, 0, '補充雌激素', '更年期症狀'], [/^G03D/, 0, '調整月經', '補充黃體素'], [/^G03F/, 0, '更年期症狀', '調整月經'], [/^G03GB/, 0, '幫助排卵'], [/^G04BC/, 1, '預防尿路結石'], [/^G04BD/, 1, '膀胱過動'], [/^G04BE/, 0, '勃起功能障礙', '攝護腺肥大', '肺動脈高壓'], [/^G04BX06/, 1, '緩解排尿疼痛'], [/^G04CA03/, 0, '攝護腺肥大', '降血壓'], [/^G04C/, 1, '攝護腺肥大'],
  [/^H01BA02/, 0, '夜尿', '尿崩症'], [/^H02/, 1, '減輕發炎或過敏'], [/^H03A/, 1, '補充甲狀腺素'], [/^H03B/, 1, '甲狀腺亢進'], [/^H05BX/, 1, '副甲狀腺亢進'], [/^J01XD|^P01AB/, 1, '細菌或寄生蟲感染'], [/^J01/, 1, '抗生素'], [/^J02/, 1, '黴菌感染'], [/^J04A/, 0, '結核病', '預防結核病發病', '抗生素'], [/^J05AH/, 1, '流感'], [/^J05AF(08|1[01])/, 0, '抗病毒（B 型肝炎）', '抗病毒'], [/^J05AP/, 0, '抗病毒（C 型肝炎）', '抗病毒'], [/^J05AB/, 1, '抗病毒'], [/^J05/, 0, '抗病毒', '抗病毒（B 型肝炎）'],
  [/^L04AX03|^L01BA01/, 0, '類風濕性關節炎', '乾癬', '免疫疾病', '抗腫瘤'], [/^L02AB/, 0, '增加食慾', '荷爾蒙治療'], [/^L02/, 0, '荷爾蒙治療', '抗腫瘤'], [/^L03AA/, 1, '增加白血球'], [/^L04AD|^L04AA06|^L04AX01/, 0, '預防器官排斥', '免疫疾病'], [/^L04/, 0, '免疫疾病', '類風濕性關節炎', '乾癬', '腸道發炎'], [/^L/, 0, '抗腫瘤'],
  [/^M01AE01/, 1, '消炎止痛', '退燒'], [/^M01/, 1, '消炎止痛'], [/^M02/, 1, '外用消炎止痛'], [/^M03B/, 1, '放鬆肌肉'], [/^M04/, 1, '痛風'], [/^M05B(A08|X04)/, 0, '骨質疏鬆', '癌症骨轉移'], [/^M05B[AB]|^M05BX0[36]/, 1, '骨質疏鬆'], [/^M09AB/, 1, '消腫'],
  [/^N02BF/, 0, '神經痛', '癲癇'], [/^N02B[AE]/, 1, '退燒止痛', '止痛', '退燒'], [/^N02C/, 1, '偏頭痛'], [/^N02/, 1, '止痛'], [/^N03AF01/, 0, '癲癇', '神經痛', '穩定情緒'], [/^N03AG/, 0, '癲癇', '穩定情緒', '預防偏頭痛'], [/^N03AX09/, 0, '癲癇', '穩定情緒'], [/^N03AX11/, 0, '癲癇', '預防偏頭痛'], [/^N03AX1[26]/, 0, '神經痛', '癲癇'], [/^N03AE/, 0, '癲癇', '緩解焦慮', '助眠'], [/^N03AF02/, 0, '癲癇', '神經痛', '穩定情緒'], [/^N03/, 0, '癲癇'],
  [/^N04A/, 0, '巴金森症', '藥物引起的手抖、僵硬'], [/^N04BB/, 0, '巴金森症', '流感'], [/^N04BC/, 0, '巴金森症', '腿部不寧'], [/^N04/, 1, '巴金森症'], [/^N05AB04/, 0, '止吐', '頭暈、眩暈', '精神症狀'], [/^N05A/, 0, '穩定情緒', '精神症狀', '助眠'], [/^N05B/, 0, '緩解焦慮', '助眠', '放鬆肌肉'], [/^N05C/, 1, '助眠'], [/^N06A/, 0, '改善情緒', '緩解焦慮', '神經痛', '助眠'], [/^N06BA/, 0, '提升專注力', '嗜睡症'], [/^N06BX/, 0, '改善腦部功能'], [/^N06DX02/, 1, '促進血液循環'], [/^N06D/, 0, '記憶力退化'],
  [/^N07AB/, 1, '幫助排尿'], [/^N07BA/, 1, '戒菸'], [/^N07BB/, 0, '戒酒'], [/^N07CA03/, 0, '預防偏頭痛', '頭暈、眩暈'], [/^N07CA/, 1, '頭暈、眩暈'], [/^P01BA02/, 0, '免疫疾病', '類風濕性關節炎', '瘧疾'], [/^P01B/, 0, '瘧疾'], [/^P02/, 1, '驅蟲'],
  [/^R01A[CD]/, 1, '鼻過敏、鼻塞'], [/^R01/, 1, '鼻塞'], [/^R02/, 1, '喉嚨痛'], [/^R03BA|^R03DX/, 1, '控制氣喘'], [/^R03DC/, 0, '控制氣喘', '鼻過敏、鼻塞'], [/^R03/, 1, '打開氣管、幫助呼吸'], [/^R05C/, 1, '化痰'], [/^R05D/, 1, '止咳'], [/^R05F/, 1, '止咳化痰'], [/^R05X/, 1, '感冒症狀'], [/^R06AA(11|52)|^R06AE05/, 1, '止暈、暈車'], [/^R06AA02|^R06AD02/, 0, '過敏', '止暈、暈車', '助眠'], [/^R06AX02/, 0, '過敏', '增加食慾'], [/^R06/, 1, '過敏'],
  [/^S01EC01/, 0, '降眼壓（青光眼）', '利尿、消水腫'], [/^S01A/, 1, '眼睛感染'], [/^S01B/, 1, '眼睛發炎'], [/^S01C/, 1, '眼睛發炎、感染'], [/^S01E/, 1, '降眼壓（青光眼）'], [/^S01F/, 0, '控制近視', '散瞳'], [/^S01G/, 1, '眼睛過敏、癢'], [/^S01XA(18|20)/, 1, '滋潤眼睛、乾眼'], [/^S0[23]/, 1, '耳朵感染、發炎'], [/^V03AC/, 1, '排除過多的鐵'], [/^V03AE01/, 1, '降血鉀'], [/^V03AE/, 1, '降血磷'],
];
// { auto: the purpose the card may fill in, or '', opts: the ones to offer }
function rxFor(atc) { const x = RX_FOR.find((a) => a[0].test(String(atc || ''))); return x ? { auto: x[1] ? x[2] : '', opts: x.slice(2) } : { auto: '', opts: [] }; }
/* Things people are often told, offered as buttons in the editor beside the drugs they belong to. Nothing here is printed until somebody presses
   it. [codes, zh, en] */
const RX_TELL = [
  [/^N05|^N06A|^N03|^N02A|^N02BF|^M03B|^R06A[ABDE]|^R06AX02|^R05DA04|^N07CA/, '可能想睡或頭暈，先不要開車', 'May cause drowsiness; do not drive'], [/^N05|^N03|^N02A|^N02BF|^N02BE|^J01XD01|^P01AB|^M03B|^A10BA/, '不要喝酒', 'No alcohol'],
  [/^C08CA0[25]|^C08D|^C10AA0[15]|^C10B[AX]0[2-9]|^L04AD/, '不要配葡萄柚或柚子', 'No grapefruit or pomelo'], [/^C02|^C03|^C07|^C08|^C09|^C01DA|^G04CA|^G04BE/, '起身慢一點，避免頭暈跌倒', 'Stand up slowly to avoid a fall'], [/^A10A|^A10BB|^A10BX0[238]|^A10BD(0[1246])/, '注意低血糖，隨身帶糖', 'Watch for low blood sugar; carry sugar'],
  [/^J01(?!XD)|^J02|^J04/, '照天數吃完，不要自己停', 'Finish the course'], [/^H02|^C07|^N03|^N06A|^L04|^B01A|^C01B|^H03/, '不要自己停藥', 'Do not stop it on your own'], [/^B01A|^M01A/, '黑便或流血不止要就醫', 'Get help for black stools or bleeding that does not stop'], [/^B01A/, '看牙或開刀前告訴醫師', 'Tell the dentist or surgeon'],
  [/^R03BA|^R03AK|^R03AL(0[89]|1[0-2])/, '用完要漱口', 'Rinse your mouth after use'], [/^M05BA|^M05BB/, '配一大杯水，30 分鐘內不要躺下', 'With a full glass of water; stay upright for 30 minutes'], [/^J01AA|^J01MA|^M05BA|^M05BB|^H03AA/, '和牛奶、鈣片、制酸劑隔開吃', 'Keep apart from milk, calcium and antacids'], [/^J01AA|^J01MA|^D10AD|^C01BD01|^C03AA|^D05/, '避免曬太陽', 'Stay out of strong sun'], [/^M04A|^J01E|^A10BK|^A06AD/, '多喝水', 'Drink plenty of water'],
  [/^C10AA|^C10B|^C10AB/, '肌肉痠痛無力要告訴醫師', 'Tell your doctor about muscle pain or weakness'], [/^S01/, '開封當天記下日期，過了說明寫的期限就丟掉', 'Write down the day you open it and discard it in time'], [/^M01A|^B01AC06|^H02AB|^A10BA/, '飯後吃比較不傷胃', 'Easier on the stomach after food'],
];
const rxTell = (atc) => RX_TELL.filter((a) => a[0].test(String(atc || ''))).map((a) => T(a[1], a[2]));
// methotrexate by mouth is, for nearly everyone, once a week; taken every day by mistake it can kill
const rxWeekly = (r) => /^L04AX03|^L01BA01/.test(r[N.atc] || '') && rxFacts(r, null).oral;
// what one dose holds, for a drug of one ingredient whose strength is per tablet, capsule or pack (or per mL, given in mL): { v, u } or null
function rxMg(r, qty, unit) {
  const s = rxStr(r[N.ingredient]); if (!s || !/^(mg|mcg|g)$/.test(s.u) || !(qty > 0) || !rxFacts(r, null).oral) return null;
  if (unit === 'mL' ? s.per !== 'mL' : s.per || !/^[顆粒包]$/.test(unit)) return null;
  return { v: s.v * qty, u: s.u };
}

/* ---------- the same ingredient, strength and form from other makers ----------
   Article 26 of the NHI medical care regulations lets a pharmacist give another maker's product of the same ingredient, form and strength at the
   same price or less when the prescription does not say otherwise, and the patient is told. The price group is a little wider (tablets and
   capsules share one), so a different form stands apart. */
function rxSame(r) {
  const own = licOf(r), foil = TW.isFoil(r[N.code]), fam = rxFamR(r).k, by = new Map(), yi = usageD ? usageD.years.reduce((a, y, i) => (y.partial ? a : i), -1) : -1;
  const used = (x) => (yi >= 0 && ((usageD.q[x[N.code]] || [])[yi] || [])[0]) || 0;
  (kinIdx().group.get(r[N.group]) || []).forEach((x) => {
    const g = licOf(x), k = g ? g[F.licence] : x[N.code]; if (x === r || (own && g === own)) return;
    const h = by.get(k), o = { r: x, f: g, n: used(x) }; if (!h) { by.set(k, o); return; }
    // one line per licence, in this drug's own kind of pack when it has one
    const keep = TW.isFoil(x[N.code]) === foil && TW.isFoil(h.r[N.code]) !== foil ? o : h; keep.n = h.n + o.n; by.set(k, keep);
  });
  const all = [...by.values()].sort((a, b) => b.n - a.n || a.r[N.price] - b.r[N.price]), same = all.filter((x) => rxFamR(x.r).k === fam), p = r[N.price];
  return { all, le: p > 0 ? same.filter((x) => x.r[N.price] <= p) : same, gt: p > 0 ? same.filter((x) => x.r[N.price] > p) : [], other: all.filter((x) => !same.includes(x)), yi };
}
const rxSameN = (r) => (r[N.group] ? rxSame(r).all.length : 0);
function rxSameLi(x, r) {
  const y = x.r, d = r[N.price] > 0 ? +(y[N.price] - r[N.price]).toFixed(2) : 0;
  return `<li><button type="button" data-go="${esc(y[N.code])}">${thumbHTML(y)}<span class="sn">${nmHTML(y[N.zh], y[N.en], esc)}${sizeOf(y) === sizeOf(r) ? '' : sizeTag(y)}${TW.isFoil(y[N.code]) === TW.isFoil(r[N.code]) ? '' : pkgTag(y) || `<span class="tag">${T('一般包裝', 'Standard pack')}</span>`}${alertTags(x.f)}</span><span class="sm">${clsDot(y[N.class])}${y[N.form] === r[N.form] ? '' : `<span>${esc(fmN(y[N.form]))}</span>`}${x.n ? `<span>${T('用量', 'claims')} <span class="n">${fmtN(x.n)}</span></span>` : ''}</span><span class="sp">$${fmtP(y[N.price])}${d ? `<small class="${d < 0 ? 'lo' : ''}">${d < 0 ? '−' : '+'}$${fmtP(Math.abs(d))}</small>` : ''}</span></button></li>`;
}
function rxSameTab(r) {
  const s = rxSame(r), list = (a, n) => `<ul class="same rxs">${a.slice(0, n).map((x) => rxSameLi(x, r)).join('')}</ul>${a.length > n ? `<details class="kd2"><summary>${T(`再看 ${a.length - n} 種`, `${a.length - n} more`)}</summary><ul class="same rxs">${a.slice(n).map((x) => rxSameLi(x, r)).join('')}</ul></details>` : ''}`;
  const paid = r[N.price] > 0, law = rxA(rxLaw('L0060009', 26), '醫療辦法第 26 條', 'Art. 26'), cnt = (a, more = '') => ` <small>${T(`${mnum(a.length)} 種`, mnum(a.length))}${more}</small>`;
  let h = '';
  if (!s.all.length) h += bx(T('同成分、同含量、同劑型', 'Same ingredient, strength and form'), '', T('給付中的只有這一項', 'This is the only one reimbursed'));
  else {
    h += bx((paid ? T('同成分、同含量、同劑型，價格相同或較低', 'Same ingredient, strength and form, at this price or less') : T('同成分、同含量、同劑型，給付中的', 'Same ingredient, strength and form, reimbursed')) + (s.le.length ? cnt(s.le) : ''), (s.le.length ? list(s.le, 6) : `<p class="hint">${T('沒有價格相同或較低的。', 'None at this price or less.')}</p>`)
      + `<p class="note">${T(`處方沒有註明不可替代時，藥師可以換成這些，並告知病人（${law}）。沒有缺藥公告不代表有貨，能不能換由藥師判斷。`, `When the prescription does not forbid it, a pharmacist may give one of these instead and tells the patient (${law}). No shortage notice does not mean it is in stock, and the pharmacist decides.`)}</p>`);
    if (s.gt.length) h += bx(T('同上，價格較高', 'The same, dearer') + cnt(s.gt, T('，替代要先聯絡醫師', '; the prescriber has to be asked')), list(s.gt, 3));
    if (s.other.length) h += bx(T('同一個價格分組，劑型不同', 'Same price group, another form') + cnt(s.other), list(s.other, 3));
  }
  return h + (r[N.group] ? groupBars(r) : '') + rxOthers(r);
}
// the other strengths and forms of the same ingredient: one button each
function rxOthers(r) {
  const key = ingKey(r[N.ingredient], '+'), gs = new Map(); if (!key) return '';
  nhiD.rows.forEach((x) => { if (!(x[N.price] > 0) || !x[N.group] || x[N.group] === r[N.group] || ingKey(x[N.ingredient], '+') !== key) return; const a = gs.get(x[N.group]); if (a) a.push(x); else gs.set(x[N.group], [x]); });
  const all = `<div class="acts"><button type="button" data-act="ing">${T('成分全貌', 'Ingredient overview')}</button></div>`;
  if (!gs.size) return all;
  const l = [...gs.entries()].map(([g, a]) => { const s = rxStr(a[0][N.ingredient]), ps = a.map((x) => x[N.price]); return { g, n: a.length, lo: Math.min(...ps), hi: Math.max(...ps), t: s ? s.text : ingTidy(g.split(',').pop().trim()), fam: rxFamR(a[0]), v: s ? s.v : 0 }; }).sort((a, b) => (a.fam.k < b.fam.k ? -1 : a.fam.k > b.fam.k ? 1 : a.v - b.v));
  return bx(T('同成分的其他含量與劑型', 'Other strengths and forms'), `<div class="rxo">${l.slice(0, 16).map((x) => `<button type="button" data-chipgroup="${esc(x.g)}"><b>${esc(x.t)}</b><span>${T(x.fam.zh, x.fam.en)}</span><span class="n">${T(`${x.n} 項`, `${x.n}`)}　$${fmtP(x.lo)}${x.hi > x.lo ? '–' + fmtP(x.hi) : ''}</span></button>`).join('')}</div>${all}`);
}

/* ---------- from the dose to what is counted out ----------
   Arithmetic on what the reader enters. No dose is suggested. The last entries are kept per substance, the body weight is not. */
let rxKg = '';
const RX_MASS = { g: 1000, mg: 1, mcg: 0.001 };
const rxCalcId = (r) => 'c:' + (r[N.atc] || r[N.code]);
function rxCalcKind(r) {
  const s = rxOne(r) ? rxStr(r[N.ingredient]) : null; if (!s || s.u === '%' || /外用|乳膏|軟膏|凝膠|貼|膠布|眼|耳|鼻|吸入|洗/.test(r[N.form])) return null;
  if (s.per && s.per !== 'mL') return null;
  const c = costKind(r), size = String(r[N.strength] || '').match(/^\s*([\d.]+)\s*ML\b/i);
  return { s, liq: s.per === 'mL', ml: size ? parseFloat(size[1]) : 0, w: c && c.w ? c.w : /注射|輸注/.test(r[N.form]) ? CU.inj : CU.one };
}
const rxCosts = (r) => { const k = rxCalcKind(r), c = r[N.price] > 0 ? costKind(r) : null; return !!k && !k.liq && !!c && c.k === 'day'; };
function rxCalcHTML(r) {
  const k = rxCalcKind(r);
  if (!k) return '';
  const e = { d: String(k.s.v), u: k.s.u, by: '', n: '1', days: '28', ...((S.calc || {})[rxCalcId(r)] || {}) }; if (k.s.u in RX_MASS ? !(e.u in RX_MASS) : e.u !== k.s.u) { e.u = k.s.u; e.d = String(k.s.v); }
  const num = (key, v, lab, max = 99999) => `<input type="number" data-rc="${key}" min="0" max="${max}" step="any" inputmode="decimal" value="${esc(v)}" aria-label="${lab}">`;
  const unit = e.u in RX_MASS ? `<select data-rc="u" aria-label="${T('劑量單位', 'Dose unit')}">${Object.keys(RX_MASS).map((u) => `<option${u === e.u ? ' selected' : ''}>${u}</option>`).join('')}</select>` : `<b>${esc(e.u)}</b>`;
  return `<section class="bx rxc" data-calc="${esc(r[N.code])}"><h3>${T('劑量換算', 'From dose to quantity')} <small>${esc(k.s.text)}</small></h3>
    <div class="seg2" role="group" aria-label="${T('劑量怎麼填', 'How the dose is given')}">${[['', '每次劑量', 'Per dose'], ['kg', '每公斤每次', 'Per kg, per dose'], ['kgd', '每公斤每天', 'Per kg, per day']].map(([v, zh, en]) => `<button type="button" data-rcby="${v}" aria-pressed="${e.by === v}">${T(zh, en)}</button>`).join('')}</div>
    <div class="cost-in"><label>${e.by === 'kgd' ? T('每公斤每天', 'Per kg a day') : e.by ? T('每公斤每次', 'Per kg a dose') : T('每次', 'Each dose')} ${num('d', e.d, T('劑量', 'Dose'))}</label>${unit}${e.by ? `<label>× ${T('體重', 'weight')} ${num('kg', rxKg, T('體重（公斤）', 'Weight in kg'), 400)} kg</label>` : ''}<label>${T('一天', 'Times a day')} ${num('n', e.n, T('一天幾次', 'Times a day'), 24)} ${T('次', '')}</label><label>× ${num('days', e.days, T('天數', 'Days'), 365)} ${T('天', 'days')}</label></div>
    <div data-rcout aria-live="polite">${rxCalcOut(r, k, e)}</div></section>`;
}
function rxCalcOut(r, k, e) {
  const d = parseFloat(e.d), n = parseFloat(e.n), days = parseFloat(e.days), kg = parseFloat(rxKg), f = licOf(r), say = [];
  if (!(d > 0) || (e.by && !(kg > 0)) || !(n > 0)) return `<p class="cost-sum">${e.by && !(kg > 0) ? T('填入體重，就會算出每次的量。', 'Enter the weight to see each dose.') : T('填入劑量和次數，就會算出數量。', 'Enter the dose and how often to see the quantity.')}</p>`;
  const dose = (e.by === 'kg' ? d * kg : e.by === 'kgd' ? (d * kg) / n : d) * (e.u in RX_MASS ? RX_MASS[e.u] : 1), base = k.s.v * (k.s.u in RX_MASS ? RX_MASS[k.s.u] : 1), q = dose / base, each = (x) => `<b>${rxN(x, 2)}</b> ${k.liq ? 'mL' : T(k.w[0], x === 1 ? k.w[1] : k.w[2])}`;
  const shown1 = e.u in RX_MASS ? (dose >= 1000 && e.u === 'g' ? rxN(dose / 1000, 3) + ' g' : dose < 1 ? rxN(dose * 1000, 1) + ' mcg' : rxN(dose, 2) + ' mg') : `${rxN(dose, 2)} ${e.u}`;
  const tot = q * n * (days > 0 ? days : 0);
  let main = T(`每次 ${each(q)}${e.by ? `（${shown1}）` : ''}，一天 ${each(q * n)}${tot ? `，${rxN(days, 0)} 天共 ${each(tot)}` : ''}`, `${each(q)} a dose${e.by ? ` (${shown1})` : ''}, ${each(q * n)} a day${tot ? `, ${each(tot)} in ${rxN(days, 0)} days` : ''}`);
  if (k.liq && k.ml > 0) { const inj = /注射|輸注/.test(r[N.form]), box = T(k.w[0], k.w[2]), one = inj ? Math.ceil(q / k.ml - 1e-9) : 0; main += inj ? T(`。每次要開 <b>${one}</b> ${box}（每${k.w[0]} ${rxN(k.ml)} mL）`, `. Each dose takes <b>${one}</b> ${box} of ${rxN(k.ml)} mL`) : tot ? T(`，${rxN(k.ml)} mL 的要 <b>${Math.ceil(tot / k.ml - 1e-9)}</b> ${box}`, `, <b>${Math.ceil(tot / k.ml - 1e-9)}</b> ${box} of ${rxN(k.ml)} mL`) : ''; }
  if (!k.liq && /[顆片包]/.test(k.w[0])) {
    const whole = Math.abs(q - Math.round(q)) < 1e-6, half = !whole && Math.abs(q * 2 - Math.round(q * 2)) < 1e-6, rel = rxRel(r[N.form], r[N.zh] + ' ' + r[N.en]);
    if (!whole) {
      if (rel) say.push(T(`這是${rel === 'ec' ? '腸溶' : '緩釋'}劑型，不是整顆時先看仿單。`, `This is ${rel === 'ec' ? 'an enteric' : 'a slow-release'} form: check the leaflet before giving part of one.`));
      else if (/膠囊/.test(r[N.form])) say.push(T('膠囊不是整顆時，看看有沒有別的含量。', 'Part of a capsule: see whether another strength fits.'));
      else if (half && rxScore(f) === 'none') say.push(T('外觀資料寫沒有刻痕，剝半前先看仿單。', 'The appearance record shows no score line; check the leaflet before splitting.'));
      else if (!half) say.push(T('不是整顆也不是半顆。', 'Neither a whole one nor a half.'));
      // another strength of the same ingredient and kind of form that comes out whole
      const key = ingKey(r[N.ingredient], '+'), fam = rxFamR(r).k, fit = new Map();
      nhiD.rows.forEach((x) => { if (!(x[N.price] > 0) || x[N.group] === r[N.group] || !rxOne(x) || ingKey(x[N.ingredient], '+') !== key || rxFamR(x).k !== fam) return; const s = rxStr(x[N.ingredient]); if (!s || s.per || !(s.u in RX_MASS) || !(k.s.u in RX_MASS)) return; const c = dose / (s.v * RX_MASS[s.u]); if (c >= 1 && c <= 4 && Math.abs(c - Math.round(c)) < 1e-6 && !fit.has(s.text)) fit.set(s.text, [Math.round(c), x[N.group]]); });
      [...fit].slice(0, 3).forEach(([t, [c, g]]) => say.push(`<button type="button" class="lnk" data-chipgroup="${esc(g)}">${T(`${esc(t)} 的剛好 ${c} ${k.w[0]}`, `${esc(t)}: exactly ${c}`)}</button>`));
    }
  }
  const c = tot && rxCosts(r) ? costSay(r, tot, rxN(days, 0)) : null;
  return `<p class="cost-sum">${main}</p>${say.length ? `<p class="rc-say">${say.join(' ')}</p>` : ''}${c ? `<p class="cost-sum">${c.say}</p>${c.more}` : ''}<p class="note">${T('只換算你填的數字，不提供建議劑量。', 'Only converts what you enter; no dose is suggested.')}${c ? T('費用是支付價乘數量，不含藥事服務費、診察費與部分負擔。', ' The cost is the NHI price times the quantity, without dispensing or consultation fees and co-payment.') : ''}</p>`;
}
function rxCalcSet(box, key, v) {
  const r = nhiD.byCode.get(box.dataset.calc); if (!r) return; const id = rxCalcId(r), k = rxCalcKind(r); if (!k) return;
  if (key === 'kg') rxKg = v.slice(0, 5);
  else { const all = { ...(S.calc || {}) }, was = { d: String(k.s.v), u: k.s.u, by: '', n: '1', days: '28', ...(all[id] || {}) }; delete all[id]; all[id] = { ...was, [key]: v.slice(0, 8) }; S.calc = Object.fromEntries(Object.entries(all).slice(-40)); save(); }
  if (key === 'by') { const t = document.createElement('div'); t.innerHTML = rxCalcHTML(r); box.replaceWith(t.firstElementChild); return; }
  box.querySelector('[data-rcout]').innerHTML = rxCalcOut(r, k, S.calc && S.calc[id] ? S.calc[id] : { d: String(k.s.v), u: k.s.u, by: '', n: '1', days: '28' });
}

/* ---------- a search for one ingredient: first the strength and the form ---------- */
let rxSel = { q: '', k: '' }, rxAll = false;
const rxQ = () => TW.fold(Qfix || Q);
const rxBase = (r) => (mcIngKeys(r[N.ingredient])[0] || '').toLowerCase();
function rxPick(rows) {
  if (!tokens().length || S.byGroup || rows.length < 6 || chips.some((c) => c.k === 'group')) return null;
  const cnt = new Map(); rows.forEach((r) => { if (rxOne(r)) { const k = rxBase(r); if (k) cnt.set(k, (cnt.get(k) || 0) + 1); } });
  let key = '', n = 0; const q = rxQ(); cnt.forEach((v, k) => { if (q.split(/[^a-z]+/).includes(k)) v += 1e6; if (v > n) { n = v; key = k; } });   // the one that was typed, else the most common
  if (!key) return null;
  const has = (r) => mcIngKeys(r[N.ingredient]).includes(key.toUpperCase()); if (rows.filter(has).length < rows.length * 0.4) return null;
  const at = (r) => { if (!rxOne(r)) return has(r) ? 'mix' : 'x|'; const b = rxBase(r); if (b !== key) return 'x|' + b; const s = rxStr(r[N.ingredient]); return rxFamR(r).k + '|' + (s ? s.text : ''); };
  const m = new Map(); let ing = '';
  rows.forEach((r) => { const k = at(r), o = m.get(k); if (k !== 'mix' && k[0] !== 'x') ing = ing || r[N.ingredient]; if (o) o.rows.push(r); else { const s = rxStr(r[N.ingredient]); m.set(k, { k, rows: [r], v: s ? s.v * (RX_MASS[s.u] || 1) : 0, t: s ? s.text : '', fam: rxFamR(r) }); } });
  if (m.size < 2) return null;
  const fn = {}; m.forEach((o) => { fn[o.fam.k] = (fn[o.fam.k] || 0) + o.rows.length; });
  const kind = (o) => (o.k === 'mix' ? 1 : o.k[0] === 'x' && o.k[1] === '|' ? 2 : 0);
  const opts = [...m.values()].map((o) => { const ps = o.rows.map((r) => r[N.price]).filter((p) => p > 0), og = o.rows.filter((r) => r[N.price] > 0 && r[N.class] === '研發廠').map((r) => r[N.price]); return { ...o, z: kind(o), n: o.rows.length, np: ps.length, lo: ps.length ? Math.min(...ps) : 0, hi: ps.length ? Math.max(...ps) : 0, orig: og.length ? Math.min(...og) : 0 }; })
    .sort((a, b) => a.z - b.z || (a.z ? b.n - a.n : fn[b.fam.k] - fn[a.fam.k] || (a.fam.k < b.fam.k ? -1 : a.fam.k > b.fam.k ? 1 : a.v - b.v)));
  return { key, ing, at, opts };
}
const rxLab = (o) => (o.z === 1 ? [T('複方', 'Combinations'), ''] : o.z === 2 ? [rxCap(o.k.slice(2)) || T('其他', 'Other'), ''] : [o.t || T('含量不一', 'Other'), T(o.fam.zh, o.fam.en)]);
function rxPickHTML(p) {
  if (!p) return ''; const on = rxSel.q === rxQ() ? rxSel.k : '', MAX = 8; if (rxGrp && !on && p.opts.reduce((a, o) => a + o.n, 0) <= 20) return '';
  const cut = !rxAll && p.opts.length > MAX + 1 && p.opts.findIndex((o) => o.k === on) < MAX, l = cut ? p.opts.slice(0, MAX) : p.opts;
  return `<div class="rxp" role="group" aria-label="${T('先選含量和劑型', 'Choose the strength and form')}">${l.map((o, i) => { const [a, b] = rxLab(o); return `<button type="button" data-pick="${esc(o.k)}" aria-pressed="${o.k === on}"${(l.some((x) => x.k === on) ? o.k === on : !i) ? '' : ' tabindex="-1"'}><b>${esc(a)}</b>${b ? `<span>${esc(b.replace('slow-release', 'SR').replace('enteric', 'EC'))}</span>` : ''}<i class="n">${o.n}</i></button>`; }).join('')}${cut ? `<button type="button" class="more" data-pickall tabindex="-1">${T(`再 ${p.opts.length - MAX} 種`, `${p.opts.length - MAX} more`)}</button>` : ''}</div>`;
}
/* A list of one ingredient is gathered under its strengths and forms, in the order of the choices above it. The heading says what the drugs
   under it share, so each row is left with what tells it apart: the name, the class, the code, the price. The ingredient stands in it too
   when the search did not name it (gout, a brand). */
let rxGrp = null, rxIng = '', rxNamed = false;
const rxOrder = (p, rows) => { const at = new Map(p.opts.map((o) => [o.k, []])); rows.forEach((r) => at.get(p.at(r)).push(r)); return [...at.values()].flat(); };
const rxShared = (r) => { if (!rxGrp) return false; const k = rxGrp.at(r); return k !== 'mix' && k[0] !== 'x'; };
function rxHead(k) {
  const o = rxGrp.opts.find((x) => x.k === k), [a, b] = rxLab(o);
  return `<li class="grp-h by-st"><span class="gn">${rxNamed || o.z ? '' : esc(rxCap(rxGrp.key)) + ' '}${esc(a)}${b ? ` ${esc(b)}` : ''}</span><span class="gm">${T(`${o.n} 項`, `${o.n} item${o.n > 1 ? 's' : ''}`)}</span><span class="gm">${o.np && o.hi === o.lo ? '' : o.np ? `<b>$${fmtP(o.lo)}${o.hi > o.lo ? '–' + fmtP(o.hi) : ''}</b>` : T('都已取消給付', 'all delisted')}</span></li>`;
}
function rxPickSet(k) { const same = rxSel.q === rxQ() && rxSel.k === k; rxSel = { q: rxQ(), k: same ? '' : k }; shown = 50; if (!phone()) { open.clear(); openLic.clear(); sync(); } render(); }

/* ---------- a prescription, line by line ---------- */
// "amlodipine 5mg" is the drug with that one ingredient and strength before any combination with it
function rxNarrow(q, rows) {
  if (rows.length < 2 || /[+＋]/.test(q)) return { rows };
  const w = (TW.fold(q).match(/[a-z]{4,}/g) || []).filter((x) => !/^(tabs?|caps?|inj|soln?|cream|syrup|tablets?|capsules?)$/.test(x)); if (!w.length) return { rows };
  const one = rows.filter((r) => rxOne(r) && w.every((x) => TW.fold(r[N.ingredient]).startsWith(x) || TW.fold(r[N.ingredient]).includes(' ' + x)) && TW.fold(baseName(r[N.ingredient])).startsWith(w[0])); if (!one.length) return { rows };
  const m = halfW(q).match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(mcg|ug|mg|gm|g|iu|u|meq)?(?=\s|$)/i), u = m && m[2] ? RX_U[m[2].toUpperCase()] : '', v = m ? parseFloat(m[1]) * (RX_MASS[u] || 1) : 0, fit = v ? one.filter((r) => { const s = rxStr(r[N.ingredient]); return s && Math.abs(s.v * (u ? RX_MASS[s.u] || 1 : 1) - v) < 1e-6; }) : [];
  const out = fit.length ? fit : one; return { rows: out, mix: rows.length - out.length, fit: !!fit.length };
}
const RX_MAX = 40;
function rxCheckHTML(res) {
  if (res.length < 2 || res.length > RX_MAX) return '';
  const yi = usageD ? usageD.years.reduce((a, y, i) => (y.partial ? a : i), -1) : -1, use = (x) => (yi >= 0 && ((usageD.q[x[N.code]] || [])[yi] || [])[0]) || 0;
  const L = res.map((x, i) => {
    const own = rxNarrow(x.s, x.rows).rows, paid = own.filter((r) => r[N.price] > 0), rs = paid.length ? paid : own, r = rs.slice().sort((a, b) => use(b) - use(a))[0] || null, f = r ? licOf(r) : x.lic[0] || null, ks = new Set(rs.length ? rs.map((a) => mcIngKeys(a[N.ingredient]).sort().join('+')) : x.lic.map((a) => mcIngKeys(a[F.ingredients]).sort().join('+')));
    const ing = r ? r[N.ingredient] : f ? f[F.ingredients] : '', atc = r ? r[N.atc] : f ? licAtc(f) : '', keys = mcIngKeys(ing);
    // one drug under two names (aspirin, acetylsalicylic acid) has one ATC code
    const id = atc.length === 7 && keys.length === 1 && rs.every((a) => a[N.atc] === atc && rxOne(a)) ? '@' + atc : '';
    return { i: i + 1, x, r, f, rs, paid, one: ks.size === 1 || !!id, id, ing, atc, keys, kin: mcKinds(atc, keys), name: rs.length === 1 ? nmR(rs[0]) : (sigOf(x.s, false) || {}).before || x.s };
  });
  const O = L.filter((l) => l.one), who = (l) => `<span class="rxl"><i>${l.i}</i>${esc(l.name)}</span>`, join = (a) => a.map(who).join(''), out = [], add = (tone, tag, text) => out.push(`<li class="${tone}"><b>${tag}</b><span>${text}</span></li>`);
  const groups = (of) => { const m = new Map(); O.forEach((l) => of(l).forEach((k) => { const id = k.key || k, a = m.get(id) || { k, l: [] }; a.l.push(l); m.set(id, a); })); return [...m.values()].filter((g) => g.l.length > 1); };
  const dup = groups((l) => l.keys); groups((l) => (l.id ? [l.id] : [])).forEach((g) => { if (!dup.some((d) => g.l.every((l) => d.l.includes(l)))) dup.push({ k: g.l[0].keys[0], l: g.l }); });
  const dupSet = new Set(dup.map((g) => g.l.map((l) => l.i).join()));
  dup.forEach((g) => add('care', T('同成分', 'Same ingredient'), `${esc(rxCap(String(g.k).toLowerCase()))} ${join(g.l)}`));
  groups((l) => l.kin).filter((g) => !dupSet.has(g.l.map((l) => l.i).join())).forEach((g) => add('care', T('同一類', 'Same kind'), `${g.k.zh ? T(esc(g.k.zh), esc(g.k.en)) : 'ATC ' + esc(g.k.key)} ${join(g.l)}`));
  const each = (tone, tag, test, say) => { const a = L.filter(test); if (a.length) add(tone, tag, a.map((l) => who(l) + (say ? say(l) : '')).join('')); };
  const allOf = (l, fn) => l.rs.length > 0 && l.rs.every(fn), lv = (l) => (l.one && l.f ? +TW.ctrlLevel(l.f[F.controlled]) || 0 : 0);
  each('care', T('缺藥中', 'Short'), (l) => (l.rs.length ? allOf(l, (r) => isShort(licOf(r))) : isShort(l.f)));
  each('care', T('管制藥', 'Controlled'), (l) => lv(l) > 0, (l) => `<em>${T(`第${'一二三四'[lv(l) - 1]}級`, `Schedule ${lv(l)}`)}</em>`);
  each('care', T('高警訊類別', 'High-alert'), (l) => l.one && l.r && rxHA(l.atc, l.r[N.form], l.ing), (l) => { const h = rxHA(l.atc, l.r[N.form], l.ing); return `<em>${T(h[1], h[2])}</em>`; });
  each('care', T('緩釋、腸溶', 'Modified release'), (l) => allOf(l, (r) => rxRel(r[N.form], r[N.zh] + ' ' + r[N.en])));
  each('note', T('給付規定', 'NHI rules'), (l) => allOf(l, (r) => r[N.ruleChapters]), (l) => `<em>${esc(l.r[N.ruleChapters].split(',').filter(Boolean).slice(0, 2).join('、'))}</em>`);
  const some = (l) => l.x.rows.some((r) => r[N.price] > 0);
  each('note', T('健保沒有給付', 'Not reimbursed'), (l) => !l.paid.length && !some(l) && (l.x.rows.length || l.x.lic.length));
  each('note', T('這個含量沒有給付', 'Strength not reimbursed'), (l) => !l.paid.length && some(l));
  const vague = L.filter((l) => !l.one && (l.x.rows.length || l.x.lic.length)); if (vague.length) add('note', T('沒有比對', 'Not compared'), `${join(vague)}<em>${T('對到不只一種成分，寫完整一點再查', 'more than one ingredient fits; write it in full')}</em>`);
  each('note', T('找不到', 'Not found'), (l) => !l.x.rows.length && !l.x.lic.length);
  const n = O.length;
  return `<section class="bx rxb rxk"><h3>${T('整張看過', 'The whole list')}</h3>${dup.length ? '' : `<p class="rx-ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span>${T(`認得成分的 ${n} 項裡，沒有重複的成分。`, `No ingredient appears twice among the ${n} recognised.`)}</span></p>`}${out.length ? `<ul class="rxn">${out.join('')}</ul>` : ''}<p class="note">${T('只比對成分、類別、公告和給付規定，沒有檢查交互作用、劑量、過敏和腎功能。', 'Compares ingredients, classes, notices and NHI rules only; interactions, doses, allergies and kidney function are not checked.')}</p></section>`;
}

/* ---------- when a prescription can be filled ----------
   NHI medical care regulations, Art. 22 to 24: an ordinary prescription is good for three days from the day it was written; a refill prescription is
   filled again only within the last ten days of the supply before it, and ends with the last day of the last supply; an end that falls on a day off
   moves to the next working day. Lunar holidays by year, checked against the new moon. */
const RX_LUNAR = { 2026: '0217 0619 0925 0405', 2027: '0206 0609 0915 0405', 2028: '0126 0528 1003 0404', 2029: '0213 0616 0922 0404', 2030: '0203 0605 0912 0405', 2031: '0123 0624 1001 0405' };
const rxDays = new Map();
function rxYear(y) {
  if (rxDays.has(y)) return rxDays.get(y);
  const day = (md) => Date.UTC(y, +md.slice(0, 2) - 1, +md.slice(2)) / 864e5, wd = (n) => (n + 4) % 7, out = new Map(), base = [], [ny, dragon, moon, tomb] = RX_LUNAR[y] ? RX_LUNAR[y].split(' ').map(day) : [];
  const add = (n, zh, en) => { base.push([n, zh, en]); out.set(n, [zh, en]); };
  add(day('0101'), '元旦', 'New Year'); add(day('0228'), '和平紀念日', 'Peace Memorial Day'); add(day('0501'), '勞動節', 'Labour Day'); add(day('0928'), '教師節', "Teachers' Day"); add(day('1010'), '國慶日', 'National Day'); add(day('1025'), '光復節', 'Retrocession Day'); add(day('1225'), '行憲紀念日', 'Constitution Day');
  const same = tomb === day('0404'); if (!same) add(day('0404'), '兒童節', "Children's Day");
  if (ny) { add(dragon, '端午節', 'Dragon Boat Festival'); add(moon, '中秋節', 'Mid-Autumn Festival'); add(tomb, '清明節', 'Tomb Sweeping Day'); }
  const free = (n, step) => { while (wd(n) === 0 || wd(n) === 6 || out.has(n)) n += step; return n; }, extra = (n) => out.set(n, ['補假', 'day in lieu']);
  if (ny) { for (let n = ny - 2; n <= ny + 2; n++) out.set(n, ['春節', 'Lunar New Year']); for (let n = ny - 2; n <= ny + 2; n++) if (wd(n) === 0 || wd(n) === 6) extra(free(ny + 3, 1)); }
  for (const [n] of base) if (wd(n) === 6) extra(free(n, -1)); else if (wd(n) === 0) extra(free(n, 1));
  if (same) { const n = tomb + (wd(tomb) === 4 ? 1 : -1); extra(free(n, wd(n) === 0 ? 1 : -1)); }
  const next = Date.UTC(y + 1, 0, 1) / 864e5; if (wd(next) === 6) extra(next - 1);
  rxDays.set(y, out); return out;
}
const rxNo = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5, rxIso = (n) => new Date(n * 864e5).toISOString().slice(0, 10), rxWd = (n) => (n + 4) % 7;
const rxOff = (n) => { const h = rxYear(+rxIso(n).slice(0, 4)).get(n), w = rxWd(n); return h ? T(h[0], h[1]) : w === 6 ? T('週六', 'Saturday') : w === 0 ? T('週日', 'Sunday') : ''; };
const rxWork = (n) => { while (rxOff(n)) n++; return n; };
const rxDay = (n, y) => { const s = rxIso(n), w = rxWd(n); return T(`${y ? s.slice(0, 4) + '/' : ''}${+s.slice(5, 7)}/${+s.slice(8)}（${'日一二三四五六'[w]}）`, `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][w]} ${+s.slice(8)} ${MON_EN[+s.slice(5, 7) - 1]}${y ? ' ' + s.slice(0, 4) : ''}`); };
// the fills of a refill prescription: the supply runs on from the one before, unless the drug was collected after that had ended
function rxFills(first, days, times, got = []) {
  const out = []; let end = first + days - 1; out.push({ i: 1, on: first, from: first, to: first, s: first, e: end });
  for (let i = 2; i <= times; i++) { const from = end - 9, to = end, on = got[i - 2] || null, s = on && on > end ? on : end + 1; end = s + days - 1; out.push({ i, from, to, on, s, e: end }); }
  return out;
}
function renderDates(box) {
  const d = { kind: 'refill', on: todayISO(), days: 28, times: 3, ...(S.rxd || {}) }, now = rxNo(todayISO()); if (!/^\d{4}-\d\d-\d\d$/.test(d.on)) d.on = todayISO();
  const keep = (o) => { S.rxd = { ...d, ...o }; save(); renderDates(box); }, first = rxNo(d.on), refill = d.kind === 'refill', days = Math.min(90, Math.max(1, Math.round(+d.days) || 28)), times = Math.min(6, Math.max(2, Math.round(+d.times) || 3));
  const got = (d.got || []).map((x) => (x ? rxNo(x) : null));
  let h = `<div class="batch rxd"><div class="seg2" role="group" aria-label="${T('處方種類', 'Kind of prescription')}">${[['refill', '連續處方箋', 'Refill prescription'], ['plain', '一般處方箋', 'Ordinary prescription']].map(([k, zh, en]) => `<button type="button" data-rxk="${k}" aria-pressed="${d.kind === k}">${T(zh, en)}</button>`).join('')}</div>
    <div class="cost-in"><label><span>${refill ? T('第一次領藥日', 'First collected on') : T('處方開立日', 'Written on')}</span> <input type="date" id="rxOn" value="${esc(d.on)}"></label>${refill ? `<label>${T('每次', 'Each supply')} <input type="number" id="rxDays" min="1" max="90" step="1" inputmode="numeric" value="${days}"> ${T('天', 'days')}</label><label>${T('共', 'Filled')} <input type="number" id="rxTimes" min="2" max="6" step="1" inputmode="numeric" value="${times}"> ${T('次', 'times')}</label>` : ''}</div>`;
  if (!refill) {
    const last = first + 2, end = rxWork(last), left = end - now;
    h += `<div class="rxw"><article class="now"><b>${T('最後領藥日', 'Last day to collect')}</b><strong>${rxDay(end)}</strong><span>${left < 0 ? T(`已過 ${-left} 天`, `${-left} days ago`) : left === 0 ? T('就是今天', 'Today') : T(`還有 ${left} 天`, `${left} day${left > 1 ? 's' : ''} left`)}</span>${end !== last ? `<span>${T(`第三天 ${rxDay(last)} 是${rxOff(last)}，順延`, `Day three, ${rxDay(last)}, is ${/day$/.test(rxOff(last)) && rxWd(last) % 6 === 0 ? 'a ' + rxOff(last) : rxOff(last)}; moved on`)}</span>` : ''}</article></div>`;
  } else {
    const fs = rxFills(first, days, times, got), lastEnd = fs[fs.length - 1].e, last = rxWork(lastEnd), next = fs.find((x) => x.i > 1 && !x.on && x.to >= now);
    h += `<div class="rxw">${fs.map((x) => `<article class="${next === x ? 'now' : ''}"><b>${T(`第 ${x.i} 次`, `Fill ${x.i}`)}${next === x ? `<em>${now >= x.from ? T('現在可以領', 'open now') : T(`${x.from - now} 天後可領`, `opens in ${x.from - now} days`)}</em>` : ''}</b><strong>${x.i === 1 ? rxDay(x.on) : `${rxDay(x.from)}<i>–</i>${rxDay(x.to)}`}</strong><span>${T('用藥', 'Covers')} ${rxDay(x.s)}–${rxDay(x.e)}</span>${x.i > 1 ? `<label class="rxg"><span>${T('實際領藥日', 'Collected on')}</span> <input type="date" data-none="${T('還沒領', 'Not yet')}" data-rxgot="${x.i - 2}" value="${x.on ? rxIso(x.on) : ''}"></label>` : ''}</article>`).join('')}</div>
      <div class="rxt" role="img" aria-label="${fs.map((x) => `${T(`第 ${x.i} 次`, `Fill ${x.i}`)} ${rxDay(x.s)}–${rxDay(x.e)}`).join(T('；', '; '))}">${fs.map((x) => { const all = lastEnd - first + 1, p = (n) => ((n - first) / all) * 100; return `<i style="left:${p(x.s).toFixed(2)}%;width:${((days / all) * 100).toFixed(2)}%"><b>${x.i}</b></i>${x.i > 1 ? `<u style="left:${p(x.from).toFixed(2)}%;width:${((10 / all) * 100).toFixed(2)}%"></u>` : ''}`; }).join('')}${now >= first && now <= lastEnd ? `<s style="left:${(((now - first + 0.5) / (lastEnd - first + 1)) * 100).toFixed(2)}%" title="${T('今天', 'Today')}"></s>` : ''}</div>
      <p class="rx-key"><span class="k1">${T('用藥期間', 'supply')}</span><span class="k2">${T('可以領下一次的 10 天', 'ten days to collect the next')}</span></p>
      <p class="cost-sum">${T(`這張處方箋用到 <b>${rxDay(lastEnd, true)}</b>${last !== lastEnd ? `，當天是${rxOff(lastEnd)}，期限順延到 ${rxDay(last)}` : ''}。`, `The prescription runs to <b>${rxDay(lastEnd, true)}</b>${last !== lastEnd ? ` (${rxOff(lastEnd)}), extended to ${rxDay(last)}` : ''}.`)}</p>${days > 30 ? `<p class="rc-say">${T('慢性病用藥每次最多 30 天（腹膜透析液 31 天）。', 'At most 30 days a supply for chronic disease (31 for peritoneal dialysis fluid).')}</p>` : ''}${days * times > 90 ? `<p class="rc-say">${T(`總共 ${days * times} 天，超過連續處方箋總量 90 天的上限。`, `${days * times} days in all, over the 90-day limit of a refill prescription.`)}</p>` : ''}`;
  }
  h += `<div class="batch-acts"><button type="button" id="rxCopy">${T('複製日期', 'Copy the dates')}</button></div><p class="note">${T(`依全民健康保險醫療辦法第 ${rxA(rxLaw('L0060009', 22), '22', '22')}、${rxA(rxLaw('L0060009', 23), '23', '23')}、${rxA(rxLaw('L0060009', 24), '24', '24')} 條推算，例假日以週六、週日和國定假日計。實際日期以處方箋和健保卡紀錄為準。`, `Worked out from Articles ${rxA(rxLaw('L0060009', 22), '22', '22')}, ${rxA(rxLaw('L0060009', 23), '23', '23')} and ${rxA(rxLaw('L0060009', 24), '24', '24')} of the NHI medical care regulations; weekends and national holidays count as days off. The prescription and the NHI card record take precedence.`)}</p></div>`;
  box.innerHTML = h;
  box.querySelectorAll('[data-rxk]').forEach((b) => (b.onclick = () => { keep({ kind: b.dataset.rxk }); const n = box.querySelector(`[data-rxk="${b.dataset.rxk}"]`); if (n) n.focus({ preventScroll: true }); }));
  const on = (id, fn) => { const el = $(id); if (el) el.onchange = () => { fn(el.value); const n = $(id); if (n && n.type === 'number') n.focus({ preventScroll: true }); }; };
  on('rxOn', (v) => keep({ on: v || todayISO(), got: [] })); on('rxDays', (v) => keep({ days: v, got: [] })); on('rxTimes', (v) => keep({ times: v }));
  box.querySelectorAll('[data-rxgot]').forEach((el) => (el.onchange = () => { const a = (d.got || []).slice(); a[+el.dataset.rxgot] = el.value || null; for (let i = 0; i < a.length; i++) if (a[i] === undefined) a[i] = null; keep({ got: a }); }));
  $('rxCopy').onclick = async () => {
    const t = refill ? rxFills(first, days, times, got).map((x) => T(`第 ${x.i} 次領藥：${x.i === 1 ? rxDay(x.on, true) : `${rxDay(x.from, true)} 到 ${rxDay(x.to, true)}`}`, `Fill ${x.i}: ${x.i === 1 ? rxDay(x.on, true) : `${rxDay(x.from, true)} to ${rxDay(x.to, true)}`}`)).join('\n') : T(`最後領藥日：${rxDay(rxWork(first + 2), true)}`, `Last day to collect: ${rxDay(rxWork(first + 2), true)}`);
    try { await navigator.clipboard.writeText(t); RT.toast(T('已複製', 'Copied')); } catch (e) { RT.toast(T('無法複製到剪貼簿', 'Could not copy'), 3000); }
  };
}

/* ---------- the first page: the shortages that matter most, by last year's claims ---------- */
async function rxShortTop() {
  const box = $('rxShort'); if (!box || !nhiD) return;
  if (!alertIdx || !usageD || !fdaD) {
    if (!rxShortTop.p) rxShortTop.p = new Promise((ok) => whenIdle(ok)).then(() => Promise.all([loadAlertIdx(), loadUsage(), loadFda()])).then(() => { if (!alertIdx || !usageD || !fdaD) throw new Error('no data'); return rxShortTop(); }).catch(() => { rxShortTop.p = null; const b = $('rxShort'); if (b) b.innerHTML = `<p class="hint">${T('缺藥資料暫時讀不到。', 'The shortage data are not available right now.')}</p>`; });
    return;
  }
  const yi = usageD.years.reduce((a, y, i) => (y.partial ? a : i), -1), by = new Map();
  nhiD.rows.forEach((r) => { if (!(r[N.price] > 0)) return; const f = licOf(r); if (!isShort(f)) return; const n = ((usageD.q[r[N.code]] || [])[yi] || [0])[0] || 0, k = f[F.licence], h = by.get(k); if (!h) by.set(k, { r, f, n, top: n }); else { h.n += n; if (n > h.top) { h.top = n; h.r = r; } } });
  const l = [...by.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  box.innerHTML = l.length ? `<ul class="same rxs">${l.map((x) => { const k = kinOf(x.f, x.r), c = k.by === 'group' ? k.rows.length : 0; return `<li><button type="button" data-go="${esc(x.r[N.code])}">${thumbHTML(x.r)}<span class="sn">${nmHTML(x.r[N.zh], x.r[N.en], esc)}${sizeTag(x.r)}</span><span class="sm"><span>${esc(ingTidy(x.r[N.ingredient]).replace(/\s*\([^)]*\)/g, ''))}</span></span><span class="sp"><span class="n">${fmtN(x.n)}</span><small class="${c ? '' : 'no'}">${c ? T(`同分組還有 ${c} 種`, `${c} more in group`) : T('同分組沒有別的', 'none left in group')}</small></span></button></li>`; }).join('')}</ul><p class="hint tm-note">${T(`依 ${usageD.years[yi].year} 年醫令量排列。沒有缺藥公告，不代表有貨。`, `By claims in ${usageD.years[yi].year}. No shortage notice does not mean it is in stock.`)}</p>` : `<p class="hint">${T('現在沒有健保給付的藥在缺藥清單上。', 'No reimbursed drug is on the shortage list.')}</p>`;
}

document.addEventListener('input', (e) => { const k = e.target.closest && e.target.closest('[data-rc]'); if (k && k.tagName === 'INPUT') rxCalcSet(k.closest('[data-calc]'), k.dataset.rc, k.value); });
document.addEventListener('change', (e) => { const k = e.target.closest && e.target.closest('select[data-rc]'); if (k) rxCalcSet(k.closest('[data-calc]'), k.dataset.rc, k.value); });
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-rcby]'); if (b) { const v = b.dataset.rcby; rxCalcSet(b.closest('[data-calc]'), 'by', v); const n = document.querySelector('[data-rcby="' + v + '"]'); if (n) n.focus({ preventScroll: true }); return; }
  const p = e.target.closest && e.target.closest('[data-pick]'); if (p) { rxPickSet(p.dataset.pick); return; }
  if (e.target.closest && e.target.closest('[data-pickall]')) { rxAll = true; render(); }
});
// the choices are one stop for the Tab key; the arrows move between them
document.addEventListener('keydown', (e) => {
  const b = e.target.closest && e.target.closest('.rxp button'), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -99, End: 99 }[e.key]; if (!b || !d) return;
  const l = [...b.parentNode.querySelectorAll('button')], t = l[Math.abs(d) > 1 ? (d > 0 ? l.length - 1 : 0) : (l.indexOf(b) + d + l.length) % l.length]; e.preventDefault(); l.forEach((x) => { x.tabIndex = x === t ? 0 : -1; }); t.focus();
});
