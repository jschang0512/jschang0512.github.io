/* Taiwan drug lookup, page script (moved out of index.html so browsers and the service worker cache it).
 * After editing, change the ?v= on its <script> tag in index.html, or returning visitors keep the old copy. */
const TW = RT.twDrugs, N = TW.N, F = TW.F, T = RT.t, esc = RT.esc;
const KEY = 'drugs';
const ADV = { pmin: '', pmax: '', from: '', to: '', atc: '', cls: '', form: '', single: '', cat: '', ctrl: '', country: '', lic: '', pkg: '', who: '', rules: false, photo: false, short: false, recall: false };
const DEF = { scope: 'paid', pack: 'foil', sort: 'rel', byGroup: false, advOpen: false, adv: ADV, view: 'search', rview: 'list' };
let S = RT.merge(DEF, RT.load(KEY, {}));
// scopes before the four-way split: 'all' (with delisted) and 'lic' (everything) both become 'every'
if (S.scope === 'all' || (S.scope === 'lic' && !S.scope4)) S.scope = 'every';
S.scope4 = true;
['aq', 'amonth', 'aatc', 'agrade', 'week'].forEach((k) => delete S[k]);
// earlier versions kept a few filters at the top level
['cls', 'form'].forEach((k) => { if (S[k]) { S.adv[k] = S[k]; } delete S[k]; });
if (S.ctrl === true) S.adv.ctrl = 'any'; if (S.single === true) S.adv.single = '單方'; delete S.ctrl; delete S.single;
let Q = '', Qfix = '', chips = [];            // chips: [{k: 'group'|'atc', v}]
let nhiD = null, fdaD = null, extraD = null, rulesD = null, shown = 50, open = new Set(), openLic = new Set();
const tabOf = new Map();           // the page each open drug shows
const $ = (id) => document.getElementById(id);
const phone = () => matchMedia('(max-width: 760px)').matches;
// wide screens show the list and the open drug side by side (list view only), one drug at a time
const wideQ = matchMedia('(min-width: 1100px)');
const split = () => wideQ.matches && S.rview === 'list';
const fmtP = (p) => (p ? p.toLocaleString('en-US', { minimumFractionDigits: p < 100 ? 2 : 0, maximumFractionDigits: 2 }) : '0');
const CLS = ['研發廠', 'BA/BE學名藥', '一般學名藥', '生物製劑'];
const CLS_EN = { '研發廠': 'Originator', 'BA/BE學名藥': 'BA/BE generic', '一般學名藥': 'Generic', '生物製劑': 'Biologic' };
const CLS_KEY = { '研發廠': 'orig', 'BA/BE學名藥': 'babe', '一般學名藥': 'gen', '生物製劑': 'bio' };
const clsName = (c) => (RT.lang === 'en' ? CLS_EN[c] || c : c);
const COUNTRY = { TW: '台灣', IN: '印度', JP: '日本', DE: '德國', US: '美國', IT: '義大利', CN: '中國', CH: '瑞士', FR: '法國', GB: '英國', ES: '西班牙', BE: '比利時', KR: '韓國', AT: '奧地利', IE: '愛爾蘭', NL: '荷蘭', SE: '瑞典', DK: '丹麥', AU: '澳洲', CA: '加拿大', PR: '波多黎各', SI: '斯洛維尼亞', PT: '葡萄牙', GR: '希臘', HU: '匈牙利', PL: '波蘭', IL: '以色列', SG: '新加坡', TH: '泰國', MY: '馬來西亞', ID: '印尼', VN: '越南', FI: '芬蘭', NO: '挪威', CZ: '捷克', HR: '克羅埃西亞', BR: '巴西', AR: '阿根廷', MX: '墨西哥', TR: '土耳其', PK: '巴基斯坦', KE: '肯亞', ZA: '南非' };
// dosage forms and prescription categories as written in the NHI and TFDA data: English names for the menus
const FORM_EN = { '錠劑': 'Tablet', '膜衣錠': 'Film-coated tablet', '注射劑': 'Injection', '膠囊劑': 'Capsule', '乳膏劑': 'Cream', '點眼液劑': 'Eye drops', '糖衣錠': 'Sugar-coated tablet', '乾粉注射劑': 'Powder for injection', '軟膏劑': 'Ointment', '凍晶注射劑': 'Lyophilised injection', '外用凝膠劑': 'Topical gel', '內服液劑': 'Oral solution', '注射液劑': 'Solution for injection', '持續性藥效錠': 'Extended-release tablet', '糖漿劑': 'Syrup', '口內膏': 'Oral paste', '腸溶膜衣錠': 'Enteric film-coated tablet', '栓劑': 'Suppository', '軟膠囊劑': 'Soft capsule', '腸溶錠': 'Enteric tablet', '懸液劑': 'Suspension', '外用液劑': 'Topical solution', '持續性藥效膠囊劑': 'Extended-release capsule', '透析用液劑': 'Dialysis solution', '持續性藥效膜衣錠': 'Extended-release film-coated tablet', '內服顆粒劑': 'Oral granules', '注射液': 'Injection solution', '點眼膏劑': 'Eye ointment', '鼻用噴液劑': 'Nasal spray', '口溶錠': 'Orally disintegrating tablet', '咀嚼錠': 'Chewable tablet', '腸溶微粒膠囊劑': 'Enteric-coated pellets in capsule', '陰道錠': 'Vaginal tablet', '腸溶膠囊劑': 'Enteric capsule', '凍晶乾燥注射劑': 'Freeze-dried injection', '持續性膜衣錠': 'Extended-release film-coated tablet', '穿皮貼片劑': 'Transdermal patch', '持續性釋放錠': 'Sustained-release tablet', '口腔吸入劑': 'Oral inhalation', '持續性藥效肌肉注射用懸浮液': 'Long-acting intramuscular suspension', '散劑': 'Powder', '吸入劑': 'Inhalation', '貼片劑': 'Patch', '溶液劑': 'Solution', '乳劑': 'Emulsion', '凝膠劑': 'Gel', '噴霧劑': 'Spray', '液劑': 'Solution', '滅菌懸液注射劑': 'Sterile suspension for injection', '持續釋放膜衣錠': 'Extended-release film-coated tablet', '點眼懸液劑': 'Eye drops, suspension', '懸液用粉劑': 'Powder for suspension', '腸溶糖衣錠': 'Enteric sugar-coated tablet', '洗劑': 'Lotion', '緩釋錠': 'Extended-release tablet', '眼用凝膠劑': 'Eye gel', '粉劑': 'Powder', '藥膠布': 'Medicated plaster', '口服液劑': 'Oral solution', '預充填式注射劑': 'Pre-filled injection', '發泡錠': 'Effervescent tablet', '乾粉吸入劑': 'Dry powder inhaler', '持續性釋放膠囊': 'Extended-release capsule', '緩釋膜衣錠': 'Extended-release film-coated tablet', '靜脈點滴注射劑': 'Intravenous infusion', '眼用軟膏劑': 'Eye ointment', '持續釋放口溶錠': 'Extended-release orally disintegrating tablet', '顆粒劑': 'Granules', '吸入用液劑': 'Solution for inhalation', '點耳液劑': 'Ear drops', '鼻用懸液劑': 'Nasal suspension', '緩釋膠囊': 'Extended-release capsule', '微粒膠囊': 'Pellets in capsule', '凍晶乾粉注射劑': 'Lyophilised powder for injection', '洗髮劑': 'Shampoo', '內服乳劑': 'Oral emulsion', '滴劑': 'Drops', '皮下注射劑': 'Subcutaneous injection', '陰道用凝膠劑': 'Vaginal gel', '糖漿用粉劑': 'Powder for syrup', '乳膠劑': 'Emulsion gel', '凍晶口溶錠': 'Lyophilised orally disintegrating tablet', '口頰溶片': 'Buccal film', '口腔崩散錠': 'Orally disintegrating tablet', '陰道栓劑': 'Pessary', '懸液用顆粒劑': 'Granules for suspension', '口腔氣化噴霧劑': 'Oral aerosol', '吸入用膠囊劑': 'Inhalation capsule', '注射用懸液劑': 'Suspension for injection', '可溶錠': 'Soluble tablet', '氣化噴霧劑': 'Aerosol', '注射用凍晶粉末與注射用液劑': 'Lyophilised powder and solvent for injection', '植入劑': 'Implant', '眼用液劑': 'Eye solution', '口服懸液用粉劑': 'Powder for oral suspension', '注射凝膠劑': 'Gel for injection', '口頰錠': 'Buccal tablet', '陰道用乳膏劑': 'Vaginal cream', '腸溶軟膠囊劑': 'Enteric soft capsule', '著衣錠': 'Coated tablet', '輸注液': 'Solution for infusion', '懸浮液': 'Suspension', '緩釋微粒膠囊': 'Extended-release pellets in capsule', '浣腸劑': 'Enema', '外用粉劑': 'Topical powder', '舌下錠': 'Sublingual tablet', '粉狀吸入劑': 'Inhalation powder', '油劑': 'Oil', '點眼乳劑': 'Eye drops, emulsion', '長效錠': 'Long-acting tablet', '持續性糖衣錠': 'Extended-release sugar-coated tablet', '長效膜衣錠': 'Long-acting film-coated tablet', '無菌眼用液劑': 'Sterile eye solution', '輸注溶液及口服液': 'Solution for infusion and oral use', '懸浮液用顆粒劑': 'Granules for suspension', '膠劑': 'Gel', '膀胱用液劑': 'Bladder solution', '鼻用氣化噴霧劑': 'Nasal aerosol', '溶液用粉劑': 'Powder for solution', '酏劑': 'Elixir', '酊劑': 'Tincture', '糖漿用顆粒劑': 'Granules for syrup', '發泡顆粒劑': 'Effervescent granules', '點鼻液劑': 'Nose drops', '外用錠劑': 'Tablet for external use', '靜脈輸注液': 'Solution for intravenous infusion', '口服懸液劑': 'Oral suspension', '細粒劑': 'Fine granules', '體腔用液劑': 'Body cavity solution', '鼻用吸入劑': 'Nasal inhalation', '注射用凍晶粉末': 'Lyophilised powder for injection', '氣化噴霧用溶液劑': 'Aerosol solution', '滅菌乾粉懸液注射劑': 'Sterile powder for suspension for injection', '口服溶液劑': 'Oral solution', '陰道用軟膠囊劑': 'Vaginal soft capsule', '泡沫劑': 'Foam', '口服溶液用粉劑': 'Powder for oral solution', '霜劑': 'Cream', '水性藥膠布': 'Hydrogel plaster', '眼用懸浮液': 'Eye suspension', '口腔錠': 'Oromucosal tablet', '持續性釋放膜衣錠': 'Extended-release film-coated tablet', '子宮內避孕器': 'Intrauterine system', '（粉）': 'Powder', '原料藥結晶性粉末': 'Raw material, crystalline powder', '原料藥粉末': 'Raw material, powder', '口含錠': 'Lozenge', '原料藥溶液劑': 'Raw material, solution', '外用噴液劑': 'Topical spray', '口腔噴液劑': 'Oral spray', '懸浮注射劑': 'Suspension for injection', '檢驗試劑': 'Test reagent', '診斷用試劑': 'Diagnostic reagent', '醫用氣體(液態)': 'Medical gas (liquid)', '醫用氣體(氣態)': 'Medical gas', '硬空膠囊劑': 'Empty hard capsule', '透析用粉劑': 'Dialysis powder', '漱口劑': 'Mouthwash', '無菌懸浮注射液': 'Sterile suspension for injection', '丸劑': 'Pill', '原料藥粉劑': 'Raw material, powder', '試劑': 'Reagent', '內服凝膠劑': 'Oral gel', '眼用洗劑': 'Eye wash', '懸浮注射液': 'Suspension for injection', '透析用液劑+透析用粉劑': 'Dialysis solution and powder', '眼耳鼻喉用灌洗劑': 'Eye, ear, nose and throat irrigation', '鼻用噴液懸浮劑': 'Nasal spray, suspension', '口溶膜': 'Orodispersible film', '貼布劑': 'Patch', '牙科用凝膠劑': 'Dental gel', '紗布敷料劑': 'Medicated gauze', '棒劑': 'Stick', '原料藥油劑': 'Raw material, oil', '原料藥浸膏劑': 'Raw material, extract', '擦劑': 'Liniment', '灌洗劑': 'Irrigation', '鼻喉用氣化噴霧劑': 'Nose and throat aerosol', '小球膠囊劑': 'Pellets in capsule', '原料藥糊劑': 'Raw material, paste', '注射用凍晶粉末與注射用懸浮液劑': 'Lyophilised powder and suspension for injection', '凍晶注射劑及懸浮注射液': 'Lyophilised injection and suspension for injection', '注射用分散液劑': 'Dispersion for injection', '外用懸液劑': 'Topical suspension', '醑劑': 'Spirit', '外用氣化噴霧劑': 'Topical aerosol', '內服懸液劑': 'Oral suspension', '封合片': 'Sealant patch', '牙科用軟膏劑': 'Dental ointment', '牙科用懸液劑': 'Dental suspension', '鼻內凝膠劑': 'Nasal gel', '糊劑': 'Paste', '多層錠': 'Multilayer tablet', '流浸膏劑': 'Fluid extract', '凍膠': 'Jelly', '口腔噴霧性膠囊': 'Oral spray capsule', '腹膜透析用液劑': 'Peritoneal dialysis solution', '口腔噴霧溶液劑': 'Oral spray, solution', '油狀液體': 'Oily liquid', '醫用氣體': 'Medical gas', '外用散劑': 'Topical powder', '注射乳劑': 'Emulsion for injection', '陰道釋放系統': 'Vaginal delivery system', '液態氣體': 'Liquid gas', '凍晶粉末': 'Lyophilised powder', '懸浮劑': 'Suspension', '眼用錠': 'Eye insert', '點耳鼻液劑': 'Ear and nose drops', '眼耳用軟膏劑': 'Eye and ear ointment', '點眼耳液劑': 'Eye and ear drops', '鼻用軟膏劑': 'Nasal ointment', '骨用珠練劑': 'Bead chain for bone', '吸入用懸浮劑': 'Suspension for inhalation', '口服持續懸液用顆粒劑': 'Granules for extended-release oral suspension', '注射劑(肌肉注射劑)': 'Intramuscular injection', '薄荷棒': 'Menthol stick', '原料藥流浸膏劑': 'Raw material, fluid extract', '原料藥凝膠劑': 'Raw material, gel', '耳用滴劑': 'Ear drops', '衛生材料': 'Sanitary material', '陰道避孕環': 'Vaginal ring', '無菌眼耳鼻用液劑': 'Sterile eye, ear and nose solution', '牙膏劑': 'Toothpaste', '藥皂': 'Medicated soap', '油膏劑': 'Ointment', '敷料劑': 'Dressing', '含藥紗布': 'Medicated gauze', '原料藥細粒劑': 'Raw material, fine granules', '細顆粒': 'Fine granules', '原料藥顆粒劑': 'Raw material, granules', '油性藥膠布': 'Oil-based plaster', '原料藥懸液劑': 'Raw material, suspension', '凝膠 (非無菌半固體製劑)': 'Gel (non-sterile semisolid)', '原料藥固體劑': 'Raw material, solid', '原料藥蠟狀劑': 'Raw material, waxy solid', '合劑': 'Mixture', '乳漿劑': 'Lotion', '碎片劑': 'Flakes' };
const CAT_EN = { '須由醫師處方使用': 'Prescription only', '限由醫師使用': 'For use by physicians only', '醫師藥師藥劑生指示藥品': 'Pharmacy OTC (pharmacist-advised)', '成藥': 'OTC (general sale)', '乙類成藥': 'OTC class B', '甲類成藥': 'OTC class A', '本藥須由醫師處方使用(限由皮膚科專科醫師使用)': 'Prescription only (dermatologists)', '本藥限由醫師使用': 'For use by physicians only', '須經醫師指示使用': 'Used as directed by a physician', '製劑原料': 'Raw material for preparations', '限由牙醫師使用': 'For use by dentists only', '空膠囊': 'Empty capsules', '調劑專用': 'For compounding only', '調劑專用製劑': 'For compounding only', '由醫師或檢驗師使用': 'For use by physicians or medical technologists', '原料藥': 'Raw material', '限由婦產科醫師處方使用': 'Prescription only (obstetricians and gynaecologists)', '自用製劑原料': 'Raw material for own use', '本藥限神經專科醫師使用': 'For use by neurologists only' };
// on the English pages the form, category and control level are shown in English; what is copied or exported keeps the filed words
const fmN = (v) => (RT.lang === 'en' && FORM_EN[v]) || v || '';
const catN = (v) => (RT.lang === 'en' && CAT_EN[v]) || v || '';
const ctlN = (v) => { if (RT.lang !== 'en') return v || ''; const n = TW.ctrlLevel(v); return n ? `Schedule ${['I', 'II', 'III', 'IV'][n - 1]} controlled drug` : v === '取消管制藥品註記' ? 'No longer controlled' : v || ''; };
// the words of a price group that say the form
const GRP_EN = [['外用點眼液劑', 'Eye drops'], ['一般錠劑膠囊劑', 'Tablets and capsules'], ['緩釋錠劑膠囊劑', 'Extended-release tablets and capsules'], ['陰道用錠劑膠囊劑', 'Vaginal tablets and capsules'], ['口鼻噴霧/吸入劑', 'Oral and nasal sprays and inhalers'], ['眼耳鼻用軟膏', 'Eye, ear and nose ointments'], ['耳鼻用液劑', 'Ear and nose solutions'], ['陰道用軟膏劑', 'Vaginal ointments'], ['外用軟膏劑', 'Topical ointments and creams'], ['透析用製劑', 'Dialysis products'], ['預混型注射劑', 'Premixed injections'], ['三合一營養注射劑', 'Three-in-one parenteral nutrition'], ['經皮吸收貼片', 'Transdermal patches'], ['體腔用灌洗劑', 'Body cavity irrigation'], ['單、複方製劑', 'Single and combination products'], ['腸溶製劑', 'Enteric products'], ['外用噴霧劑', 'Topical sprays'], ['口服顆粒劑', 'Oral granules'], ['外用顆粒劑', 'Topical granules'], ['局部貼片', 'Local patches'], ['外用貼片', 'Topical patches'], ['外用錠劑', 'Tablets for external use'], ['眼用凝膠劑', 'Eye gels'], ['眼用液劑', 'Eye solutions'], ['口服液劑', 'Oral liquids'], ['內服液劑', 'Oral liquids'], ['外用液劑', 'Topical solutions'], ['透析用液劑', 'Dialysis solutions'], ['陰道栓劑', 'Pessaries'], ['骨用珠練劑', 'Bead chains for bone'], ['口內膏', 'Oral pastes'], ['緩釋錠', 'Extended-release tablets'], ['注射劑', 'Injections'], ['顆粒劑', 'Granules'], ['栓劑', 'Suppositories']];
const grpEn = (s) => (RT.lang === 'en' ? GRP_EN.reduce((t, [k, v]) => t.replace(k, v), s) : s);
const enName = (table, v) => (RT.lang === 'en' && table[v] ? `${table[v]} · ${v}` : v);
const countryName = (c) => (RT.lang === 'en' ? c : (COUNTRY[c] ? `${COUNTRY[c]} ${c}` : c));

/* ---------- data ---------- */
/* What the public record says of a licence: cancelled (or revoked), past its registered date with no cancellation on record, or valid.
   A renewal can be under way after that date, so "past" is said as it stands and never as "no longer valid". */
const licPast = (f) => !!f && !f[F.status] && !!f[F.validUntil] && f[F.validUntil] < todayISO();
const licWord = (f) => f[F.status] || (licPast(f) ? '效期已過' : '有效');
const PAST_SAY = () => T('登記的有效日期已過，公開資料沒有註銷的紀錄；是否已展延，請查食藥署。', 'The registered date has passed and no cancellation is on record; check with the TFDA whether it was renewed.');
const licTag = (f) => (f[F.status] ? `<span class="tag off">${T('許可證', 'Licence ')}${esc(f[F.status])}</span>` : licPast(f) ? `<span class="tag late" title="${PAST_SAY()}">${T('許可證效期已過', 'Licence past its date')}</span>` : `<span class="tag ok">${T('許可證有效', 'Licence valid')}</span>`);
const licOdd = (f) => (f && (f[F.status] || licPast(f)) ? licTag(f) : '');
const licNote = (f) => (f[F.status] ? `（${f[F.status]}）` : licPast(f) ? T(`（有效日期 ${f[F.validUntil]} 已過）`, ` (date passed ${f[F.validUntil]})`) : '');
function licOf(r) { return fdaD && r[N.licId] ? fdaD.byLicId.get(r[N.licId]) || null : null; }
// the same product in another pack: same first eight characters of the NHI code (…00 and …G0)
const siblings = (r) => { const p = r[N.code].slice(0, 8); return ['00', 'G0'].map((s) => p + s).filter((c) => c !== r[N.code] && nhiD.byCode.has(c)).map((c) => nhiD.byCode.get(c)); };
const hasFoilTwin = (r) => !TW.isFoil(r[N.code]) && nhiD.byCode.has(r[N.code].slice(0, 8) + 'G0');
const hasCanTwin = (r) => TW.isFoil(r[N.code]) && nhiD.byCode.has(r[N.code].slice(0, 8) + '00');
const mcp = (p) => (/^https?:/.test(p) ? p : (extraD ? extraD.base : 'https://mcp.fda.gov.tw/') + p);
// photos: the dataset points at the originals (up to 17 MB); the same address without ?c=o gives the TFDA's own copy of at most
// 700 pixels, which is all a list, a card or the viewer needs. The viewer's "Original" link asks for the full one.
const pic = (p) => mcp(p).replace(/(\/shapeImg\/[^?]+)\?c=o$/, '$1');
const picFull = (src) => (/\/shapeImg\/[^?]+$/.test(src) ? src + '?c=o' : src);
function looksOf(f) { return f && extraD ? extraD.looks[f[F.licence]] || [] : []; }
function photoOf(r) {
  const looks = looksOf(licOf(r)); if (!looks.length) return '';
  const i = extraD.lookCols.indexOf('photo'); const l = looks.find((x) => x[i]); return l ? pic(l[i]) : '';
}
/* ---------- the search indexes ----------
   One folded line of text per row, its place in name order, the indications, the words of the lists. Built a few milliseconds at a time
   after each data file arrives (warm), so typing is never held up. A builder picks up where it left off; a search uses what is there,
   and is drawn again once the rest is ready. */
let hay = [], hayLic = [], zF = [], eF = [], iF = [], rank = null, indHits = new Set();
let paidN = 0;            // the rows of the first file come first in the list: the reimbursed ones, and a few whose price has yet to start (price 0)
function foldRow(i) {
  const r = nhiD.rows[i], f = hayLic[i] ? null : licOf(r);
  if (i >= hay.length) {
    zF[i] = TW.fold(r[N.zh]); eF[i] = TW.fold(r[N.en]); iF[i] = TW.fold(r[N.ingredient]);
    hay[i] = [TW.fold(r[N.code]), eF[i], zF[i], iF[i], TW.fold([r[N.atc], r[N.vendor], r[N.maker], /[+\/]/.test(r[N.group]) ? '' : r[N.group], r[N.form]].join(' \u0001 '))].join(' \u0001 ');
  }
  if (f) { hay[i] += ' \u0001 ' + TW.fold(f[F.licence] + ' \u0001 ' + f[F.ingredients]); hayLic[i] = true; }
}
function* gHay() {
  const rows = nhiD.rows, n = rows.length;
  for (let i = 0; i < n; i++) { if (i >= hay.length || !hayLic[i]) foldRow(i); if (i % 100 === 99) yield; }
  if (rank && rank.length >= n) return;
  // each row's place in Chinese name order, worked out once: sorting results is then a comparison of numbers. Sorted in short runs, then merged.
  // Quotes and unreadable first characters in the source do not count
  const col = new Intl.Collator('zh-Hant'), nm = new Array(n), cmp = (a, b) => col.compare(nm[a], nm[b]);
  for (let i = 0; i < n; i++) { nm[i] = String(rows[i][N.zh] || '').replace(/^[^\p{L}\p{N}]+/u, ''); if (i % 400 === 399) yield; }
  let runs = [];
  for (let a = 0; a < n; a += 250) { runs.push(Array.from({ length: Math.min(250, n - a) }, (_, k) => a + k).sort(cmp)); yield; }
  while (runs.length > 1) {
    const next = [];
    for (let k = 0; k < runs.length; k += 2) {
      const x = runs[k], y = runs[k + 1]; if (!y) { next.push(x); break; }
      const out = new Array(x.length + y.length); let a = 0, b = 0, o = 0;
      while (a < x.length && b < y.length) { out[o++] = cmp(x[a], y[b]) <= 0 ? x[a++] : y[b++]; if (o % 400 === 0) yield; }
      while (a < x.length) out[o++] = x[a++]; while (b < y.length) out[o++] = y[b++];
      next.push(out);
    }
    runs = next;
  }
  const at = new Int32Array(n); (runs[0] || []).forEach((ix, k) => (at[ix] = k)); rank = at;
}
const rankOf = (i) => (rank && i < rank.length ? rank[i] : 1e6 + i);
const drain = (g) => { while (!g.next().done); };
// the reimbursed rows are needed at once; the others may still be on their way
function haystack() { if (!rank || hay.length < Math.min(paidN, nhiD.rows.length)) drain(gHay()); return hay; }
// indication text (TFDA), folded, per NHI row and per licence-only row; null until the text has arrived
let indH = [], indHas = [], licInd = [];
const indText = (f) => { const t = f ? TW.licText(f) : null; return t ? t.indication || '' : ''; };
function* gInd() {
  if (!moreReady()) return;
  for (let i = 0; i < nhiD.rows.length; i++) {
    if (!indHas[i]) { const f = licOf(nhiD.rows[i]), t = f ? TW.licText(f) : null; indH[i] = t ? TW.fold(t.indication || '') : ''; indHas[i] = !!t; }
    if (i % 200 === 199) yield;
  }
}
const indHay = () => (moreReady() && indH.length ? indH : null);
const moreReady = () => !!(moreP.paid && moreP.paid.done) || !!(moreP.all && moreP.all.done);
// everything is here, and the indexes cover it; settled = the indication texts as well (or they cannot be had)
let ixKey = '', warmP = null, moreFail = false;
const here = () => !!(nhiD && nhiD.complete && fdaD && fdaD.complete);
const dataKey = () => [nhiD.rows.length, fdaD ? fdaD.rows.length : 0, fdaAtcD ? 1 : 0, moreP.paid && moreP.paid.done ? 1 : 0, moreP.all && moreP.all.done ? 1 : 0].join('|');
const allReady = () => here() && ixKey === dataKey();
const settled = () => allReady() && (moreFail || !!(moreP.all && moreP.all.done));
// a message, unlike a timer, is not slowed down in a tab at the back
const nap = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
function warm() {
  if (!warmP) warmP = (async () => {
    while (nhiD && ixKey !== dataKey()) {
      const k = dataKey(); let t = performance.now();
      try { for (const g of [gHay, gInd, gLic, gVoc]) for (const it = g(); !it.next().done;) if (performance.now() - t > 7) { await nap(); t = performance.now(); } }
      catch (e) { console.error(e); }
      ixKey = k;
    }
  })().finally(() => { warmP = null; });
  return warmP;
}
// a short piece of the indication around the first word that matched only there
function indSnippet(text, toks) {
  const s = String(text || ''), f = TW.fold(s), t = toks.find((x) => f.includes(x)), ill = t ? null : illSpots(f)[0]; if (!t && !ill) return '';
  const p = t ? f.indexOf(t) : ill[0], a = Math.max(0, p - 14), b = Math.min(s.length, (t ? p + t.length : ill[1]) + 26);
  return (a > 0 ? '…' : '') + hl(s.slice(a, b).replace(/\s+/g, ' ')) + (b < s.length ? '…' : '');
}
const isRaw = (f) => /原料|空膠囊/.test(f[F.category] || '');
// licences no NHI code points to: valid ones only, with their folded text and indications
let licOnly = null, licHay = [], licKey = '';
function* gLic() {
  if (!here()) return;
  const key = [nhiD.rows.length, fdaD.rows.length, fdaAtcD ? 1 : 0].join('|');
  if (licKey !== key) {
    const used = new Set(nhiD.rows.map((r) => r[N.licId]).filter(Boolean)), L = [], H = []; yield;
    for (let i = 0; i < fdaD.rows.length; i++) {
      const f = fdaD.rows[i];
      if (!f[F.status] && !(f[F.licId] && used.has(f[F.licId]))) { L.push(f); H.push(TW.fold([f[F.licence], f[F.zh], f[F.en], f[F.ingredients], f[F.applicant], f[F.maker], licAtc(f), f[F.form]].join(' \u0001 '))); }
      if (i % 100 === 99) yield;
    }
    licOnly = L; licHay = H; licInd = []; licKey = key;
  }
  if (moreP.all && moreP.all.done) for (let i = licInd.length; i < licOnly.length; i++) { licInd[i] = TW.fold(indText(licOnly[i])); if (i % 200 === 199) yield; }
}
function licOnlyRows() { if (!licOnly && here()) drain(gLic()); return licOnly || []; }
const ATC_RE = /^[a-z]\d{2}([a-z]([a-z](\d{1,2})?)?)?$/;
function tokens() { const o = ordOf(); return (o ? o.rest : TW.fold(Qfix || Q)).split(/\s+/).filter(Boolean); }
// nothing asked for: the start page
const noAsk = () => !tokens().length && !chips.length && !advCount() && !ordOf();
/* ---------- everyday words: a class name or a Chinese ingredient name is looked up as its ATC codes or ingredient ----------
   [words, label zh, label en, ATC prefixes, ingredients, ATC prefixes added when a dosage form is named]; an ingredient starting with *
   matches inside a word (*vastatin); words it is also used for.
   The words themselves still count when they are Chinese and part of a product's name. */
const TERMS = [
  ['安眠藥 助眠藥 安眠鎮靜藥 hypnotic hypnotics', '安眠鎮靜藥', 'hypnotics and sedatives', 'N05C'],
  ['抗焦慮藥 鎮定劑 anxiolytic anxiolytics', '抗焦慮藥', 'anxiolytics', 'N05B'],
  ['抗憂鬱藥 憂鬱症藥 antidepressant antidepressants', '抗憂鬱藥', 'antidepressants', 'N06A'],
  ['ssri ssris', 'SSRI 抗憂鬱藥', 'SSRIs', 'N06AB'],
  ['snri snris', 'SNRI 抗憂鬱藥', 'SNRIs', '', 'venlafaxine duloxetine milnacipran desvenlafaxine'],
  ['抗精神病藥 antipsychotic antipsychotics', '抗精神病藥', 'antipsychotics', 'N05A'],
  ['抗癲癇藥 癲癇藥 antiepileptic antiepileptics', '抗癲癇藥', 'antiepileptics', 'N03'],
  ['失智藥 失智症藥', '失智症用藥', 'anti-dementia drugs', 'N06D'],
  ['帕金森藥 帕金森氏症藥', '帕金森氏症用藥', 'anti-Parkinson drugs', 'N04'],
  ['血壓藥 降血壓藥 高血壓藥 降壓藥 antihypertensive antihypertensives', '降血壓藥', 'blood pressure drugs', 'C02 C03 C07 C08 C09'],
  ['acei aceis|ace inhibitor|ace inhibitors', 'ACE 抑制劑', 'ACE inhibitors', 'C09A C09B'],
  ['arb arbs 血管張力素受體阻斷劑', 'ARB（血管張力素受體阻斷劑）', 'ARBs', 'C09C C09D'],
  ['ccb ccbs 鈣離子阻斷劑 鈣離子通道阻斷劑|calcium channel blocker|calcium channel blockers', '鈣離子通道阻斷劑', 'calcium channel blockers', 'C08'],
  ['乙型阻斷劑 betablocker betablockers|beta blocker|beta blockers', '乙型阻斷劑', 'beta blockers', 'C07'],
  ['利尿劑 diuretic diuretics', '利尿劑', 'diuretics', 'C03'],
  ['statin statins 史他汀 他汀', 'statin 降血脂藥', 'statins', '', '*vastatin'],
  ['降血脂藥 血脂藥 膽固醇藥', '降血脂藥', 'lipid-lowering drugs', 'C10'],
  ['降血糖藥 血糖藥 糖尿病藥 antidiabetic antidiabetics', '降血糖藥', 'diabetes drugs', 'A10'],
  ['胰島素', '胰島素', 'insulins', 'A10A'],
  ['sglt2 sglt2i|sglt2 inhibitor|sglt2 inhibitors sglt2抑制劑', 'SGLT2 抑制劑', 'SGLT2 inhibitors', '', '*gliflozin'],
  ['dpp4 dpp4i|dpp4 inhibitor|dpp4 inhibitors dpp4抑制劑', 'DPP-4 抑制劑', 'DPP-4 inhibitors', '', '*gliptin'],
  ['glp1 glp1ra|glp1 agonist|glp1 agonists', 'GLP-1 受體促效劑', 'GLP-1 receptor agonists', 'A10BJ A10AE54 A10AE56 A10BX16'],
  ['瘦瘦針 瘦瘦筆', '俗稱瘦瘦針的 GLP-1 類針劑', 'GLP-1 injections used for weight', '', 'semaglutide liraglutide tirzepatide'],
  ['減肥藥', '減重藥', 'anti-obesity drugs', 'A08'],
  ['ppi ppis 氫離子幫浦阻斷劑 氫離子幫浦抑制劑 質子幫浦抑制劑|proton pump inhibitor|proton pump inhibitors', '氫離子幫浦抑制劑', 'proton pump inhibitors', 'A02BC'],
  ['h2ra h2阻斷劑 h2受體阻斷劑|h2 blocker|h2 blockers', 'H2 受體阻斷劑', 'H2 blockers', 'A02BA'],
  ['胃藥', '胃藥（制酸與潰瘍用藥）', 'antacids and ulcer drugs', 'A02'],
  ['制酸劑 antacid antacids', '制酸劑', 'antacids', 'A02A'],
  ['止瀉藥', '止瀉藥', 'antidiarrhoeals', 'A07B A07D A07X'],
  ['瀉藥 便秘藥 軟便劑 軟便藥 laxative laxatives', '便祕用藥', 'laxatives', 'A06'],
  ['止吐藥 antiemetic antiemetics', '止吐藥', 'antiemetics', 'A04 A03FA'],
  ['止痛藥 analgesic analgesics', '止痛藥', 'pain relievers', 'N02A N02B M01A', '', 'M02A'],
  ['nsaid nsaids 消炎止痛藥 非類固醇消炎藥', '非類固醇消炎止痛藥（NSAID）', 'NSAIDs', 'M01AA M01AB M01AC M01AE M01AG M01AH M01AX01 M01AX17', '', 'M02AA S01BC'],
  ['cox2|cox2 inhibitor|cox2 inhibitors cox2抑制劑', 'COX-2 抑制劑', 'COX-2 inhibitors', 'M01AH'],
  ['opioid opioids 鴉片類 鴉片類藥物 鴉片類止痛藥', '鴉片類止痛藥', 'opioids', 'N02A'],
  ['退燒藥 antipyretic antipyretics', '退燒藥', 'antipyretics', 'N02BA N02BB N02BE M01AE01'],
  ['肌肉鬆弛劑 肌肉鬆弛藥', '肌肉鬆弛劑', 'muscle relaxants', 'M03'],
  ['偏頭痛藥', '偏頭痛用藥', 'migraine drugs', 'N02C'],
  ['痛風藥', '痛風用藥', 'gout drugs', 'M04'],
  ['降尿酸藥 尿酸藥', '降尿酸藥', 'urate-lowering drugs', 'M04AA M04AB'],
  ['感冒藥', '感冒咳嗽藥', 'cough and cold drugs', 'R05'],
  ['止咳藥 咳嗽藥 鎮咳藥', '止咳藥', 'cough suppressants', 'R05D R05F'],
  ['化痰藥 祛痰藥', '化痰藥', 'expectorants and mucolytics', 'R05C'],
  ['抗組織胺 抗組織胺藥 過敏藥 抗過敏藥 antihistamine antihistamines', '抗組織胺（過敏藥）', 'antihistamines', 'R06', '', 'R01AC S01GX D04AA'],
  ['氣喘藥', '氣喘與慢性肺病用藥', 'asthma and COPD drugs', 'R03'],
  ['類固醇 steroid steroids corticosteroid corticosteroids', '類固醇', 'corticosteroids', 'H02 D07 R01AD R03BA S01BA A07EA'],
  ['抗生素 antibiotic antibiotics', '全身性抗生素', 'systemic antibiotics', 'J01', '', 'S01AA S01AE S01CA S02AA S03AA D06A D06BA D06C D07C G01AA'],
  ['抗黴菌藥 antifungal antifungals', '抗黴菌藥', 'antifungals', 'J02 D01', '', 'G01AF'],
  ['抗病毒藥 antiviral antivirals', '抗病毒藥', 'antivirals', 'J05', '', 'S01AD D06BB'],
  ['流感藥', '流感抗病毒藥', 'influenza antivirals', 'J05AH J05AX25 J05AX27'],
  ['抗凝血劑 抗凝血藥 anticoagulant anticoagulants', '抗凝血劑', 'anticoagulants', 'B01AA B01AB B01AE B01AF B01AX05'],
  ['noac noacs doac doacs', 'NOAC（直接口服抗凝血劑）', 'DOACs', 'B01AF', 'dabigatran'],
  ['抗血小板藥 抗血小板劑 antiplatelet antiplatelets', '抗血小板藥', 'antiplatelets', 'B01AC'],
  ['骨鬆藥 骨鬆 骨質疏鬆藥', '骨質疏鬆用藥', 'osteoporosis drugs', 'M05B G03XC H05AA'],
  ['甲狀腺藥', '甲狀腺用藥', 'thyroid drugs', 'H03'],
  ['避孕藥 contraceptive contraceptives', '荷爾蒙避孕藥', 'hormonal contraceptives', 'G03A'],
  ['事後避孕藥 事後丸 緊急避孕藥|emergency contraceptive|emergency contraception', '事後（緊急）避孕藥', 'emergency contraceptives', 'G03AD'],
  ['事前避孕藥 事前丸 口服避孕藥 ocp ocps', '事前避孕藥', 'regular contraceptives', 'G03AA G03AB G03AC'],
  ['安胎藥', '安胎用藥（抑制宮縮、黃體素）', 'drugs to delay labour', 'G02CA G02CX01 G03DA'],
  ['催經藥 黃體素 progestogen progestogens', '黃體素類', 'progestogens', 'G03D'],
  ['更年期藥 女性荷爾蒙 雌激素 estrogen estrogens', '女性荷爾蒙', 'oestrogens', 'G03C G03F'],
  ['男性荷爾蒙 睪固酮', '男性荷爾蒙', 'androgens', 'G03B'],
  ['止暈藥 暈眩藥 眩暈藥 頭暈藥', '暈眩用藥', 'drugs for vertigo', 'N07C'],
  ['暈車藥 暈船藥 暈機藥 動暈症藥', '動暈症用藥', 'motion sickness drugs', 'A04AD01 R06AA02 R06AA11 R06AE05', 'dimenhydrinate meclizine'],
  ['止血藥 止血劑 antihemorrhagic hemostatic', '止血藥', 'drugs to stop bleeding', 'B02'],
  ['補血藥 鐵劑 補鐵藥 iron', '鐵劑', 'iron preparations', 'B03A'],
  ['青光眼藥 降眼壓藥', '青光眼用藥', 'glaucoma drugs', 'S01E'],
  ['散瞳劑 散瞳藥', '散瞳劑', 'drugs that widen the pupil', 'S01F'],
  ['人工淚液', '人工淚液', 'artificial tears', 'S01XA20'],
  ['局部麻醉藥 局部麻醉劑 局麻藥', '局部麻醉藥', 'local anaesthetics', 'N01B'],
  ['全身麻醉藥 全身麻醉劑 全麻藥', '全身麻醉藥', 'general anaesthetics', 'N01A'],
  ['麻醉藥 麻醉劑 anesthetic anesthetics anaesthetic anaesthetics', '麻醉藥', 'anaesthetics', 'N01', '', '', '鴉片類 管制藥品'],
  ['鈣片 鈣劑 補鈣藥', '鈣劑', 'calcium', 'A12A'],
  ['顯影劑 造影劑 對比劑', '顯影劑', 'contrast media', 'V08'],
  ['肉毒桿菌 肉毒桿菌素 肉毒素', '肉毒桿菌素', 'botulinum toxins', 'M03AX01'],
  ['鼻塞藥 通鼻藥 decongestant decongestants', '鼻塞用藥', 'decongestants', 'R01A R01B'],
  ['結核藥 肺結核藥 抗結核藥', '抗結核藥', 'tuberculosis drugs', 'J04A'],
  ['愛滋藥 愛滋病藥 hiv藥', 'HIV 用藥', 'HIV drugs', 'J05AE J05AG J05AJ J05AR J05AF01 J05AF02 J05AF04 J05AF05 J05AF06 J05AF09'],
  ['b肝藥 b型肝炎藥', 'B 型肝炎用藥', 'hepatitis B drugs', 'J05AF05 J05AF08 J05AF10 J05AF11 J05AF13 J05AF07'],
  ['c肝藥 c型肝炎藥', 'C 型肝炎用藥', 'hepatitis C drugs', 'J05AP'],
  ['皰疹藥 疱疹藥', '疱疹用藥', 'herpes antivirals', 'J05AB01 J05AB09 J05AB11 D06BB03 D06BB06'],
  ['抗癌藥 化療藥 癌症藥', '抗癌藥', 'cancer drugs', 'L01'],
  ['標靶藥', '標靶藥', 'targeted cancer drugs', 'L01E L01FA L01FB L01FC L01FD L01FE L01FG L01FX L01FY'],
  ['免疫藥', '免疫檢查點抑制劑', 'immune checkpoint inhibitors', 'L01FF L01FX04'],
  ['護肝藥 保肝藥', '護肝藥', 'liver drugs', 'A05B'],
  ['消化藥 消化酵素', '消化酵素', 'digestive enzymes', 'A09'],
  ['消脹氣藥 脹氣藥', '消脹氣藥', 'antiflatulents', 'A03AX13 A02AF'],
  ['痔瘡藥', '痔瘡用藥', 'haemorrhoid drugs', 'C05A'],
  ['驅蟲藥 蛔蟲藥 蟯蟲藥', '驅蟲藥', 'worm drugs', 'P02'],
  ['瘧疾藥 抗瘧藥', '抗瘧藥', 'malaria drugs', 'P01B'],
  ['頻尿藥 膀胱過動症藥 尿失禁藥', '膀胱過動症用藥', 'overactive bladder drugs', 'G04BD'],
  ['心律不整藥 抗心律不整藥 antiarrhythmic antiarrhythmics', '心律不整用藥', 'antiarrhythmics', 'C01B'],
  ['強心劑 強心藥', '強心劑', 'cardiac stimulants', 'C01A C01C'],
  ['血栓溶解劑 血栓溶解藥 溶血栓藥 thrombolytic thrombolytics', '血栓溶解劑', 'thrombolytics', 'B01AD'],
  ['過動症藥 過動藥 adhd藥', '過動症用藥', 'ADHD drugs', 'N06BA C02AC02', 'guanfacine'],
  ['戒菸藥', '戒菸用藥', 'drugs to stop smoking', 'N07BA', 'bupropion'],
  ['戒酒藥', '戒酒用藥', 'drugs for alcohol dependence', 'N07BB'],
  ['疫苗 vaccine vaccines', '疫苗', 'vaccines', 'J07'],
  ['流感疫苗', '流感疫苗', 'influenza vaccines', 'J07BB'],
  ['青春痘藥 痘痘藥', '青春痘用藥', 'acne drugs', 'D10'],
  ['生髮藥 落髮藥 掉髮藥 禿頭藥', '落髮用藥', 'hair-loss drugs', 'D11AX01 D11AX10', 'minoxidil'],
  ['降鉀藥 降血鉀藥', '降血鉀藥', 'potassium binders', 'V03AE01 V03AE09 V03AE10'],
  ['降磷藥 磷結合劑', '降血磷藥', 'phosphate binders', 'V03AE02 V03AE03 V03AE04 V03AE05 V03AE06 V03AE07 V03AE08'],
  ['lmwh lmwhs 低分子量肝素', '低分子量肝素（LMWH）', 'low-molecular-weight heparins', 'B01AB04 B01AB05 B01AB06 B01AB07 B01AB10'],
  ['tzd tzds', 'TZD 降血糖藥', 'thiazolidinediones', 'A10BG', 'pioglitazone rosiglitazone'],
  ['sulfonylurea sulfonylureas 磺醯尿素類 磺醯脲類', '磺醯尿素類降血糖藥', 'sulfonylureas', 'A10BB'],
  ['laba labas', 'LABA（長效乙二型支氣管擴張劑）', 'long-acting beta-2 agonists', 'R03AC12 R03AC13 R03AC18 R03AC19 R03AK R03AL', ''],
  ['saba sabas', 'SABA（短效乙二型支氣管擴張劑）', 'short-acting beta-2 agonists', 'R03AC02 R03AC03 R03AC04 R03AL01 R03AL02'],
  ['lama lamas', 'LAMA（長效抗膽鹼支氣管擴張劑）', 'long-acting muscarinic antagonists', 'R03BB04 R03BB05 R03BB06 R03BB07 R03AL03 R03AL04 R03AL05 R03AL06 R03AL07 R03AL08 R03AL09 R03AL11 R03AL12'],
  ['ics', 'ICS（吸入型類固醇）', 'inhaled corticosteroids', 'R03BA R03AK R03AL08 R03AL09 R03AL11 R03AL12'],
  ['tca tcas 三環抗憂鬱藥', '三環抗憂鬱藥（TCA）', 'tricyclic antidepressants', 'N06AA'],
  ['maoi maois', 'MAO 抑制劑', 'MAO inhibitors', 'N06AF N06AG N04BD'],
  ['nph', 'NPH 中效胰島素', 'NPH insulin', 'A10AC'],
  ['epo esa 紅血球生成素', '紅血球生成素（EPO）', 'erythropoietins', 'B03XA01 B03XA02 B03XA03'],
  ['gcsf 白血球生長激素', 'G-CSF（白血球生長激素）', 'G-CSF', 'L03AA'],
  ['ifn interferon interferons 干擾素', '干擾素', 'interferons', 'L03AB'],
  ['ivig', '免疫球蛋白注射劑（IVIG）', 'immunoglobulin for infusion', 'J06BA'],
  ['hbig', 'B 型肝炎免疫球蛋白', 'hepatitis B immunoglobulin', 'J06BB04'],
  ['5asa', '5-ASA 腸炎用藥', '5-ASA drugs', 'A07EC'],
  ['pde5 pde5i|pde5 inhibitor|pde5 inhibitors', 'PDE5 抑制劑', 'PDE5 inhibitors', '', 'sildenafil tadalafil vardenafil avanafil'],
  ['gnrh', 'GnRH 類荷爾蒙', 'GnRH analogues', 'L02AE H01CA H01CC'],
  ['壯陽藥', '勃起功能障礙用藥', 'erectile dysfunction drugs', 'G04BE'],
  ['攝護腺藥 前列腺藥', '攝護腺肥大用藥', 'BPH drugs', 'G04C'],
  ['免疫抑制劑 immunosuppressant immunosuppressants', '免疫抑制劑', 'immunosuppressants', 'L04'],
  ['pd1 pdl1 antipd1 antipdl1 pd1抑制劑 pdl1抑制劑', 'PD-1／PD-L1 抑制劑', 'PD-1 / PD-L1 inhibitors', 'L01FF'],
  ['免疫檢查點抑制劑 免疫療法|checkpoint inhibitor|checkpoint inhibitors', '免疫檢查點抑制劑', 'immune checkpoint inhibitors', 'L01FF', 'ipilimumab tremelimumab'],
  ['egfr', 'EGFR 標靶藥', 'EGFR-targeted drugs', 'L01EB L01FE', 'amivantamab'],
  ['her2', 'HER2 標靶藥', 'HER2-targeted drugs', 'L01FD L01EH', 'trastuzumab pertuzumab'],
  ['alk', 'ALK 抑制劑', 'ALK inhibitors', 'L01ED'],
  ['btk', 'BTK 抑制劑', 'BTK inhibitors', 'L01EL'],
  ['cdk46 cdk4/6', 'CDK4/6 抑制劑', 'CDK4/6 inhibitors', '', '*ciclib'],
  ['parp', 'PARP 抑制劑', 'PARP inhibitors', '', '*parib'],
  ['jak', 'JAK 抑制劑', 'JAK inhibitors', 'L04AF L01EJ D11AH08', 'ruxolitinib'],
  ['tnf antitnf 腫瘤壞死因子抑制劑 腫瘤壞死因子阻斷劑', 'TNF 抑制劑', 'TNF inhibitors', 'L04AB'],
  ['vegf antivegf', '抗 VEGF 藥', 'anti-VEGF drugs', '', 'bevacizumab ramucirumab aflibercept ranibizumab faricimab brolucizumab'],
  ['pcsk9', 'PCSK9 降血脂針劑', 'PCSK9 inhibitors', 'C10AX13 C10AX14 C10AX16'],
  ['cgrp', 'CGRP 偏頭痛用藥', 'CGRP migraine drugs', 'N02CD'],
  ['triptan triptans', 'triptan 類偏頭痛藥', 'triptans', 'N02CC'],
  ['benzodiazepine benzodiazepines bzd bzds 苯二氮平 苯二氮平類', '苯二氮平類（BZD）', 'benzodiazepines', 'N05BA N05CD N03AE'],
  ['zdrug zdrugs', 'Z-drug 安眠藥', 'Z-drugs', 'N05CF'],
  ['bisphosphonate bisphosphonates 雙磷酸鹽 雙磷酸鹽類', '雙磷酸鹽類', 'bisphosphonates', 'M05BA M05BB'],
  ['quinolone quinolones fluoroquinolone fluoroquinolones', 'quinolone 類抗生素', 'fluoroquinolones', 'J01M'],
  ['cephalosporin cephalosporins 頭孢 頭孢菌素 頭孢子菌素', '頭孢菌素', 'cephalosporins', 'J01DB J01DC J01DD J01DE J01DI'],
  ['penicillins 青黴素 青黴素類 盤尼西林 盤尼西林類', '青黴素類', 'penicillins', 'J01C'],
  ['macrolide macrolides 巨環類', '巨環類抗生素', 'macrolides', 'J01FA'],
  ['carbapenem carbapenems', 'carbapenem 類抗生素', 'carbapenems', 'J01DH'],
  ['mra mras', '礦物皮質素受體拮抗劑（MRA）', 'mineralocorticoid receptor antagonists', 'C03DA'],
  ['arni', 'ARNI 心衰竭用藥', 'ARNI', '', 'sacubitril'],
].map(([w, zh, en, atc, ing, wide, or]) => { const c = { w, zh, en, atc: atc ? atc.split(' ') : [], ing: ing || '' }; if (or) c.or = or.split(' '); if (wide) c.wide = { ...c, zh: zh.replace('全身性', ''), en: en.replace('systemic ', ''), atc: [...c.atc, ...wide.split(' ')] }; return c; });
/* Dosage forms as people say them: [words, label zh, label en, matches this form, but not this one]. A form counts when the form on
   record is of that kind, or the product's name holds the word. */
const FORMS = [
  ['針劑 針 打針 注射 注射針 注射劑 注射液 注射液劑 針筒 點滴 injection injections injectable', '注射劑', 'injections', /注射|輸注|點滴/, /口服/],
  ['錠劑 錠 藥錠 藥片 藥丸 片劑 tablet tablets', '錠劑', 'tablets', /錠|丸/, /陰道|外用|眼/],
  ['膠囊 膠囊劑 capsule capsules', '膠囊', 'capsules', /膠囊/, /空膠囊|吸入|陰道/],
  ['口服 口服藥 內服 內服藥 oral', '口服藥', 'drugs taken by mouth', /錠|丸|膠囊|內服|口服|口溶|口含|糖漿|酏|懸液|顆粒|散劑|咀嚼/, /陰道|外用|注射|吸入|眼|耳|鼻|空膠囊|滅菌|無菌/],
  ['糖漿 糖漿劑 口服液 口服液劑 內服液 內服液劑 水劑 液體 syrup syrups', '糖漿與口服液', 'syrups and oral liquids', /糖漿|內服液|口服液|口服懸|內服乳|酏|^懸液|懸液用|懸浮液用|溶液用|口服溶/, /注射/],
  ['藥水', '液體藥', 'liquids', /糖漿|液|酏|滴|漱口|洗劑/, /注射|輸注|透析|吸入|膠囊|原料|氣體/],
  ['藥膏 擦的藥 擦劑 乳膏 乳膏劑 軟膏 軟膏劑 cream creams ointment ointments', '藥膏', 'creams and ointments', /膏|凝膠|乳膠|霜/, /眼|陰道|口|鼻|內服|牙|注射|藥膠布|原料/],
  ['外用 外用藥 topical', '外用藥', 'topical drugs', /膏|凝膠|乳膠|霜|外用|洗劑|洗髮|貼|藥膠布|藥布|擦/, /眼|陰道|口|內服|鼻|注射|牙|原料/],
  ['眼藥水 眼藥 眼滴劑 點眼 點眼劑 點眼液 點眼液劑 眼用 eyedrop eyedrops', '眼用藥', 'eye drops and ointments', /眼/],
  ['眼藥膏 眼膏', '眼藥膏', 'eye ointments', /眼.*(膏|凝膠)/],
  ['耳藥水 耳滴劑 點耳 點耳液', '耳用藥', 'ear drops', /耳/],
  ['鼻噴劑 噴鼻劑 鼻用 鼻噴 nasal', '鼻用藥', 'nasal drugs', /鼻/],
  ['吸入劑 吸入 吸劑 吸入器 inhaler inhalers inhaled', '吸入劑', 'inhalers', /吸入|氣化噴霧/, /鼻|外用/],
  ['噴劑 噴霧劑 噴霧 spray sprays', '噴劑', 'sprays', /噴/],
  ['貼片 貼片劑 貼布 貼劑 藥布 酸痛貼布 patch patches', '貼片', 'patches', /貼|藥膠布|藥布/],
  ['栓劑 塞劑 肛門塞劑 suppository suppositories', '栓劑', 'suppositories', /栓/],
  ['陰道塞劑 陰道用 陰道錠', '陰道用藥', 'vaginal drugs', /陰道/],
  ['藥粉 粉劑 散劑 顆粒 顆粒劑 granules powder', '粉與顆粒', 'powders and granules', /散劑|粉劑|顆粒/, /注射|吸入|透析|原料|膠囊|錠|外用/],
  ['漱口水 漱口劑 mouthwash', '漱口水', 'mouthwashes', /漱口/],
  ['長效 長效型 長效劑型 緩釋', '長效劑型', 'extended-release forms', /持續|長效|緩釋/],
].map(([w, zh, en, re, no]) => ({ w: w.split(' '), zh, en, hit: (v) => re.test(v) && !(no && no.test(v)) }));
const FORM_IX = new Map(FORMS.flatMap((x) => x.w.map((w) => [TW.fold(w), x])));
// who it is for: rarely on record, so the first word to go when nothing has all of them
const KID = new Set('兒童 小孩 小朋友 幼兒 嬰兒 嬰幼兒 寶寶 小兒 children child kids kid pediatric infant infants'.split(' '));
// with a kind of drug or an ingredient, a child's word puts what a child can swallow first; it never says a drug suits children
const KID_NM = /兒童|小兒|幼兒|嬰|寶寶|child|pa?ediatric|infant/, KID_FM = /糖漿|內服液|內服乳|內服顆粒|口服液|口服懸|口服溶|^懸液|懸浮液用|^懸浮液|溶液用|^液劑|^滴劑|^溶液劑|^顆粒|栓劑/, KID_NO = /注射|陰道|眼|耳|鼻|吸入|外用|滅菌|透析/;
const kidRank = (form, zh, en) => (KID_NM.test(zh) || KID_NM.test(en) ? 60 : 0) + (KID_FM.test(form || '') && !KID_NO.test(form) ? 40 : 0);
// medicines for rare diseases: on record as the kind of licence (衛部罕藥輸…)
const RARE = new Set('孤兒藥 孤兒藥品 罕藥 罕病 罕病藥 罕病用藥 罕見病 罕見病用藥 罕見疾病 罕見疾病藥 罕見疾病藥物 罕見疾病用藥 orphan orphans'.split(' ')), RARE2 = new Set(['orphan drug', 'orphan drugs', 'rare disease', 'rare diseases']), isRare = (f) => !!f && /罕/.test(f[F.licence] || '');
// not in these data at all
const TCM = new Set('中藥 中藥材 中草藥 中成藥 科學中藥 漢方 漢方藥 草藥 tcm'.split(' '));
// a chapter of the rules: 2.6.1 as it stands; with one dot (8.2, also a strength) only where it is called a rule
function ruleOf(t, before) {
  const m = t.match(/^((?:健保)?(?:給付)?規定)?(第)?(\d{1,2}(?:\.\d{1,3})+)(\.?)([節章條項]?)$/); if (!m) return null;
  return m[1] || m[2] || m[4] || m[5] || RULE_W.test(before || '') || m[3].split('.').length > 2 ? m[3] + '.' : null;
}
const RULE_W = /^((健保)?給付規定|健保規定|規定|chapter|rules?)$/;
const inRule = (r, no) => String(r[N.ruleChapters] || '').split(',').some((c) => c.startsWith(no));
// 最貴, 最便宜: an order, not a word to look for
const ORD = [['pd', /(?:健保|支付|給付|藥)*(?:價格?|價錢)?最(?:貴|高價)的?(?:藥品?(?=\s|$))?|(?:健保|支付|給付|藥)*價格?最高的?(?:藥品?(?=\s|$))?|\b(?:the )?(?:most expensive|highest[ -]price[ds]?|priciest)(?: drugs?)?\b/], ['pa', /(?:健保|支付|給付|藥)*(?:價格?|價錢)?最(?:便宜|低價)的?(?:藥品?(?=\s|$))?|(?:健保|支付|給付|藥)*價格?最低的?(?:藥品?(?=\s|$))?|\b(?:the )?(?:cheapest|lowest[ -]price[ds]?)(?: drugs?)?\b/]];
function ordOf(q = Qfix || Q) {
  if (!q || Q === literalQ) return null;
  const s = TW.fold(q); for (const [k, re] of ORD) { const m = s.match(re); if (m && m[0].trim()) return { k, said: m[0].trim(), rest: (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim() }; }
  return null;
}
const AUD = new Set('兒童 小孩 小朋友 幼兒 嬰兒 嬰幼兒 寶寶 大人 成人 老人 長者 男性 女性 children child kids adult adults'.split(' '));
// Chinese ingredient names, the forms used here and in China, to the names written in the lists
const ING_ZH = '阿斯匹靈=aspirin,acetylsalicylic 阿司匹林=aspirin,acetylsalicylic 阿斯匹林=aspirin,acetylsalicylic 乙醯胺酚=acetaminophen,paracetamol 撲熱息痛=acetaminophen,paracetamol 布洛芬=ibuprofen 萘普生=naproxen 雙氯芬酸=diclofenac 塞來昔布=celecoxib 曲馬多=tramadol 二甲雙胍=metformin 格列美脲=glimepiride 格列齊特=gliclazide 西格列汀=sitagliptin 西他列汀=sitagliptin 利格列汀=linagliptin 恩格列淨=empagliflozin 達格列淨=dapagliflozin 司美格魯肽=semaglutide 利拉魯肽=liraglutide 替爾泊肽=tirzepatide 阿托伐他汀=atorvastatin 瑞舒伐他汀=rosuvastatin 辛伐他汀=simvastatin 普伐他汀=pravastatin 匹伐他汀=pitavastatin 氨氯地平=amlodipine 硝苯地平=nifedipine 氯沙坦=losartan 纈沙坦=valsartan 奧美沙坦=olmesartan 替米沙坦=telmisartan 美托洛爾=metoprolol 比索洛爾=bisoprolol 阿替洛爾=atenolol 氫氯噻嗪=hydrochlorothiazide 呋塞米=furosemide 螺內酯=spironolactone 地高辛=digoxin 氯吡格雷=clopidogrel 替格瑞洛=ticagrelor 華法林=warfarin 利伐沙班=rivaroxaban 阿哌沙班=apixaban 達比加群=dabigatran 奧美拉唑=omeprazole 埃索美拉唑=esomeprazole 蘭索拉唑=lansoprazole 泮托拉唑=pantoprazole 雷貝拉唑=rabeprazole 法莫替丁=famotidine 多潘立酮=domperidone 阿莫西林=amoxicillin 安莫西林=amoxicillin 頭孢氨苄=cephalexin,cefalexin 阿奇黴素=azithromycin 克拉黴素=clarithromycin 左氧氟沙星=levofloxacin 環丙沙星=ciprofloxacin 奧司他韋=oseltamivir 阿昔洛韋=acyclovir,aciclovir 西替利嗪=cetirizine 氯雷他定=loratadine 孟魯司特=montelukast 唑吡坦=zolpidem 佐匹克隆=zopiclone 阿普唑侖=alprazolam 地西泮=diazepam 勞拉西泮=lorazepam 氯硝西泮=clonazepam 舍曲林=sertraline 氟西汀=fluoxetine 帕羅西汀=paroxetine 艾司西酞普蘭=escitalopram 文拉法辛=venlafaxine 度洛西汀=duloxetine 喹硫平=quetiapine 奧氮平=olanzapine 利培酮=risperidone 加巴噴丁=gabapentin 普瑞巴林=pregabalin 別嘌醇=allopurinol 非布司他=febuxostat 秋水仙素=colchicine 秋水仙鹼=colchicine 潑尼松龍=prednisolone 地塞米松=dexamethasone 左甲狀腺素=levothyroxine 甲氨蝶呤=methotrexate 羥氯喹=hydroxychloroquine 嗎啡=morphine';
const termKey = (s) => TW.fold(s).replace(/[-‐–]/g, '').trim();
const TERM_IX = new Map(), termSet = (w, c) => TERM_IX.set(TW.fold(w), c);
TERMS.forEach((c) => {
  // words are split by spaces; a part after | is one phrase of several words, unless it holds Chinese at its end
  c.w.split('|').forEach((part, i) => {
    if (!i) { part.split(' ').forEach((x) => termSet(x, c)); return; }
    const m = part.match(/^(.*?)(?: (\S*[^\x00-\x7f]\S*))?$/); termSet(m[1], c); if (m[2]) termSet(m[2], c);
  });
});
// 降血壓藥 and 抗凝血劑 are also typed without their last character. Only words for what a drug does: a disease (糖尿病, 氣喘)
// stays a search of the indications
[...TERM_IX].forEach(([w, c]) => { const m = w.match(/^([抗降止退鎮化祛助安利制減避壯軟消免肌][^\x00-\x7f]+)[藥劑]$/); if (m && !TERM_IX.has(m[1])) TERM_IX.set(m[1], c); });
ING_ZH.split(' ').forEach((x) => { const [zh, en] = x.split('='), list = en.split(','); termSet(zh, { zh: list[0], en: list[0], atc: [], ing: list.join(' '), one: true }); });
/* Shorthand in Latin letters, looked up as the ingredient. AKA: [abbreviations, ingredient, how the lists write it (default: the same), ATC
   codes, what else it is used for]. BRAND: names known from abroad under which nothing is sold here (checked against RxNorm where it still lists them); without
   them "Claritin" is one letter away from Claricin, an antibiotic. A + means all of them, _ a space. */
const AKA = [
  ['ntg gtn', 'nitroglycerin', 'nitroglycerin glyceryl_trinitrate'], ['mmf', 'mycophenolate mofetil', 'mycophenolate_mofetil'], ['tpa rtpa', 'alteplase', 'alteplase', 'B01AD02'],
  ['inh', 'isoniazid'], ['rif rmp', 'rifampicin', 'rifampicin rifampin'], ['pza', 'pyrazinamide'], ['emb', 'ethambutol'],
  ['6mp', 'mercaptopurine'], ['mtx', 'methotrexate'], ['5fu', 'fluorouracil'], ['hcq', 'hydroxychloroquine'], ['ssz', 'sulfasalazine'],
  ['vpa', 'valproic acid', 'valpro divalproex'], ['cbz', 'carbamazepine'], ['ltg', 'lamotrigine'], ['pht', 'phenytoin'], ['lev', 'levetiracetam', '', '', 'levofloxacin'],
  ['txa', 'tranexamic acid', 'tranexamic'], ['ufh', 'heparin', '', 'B01AB01'], ['asa', 'aspirin', 'aspirin acetylsalicylic acetyl_salicylic'], ['apap', 'acetaminophen', 'acetaminophen paracetamol'],
  ['cddp', 'cisplatin'], ['lohp', 'oxaliplatin'], ['cpt11', 'irinotecan'], ['vcr', 'vincristine'], ['vp16', 'etoposide'], ['ctx', 'cyclophosphamide', '', '', 'ceftriaxone cefotaxime'], ['il2', 'aldesleukin'],
  ['atg', 'antithymocyte globulin', 'thymocyte antilymphocyte', 'L04AA03 L04AA04'], ['csa', 'cyclosporin', 'cyclosporin ciclosporin'], ['fk506 tac', 'tacrolimus'], ['aza', 'azathioprine', '', '', 'azacitidine'],
  ['ptu', 'propylthiouracil'], ['mmi', 'methimazole', 'methimazole thiamazole'], ['nac', 'acetylcysteine', 'acetylcysteine acetyl_cysteine'], ['udca', 'ursodeoxycholic acid', 'ursodeoxycholic ursodiol'],
  ['tmpsmx smxtmp smztmp tmp/smx smx/tmp', 'sulfamethoxazole + trimethoprim', 'sulfamethoxazole+trimethoprim'], ['vcm', 'vancomycin'], ['tzp', 'piperacillin + tazobactam', 'piperacillin+tazobactam'],
  ['azt', 'zidovudine'], ['tdf', 'tenofovir disoproxil', 'tenofovir_disoproxil'], ['taf', 'tenofovir alafenamide', 'tenofovir_alafenamide'], ['etv', 'entecavir'],
  ['hctz', 'hydrochlorothiazide'], ['isdn', 'isosorbide dinitrate', 'isosorbide_dinitrate'], ['ismn', 'isosorbide mononitrate', 'isosorbide_mononi isosorbide-5-mononi isosorbide_5-mononi'],
  ['ddavp', 'desmopressin'], ['adh', 'vasopressin', 'vasopressin argipressin', '', 'desmopressin terlipressin'], ['lt4', 'levothyroxine', 'levothyroxine thyroxine'],
  ['mgo', 'magnesium oxide', 'magnesium_oxide'], ['mgso4', 'magnesium sulfate', 'magnesium_sulfate magnesium_sulphate'], ['nahco3', 'sodium bicarbonate', 'sodium_bicarbonate'], ['kcl', 'potassium chloride', 'potassium_chloride'],
  ['caco3', 'calcium carbonate', 'calcium_carbonate'], ['cacl2', 'calcium chloride', 'calcium_chloride'], ['feso4', 'ferrous sulfate', 'ferrous_sulfate ferrous_sulphate'],
];
const BRAND = 'tylenol=acetaminophen|paracetamol claritin=loratadine mucinex=guaifenesin pepcid=famotidine protonix=pantoprazole prilosec=omeprazole prevacid=lansoprazole aciphex=rabeprazole lopressor=metoprolol toprol=metoprolol coreg=carvedilol tenormin=atenolol inderal=propranolol zestril=lisinopril prinivil=lisinopril vasotec=enalapril altace=ramipril benicar=olmesartan bumex=bumetanide klonopin=clonazepam valium=diazepam ambien=zolpidem restoril=temazepam lunesta=eszopiclone celexa=citalopram lexapro=escitalopram paxil=paroxetine prozac=fluoxetine desyrel=trazodone elavil=amitriptyline compazine=prochlorperazine phenergan=promethazine reglan=metoclopramide levaquin=levofloxacin biaxin=clarithromycin keflex=cephalexin|cefalexin omnicef=cefdinir rocephin=ceftriaxone flagyl=metronidazole macrobid=nitrofurantoin bactrim=sulfamethoxazole+trimethoprim septra=sulfamethoxazole+trimethoprim proair=salbutamol|albuterol proventil=salbutamol|albuterol advair=fluticasone+salmeterol flovent=fluticasone@R03BA05 flonase=fluticasone@R01AD08 zyrtec=cetirizine benadryl=diphenhydramine sudafed=pseudoephedrine levitra=vardenafil flomax=tamsulosin vicodin=hydrocodone+acetaminophen percocet=oxycodone+acetaminophen ultram=tramadol ultracet=tramadol+acetaminophen|paracetamol duragesic=fentanyl motrin=ibuprofen aleve=naproxen naprosyn=naproxen toradol=ketorolac antabuse=disulfiram namenda=memantine imitrex=sumatriptan maxalt=rizatriptan depakote=valpro|divalproex tegretol=carbamazepine adderall=amphetamine strattera=atomoxetine synthroid=levothyroxine|thyroxine glucotrol=glipizide farxiga=dapagliflozin invokana=canagliflozin novolog=insulin_aspart zocor=simvastatin pravachol=pravastatin zetia=ezetimibe effient=prasugrel coumadin=warfarin savaysa=edoxaban lovenox=enoxaparin boniva=ibandron actonel=risedron flexeril=cyclobenzaprine robaxin=methocarbamol zanaflex=tizanidine lioresal=baclofen chantix=varenicline tums=calcium_carbonate@A02AC01 pepto=bismuth imodium=loperamide miralax=macrogol@A06AD15 colace=docusate@A06AA02 deltasone=prednisone decadron=dexamethasone zyloprim=allopurinol uloric=febuxostat colcrys=colchicine cardura=doxazosin hytrin=terazosin detrol=tolterodine myrbetriq=mirabegron narcan=naloxone afrin=oxymetazoline@R01AA05 zantac=ranitidine zepbound=tirzepatide ranexa=ranolazine zestoretic=lisinopril+hydrochlorothiazide prinzide=lisinopril+hydrochlorothiazide lotensin=benazepril pacerone=amiodarone procardia=nifedipine calan=verapamil demadex=torsemide|torasemide zebeta=bisoprolol betapace=sotalol bystolic=nebivolol tekturna=aliskiren welchol=colesevelam tikosyn=dofetilide trintellix=vortioxetine vyvanse=lisdexamfetamine belsomra=suvorexant lortab=hydrocodone+acetaminophen vicoprofen=hydrocodone+ibuprofen sular=nisoldipine tradjenta=linagliptin micronase=glyburide|glibenclamide dramamine=dimenhydrinate antivert=meclizine unisom=doxylamine excedrin=acetaminophen|paracetamol+aspirin+caffeine tagamet=cimetidine axid=nizatidine carafate=sucralfate levsin=hyoscyamine lomotil=diphenoxylate+atropine lialda=mesalazine|mesalamine azulfidine=sulfasalazine rheumatrex=methotrexate ceftin=cefuroxime cefzil=cefprozil suprax=cefixime vibramycin=doxycycline periactin=cyproheptadine atarax=hydroxyzine clarinex=desloratadine astelin=azelastine rhinocort=budesonide@R01AD05 qvar=beclomethasone@R03BA01 tessalon=benzonatate delsym=dextromethorphan niaspan=niacin|nicotinic zaroxolyn=metolazone capoten=captopril avapro=irbesartan tiazac=diltiazem rythmol=propafenone norflex=orphenadrine relafen=nabumetone lodine=etodolac daypro=oxaprozin relpax=eletriptan zomig=zolmitriptan sonata=zaleplon cogentin=benztropine|benzatropine artane=trihexyphenidyl razadyne=galantamine lithobid=lithium uroxatral=alfuzosin rapaflo=silodosin urispas=flavoxate pyridium=phenazopyridine rogaine=minoxidil@D11AX01 dyazide=triamterene+hydrochlorothiazide maxzide=triamterene+hydrochlorothiazide pamelor=nortriptyline sinequan=doxepin anafranil=clomipramine thorazine=chlorpromazine mellaril=thioridazine dilaudid=hydromorphone demerol=meperidine|pethidine fioricet=butalbital+acetaminophen kaopectate=bismuth cleocin=clindamycin macrodantin=nitrofurantoin levoxyl=levothyroxine|thyroxine cytomel=liothyronine tapazole=methimazole|thiamazole orinase=tolbutamide prandin=repaglinide starlix=nateglinide';
// sold here under a name that is another drug abroad
const FOREIGN = BRAND.split(' ').map((x) => x.split('=')[0]);
const NAMESAKE = { tricor: 'fenofibrate', norco: 'hydrocodone + acetaminophen', soma: 'carisoprodol', skelaxin: 'metaxalone' };
AKA.forEach(([w, name, ing, atc, or]) => { const c = { zh: name, en: name, atc: atc ? atc.split(' ') : [], ing: atc && !ing ? '' : ing || name, one: true, or: or ? or.split(' ') : null }; w.split(' ').forEach((x) => { if (!TERM_IX.has(x)) TERM_IX.set(x, c); }); });
/* Names of the same drugs in China, where the characters differ from the ones used here. Only names whose ingredient was looked up are given one
   (checked 2026-12); the others in CN_ASK are known to be such names and are never "corrected" into a drug sold here that looks alike. */
const CN_BRAND = '優甲樂=levothyroxine|thyroxine 波立維=clopidogrel 可定=rosuvastatin 絡活喜=amlodipine 代文=valsartan 科素亞=losartan 安博維=irbesartan 美卡素=telmisartan 達美康=gliclazide 亞莫利=glimepiride 格華止=metformin 歐唐寧=linagliptin 歐唐靜=empagliflozin 安達唐=dapagliflozin 諾和力=liraglutide 耐信=esomeprazole 洛賽克=omeprazole 波利特=rabeprazole 嗎丁啉=domperidone 易蒙停=loperamide 開瑞坦=loratadine 仙特明=cetirizine 順爾寧=montelukast 萬托林=salbutamol|albuterol 必理通=acetaminophen|paracetamol 芬必得=ibuprofen 扶他林=diclofenac 西樂葆=celecoxib 希舒美=azithromycin 達菲=oseltamivir 拜復樂=moxifloxacin 左洛復=sertraline 來士普=escitalopram 欣百達=duloxetine 思諾思=zolpidem 再普樂=olanzapine 思瑞康=quetiapine 安律凡=aripiprazole 德巴金=valpro 開浦蘭=levetiracetam 安理申=donepezil 易倍申=memantine 保法止=finasteride 萬艾可=sildenafil 希愛力=tadalafil 艾力達=vardenafil 泰畢全=dabigatran 博路定=entecavir 韋瑞德=tenofovir_disoproxil 格列衛=imatinib 特羅凱=erlotinib 易瑞沙=gefitinib 泰瑞沙=osimertinib 赫賽汀=trastuzumab 安維汀=bevacizumab 美羅華=rituximab 可瑞達=pembrolizumab 歐狄沃=nivolumab 修美樂=adalimumab 恩利=etanercept 諾和銳=insulin_aspart 諾和龍=repaglinide 拜新同=nifedipine 倍他樂克=metoprolol 康忻=bisoprolol 怡諾思=venlafaxine 賽樂特=paroxetine 舒利迭=fluticasone+salmeterol 信必可=budesonide+formoterol';
const CN_ASK = new Set('拜糖平 傲坦 捷諾維 諾和泰 達克普隆 思密達 思力華 泰諾林 安康信 佳樂定 密固達 保列治 艾樂妥 諾欣妥 賀普丁 愛若華 驍悉 新山地明 來得時 毓婷 施慧達'.split(' '));
[...BRAND.split(' '), ...CN_BRAND.split(' ')].forEach((x) => { const [w, v] = x.split('='), [ing, atc] = v.split('@'), name = ing.split('+').map((p) => p.split('|')[0].replace('_', ' ')).join(' + ').replace(/\bvalpro\b/, 'valproate').replace(/dron$/, 'dronate'); TERM_IX.set(w, { zh: name, en: name, atc: atc ? [atc] : [], ing: atc ? '' : ing, one: true, brand: true, cn: !/^[a-z]/.test(w) }); });
// said in one word, looked up as two
const EXPAND = { 骨鬆針: '骨鬆藥 針劑', 骨質疏鬆針: '骨鬆藥 針劑', 瘦瘦針劑: '瘦瘦針', 過敏針: '過敏藥 針劑', 止痛針: '止痛藥 針劑', 止吐針: '止吐藥 針劑', 退燒針: '退燒藥 針劑' };
// one pattern per ingredient that has to be there
const ingRes = (c) => c.res || (c.res = c.ing ? c.ing.split('+').map((p) => new RegExp(p.split(/[ |]/).map((x) => (x[0] === '*' ? x.slice(1) : '(?:^|[^a-z])' + x.replace(/_/g, ' '))).join('|'))) : []);
const ingRe = (c) => ingRes(c)[0] || /(?!)/;
const ASCII = /^[\x20-\x7e]+$/;
let literalQ = null;      // the query its reader asked to take word for word
let indQ = null;          // the query whose indication-only matches are unfolded
// words that add nothing after a class name: PD-1 抑制劑, statin drugs
const TERM_TAIL = /^(抑制劑|促效劑|阻斷劑|拮抗劑|標靶藥?|類|類?藥物?|用藥|inhibitors?|agonists?|antagonists?|blockers?|drugs?)$/;
// the words of the query, those with a meaning of their own gathered (longest first) into { t, c } (a class or ingredient), { t, ill }, { t, ctl } or { t, fm }
/* A strength is written in many ways (20MG, 20 mg, 20毫克, 20公絲): 20mg finds them all, and 5mg does not find 15mg or 2.5mg. */
const ST_UNIT = [['mg', '毫克', '公絲'], ['mcg', 'ug', 'μg', '微克', '公忽'], ['g', 'gm', '公克'], ['ml', '毫升', '公撮']], stRe = new Map();
function strength(t) {
  if (!/^\d/.test(t)) return null;
  if (!stRe.has(t)) { const m = t.match(/^(\d+(?:\.\d+)?)([a-zμ]+|[\u4e00-\u9fff]+)$/), u = m && ST_UNIT.find((x) => x.includes(m[2])); stRe.set(t, u ? new RegExp('(^|[^\\d.])' + m[1].replace('.', '\\.') + '(\\.0+)?\\s*(' + u.join('|') + ')(?![a-z])') : null); }
  return stRe.get(t);
}
const hasWord = (h, t) => { const re = strength(t); return re ? re.test(h) : h.includes(t); };
function plan(toks) {
  toks = toks.reduce((a, t) => { const p = a[a.length - 1]; if (p && /^\d+(\.\d+)?$/.test(p) && ST_UNIT.some((u) => u.includes(t))) a[a.length - 1] = p + t; else a.push(t); return a; }, []);
  if (Q === literalQ) return toks.map((t) => ({ t }));
  toks = toks.flatMap((t) => (EXPAND[t] ? EXPAND[t].split(' ') : [t]));
  const rules = toks.map((t, i) => ruleOf(t, toks[i - 1])); toks = toks.filter((t, i) => !(rules[i + 1] && RULE_W.test(t)));
  const out = [];
  for (let i = 0; i < toks.length;) {
    let n = Math.min(3, toks.length - i), hit = null;
    for (; n > 0 && !hit; n--) { const t = toks.slice(i, i + n).join(' '), k = termKey(t), c = TERM_IX.get(k), ctl = c ? null : ctlOf(k), ill = c || ctl ? null : illOf(k); rare = RARE.has(k) || RARE2.has(t); hit = rare ? { t, rare, n } : c ? { t, c, n } : ctl ? { t, ctl, n } : ill ? { t, ill, n } : null; }
    const rule = hit ? null : ruleOf(toks[i], rules.includes(toks[i].replace(/\.?$/, '.')) ? '規定' : '');
    out.push(hit || (rule ? { t: toks[i], rule } : FORM_IX.has(toks[i]) ? { t: toks[i], fm: FORM_IX.get(toks[i]) } : { t: toks[i] }));
    i += hit ? hit.n : 1;
    while (hit && i < toks.length && TERM_TAIL.test(toks[i])) i++;
  }
  // 抗生素 alone is the systemic ones; 抗生素 眼藥水 takes in the ones for the eye
  if (out.some((p) => p.fm)) out.forEach((p) => { if (p.c && p.c.wide) p.c = p.c.wide; });
  // a form that was named says it better than the child
  else if (out.some((p) => p.c || p.ill || (ASCII.test(p.t) && /[a-z]{3}/.test(p.t) && !KID.has(p.t)))) out.forEach((p) => { if (!p.c && !p.ill && KID.has(p.t)) p.kid = true; });
  return out;
}
/* ---------- illnesses in everyday words ----------
   The indications are written in the words of the licence: 皮蛇 is 帶狀疱疹 there, 蜂窩性組織炎 is 皮膚軟組織感染. [words people type, label zh, label en,
   what the indications say (folded text; a leading group is left out of the match), ATC prefixes of the drugs meant for it, listed first,
   ATC prefixes that count even when the indication does not say so]. Checked against every reimbursed indication. */
const ILL = [
  ['新冠 新冠肺炎 新冠病毒 武漢肺炎 covid covid19', 'COVID-19', 'COVID-19', /covid|新冠|冠狀病毒/, 'J05A J07BN'],
  ['皮蛇 飛蛇 帶狀皰疹', '帶狀疱疹', 'herpes zoster', /帶狀皰疹|帶狀疹/, 'J05AB J07BK'],
  ['蜂窩性組織炎 蜂窩組織炎 蜂窩織炎', '蜂窩組織炎或皮膚軟組織感染', 'cellulitis, or skin and soft-tissue infection', /蜂窩.{0,2}織炎|皮膚.{0,4}軟組織|皮膚.{0,3}[及和與].{0,4}組織.{0,2}感染/, 'J01'],
  ['愛滋病 愛滋 hiv 人類免疫缺乏病毒', '人類免疫缺乏病毒（HIV）', 'HIV', /(^|[^a-z])hiv|愛滋|免疫(?:缺乏|不全)病毒/, 'J05A'],
  ['b肝 b型肝炎 乙肝 乙型肝炎', 'B 型肝炎', 'hepatitis B', /b型.{0,4}肝炎|乙型.{0,2}肝炎|hbv/, 'J05AF J07BC J06BB'],
  ['c肝 c型肝炎 丙肝 丙型肝炎', 'C 型肝炎', 'hepatitis C', /c型.{0,6}肝炎|hcv/, 'J05AP', 'J05AP'],
  ['戒煙 尼古丁 尼古丁成癮', '戒菸', 'stopping smoking', /(^|[^含])戒煙|尼古丁/, 'N07BA N06AX12', 'N07BA'],
  ['甲狀腺低下 甲狀腺功能低下 甲狀腺機能低下 甲狀腺機能減退 甲狀腺功能減退 甲低 甲減', '甲狀腺機能低下', 'hypothyroidism', /(^|[^副])甲狀腺(?:機能|功能|素|激素)?(?:低下|減退|衰退|不足|過低|缺乏)/, 'H03AA'],
  ['甲亢 甲狀腺亢進 甲狀腺機能亢進 甲狀腺功能亢進', '甲狀腺機能亢進', 'hyperthyroidism', /(^|[^副])甲狀腺(?:機能|功能)?亢進/, 'H03B'],
  ['拉肚子 腹瀉 下痢 瀉肚子', '腹瀉、下痢', 'diarrhoea', /腹瀉|下痢|瀉肚/, 'A07'],
  ['酒癮 酒精成癮 酗酒 酒精依賴', '酒精戒斷或依賴', 'alcohol withdrawal or dependence', /酒精?(?:戒斷|成癮|依賴|中毒|癮)|戒酒/, 'N07BB'],
  ['肝癌 肝細胞癌', '肝細胞癌', 'liver cancer', /肝細胞癌|肝癌|肝細胞腫瘤/, 'L01'],
  ['心律不整 心律不齊', '心律不整', 'arrhythmia', /心律不[整齊]|不整律|不整脈|心室性|心[搏博]過速|早期收縮|心房.{0,2}(?:纖維|顫|震)/, 'C01B C07'],
  ['心房顫動 心房纖維顫動 心房震顫', '心房顫動', 'atrial fibrillation', /心房.{0,2}(?:纖維|顫|震)/, 'B01A C01B'],
  ['胃食道逆流 火燒心 胃酸逆流 食道逆流 逆流性食道炎', '胃食道逆流、逆流性食道炎', 'acid reflux', /食道逆流|逆流性.{0,3}食道炎|胃酸逆流|胃灼熱|火燒心/, 'A02B'],
  ['牛皮癬 乾癬 銀屑病', '乾癬（牛皮癬）', 'psoriasis', /牛皮癬|乾癬|銀屑病/, 'D05 L04A'],
  ['灰指甲 甲癬', '甲癬（灰指甲）', 'nail fungus', /甲癬|灰指甲|甲黴菌|指甲.{0,4}黴菌/, 'D01'],
  ['香港腳 足癬', '足癬（香港腳）', 'athlete’s foot', /足癬|香港腳/, 'D01'],
  ['落髮 掉髮 掉頭髮 禿頭 雄性禿 圓形禿 脫髮', '落髮、雄性禿', 'hair loss', /激素性.{0,2}禿|雄性.{0,2}禿|落髮|掉髮|圓禿|圓形禿|禿頭|脫髮/, 'D11AX'],
  ['心絞痛 狹心症', '心絞痛（狹心症）', 'angina', /心絞痛|狹心症/, 'C01D C08 C07'],
  ['高血脂 高膽固醇 膽固醇過高 血脂異常 膽固醇', '高血脂、高膽固醇', 'high cholesterol or lipids', /高血脂|高膽固醇|高脂血|血脂異常|三酸甘油|膽固醇過高|血脂過高/, 'C10'],
  ['憂鬱 憂鬱症 抑鬱症', '憂鬱症', 'depression', /憂鬱|抑鬱|(^|[^躁])鬱症/, 'N06A'],
  ['躁鬱 躁鬱症 雙極性疾患 雙極性情感疾患 躁症', '躁鬱症（雙極性疾患）', 'bipolar disorder', /雙極|躁症|躁鬱|躁期|躁狂/, 'N05A N03'],
  ['思覺失調 精神分裂', '思覺失調症（精神分裂症）', 'schizophrenia', /思覺失調|精神分裂/, 'N05A'],
  ['帕金森 帕金森氏症 帕金森病 巴金森 巴金森氏症', '帕金森氏症', 'Parkinson’s disease', /[帕巴]金森/, 'N04'],
  ['失智 阿茲海默 阿茲海默氏症 阿滋海默 老人癡呆 老年癡呆 癡呆', '失智、阿茲海默症', 'dementia', /失智|阿[茲滋]海默|[癡痴]呆/, 'N06D'],
  ['過動 過動兒 adhd 注意力不足 注意力不足過動症', '注意力不足過動症', 'ADHD', /注意力(?:不足|缺損|缺失|不集中)|過動兒|(^|[^胱])過動症/, 'N06BA'],
  ['流感 流行性感冒', '流行性感冒', 'influenza', /流感(?!.{0,2}嗜血)|流行性感冒(?!.{0,2}嗜血)/, 'J05AH J07BB'],
  ['肺阻塞 copd 慢性阻塞性肺病 慢性阻塞性肺疾病 肺氣腫', '慢性阻塞性肺病', 'COPD', /慢性.{0,3}阻塞性?.{0,3}(?:肺|呼吸|支氣管)|肺氣腫|copd/, 'R03'],
  ['泌尿道感染 尿道感染 尿路感染 尿道炎 膀胱炎 uti', '泌尿道感染', 'urinary tract infection', /(?:泌尿|尿道|尿路).{0,6}(?:感染|發炎)|膀胱炎|尿道炎|腎盂腎?炎/, 'J01'],
  ['攝護腺肥大 前列腺肥大 良性攝護腺肥大', '攝護腺（前列腺）肥大', 'enlarged prostate', /(?:攝護腺|前列腺).{0,3}(?:肥大|增生)/, 'G04C'],
  ['攝護腺癌 前列腺癌', '攝護腺（前列腺）癌', 'prostate cancer', /(?:攝護腺|前列腺).{0,3}(?:癌|腫瘤)/, 'L02'],
  ['陽痿 勃起功能障礙 不舉', '勃起功能障礙', 'erectile dysfunction', /勃起/, 'G04BE'],
  ['經痛 生理痛 月經痛 痛經', '經痛', 'period pain', /(^|[^神])經痛|月經(?:困難|疼痛|痛)|生理痛|痛經/, 'M01A'],
  ['菜花 尖圭濕疣', '生殖器疣', 'genital warts', /生殖器.{0,6}疣|濕疣|尖[形圭銳]/, 'D06BB'],
  ['砂眼 披衣菌', '砂眼、披衣菌感染', 'chlamydia', /砂眼|披衣菌/, 'J01 S01A'],
  ['大腸癌 直腸癌 大腸直腸癌 結腸癌', '大腸直腸癌', 'colorectal cancer', /(?:大腸|直腸|結腸).{0,4}(?:癌|腫瘤)/, 'L01'],
  ['腎癌 腎細胞癌', '腎細胞癌', 'kidney cancer', /腎細胞癌|腎癌/, 'L01'],
  ['肺癌', '肺癌', 'lung cancer', /肺癌|小細胞肺/, 'L01'],
  ['乳癌 乳腺癌', '乳癌', 'breast cancer', /乳癌|乳腺癌|乳房.{0,2}癌/, 'L01 L02'],
  ['血癌 白血病', '白血病（血癌）', 'leukaemia', /白血病|血癌/, 'L01'],
  ['淋巴癌 淋巴瘤', '淋巴瘤', 'lymphoma', /淋巴[瘤癌]|淋巴球?細胞瘤/, 'L01'],
  ['腸躁 大腸激躁 激躁性大腸 腸激躁 大腸躁鬱症', '大腸激躁症', 'irritable bowel', /激躁性?.{0,2}(?:大腸|腸|結腸)|腸.{0,2}[激急]?躁|過敏性(?:大腸|結腸)/, 'A03'],
  ['暈眩 眩暈 頭暈 梅尼爾氏症 梅尼爾', '暈眩', 'vertigo', /暈眩|眩暈|頭暈|梅尼[爾艾]/, 'N07C'],
  ['低血鉀 低鉀 缺鉀', '低血鉀', 'low potassium', /鉀缺乏|血鉀過低|低血?鉀|缺鉀|鉀離子(?:缺乏|過低)/, 'A12B'],
  ['高血鉀 高鉀', '高血鉀', 'high potassium', /高血?鉀|血鉀過高/, 'V03AE'],
  ['高血磷 高磷', '高血磷', 'high phosphate', /高血?磷|血磷過高/, 'V03AE'],
  ['五十肩 冰凍肩 沾黏性肩關節囊炎', '肩關節周圍炎（五十肩）', 'frozen shoulder', /肩關節.{0,2}周圍炎|肩周炎|五十肩|上腕肩/, 'M01A'],
  ['嘴破 口腔潰瘍 口瘡 口內炎', '口內炎、口腔潰瘍', 'mouth ulcers', /口內炎|口腔.{0,4}(?:炎|潰瘍)|口瘡|嘴破/, 'A01'],
  ['青春痘 痘痘 痤瘡 粉刺', '痤瘡（青春痘）', 'acne', /痤瘡|青春痘|面皰|粉刺/, 'D10'],
  ['酒糟 酒糟性皮膚炎 酒糟鼻 玫瑰斑', '酒糟（酒渣）', 'rosacea', /酒[渣糟]|玫瑰斑|玫瑰痤瘡/, 'D06 D10 D11'],
  ['喉嚨痛 咽喉痛', '喉嚨痛', 'sore throat', /咽喉.{0,3}痛|喉嚨.{0,3}痛|喉痛/, 'R02'],
  ['發燒 發熱', '發燒（退燒、解熱）', 'fever', /退燒|解熱|發燒|發熱/, 'N02B M01A'],
  ['流鼻水 流鼻涕', '流鼻水', 'runny nose', /流鼻[水涕]|鼻水/, 'R01 R06'],
  ['心衰竭 心臟衰竭', '心臟衰竭', 'heart failure', /心臟?衰竭|鬱血性心/, 'C09 C03 C07 C01'],
  ['乾眼 眼睛乾', '乾眼', 'dry eye', /乾眼|眼睛?.{0,2}乾澀|淚液.{0,4}(?:不足|缺乏)/, 'S01X'],
  ['頭皮屑 脂漏性皮膚炎', '頭皮屑、脂漏性皮膚炎', 'dandruff or seborrhoeic dermatitis', /頭皮屑|脂漏性/, 'D11 D01'],
  ['胃潰瘍 十二指腸潰瘍 消化性潰瘍', '胃或十二指腸潰瘍', 'peptic ulcer', /(?:胃|十二指腸|消化性).{0,6}潰瘍/, 'A02B'],
  ['幽門桿菌 幽門螺旋桿菌 幽門螺旋菌', '幽門螺旋桿菌', 'H. pylori', /幽門.{0,3}[桿旋]菌|pylori/, 'A02B J01'],
  ['類風濕性關節炎 類風濕關節炎 類風濕', '類風濕性關節炎', 'rheumatoid arthritis', /類風濕/, 'L04 M01 P01B'],
  ['僵直性脊椎炎 強直性脊椎炎', '僵直性脊椎炎', 'ankylosing spondylitis', /[僵強]直性?脊[椎柱]/, 'L04 M01'],
  ['失眠 睡不著', '失眠', 'insomnia', /失眠/, 'N05C'],
  ['癲癇 羊癲瘋', '癲癇', 'epilepsy', /癲癇|羊癲瘋/, 'N03'],
  ['中風 腦中風 腦梗塞', '腦中風', 'stroke', /中風|腦.{0,2}梗塞/, 'B01A'],
  ['鵝口瘡 念珠菌 念珠菌感染', '念珠菌感染', 'candida', /鵝口瘡|念珠菌/, 'D01 J02 G01 A07AA'],
  ['尿床 夜尿', '夜尿、尿床', 'bed-wetting', /夜尿|尿床|遺尿/, 'H01BA'],
  ['巧克力囊腫 子宮內膜異位', '子宮內膜異位症', 'endometriosis', /子宮內膜異位/, 'G03 L02 H01C'],
  ['青光眼 高眼壓 眼壓高', '青光眼、高眼壓', 'glaucoma', /青光眼|眼內?壓/, 'S01E'],
  ['結膜炎 紅眼症 紅眼', '結膜炎', 'conjunctivitis', /結膜.{0,4}炎/, 'S01'],
  ['針眼 麥粒腫 眼瞼炎', '麥粒腫（針眼）、眼瞼炎', 'stye or blepharitis', /麥粒腫|針眼|瞼腺炎|瞼緣炎|眼瞼.{0,2}炎/, 'S01'],
  ['想吐 反胃 噁心 嘔吐', '噁心、嘔吐', 'nausea and vomiting', /[嘔噁惡]心|嘔吐/, 'A04 A03F'],
  ['hpv 人類乳突病毒 人類乳頭瘤病毒', '人類乳突病毒（HPV）', 'HPV', /人類乳[突頭]|hpv/, 'J07BM D06BB'],
  ['肺結核 結核病 結核', '結核病', 'tuberculosis', /結核/, 'J04A'],
  ['褥瘡 壓瘡', '褥瘡', 'bedsores', /褥瘡|壓瘡/, 'D'],
  ['燙傷 燒傷 灼傷', '燒燙傷', 'burns', /[燙燒灼]傷|燒燙/, 'D06'],
  ['高血壓', '高血壓', 'hypertension', /高血壓/, 'C09 C08 C07 C03 C02'],
  ['糖尿病', '糖尿病', 'diabetes', /糖尿病/, 'A10'],
  ['氣喘 哮喘', '氣喘', 'asthma', /氣喘|哮喘/, 'R03'],
  ['痛風', '痛風', 'gout', /痛風/, 'M04'],
  ['便秘', '便秘', 'constipation', /便秘/, 'A06'],
  ['濕疹', '濕疹', 'eczema', /濕疹/, 'D07 D11AH'],
  ['過敏性鼻炎 鼻子過敏 鼻過敏', '過敏性鼻炎', 'allergic rhinitis', /過敏性鼻炎|鼻過敏/, 'R01A R06'],
  ['偏頭痛', '偏頭痛', 'migraine', /偏頭痛/, 'N02C'],
  ['貧血 缺鐵性貧血', '貧血', 'anaemia', /貧血/, 'B03'],
  ['骨質疏鬆 骨質疏鬆症', '骨質疏鬆症', 'osteoporosis', /骨質疏鬆/, 'M05B H05AA'],
].map(([w, zh, en, re, atc, by]) => ({ w: w.split(' '), zh, en, re, g: new RegExp(re.source, 'g'), atc: atc.split(' '), by: by ? by.split(' ') : [] }));
const ILL_IX = new Map(ILL.flatMap((x) => x.w.map((w) => [termKey(w), x])));
'shingles,herpes zoster=皮蛇|cellulitis=蜂窩組織炎|aids=愛滋|hepatitis b=b肝|hepatitis c=c肝|hypothyroidism=甲減|hyperthyroidism=甲亢|diarrhea,diarrhoea=腹瀉|arrhythmia=心律不整|atrial fibrillation,afib=心房顫動|acid reflux,gerd=胃食道逆流|psoriasis=乾癬|nail fungus=灰指甲|athletes foot=香港腳|hair loss=落髮|angina=心絞痛|high cholesterol,hyperlipidemia=高血脂|depression=憂鬱症|bipolar,bipolar disorder=躁鬱症|schizophrenia=思覺失調|parkinson,parkinsons,parkinsons disease=帕金森|dementia,alzheimer,alzheimers=失智|influenza=流感|erectile dysfunction=陽痿|period pain,dysmenorrhea=經痛|leukemia,leukaemia=白血病|lymphoma=淋巴瘤|lung cancer=肺癌|breast cancer=乳癌|colorectal cancer,colon cancer=大腸癌|prostate cancer=攝護腺癌|liver cancer=肝癌|kidney cancer=腎癌|vertigo,dizziness=暈眩|acne=痤瘡|sore throat=喉嚨痛|fever=發燒|runny nose=流鼻水|heart failure=心衰竭|dry eye,dry eyes=乾眼|dandruff=頭皮屑|peptic ulcer=胃潰瘍|h pylori,helicobacter=幽門桿菌|rheumatoid arthritis=類風濕性關節炎|ankylosing spondylitis=僵直性脊椎炎|insomnia=失眠|epilepsy=癲癇|stroke=中風|candida,candidiasis,thrush=念珠菌|endometriosis=子宮內膜異位|glaucoma=青光眼|conjunctivitis,pink eye=結膜炎|nausea,vomiting=噁心|tuberculosis=結核|bedsores=褥瘡|burns=燙傷|genital warts=菜花|urinary tract infection=泌尿道感染|hypertension,high blood pressure=高血壓|diabetes=糖尿病|asthma=氣喘|gout=痛風|constipation=便秘|eczema=濕疹|allergic rhinitis=過敏性鼻炎|migraine=偏頭痛|anemia,anaemia=貧血|osteoporosis=骨質疏鬆'
  .split('|').forEach((x) => { const [w, k] = x.split('='); w.split(',').forEach((y) => ILL_IX.set(y, ILL_IX.get(termKey(k)))); });
const illOf = (k) => ILL_IX.get(k) || ILL_IX.get(k.replace(/的?用?藥物?$|的?治療$/, '')) || null;
let illWide = new Set();     // the typed illness words that also found indications written in other words
const illName = (p, zh, en) => p.ill.re.test(zh) || ((!ASCII.test(p.t) || p.t.length > 3) && (zh.includes(p.t) || en.includes(p.t)));
const atcIn = (list, atc) => list.some((a) => atc.startsWith(a));
// the illnesses in the query, and where a folded text names them: [[from, to], …]
let illKey = null, illQ = [];
function illNow() { const k = (Qfix || Q) + '|' + (Q === literalQ); if (k !== illKey) { illKey = k; const ts = tokens(); illQ = ts.length ? plan(ts).filter((p) => p.ill).map((p) => p.ill) : []; } return illQ; }
const illSpots = (s) => illNow().flatMap((x) => [...s.matchAll(x.g)].map((m) => [m.index + (m[1] || '').length, m.index + m[0].length]));
// 一級管制, 第四級管制藥品, 管四, schedule iv: the level on the licence. 管制藥 alone is any of the four
const CTL_N = { 一: 1, 二: 2, 三: 3, 四: 4, i: 1, ii: 2, iii: 3, iv: 4 };
function ctlOf(k) {
  if (/^(?:管制藥品?|管制|麻醉藥品|controlled)$/.test(k)) return 'any';
  const m = k.match(/^第?([一二三四1-4])級(?:管制(?:藥品?)?|藥品?)$/) || k.match(/^管制?第?([一二三四1-4])級?(?:藥品?)?$/) || k.match(/^schedule (iv|i{1,3}|[1-4])$/);
  return m ? CTL_N[m[1]] || +m[1] : null;
}
const ctlHit = (p, f) => { const lv = f ? TW.ctrlLevel(f[F.controlled]) : 0; return p.ctl === 'any' ? lv > 0 : lv === p.ctl; };
const ctlSay = (v) => (v === 'any' ? T('管制藥品（第一到第四級）', 'controlled drugs (schedules 1–4)') : T(`第${'一二三四'[v - 1]}級管制藥品`, `schedule ${v} controlled drugs`));
// what a gathered word was taken for
const planName = (p) => (p.c ? T(p.c.zh, p.c.en) : p.ill ? T(p.ill.zh, p.ill.en) : ctlSay(p.ctl));
const WORDS = new Set([...TERM_IX.keys(), ...FORM_IX.keys(), ...ILL_IX.keys(), ...AUD, ...RARE, ...'一二三四'.split('').flatMap((n) => [n + '級管制', '第' + n + '級管制', n + '級管制藥', '第' + n + '級管制藥品']), '管制藥', '管制藥品', '麻醉藥品'].filter((w) => /^[\u4e00-\u9fff]{2,}$/.test(w))), WORD_MAX = Math.max(...[...WORDS].map((w) => w.length));
// words typed without a space between them (糖尿病針劑, 兒童退燒糖漿, 普拿疼500mg) set apart; null when there is nothing to part
function unglue(q) {
  const was = TW.fold(q).split(/\s+/).filter(Boolean);
  const out = was.flatMap((w) => w.replace(/([\u4e00-\u9fff])(?=[a-z0-9])/g, '$1 ').replace(/([a-z0-9])(?=[\u4e00-\u9fff])/g, '$1 ').split(' ')).flatMap((t) => {
    if (t.length < 4 || !/^[\u4e00-\u9fff]+$/.test(t)) return [t];
    const parts = []; let buf = '';
    const keep = () => { const b = buf.replace(/[的用]$/, ''); if (b) parts.push(b); buf = ''; };
    for (let i = 0; i < t.length;) {
      let w = ''; for (let n = Math.min(WORD_MAX, t.length - i); n > 1 && !w; n--) if (WORDS.has(t.substr(i, n))) w = t.substr(i, n);
      if (w) { keep(); parts.push(w); i += w.length; } else buf += t[i++];
    }
    keep(); return parts;
  });
  return out.length > was.length ? out.join(' ') : null;
}
/* ---------- questions the leaflet answers ----------
   "warfarin 交互作用", "止痛藥 孕婦", "可以磨粉": the lists hold none of this, the leaflet does. The drug is looked up without
   those words, and a note says where the answer is. Used only when the query as typed finds nothing. */
const ASK = [
  [/交互作用|相互作用|併用|一起吃|同時吃|drug interactions?|interactions?/, '交互作用', 'interactions'],
  [/副作用|不良反應|side effects?|adverse (?:reactions?|effects?|events?)/, '副作用', 'side effects'],
  [/禁忌症?|contraindications?/, '禁忌', 'contraindications'],
  [/懷孕|孕婦|妊娠|pregnan(?:t|cy)/, '懷孕能不能用', 'use in pregnancy'],
  [/哺乳|餵奶|餵母乳|母乳|breast-?feeding|lactation/, '哺乳能不能用', 'use while breastfeeding'],
  [/磨粉|磨碎|壓碎|咬碎|剝半|管灌|crush(?:ed|ing)?/, '能不能磨粉或剝半', 'crushing or splitting'],
  [/腎功能|腎衰竭|腎臟病|洗腎|renal(?: impairment)?|kidney/, '腎功能不好時的用法', 'use with poor kidney function'],
  [/肝功能|肝硬化|肝臟病|hepatic(?: impairment)?|liver/, '肝功能不好時的用法', 'use with poor liver function'],
  [/飯前|飯後|空腹|隨餐/, '飯前還是飯後吃', 'taking it with food'],
  [/用法用量|用法|用量|劑量|怎麼吃|吃多少|吃幾顆|dosages?|dosing/, '用法用量', 'how to take it'],
  [/漏吃|忘記吃|過量|overdose/, '漏吃或過量怎麼辦', 'missed doses and overdose'],
];
const ASK_FILL = /可不可以|能不能|可以|不好|不全|不佳|異常|患者|病人|病患|嗎|呢|[的用吃能要該會時？?]/g;
function askOf(q) {
  let hit = null;
  let s = TW.fold(q);
  ASK.forEach((a) => { if (a[0].test(s)) { hit = hit || a; s = s.replace(a[0], ' \u0001 '); } });
  if (!hit) return null;
  // filler words go only where a question was asked, so a drug name that holds one of them stays whole
  const rest = s.split(/\s+/).filter((t) => t && t !== '\u0001').map((t) => (ASCII.test(t) ? t : t.replace(ASK_FILL, ''))).filter((t) => t && !/^(and|with|in|for|of|can|i|be)$/.test(t)).join(' ');
  return { rest, zh: hit[1], en: hit[2] };
}
const termHit = (c, atc, ing) => c.atc.some((a) => atc.startsWith(a)) || (ingRes(c).length > 0 && ingRes(c).every((re) => re.test(ing)));
function termNote() {
  const toks = tokens(), all = toks.length ? plan(toks) : [], terms = all.filter((p) => p.c), forms = all.filter((p) => p.fm && all.length > 1);
  const said = (p) => (p.t === TW.fold(Q) ? Q.trim() : p.t);
  const also = all.filter((p) => p.ctl || (p.ill && illWide.has(p.t) && TW.fold(planName(p)) !== p.t)).map((p) => '<span>' + (p.ill ? T(`「<b>${esc(said(p))}</b>」以適應症裡的<b>${esc(p.ill.zh)}</b>查詢。`, `“<b>${esc(said(p))}</b>” searched in the indications as <b>${esc(p.ill.en)}</b>. `) : T(`「<b>${esc(said(p))}</b>」以許可證上的<b>${esc(ctlSay(p.ctl))}</b>查詢。`, `“<b>${esc(said(p))}</b>” searched as <b>${esc(ctlSay(p.ctl))}</b>. `)) + '</span>').join('');
  const said2 = (s) => T(`「<b>${esc(s)}</b>」`, `“<b>${esc(s)}</b>” `), ord = ordOf(), more = [];
  if (ord && S.sort === 'rel') more.push(said2(ord.said) + (ord.k === 'pd' ? T('依支付價由高到低排；每筆是一顆、一瓶或一支的價格。', 'sorted by NHI price, highest first; each price is for one tablet, bottle or syringe.') : T('依支付價由低到高排；每筆是一顆、一瓶或一支的價格。', 'sorted by NHI price, lowest first; each price is for one tablet, bottle or syringe.')));
  all.filter((p) => p.kid).forEach((p) => more.push((S.sort === 'rel' && !ord && last.rows[0] && kidRank(last.rows[0][N.form], '', '') + (KID_NM.test(TW.fold(last.rows[0][N.zh])) ? 1 : 0) ? T(`「<b>${esc(p.t)}</b>」：糖漿、口服液、顆粒和栓劑排在前面。`, `“<b>${esc(p.t)}</b>” puts syrups, oral liquids, granules and suppositories first. `) : '') + T('兒童能不能用、用多少，請看仿單。', 'Whether a child may take one, and how much, is in its leaflet.')));
  all.filter((p) => p.rare).forEach((p) => more.push(said2(p.t) + T('以罕見疾病藥物的許可證（字號裡有「罕」）查詢。', 'searched as licences for rare-disease drugs (罕 in the number).')));
  let ruleBtn = '';
  all.filter((p) => p.rule).forEach((p) => { const no = p.rule.replace(/\.$/, ''), e = rulesD ? ruleIndex().list.find((x) => x.c === p.rule) : null; more.push(said2(no) + T(`以給付規定的章節查詢${e && e.title ? '：' + esc(e.title) : ''}。`, `searched as a chapter of the NHI rules${e && e.title ? ': ' + esc(e.title) : ''}.`)); ruleBtn = `<button type="button" data-rulesq="${esc(no)}">${T('看規定內容', 'Read the rule')}</button>`; });
  const moreSay = more.map((x) => ' <span>' + x + '</span>').join('') + ruleBtn;
  const formSay = forms.map((p) => ' <span>' + T(`「<b>${esc(p.t)}</b>」依劑型（${esc(p.fm.zh)}）查詢。`, `“<b>${esc(p.t)}</b>” matched by dosage form (${esc(p.fm.en)}).`) + '</span>').join('');
  const twin = toks.map((t) => [t, NAMESAKE[t]]).find((x) => x[1]);
  if (!terms.length && twin) return `<div class="fix-note"><span>${T(`國外也有叫「<b>${esc(Q.trim())}</b>」的藥，成分是 ${esc(twin[1])}，和這裡列的不是同一種藥。`, `Abroad, “<b>${esc(Q.trim())}</b>” is ${esc(twin[1])}: not the drug listed here.`)}</span><button type="button" data-fixq="${esc(twin[1].split(' ')[0])}">${T(`找 ${esc(twin[1].split(' ')[0])}`, `Search ${esc(twin[1].split(' ')[0])}`)}</button></div>`;
  if (!terms.length) {
    if (forms.length || also || moreSay) return `<div class="fix-note">${also}${formSay}${moreSay}</div>`;
    if (Q !== literalQ || !Q) return '';
    literalQ = null; const back = plan(toks).filter((p) => p.c || p.ill || p.ctl); literalQ = Q;
    return back.length ? `<div class="fix-note"><span>${T(`只找名稱或適應症裡寫著「<b>${esc(Q)}</b>」的。`, `Only entries that spell out “<b>${esc(Q)}</b>”.`)}</span><button type="button" data-literal="">${T(`改找${esc(planName(back[0]))}`, `Search ${esc(planName(back[0]))}`)}</button></div>` : '';
  }
  return `<div class="fix-note">${terms.map((p) => { const how = p.c.one ? '' : p.c.atc.length ? `ATC ${p.c.atc.slice(0, 5).join('、')}${p.c.atc.length > 5 ? '…' : ''}` : T('依成分', 'by ingredient'); return '<span>' + (p.c.cn ? T(`「<b>${esc(said(p))}</b>」是其他地區用的商品名，以成分<b> ${esc(p.c.zh)} </b>查詢。`, `“<b>${esc(said(p))}</b>” is a brand name used elsewhere, searched as <b>${esc(p.c.en)}</b>. `) : p.c.brand ? T(`「<b>${esc(said(p))}</b>」是國外的商品名，以成分<b> ${esc(p.c.zh)} </b>查詢。`, `“<b>${esc(said(p))}</b>” is a brand name from abroad, searched as <b>${esc(p.c.en)}</b>. `) : T(`「<b>${esc(said(p))}</b>」以<b>${p.c.one ? '成分 ' : ''}${esc(p.c.zh)}</b>查詢${how ? `（${esc(how)}）` : ''}。`, `“<b>${esc(said(p))}</b>” searched as <b>${esc(p.c.en)}</b>${how ? ` (${esc(how)})` : ''}. `)) + '</span>' + (p.c.or ? `<span>${T('也可能是：', 'It may also mean:')}</span>` + p.c.or.map((x) => `<button type="button" data-fixq="${esc(x)}">${esc(x)}</button>`).join('') : ''); }).join('')}${also}${moreSay}<button type="button" data-literal="1">${T('只找這幾個字', 'Only these words')}</button></div>`;
}
/* ---------- typo-tolerant search: a misspelt English word is matched to the nearest word in the lists ---------- */
let vocab = null;            // { key, words: English words with their counts, zh: the Chinese starts of the names with theirs }
function* gVoc() {
  const key = nhiD.rows.length + '|' + (fdaD ? fdaD.rows.length : 0); if (vocab && vocab.key === key) return;
  const m = new Map(), z = new Map(), ing = new Set();
  const add = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).forEach((w) => { if (w.length >= 4 && /[a-z]/.test(w)) m.set(w, (m.get(w) || 0) + 1); });
  const addZ = (s, n) => { const h = TW.fold(s).replace(/^\s*["“”〝〞「」'‘’][^"“”〝〞「」'‘’]{1,16}["“”〝〞「」'‘’]+\s*/, '').match(/^[\u4e00-\u9fff]{2,}/); if (h) z.set(h[0], (z.get(h[0]) || 0) + n); };
  for (let i = 0; i < nhiD.rows.length; i++) { const r = nhiD.rows[i]; add(r[N.en]); add(r[N.ingredient]); r[N.ingredient].toLowerCase().split(/[^a-z]+/).forEach((w) => { if (w.length > 4) ing.add(w); }); addZ(r[N.zh], r[N.price] > 0 ? 3 : 1); if (i % 100 === 99) yield; }
  if (fdaD) for (let i = 0; i < fdaD.rows.length; i++) { const f = fdaD.rows[i]; add(f[F.en]); add(f[F.ingredients]); addZ(f[F.zh], f[F.status] ? 0 : 1); if (i % 100 === 99) yield; }
  TERM_IX.forEach((c, w) => { if (!c.cn && /^[\u4e00-\u9fff]{3,}$/.test(w)) z.set(w, (z.get(w) || 0) + 2); });
  yield;
  vocab = { key, words: [...m.entries()], zh: [...z.entries()], ing };
}
function vocabulary() { if (!vocab) drain(gVoc()); return vocab; }
// edit distance, giving up once it is sure to exceed max
function lev(a, b, max) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let lo = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < lo) lo = cur[j]; }
    if (lo > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
function nearest(t) {
  const max = t.length <= 5 ? 1 : t.length <= 9 ? 2 : 3, out = [];
  for (const [w, n] of [...vocabulary().words, ...FOREIGN.map((x) => [x, 1])]) { if (Math.abs(w.length - t.length) > max) continue; const d = lev(t, w, max); if (d <= max) out.push({ w, d, n }); }
  return out.sort((a, b) => a.d - b.d || b.n - a.n).slice(0, 4);
}
/* A misspelt Chinese name: compared with the starts of the names in the lists. Chinese typed by sound goes wrong by sound, so a character
   that begins with the same Bopomofo letter as the right one (史/使, 妥/托, 痛/疼) counts as a likely slip; any other difference is only suggested. */
let bpmf = null;
function sound(ch) {
  if (!bpmf) { try { const c = new Intl.Collator('zh-Hant-u-co-zhuyin'); bpmf = c.resolvedOptions().collation === 'zhuyin' ? { c, m: new Map() } : {}; } catch (e) { bpmf = {}; } }
  if (!bpmf.c) return '';
  let v = bpmf.m.get(ch);
  // the collation keeps a marker in front of the characters of each letter
  if (v == null) { v = ''; for (const s of 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ') { if (bpmf.c.compare('\uFDD0' + s, ch) <= 0) v = s; else break; } bpmf.m.set(ch, v); }
  return v;
}
function nearestZh(t) {
  const L = t.length, max = L >= 5 ? 2 : 1, set = new Set(t), out = new Map();
  for (const [h, n] of vocabulary().zh) {
    for (const k of L > 3 ? [L, L - 1, L + 1] : L > 2 ? [L, L + 1] : [L]) {
      if (h.length < k) continue;
      let same = 0; for (let i = 0; i < k; i++) if (set.has(h[i])) same++;
      if (same < Math.max(1, Math.min(L, k) - max)) continue;
      const w = h.slice(0, k); if (k < L && t.startsWith(w)) continue;
      const had = out.get(w); if (had) { had.n += n; continue; }
      const d = lev(t, w, max); if (d > max || !d) continue;
      let near = k === L ? L > 2 : L > 3, gap = 0;       // one character too many or too few in a name of three is a different name
      if (k === L) for (let i = 0; i < L; i++) if (t[i] !== w[i] && (!sound(t[i]) || sound(t[i]) !== sound(w[i]))) { near = false; gap++; }
      out.set(w, { w, d, near, gap, n });
    }
  }
  const l = [...out.values()].sort((a, b) => a.d - b.d || a.gap - b.gap || (b.w.length === L) - (a.w.length === L) || b.n - a.n);
  return l.filter((x) => x.d === l[0].d || x.near).slice(0, 5);
}
/* An English word is replaced without asking only when the nearest one is an ingredient, starts with the same letter, is one letter off (two in
   a word of eight or more) and has no rival as near. Brand names are only offered: many foreign ones are a letter away from another drug. */
function safeEn(t, c) {
  const a = c[0], ing = vocabulary().ing;
  return ing.has(a.w) && a.w[0] === t[0] && a.d <= (t.length >= 8 ? 2 : 1) && !c.some((x) => x !== a && x.d === a.d && ing.has(x.w) && !x.w.startsWith(a.w) && !a.w.startsWith(x.w));
}
// the query with each word that appears nowhere replaced by its nearest neighbour; null when nothing changes. sure = safe to show at once
function fuzzyFix(q, zh) {
  const H = haystack(), toks = TW.fold(q).split(/\s+/).filter(Boolean);
  let changed = false, sure = true, pairs = [], alts = [];
  const fixed = toks.map((t) => {
    const lat = /^[a-z][a-z0-9-]{3,}$/.test(t);
    if (!lat && !(zh && /^[\u4e00-\u9fff]{2,12}$/.test(t) && !WORDS.has(t))) return t;
    if (TERM_IX.has(termKey(t)) || CN_ASK.has(t) || illOf(termKey(t)) || ctlOf(termKey(t))) return t;
    // one word that found nothing among everything is known to be nowhere; no need to look again
    if (!(toks.length === 1 && allReady()) && (H.some((h) => h.includes(t)) || licHay.some((h) => h.includes(t)))) return t;
    if (!lat && toks.length > 1 && indH.some((h) => h.includes(t))) return t;
    const c = lat ? nearest(t) : nearestZh(t); if (!c.length) return t;
    changed = true; pairs.push([t, c[0].w]); if (lat ? !safeEn(t, c) : !c[0].near) sure = false;
    if (!alts.length) alts = c.slice(1).map((x) => toks.map((y) => (y === t ? x.w : y)).join(' '));
    return c[0].w;
  });
  return changed ? { q: fixed.join(' '), pairs, alts, sure } : null;
}
// a Chinese name put right by its sound: the ingredient found is said, so the reader sees whether it is the drug they meant
function fixIng(fx, res) {
  if (!fx.pairs.some(([, b]) => /^[\u4e00-\u9fff]+$/.test(b) && !TERM_IX.has(b))) return { zh: '', en: '' };
  const n = [...new Set([...res.rows.map((r) => ingKey(r[N.ingredient], '+')), ...res.lic.map((f) => ingKey(f[F.ingredients], ';'))])].filter(Boolean);
  if (!n.length || n.length > 2) return { zh: '', en: '' };
  const s = esc(n.map((x) => x.split('+').map(ingTidy).join(' + ')).join(T('、', ', '))); return { zh: `（成分 ${s}）`, en: ` (${s})` };
}
// nothing has all the words: leave one out, the least telling first (who it is for, the strength, the form, then the last word)
function dropWord(q, scopes) {
  const ps = plan(TW.fold(q).split(/\s+/).filter(Boolean)); if (ps.length < 2 || ps.length > 5) return null;
  const least = (p) => (AUD.has(p.t) ? 0 : /^\d/.test(p.t) && !p.ctl ? 1 : p.fm ? 2 : p.ill || p.ctl ? 2.5 : p.c ? 5 : ASCII.test(p.t) ? 4 : 3);
  const order = ps.map((p, i) => [least(p), -i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => -x[1]);
  for (const i of order) {
    const rest = ps.filter((_, j) => j !== i); if (rest.every((p) => p.fm || AUD.has(p.t) || /^\d/.test(p.t))) continue;
    Qfix = rest.map((p) => p.t).join(' ');
    for (const s of scopes) { const r = search(s); if (r.rows.length || r.lic.length) return { gone: ps[i].t, rest: Qfix, r, wide: s !== scopes[0] }; }
  }
  return null;
}

/* ---------- dosage-form pictograms (when there is no photo) ---------- */
const ICON = {
  tab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M5.5 12h13"/></svg>',
  cap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="8" width="17" height="8" rx="4" transform="rotate(-35 12 12)"/><path d="m9.2 7.9 4.6 6.5"/></svg>',
  inj: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m17 3 4 4M19 5l-9.5 9.5M14 6l4 4M7 13l4 4M5.5 18.5 3 21M8.5 11.5 5 15l4 4 3.5-3.5"/></svg>',
  liq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M9 3h6M10 3v4l-3 3v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V10l-3-3V3"/><path d="M7 14h10"/></svg>',
  tube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 21h12l-2-14H8z"/><path d="M10 7V4h4v3"/></svg>',
  inh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 3h6v10h4v5a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2z"/></svg>',
  drop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
};
function formIcon(form) {
  const f = String(form || '');
  if (/膠囊/.test(f)) return ICON.cap;
  if (/注射|輸注|針/.test(f)) return ICON.inj;
  if (/吸入|噴/.test(f)) return ICON.inh;
  if (/點眼|點耳|點鼻|滴/.test(f)) return ICON.drop;
  if (/膏|凝膠|乳|貼/.test(f)) return ICON.tube;
  if (/液|糖漿|懸|酏|溶|乳劑/.test(f)) return ICON.liq;
  return ICON.tab;
}

/* ---------- advanced filters ---------- */
const A = () => S.adv;
const advCount = () => Object.entries(A()).filter(([, v]) => v !== '' && v !== false).length;
const needsLic = () => !!(A().cat || A().ctrl || A().country || A().lic);
const num = (v) => { const n = parseFloat(String(v).replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
function licPasses(f) {
  const a = A();
  if (!needsLic()) return true;
  if (!f) return false;
  if (a.cat && f[F.category] !== a.cat) return false;
  if (a.ctrl) { const lv = TW.ctrlLevel(f[F.controlled]); if (a.ctrl === 'any' ? !lv : a.ctrl === 'none' ? lv : lv !== +a.ctrl) return false; }
  if (a.country && f[F.country] !== a.country) return false;
  if (a.lic === 'valid' && (f[F.status] || licPast(f))) return false;
  if (a.lic === 'past' && !licPast(f)) return false;
  if (a.lic === 'gone' && !f[F.status]) return false;
  return true;
}
function passes(r) {
  const a = A();
  if (a.cls && r[N.class] !== a.cls) return false;
  if (a.form && r[N.form] !== a.form) return false;
  if (a.single && r[N.single] !== a.single) return false;
  const lo = num(a.pmin), hi = num(a.pmax);
  if (lo != null && !(r[N.price] >= lo)) return false;
  if (hi != null && !(r[N.price] > 0 && r[N.price] <= hi)) return false;
  if (a.from && (r[N.firstListed] || '') < a.from) return false;
  if (a.to && (r[N.firstListed] || '9999') > a.to + '-31') return false;
  if (a.atc && !r[N.atc].startsWith(a.atc.trim().toUpperCase())) return false;
  if (a.pkg === 'g0' && !TW.isFoil(r[N.code])) return false;
  if (a.pkg === 'not' && TW.isFoil(r[N.code])) return false;
  if (a.who) { const w = TW.fold(a.who); if (!TW.fold(r[N.vendor] + ' ' + r[N.maker]).includes(w)) return false; }
  if (a.rules && !r[N.ruleChapters]) return false;
  if (needsLic() && !licPasses(licOf(r))) return false;
  if (a.photo && !photoOf(r)) return false;
  if (a.short && !isShort(licOf(r))) return false;
  if (a.recall && !lastRecall(licOf(r))) return false;
  return true;
}

// the other pack stands in for this one only when it is in the same list: a delisted foil pack must not hide a reimbursed standard one
function behindTwin(r, scope, pack) {
  if (pack === 'both' || !(pack === 'foil' ? hasFoilTwin(r) : hasCanTwin(r))) return false;
  return scope === 'every' || (nhiD.byCode.get(r[N.code].slice(0, 8) + (pack === 'foil' ? 'G0' : '00'))[N.price] > 0) === (scope === 'paid');
}
function search(scope = S.scope) {
  const toks = tokens(), terms = plan(toks);
  const H = haystack();
  if (toks.length) loadMore();          // indication text, so the query also looks there
  const I = toks.length ? indHay() : null;
  if (!fdaD && terms.some((p) => p.ctl || p.rare)) loadFda();
  illWide = new Set();
  const ills = terms.filter((p) => p.ill).flatMap((p) => p.ill.atc);
  const out = [], mine = chips.some((c) => c.k === 'watch') ? new Set(S.watch || []) : null; if (mine) scope = 'every';
  indHits = new Set();
  // a product sold in both a foil pack (…G0) and a standard pack (…00) is listed once, in the pack chosen above the results
  const pack = A().pkg || mine ? 'both' : S.pack || 'foil';
  let packHidden = 0;
  for (let i = 0, n = toks.length ? Math.min(H.length, nhiD.rows.length) : nhiD.rows.length; i < n; i++) {
    const r = nhiD.rows[i];
    if (scope === 'lic') break;
    if (scope === 'paid' && !(r[N.price] > 0)) continue;
    if (scope === 'delisted' && r[N.price] > 0) continue;
    if (mine && !mine.has(r[N.code])) continue;
    if (!passes(r)) continue;
    let ok = true;
    for (const c of chips) {
      if (c.k === 'group' && r[N.group] !== c.v) { ok = false; break; }
      if (c.k === 'atc' && !r[N.atc].startsWith(c.v)) { ok = false; break; }
    }
    if (!ok) continue;
    const h = H[i];
    let score = 0, viaInd = false, latInd = false;
    for (const p of terms) {
      const { t, c, fm } = p;
      if (p.ctl || p.rare || p.rule) { if (p.ctl ? ctlHit(p, licOf(r)) : p.rare ? isRare(licOf(r)) : inRule(r, p.rule)) { score += 1; continue; } ok = false; break; }
      if (p.kid) { if (!ills.length || atcIn(ills, r[N.atc])) score += kidRank(r[N.form], zF[i], eF[i]); continue; }
      if (p.ill) {
        const nm = illName(p, zF[i], eF[i]), ind = !nm && !!(I && I[i]) && p.ill.re.test(I[i]);
        if (!nm && !ind && !atcIn(p.ill.by, r[N.atc])) { ok = false; break; }
        if (ind) { viaInd = true; if (!I[i].includes(t)) illWide.add(t); }
        score += (nm ? 1 : 0) + (atcIn(p.ill.atc, r[N.atc]) ? 2 : 0);
        continue;
      }
      if (fm) { if (fm.hit(r[N.form]) || zF[i].includes(t) || (t.length > 3 && eF[i].includes(t))) { score += 1; continue; } ok = false; break; }
      if (c) {
        if (termHit(c, r[N.atc], iF[i])) score += 1 + (c.ing && ingRe(c).exec(iF[i])?.index === 0 ? 20 : 0);
        else if (!ASCII.test(t) && !c.cn && zF[i].includes(t)) score += 1;
        else { ok = false; break; }
        continue;
      }
      if (!hasWord(h, t)) {
        if (strength(t)) { ok = false; break; }
        // only in the indication: it counts, but below any match in the name, ingredient or codes
        if (I && I[i] && I[i].includes(t)) { viaInd = true; if (ASCII.test(t)) latInd = true; continue; }
        ok = false; break;
      }
      const code = r[N.code].toLowerCase(), atc = r[N.atc].toLowerCase();
      if (code === t) score += 100;
      else if (code.startsWith(t)) score += 60;
      if (ATC_RE.test(t) && atc.startsWith(t)) score += 50;
      if (zF[i].startsWith(t) || eF[i].startsWith(t)) score += 30;
      if (iF[i].startsWith(t)) score += 20;
      score += 1;
    }
    if (!ok) continue;
    if (behindTwin(r, scope, pack) && !toks.includes(r[N.code].toLowerCase())) { packHidden++; continue; }
    if (viaInd) indHits.add(r[N.code]);
    out.push({ r, i, latInd, viaInd, score: score + (r[N.price] > 0 ? 5 : 0) });
  }
  // found by the indication: the kinds of drug most often used for it come first (糖尿病: A10 before a saline drip that mentions it)
  const cls = new Map(), kin = (x) => x.r[N.atc].slice(0, 3); let most = 0;
  out.forEach((x) => { if (x.viaInd && kin(x)) { const n = (cls.get(kin(x)) || 0) + 1; cls.set(kin(x), n); most = Math.max(most, n); } });
  if (most) out.forEach((x) => { if (x.viaInd) x.score += 0.9 * (cls.get(kin(x)) || 0) / most; });
  const by = {
    rel: (a, b) => b.score - a.score || (b.r[N.price] > 0) - (a.r[N.price] > 0) || rankOf(a.i) - rankOf(b.i),
    pa: (a, b) => (a.r[N.price] || Infinity) - (b.r[N.price] || Infinity),
    pd: (a, b) => b.r[N.price] - a.r[N.price],
    code: (a, b) => (a.r[N.code] < b.r[N.code] ? -1 : 1),
    new: (a, b) => (a.r[N.firstListed] < b.r[N.firstListed] ? 1 : a.r[N.firstListed] > b.r[N.firstListed] ? -1 : 0),
  };
  // a price group is for comparing prices: cheapest first unless another order was chosen
  const ord = S.sort === 'rel' ? ordOf() : null;
  out.sort(ord ? by[ord.k] : S.sort === 'rel' && chips.some((c) => c.k === 'group') ? by.pa : by[S.sort] || by.rel);
  let lic = []; const licLat = new Set();
  // licences have an ATC code now (from the TFDA), so an ATC filter or chip applies to them too
  const nhiOnly = A().cls || A().form || A().pmin || A().pmax || A().from || A().to || A().pkg || A().rules || A().single;
  const atcWant = [A().atc ? A().atc.trim().toUpperCase() : '', ...chips.filter((c) => c.k === 'atc').map((c) => c.v)].filter(Boolean);
  if ((scope === 'lic' || scope === 'every') && fdaD && (toks.length || needsLic() || A().photo || atcWant.length) && !chips.some((c) => c.k !== 'atc') && !nhiOnly) {
    const L = licOnly || [];
    for (let i = 0; i < L.length; i++) {
      if (!licPasses(L[i])) continue;
      if (atcWant.length && !atcWant.every((a) => licAtc(L[i]).startsWith(a))) continue;
      if (!toks.length && !(A().photo && !looksOf(L[i]).length)) { lic.push(L[i]); continue; }
      if (A().photo && !looksOf(L[i]).length) continue;
      const named = (p) => { const { t, c, fm } = p; return p.kid ? true : p.rule ? false : p.rare ? isRare(L[i]) : p.ctl ? ctlHit(p, L[i]) : p.ill ? illName(p, TW.fold(L[i][F.zh]), TW.fold(L[i][F.en])) || atcIn(p.ill.by, licAtc(L[i])) : fm ? fm.hit(L[i][F.form] || '') || TW.fold(L[i][F.zh]).includes(t) : c ? termHit(c, licAtc(L[i]), TW.fold(L[i][F.ingredients])) || (!ASCII.test(t) && !c.cn && TW.fold(L[i][F.zh]).includes(t)) : hasWord(licHay[i], t); };
      if (terms.every(named)) { lic.push(L[i]); continue; }
      if (toks.length && licInd[i]) {
        if (terms.every((p) => named(p) || (p.ill ? p.ill.re.test(licInd[i]) : !p.c && !p.fm && !p.ctl && !p.rare && !p.rule && licInd[i].includes(p.t)))) { lic.push(L[i]); indHits.add('L:' + L[i][F.licence]); if (terms.some((p) => !p.ill && !named(p) && ASCII.test(p.t))) licLat.add(L[i]); terms.forEach((p) => { if (p.ill && !licInd[i].includes(p.t)) illWide.add(p.t); }); }
      }
    }
  }
  // the drugs meant for the illness first
  { const w = terms.filter((p) => p.ill).flatMap((p) => p.ill.atc), first = (f) => atcIn(w, licAtc(f)); if (w.length && lic.some(first)) lic = [...lic.filter(first), ...lic.filter((f) => !first(f))]; }
  if (terms.some((p) => p.kid)) { const k = new Map(lic.map((f) => [f, kidRank(f[F.form], TW.fold(f[F.zh]), TW.fold(f[F.en]))])); lic = lic.slice().sort((a, b) => k.get(b) - k.get(a)); }
  // raw materials for making drugs are nobody's medicine: after everything else
  if (lic.some(isRaw)) lic = [...lic.filter((f) => !isRaw(f)), ...lic.filter(isRaw)];
  // a drug name in Latin letters that some other drug only mentions in its indication: those wait behind a button,
  // so the count and the price range are about the drug itself
  const about = out.filter((x) => !x.latInd), licAbout = lic.filter((f) => !licLat.has(f));
  const ind = out.length + lic.length - about.length - licAbout.length, split = ind > 0 && about.length + licAbout.length > 0;
  if (split && Q !== indQ) return { rows: about.map((x) => x.r), lic: licAbout, packHidden, pack, ind };
  return { rows: out.map((x) => x.r), about: split ? about.map((x) => x.r) : null, lic, packHidden, pack, ind: 0 };
}

/* ---------- price scale shared by the overview and the cards ---------- */
// paid prices of every NHI price group, lowest first, foil packs (G0) apart from the rest since they have a higher price floor
let grpIdx = null;
const grpKey = (x) => x[N.group] + (TW.isFoil(x[N.code]) ? '|G0' : '');
function grpPrices(r) {
  if (!r[N.group]) return null;
  if (!grpIdx) { grpIdx = new Map(); for (const x of nhiD.rows) if (x[N.price] > 0 && x[N.group]) { const k = grpKey(x), a = grpIdx.get(k); if (a) a.push(x[N.price]); else grpIdx.set(k, [x[N.price]]); } grpIdx.forEach((a) => a.sort((p, q) => p - q)); }
  return grpIdx.get(grpKey(r)) || null;
}
// where the price sits in its own price group (same ingredient, strength and form)
function grpPos(r) {
  const ps = grpPrices(r), foil = TW.isFoil(r[N.code]);
  if (!ps || ps.length < 2) return '';
  const lo = ps[0], hi = ps[ps.length - 1], p = r[N.price];
  const tip = T(`同分組（相同成分、含量、劑型）${foil ? '的鋁箔包裝' : ''}給付中 ${ps.length} 項，$${fmtP(lo)}${hi > lo ? ' – $' + fmtP(hi) : ''}`, `${ps.length} reimbursed ${foil ? 'foil-pack ' : ''}items in the same price group (ingredient, strength, form), $${fmtP(lo)}${hi > lo ? ' – $' + fmtP(hi) : ''}`);
  if (p <= lo) return `<span class="gp${hi > lo ? ' lo' : ''}" title="${tip}">${hi > lo ? T('同組最低', 'Group low') : T('同組同價', 'Same as group')}</span>`;
  const pc = Math.round(((p - lo) / lo) * 100);
  return `<span class="gp" title="${tip}">${T(`比同組最低貴 ${pc < 1 ? '<1' : pc}%`, `+${pc < 1 ? '<1' : pc}% vs group low`)}</span>`;
}
let scale = null;
function makeScale(rows) {
  const ps = rows.map((r) => r[N.price]).filter((p) => p > 0).sort((a, b) => a - b);
  if (!ps.length) return null;
  const lo = ps[0], hi = ps[ps.length - 1], log = hi / lo > 20;
  const f = (p) => (log ? Math.log(p) : p);
  const pos = (p) => (hi === lo ? 0.5 : (f(p) - f(lo)) / (f(hi) - f(lo)));
  return { ps, lo, hi, log, pos, med: ps[Math.floor(ps.length / 2)] };
}

/* ---------- names as people read them ----------
   The lists write names in full-width digits and capital letters, with the maker in quotes in front. The screen shows half-width digits,
   the maker set apart, and English words in ordinary case. Copies, exports and the search itself keep what the lists say. */
const halfW = (s) => String(s || '').replace(/[０-９Ａ-Ｚａ-ｚ％．／＋－]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[\s　]+/g, ' ').trim();
const MK_IN = '[^"“”〝〞「」\'‘’]{1,16}?', MK_Q = '(?:["“”〝〞「」]|\'\'|‘‘|’’)';
const MK_A = new RegExp(`^${MK_Q}\\s*(${MK_IN})\\s*${MK_Q}\\s*(\\S.*)$`), MK_Z = new RegExp(`^(.*\\S)\\s*${MK_Q}\\s*(${MK_IN})\\s*${MK_Q}$`);
// a Chinese name as [name, maker]
function zhParts(s) {
  const t = halfW(s), a = t.match(MK_A); if (a) return [a[2], a[1]];
  const z = t.match(MK_Z); return z ? [z[1], z[2]] : [t, ''];
}
const UNIT_LOW = { MG: 'mg', MCG: 'mcg', UG: 'ug', ML: 'mL', GM: 'g', KG: 'kg', MEQ: 'mEq', MMOL: 'mmol', MM: 'mm', CM: 'cm', MBQ: 'MBq', GBQ: 'GBq', MCI: 'mCi', G: 'g' };
const LOW_W = new Set(['FOR', 'AND', 'WITH', 'OF', 'IN', 'TO', 'THE', 'BY', 'FROM', 'ON', 'PER', 'AS']);
const SHORT_W = new Set(['TAB', 'CAP', 'INJ', 'SOL', 'SUS', 'GEL', 'OIL', 'EYE', 'EAR', 'GUM', 'ACID', 'DRY']);
// words all in capitals: four letters or more go to ordinary case; initials (VPP, IV, HCT), roman numerals and mixed case stay
function deCaps(s, title) {
  return s.replace(/(\d|\/)(\s*)(MCG|MG|ML|GM|KG|UG|MEQ|MMOL|MM|CM|MBQ|GBQ|MCI|G)(?![A-Za-z])/gi, (m, a, sp, u) => a + sp + UNIT_LOW[u.toUpperCase()])
    .replace(/[A-Za-z]+/g, (w, at) => {
      if (w.length < 2 || w !== w.toUpperCase()) return w;
      if (w === 'HCL') return 'HCl'; if (w === 'HBR') return 'HBr';
      const cap = w[0] + w.slice(1).toLowerCase(), low = w.toLowerCase();
      if (LOW_W.has(w)) return at ? low : cap;
      if (!SHORT_W.has(w) && (w.length < 4 || /^[IVX]+$/.test(w) || !/[AEIOUY]/.test(w))) return w;
      return title || !at ? cap : low;
    });
}
const enTidy = (s) => deCaps(halfW(s), true);
// the strength of a single ingredient stands apart, so a long name can never push it out of sight
const ingLine = (s) => { const t = ingTidy(s), m = /[+;]/.test(t) ? null : t.match(/^(.*\D)\s+(\d.*)$/); return m && m[2].length < 24 ? `<span class="ig">${hl(m[1].replace(/\s*\([^)]*\)/g, ''))}</span><span class="igs">${hl(m[2])}</span>` : `<span class="ig">${hl(t)}</span>`; };
const ingTidy = (s) => deCaps(halfW(s).replace(/\s*[（(]\s*/g, ' (').replace(/\s*[）)]/g, ')').replace(/(^|[^\d.])\.(\d)/g, (m, a, b) => a + '0.' + b).replace(/\s*\+\s*/g, ' + ').trim(), false);
// "APIXABAN , 一般錠劑膠囊劑 , 2.50 MG" as "Apixaban · 一般錠劑膠囊劑 · 2.5 mg"
const grpTidy = (s) => grpEn(String(s || '')).split(/\s*,\s*/).filter(Boolean).map((x) => ingTidy(x).replace(/\d+\.\d+/g, (m) => String(+m))).join(' · ');
const nmText = (zh, en) => { if (!zh) return enTidy(en); const [n, m] = zhParts(zh); return m ? n + ' ' + m : n; };
const nmR = (r) => nmText(r[N.zh], r[N.en]), nmF = (f) => nmText(f[F.zh], f[F.en]);
const nmHTML = (zh, en, h = hl) => { if (!zh) return h(enTidy(en)); const [n, m] = zhParts(zh); return h(n) + (m ? ` <span class="mk">${h(m)}</span>` : ''); };

/* ---------- render ---------- */
function hl(text) {
  const s = String(text || ''); const toks = tokens().filter((t) => t.length > 0);
  if (!toks.length) return esc(s);
  const f = TW.fold(s); const marks = new Array(s.length).fill(false);
  toks.forEach((t) => { let p = f.indexOf(t); while (p >= 0) { for (let k = p; k < p + t.length && k < s.length; k++) marks[k] = true; p = f.indexOf(t, p + t.length); } });
  if (illNow().length) illSpots(f).forEach(([a, b]) => marks.fill(true, a, b));
  let o = '', inM = false;
  for (let i = 0; i < s.length; i++) { if (marks[i] !== inM) { o += marks[i] ? '<mark>' : '</mark>'; inM = marks[i]; } o += esc(s[i]); }
  return o + (inM ? '</mark>' : '');
}
const clsTag = (c) => (c ? `<span class="tag"><span class="dot k-${CLS_KEY[c] || 'none'}"></span>${esc(clsName(c))}</span>` : '');
/* how much is in one pack. Many items share name, maker and strength and differ only in this (a 5 g and a 30 g tube), so without it a
   list shows the same line several times at different prices. Left out where the name already gives the same amount */
const SZ = { ML: ['mL', 'ml|cc|毫升|公撮|西西'], GM: ['g', 'gm?|公克|克'], L: ['L', 'l|公升'], MG: ['mg', 'mg|毫克|公絲'], MCG: ['mcg', 'mcg|微克'], IU: ['IU', 'iu|國際單位|單位'], U: ['U', 'u|單位'], MIU: ['MIU', 'miu'], MU: ['MU', 'mu'], KU: ['KU', 'ku'] };
function sizeOf(r) {
  const m = String(r[N.strength] || '').trim().toUpperCase().match(/^([\d.,]+)\s*(ML|MCL|GM|MG|MCG|DOSE|L|IU|KIU|MIU|MU|KU|U)\b/), n = m ? parseFloat(m[1].replace(/,/g, '')) : 0; if (!n) return '';
  const s = (x) => x.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return m[2] === 'DOSE' ? T(`${s(n)} 次`, `${s(n)} doses`) : m[2] === 'MCL' ? s(n / 1000) + ' mL' : m[2] === 'KIU' ? s(n * 1000) + ' IU' : s(n) + ' ' + SZ[m[2]][0];
}
function sizeTag(r) {
  const s = sizeOf(r); if (!s) return '';
  const [n, u] = s.split(' '), z = Object.values(SZ).find((x) => x[0] === u);
  if (z && new RegExp('(^|[^\\d.,/])' + n.replace(/,/g, ',?').replace(/\./g, '\\.') + '\\s*(?:' + z[1] + ')(?![a-z/]|\\s*/)').test(TW.fold(r[N.zh] + ' ' + r[N.en]))) return '';
  return `<span class="tag sz" title="${T('一個計價單位的量', 'The amount in one priced unit')}">${esc(s)}</span>`;
}
const nmS = (r) => [nmR(r), sizeOf(r)].filter(Boolean).join(' ');
const pkgTag = (r) => (TW.isFoil(r[N.code]) ? `<span class="tag pkg" title="${T('健保代號末兩碼 G0', 'NHI code ends in G0')}">${T('鋁箔包裝', 'Foil pack')}</span>`
  : hasFoilTwin(r) ? `<span class="tag pkg" title="${T('同品項另有 G0 鋁箔包裝代號', 'A G0 foil-pack code exists for this product')}">${T('一般包裝', 'Standard pack')}</span>` : '');
function ctrlTag(f) {
  if (!f || !f[F.controlled]) return '';
  return TW.ctrlLevel(f[F.controlled]) ? `<span class="tag ctrl">${esc(ctlN(f[F.controlled]))}</span>` : `<span class="tag">${esc(ctlN(f[F.controlled]))}</span>`;
}
document.addEventListener('load', (e) => { const b = e.target.tagName === 'IMG' && e.target.closest('.thumb, .d-pic, .card-ph'); if (b) b.classList.add('ok'); }, true);
document.addEventListener('error', (e) => { const b = e.target.tagName === 'IMG' && e.target.closest('.thumb, .d-pic, .card-ph'); if (b && !b.classList.contains('noimg')) { b.classList.add('noimg'); e.target.insertAdjacentHTML('afterend', formIcon('')); } }, true);
function thumbHTML(r) {
  const src = photoOf(r);
  return `<span class="thumb${src ? '' : ' noimg'}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : formIcon(r[N.form])}</span>`;
}
// the class as a coloured dot and a short name, in place of a tag on every row
const clsRow = (c) => (c ? `<span class="cls" title="${esc(clsName(c))}"><span class="dot k-${CLS_KEY[c] || 'none'}"></span><span>${RT.lang === 'en' ? esc(clsName(c)) : c === 'BA/BE學名藥' ? 'BA/BE<span class="lg">學名藥</span>' : c === '一般學名藥' ? '<span class="lg">一般</span>學名藥' : esc(c)}</span></span>` : '');
const clsDot = (c) => (c ? `<span class="cls"><span class="dot k-${CLS_KEY[c] || 'none'}"></span>${esc(clsName(c))}</span>` : '');
// where this price sits among the reimbursed prices of its price group (foil packs apart): a strip of dots, this one larger
function grpInfo(r) {
  const ps = grpPrices(r);
  if (!ps || ps.length < 2 || !(r[N.price] > 0)) return null;
  const lo = ps[0], hi = ps[ps.length - 1], p = r[N.price], pc = lo ? Math.round(((p - lo) / lo) * 100) : 0;
  const label = hi === lo ? T('同組同價', 'Same as group') : p <= lo ? T('同組最低', 'Group low') : `+${pc < 1 ? '<1' : pc}%`;
  return { ps, lo, hi, p, n: ps.length, foil: TW.isFoil(r[N.code]), label, low: p <= lo && hi > lo };
}
function stripHTML(g) {
  if (!g) return '';
  const pos = (v) => (g.hi > g.lo ? ((v - g.lo) / (g.hi - g.lo)) * 100 : 50).toFixed(1) + '%';
  const tip = T(`同分組${g.foil ? '的鋁箔包裝' : ''}給付中 ${g.n} 項，$${fmtP(g.lo)}${g.hi > g.lo ? ' – $' + fmtP(g.hi) : ''}`, `${g.n} reimbursed ${g.foil ? 'foil-pack ' : ''}items in the price group, $${fmtP(g.lo)}${g.hi > g.lo ? ' – $' + fmtP(g.hi) : ''}`);
  if (g.hi === g.lo) return `<span class="gs one" title="${tip}"><span class="gs-e"><span>${T(`同組 ${g.n} 項同價`, `all ${g.n} in group at this price`)}</span></span></span>`;
  return `<span class="gs" title="${tip}"><span class="gs-t" role="img" aria-label="${tip}">${[...new Set(g.ps)].map((v) => `<i style="left:${pos(v)}"></i>`).join('')}<i class="me${g.low ? ' lo' : ''}" style="left:${pos(g.p)}"></i></span><span class="gs-e"><span>$${fmtP(g.lo)}</span><span>${T(`同組 ${g.n} 項`, `${g.n} in group`)}</span><span>$${fmtP(g.hi)}</span></span></span>`;
}
const relTag = (form, name) => { const k = rxRel(form, name); return k ? `<span class="tag rel">${k === 'ec' ? T('腸溶', 'Enteric') : T('緩釋', 'Slow release')}</span>` : ''; };
const rareTags = (r, f, sh) => [pkgTag(r), sh ? '' : relTag(r[N.form], r[N.zh] + ' ' + r[N.en]), ctrlTag(f), alertTags(f), nextTag(r), f && f[F.status] ? `<span class="tag off">${T('許可證', 'Licence ')}${esc(f[F.status])}</span>` : ''].join('');
const isOpenRow = (id) => open.has(id);
function rowHTML(r) {
  if (S.rview === 'table') return rowTblHTML(r);
  if (S.rview === 'cards') return rowCardHTML(r);
  const f = licOf(r), id = r[N.code], g = grpInfo(r), sh = rxShared(r), tags = sizeTag(r) + rareTags(r, f, sh), said = sh && rxNamed, atc = r[N.atc] && (qType() === 'atc' || chips.some((c) => c.k === 'atc'));
  const price = r[N.price] > 0
    ? `<b>$${fmtP(r[N.price])}</b>${g && g.hi > g.lo ? `<span class="gp${g.low ? ' lo' : ''}">${g.p > g.lo ? T(`比最低 ${g.label}`, `${g.label} vs low`) : g.label}</span>` : ''}`
    : `<span class="tag off">${T('已取消給付', 'Delisted')}</span>${r[N.lastPaidPrice] ? `<small>${T('最後', 'last')} $${fmtP(r[N.lastPaidPrice])}</small>` : ''}`;
  return `<li data-code="${esc(id)}"${isOpenRow(id) ? ' class="open"' : ''}><button type="button" class="row" aria-expanded="${isOpenRow(id)}" aria-controls="d-${esc(id)}">
    ${thumbHTML(r)}
    <span class="main"><span class="nm">${nmHTML(r[N.zh], r[N.en])}${tags ? ` <span class="tags">${tags}</span>` : ''}</span>${r[N.zh] && !said ? `<span class="en">${hl(enTidy(r[N.en]))}</span>` : ''}
      <span class="meta">${sh ? '' : `<span class="ln">${ingLine(r[N.ingredient])}${r[N.form] ? `<span class="fm">${esc(fmN(r[N.form]))}</span>` : ''}</span>`}<span class="ln">${clsRow(r[N.class])}<span class="cd">${hl(id)}</span>${atc ? `<span>ATC ${hl(r[N.atc])}</span>` : ''}</span></span>
      ${indHits.has(id) ? `<span class="ind-hit"><b>${T('適應症', 'Indication')}</b> ${indSnippet(indText(f), tokens())}</span>` : ''}</span>
    <span class="pr">${price}</span>
  </button>${paneHTML(isOpenRow(id), () => detailHTML(r))}</li>`;
}
// on a wide screen the open drug stands beside the list, so it gets a frame of its own there (see .d-pane)
const paneHTML = (on, html) => (on ? `<div class="d-pane">${html()}</div>` : '');
// table: one line per item, a bar for the price on the results' own scale
function rowTblHTML(r) {
  const id = r[N.code], f = licOf(r), sc = scale, w = r[N.price] > 0 && sc ? Math.max(2, sc.pos(r[N.price]) * 100) : 0;
  return `<li data-code="${esc(id)}"${isOpenRow(id) ? ' class="open"' : ''}><button type="button" class="row t" aria-expanded="${isOpenRow(id)}" aria-controls="d-${esc(id)}">
    <span class="c-nm"><span class="nm">${nmHTML(r[N.zh], r[N.en])}${sizeTag(r)}</span>${r[N.zh] ? `<span class="en">${hl(enTidy(r[N.en]))}</span>` : ''}</span>
    <span class="c-cd cd">${hl(id)}</span>
    <span class="c-cls">${clsDot(r[N.class])}</span>
    <span class="c-ing">${hl(ingTidy(r[N.ingredient]))}</span>
    <span class="c-form">${esc(fmN(r[N.form]))}${rareTags(r, f) ? ` <span class="tags">${rareTags(r, f)}</span>` : ''}</span>
    <span class="c-pr">${r[N.price] > 0 ? '$' + fmtP(r[N.price]) : `<span class="tag off">${T('已取消', 'Delisted')}</span>`}</span>
    <span class="c-bar" aria-hidden="true">${w ? `<i class="k-${CLS_KEY[r[N.class]] || 'none'}" style="width:${w.toFixed(1)}%"></i>` : ''}</span>
  </button>${paneHTML(isOpenRow(id), () => detailHTML(r))}</li>`;
}
function tblHeadHTML() {
  const pr = S.sort === 'pa' ? ' ↑' : S.sort === 'pd' ? ' ↓' : '';
  return `<li class="th"><span>${T('名稱', 'Name')}</span><span><button type="button" class="th-b" data-sorth="code">${T('健保代號', 'NHI code')}${S.sort === 'code' ? ' ↑' : ''}</button></span><span>${T('分類', 'Class')}</span><span>${T('成分', 'Ingredient')}</span><span>${T('劑型', 'Form')}</span><span class="c-pr"><button type="button" class="th-b" data-sorth="price">${T('支付價', 'Price')}${pr}</button></span><span>${scale && scale.log ? T('（對數刻度）', '(log scale)') : ''}</span></li>`;
}
// a pill's looks as filed, once each: "白;;;白" is one colour, "白;;;紅" two
const lkV = (l, i) => [...new Set(String(l[i] || '').split(';;;').map((x) => x.trim()).filter(Boolean))].join('、');
// cards: the photo large, with what the pill looks like
function looksLine(f) {
  const l = looksOf(f)[0]; if (!l || !extraD) return '';
  const C = {}; extraD.lookCols.forEach((c, i) => (C[c] = i));
  return [lkV(l, C.colour), lkV(l, C.shape), lkV(l, C.size) ? lkV(l, C.size) + ' mm' : '', lkV(l, C.score) && !/^無/.test(lkV(l, C.score)) ? T('有刻痕', 'scored') : '', [lkV(l, C.mark1), lkV(l, C.mark2)].filter(Boolean).join(' / ')].filter(Boolean).join(' · ');
}
function rowCardHTML(r) {
  const id = r[N.code], f = licOf(r), src = photoOf(r), lk = looksLine(f);
  return `<li data-code="${esc(id)}"${isOpenRow(id) ? ' class="open"' : ''}><button type="button" class="row c" aria-expanded="${isOpenRow(id)}" aria-controls="d-${esc(id)}">
    <span class="card-ph${src ? '' : ' noimg'}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : `${formIcon(r[N.form])}<small>${T('沒有照片', 'No photo')}</small>`}</span>
    <span class="card-nm">${nmHTML(r[N.zh], r[N.en])}${sizeTag(r)}</span>
    <span class="card-lk">${lk ? esc(lk) : `${hl(ingTidy(r[N.ingredient]))}${r[N.form] ? ' · ' + esc(fmN(r[N.form])) : ''}`}</span>
    <span class="card-pr"><b>${r[N.price] > 0 ? '$' + fmtP(r[N.price]) : T('已取消給付', 'Delisted')}</b>${clsDot(r[N.class])}</span>
  </button>${paneHTML(isOpenRow(id), () => detailHTML(r))}</li>`;
}

/* ---------- what the charts share (charts.js draws them) ---------- */
const mnum = (x) => `<span class="n">${x}</span>`;
// the classes from the darkest step to the lightest
const CLS_ORDER = ['研發廠', '生物製劑', 'BA/BE學名藥', '一般學名藥', ''], CLS_STEP = { orig: 'c5', bio: 'c4', babe: 'c3', gen: 'c2' };
const clsC = (c) => CLS_STEP[CLS_KEY[c]] || 'c0', clsLab = (c) => (c ? clsName(c) : T('未分類', 'Unclassified')), clsOf = (r) => (CLS_KEY[r[N.class]] ? r[N.class] : '');
const clsLegend = (cs) => CLS_ORDER.filter((c) => cs.has(c)).map((c) => ({ name: clsLab(c), cls: clsC(c) }));
const midOf = (a) => (a.length ? a[Math.floor((a.length - 1) / 2)] : 0), sumOf = (a) => a.reduce((x, y) => x + y, 0);
const press = (attr, v, label, on = false) => `<button type="button" ${attr}="${esc(v)}"${on ? ' aria-pressed="true"' : ''}>${label}</button>`;
const yearLab = (y) => y.year + (y.partial ? '*' : ''), partNote = (ys) => { const p = ys.find((y) => y.partial); return p ? T(`* ${p.year} 年只到 ${+p.to.slice(5)} 月。`, `* ${p.year} runs to ${p.to}.`) : ''; };
// bands for a set of prices: 1, 2, 5, 10, 20… when they are far apart, else even steps
function priceBands(ps) {
  const lo = ps[0], hi = ps[ps.length - 1], e = [];
  if (hi / Math.max(lo, 0.01) > 12) { const E = [0]; for (let d = 1; d <= hi * 10; d *= 10) E.push(d, 2 * d, 5 * d); let a = E.findIndex((v, i) => E[i + 1] > lo); for (; ; a++) { e.push(E[a]); if (E[a] > hi) break; } }
  else { const s = VZ.ticks(hi - lo, 8)[1]; for (let v = Math.floor(lo / s + 1e-9) * s; ; v += s) { const x = +v.toPrecision(10); e.push(x); if (x > hi) break; } }     // compared as rounded: 0.1 added five times to 1.5 is a little over 2
  const n = e.slice(1).map(() => 0); let j = 0; ps.forEach((p) => { while (p >= e[j + 1]) j++; n[j]++; });
  return { e, n };
}
const bandP = (v) => '$' + (v >= 1e4 && RT.lang !== 'en' ? v / 1e4 + '萬' : v.toLocaleString('en-US', { maximumFractionDigits: 2 }));

/* ---------- overview of the results ---------- */
// folded: the bar alone; its figures are drawn when it is opened
const OV_SUM = () => `<summary><span>${T('結果分布：支付價、分類、製造國、ATC 趨勢', 'Breakdown: prices, classes, origin and ATC trend')}</span></summary>`;
function overviewHTML(rows, folded) {
  if (!rows.length) return '';
  if (folded) return `<details class="ov" id="ov" data-later>${OV_SUM()}<div class="ov-g"></div></details>`;
  const sc = scale, side = split(), on = A().cls, n = rows.length, paid = rows.filter((r) => r[N.price] > 0).length, figs = [];
  const share = (v, t = n) => VZ.pct(v / t);
  if (sc && sc.hi > sc.lo) {
    const { e, n: ns } = priceBands(sc.ps), mid = e.findIndex((v, i) => sc.med < e[i + 1]), to = (i) => +(e[i + 1] - 0.01).toFixed(2), lab = (i) => `${bandP(e[i])}–${bandP(e[i + 1])}`;
    figs.push(VZ.hold({ id: 'ov-p', cls: 'all', title: T('支付價落在哪裡', 'Where the prices lie'), sub: T(`深色是中位數 ${mnum('$' + fmtP(sc.med))} 所在的一段；點一段只看那個價位`, `the dark band holds the median, ${mnum('$' + fmtP(sc.med))}; press a band to keep only its prices`), label: T(`支付價分布：最低 $${fmtP(sc.lo)}、中位數 $${fmtP(sc.med)}、最高 $${fmtP(sc.hi)}`, `Prices: lowest $${fmtP(sc.lo)}, median $${fmtP(sc.med)}, highest $${fmtP(sc.hi)}`),
      pic: VZ.bars({ xs: ns.map((_, i) => bandP(e[i])), edges: e.map(bandP), v: ns, on: mid, h: side ? 190 : 170, tips: ns.map((v, i) => `${lab(i)}<br>${T(`${v} 項`, `${v} items`)}`), data: ns.map((v, i) => (v ? `data-ovprice="${e[i]}|${to(i)}"` : '')) }),
      table: { cap: T('每個價位有幾項', 'Items in each price band'), head: [T('支付價', 'Price'), T('品項', 'Items'), T('占比', 'Share')], on: ns.slice(0, mid).filter(Boolean).length, rows: ns.map((v, i) => [v, i]).filter((x) => x[0]).map(([v, i]) => [press('data-ovprice', `${e[i]}|${to(i)}`, mnum(lab(i))), v.toLocaleString(), share(v, sc.ps.length)]) } }));
  }
  const cls = CLS_ORDER.map((c) => { const xs = rows.filter((r) => clsOf(r) === c); return { c, n: xs.length, med: midOf(xs.map((r) => r[N.price]).filter((p) => p > 0).sort((a, b) => a - b)) }; }).filter((x) => x.n);
  figs.push(VZ.hold({ id: 'ov-c', title: T('藥品分類', 'Drug class'), label: T('各藥品分類的品項數：', 'Items in each class: ') + cls.map((x) => clsLab(x.c) + ' ' + x.n).join(T('、', ', ')),
    pic: VZ.hbars({ rows: cls.map((x) => ({ name: clsLab(x.c), v: x.n, txt: x.n.toLocaleString(), cls: clsC(x.c), on: on === x.c && !!x.c, data: x.c ? `data-ovcls="${esc(x.c)}" data-go1` : '', tip: `${clsLab(x.c)}<br>${x.n} (${share(x.n)})` })) }),
    table: { cap: T('各分類的品項數與價格', 'Items and prices by class'), head: [T('分類', 'Class'), T('品項', 'Items'), T('占比', 'Share'), T('中位價', 'Median')], on: cls.findIndex((x) => x.c && x.c === on), rows: cls.map((x) => [x.c ? press('data-ovcls', x.c, esc(clsLab(x.c)), on === x.c) : clsLab(''), x.n.toLocaleString(), share(x.n), x.med ? '$' + fmtP(x.med) : '—']) } }));
  if (S.scope === 'every' || S.scope === 'delisted') { const st = [['paid', T('給付中', 'Reimbursed'), paid, 'c4'], ['delisted', T('已取消給付', 'Delisted'), n - paid, 'w4']].filter((x) => x[2]); figs.push(VZ.hold({ id: 'ov-s', title: T('給付狀態', 'Status'), label: st.map((x) => x[1] + ' ' + x[2]).join(T('、', ', ')), pic: VZ.hbars({ rows: st.map(([k, l, v, c]) => ({ name: l, v, txt: v.toLocaleString(), cls: c, data: `data-ovscope="${k}" data-go1` })) }), table: { cap: T('給付中與已取消', 'Reimbursed and delisted'), head: [T('狀態', 'Status'), T('品項', 'Items'), T('占比', 'Share')], rows: st.map(([k, l, v]) => [press('data-ovscope', k, l), v.toLocaleString(), share(v)]) } })); }
  figs.push(countryHTML(rows, last && last.lic));
  const ctrl = {}; if (fdaD) rows.forEach((r) => { const lv = TW.ctrlLevel((licOf(r) || [])[F.controlled]); if (lv) ctrl[lv] = (ctrl[lv] || 0) + 1; });
  const cs = Object.entries(ctrl).sort(), lvl = (lv) => T(`第${'一二三四'[lv - 1]}級`, `Schedule ${lv}`);
  if (cs.length) figs.push(VZ.hold({ id: 'ov-l', title: T('管制藥品', 'Controlled drugs'), label: cs.map(([lv, v]) => lvl(lv) + ' ' + v).join(T('、', ', ')), pic: VZ.hbars({ max: Math.max(...cs.map((x) => x[1])), rows: cs.map(([lv, v]) => ({ name: lvl(lv), v, txt: String(v), on: A().ctrl === lv, data: `data-ovctrl="${lv}" data-go1` })) }), table: { cap: T('各級管制藥品', 'Items in each schedule'), head: [T('級別', 'Schedule'), T('品項', 'Items'), T('占比', 'Share')], rows: cs.map(([lv, v]) => [press('data-ovctrl', lv, lvl(lv), A().ctrl === lv), String(v), share(v)]) } }));
  const cp = classPrefix(rows); if (cp) figs.push(`<details class="ctr all" data-ctr="${esc(cp)}"${S.ctrOpen ? ' open' : ''}><summary>${T(`ATC ${esc(cp)} 這一類的歷年變化`, `ATC ${esc(cp)} over the years`)}</summary><div class="ctr-box" data-ctrbox></div></details>`);
  const say = !sc ? T(`這 ${mnum(n.toLocaleString())} 項都已取消給付`, `All ${mnum(n.toLocaleString())} items are delisted`) : sc.lo === sc.hi ? T(`支付價都是 ${mnum('$' + fmtP(sc.lo))}`, `Every price is ${mnum('$' + fmtP(sc.lo))}`) : T(`支付價從 ${mnum('$' + fmtP(sc.lo))} 到 ${mnum('$' + fmtP(sc.hi))}，一半的品項不超過 ${mnum('$' + fmtP(sc.med))}`, `Prices run from ${mnum('$' + fmtP(sc.lo))} to ${mnum('$' + fmtP(sc.hi))}; half the items cost ${mnum('$' + fmtP(sc.med))} or less`);
  return `${side ? `<section class="ov" id="ov"><h2>${say}</h2>` : `<details class="ov" id="ov">${OV_SUM()}`}<div class="ov-g">${figs.join('')}</div>${side ? '</section>' : '</details>'}`;
}

/* ---------- detail ---------- */
// one topic of an open drug in a box of its own: its name, what its figures say, then the figures
const bx = (title, inner, say = '', key = '') => `<section class="bx"><h3>${title}</h3>${say || key ? `<p class="st"${key ? ` data-say="${key}"` : ''}>${say}</p>` : ''}${inner}</section>`;
const kv = (rows) => `<dl class="kv">${rows.filter((x) => x && x[1]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
function ruleFile(r, c) { const files = r[N.ruleFiles] ? r[N.ruleFiles].split(',') : []; return files.find((x) => x.startsWith(c + '_')) || ''; }
function zoomBtn(src, cap, inner) { return `<button type="button" class="zoom" data-photo="${esc(src)}" data-cap="${esc(cap)}" aria-label="${T('放大照片', 'Enlarge photo')}" title="${T('點一下放大', 'Click to enlarge')}">${inner}</button>`; }
const TABS = [['sum', '重點', 'Key points'], ['same', '同成分', 'Same drug'], ['rules', '給付規定', 'NHI rules'], ['calc', '計算', 'Work out'], ['price', '價格', 'Price']];
const tabsOf = (r) => { const n = rxSameN(r); return TABS.filter(([k]) => (k !== 'rules' || r[N.ruleChapters]) && (k !== 'calc' || rxCalcKind(r) || (r[N.price] > 0 && costKind(r)))).map((t) => (t[0] === 'same' && n ? [t[0], `${t[1]} <i class="n">${n}</i>`, `${t[2]} <i class="n">${n}</i>`] : t)); };
const ICO = {
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6h10M4 12h10M4 18h7M18 15v6M15 18h6"/></svg>',
  cmp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="7" height="14" rx="1.5"/><rect x="14" y="5" width="7" height="14" rx="1.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
  watch: '<svg class="star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>',
  mcard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
};
const iconBtn = (act, ico, zh, en, cls = '') => `<button type="button" class="ib${cls}" data-act="${act}" aria-label="${T(zh, en)}" title="${T(zh, en)}">${ICO[ico]}</button>`;
// an icon with a short word under it, for the detail's own tools (the full wording stays in the tooltip)
const labBtn = (act, ico, zh, en, szh, sen, extra = '') => `<button type="button" class="ib lb" data-act="${act}"${extra} title="${T(zh, en)}">${ICO[ico]}<span>${T(szh, sen)}</span></button>`;
// a change of price that is announced but not in effect yet
const nextOf = (r) => { const m = /^(\d{4}-\d{2}-\d{2}):(.+)$/.exec(r[N.next] || ''); return m ? { date: m[1], price: +m[2] || 0 } : null; };
const notYet = (r) => r[N.price] > 0 && r[N.priceSince] > todayISO();
function nextText(r) {
  const x = nextOf(r); if (!x) return '';
  return x.price > 0 ? (r[N.price] > 0 ? T(`${x.date} 起改為 $${fmtP(x.price)}`, `$${fmtP(x.price)} from ${x.date}`) : T(`${x.date} 起恢復給付 $${fmtP(x.price)}`, `paid for again from ${x.date}, $${fmtP(x.price)}`)) : T(`${x.date} 起取消給付`, `no longer paid for from ${x.date}`);
}
const nextTag = (r) => { const t = nextText(r); return t ? `<span class="tag nxt">${t}</span>` : ''; };
// what it costs and where that stands in its price group, then the claims and the rules; a cell with nothing to say is left out
// its pages, one at a time: the bar chooses which
const pageOf = (id, tabs) => { let k = tabOf.get(id) || 'sum'; if (k === 'use') k = 'price'; return tabs.some((t) => t[0] === k) ? k : 'sum'; };
const tabsHTML = (tabs, on, html) => `<div class="tabs" role="tablist">${tabs.map(([k, zh, en]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === on}">${T(zh, en)}</button>`).join('')}</div>
    <div class="tabp" role="tabpanel" data-panel="${on}">${html}</div>`;
const onePage = (html) => `<div class="tabp solo" data-panel="sum">${html}</div>`;   // a licence without an NHI code has one page and no bar
function kpiHTML(r) {
  const g = grpInfo(r), later = nextTag(r);
  const price = r[N.price] > 0 ? `<span class="kk">${notYet(r) ? T('公告的支付價', 'Announced') : T('健保支付價', 'NHI price')}</span><span class="kv">$${fmtP(r[N.price])}</span><span class="ks">${notYet(r) ? T(`${esc(r[N.priceSince])} 才生效`, `from ${esc(r[N.priceSince])}`) : T(`${esc(r[N.priceSince] || '—')} 起`, `since ${esc(r[N.priceSince] || '—')}`)}</span>`
    : `<span class="kk">${T('健保支付價', 'NHI price')}</span><span class="kv gone">${T('已取消給付', 'Delisted')}</span><span class="ks">${r[N.lastPaidPrice] ? T(`最後 $${fmtP(r[N.lastPaidPrice])}`, `last $${fmtP(r[N.lastPaidPrice])}`) : esc(r[N.priceSince] || '')}</span>`;
  const grp = g ? `<div class="kg"><span class="kk">${T(`同組 ${g.n} 項`, `Group of ${g.n}`)}${g.foil ? `<i class="fo">${T('鋁箔包裝', ' foil packs')}</i>` : ''}</span><span class="kl${g.low ? ' lo' : ''}">${g.hi === g.lo ? T('全部同價', 'same price') : g.low ? T('最低價', 'lowest price') : T(`比最低貴 ${g.label.slice(1)}`, `${g.label} vs low`)}</span>${g.hi > g.lo ? stripHTML(g) : ''}</div>` : '';
  return `<div class="kpis"><div class="kp">${price}</div>${grp}<div class="ku" data-kpi-use hidden></div></div>${later ? `<p class="k-next">${later}</p>` : ''}`;
}
// last full year of claims and its change on the year before
async function fillUseKpi(el, r) {
  if (!el) return;
  try { await loadUsage(); } catch (e) { return; }
  const ys = usageD.years, mine = usageD.q[r[N.code]];
  if (!el.isConnected || !ys.length || !mine) return;
  let i = ys.length - 1; while (i > 0 && ys[i].partial) i--;
  const v = (mine[i] || [0])[0], pv = i > 0 ? (mine[i - 1] || [0])[0] : 0;
  if (!v && !pv) return;
  const ch = pv ? Math.round(((v - pv) / pv) * 100) : null;
  el.innerHTML = `<span class="kk">${T(`${ys[i].year} 醫令量`, `${ys[i].year} claims`)}</span><span class="kl">${fmtN(v)}</span>${ch != null ? `<span class="ks">${ch > 0 ? '↑' : ch < 0 ? '↓' : '→'} ${Math.abs(ch)}% ${T('較前一年', 'in a year')}</span>` : ''}`;
  el.hidden = false;
}
// an indication: long ones show four lines and a button for the rest
function indHTML(text) {
  const t = String(text || '');
  if (t.length <= 140) return `<span class="ind">${esc(t)}</span>`;
  return `<span class="ind clamp">${esc(t)}</span><button type="button" class="small ind-more" data-indmore aria-expanded="false">${T('展開全文', 'Show all')}</button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-indmore]'); if (!b) return;
  e.stopPropagation();
  const t = b.previousElementSibling, more = t.classList.toggle('clamp');
  b.setAttribute('aria-expanded', String(!more)); b.textContent = more ? T('展開全文', 'Show all') : T('收合', 'Show less');
}, true);
// the tools: the leaflet first, the rest of the copying and collecting behind "More"
const moreBtn = (act, ico, zh, en) => `<button type="button" data-act="${act}">${ICO[ico]}<span>${T(zh, en)}</span></button>`;
const toolsHTML = (f, main, more) => `<div class="d-tools">${f ? leafRow(f) : ''}${main}<details class="menu d-more"><summary>${ICO.more}<span>${T('更多', 'More')}</span></summary><div class="menu-pop">${more}</div></details>${iconBtn('close', 'close', '收合', 'Close', ' x')}</div>`;
function detailHTML(r) {
  const f = licOf(r), id = r[N.code];
  const photo = photoOf(r);
  // that it is paid for, and that its licence is valid, is the ordinary case: the price and the pages say so. A shortage or a recall has its own line below
  const statusTags = [clsTag(r[N.class]), sizeTag(r), ctrlTag(f), pkgTag(r), rmpTag(f), licOdd(f)].join('');
  const tabs = tabsOf(r);
  return `<div class="detail" id="d-${esc(id)}" data-code="${esc(id)}">
    <div class="d-back"><button type="button" data-act="close">← ${T('返回', 'Back')}</button><span>${esc(nmR(r))}</span></div>
    ${toolsHTML(f, labBtn('watch', 'watch', '關注：有調價、缺藥、回收或給付規定修訂時，在首頁告訴你', 'Watch: price changes, shortages, recalls and revised rules show on the first page', '關注', 'Watch', ` aria-pressed="${watched(id)}"`) + labBtn('mcard', 'mcard', '加入用藥卡（可存成圖片或 PDF）', 'Add to the medication card (save it as a picture or PDF)', '用藥卡', 'Med card', ` aria-pressed="${mcHas(id)}"`) + labBtn('cmp', 'cmp', '加入比較（最多 4 個）', 'Add to compare (up to 4)', '比較', 'Compare', ` aria-pressed="${(S.cmp || []).includes(id)}"`),
      moreBtn('copy', 'copy', '複製摘要', 'Copy the summary') + moreBtn('link', 'link', '複製連結', 'Copy the link'))}
    <div class="d-top"><div class="d-head">
      <div class="d-pic${photo ? '' : ' noimg'}">${photo ? zoomBtn(photo, nmR(r), `<img src="${esc(photo)}" alt="${esc(T('藥品外觀照片', 'Photo of the drug'))}" decoding="async">`) : formIcon(r[N.form])}</div>
      <div class="d-title"><h2>${nmHTML(r[N.zh], r[N.en], esc)}</h2>${r[N.zh] ? `<div class="en">${esc(enTidy(r[N.en]))}</div>` : ''}${rxIdent(r[N.ingredient], r[N.form], f)}<div class="tags"><span class="cd">${esc(id)}</span>${statusTags}</div></div>
    </div>
    ${kpiHTML(r)}</div>
    ${notesHTML(f, r[N.ingredient], r[N.atc])}
    ${tabsHTML(tabs, pageOf(id, tabs), tabHTML(r, pageOf(id, tabs)))}
  </div>`;
}
/* the facts of a drug in one box, two columns where there is room: how it is listed, and its licence with who holds and makes it.
   Each is said once: what the name, the tags, the price or the box above already say is left out, and so is the ordinary (a valid licence) */
const factsHTML = (a, b, more = '') => `<section class="bx facts"><h3>${T('基本資料', 'Facts')}</h3><div class="f2">${kv(a)}${kv(b)}</div>${more}</section>`;
// one name for the vendor, the applicant and the plant when they are the same company; a character the NHI file lost ("?") still counts as the same
const coKey = (s) => TW.fold(String(s || '')).replace(/[\s()（）.,，・·"“”]/g, ''), coRe = (s) => new RegExp('^' + coKey(s).replace(/[*+^${}|[\]\\\/-]/g, '\\$&').replace(/[?？]/g, '.'));
const coSame = (a, b) => !coKey(a) || !coKey(b) || coRe(a).test(coKey(b)) || coRe(b).test(coKey(a));
function whoRows(r, f) {
  const own = f ? f[F.applicant] : '', who = r ? r[N.vendor] : own, plant = f && f[F.maker] ? f[F.maker] : r ? r[N.maker] : '', at = f && f[F.maker] && f[F.country] ? ` <span class="mu">${esc(countryName(f[F.country]))}</span>` : '', lab = r ? T('藥商', 'Vendor') : T('申請商', 'Applicant');
  const rows = who && plant && coRe(who).test(coKey(plant)) ? [[T('廠商', 'Maker'), esc(plant) + at]] : [[lab, esc(who)], [T('製造廠', 'Manufacturer'), plant ? esc(plant) + at : '']];
  if (r && own && !coSame(who, own)) rows.push([T('申請商', 'Applicant'), esc(own)]);
  if (r && f && r[N.maker] && !coSame(r[N.maker], plant)) rows.push([T('健保登錄的廠', 'Plant in the NHI list'), esc(r[N.maker])]);
  return rows;
}
// the licence's ingredients, each once; only where they say something the name above does not (another salt, another name)
const ingAbc = (s) => ING_SYN.reduce((t, [a, b]) => t.replace(a, b), String(s || '').toUpperCase());
const licIngs = (f, r) => (!r || ingKey(r[N.ingredient], '+') === ingKey(f[F.ingredients], ';') || (ingAbc(f[F.ingredients]).match(/[A-Z]{3,}/g) || []).every((w) => ingAbc(r[N.ingredient]).replace(/[^A-Z]/g, '').includes(w)) ? '' : esc([...new Set(String(f[F.ingredients] || '').split(';').map((x) => ingTidy(x.trim())).filter(Boolean))].join(T('、', ', '))));
// its files at the TFDA: their list is large, so it is fetched when it is asked for
function docsHTML(f) {
  if (!extraD) return '';
  if (!extraD.leaflets) return `<button type="button" class="lnk" data-docs>${T('列出外盒、仿單和許可證檔案', 'List the carton, leaflet and licence files')}</button>`;
  const lf = extraD.leaflets[f[F.licence]]; if (!lf) return '';
  const link = (p, label) => `<a href="${esc(mcp(p))}" target="_blank" rel="noopener">${label} ↗</a>`, n = (a, i) => (a.length > 1 ? ' ' + (i + 1) : '');
  return `<span class="ext">${lf[0].map((p, i) => link(p, /^exportpdf\//.test(p) ? T('許可證資料', 'Licence record') : T('仿單', 'Leaflet') + n(lf[0], i))).join('')}${lf[1].map((p, i) => link(p, T('外盒', 'Carton') + n(lf[1], i))).join('')}</span>`;
}
function licRows(f, r) {
  const x = TW.licText(f), no = esc(f[F.licence]), day = (d) => `<span class="cd">${esc(d)}</span>`, issued = f[F.issued], until = f[F.validUntil];
  return [[T('許可證', 'Licence'), f[F.licId] ? `<a href="${TW.licUrl(f[F.licId])}" target="_blank" rel="noopener" title="${T('食藥署藥品許可證查詢', 'TFDA licence lookup')}">${no} ↗</a>` : no],
    ...(f[F.status] ? [[T('狀態', 'Status'), `<span class="tag off">${esc(f[F.status])}</span> ${day(f[F.cancelDate] || '')} ${esc(f[F.cancelReason] || '')}`], [T('發證日期', 'Issued'), issued ? day(issued) : '']]
      : [[T('效期', 'Valid'), issued || until ? `${day(issued || '')} – ${day(until || '')}${licPast(f) ? ` <span class="tag late">${T('已過', 'passed')}</span><br><span class="mu">${PAST_SAY()}</span>` : ''}` : '']]),
    [T('類別', 'Category'), r ? esc(catN(f[F.category])) : ''],
    [T('管制', 'Controlled'), TW.ctrlLevel(f[F.controlled]) ? '' : esc(ctlN(f[F.controlled]))],
    [T('主成分', 'Ingredients'), licIngs(f, r)],
    [T('包裝', 'Package'), x ? esc(x.package.replace(/;;/g, '；')) : '']];
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-docs]'); if (!b) return;
  e.stopPropagation(); b.disabled = true; b.textContent = T('載入中…', 'Loading…'); loadLeaflets();
}, true);
// recalls older than two years: the latest ones already stand under the name
const oldRecalls = (f) => { const rc = recallsOf(f); return rc.length && rc[0][0] < yearsAgo(2) ? `<details class="bx rc-old"><summary><b>${T('回收紀錄', 'Recalls')}</b> <small>${T(`${rc.length} 次，最近 ${esc(rc[0][0].slice(0, 7))}`, `${rc.length}, latest ${esc(rc[0][0].slice(0, 7))}`)}</small></summary>${recallText(f)}</details>` : ''; };
// how many the list will show: in the same scope, with the same filters, and a product in two packs once
const inList = (t) => { const sc = S.scope === 'lic' ? 'every' : S.scope, pack = A().pkg ? 'both' : S.pack || 'foil'; return nhiD.rows.filter((x) => (sc === 'every' || (x[N.price] > 0) === (sc === 'paid')) && t(x) && passes(x) && !behindTwin(x, sc, pack)).length; };
const seeN = (act, n) => (n > 1 ? ` <button type="button" class="lnk" data-act="${act}">${T(`看 ${n} 項`, `See ${n}`)}</button>` : '');
function tabHTML(r, tab) {
  const f = licOf(r);
  if (tab === 'sum') {
    const sibs = siblings(r), foil = TW.isFoil(r[N.code]) || hasFoilTwin(r), atc = r[N.atc] || '';
    const ind = f && TW.licText(f) ? String(TW.licText(f).indication || '').trim() : null;
    return `${rxBox(r, f)}${kinHTML(f, r)}${f && ind !== '' ? `<section class="d-ind"><h3>${T('適應症', 'Indication')}</h3>${ind ? indHTML(ind) : `<span class="hint">${T('載入中…', 'Loading…')}</span>`}</section>` : ''}
    ${factsHTML([
        ...(f ? licRows(f, r) : []),
        ...(f ? [] : [[T('許可證', 'Licence'), `<span class="mu">${fdaD ? T('找不到對應的許可證資料', 'No matching licence record') : T('載入中…', 'Loading…')}</span>`]]),
        ...whoRows(r, f),
      ], [
        ['ATC', atc ? `<span class="cd">${esc(atc)}</span>${seeN('atc', inList((x) => x[N.atc] === atc))}` : ''],
        [T('同類', 'Class'), atc.length > 5 ? `<span class="cd">${esc(atc.slice(0, 5))}</span>${seeN('atc5', inList((x) => x[N.atc].startsWith(atc.slice(0, 5))))}` : ''],
        [T('首次收載', 'First listed'), r[N.firstListed] ? `<span class="cd">${esc(r[N.firstListed])}</span>` : ''],
        [T('其他包裝', 'Other pack'), sibs.length ? `<span class="sib">${sibs.map((s) => `<button type="button" data-go="${esc(s[N.code])}">${esc(s[N.code])} ${s[N.price] > 0 ? '$' + fmtP(s[N.price]) : T('已取消給付', 'delisted')}</button>`).join('')}</span>` : ''],
        [T('檔案', 'Files'), f ? docsHTML(f) : ''],
        [T('其他網站', 'Elsewhere'), extLinks(r[N.ingredient], atc)],
      ], foil ? `<p class="note">${T('代號末兩碼 G0 是鋁箔包裝，適用較高的最低價；和 00 的對應依健保資料推得，以健保署公告為準。', 'Codes ending in G0 are foil packs with a higher price floor. Their pairing with 00 is worked out from the NHI data; the NHIA’s notices take precedence.')}</p>` : '')}${f ? oldRecalls(f) : ''}`;
  }
  if (tab === 'same') return rxSameTab(r);
  if (tab === 'calc') return rxCalcHTML(r) + (rxCosts(r) ? '' : costHTML(r));
  if (tab === 'price') return bx(T('價格歷程', 'Price history'), '<div class="tl" data-tl></div>', r[N.price] > 0 ? T(`現在的支付價是 ${mnum('$' + fmtP(r[N.price]))}`, `The price now is ${mnum('$' + fmtP(r[N.price]))}`) : T('已取消給付', 'No longer reimbursed'), 'price') + `<div data-usage>${bx(USE_T(), `<p class="hint">${T('載入中…', 'Loading…')}</p>`)}</div>`;
  if (tab === 'rules') return `<div data-rulebox><p class="hint">${T('載入給付規定…', 'Loading the rules…')}</p></div>`;
  return '';
}
// every reimbursed item in the same NHI price group, gathered by price: one row per price, this item's price marked
const USE_T = () => T('每年的醫令量', 'Claims per year');
const grpLine = (r) => `<p class="grp-l"><span>${esc(grpTidy(r[N.group]))}</span>${seeN('group', inList((x) => x[N.group] === r[N.group]))}</p>`;
function groupBars(r) {
  const items = nhiD.rows.filter((x) => x[N.group] === r[N.group] && x[N.price] > 0).sort((a, b) => a[N.price] - b[N.price] || (a[N.zh] || a[N.en]).localeCompare(b[N.zh] || b[N.en]));
  const n = items.length, title = T('同分組比價', 'Price group');
  if (n < 2) return bx(title, grpLine(r), n && items[0] === r ? T('同分組只有這一項', 'The only item in its price group') : '');
  // foil packs (G0) have a higher price floor, so this item is ranked only among its own kind of pack
  const foil = TW.isFoil(r[N.code]), kin = items.filter((x) => TW.isFoil(x[N.code]) === foil), anyFoil = items.some((x) => TW.isFoil(x[N.code])), mixed = anyFoil && kin.length < n;
  const below = kin.filter((x) => r[N.price] > 0 && x[N.price] < r[N.price]).length, tied = kin.filter((x) => x !== r && x[N.price] === r[N.price]).length, who = mixed ? T(foil ? '鋁箔包裝' : '一般包裝', foil ? 'foil packs' : 'standard packs') : '';
  const say = !(r[N.price] > 0) ? T(`還有 ${mnum(n)} 項給付中`, `${mnum(n)} others in the price group are reimbursed`)
    : below ? T(`${who ? who + ' ' : ''}${mnum(kin.length)} 項裡，有 ${mnum(below)} 項比這個便宜`, `Of ${mnum(kin.length)} ${who || 'items'} in the price group, ${mnum(below)} cost less`)
      : T(`在${who || ''} ${mnum(kin.length)} 項裡是最低價${tied ? `，另外 ${mnum(tied)} 項同價` : ''}`, `The lowest price of ${mnum(kin.length)} ${who || 'items'} in the group${tied ? `, shared with ${mnum(tied)} more` : ''}`);
  if (items[0][N.price] === items[n - 1][N.price]) return bx(title, grpLine(r), T(`${mnum(n)} 項都是 ${mnum('$' + fmtP(items[0][N.price]))}`, `All ${mnum(n)} are ${mnum('$' + fmtP(items[0][N.price]))}`));
  const tiers = []; items.forEach((x) => { const t = tiers[tiers.length - 1], q = { cls: clsC(clsOf(x)), me: x === r, sq: TW.isFoil(x[N.code]), tip: `${nmR(x)}<br>${clsLab(clsOf(x))}${TW.isFoil(x[N.code]) ? T('，鋁箔包裝', ', foil pack') : ''}<br>$${fmtP(x[N.price])}`, data: `data-go="${esc(x[N.code])}"` }; if (t && t.p === x[N.price]) t.xs.push(q); else tiers.push({ p: x[N.price], xs: [q] }); });
  tiers.forEach((t) => t.xs.sort((a, b) => b.me - a.me || (a.cls < b.cls ? 1 : -1)));
  return bx(title, grpLine(r) + VZ.hold({ fold: 'grp', name: T('同分組每一項的支付價', 'The price of every item in the group'), legend: [...clsLegend(new Set(items.map(clsOf))), ...(r[N.price] > 0 ? [{ name: T('這個藥', 'This drug'), cls: 'ring' }] : []), ...(anyFoil ? [{ name: T('方點是鋁箔包裝', 'square: foil pack'), cls: 'foil' }] : [])], label: T(`同分組 ${n} 項，$${fmtP(items[0][N.price])} 到 $${fmtP(items[n - 1][N.price])}`, `${n} items, $${fmtP(items[0][N.price])} to $${fmtP(items[n - 1][N.price])}`),
    pic: VZ.dots({ tiers, fmt: (p) => '$' + fmtP(p), me: r[N.price] > 0 ? r[N.price] : null }),
    table: { cap: T(`${mnum(n)} 項，由便宜到貴`, `${mnum(n)} items, cheapest first`), head: [T('品項', 'Item'), T('分類', 'Class'), ...(mixed ? [T('包裝', 'Pack')] : []), T('支付價', 'Price')], on: items.indexOf(r), cls: 'mix', rows: items.map((x) => [x === r ? `${esc(nmR(x))} (${T('這個藥', 'this drug')})` : press('data-go', x[N.code], esc(nmR(x))), `<span class="t">${esc(clsLab(clsOf(x)))}</span>`, ...(mixed ? [`<span class="t">${TW.isFoil(x[N.code]) ? T('鋁箔', 'Foil') : T('一般', 'Standard')}</span>`] : []), '$' + fmtP(x[N.price])]) } }), say);
}
// the TFDA's leaflet page for a licence, in sections; it passes on to the scanned leaflet when there is no text version.
// Cancelled licences and raw materials have none.
const leafUrl = (f) => 'https://mcp.fda.gov.tw/im_detail_1/' + encodeURIComponent(f[F.licence]);
const leafRow = (f) => (!f || f[F.status] || isRaw(f) ? '' : `<a class="leaf" href="${esc(leafUrl(f))}" target="_blank" rel="noopener" title="${T('用法用量、禁忌、交互作用、副作用', 'Dosing, contraindications, interactions, side effects')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6.5C10 4.9 7.2 4.5 4 4.8v13.6c3.2-.3 6 .1 8 1.7 2-1.6 4.8-2 8-1.7V4.8c-3.2-.3-6 .1-8 1.7zM12 6.5v13.6"/></svg><b>${T('看仿單', 'Leaflet')}</b><i><span>${T('食藥署', 'TFDA, in Chinese')} </span>↗</i></a>`);
const licPhoto = (f) => { const looks = looksOf(f), i = extraD ? extraD.lookCols.indexOf('photo') : -1, l = i >= 0 ? looks.find((x) => x[i]) : null; return l ? pic(l[i]) : ''; };
const licDomId = (f) => 'dl-' + String(f[F.licId] || f[F.licence]).replace(/[^\w-]/g, '_');
// licences without an NHI code, the first 50; with "by group" on, gathered by the same ingredients and form,
// each group saying what the NHI pays for those ingredients
function licListHTML(L) {
  const top = L.slice(0, 50);
  if (!S.byGroup) return top.map(licRowHTML).join('');
  const gs = new Map();
  top.forEach((f) => { const k = ingKey(f[F.ingredients], ';') + '|' + (f[F.form] || ''); const g = gs.get(k); if (g) g.push(f); else gs.set(k, [f]); });
  let h = '';
  for (const fs of gs.values()) {
    const f = fs[0], same = sameIngredient(f), paid = same.filter((r) => r[N.price] > 0).map((r) => r[N.price]);
    const lo = paid.length ? Math.min(...paid) : 0, hi = paid.length ? Math.max(...paid) : 0, first = licFirstIng(f);
    h += `<li class="grp-h"><span class="gn">${esc(ingTidy(String(f[F.ingredients] || '').replace(/;+/g, ' + ')))}${f[F.form] ? ' · ' + esc(fmN(f[F.form])) : ''}</span><span class="gm">${T(`${fs.length} 張許可證`, `${fs.length} licence${fs.length > 1 ? 's' : ''}`)} · ${paid.length ? T(`健保同成分給付中 <b>${paid.length}</b> 項，<b>$${fmtP(lo)}</b>${hi > lo ? ' – $' + fmtP(hi) : ''}`, `NHI pays for <b>${paid.length}</b> with these ingredients, <b>$${fmtP(lo)}</b>${hi > lo ? ' – $' + fmtP(hi) : ''}`) : T('健保沒有同成分的給付品項', 'no NHI item with these ingredients')}</span>${paid.length && first ? `<button type="button" class="small" data-fixq="${esc(first)}">${T('看健保品項', 'See NHI items')}</button>` : ''}</li>` + fs.map(licRowHTML).join('');
  }
  return h;
}
// the licence's prescription category in a word or two
function catShort(v) {
  const s = String(v || '');
  if (/成藥/.test(s)) return T('成藥', 'OTC (general sale)');
  if (/指示藥品/.test(s)) return T('指示藥', 'Pharmacy OTC');
  if (/原料|膠囊|調劑/.test(s)) return T('原料／調劑用', 'Raw material');
  if (/醫師|處方|檢驗師/.test(s)) return T('處方藥', 'Prescription');
  return s;
}
function licRowHTML(f) {
  const no = f[F.licence], isOpen = openLic.has(no), src = licPhoto(f), tags = relTag(f[F.form], f[F.zh] + ' ' + f[F.en]) + ctrlTag(f) + alertTags(f), cat = catShort(f[F.category]);
  const li = (cls, inner) => `<li data-lic="${esc(no)}"${isOpen ? ' class="open"' : ''}><button type="button" class="${cls}" aria-expanded="${isOpen}" aria-controls="${licDomId(f)}" title="${esc(f[F.category] || '')}">${inner}</button>${paneHTML(isOpen, () => licDetailHTML(f))}</li>`;
  const noPrice = `<span class="nop">${T('無健保價', 'No NHI price')}</span>`;
  if (S.rview === 'table') return li('row t', `
    <span class="c-nm"><span class="nm">${nmHTML(f[F.zh], f[F.en])}</span>${f[F.zh] ? `<span class="en">${hl(enTidy(f[F.en]))}</span>` : ''}</span>
    <span class="c-cd cd">${hl(no)}</span><span class="c-cls">${esc(cat)}</span><span class="c-ing">${hl(ingTidy(f[F.ingredients]))}</span>
    <span class="c-form">${esc(fmN(f[F.form]))}${tags ? ` <span class="tags">${tags}</span>` : ''}</span><span class="c-pr">${noPrice}</span><span class="c-bar" aria-hidden="true"></span>`);
  if (S.rview === 'cards') {
    const lk = looksLine(f);
    return li('row c', `<span class="card-ph${src ? '' : ' noimg'}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : `${formIcon(f[F.form])}<small>${T('沒有照片', 'No photo')}</small>`}</span>
    <span class="card-nm">${nmHTML(f[F.zh], f[F.en])}</span><span class="card-lk">${lk ? esc(lk) : hl(ingTidy(f[F.ingredients]))}</span>
    <span class="card-pr">${noPrice}<span>${esc(cat)}</span></span>`);
  }
  return li('row', `
    <span class="thumb${src ? '' : ' noimg'}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : formIcon(f[F.form])}</span>
    <span class="main"><span class="nm">${nmHTML(f[F.zh], f[F.en])}${tags ? ` <span class="tags">${tags}</span>` : ''}</span>${f[F.zh] ? `<span class="en">${hl(enTidy(f[F.en]))}</span>` : ''}
      <span class="meta"><span class="ln">${ingLine(f[F.ingredients])}${f[F.form] ? `<span class="fm">${esc(fmN(f[F.form]))}</span>` : ''}</span><span class="ln"><span class="cat">${esc(cat)}</span><span class="cd">${hl(no)}</span>${licAtc(f) ? `<span>ATC ${hl(licAtc(f))}</span>` : ''}</span></span>
      ${indHits.has('L:' + no) ? `<span class="ind-hit"><b>${T('適應症', 'Indication')}</b> ${indSnippet(indText(f), tokens())}</span>` : ''}</span>
    <span class="pr">${noPrice}</span>`);
}

/* ---------- a licence without an NHI code: what TFDA has, and the NHI items with the same ingredients ---------- */
// ingredient names written the same way in both lists: no brackets, strengths or water of crystallisation, the usual salt short forms
const ING_SYN = [[/HYDROCHLORIDE/g, 'HCL'], [/HYDROBROMIDE/g, 'HBR'], [/\b(ANHYDROUS|MONOHYDRATE|DIHYDRATE|TRIHYDRATE|HEMIHYDRATE|SESQUIHYDRATE)\b/g, ''], [/PARACETAMOL/g, 'ACETAMINOPHEN']];
function ingName(s) {
  let t = String(s || '').toUpperCase(), p;
  do { p = t; t = t.replace(/\([^()]*\)/g, ' '); } while (t !== p);
  t = ING_SYN.reduce((x, [a, b]) => x.replace(a, b), t);
  return t.replace(/\s+[\d.]+\s*(MG|G|MCG|ΜG|UG|ML|IU|U|%|MEQ|MMOL|UNITS?|KIU|MIU)\b.*$/, '').replace(/[^A-Z0-9 ,.\-']/g, ' ').replace(/\s+/g, ' ').trim();
}
const ingKey = (list, sep) => [...new Set(String(list || '').split(sep).map(ingName).filter(Boolean))].sort().join('+');
let ingIndex = null;
function sameIngredient(f) {
  if (!ingIndex || ingIndex.n !== nhiD.rows.length) {
    const m = new Map();
    nhiD.rows.forEach((r) => { const k = ingKey(r[N.ingredient], '+'); if (!k) return; const a = m.get(k) || []; a.push(r); m.set(k, a); });
    ingIndex = { n: nhiD.rows.length, m };
  }
  const form = String(f[F.form] || '').slice(0, 2), sameForm = (r) => (form && String(r[N.form] || '').startsWith(form) ? 1 : 0);
  // reimbursed first, the same form next, then by price
  return (ingIndex.m.get(ingKey(f[F.ingredients], ';')) || []).slice()
    .sort((a, b) => (b[N.price] > 0) - (a[N.price] > 0) || sameForm(b) - sameForm(a) || a[N.price] - b[N.price]);
}
const licFirstIng = (f) => ingName(String(f[F.ingredients] || '').split(';')[0]);
// a shortage, recalls and safety notices: short labels in one row; each opens in place
const notesHTML = (f, ing, atc) => { const h = alertBanners(f) + safetyBanner(ing, atc); return h ? `<div class="notes">${h}</div>` : ''; };
function licDetailHTML(f) {
  const no = f[F.licence], photo = licPhoto(f), name = nmF(f);
  const tags = [`<span class="tag off">${T('無健保代號', 'No NHI code')}</span>`, f[F.category] ? `<span class="tag">${esc(catN(f[F.category]))}</span>` : '', ctrlTag(f), rmpTag(f), licOdd(f)].join('');
  return `<div class="detail" id="${licDomId(f)}" data-lic="${esc(no)}">
    <div class="d-back"><button type="button" data-act="close">← ${T('返回', 'Back')}</button><span>${esc(name)}</span></div>
    <div class="d-tools">${leafRow(f)}${labBtn('copy', 'copy', '複製摘要', 'Copy summary', '複製摘要', 'Summary')}${iconBtn('close', 'close', '收合', 'Close', ' x')}</div>
    <div class="d-top"><div class="d-head">
      <div class="d-pic${photo ? '' : ' noimg'}">${photo ? zoomBtn(photo, name, `<img src="${esc(photo)}" alt="${esc(T('藥品外觀照片', 'Photo of the drug'))}" decoding="async">`) : formIcon(f[F.form])}</div>
      <div class="d-title"><h2>${nmHTML(f[F.zh], f[F.en], esc)}</h2>${f[F.zh] ? `<div class="en">${esc(enTidy(f[F.en]))}</div>` : ''}${rxIdent(String(f[F.ingredients] || '').replace(/;+/g, ' + '), f[F.form], f)}<div class="tags">${tags}</div></div>
    </div></div>
    ${notesHTML(f, f[F.ingredients], licAtc(f))}
    ${onePage(licPageHTML(f))}
  </div>`;
}
function licPageHTML(f) {
  const same = sameIngredient(f), paid = same.filter((r) => r[N.price] > 0).length, first = licFirstIng(f);
  const sameList = same.length ? `<ul class="same">${same.slice(0, 12).map((r) => `<li><button type="button" data-go="${esc(r[N.code])}">
      <span class="sn">${esc(nmR(r))}</span>
      <span class="sm">${esc(r[N.code])}${r[N.form] ? ' · ' + esc(fmN(r[N.form])) : ''}${r[N.strength] ? ' · ' + esc(sizeOf(r) || r[N.strength]) : ''}${r[N.class] ? ' · ' + esc(clsName(r[N.class])) : ''}</span>
      <span class="sp">${r[N.price] > 0 ? '$' + fmtP(r[N.price]) : `<small>${T('已取消給付', 'delisted')}</small>`}</span></button></li>`).join('')}</ul>
      ${same.length > 12 ? `<p class="same-more">${T(`另有 ${same.length - 12} 筆，用下面的「搜尋」看全部`, `${same.length - 12} more; use Search below to see them all`)}</p>` : ''}`
    : `<p class="hint" style="margin:0">${T('健保用藥品項裡沒有成分組合完全相同的品項。', 'No NHI item has exactly the same ingredients.')}</p>`;
  return `${rxBox(null, f)}${kinHTML(f)}<p class="lic-why">${T('沒有健保代號（常見於指示藥、成藥、自費藥或疫苗），所以沒有支付價、價格歷程、醫令量與給付規定。', 'No NHI code (common for OTC, self-paid drugs and vaccines), so no price, price history, claims or rules.')}</p>
    <section class="d-ind"><h3>${T('適應症', 'Indication')}</h3>${TW.licText(f) ? indHTML(TW.licText(f).indication) : `<span class="hint">${T('載入中…', 'Loading…')}</span>`}</section>
    ${factsHTML([...licRows(f), ...whoRows(null, f)], [
        ['ATC', licAtc(f) ? `<span class="cd">${esc(licAtc(f))}</span> <span class="mu">${T('食藥署分類', 'TFDA')}</span>` : ''],
        [T('檔案', 'Files'), docsHTML(f)],
        [T('其他網站', 'Elsewhere'), extLinks(f[F.ingredients], licAtc(f))],
      ])}
    <section class="bx"><h3>${T('同成分的健保品項', 'NHI items with the same ingredients')} <small>${same.length ? T(`${same.length} 筆，給付中 ${paid}`, `${same.length}, ${paid} reimbursed`) : ''}</small></h3>
    ${sameList}
    <p class="note">${T('依成分名稱比對，組合要完全相同；劑型與含量可能不同，點進去確認。', 'Matched on ingredient names; the set must be identical. Form and strength may differ, so open an item to check.')}</p>
    <div class="acts">${first ? `<button type="button" data-act="licq">${T(`搜尋含 ${esc(first)} 的藥品`, `Search drugs with ${esc(first)}`)}</button>` : ''}
      <button type="button" data-act="ing">${T('成分全貌', 'Ingredient overview')}</button></div></section>${oldRecalls(f)}`;
}
function licSummary(f) {
  return [`${f[F.zh] || ''} ${f[F.en] || ''}`.trim(), `${f[F.licence]}${licNote(f)} · ${T('無健保代號', 'no NHI code')}`,
    `${T('成分', 'Ingredients')} ${f[F.ingredients]}`, [f[F.form], f[F.category], f[F.controlled]].filter(Boolean).join(' · '), f[F.applicant] ? `${T('申請商', 'Applicant')} ${f[F.applicant]}` : ''].filter(Boolean).join('\n');
}

/* ---------- the pages of an open drug, and what each loads when it is shown ---------- */
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
// the sliding tab underline
function switchTab(d, tab, html) {
  d.querySelectorAll('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  const cs = getComputedStyle(d), tall = Math.max(d.clientHeight, parseFloat(cs.maxHeight) || 0);
  const p = d.querySelector('.tabp'); p.dataset.panel = tab; p.innerHTML = html;
  // the chosen page starts right under the pinned bars, whether it is shorter or longer than the one before
  if (/auto|scroll/.test(cs.overflowY)) { const pin = d.querySelector(phone() ? '.d-back' : '.d-tools').offsetHeight + d.querySelector('.tabs').offsetHeight; p.style.minHeight = tall - pin + 'px'; d.scrollTop = p.offsetTop - pin; }
}
// phones: the row and the sheet are drawn as one shape that grows or shrinks (View Transitions); elsewhere a plain redraw
function morph(fromEl, update, target) {
  if (!phone() || !motionOK() || !document.startViewTransition || !fromEl) return Promise.resolve(update());
  let out = null;
  fromEl.style.viewTransitionName = 'drug-sheet';
  const vt = document.startViewTransition(() => { fromEl.style.viewTransitionName = ''; out = update(); const t = target(out); if (t) t.style.viewTransitionName = 'drug-sheet'; });
  vt.finished.finally(() => { const t = target(out); if (t) t.style.viewTransitionName = ''; });
  vt.ready.catch(() => {});
  return vt.updateCallbackDone.then(() => out, () => out);
}
function hydrate(root) {
  root.querySelectorAll('.detail[data-code]').forEach((d) => {
    const r = nhiD.byCode.get(d.dataset.code); if (!r) return;
    const tab = d.querySelector('.tabp').dataset.panel;
    fillUseKpi(d.querySelector('[data-kpi-use]'), r);
    if (tab === 'price') { drawTimeline(d.querySelector('[data-tl]'), r); drawUsage(d.querySelector('[data-usage]'), r); }
    if (tab === 'rules') fillRules(d.querySelector('[data-rulebox]'), r);
  });
}
// highlight the drug's own ingredients in the chapter, so the relevant paragraph is easy to find
function ruleMarks(r) {
  const words = new Set();
  String(r[N.ingredient] || '').split(/[;,+/&]| AND /i).forEach((part) => {
    const w = part.trim().split(/[\s(]/)[0];
    if (w && w.length >= 4 && /^[A-Za-z-]+$/.test(w)) words.add(w);
  });
  return [...words];
}
// a word as a pattern; the PDFs leave stray spaces between Chinese characters, and 類風濕性關節炎 is as often written without 性
const CJK = /[\u3400-\u9fff]/;
const VARS = Object.entries(TW.VAR).reduce((m, [a, b]) => m.set(b, (m.get(b) || b) + a), new Map());
const looseRe = (w) => [...w].map((c, i, a) => (VARS.has(TW.fold(c)) ? `[${VARS.get(TW.fold(c))}]` : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) + (c === '性' && i ? '?' : '') + (i === a.length - 1 ? '' : CJK.test(c) && CJK.test(a[i + 1]) ? '[\\s性]*' : CJK.test(c) || CJK.test(a[i + 1]) ? '\\s*' : '')).join('');
const wordsRe = (words) => (words.length ? new RegExp(words.slice().sort((a, b) => b.length - a.length).map(looseRe).join('|'), 'gi') : null);
function markText(s, re) {
  if (!re) return esc(s);
  let h = '', at = 0; for (const m of s.matchAll(re)) { if (!m[0]) continue; h += esc(s.slice(at, m.index)) + '<mark>' + esc(m[0]) + '</mark>'; at = m.index + m[0].length; }
  return h + esc(s.slice(at));
}
/* What the latest revision touched. Every passage ends in the dates it was revised on, in brackets: 「…(106/3/1、115/8/1)」. A passage
   runs from the bracket before it, or from the start of its line. The first line lists every date of the chapter and is left out. */
// the line a chapter starts on: some files open with the parent chapter, or with the heading of a table that shows old and new side by side
function ruleHead(text, fl) {
  const no = fl.split('_')[0].replace(/\.$/, ''), re = new RegExp('^[ \\t]*' + no.replace(/\./g, '\\s*\\.\\s*') + '(?!\\d|\\s*\\.\\s*\\d)\\s*\\.?', 'm'), m = re.exec(text), at = m ? m.index : 0, nl = text.indexOf('\n', at), end = nl < 0 ? text.length : nl + 1;
  let t = text.slice(m ? at + m[0].length : 0, end); const again = t.search(new RegExp(no.replace(/\./g, '\\s*\\.\\s*'))); if (again > 0) t = t.slice(0, again);
  t = t.replace(/\s+/g, ' ').trim().replace(/\s*[（(]\s*\d{2,3}\/\d.*$/, '').replace(/[（(][^（）()]{0,12}$/, '').replace(/[：:、；;，,]\s*$/, '').trim();
  return { end, title: t.length > 110 ? t.slice(0, 108).trim() + '…' : t };
}
const RULE_DATES = /[（(][^()（）]{0,600}?\d{2,3}\/\d{1,2}\/\d{1,2}[^()（）]{0,600}[)）]/g;
function ruleNew(text, fl) {
  const num = (d) => { const [y, m, x] = d.split('/').map(Number); return y * 10000 + m * 100 + x; }, datesOf = (s) => s.match(/\d{2,3}\/\d{1,2}\/\d{1,2}/g).map(num);
  const say = (n) => `${Math.floor(n / 10000)}/${Math.floor(n / 100) % 100}/${n % 100}`, iso = (n) => `${Math.floor(n / 10000) + 1911}-${String(Math.floor(n / 100) % 100).padStart(2, '0')}-${String(n % 100).padStart(2, '0')}`;
  const [y, mo, d] = TW.ruleDate(fl).split('-').map(Number), own = (y - 1911) * 10000 + mo * 100 + d, head = ruleHead(text, fl).end;
  const ps = [], title = []; let end = head;
  for (const m of text.matchAll(RULE_DATES)) {
    if (m.index < head) { title.push(...datesOf(m[0])); end = Math.max(end, m.index + m[0].length); continue; }
    let s = Math.max(end, text.lastIndexOf('\n', m.index - 1) + 1); while (s < m.index && /\s/.test(text[s])) s++;
    end = m.index + m[0].length; ps.push({ s, e: end, d: datesOf(m[0]) });
  }
  const all = ps.flatMap((p) => p.d), want = all.includes(own) ? own : all.length ? Math.max(...all) : 0;
  // a chapter written in one go has nothing to point at
  if (title.length && new Set(title).size === 1 && title[0] === own) return { spans: [], date: iso(own), say: T(`這一章是 ${say(own)} 新增的。`, `This chapter is new as of ${iso(own)}.`) };
  const hit = ps.filter((p) => p.d.includes(want)), len = hit.reduce((a, p) => a + p.e - p.s, 0);
  if (!hit.length) return { spans: [], date: '', say: '' };
  if (len > (text.length - head) * 0.8) return { spans: [], date: iso(want), say: T(`幾乎整章都標著 ${say(want)} 修訂。`, `Nearly all of it is marked as revised on ${iso(want)}.`) };
  return { spans: hit.map((p) => [p.s, p.e]), date: iso(want), say: want === own ? T(`是 ${say(want)} 修訂的 ${hit.length} 段。`, `${hit.length} passage${hit.length > 1 ? 's' : ''} revised on ${iso(want)}.`) : T(`是條文裡標註最近的修訂（${say(want)}，${hit.length} 段）；這一版沒有標出改了哪裡。`, `the latest revision marked in the text (${iso(want)}, ${hit.length}); this version does not say what it changed.`) };
}
// a chapter with its latest passages shaded and the given words marked
function ruleBox(c, fl, words) {
  const text = fl && rulesD.files[fl], nw = text ? ruleNew(text, fl) : null, re = wordsRe(words);
  let h = '', at = 0; if (text) { nw.spans.forEach(([s, e]) => { h += markText(text.slice(at, s), re) + `<span class="rev">${markText(text.slice(s, e), re)}</span>`; at = e; }); h += markText(text.slice(at), re); }
  return `<div class="rules-txt"><h4>${T('給付規定', 'NHI rules')} ${esc(c)}${fl ? ` <small class="hint" style="margin:0">${T('修訂', 'revised')} ${esc(TW.ruleDate(fl))}</small>` : ''}${fl ? ` <a href="${TW.ruleUrl(fl)}" target="_blank" rel="noopener">PDF ↗</a>` : ''}</h4>${
    nw && nw.say ? `<p class="rev-k">${nw.spans.length ? `<span class="rev">${T('有底色的', 'Shaded:')}</span>` : ''}${nw.say}${nw.spans.length ? ` <button type="button" class="small" data-revgo>${T('跳到那裡', 'Go there')}</button>` : ''}</p>` : ''}${
    text ? `<div class="txt" tabindex="0">${h}</div>` : `<p class="hint" style="padding:10px 12px;margin:0">${T('這一章的全文還沒有轉好，請開 PDF。', 'No text for this chapter yet; open the PDF.')}</p>`}</div>`;
}
const scrollIn = (box, el) => { box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 24; };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-revgo]'); if (!b) return;
  const box = b.closest('.rules-txt').querySelector('.txt'), rs = [...box.querySelectorAll('.rev')]; if (!rs.length) return;
  const i = +(b.dataset.at || 0) % rs.length; b.dataset.at = i + 1; scrollIn(box, rs[i]);
  if (rs.length > 1) b.textContent = T(`下一段（${i + 1}/${rs.length}）`, `Next (${i + 1}/${rs.length})`);
});
async function fillRules(box, r) {
  if (!box) return;
  const chapters = r[N.ruleChapters].split(',').filter(Boolean);
  try {
    if (!rulesD) rulesD = await TW.rules();
    const words = ruleMarks(r);
    box.innerHTML = chapters.map((c) => ruleBox(c, ruleFile(r, c), words)).join('') + `<p class="note">${T('全文由健保署 PDF 自動轉出，表格可能排版不完整；以 PDF 為準。', 'Text converted automatically from the NHIA PDFs; tables may lose their layout. The PDF is authoritative.')}</p>`;
  } catch (e) {
    box.innerHTML = `<p class="hint">${T('暫時無法取得給付規定全文，請開 PDF。', 'The full text is not available right now; open the PDF.')}</p><div class="links">${chapters.map((c) => { const l = ruleFile(r, c); return l ? `<a href="${TW.ruleUrl(l)}" target="_blank" rel="noopener">${T('給付規定', 'Rules')} ${esc(c)} PDF ↗</a>` : ''; }).join('')}</div>`;
  }
}

/* ---------- list ---------- */
let last = { rows: [], lic: [] };
/* ---------- the one-line summary, view switch and export menu; the filters in use ---------- */
const VMODES = [
  ['list', '清單', 'List', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h0M4 12h0M4 18h0" stroke-linecap="round" stroke-width="2.4"/></svg>'],
  ['table', '表格', 'Table', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/></svg>'],
  ['cards', '圖卡', 'Cards', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>'],
];
const CLS_SHORT = { '研發廠': ['研發廠', 'originator'], 'BA/BE學名藥': ['BA/BE', 'BA/BE'], '一般學名藥': ['一般', 'generic'], '生物製劑': ['生物', 'biologic'] };
function statusHTML(total) {
  const rows = last.rows, paid = rows.filter((r) => r[N.price] > 0).length, sc = scale;
  const by = {}; rows.forEach((r) => { const k = CLS_KEY[r[N.class]] ? r[N.class] : ''; by[k] = (by[k] || 0) + 1; });
  const segs = ['研發廠', 'BA/BE學名藥', '一般學名藥', '生物製劑', ''].filter((k) => by[k]);
  const lg = segs.filter(Boolean).map((k) => `${T(...CLS_SHORT[k])} ${by[k]}`).join(' · ');
  const mini = total ? `<span class="mini-cls" title="${esc(lg)}"><span class="mb" role="img" aria-label="${esc(T('藥品分類：', 'Classes: ') + lg)}">${segs.map((k) => `<i class="k-${CLS_KEY[k] || 'none'}" style="width:${((by[k] / total) * 100).toFixed(2)}%"></i>`).join('')}</span><span class="lg">${esc(lg)}</span></span>` : '';
  const vm = `<span class="vmode" role="group" aria-label="${T('顯示方式', 'View')}">${VMODES.map(([k, zh, en, ic]) => `<button type="button" data-rview="${k}" aria-pressed="${S.rview === k}" aria-label="${T(zh, en)}" title="${T(zh, en)}">${ic}<span>${T(zh, en)}</span></button>`).join('')}</span>`;
  const qt = qType();
  return (qt ? `<span class="qtype">${T(...QTYPE[qt])}</span>` : '') + `<span class="n"><b>${total.toLocaleString()}</b> ${T('筆健保品項', 'NHI items')}${total && paid < total ? T(`（給付中 ${paid}）`, ` (${paid} reimbursed)`) : ''}${last.lic.length ? T(`、${last.lic.length} 張無健保代號的許可證`, `, ${last.lic.length} licences without an NHI code`) : ''}</span>${rxIng ? `<button type="button" class="lnk" data-ingov="${esc(rxIng)}">${T('成分全貌', 'Overview')}</button>` : ''}`
    + (!sc || paid < 2 || rxGrp ? '' : sc.lo === sc.hi ? `<span class="md">${T('都是', 'all at')} <b>$${fmtP(sc.med)}</b></span>` : `<span class="md">${T('中位數', 'median')} <b>$${fmtP(sc.med)}</b>（$${fmtP(sc.lo)}–$${fmtP(sc.hi)}）</span>`) + mini
    + (last.packHidden ? `<span class="hint pk">${T(`另有 ${last.packHidden} 個${last.pack === 'foil' ? '一般包裝' : '鋁箔包裝'}代號已收起`, `${last.packHidden} ${last.pack === 'foil' ? 'standard-pack' : 'foil-pack'} codes folded away`)}</span>` : '')
    + (metaD ? `<span class="hint dt" title="${T('健保署與食藥署資料每週更新', 'NHIA and TFDA data, refreshed weekly')}">${T(`資料更新 ${esc(metaD.built)}`, `Data of ${esc(metaD.built)}`)}</span>` : '')
    + `<span class="spacer"></span>${total ? vm : ''}`
    + (total ? `<details class="menu"><summary>${T('匯出', 'Export')} ▾</summary><div class="menu-pop"><button type="button" id="btnCsv">${T('匯出 CSV', 'Export CSV')}</button><button type="button" id="btnAllCl">${T('全部加入代碼清單', 'Add all to code list')}</button></div></details>` : '');
}
function advChips() {
  const a = A(), out = [], add = (keys, zh, en) => out.push({ keys, label: T(zh, en) });
  if (a.pmin || a.pmax) add(['pmin', 'pmax'], `支付價 ${a.pmin ? '$' + a.pmin : ''}～${a.pmax ? '$' + a.pmax : ''}`, `Price ${a.pmin ? '$' + a.pmin : ''}–${a.pmax ? '$' + a.pmax : ''}`);
  if (a.from || a.to) add(['from', 'to'], `收載 ${a.from || ''}～${a.to || ''}`, `Listed ${a.from || ''}–${a.to || ''}`);
  if (a.pkg) add(['pkg'], a.pkg === 'g0' ? '只看鋁箔包裝' : '排除鋁箔包裝', a.pkg === 'g0' ? 'Foil packs only' : 'No foil packs');
  if (a.rules) add(['rules'], '有給付規定', 'Has NHI rules');
  if (a.atc) add(['atc'], `ATC ${a.atc}`, `ATC ${a.atc}`);
  if (a.cls) add(['cls'], `分類 ${clsName(a.cls)}`, `Class ${clsName(a.cls)}`);
  if (a.form) add(['form'], `劑型 ${a.form}`, `Form ${a.form}`);
  if (a.single) add(['single'], a.single, a.single === '單方' ? 'Single ingredient' : 'Combination');
  if (a.photo) add(['photo'], '有照片', 'Has a photo');
  if (a.cat) add(['cat'], `處方 ${a.cat}`, `Category ${a.cat}`);
  if (a.ctrl) add(['ctrl'], a.ctrl === 'any' ? '管制藥品' : a.ctrl === 'none' ? '非管制藥品' : `第${'一二三四'[a.ctrl - 1]}級管制`, a.ctrl === 'any' ? 'Controlled' : a.ctrl === 'none' ? 'Not controlled' : `Schedule ${a.ctrl}`);
  if (a.lic) add(['lic'], a.lic === 'valid' ? '許可證有效' : a.lic === 'past' ? '許可證效期已過' : '許可證已註銷', a.lic === 'valid' ? 'Licence valid' : a.lic === 'past' ? 'Licence past its date' : 'Licence cancelled');
  if (a.country) add(['country'], `製造國 ${countryName(a.country)}`, `Made in ${a.country}`);
  if (a.who) add(['who'], `廠商 ${a.who}`, `Maker ${a.who}`);
  if (a.short) add(['short'], '缺藥中', 'Short supply');
  if (a.recall) add(['recall'], '有回收紀錄', 'Recalled');
  if (S.pack && S.pack !== 'foil') add(['__pack'], S.pack === 'can' ? '列一般包裝' : '兩種包裝都列', S.pack === 'can' ? 'Standard packs' : 'Both packs');
  return out;
}
const GRP_KEYS = { pay: ['pmin', 'pmax', 'from', 'to', 'pkg', 'rules'], drug: ['atc', 'cls', 'form', 'single', 'photo'], lic: ['cat', 'ctrl', 'lic', 'country', 'who'], alert: ['short', 'recall'] };
function renderChips() {
  const ac = advChips();
  const base = chips.map((x, i) => `<span class="chip">${x.k === 'group' ? T('分組：', 'Group: ') + esc(grpTidy(x.v)) : x.k === 'watch' ? T('關注的藥', 'Watched drugs') : 'ATC ' + esc(x.v)}<button type="button" data-chip="${i}" aria-label="${T('移除', 'Remove')}">×</button></span>`).join('');
  const adv = ac.map((x) => `<span class="chip f">${esc(x.label)}<button type="button" data-advk="${x.keys.join(',')}" aria-label="${esc(T('移除 ', 'Remove ') + x.label)}">×</button></span>`).join('');
  $('chips').innerHTML = base || adv ? `${adv ? `<span class="lab">${T('已套用：', 'Applied:')}</span>` : ''}${base}${adv}${ac.length + chips.length > 1 ? `<button type="button" class="clear-all" data-clearall>${T('全部清除', 'Clear all')}</button>` : ''}` : '';
  document.querySelectorAll('#adv fieldset[data-grp]').forEach((fs) => { const n = GRP_KEYS[fs.dataset.grp].filter((k) => { const v = A()[k]; return v !== '' && v !== false; }).length; const m = n + (fs.dataset.grp === 'pay' && S.pack && S.pack !== 'foil' ? 1 : 0); fs.querySelector('legend .badge').textContent = m || ''; });
}
const HOME_IC = {
  pill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-35 12 12)"/><path d="m9.3 7.6 5.4 8.8"/></svg>',
  batch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6h10M4 11h10M4 16h6"/><circle cx="17" cy="16" r="3"/><path d="m19.2 18.2 2 2"/></svg>',
  alerts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17v.5"/></svg>',
  dates: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8.5 15l2.4 2.3 4.6-4.6"/></svg>',
};
// before anything is typed: what they looked at last, the four other jobs, the drugs by class
// wait: the same page before the list has arrived, with blank cards where its figures will be, so that nothing moves when they come
const GHOST = '<span class="rc gh"><span class="thumb"></span><span class="rn"><b>&nbsp;</b><small>&nbsp;</small></span><span class="rp"></span></span>';
function homeHTML(wait) {
  const rec = wait ? (S.recent || []).slice(0, 6) : (S.recent || []).map((x) => nhiD.byCode.get(x)).filter(Boolean).slice(0, 6), rq = (S.recentQ || []).slice(0, 6);
  const task = (v, zh, en, szh, sen, go) => `<button type="button" class="task" data-home="${go || v}">${HOME_IC[v]}<b>${T(zh, en)}</b><span>${T(szh, sen)}</span></button>`;
  return `<div class="home">
    <div data-cnews hidden></div>
    <div class="tasks">${task('pill', '認一顆藥丸', 'Identify a pill', '依顏色、形狀、藥上的字', 'by colour, shape and imprint')}${task('batch', '檢查一張處方', 'Check a prescription', '重複、管制、缺藥，一次看', 'duplicates, controls, shortages', 'batch:list')}${task('dates', '算領藥日', 'Refill dates', '連續處方箋、一般處方', 'when each supply can be collected', 'batch:date')}${task('alerts', '缺藥與回收', 'Shortages and recalls', nShort ? `${nShort} 項缺藥中` : '食藥署公告', nShort ? `${nShort} in short supply` : 'TFDA notices')}</div>
    ${wait ? ((S.watch || []).length ? `<section class="recent watch"><div class="rh"><h2>${T('關注的藥', 'Watched drugs')} <small>${S.watch.length}</small></h2><button type="button" class="small" disabled>${T('看清單', 'Open as a list')}</button></div><div class="rcs">${GHOST.repeat(Math.min(S.watch.length, 6))}</div></section>` : '') : watchHTML()}
    ${rec.length || rq.length ? `<section class="recent"><div class="rh"><h2>${T('最近查過', 'Recently viewed')}</h2><button type="button" class="small" data-homeclr>${T('清除', 'Clear')}</button></div>
      ${rec.length ? `<div class="rcs">${wait ? GHOST.repeat(rec.length) : rec.map((r) => smallCard(r)).join('')}</div>` : ''}
      ${rq.length ? `<div class="rq">${T('搜尋過', 'Searched')}${rq.map((q) => `<button type="button" data-homeq="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}</section>` : ''}
    ${dashHTML()}
    <p class="home-stat">${wait ? T('正在載入健保藥品資料，第一次之後會更快。', 'Loading the NHI drug list; quicker after the first visit.') : T(`收錄 ${totalCodes().toLocaleString()} 個健保藥品代號（給付中 ${fmtCount()}）`, `${totalCodes().toLocaleString()} NHI drug codes (${fmtCount()} reimbursed)`)}${licTotal() && !wait ? T(`、${licTotal().toLocaleString()} 張許可證`, ` and ${licTotal().toLocaleString()} licences`) : ''}${metaD && !wait ? T(`，資料更新於 ${esc(metaD.built)}`, `; data of ${esc(metaD.built)}`) : ''}${wait ? '' : T('。', '.')}</p>
  </div>`;
}
delete S.mk; delete S.ddd;   // choices of the spending report and the DDD box, both removed
/* ---------- the watch list ----------
   Codes with a star, on this device only. Their news stands on the first page with that of the medication card. */
const WATCH_MAX = 200;
const watched = (c) => (S.watch || []).includes(c);
function watchToggle(c) {
  const on = !watched(c), a = (S.watch || []).filter((x) => x !== c);
  if (on && a.length >= WATCH_MAX) { RT.toast(T(`最多關注 ${WATCH_MAX} 項`, `Up to ${WATCH_MAX} items`)); return; }
  S.watch = on ? [c, ...a] : a; save();
  document.querySelectorAll('#out .detail[data-code="' + c + '"] [data-act="watch"]').forEach((b) => b.setAttribute('aria-pressed', String(on)));
  RT.toast(on ? T(`已關注（共 ${S.watch.length} 項），有變動時會列在首頁`, `Watching (${S.watch.length}); changes show on the first page`) : T('已取消關注', 'No longer watched'));
}
const smallCard = (r, tag) => { const [n, m] = r[N.zh] ? zhParts(r[N.zh]) : [enTidy(r[N.en]), '']; return `<button type="button" class="rc" data-go="${esc(r[N.code])}">${thumbHTML(r)}<span class="rn"><b>${esc(n)}</b><small>${esc([m, r[N.form], sizeOf(r)].filter(Boolean).join(' · '))}</small>${tag || ''}</span><span class="rp">${r[N.price] > 0 ? '$' + fmtP(r[N.price]) : T('已取消給付', 'Delisted')}</span></button>`; };
function watchHTML() {
  const all = S.watch || []; if (!all.length) return '';
  // one that has left the NHI list is in the second file
  if (!nhiD.complete && all.some((c) => !nhiD.byCode.has(c))) loadAll();
  const rs = all.map((c) => nhiD.byCode.get(c)).filter(Boolean);
  // the ones in short supply first
  const sh = (r) => isShort(licOf(r)), list = [...rs.filter(sh), ...rs.filter((r) => !sh(r))].slice(0, 6);
  return rs.length ? `<section class="recent watch"><div class="rh"><h2>${T('關注的藥', 'Watched drugs')} <small>${rs.length}</small></h2><button type="button" class="small" data-watchall>${T('看清單', 'Open as a list')}</button></div>
    <div class="rcs">${list.map((r) => smallCard(r, sh(r) ? `<span class="tags">${alertTags(licOf(r)).replace(/<span class="tag recall">.*?<\/span>/, '')}</span>` : '')).join('')}</div></section>` : '';
}
/* ---------- what happened to the drugs on the medication card and the watch list ----------
   Price changes, delistings, shortages, recalls and (watched drugs) revised rules of the last weeks. Worked out here from the weekly
   files; neither list goes anywhere. "Got it" puts the items away until something new happens. */
const CN_DAYS = 45;
let cnP = null;
function loadCardNews() {
  if (!cnP) cnP = Promise.all([changesD || TW.changes(), loadAlertIdx()]).then(([d]) => { changesD = d; newsBadge(); drawCardNews(); }).catch(() => { cnP = null; });
}
let cnAll = false;          // every item rather than the first six
// the tab for the news: how many changes the latest week had, until that week has been looked at
function newsBadge() {
  const w = changesD && (changesD.weeks || [])[0], el = $('nAlerts'); if (!w) return;
  const n = Object.values(w).reduce((a, x) => a + (Array.isArray(x) ? x.length : 0), 0);
  el.textContent = n && S.newsSeen !== w.to && w.to >= new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10) ? n : '';
}
// whose news: the card alone (on the card's own page), or the card and the watch list
const newsCodes = (cardOnly) => [...new Set([...mc().items.map((x) => x.c), ...(cardOnly ? [] : S.watch || [])])];
function cardNews(cardOnly) {
  const items = newsCodes(cardOnly).map((c) => ({ c, own: mcHas(c) })); if (!nhiD || !changesD || !items.length) return [];
  const since = new Date(Date.now() - CN_DAYS * 864e5).toISOString().slice(0, 10), weeks = (changesD.weeks || []).filter((w) => w.to >= since);   // newest first
  const out = [], has = (a, v) => (a || []).find((x) => (Array.isArray(x) ? x[0] : x) === v);
  items.forEach(({ c, own }) => {
    const r = nhiD.byCode.get(c), f = r ? licOf(r) : null, l = f ? f[F.licence] : '';
    const add = (kind, date, tone, tag, text) => out.push({ id: kind + '|' + (l || c) + '|' + (kind === 'short' ? '' : date), c, name: r ? nmR(r) : c, date, tone, tag, text });
    // a recall and a shortage belong to the licence
    const rc = l ? lastRecall(f) : null;
    if (rc && rc[0] >= since) add('recall', rc[0], 'recall', T('回收', 'Recall'), T('部分批號回收，點開對照手上藥盒的批號', 'Some batches are recalled; open it to compare the batch number on your box'));
    if (l && isShort(f)) { const w = weeks.find((x) => has(x.newShort, l)); add('short', w ? w.to : '', 'short', T('缺藥中', 'Shortage'), noAlt(f) ? (own ? T('食藥署評估沒有替代藥品，領藥前先問醫師或藥師', 'The TFDA sees no alternative; ask your doctor or pharmacist before you run out') : T('食藥署評估沒有替代藥品', 'The TFDA sees no alternative')) : !own ? T('點開看同分組還有哪些', 'Open it to see what else is in the group') : T('領藥前先問藥師有沒有貨或替代藥', 'Ask your pharmacist about stock or an alternative')); }
    else if (l) { const w = weeks.find((x) => has(x.resolved, l)); if (w) { if (!alertsD) loadAlerts().then(drawCardNews); const [tone, tag, say] = LEFT[leftHow(l, w).k](); add('back', w.to, tone, tag, say); } }
    // the newest of: no longer paid for, paid for again
    const g = weeks.find((x) => has(x.delisted, c) || has(x.relisted, c));
    if (g) { const d = has(g.delisted, c); if (d) add('delisted', g.to, 'off', T('取消給付', 'Delisted'), T(`健保不再給付（原 $${fmtP(d[1])}）`, `The NHI no longer pays for it (was $${fmtP(d[1])})`) + (own ? T('，下次回診可問醫師', '; ask your doctor next visit') : '')); else add('relisted', g.to, 'ok', T('恢復給付', 'Relisted'), T(`健保支付價 $${fmtP(has(g.relisted, c)[1])}`, `NHI price $${fmtP(has(g.relisted, c)[1])}`)); }
    // the price now against the price before the first change of the period
    const mv = weeks.map((x) => [x.to, has(x.down, c) || has(x.up, c)]).filter((x) => x[1]);
    if (mv.length) { const n = mv[0][1][2], o = mv[mv.length - 1][1][1]; if (o > 0 && n > 0 && n !== o) add('price', mv[0][0], n < o ? 'down' : 'up', n < o ? T('調降', 'Price cut') : T('調升', 'Price rise'), T(`健保支付價 $${fmtP(o)} → $${fmtP(n)}`, `NHI price $${fmtP(o)} → $${fmtP(n)}`)); }
    // for a watched drug: a chapter of the rules it falls under was revised
    if (watched(c) && r && r[N.ruleFiles]) { const own1 = r[N.ruleFiles].split(','), w = weeks.find((x) => (x.rules || []).some((k) => own1.includes(k))); if (w) { const ch = w.rules.filter((k) => own1.includes(k)).map((k) => k.split('_')[0].replace(/\.$/, '')); add('rule', w.to, 'rule', T('規定修訂', 'Rules revised'), T(`給付規定 ${esc(ch.join('、'))} 修訂`, `NHI rule ${esc(ch.join(', '))} revised`)); } }
  });
  // items put away stay away while they last; once over they are forgotten, so the next one shows
  if (!cardOnly && S.mcSeen && alertIdx && fdaD && items.every((x) => nhiD.byCode.has(x.c))) { const keep = S.mcSeen.filter((id) => out.some((x) => x.id === id)); if (keep.length !== S.mcSeen.length) { S.mcSeen = keep; save(); } }
  const rank1 = ['recall', 'short', 'delisted', 'price', 'rule', 'back', 'relisted'], k = (x) => rank1.indexOf(x.id.split('|')[0]);
  return out.filter((x) => !(S.mcSeen || []).includes(x.id)).sort((a, b) => k(a) - k(b) || (a.date < b.date ? 1 : -1));
}
function drawCardNews() {
  const boxes = document.querySelectorAll('[data-cnews]'); if (!boxes.length) return;
  if (!newsCodes().length) { boxes.forEach((b) => { b.hidden = true; b.innerHTML = ''; }); return; }
  if (!changesD) { loadCardNews(); return; }
  // a drug that has just left the NHI list is in the second file; fetched only for its name
  if (!nhiD.complete && newsCodes().some((c) => !nhiD.byCode.has(c))) loadAll();
  const day = (d) => (d ? `<time datetime="${esc(d)}">${+d.slice(5, 7)}/${+d.slice(8, 10)}</time>` : '');
  boxes.forEach((b) => {
    const cardOnly = !!b.closest('#vCard'), a = cardNews(cardOnly), n = new Set(a.map((x) => x.c)).size, mine = a.every((x) => mcHas(x.c)), many = cnAll ? a.length : 6;
    b.hidden = !a.length;
    b.innerHTML = a.length ? `<section class="cnews" aria-label="${mine ? T('用藥卡的變動', 'Changes to the drugs on your card') : T('關注的藥的變動', 'Changes to the drugs you watch')}"><header><b>${mine ? T(`你的用藥卡有 ${n} 種藥有變動`, `News about ${n} drug${n > 1 ? 's' : ''} on your card`) : T(`你關注的藥有 ${n} 種有變動`, `News about ${n} drug${n > 1 ? 's' : ''} you watch`)}</b><button type="button" class="small" data-cnseen>${T('知道了', 'Got it')}</button></header>
    <ul>${a.slice(0, many).map((x) => `<li><button type="button" class="cn" data-go="${esc(x.c)}"><span class="tag ct ${x.tone}">${x.tag}</span><span class="cw"><b>${esc(x.name)}</b><span>${x.text}</span></span>${day(x.date)}</button></li>`).join('')}</ul>${a.length > many ? `<button type="button" class="small cn-more" data-cnall>${T(`再看 ${a.length - many} 則`, `${a.length - many} more`)}</button>` : ''}</section>` : '';
  });
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-cnall]')) { cnAll = true; drawCardNews(); } });
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-cnseen]')) return;
  S.mcSeen = [...new Set([...(S.mcSeen || []), ...cardNews(!!e.target.closest('#vCard')).map((x) => x.id)])]; save(); drawCardNews();
});
// what kind of thing was typed, when it is clearly one kind
function qType() {
  const t = Q.trim();
  if (/字第/.test(t)) return 'lic';
  if (/^[a-z]{1,2}\d[0-9a-z]{7,8}$/i.test(t) && nhiD && nhiD.byCode.has(t.toUpperCase())) return 'code';
  if (!/\s/.test(t) && ATC_RE.test(TW.fold(t))) return 'atc';
  return '';
}
const QTYPE = { code: ['以健保代號查詢', 'NHI code'], lic: ['以許可證字號查詢', 'Licence number'], atc: ['以 ATC 碼查詢', 'ATC code'] };
// when nearly every result is the same ingredient, one line per strength (price group) with its price range, above the list
let autoQ = null;
// the rest of the data is several megabytes, so it is fetched only after a pause in the typing; false once it is here or has failed
let widenT = 0, widenFail = false;
function widenSoon() {
  if (widenFail || settled()) return false;
  clearTimeout(widenT);
  const q = Q;
  widenT = setTimeout(async () => {
    if (q !== Q) return;
    await Promise.all([loadAll(), loadFdaAll()]);
    if (!here()) { widenFail = true; setTimeout(() => (widenFail = false), 15000); }
    else { await loadMore(); await warm(); }
    if (q === Q) renderSoon();
  }, here() ? 0 : 600);
  return true;
}
// what the search view looks like: the start page, one column of results, or the list beside the open drug
function layout(side, home) {
  $('split').classList.toggle('on', !!side); $('vSearch').classList.toggle('is-home', !!home);
  // read out, and reached with Tab, in the order it is seen: the figures stand above the list, or beside it and then after it
  const o = $('ovWrap'), l = $('out'); if (side ? l.nextElementSibling !== o : o.nextElementSibling !== l) l[side ? 'after' : 'before'](o);
}
// data that arrive draw the results again: whoever had the focus there gets it back
function focusKey() {
  const a = document.activeElement; if (!a || a === document.body || !$('split').contains(a)) return null;
  const li = a.closest('li[data-code], li[data-lic]'), own = li ? `li[data-${li.dataset.code ? 'code' : 'lic'}="${CSS.escape(li.dataset.code || li.dataset.lic)}"] ` : '', d = [...a.attributes].find((x) => x.name.startsWith('data-'));
  return a.id ? '#' + CSS.escape(a.id) : a.classList.contains('row') ? own + '.row' : d ? `${own}[${d.name}="${CSS.escape(d.value)}"]` : a.matches('.menu > summary') ? '.menu > summary' : null;
}
function render() {
  const k = focusKey(); draw();
  if (k && document.activeElement === document.body) { const n = $('split').querySelector(k); if (n && n.offsetParent) n.focus({ preventScroll: true }); }
}
let drawN = 0, drawnQ = null;
const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn));
function draw() {
  if (!nhiD) return;
  const t0 = performance.now();
  Qfix = '';
  if (noAsk()) {
    drawnQ = null; drawN++; last = { rows: [], lic: [] }; scale = null; renderChips(); layout(false, true);
    $('advCount').textContent = (S.pack && S.pack !== 'foil' ? 1 : 0) || ''; $('advN').textContent = ''; $('tips').hidden = false;
    $('ovWrap').innerHTML = ''; $('status').innerHTML = '';
    $('out').innerHTML = homeHTML();
    drawCardNews(); drawDash();
    warmIndexes();
    return;
  }
  last = search();
  let fixNote = termNote();
  // nothing reimbursed has that name: look among everything, delisted codes and licences without an NHI code too
  const none = () => !last.rows.length && !last.lic.length;
  // a question about using a drug: look the drug up without it
  const ask = Q && !chips.length && none() ? askOf(Q) : null;
  if (ask && !ask.rest) {
    layout(false);
    $('advN').textContent = ''; $('tips').hidden = true; $('ovWrap').innerHTML = ''; $('status').innerHTML = ''; scale = null; renderChips();
    $('out').innerHTML = `<div class="empty-state ask"><b>${T(`「${esc(ask.zh)}」寫在每種藥的仿單裡。`, `The leaflet of each drug covers ${esc(ask.en)}.`)}</b><p>${T('先打藥名，點開那個藥，再按「看仿單」。', 'Type the drug’s name, open it, then press “Leaflet”.')}</p></div>`;
    return;
  }
  if (ask) {
    Qfix = ask.rest; last = search();
    fixNote = `<div class="fix-note ask"><span>${T(`以下是「<b>${esc(ask.rest)}</b>」。<b>${esc(ask.zh)}</b>寫在仿單裡：點開藥品，按「看仿單」。`, `Showing “<b>${esc(ask.rest)}</b>”. The leaflet covers <b>${esc(ask.en)}</b>: open a drug and press “Leaflet”.`)}</span></div>` + termNote();
  }
  const QQ = ask ? ask.rest : Q;
  const canWiden = S.scope === 'paid' && !!Q && !chips.length && !advCount(), scopes = canWiden ? ['paid', 'every'] : [S.scope];
  const keepQ = ask ? ask.rest : '';
  // words run together
  let un = null;
  if (none() && QQ && QQ !== literalQ) {
    const u = un = unglue(QQ);
    if (u) { Qfix = u; const r = search(); if (r.rows.length || r.lic.length) { last = r; fixNote += termNote(); } else Qfix = keepQ; }
  }
  if (canWiden && none() && allReady()) {
    let all = search('every');
    if (un && !all.rows.length && !all.lic.length) { Qfix = un; all = search('every'); if (all.rows.length || all.lic.length) fixNote += termNote(); else Qfix = keepQ; }
    if (all.rows.length || all.lic.length) {
      last = all;
      fixNote += `<div class="fix-note wide"><span>${T(`健保給付中沒有「<b>${esc(QQ)}</b>」，以下是已取消給付或沒有健保代號的藥。`, `Nothing reimbursed matches “<b>${esc(QQ)}</b>”; these are delisted or have no NHI code.`)}</span></div>`;
    }
  }
  // nothing found: try the query with misspelt words corrected. A Chinese name only once every list has been searched for it as typed
  let near = [];
  if (!last.rows.length && !last.lic.length && Q && !chips.length) {
    const fin = settled(), fx = fuzzyFix(unglue(QQ) || QQ, fin);
    if (fx && fx.sure) {
      Qfix = fx.q; let alt = search();
      if (fin && canWiden && !alt.rows.length && !alt.lic.length) alt = search('every');
      if (alt.rows.length || alt.lic.length) {
        last = alt;
        fixNote = `<div class="fix-note"><span>${T(`找不到「<b>${esc(QQ)}</b>」，以下是「<b>${esc(fx.q)}</b>」${fixIng(fx, alt).zh}的結果。`, `Nothing for “<b>${esc(QQ)}</b>”; showing “<b>${esc(fx.q)}</b>”${fixIng(fx, alt).en}.`)}${fixIng(fx, alt).zh ? T('如果不是同一個藥，請改用成分名查詢。', ' If that is another drug, search by ingredient.') : ''}</span>${fx.alts.length ? `<span>${T('或是：', 'Or:')}</span>${fx.alts.map((a) => `<button type="button" data-fixq="${esc(a)}">${esc(a)}</button>`).join('')}` : ''}${canWiden && !here() ? `<button type="button" data-scope="every">${T(`在全部藥品裡找「${esc(Q)}」`, `Look for “${esc(Q)}” among all drugs`)}</button>` : ''}</div>`;
      } else Qfix = keepQ;
    }
    // no item has all the words: without one of them
    if (none() && fin && Q !== literalQ && !tokens().some((t) => TCM.has(t))) {
      const base = (fx && fx.sure && fx.q) || unglue(QQ) || QQ, dw = dropWord(base, scopes);
      if (dw) {
        last = dw.r;
        fixNote = `<div class="fix-note drop"><span>${T(`沒有藥同時符合「<b>${esc(dw.gone)}</b>」，以下是「<b>${esc(dw.rest)}</b>」的結果。`, `No drug also matches “<b>${esc(dw.gone)}</b>”; showing “<b>${esc(dw.rest)}</b>”.`)}${dw.wide ? T('健保沒有給付，都是已取消或沒有健保代號的。', ' None is reimbursed.') : ''}</span></div>` + termNote();
      } else Qfix = keepQ;
      if (!dw && fx && !fx.sure) near = [fx.q, ...fx.alts];
    }
  }
  // a kind of drug the NHI pays for only a little (避孕藥): the self-paid and OTC ones are listed after it. For a plain name, a button
  let selfPay = '';
  const asked = plan(tokens()), ills = asked.filter((p) => p.ill);
  // few, or none of the drugs meant for the illness among them (流感: amantadine is reimbursed, 克流感 is not)
  if (canWiden && last.rows.length && (last.rows.length <= 12 || (ills.length && ills.every((p) => !last.rows.some((r) => atcIn(p.ill.atc, r[N.atc]))))) && last.rows[0][N.price] > 0 && !last.lic.length && !qType()) {
    if (asked.some((p) => (p.c && !p.c.one) || p.ill || p.ctl || p.rare)) {
      if (allReady()) {
        const n = last.rows.length, L = search('every').lic.filter((f) => !isRaw(f));
        if (L.length) { last = { ...last, lic: L }; fixNote += `<div class="fix-note self"><span>${T(`健保只給付 <b>${n}</b> 項；另外 <b>${L.length}</b> 張自費藥、指示藥或成藥的許可證列在後面。`, `The NHI pays for only <b>${n}</b>; <b>${L.length}</b> licences of self-paid and OTC drugs are listed after ${n > 1 ? 'them' : 'it'}.`)}</span></div>`; }
      } else if (widenSoon()) selfPay = `<p class="self-pay"><span class="loading sm">${T('正在找自費藥、指示藥和成藥…', 'Looking for self-paid and OTC drugs…')}</span></p>`;
    } else {
      const n = allReady() ? search('every').lic.filter((f) => !isRaw(f)).length : null;
      if (n !== 0) selfPay = `<p class="self-pay"><span>${n ? T(`另有 <b>${n}</b> 張沒有健保代號的許可證（自費藥、指示藥或成藥）。`, `<b>${n}</b> more licence${n > 1 ? 's have' : ' has'} no NHI code (self-paid or OTC).`) : T('這裡只列健保有給付的。', 'Only what the NHI pays for is listed here.')}</span><button type="button" class="small" data-scope="every">${n ? T('也列出來', 'List them too') : T('也找自費藥、指示藥和成藥', 'Look for self-paid and OTC drugs too')}</button></p>`;
    }
  }
  const pick = rxPick(last.rows);
  if (pick && rxSel.k && rxSel.q === rxQ()) { const sel = last.rows.filter((r) => pick.at(r) === rxSel.k); if (sel.length) last = { ...last, rows: sel, lic: [] }; else rxSel.k = ''; }
  rxIng = pick ? pick.ing : '';
  rxGrp = pick && S.sort === 'rel' && S.rview === 'list' && !ordOf() && !asked.some((p) => p.kid) ? pick : null;
  rxNamed = !!rxGrp && hl(ingTidy(pick.ing)).includes('<mark>');
  if (rxGrp) last = { ...last, rows: rxOrder(pick, last.rows) };
  scale = makeScale(last.about || last.rows);
  const total = last.rows.length;
  const idle = noAsk();
  renderChips();
  $('advCount').textContent = (advCount() + (S.pack && S.pack !== 'foil' ? 1 : 0)) || '';
  $('advN').textContent = idle ? '' : `(${(total + last.lic.length).toLocaleString()})`;
  $('tips').hidden = !idle;
  if (idle) {
    layout(false, true);
    $('ovWrap').innerHTML = ''; $('status').innerHTML = '';
    $('out').innerHTML = homeHTML();
    drawCardNews(); drawDash();
    return;
  }
  const side = split() && (total > 0 || last.lic.length > 0), keepOpen = $('ov') ? $('ov').open : null;
  if (side && open.size + openLic.size > 1) { const k = [...open].pop(); open.clear(); if (k) { open.add(k); openLic.clear(); } else { const l = [...openLic].pop(); openLic.clear(); openLic.add(l); } }
  layout(side);
  $('ovWrap').innerHTML = side ? `<div class="side">${overviewHTML(last.rows) || `<p class="ov-none">${T('點一個藥，內容會出現在這裡。', 'Choose a drug to see it here.')}</p>`}</div>` : overviewHTML(last.rows, !keepOpen);
  if (keepOpen != null && $('ov')) $('ov').open = keepOpen;
  { const ct = $('ovWrap').querySelector('details.ctr[open]'); if (ct) drawClassTrend(ct); }
  // the list: plain, or gathered under one heading per price group (in the order the sort puts them)
  // a new search on a phone: what fits on the screen first, the rest once that is drawn
  const first = phone() && !side && !S.byGroup && S.rview !== 'table' && Q !== drawnQ && total > 14 && shown === 50 && !open.size && !openLic.size, run = ++drawN; drawnQ = Q;
  let listHTML = '', used = Math.min(shown, total);
  const part = (a, b) => last.rows.slice(a, b).map((r, i) => (rxGrp && (!(a + i) || rxGrp.at(last.rows[a + i - 1]) !== rxGrp.at(r)) ? rxHead(rxGrp.at(r)) : '') + rowHTML(r)).join('');
  if (total && S.byGroup) {
    const gs = new Map();
    last.rows.forEach((r) => { const k = r[N.group] || '\u0000' + r[N.ingredient] + '|' + r[N.form]; const g = gs.get(k); if (g) g.push(r); else gs.set(k, [r]); });
    used = 0;
    for (const [k, rs] of gs) {
      if (used >= shown) break;
      const paidP = rs.map((r) => r[N.price]).filter((p) => p > 0), lo = Math.min(...paidP), hi = Math.max(...paidP);
      const name = k[0] === '\u0000' ? [rs[0][N.ingredient], fmN(rs[0][N.form])].filter(Boolean).join(' · ') : k;
      listHTML += `<li class="grp-h"><span class="gn">${esc(k[0] === '\u0000' ? ingTidy(name) : grpTidy(name))}</span><span class="gm">${T(`${rs.length} 項`, `${rs.length} items`)}${paidP.length ? T(` · 給付中 <b>${paidP.length}</b> · <b>$${fmtP(lo)}</b>${hi > lo ? ' – $' + fmtP(hi) : ''}`, ` · <b>${paidP.length}</b> reimbursed · <b>$${fmtP(lo)}</b>${hi > lo ? ' – $' + fmtP(hi) : ''}`) : T(' · 都已取消給付', ' · all delisted')}</span>${k[0] !== '\u0000' && !chips.some((c) => c.k === 'group') ? `<button type="button" class="small" data-chipgroup="${esc(k)}">${T('只看這組', 'Only this group')}</button>` : ''}</li>` + rs.map(rowHTML).join('');
      used += rs.length;
    }
  } else if (total) listHTML = part(0, first ? 12 : shown);
  if (first) afterPaint(() => { const ul = run === drawN && document.querySelector('#out ul.res'); if (ul) ul.insertAdjacentHTML('beforeend', part(12, used)); });
  const ms = Math.round(performance.now() - t0);
  $('status').innerHTML = statusHTML(total);
  if (!total && !last.lic.length) {
    const cn = settled() ? tokens().find((t) => CN_ASK.has(t)) : null;
    if (cn) { $('out').innerHTML = `<div class="empty-state">${T(`「${esc(cn)}」是其他地區用的商品名，這裡沒有它的成分對照，請改用成分名查詢。`, `“${esc(cn)}” is a brand name used elsewhere, and its ingredient is not on file here. Search by ingredient instead.`)}</div>`; return; }
    if (tokens().some((t) => TCM.has(t))) { $('out').innerHTML = `<div class="empty-state tcm"><b>${T('這裡沒有收中藥。', 'Chinese medicines are not covered here.')}</b><p>${T('資料只有健保署的健保用藥，和食藥署的西藥許可證。', 'The data are the NHI drug list and the TFDA’s licences for Western medicines.')}</p><p><a class="btn" href="https://service.mohw.gov.tw/DOCMAP/CusSite/TCMLQueryForm.aspx" target="_blank" rel="noopener">${T('到衛福部查中藥許可證', 'Search the MOHW’s Chinese-medicine licences')} ↗</a></p></div>`; return; }
    if ((canWiden || S.scope !== 'paid') && widenSoon()) { $('out').innerHTML = fixNote + `<div class="loading">${canWiden ? T('給付中沒有，正在找全部藥品…', 'Nothing reimbursed; looking among all drugs…') : T('正在找…', 'Looking…')}</div>`; return; }
    const bt = plan(tokens()).filter((p) => p.c && p.c.brand), brandOnly = bt.length === 1 && bt[0].c;
    $('out').innerHTML = fixNote + `<div class="empty-state">${near.length ? T(`找不到「${esc(QQ)}」。名稱相近的有：`, `Nothing for “${esc(QQ)}”. Similar names:`) + `<span class="near">${near.map((a) => `<button type="button" data-fixq="${esc(a)}">${esc(a)}</button>`).join('')}</span>` : brandOnly ? T(`台灣的資料裡沒有「${esc(brandOnly.zh)}」的藥。`, `No drug with ${esc(brandOnly.en)} in the Taiwanese data.`) : plan(tokens()).some((p) => p.rule) ? T('沒有健保品項適用這一章。', 'No NHI item falls under this chapter.') : T('找不到符合的藥品。', 'No matching drugs.')}${S.scope !== 'every' && !canWiden ? ` <button type="button" class="small" data-scope="every">${T('改搜全部', 'Search everything')}</button>` : ''}${advCount() ? ` <button type="button" class="small" data-clear="1">${T('清除進階篩選', 'Clear filters')}</button>` : ''}</div>`;
    return;
  }
  const ulCls = 'res' + (S.byGroup ? ' grouped' : '') + (S.rview === 'table' ? ' tbl' : S.rview === 'cards' ? ' cards' : '');
  const ul = total ? `<ul class="${ulCls}">${S.rview === 'table' ? tblHeadHTML() : ''}${listHTML}</ul>` : '';
  // drawn again under a reader: the open drug stays where it was read
  const read = [...document.querySelectorAll('#out .detail')].filter((d) => d.scrollTop > 0).map((d) => [d.id, d, d.scrollTop]);
  $('out').innerHTML = fixNote + rxPickHTML(pick) + (S.rview === 'table' && ul ? `<div class="tbl-wrap">${ul}</div>` : ul) +
    (total > used ? `<div class="more"><button type="button" id="btnMore">${T(`再顯示 ${Math.min(100, total - used)} 筆`, `Show ${Math.min(100, total - used)} more`)}</button></div>` : '') +
    selfPay + (last.ind ? `<p class="ind-more"><button type="button" class="small" data-indmore>${T(`另有 ${last.ind} 筆只在適應症提到「${esc(Qfix || Q)}」`, `${last.ind} more only mention “${esc(Qfix || Q)}” in the indication`)}</button></p>` : '') +
    (last.lic.length ? `<section class="lic-sec"${S.scope === 'lic' ? ' data-only' : ''}><div class="lic-h"${S.scope === 'lic' ? ' hidden' : ''}><h2>${T('沒有健保代號的許可證', 'Licences without an NHI code')} <span class="n">${last.lic.length}</span></h2><p>${T('健保沒有收載，所以沒有健保價。多半是自費處方藥、指示藥或成藥；點開看許可證資料與同成分的健保品項。', 'Not on the NHI list, so there is no NHI price. Mostly self-paid prescription drugs, pharmacy medicines or general-sale products; open one for its licence record and the NHI items with the same ingredients.')}</p></div>${(() => { const ul = `<ul class="res${S.rview === 'table' ? ' tbl' : S.rview === 'cards' ? ' cards' : ''}">${S.rview === 'table' ? tblHeadHTML() : ''}${licListHTML(last.lic)}</ul>`; return S.rview === 'table' ? `<div class="tbl-wrap">${ul}</div>` : ul; })()}${last.lic.length > 50 ? `<p class="hint">${T(`只列前 50 張，請加關鍵字縮小範圍`, `Showing the first 50; add words to narrow it down`)}</p>` : ''}</section>` : '');
  hydrate($('out'));
  fitPane();
  read.forEach(([id, was, at]) => { const d = $(id); if (d) keepAt(d.parentElement, was, at); });
  warmIndexes();
  if (total && !extraD) whenIdle(loadExtra);   // photos for the cards
  if (Q !== autoQ) {
    autoQ = Q;
    const t = qType();
    if (t === 'code' && !open.size) { const li = document.querySelector(`#out li[data-code="${CSS.escape(Q.trim().toUpperCase())}"]`); if (li) openDrug(li); }
    else if (t === 'lic' && total + last.lic.length === 1 && !open.size && !openLic.size) { const li = document.querySelector('#out li[data-code], #out li[data-lic]'); if (li) { if (li.dataset.code) openDrug(li); else openLicRow(li); } }
  }
}
let paidCount = null;
function fmtCount() { if (paidCount == null) paidCount = nhiD.rows.filter((r) => r[N.price] > 0).length; return paidCount.toLocaleString(); }
let metaD = null;
const licTotal = () => (metaD && metaD.counts && metaD.counts.licences) || (fdaD && fdaD.complete ? fdaD.rows.length : 0);
const totalCodes = () => (metaD && metaD.counts ? metaD.counts.nhiCodes : nhiD.rows.length);
// the codes no longer reimbursed are fetched only when a search needs them
let allP = null;
function loadAll() {
  if (nhiD && nhiD.complete) return Promise.resolve(nhiD);
  if (!allP) allP = TW.nhiAll().then((d) => { nhiD = d; rxNames(); if (!Q) renderSoon(); warmThen(); return d; }).catch((e) => { allP = null; RT.toast(String(e.message || e), 5000); });
  return allP;
}
const moreP = {};
// after new data: the indexes, then the results again (an open drug is left alone; it is redrawn on its own)
const warmThen = () => warm().then(() => { if (Q && S.view === 'search' && !(phone() && (open.size || openLic.size))) renderSoon(); });
function loadMore() {
  const all = !!(fdaD && fdaD.complete), k = all ? 'all' : 'paid';
  if (!moreP[k]) {
    const p = TW.fdaMore(all).then(() => { p.done = true; refreshShown(); warmThen(); }).catch(() => { moreP[k] = null; if (all) moreFail = true; });
    moreP[k] = p;
  }
  return moreP[k];
}
// the same place after a redraw; the page keeps its height, or one still loading would be too short to stay there
const keepAt = (n, was, at) => { const d = n.querySelector('.detail'); if (!d) return; const p = d.querySelector('.tabp'), o = was.querySelector('.tabp'); if (p && o) p.style.minHeight = o.style.minHeight; d.scrollTop = at; };
function redrawRow(li) {
  const r = nhiD.byCode.get(li.dataset.code); if (!r) return null;
  // the element that had focus, named by what it does, so the same one gets it back after the redraw
  const a = document.activeElement, had = a && li.contains(a) ? (a.dataset.act ? `[data-act="${a.dataset.act}"]` : a.dataset.tab ? `[data-tab="${a.dataset.tab}"]` : a.classList.contains('row') ? '.row' : null) : null;
  const tmp = document.createElement('ul'); tmp.innerHTML = rowHTML(r); const n = tmp.firstElementChild, was = li.querySelector('.detail'), at = was ? was.scrollTop : 0; li.replaceWith(n); hydrate(n);
  if (at) keepAt(n, was, at);
  if (had) { const t = n.querySelector(had); if (t && t.offsetParent) t.focus({ preventScroll: true }); }
  return n;
}
// after the licence, appearance or rule files arrive: refresh what is on screen
function refreshShown() {
  document.querySelectorAll('#out li[data-lic]').forEach((li) => { if (openLic.has(li.dataset.lic)) redrawLic(li); });
  document.querySelectorAll('#out li[data-code]').forEach((li) => {
    const thumb = li.querySelector(':scope > .row .thumb'), r = nhiD.byCode.get(li.dataset.code);
    if (open.has(li.dataset.code)) { redrawRow(li); return; }
    if (thumb && r) { const src = photoOf(r); if (src && !thumb.querySelector('img')) thumb.innerHTML = `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`; }
  });
}

/* ---------- opening and closing a drug (a full screen on phones) ---------- */
let sheetState = false;
function closeOthers() {
  [...open].forEach((c) => { open.delete(c); const o = document.querySelector(`#out li[data-code="${CSS.escape(c)}"]`); if (o) redrawRow(o); });
  [...openLic].forEach((c) => { openLic.delete(c); const o = licLi(c); if (o) redrawLic(o); });
}
// the drug beside the list fills what the window has left under it, and scrolls inside itself
function fitPane() {
  const pinned = (el) => (getComputedStyle(el).position === 'sticky' ? el.offsetHeight : 0);
  document.documentElement.style.setProperty('--bar-h', pinned(document.querySelector('.topbar')) + 'px');
  const s = $('split'); if (!s.classList.contains('on')) return;
  const bar = pinned(document.querySelector('.dr-search')) + 4, top = Math.max(bar, s.getBoundingClientRect().top);
  s.style.setProperty('--pane-top', bar + 'px'); s.style.setProperty('--pane-h', Math.max(360, innerHeight - top - 14) + 'px');
}
let fitQ = 0;
const fitSoon = () => { if (!fitQ) fitQ = requestAnimationFrame(() => { fitQ = 0; fitPane(); }); };
addEventListener('scroll', fitSoon, { passive: true }); addEventListener('resize', fitSoon);
wideQ.addEventListener('change', () => { if (nhiD) render(); });
function openDrug(li) {
  const id = li.dataset.code;
  S.recent = [id, ...(S.recent || []).filter((x) => x !== id)].slice(0, 8);
  if (Q && Q.trim().toUpperCase() !== id) S.recentQ = [Q.trim(), ...(S.recentQ || []).filter((x) => x !== Q.trim())].slice(0, 6);
  save();
  if (split()) { closeOthers(); open.add(id); }
  else if (phone()) {
    closeOthers();
    open.add(id); if (S.view === 'search') document.body.classList.add('sheet-open');
    if (!sheetState) { history.pushState({ sheet: id }, ''); sheetState = true; }
  } else open.add(id);
  loadExtra(); loadMore(); loadAlerts(); loadSafety(); sync();
  const cur = document.querySelector(`#out li[data-code="${CSS.escape(id)}"]`) || li;
  fitPane();
  morph(cur.querySelector('.row'), () => redrawRow(cur), (n) => n && n.querySelector('.detail')).then((n) => {
    if (phone() && n) { const d = n.querySelector('.detail'); if (d) { d.scrollTop = 0; const b = d.querySelector('[data-act="close"]'); if (b) b.focus({ preventScroll: true }); } }
    else if (n && !split()) { const x = n.querySelector('.d-tools .x'); if (x) x.focus({ preventScroll: true }); }
  });
}
function redrawLic(li) {
  const f = fdaD && licIdx().byNo.get(li.dataset.lic); if (!f) return null;
  const tmp = document.createElement('ul'); tmp.innerHTML = licRowHTML(f); const n = tmp.firstElementChild, was = li.querySelector('.detail'), at = was ? was.scrollTop : 0, had = li.contains(document.activeElement) && document.activeElement.classList.contains('row'); li.replaceWith(n); hydrate(n);
  if (at) keepAt(n, was, at); if (had) { const b = n.querySelector('.row'); if (b.offsetParent) b.focus({ preventScroll: true }); } return n;
}
const licLi = (no) => document.querySelector(`#out li[data-lic="${CSS.escape(no)}"]`);
function openLicRow(li) {
  const no = li.dataset.lic;
  if (split()) { closeOthers(); openLic.add(no); }
  else if (phone()) {
    closeOthers();
    openLic.add(no); if (S.view === 'search') document.body.classList.add('sheet-open');
    if (!sheetState) { history.pushState({ sheet: no }, ''); sheetState = true; }
  } else openLic.add(no);
  loadExtra(); loadMore(); loadAlerts(); loadSafety();
  const cur = licLi(no) || li;
  morph(cur.querySelector('.row'), () => redrawLic(cur), (n) => n && n.querySelector('.detail')).then((n) => {
    if (phone() && n) { const d = n.querySelector('.detail'); if (d) { d.scrollTop = 0; const b = d.querySelector('[data-act="close"]'); if (b) b.focus({ preventScroll: true }); } }
    else if (n && !split()) { const x = n.querySelector('.d-tools .x'); if (x) x.focus({ preventScroll: true }); }
  });
}
function closeLic(no, fromHistory) {
  openLic.delete(no);
  const li = licLi(no);
  if (sheetState && !fromHistory) { sheetState = false; history.back(); } else sheetState = false;
  morph(li && li.querySelector('.detail'), () => { document.body.classList.remove('sheet-open'); return li ? redrawLic(li) : null; }, (n) => n && n.querySelector('.row')).then((n) => {
    if (n) { const row = n.querySelector('.row'); if (row) row.focus({ preventScroll: phone() }); }
  });
}
async function licClick(e, li) {
  const f = fdaD && licIdx().byNo.get(li.dataset.lic); if (!f) return;
  const no = f[F.licence];
  const act = e.target.closest('[data-act]');
  if (act) {
    const a = act.dataset.act;
    if (a === 'close') closeLic(no);
    else if (a === 'licq') {
      leaveSheet(); chips = []; Q = licFirstIng(f); $('q').value = Q; shown = 50; open.clear(); openLic.clear();
      if (S.scope === 'lic') setScope('every', true);
      sync(); render(); window.scrollTo({ top: 0 });
    } else if (a === 'ing') openIng(f[F.ingredients]);
    else if (a === 'copy') { try { await navigator.clipboard.writeText(licSummary(f)); RT.toast(T('已複製', 'Copied')); } catch (x) { RT.toast(T('無法複製到剪貼簿', 'Could not copy'), 3000); } }
    return;
  }
  if (e.target.closest('.row') && !e.target.closest('a')) { if (openLic.has(no)) { if (!split()) closeLic(no); } else openLicRow(li); }
}
function closeDrug(id, fromHistory) {
  open.delete(id);
  const li = document.querySelector(`#out li[data-code="${CSS.escape(id)}"]`);
  if (sheetState && !fromHistory) { sheetState = false; history.back(); setTimeout(sync, 0); } else { sheetState = false; sync(); }
  morph(li && li.querySelector('.detail'), () => { document.body.classList.remove('sheet-open'); return li ? redrawRow(li) : null; }, (n) => n && n.querySelector('.row')).then((n) => {
    if (n) { const row = n.querySelector('.row'); if (row) row.focus({ preventScroll: phone() }); }
  });
}
window.addEventListener('popstate', () => { if (sheetState) { sheetState = false; [...open].forEach((c) => closeDrug(c, true)); [...openLic].forEach((c) => closeLic(c, true)); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && (phone() || (split() && document.activeElement !== $('q'))) && S.view === 'search' && (open.size || openLic.size) && !document.querySelector('dialog[open]')) { [...open].forEach((c) => closeDrug(c)); [...openLic].forEach((c) => closeLic(c)); } });

/* ---------- photo viewer ---------- */
function openPhoto(btn) {
  const [name, ...rest] = (btn.dataset.cap || '').split('\n');
  $('phImg').src = btn.dataset.photo; $('phImg').alt = T('藥品外觀照片：', 'Photo: ') + name;
  $('phCap').innerHTML = `<b>${esc(name)}</b>${rest.length ? '\n' + esc(rest.join('\n')) : ''}`;
  $('phLink').href = picFull(btn.dataset.photo);
  $('photo').showModal();
}
$('phClose').onclick = () => $('photo').close();
$('phImg').onclick = () => $('photo').close();
$('photo').addEventListener('click', (e) => { if (e.target === $('photo')) $('photo').close(); });
$('photo').addEventListener('close', () => { $('phImg').removeAttribute('src'); });

/* ---------- actions ---------- */
function summary(r) {
  const f = licOf(r);
  return [`${r[N.zh]} ${r[N.en]}`.trim(), `${T('健保代號', 'NHI code')} ${r[N.code]}${r[N.atc] ? ' · ATC ' + r[N.atc] : ''}`,
    (r[N.price] > 0 ? `${T('支付價', 'Price')} $${fmtP(r[N.price])}${sizeOf(r) ? T('／', ' / ') + sizeOf(r) : ''}（${r[N.priceSince]}）` : T('已取消給付', 'Delisted')) + (nextText(r) ? T('，', ', ') + nextText(r) : ''),
    `${T('成分', 'Ingredient')} ${r[N.ingredient]}`, r[N.ruleChapters] ? `${T('給付規定', 'NHI rules')} ${r[N.ruleChapters]}` : '',
    f ? `${f[F.licence]}${licNote(f)}${f[F.controlled] ? ' · ' + f[F.controlled] : ''}` : ''].filter(Boolean).join('\n');
}
function toCodelist(items) {
  let q = []; try { q = JSON.parse(localStorage.getItem('rt:handoff-codes') || '[]'); } catch (e) { q = []; }
  q.push(...items); try { localStorage.setItem('rt:handoff-codes', JSON.stringify(q.slice(-5000))); } catch (e) { /* ignore */ }
  RT.toast(T(`已送出 ${items.length} 個代碼，到「代碼清單產生器」就會出現`, `${items.length} codes sent; they appear in the Code List Builder`), 4000);
}
const nhiItem = (r) => ({ sys: 'nhi', code: r[N.code], name: [r[N.zh], r[N.en]].filter(Boolean).join(' / '), atc: r[N.atc] });
/* next: another drug opens right after, in the same place in the history. Going back and forward at once would close it again, because
   the browser reports the step back only later. */
function leaveSheet(next) { if ((open.size || openLic.size) && phone()) { open.clear(); openLic.clear(); document.body.classList.remove('sheet-open'); if (sheetState && !next) { sheetState = false; history.back(); } } }
const sheetGone = () => { if (sheetState && !open.size && !openLic.size) { sheetState = false; history.back(); } };
function setChip(k, v) { if (k === 'watch') { loadAll(); loadFdaAll(); } leaveSheet(); chips = chips.filter((c) => c.k !== k); chips.push({ k, v }); Q = ''; $('q').value = ''; shown = 50; open.clear(); sync(); render(); window.scrollTo({ top: 0 }); }
async function goCode(code) {
  if (!nhiD.byCode.has(code)) { await loadAll(); await warm(); }
  if (!nhiD.byCode.has(code)) return;
  leaveSheet(true);
  chips = []; Q = code; $('q').value = code; shown = 50; open.clear();
  const p = nhiD.byCode.get(code)[N.price] > 0;
  if (!p) loadFdaAll();
  if ((S.scope === 'paid' && !p) || (S.scope === 'delisted' && p) || S.scope === 'lic') setScope('every', true);
  sync(); render(); window.scrollTo({ top: 0 });
  // the list opens a code that stands alone by itself
  const li = document.querySelector(`#out li[data-code="${CSS.escape(code)}"]`); if (li && !open.has(code)) openDrug(li);
  sheetGone();
}
$('out').addEventListener('click', async (e) => {
  const z = e.target.closest('[data-photo]'); if (z) { openPhoto(z); return; }
  const sc = e.target.closest('[data-scope]'); if (sc) { setScope(sc.dataset.scope); return; }
  if (e.target.closest('[data-clear]')) { clearAdv(); return; }
  if (e.target.id === 'btnMore') { shown += 100; render(); return; }
  const cg = e.target.closest('[data-chipgroup]'); if (cg) { setChip('group', cg.dataset.chipgroup); return; }
  const ca = e.target.closest('[data-chipatc]'); if (ca) { setChip('atc', ca.dataset.chipatc); return; }
  const st = e.target.closest('[data-watchall]'); if (st) { setChip('watch', '1'); return; }
  const io = e.target.closest('[data-ingov]'); if (io) { openIng(io.dataset.ingov); return; }
  const sh = e.target.closest('[data-sorth]'); if (sh) { S.sort = sh.dataset.sorth === 'code' ? 'code' : S.sort === 'pa' ? 'pd' : 'pa'; S.byGroup = false; $('fSort').value = S.sort; save(); render(); return; }
  const tmb = e.target.closest('[data-tmby]'); if (tmb) { S.tmBy = tmb.dataset.tmby; save(); document.querySelectorAll('[data-tmby]').forEach((b) => b.setAttribute('aria-pressed', b === tmb)); drawDash(); return; }
  const ta = e.target.closest('[data-tmatc]'); if (ta) {
    const v = ta.dataset.tmatc;
    if (ta.dataset.leaf) { if (v) { setChip('atc', v); window.scrollTo({ top: 0 }); } return; }
    // skip levels with only one block in them
    let p = v; const kids = (q) => new Set(nhiD.rows.filter((r) => r[N.price] > 0 && String(r[N.atc] || '').startsWith(q) && String(r[N.atc]).length >= (TM_NEXT[q.length] || 7)).map((r) => String(r[N.atc]).slice(0, TM_NEXT[q.length] || 7)));
    while (p.length < 5) { const k = kids(p); if (k.size !== 1) break; p = [...k][0]; }
    S.tmPath = p; save(); drawDash(); return;
  }
  const tu = e.target.closest('[data-tmup]'); if (tu) { S.tmPath = tu.dataset.tmup; save(); drawDash(); return; }
  const tl = e.target.closest('[data-tmlist]'); if (tl) { setChip('atc', tl.dataset.tmlist); window.scrollTo({ top: 0 }); return; }
  const hm = e.target.closest('[data-home]'); if (hm) { const [v, m] = hm.dataset.home.split(':'); if (m) { S.bmode = m; if ($('bq')) batchMode(m); } setView(v); window.scrollTo({ top: 0 }); return; }
  const rq = e.target.closest('[data-rulesq]'); if (rq) { S.rq = rq.dataset.rulesq; S.rmonths = 'all'; ruleShown = 40; setView('rules'); window.scrollTo({ top: 0 }); return; }
  const hq = e.target.closest('[data-homeq]'); if (hq) { Q = hq.dataset.homeq; $('q').value = Q; shown = 50; sync(); render(); return; }
  if (e.target.closest('[data-homeclr]')) { S.recent = []; S.recentQ = []; save(); render(); return; }
  const lt = e.target.closest('[data-literal]'); if (lt) { literalQ = lt.dataset.literal ? Q : null; shown = 50; open.clear(); openLic.clear(); render(); return; }
  if (e.target.closest('[data-indmore]')) { const n = document.querySelectorAll('#out ul.res > li').length; indQ = Q; shown = Math.max(shown, n + 50); render(); return; }
  const fq = e.target.closest('[data-fixq]'); if (fq) { Q = fq.dataset.fixq; $('q').value = Q; shown = 50; open.clear(); openLic.clear(); sync(); render(); return; }
  const go = e.target.closest('[data-go]'); if (go) { goCode(go.dataset.go); return; }
  const ll = e.target.closest('li[data-lic]'); if (ll) { licClick(e, ll); return; }
  const li = e.target.closest('li[data-code]'); if (!li) return;
  const r = nhiD.byCode.get(li.dataset.code); if (!r) return;
  const tb = e.target.closest('[data-tab]');
  // the button may also be a shortcut inside a page ("Full text"): mark the tab with the same name
  if (tb) { tabOf.set(r[N.code], tb.dataset.tab); switchTab(li.querySelector('.detail'), tb.dataset.tab, tabHTML(r, tb.dataset.tab)); hydrate(li); return; }
  const act = e.target.closest('[data-act]');
  if (act) {
    const a = act.dataset.act;
    if (a === 'close') closeDrug(r[N.code]);
    else if (a === 'group') setChip('group', r[N.group]);
    else if (a === 'atc') setChip('atc', r[N.atc]);
    else if (a === 'atc5') setChip('atc', r[N.atc].slice(0, 5));
    else if (a === 'copy') { try { await navigator.clipboard.writeText(summary(r)); RT.toast(T('已複製', 'Copied')); } catch (x) { RT.toast(T('無法複製到剪貼簿', 'Could not copy'), 3000); } }
    else if (a === 'cmp') toggleCmp(r[N.code]);
    else if (a === 'mcard') mcToggle(r[N.code]);
    else if (a === 'watch') watchToggle(r[N.code]);
    else if (a === 'ing') openIng(r[N.ingredient]);
    else if (a === 'link') { const u = location.origin + location.pathname + '?code=' + encodeURIComponent(r[N.code]); try { await navigator.clipboard.writeText(u); RT.toast(T('已複製這個藥的連結', 'Link copied')); } catch (x) { RT.toast(u, 6000); } }
    return;
  }
  if (e.target.closest('.row') && !e.target.closest('a')) {
    if (open.has(r[N.code])) { if (!split()) closeDrug(r[N.code]); } else openDrug(li);
  }
});
$('ovWrap').addEventListener('toggle', (e) => {
  const d = e.target; if (!d.matches) return;
  if (d.id === 'ov' && d.open && 'later' in d.dataset) {
    delete d.dataset.later; const t = document.createElement('div'); t.innerHTML = overviewHTML(last.rows); d.querySelector('.ov-g').replaceWith(t.querySelector('.ov-g'));
    const ct = d.querySelector('details.ctr[open]'); if (ct) drawClassTrend(ct); return;
  }
  if (!d.matches('details.ctr')) return;
  S.ctrOpen = d.open; save(); if (d.open) drawClassTrend(d);
}, true);
$('ovWrap').addEventListener('click', (e) => {
  const cg = e.target.closest('[data-chipgroup]'); if (cg) { setChip('group', cg.dataset.chipgroup); return; }
  const io = e.target.closest('[data-ingov]'); if (io) { openIng(io.dataset.ingov); return; }
  const op = e.target.closest('[data-ovprice]'); if (op) { const [a, b] = op.dataset.ovprice.split('|'), was = A().pmin === a && A().pmax === b; A().pmin = was ? '' : a; A().pmax = was ? '' : b; syncAdv(); shown = 50; save(); render(); return; }
  const oc = e.target.closest('[data-ovcountry]'); if (oc) { A().country = A().country === oc.dataset.ovcountry ? '' : oc.dataset.ovcountry; syncAdv(); shown = 50; save(); render(); return; }
  const c = e.target.closest('[data-ovcls]'), s = e.target.closest('[data-ovscope]'), k = e.target.closest('[data-ovctrl]');
  if (c) { A().cls = A().cls === c.dataset.ovcls ? '' : c.dataset.ovcls; syncAdv(); shown = 50; save(); render(); }
  else if (s) setScope(s.dataset.ovscope);
  else if (k) { A().ctrl = A().ctrl === k.dataset.ovctrl ? '' : k.dataset.ovctrl; syncAdv(); shown = 50; save(); render(); }
});
const CSV_HEAD = ['健保代號', '中文名稱', '英文名稱', '成分', '規格', '劑型', '藥品分類', 'ATC', '支付價', '支付價起日', '首次收載', '包裝', '分類分組', '給付規定章節', '藥商', '製造廠', '許可證字號', '許可證狀態', '處方類別', '管制藥品', '製造國別'];
function csvRow(r) { if (!r) return CSV_HEAD.map(() => ''); const f = licOf(r); return [r[N.code], r[N.zh], r[N.en], r[N.ingredient], r[N.strength], r[N.form], r[N.class], r[N.atc], r[N.price], r[N.priceSince], r[N.firstListed], TW.isFoil(r[N.code]) ? '鋁箔包裝(G0)' : hasFoilTwin(r) ? '一般包裝' : '', r[N.group], r[N.ruleChapters], r[N.vendor], r[N.maker], f ? f[F.licence] : '', f ? licWord(f) : '', f ? f[F.category] : '', f ? f[F.controlled] : '', f ? f[F.country] : '']; }
$('status').addEventListener('click', (e) => {
  const vm = e.target.closest('[data-rview]'); if (vm) { S.rview = vm.dataset.rview; save(); if (S.rview === 'cards') loadExtra(); render(); return; }
  if (e.target.id === 'btnCsv') {
    const rows = last.rows.map(csvRow);
    RT.downloadCSV([CSV_HEAD, ...rows], 'tw-drugs.csv');
  }
  if (e.target.id === 'btnAllCl') {
    if (last.rows.length > 3000) { RT.toast(T('結果超過 3000 筆，請先縮小範圍', 'More than 3000 results; narrow the search first'), 4000); return; }
    toCodelist(last.rows.map(nhiItem));
  }
});
$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-chip]'); if (b) { chips.splice(+b.dataset.chip, 1); shown = 50; sync(); render(); return; }
  const k = e.target.closest('[data-advk]'); if (k) { k.dataset.advk.split(',').forEach((x) => { if (x === '__pack') setPack('foil', true); else A()[x] = ADV[x]; }); syncAdv(); shown = 50; save(); render(); return; }
  if (e.target.closest('[data-clearall]')) { chips = []; S.adv = { ...ADV }; setPack('foil', true); syncAdv(); shown = 50; save(); sync(); render(); }
});
// an open menu closes on a click anywhere else
document.addEventListener('click', (e) => { document.querySelectorAll('details.menu[open]').forEach((m) => { if (!m.contains(e.target) || e.target.closest('.menu-pop button')) m.open = false; }); });


/* ---------- compare up to four drugs side by side ---------- */
const CMP_MAX = 4;
const cmpList = () => (S.cmp = (S.cmp || []).filter((c) => !nhiD || nhiD.byCode.has(c)));
function toggleCmp(code) {
  const l = cmpList();
  if (l.includes(code)) S.cmp = l.filter((c) => c !== code);
  else if (l.length >= CMP_MAX) { RT.toast(T(`最多比較 ${CMP_MAX} 個，請先移除一個`, `Up to ${CMP_MAX}; remove one first`), 3000); return; }
  else S.cmp = [...l, code];
  save(); drawTray();
  document.querySelectorAll(`#out [data-act="cmp"]`).forEach((b) => b.setAttribute('aria-pressed', String(S.cmp.includes(b.closest('.detail').dataset.code))));
}
function drawTray() {
  const l = cmpList(), tray = $('cmpTray');
  tray.hidden = !l.length;
  if (!l.length) return;
  tray.innerHTML = `<span class="ct-k">${T('比較', 'Compare')} <b>${l.length}</b>/${CMP_MAX}</span><span class="ct-l">${l.map((c) => { const r = nhiD.byCode.get(c); return `<span class="chip f">${esc(nmS(r))}<button type="button" data-cmprm="${esc(c)}" aria-label="${T('移除', 'Remove')}">×</button></span>`; }).join('')}</span><span class="spacer"></span><button type="button" class="primary small" id="cmpGo"${l.length < 2 ? ' disabled title="' + T('至少選 2 個', 'Pick at least 2') + '"' : ''}>${T('看比較', 'Compare')}</button><button type="button" class="small" id="cmpClr">${T('清除', 'Clear')}</button>`;
}
const CMP_ROWS = [
  [['名稱', 'Name'], (r) => `<button type="button" class="cmp-nm" data-cmpgo="${esc(r[N.code])}">${esc(nmR(r))}</button><small>${r[N.zh] ? esc(enTidy(r[N.en])) : ''}</small>`, (r) => r[N.zh] || r[N.en]],
  [['外觀', 'Looks'], (r) => { const s = photoOf(r); return s ? `<img class="cmp-ph" src="${esc(s)}" alt="" loading="lazy">` : '—'; }, () => ''],
  [['健保代號', 'NHI code'], (r) => `<span class="cd">${esc(r[N.code])}</span>`, (r) => r[N.code]],
  [['成分', 'Ingredient'], (r) => esc(ingTidy(r[N.ingredient])), (r) => r[N.ingredient]],
  [['劑型', 'Form'], (r) => esc([fmN(r[N.form]), sizeOf(r) || r[N.strength]].filter(Boolean).join(' · ')), (r) => [r[N.form], r[N.strength]].filter(Boolean).join(' ')],
  ['ATC', (r) => `<span class="cd">${esc(r[N.atc])}</span>`, (r) => r[N.atc]],
  [['藥品分類', 'Class'], (r) => clsDot(r[N.class]) || '—', (r) => r[N.class]],
  [['支付價', 'Price'], (r) => (r[N.price] > 0 ? `<b class="cmp-p">$${fmtP(r[N.price])}</b><small>${T('自 ', 'since ')}${esc(r[N.priceSince] || '')}</small>${nextText(r) ? `<small>${nextText(r)}</small>` : ''}` : `<span class="tag off">${T('已取消給付', 'Delisted')}</span>`), (r) => (r[N.price] > 0 ? r[N.price] : '已取消給付')],
  [['同組位置', 'In its group'], (r) => { const g = grpInfo(r); return g ? `<b>${g.label}</b>${stripHTML(g)}` : '—'; }, (r) => { const g = grpInfo(r); return g ? g.label.replace(/<[^>]+>/g, '') : ''; }],
  [['醫令量', 'Claims'], (r) => `<span data-cmpuse="${esc(r[N.code])}">…</span>`, (r) => { const u = cmpUse(r); return u ? u.v : ''; }],
  [['給付規定', 'NHI rules'], (r) => esc(r[N.ruleChapters] ? r[N.ruleChapters].split(',').filter(Boolean).join('、') : T('無', 'none')), (r) => r[N.ruleChapters] || ''],
  [['首次收載', 'First listed'], (r) => esc(r[N.firstListed] || ''), (r) => r[N.firstListed] || ''],
  [['藥商', 'Vendor'], (r) => esc(r[N.vendor] || ''), (r) => r[N.vendor] || ''],
  [['許可證', 'Licence'], (r) => { const f = licOf(r); return f ? `${esc(f[F.licence])}${f[F.status] ? ` <span class="tag off">${esc(f[F.status])}</span>` : licPast(f) ? ` <span class="tag late" title="${PAST_SAY()}">${T('效期已過', 'Past its date')}</span>` : ''}` : '—'; }, (r) => { const f = licOf(r); return f ? f[F.licence] + licNote(f) : ''; }],
];
function cmpUse(r) {
  if (!usageD) return null;
  const ys = usageD.years, mine = usageD.q[r[N.code]]; if (!ys.length || !mine) return null;
  let i = ys.length - 1; while (i > 0 && ys[i].partial) i--;
  const v = (mine[i] || [0])[0]; return { y: ys[i].year, v };
}
function openCmp() {
  const rs = cmpList().map((c) => nhiD.byCode.get(c));
  if (rs.length < 2) return;
  const lab = (x) => (Array.isArray(x) ? T(...x) : x);
  $('cmpBody').innerHTML = cmpVizHTML(rs) + `<table class="cmp-t"><tbody>${CMP_ROWS.map(([k, h]) => `<tr><th scope="row">${lab(k)}</th>${rs.map((r) => `<td>${h(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  $('cmpDlg').showModal();
  loadExtra(); loadAlerts();
  drawCmpHist(rs);
  loadUsage().then(() => { drawCmpUse(rs); $('cmpBody').querySelectorAll('[data-cmpuse]').forEach((el) => { const u = cmpUse(nhiD.byCode.get(el.dataset.cmpuse)); el.innerHTML = u && u.v ? `<b>${fmtN(u.v)}</b><small>${u.y}</small>` : '—'; }); }).catch(() => {});
}
$('cmpTray').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-cmprm]'); if (rm) { toggleCmp(rm.dataset.cmprm); return; }
  if (e.target.id === 'cmpGo') openCmp();
  if (e.target.id === 'cmpClr') { S.cmp = []; save(); drawTray(); document.querySelectorAll('#out [data-act="cmp"]').forEach((b) => b.setAttribute('aria-pressed', 'false')); }
});
$('cmpDlg').addEventListener('click', async (e) => {
  if (e.target === $('cmpDlg') || e.target.id === 'cmpClose') { $('cmpDlg').close(); return; }
  const g = e.target.closest('[data-cmpgo]'); if (g) { $('cmpDlg').close(); setView('search', true); goCode(g.dataset.cmpgo); return; }
  if (e.target.id === 'cmpCopy') {
    const rs = cmpList().map((c) => nhiD.byCode.get(c)), lab = (x) => (Array.isArray(x) ? T(...x) : x);
    const tsv = CMP_ROWS.filter(([k]) => !(Array.isArray(k) && k[0] === '外觀')).map(([k, , t]) => [lab(k), ...rs.map((r) => String(t(r) ?? '').replace(/\s+/g, ' '))].join('\t')).join('\n');
    try { await navigator.clipboard.writeText(tsv); RT.toast(T('已複製表格，可直接貼到 Excel 或 Word', 'Table copied; paste it into Excel or Word')); } catch (x) { RT.toast(T('無法複製到剪貼簿', 'Could not copy'), 3000); }
  }
});

/* ---------- what a month costs at the NHI price, and in the same price group ---------- */
/* What one priced unit is decides what is asked. A tablet, a sachet or a single-dose vial goes by the day; a bottle, a tube, an inhaler, a patch
   or an injection by how long it lasts; and some items have a price per IU, KIU, mg or gram (codes that end in 299, ointments of 1 GM),
   so the amount itself is needed, and none is made up. */
const CU = { tab: ['顆', 'tablet', 'tablets'], cap: ['顆', 'capsule', 'capsules'], sup: ['顆', 'suppository', 'suppositories'], film: ['片', 'film', 'films'], sac: ['包', 'sachet', 'sachets'], amp: ['支', 'single-dose vial', 'single-dose vials'], bag: ['袋', 'bag', 'bags'], bot: ['瓶', 'bottle', 'bottles'], tube: ['條', 'tube', 'tubes'], jar: ['罐', 'jar', 'jars'], dev: ['支', 'device', 'devices'], box: ['盒', 'box', 'boxes'], patch: ['片', 'patch', 'patches'], inj: ['支', 'injection', 'injections'], impl: ['支', 'implant', 'implants'], one: ['單位', 'unit', 'units'] };
function costKind(r) {
  const v = r[N.form] || '', s = String(r[N.strength] || '').trim().toUpperCase(), n = parseFloat(s) || 0, u = (s.match(/^[\d.]+\s*(ML|MCL|GM|MG|MCG|DOSE|L|IU|KIU|MIU|MU|U)\b/) || [])[1] || '';
  const inj = /注射|輸注|植入/.test(v), size = sizeOf(r);
  const day = (w) => ({ k: 'day', w: CU[w], size, n: 1, d: 30 }), last = (w, d = 30) => ({ k: 'last', w: CU[w], size, n: 1, d });
  if (/避孕器/.test(v)) return null;            // stays in for years: no monthly cost
  if (/299$/.test(r[N.code]) && n === 1 && /^(IU|KIU|MIU|MU|U|MG|MCG)$/.test(u)) return { k: 'amt', unit: u === 'U' ? 'U' : u === 'KIU' ? T('千 IU', 'thousand IU') : u === 'MG' ? 'mg' : u, d: 30 };
  if (u === 'GM' && n === 1 && /膏|外用/.test(v) && r[N.price] < 5) return { k: 'amt', unit: 'g', d: 30 };
  if (inj) return last(/植入/.test(v) ? 'impl' : u === 'L' || (u === 'ML' && n >= 100) ? 'bag' : 'inj');
  if (/透析/.test(v)) return day('bag');
  if (/貼|藥膠布|藥布/.test(v)) return last('patch', 1);
  if (/栓|陰道錠/.test(v)) return day('sup');
  if (/吸入|氣化噴霧|鼻/.test(v)) return /液/.test(v) && !/鼻/.test(v) && u === 'ML' && n <= 5 ? day('amp') : last(/膠囊/.test(v) ? 'box' : 'dev');
  if (/眼/.test(v)) return u === 'MCL' || (u === 'ML' && n <= 0.6) ? day('amp') : last(/膏|凝膠/.test(v) ? 'tube' : 'bot');
  if (/錠|丸/.test(v)) return day('tab');
  if (/膠囊/.test(v)) return day('cap');
  if (/溶片|口頰|膜/.test(v)) return day('film');
  if (/膏|凝膠|乳膠|膠劑|霜/.test(v)) return u === 'GM' && n === 1 ? day('sac') : last(u === 'GM' && n > 100 ? 'jar' : 'tube');
  if (/顆粒|散劑|粉劑/.test(v) && u !== 'ML' && !/^D/.test(r[N.atc] || '')) return n > 20 ? last('bot') : day('sac');
  if (u === 'ML' || u === 'L' || /液|糖漿|滴|洗|油|浣腸|漱口|噴/.test(v)) return last('bot');
  return u === 'GM' ? last('bot') : day('one');
}
// what the reader last entered, kept per substance and kind of question (the latest 60)
const costId = (r, c) => (r[N.atc] || r[N.code]) + ':' + c.k + (c.w ? c.w[1] : '');
function costHTML(r) {
  const c = r[N.price] > 0 ? costKind(r) : null; if (!c) return '';
  const [n, d] = (S.cost2 || {})[costId(r, c)] || [c.n || '', c.d], w = c.w ? T(c.w[0], c.w[2]) : esc(c.unit);
  const qty = `<input type="number" data-cq min="0" max="99999" step="any" inputmode="decimal" value="${esc(n)}" aria-label="${T('用量', 'Amount')}">`, days = `<input type="number" data-cd min="1" max="365" step="1" inputmode="numeric" value="${esc(d)}" aria-label="${T('天數', 'Days')}">`;
  const one = c.size ? T(`每${c.w[0]} ${c.size}`, `${c.size} per ${c.w[1]}`) : c.k === 'amt' ? T(`支付價是每${/^[A-Z]/i.test(c.unit) ? ' ' : ''}${esc(c.unit)} 的價格`, `priced per ${esc(c.unit)}`) : '';
  return `<div class="cost bx" data-cost="${esc(r[N.code])}"><h3>${c.k === 'day' ? T('費用試算', 'What it costs') : T('每月費用試算', 'Cost per month')}</h3>
    <div class="cost-in">${c.k === 'day' ? `<label>${T('一天用', 'Per day')} ${qty} ${w}</label><span>×</span><label>${days} ${T('天', 'days')}</label>` : `<label>${T('每', 'Every')} ${days} ${T('天用', 'days')}</label><label>${qty} ${w}</label>`}${one ? `<span class="hint">${one}</span>` : ''}</div>
    <div data-cost-out>${costOut(r)}</div></div>`;
}
const costMoney = (v) => '$' + (v > 0 && v < 10 ? fmtP(+v.toFixed(1)) : Math.round(v).toLocaleString());
// what k units cost, what the cheapest of the price group would save, and the whole group in a folded table
function costSay(r, k, span) {
  const me = r[N.price] * k, key = grpKey(r), kin = r[N.group] ? nhiD.rows.filter((x) => x[N.price] > 0 && (x === r || grpKey(x) === key)).sort((a, b) => a[N.price] - b[N.price]) : [], lo = kin[0], flat = kin.every((x) => x[N.price] === r[N.price]);
  const diff = (x) => { const dv = x[N.price] * k - me; return x === r ? '' : x[N.price] === r[N.price] ? T('同價', 'same') : (dv < 0 ? '−' : '+') + costMoney(Math.abs(dv)); };
  return { say: T(`${span} 天約 <b>${costMoney(me)}</b>`, `<b>${costMoney(me)}</b> for ${span} days`) + (kin.length < 2 ? '' : flat ? T(`，同分組 ${kin.length} 項都一樣`, `, the same for all ${kin.length} in the price group`) : lo[N.price] < r[N.price] ? T(`，同組最低價少 <b>${costMoney(me - lo[N.price] * k)}</b>`, `; the group’s lowest price is <b>${costMoney(me - lo[N.price] * k)}</b> less`) : T('，已經是同組最低價', '; already the lowest in its group')),
    more: kin.length < 2 || flat ? '' : `<div class="vz">${VZ.fold(VZ.table({ cap: T(`同分組各項 ${mnum(span)} 天的費用`, `Every item of the group for ${mnum(span)} days`), head: [T('品項', 'Item'), T('單價', 'Unit'), T(`${mnum(span)} 天`, `${mnum(span)} days`), T('差額', 'Difference')], on: kin.indexOf(r), rows: kin.map((x) => [x === r ? `${esc(nmR(x))} (${T('這個藥', 'this drug')})` : press('data-go', x[N.code], esc(nmR(x))), '$' + fmtP(x[N.price]), costMoney(x[N.price] * k), diff(x)]) }), T(`同分組各項 ${mnum(span)} 天的費用`, `Every item of the group for ${mnum(span)} days`), 'cost')}</div>` };
}
function costOut(r) {
  const c = costKind(r), [n0, d0] = (S.cost2 || {})[costId(r, c)] || [c.n || '', c.d], q = parseFloat(n0), d = Math.max(1, Math.round(parseFloat(d0) || c.d)), w = c.w && c.w[0];
  const note = `<p class="note">${c.k === 'amt' ? T(`這一項的支付價是每${/^[A-Z]/i.test(c.unit) ? ' ' : ''}${esc(c.unit)} 的價格，不是每支。`, `This item is priced per ${esc(c.unit)}, not per vial.`) : T(`支付價是每${w}的價格${c.k === 'last' ? `；多久用一${w}依醫囑和用量而定，請改成實際的天數` : ''}。`, `The price is for one ${c.w[1]}${c.k === 'last' ? '; how long one lasts depends on the prescription, so enter the real number of days' : ''}.`)}${T('不含藥事服務費、診察費與部分負擔，只供比較參考。', ' Dispensing fees, consultation fees and co-payment are not included; for comparison only.')}</p>`;
  if (!(q > 0)) return `<p class="cost-sum">${T('填入用量，就會算出費用。', 'Enter the amount to see the cost.')}</p>${note}`;
  const span = c.k === 'day' ? d : 30, k = c.k === 'day' ? q * d : (q * 30) / d, me = r[N.price] * k;
  const x = costSay(r, k, span);
  return `<p class="cost-sum">${x.say}${c.k !== 'day' ? T(`；一年約 <b>${costMoney((me * 365) / 30)}</b>`, `; <b>${costMoney((me * 365) / 30)}</b> a year`) : ''}</p>${x.more}${note}`;
}
$('out').addEventListener('input', (e) => {
  const box = e.target.closest('.cost'); if (!box) return;
  const r = nhiD.byCode.get(box.dataset.cost); if (!r) return;
  const id = costId(r, costKind(r)), all = { ...(S.cost2 || {}) }; delete all[id];
  all[id] = [box.querySelector('[data-cq]').value.slice(0, 8), box.querySelector('[data-cd]').value.slice(0, 4)];
  S.cost2 = Object.fromEntries(Object.entries(all).slice(-60)); delete S.costQty; delete S.costDays; save();
  box.querySelector('[data-cost-out]').innerHTML = costOut(r);
});

/* ---------- keyboard: ↑ ↓ (and ← → among cards) move between results; ↓ from the search box enters the list ---------- */
const rowsInOut = () => [...document.querySelectorAll('#out ul.res > li:not(.th):not(.grp-h) > .row')].filter((b) => b.offsetParent);
$('out').addEventListener('keydown', (e) => {
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key) || !e.target.matches('ul.res > li > .row')) return;
  const cards = !!e.target.closest('ul.cards');
  if (!cards && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
  const all = rowsInOut(), i = all.indexOf(e.target); if (i < 0) return;
  let j = i;
  if (cards && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const x = e.target.getBoundingClientRect().left, y = e.target.getBoundingClientRect().top;
    const cand = all.filter((b) => (e.key === 'ArrowDown' ? b.getBoundingClientRect().top > y + 4 : b.getBoundingClientRect().top < y - 4));
    if (cand.length) { const ty = e.key === 'ArrowDown' ? Math.min(...cand.map((b) => b.getBoundingClientRect().top)) : Math.max(...cand.map((b) => b.getBoundingClientRect().top)); const rowB = cand.filter((b) => Math.abs(b.getBoundingClientRect().top - ty) < 4); j = all.indexOf(rowB.reduce((a, b) => (Math.abs(b.getBoundingClientRect().left - x) < Math.abs(a.getBoundingClientRect().left - x) ? b : a))); }
  } else j = i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1);
  if (j >= 0 && j < all.length && j !== i) { e.preventDefault(); all[j].focus(); all[j].scrollIntoView({ block: 'nearest' }); }
  else if (j < 0 && (e.key === 'ArrowUp')) { e.preventDefault(); $('q').focus(); }
});
$('q').addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { const f = rowsInOut()[0]; if (f) { e.preventDefault(); f.focus(); } } });


/* ---------- TFDA safety communications and risk management plans ---------- */
let safetyD = null, safetyP = null;
// class names in the notices, read as ATC prefixes
const SAFE_CLASS = [
  [/SSRI|選擇性血清素/i, ['N06AB']], [/SNRI|正腎上腺素回收/i, ['N06AX16', 'N06AX21', 'N06AX17']], [/vortioxetine/i, ['N06AX26']],
  [/fluoroquinolone/i, ['J01MA']], [/非類固醇消炎|NSAID/i, ['M01A']], [/JAK/i, ['L04AF', 'L04AA29', 'L04AA37', 'L04AA44', 'L01EJ']],
  [/DOAC|直接作用型口服抗凝血/i, ['B01AF', 'B01AE07']], [/aminoglycoside/i, ['J01G']], [/碘顯影|iodinated contrast/i, ['V08AB']],
  [/刺激型瀉劑/, ['A06AB']], [/血管內皮生長因子|VEGF/i, ['L01FG', 'L01EK', 'S01LA']], [/巨環類|macrolide/i, ['J01FA']], [/^insulin|胰島素/i, ['A10A']],
];
const SAFE_STOP = new Set(['selective', 'serotonin', 'reuptake', 'inhibitors', 'inhibitor', 'noradrenaline', 'contrast', 'media', 'iodinated', 'sodium', 'hydrochloride', 'vitamin', 'acetate', 'phosphate', 'sulfate', 'potassium', 'calcium', 'direct-acting', 'anticoagulants', 'acting', 'merck', 'varicella-zoster', 'virus', 'olumiant', 'tablets', 'injection', 'class']);
function loadSafety() {
  if (!safetyP) safetyP = TW.safety().then((d) => {
    safetyD = { comms: d.comms || [], rmp: new Set(d.rmp || []) };
    safetyD.idx = safetyD.comms.map((c) => ({ atc: SAFE_CLASS.filter(([re]) => re.test(c[1])).flatMap(([, a]) => a), tok: [...new Set((c[1].toLowerCase().match(/[a-z][a-z0-9-]{4,}/g) || []).filter((w) => !SAFE_STOP.has(w)))] }));
    if (open.size || openLic.size) refreshShown();
    return safetyD;
  }).catch(() => { safetyP = null; });
  return safetyP;
}
// the notices about this ingredient (by name) or its class (by ATC)
function safetyOf(ingredients, atc) {
  if (!safetyD) return [];
  const ing = ' ' + TW.fold(ingredients).replace(/[^a-z0-9-]+/g, ' ') + ' ', a = String(atc || '').toUpperCase();
  return safetyD.comms.filter((c, i) => { const x = safetyD.idx[i]; return (a && x.atc.some((p) => a.startsWith(p))) || x.tok.some((w) => ing.includes(' ' + w + ' ')); });
}
const rmpTag = (f) => (safetyD && f && safetyD.rmp.has(f[F.licence]) ? `<span class="tag ctrl" title="${T('食藥署要求這張許可證執行藥品風險管理計畫（RMP），使用前後有特別的衛教或監測要求', 'TFDA requires a risk management plan for this licence: specific education or monitoring around its use')}">${T('風險管理計畫', 'Risk plan')}</span>` : '');
function safetyBanner(ingredients, atc) {
  const cs = safetyOf(ingredients, atc);
  if (!cs.length) return '';
  return `<details class="banner safe"><summary><b>${T(`安全資訊 ${cs.length} 則`, `${cs.length} safety notice${cs.length > 1 ? 's' : ''}`)}</b><span>${T('最近 ', 'latest ')}${esc(cs[0][0].slice(0, 7))}</span></summary>${cs.map((c) => `<div class="sf"><p><b>${esc(c[0])} · ${esc(c[1])}</b></p>${c[3] ? `<p><span class="sfk">${T('緣由', 'Why')}</span>${esc(c[3])}</p>` : ''}${c[5] ? `<p><span class="sfk">${T('食藥署說明', 'TFDA advice')}</span>${esc(c[5])}</p>` : ''}</div>`).join('')}
    <p class="note">${T('資料來源：食藥署「藥品安全資訊風險溝通資料」開放資料集，目前最新一則發布於 ', 'From the TFDA open dataset of drug safety communications; its newest notice is from ')}${esc(safetyD.comms[0] ? safetyD.comms[0][0] : '—')}${T('；比對依成分名稱與藥理分類，請以食藥署公告原文為準。', '; matched by ingredient name and drug class, so check the TFDA notice itself.')}</p></details>`;
}

/* ---------- outside references for an ingredient ---------- */
const SALT = /\b(HCL|HBR|HYDROCHLORIDE|HYDROBROMIDE|SODIUM|POTASSIUM|CALCIUM|MAGNESIUM|MALEATE|BESYLATE|BESILATE|MESYLATE|MESILATE|TARTRATE|BITARTRATE|SUCCINATE|FUMARATE|CITRATE|ACETATE|SULFATE|SULPHATE|PHOSPHATE|NITRATE|BROMIDE|CHLORIDE|DIHYDRATE|MONOHYDRATE|TRIHYDRATE|HEMIHYDRATE|ANHYDROUS|MEDOXOMIL|CILEXETIL|DIPROPIONATE|PROPIONATE|VALERATE|FUROATE)\b/g;
const baseName = (ing) => ingName(String(ing || '').split(/[+;]/)[0]).replace(SALT, '').replace(/\s+/g, ' ').trim().toLowerCase();
function extLinks(ing, atc) {
  const n = baseName(ing); if (!n) return '';
  const q = encodeURIComponent(n);
  const L = [
    [`https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=${q}`, 'DailyMed', T('美國仿單', 'US labels')],
    [`https://www.ncbi.nlm.nih.gov/books/NBK501922/?term=${q}`, 'LactMed', T('哺乳用藥', 'breastfeeding')],
    [`https://pubchem.ncbi.nlm.nih.gov/#query=${q}`, 'PubChem', T('化學結構與別名', 'structure and synonyms')],
    [`https://pubmed.ncbi.nlm.nih.gov/?term=${q}`, 'PubMed', T('文獻', 'literature')],
  ];
  if (atc) L.push([`https://atcddd.fhi.no/atc_ddd_index/?code=${encodeURIComponent(atc)}`, 'WHOCC', 'ATC/DDD']);
  return `<span class="ext">${L.map(([u, k, d]) => `<a href="${u}" target="_blank" rel="noopener" title="${esc(d)}">${k} ↗</a>`).join('')}</span>`;
}

/* ---------- one ingredient (or combination), all of it in one view ---------- */
async function openIng(ingText) {
  const key = ingKey(ingText, /\+/.test(ingText) ? '+' : ';');
  if (!key) return;
  $('ingBody').innerHTML = `<div class="loading">${T('整理中…', 'Gathering…')}</div>`;
  $('ingDlg').showModal();
  try { await Promise.all([loadAll(), loadFdaAll(), loadUsage(), loadSafety(), loadAlertIdx()]); } catch (e) { /* draw what there is */ }
  $('ingBody').innerHTML = ingHTML(key);
  $('ingDlg').dataset.key = key;
}
const f2 = (r) => licOf(r);
function ingHTML(key) {
  const rows = nhiD.rows.filter((r) => ingKey(r[N.ingredient], '+') === key);
  if (!rows.length) return `<div class="empty-state">${T('找不到這個成分的健保品項。', 'No NHI items with these ingredients.')}</div>`;
  const paid = rows.filter((r) => r[N.price] > 0), name = key.split('+').join(' + ');
  const by = {}; paid.forEach((r) => { const k = CLS_KEY[r[N.class]] ? r[N.class] : ''; by[k] = (by[k] || 0) + 1; });
  const vendors = new Set(paid.map((r) => r[N.vendor]).filter(Boolean)).size;
  const lic = fdaD && fdaD.complete ? licOnlyRows().filter((f) => ingKey(f[F.ingredients], ';') === key).length : 0;
  const k = (l, v, s) => `<div class="kpi"><span class="kk">${l}</span><span class="kv">${v}</span>${s ? `<span class="ks">${s}</span>` : ''}</div>`;
  // strengths and forms: one line per price group
  const gs = new Map();
  rows.forEach((r) => { const g = r[N.group] || (r[N.ingredient] + ' · ' + r[N.form]); const a = gs.get(g) || []; a.push(r); gs.set(g, a); });
  const grows = [...gs.entries()].map(([g, rs]) => { const p = rs.filter((r) => r[N.price] > 0), ps = p.map((r) => r[N.price]); const orig = p.filter((r) => r[N.class] === '研發廠').map((r) => r[N.price]); return { g, items: rs, n: rs.length, np: p.length, lo: ps.length ? Math.min(...ps) : 0, hi: ps.length ? Math.max(...ps) : 0, orig: orig.length ? Math.min(...orig) : 0, r: (p[0] || rs[0]) }; })
    .sort((a, b) => b.np - a.np || a.lo - b.lo);
  const byLic = new Map();
  rows.forEach((r) => { const f = licOf(r); if (!f || byLic.has(f[F.licence]) || !(isShort(f) || lastRecall(f))) return; byLic.set(f[F.licence], { r, f, sh: isShort(f), rc: lastRecall(f) }); });
  const alerts = [...byLic.values()].sort((a, b) => b.sh - a.sh || String(b.rc ? b.rc[0] : '').localeCompare(String(a.rc ? a.rc[0] : '')));
  const cs = safetyOf(key.replace(/\+/g, ' '), rows[0][N.atc]);
  return `<div class="ing-h"><h2>${esc(ingTidy(name))}</h2>${extLinks(rows[0][N.ingredient], rows[0][N.atc])}</div>
    <div class="kpis">${k(T('健保品項', 'NHI items'), rows.length, T(`給付中 ${paid.length}`, `${paid.length} reimbursed`))}${k(T('藥商', 'Vendors'), vendors, T('給付中品項', 'of reimbursed items'))}${k(T('原廠／學名藥', 'Originator / generic'), `${by['研發廠'] || 0} / ${(by['BA/BE學名藥'] || 0) + (by['一般學名藥'] || 0)}`, `BA/BE ${by['BA/BE學名藥'] || 0} · ${T('一般', 'generic')} ${by['一般學名藥'] || 0}${by['生物製劑'] ? ` · ${T('生物', 'bio')} ${by['生物製劑']}` : ''}`)}${k(T('無健保代號的許可證', 'Licences without NHI code'), lic, T('自費或指示藥', 'self-paid or OTC'))}</div>
    ${priceDotsHTML(grows)}
    ${shareHTML4(rows)}
    ${alerts.length ? `<h3 class="sec">${T('缺藥與回收', 'Shortages and recalls')} <small>${T(`${alerts.length} 張許可證`, `${alerts.length} licences`)}</small></h3><ul class="ing-l">${alerts.slice(0, 15).map(({ r, sh, rc }) => `<li><button type="button" class="lnk" data-ingq="${esc(r[N.code])}">${esc(nmR(r))}</button> ${sh ? (noAlt(f2(r)) ? `<span class="tag noalt">${T('缺藥・無替代', 'Short, no alternative')}</span>` : `<span class="tag short">${T('缺藥中', 'Short')}</span>`) : ''}${rc ? `<span class="tag recall">${T('最近回收', 'Last recall')} ${esc(rc[0])}</span>` : ''}</li>`).join('')}</ul>${alerts.length > 15 ? `<p class="note">${T(`另有 ${alerts.length - 15} 張許可證有回收紀錄`, `${alerts.length - 15} more licences with a recall`)}</p>` : ''}` : ''}
    ${cs.length ? `<h3 class="sec">${T('食藥署安全資訊', 'TFDA safety notices')} <small>${cs.length}</small></h3><ul class="ing-l">${cs.map((c) => `<li><span class="d">${esc(c[0])}</span> ${esc(c[1])}${c[5] ? `<details><summary>${T('食藥署說明', 'TFDA advice')}</summary><p>${esc(c[5])}</p></details>` : ''}</li>`).join('')}</ul>` : ''}
    <div class="acts"><button type="button" data-ingall>${T('列出全部品項', 'List every item')}</button><button type="button" data-ingcl>${T(`全部 ${rows.length} 個代碼加入代碼清單`, `Add all ${rows.length} codes to the code list`)}</button></div>`;
}
$('ingDlg').addEventListener('click', (e) => {
  if (e.target === $('ingDlg') || e.target.id === 'ingClose') { $('ingDlg').close(); return; }
  const key = $('ingDlg').dataset.key, rows = () => nhiD.rows.filter((r) => ingKey(r[N.ingredient], '+') === key);
  const dt = e.target.closest('[data-ingdot]'); if (dt) { $('ingDlg').close(); setView('search', true); goCode(dt.dataset.ingdot); return; }
  const g = e.target.closest('[data-ingq]');
  if (g) { $('ingDlg').close(); setView('search', true); if (g.dataset.inggrp) setChip('group', g.dataset.inggrp); else goCode(g.dataset.ingq); return; }
  if (e.target.closest('[data-ingall]')) { $('ingDlg').close(); setView('search', true); leaveSheet(); chips = []; Q = key.split('+')[0].toLowerCase(); $('q').value = Q; if (S.scope === 'lic') setScope('every', true); shown = 50; open.clear(); sync(); render(); window.scrollTo({ top: 0 }); return; }
  if (e.target.closest('[data-ingcl]')) toCodelist(rows().map(nhiItem));
});

/* ---------- menus and dates drawn by the page ----------
   Every <select>, month and date field keeps its own element, which still holds the value and sends the events, out of sight under a
   button drawn here. The button opens a list, or a small calendar. */
const DD_SEL = 'select:not(.dd-n), input[type="month"]:not(.dd-n), input[type="date"]:not(.dd-n)';
const DD_CAR = '<svg class="dd-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const DD_CAL = '<svg class="dd-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let ddNow = null, ddId = 0;
const ddName = (el) => { const l = el.getAttribute('aria-label') || '', s = el.closest('label') && el.closest('label').querySelector(':scope > span:not(.dd):not(.pair)'); return [s ? s.textContent.trim() : '', l].filter((x, i, a) => x && a.indexOf(x) === i).join(' '); };
const ddText = (el) => {
  if (el.tagName === 'SELECT') { const o = el.options[el.selectedIndex]; return o ? o.textContent.trim() : ''; }
  if (!el.value) return el.dataset.none || T('不限', 'Any');
  const [y, m, d] = el.value.split('-').map(Number);
  return el.type === 'month' ? T(`${y} 年 ${m} 月`, `${MON_EN[m - 1]} ${y}`) : T(`${y} 年 ${m} 月 ${d} 日`, `${d} ${MON_EN[m - 1]} ${y}`);
};
function dress(el) {
  const box = document.createElement('span'), b = document.createElement('button'), sel = el.tagName === 'SELECT';
  box.className = 'dd'; b.type = 'button'; b.className = 'dd-b'; b.setAttribute('aria-haspopup', sel ? 'listbox' : 'dialog'); b.setAttribute('aria-expanded', 'false');
  b.innerHTML = `<span class="dd-v"></span>${sel ? DD_CAR : DD_CAL}`;
  el.replaceWith(box); box.append(b, el); el.classList.add('dd-n'); el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
  const paint = () => { const t = ddText(el), n = ddName(el); b.firstChild.textContent = t; b.classList.toggle('none', !el.value && !sel); b.disabled = el.disabled; b.setAttribute('aria-label', n ? n + T('：', ': ') + t : t); if (el.title) b.title = el.title; };
  // the value is also set from the code, which sends no event
  const own = Object.getOwnPropertyDescriptor(sel ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value');
  Object.defineProperty(el, 'value', { configurable: true, get() { return own.get.call(el); }, set(v) { own.set.call(el, v); paint(); } });
  el.addEventListener('change', paint);
  if (sel) new MutationObserver(paint).observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-label', 'title'] });
  b.onclick = () => (ddNow && ddNow.b === b ? ddClose(true) : ddOpen(b, el));
  b.onkeydown = (e) => { if (sel && ['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); ddOpen(b, el); } };
  paint();
}
function ddClose(refocus) {
  if (!ddNow) return;
  const { b, el, pop } = ddNow; ddNow = null; pop.remove(); b.setAttribute('aria-expanded', 'false');
  if (!refocus) return;
  // the choice may have redrawn the button itself
  const n = b.isConnected ? b : el.id && $(el.id) && $(el.id).closest('.dd') ? $(el.id).closest('.dd').querySelector('.dd-b') : null;
  if (n) n.focus({ preventScroll: true });
}
function ddSet(el, v) {
  if (el.value !== v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
}
function ddPlace() {
  if (!ddNow) return; const { b, pop } = ddNow, r = b.getBoundingClientRect(), list = pop.classList.contains('list');
  pop.style.minWidth = list ? r.width + 'px' : ''; pop.style.maxHeight = '';
  const h = pop.offsetHeight, w = pop.offsetWidth, below = innerHeight - r.bottom - 12, above = r.top - 12, up = below < Math.min(h, 240) && above > below;
  if (list) pop.style.maxHeight = Math.min(380, Math.max(120, up ? above : below)) + 'px';
  const hh = Math.min(h, pop.offsetHeight);
  pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  pop.style.top = (up ? Math.max(8, r.top - hh - 4) : Math.min(r.bottom + 4, Math.max(8, innerHeight - hh - 8))) + 'px';
  pop.classList.toggle('up', up);
}
function ddOpen(b, el) {
  ddClose(false);
  const pop = document.createElement('div'); pop.id = 'dd-' + ++ddId;
  ddNow = { b, el, pop }; b.setAttribute('aria-expanded', 'true');
  (b.closest('dialog') || document.body).append(pop);
  if (el.tagName === 'SELECT') ddList(pop, el, ddName(el)); else ddCal(pop, el, ddName(el));
  ddPlace();
}
function ddList(pop, el, name) {
  const os = [...el.options]; let at = Math.max(0, el.selectedIndex), typed = '', t0 = 0;
  pop.className = 'dd-pop list'; pop.setAttribute('role', 'listbox'); pop.tabIndex = -1; pop.setAttribute('aria-label', name);
  pop.innerHTML = os.map((o, i) => `<div role="option" id="${pop.id}-${i}" data-i="${i}" aria-selected="${i === el.selectedIndex}"><span>${esc(o.textContent.trim())}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>`).join('');
  const mark = (i, see) => { at = i; pop.querySelectorAll('.at').forEach((x) => x.classList.remove('at')); const x = pop.children[i]; if (!x) return; x.classList.add('at'); pop.setAttribute('aria-activedescendant', x.id); if (see) x.scrollIntoView({ block: 'nearest' }); };
  const pick = (i) => { const v = os[i].value; ddClose(false); ddSet(el, v); ddNow = null; const n = el.isConnected ? el : el.id && $(el.id); if (n && n.closest('.dd')) n.closest('.dd').querySelector('.dd-b').focus({ preventScroll: true }); };
  pop.onclick = (e) => { const o = e.target.closest('[data-i]'); if (o) pick(+o.dataset.i); };
  pop.onpointermove = (e) => { const o = e.target.closest('[data-i]'); if (o && +o.dataset.i !== at) mark(+o.dataset.i); };
  pop.onkeydown = (e) => {
    const k = e.key, n = os.length;
    if (k === 'ArrowDown' || k === 'ArrowUp') mark(Math.min(n - 1, Math.max(0, at + (k === 'ArrowDown' ? 1 : -1))), true);
    else if (k === 'Home' || k === 'End') mark(k === 'Home' ? 0 : n - 1, true);
    else if (k === 'Enter' || k === ' ') pick(at);
    else if (k === 'Tab') { ddClose(true); return; }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey) {
      typed = (Date.now() - t0 > 700 ? '' : typed) + TW.fold(k); t0 = Date.now();
      const i = os.findIndex((o) => TW.fold(o.textContent.trim()).startsWith(typed)); if (i >= 0) mark(i, true);
    } else return;
    e.preventDefault(); e.stopPropagation();
  };
  mark(at); pop.focus({ preventScroll: true });
  requestAnimationFrame(() => { const x = pop.children[at]; if (x) x.scrollIntoView({ block: 'nearest' }); });
}
function ddCal(pop, el, name) {
  const day = el.type === 'date', p2 = (n) => String(n).padStart(2, '0'), now = todayISO();
  let [y, m] = (el.value || now).split('-').map(Number), mode = day ? 'd' : 'm', y0 = y - ((y - 1) % 12);
  pop.className = 'dd-pop cal-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', name || T('選日期', 'Choose a date'));
  const cell = (v, txt, on, today, out) => `<button type="button" data-v="${v}"${on ? ' aria-pressed="true"' : ''} class="${today ? 'now' : ''}${out ? ' out' : ''}">${txt}</button>`;
  const draw = (focus) => {
    let title, cells, cls;
    if (mode === 'y') { title = `${y0}–${y0 + 11}`; cls = 'g3'; cells = Array.from({ length: 12 }, (_, i) => cell(y0 + i, y0 + i, el.value && +el.value.slice(0, 4) === y0 + i, +now.slice(0, 4) === y0 + i)).join(''); }
    else if (mode === 'm') { title = T(`${y} 年`, String(y)); cls = 'g3'; cells = Array.from({ length: 12 }, (_, i) => cell(`${y}-${p2(i + 1)}`, T(`${i + 1} 月`, MON_EN[i]), el.value.slice(0, 7) === `${y}-${p2(i + 1)}`, now.slice(0, 7) === `${y}-${p2(i + 1)}`)).join(''); }
    else {
      title = T(`${y} 年 ${m} 月`, `${MON_EN[m - 1]} ${y}`); cls = 'g7';
      const first = new Date(Date.UTC(y, m - 1, 1)), s = first.getUTCDay();
      cells = T('日一二三四五六', 'SMTWTFS').split('').map((w) => `<span aria-hidden="true">${w}</span>`).join('') + Array.from({ length: 42 }, (_, i) => { const d = new Date(Date.UTC(y, m - 1, 1 - s + i)), v = d.toISOString().slice(0, 10); return cell(v, d.getUTCDate(), el.value === v, now === v, d.getUTCMonth() !== m - 1); }).join('');
    }
    pop.innerHTML = `<div class="cp-h"><button type="button" class="cp-n" data-go="-1" aria-label="${T('往前', 'Back')}">‹</button><button type="button" class="cp-t" data-up${mode === 'y' ? ' disabled' : ''}>${title}</button><button type="button" class="cp-n" data-go="1" aria-label="${T('往後', 'Forward')}">›</button></div><div class="cp-g ${cls}">${cells}</div>
      <div class="cp-f">${day ? `<button type="button" class="small" data-now>${T('今天', 'Today')}</button>${el.dataset.none && el.value ? `<button type="button" class="small" data-clr>${T('清除', 'Clear')}</button>` : ''}` : `<button type="button" class="small" data-clr>${T('不限', 'Any')}</button>`}</div>`;
    const f = focus === 'cell' ? pop.querySelector('[aria-pressed="true"]') || pop.querySelector('.now:not(.out)') || pop.querySelector('.cp-g button:not(.out)') : focus ? pop.querySelector(focus) : null;
    if (f) f.focus({ preventScroll: true });
  };
  const done = (v) => { ddClose(true); ddSet(el, v); };
  pop.onclick = (e) => {
    const g = e.target.closest('[data-go]'), c = e.target.closest('[data-v]');
    if (g) { const n = +g.dataset.go; if (mode === 'y') y0 += 12 * n; else if (mode === 'm') y += n; else { m += n; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } } draw(`[data-go="${n}"]`); }
    else if (e.target.closest('[data-up]')) { mode = mode === 'd' ? 'm' : 'y'; y0 = y - ((y - 1) % 12); draw('cell'); }
    else if (e.target.closest('[data-clr]')) done('');
    else if (e.target.closest('[data-now]')) done(now);
    else if (c) { const v = c.dataset.v; if (mode === 'y') { y = +v; mode = 'm'; draw('cell'); } else if (mode === 'm' && day) { m = +v.slice(5); mode = 'd'; draw('cell'); } else done(v); }
    ddPlace(); e.stopPropagation();
  };
  pop.onkeydown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: mode === 'd' ? -7 : -3, ArrowDown: mode === 'd' ? 7 : 3 }[e.key], bs = [...pop.querySelectorAll('.cp-g button')], i = bs.indexOf(document.activeElement);
    if (step && i >= 0) { e.preventDefault(); const b = bs[i + step]; if (b) b.focus({ preventScroll: true }); }
    else if (e.key === 'Tab') { const all = [...pop.querySelectorAll('button:not(:disabled)')], a = e.shiftKey ? all[0] : all[all.length - 1]; if (document.activeElement === a) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); } }
    if (e.key !== 'Escape') e.stopPropagation();
  };
  draw('cell');
}
addEventListener('pointerdown', (e) => { if (ddNow && !ddNow.pop.contains(e.target) && !ddNow.b.contains(e.target)) ddClose(false); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ddNow) { e.preventDefault(); e.stopPropagation(); ddClose(true); } }, true);
// Escape closes an open menu first, and leaves the drug under it open
addEventListener('keydown', (e) => { const m = e.key === 'Escape' && !e.defaultPrevented && document.querySelector('details.menu[open]'); if (m) { e.preventDefault(); e.stopPropagation(); m.open = false; m.querySelector('summary').focus(); } }, true);
// the list stays with its button while the page moves, and goes when the button leaves the window
addEventListener('scroll', (e) => { if (!ddNow || ddNow.pop.contains(e.target)) return; const r = ddNow.b.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) ddClose(false); else ddPlace(); }, true);
addEventListener('resize', () => ddClose(false));
document.querySelectorAll(DD_SEL).forEach(dress);
new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches(DD_SEL) || n.querySelector(DD_SEL))))) document.querySelectorAll(DD_SEL).forEach(dress); }).observe(document.querySelector('main'), { childList: true, subtree: true });

/* ---------- controls ---------- */
function setScope(v, quiet) { if (v !== 'paid') loadAll(); S.scope = v; $('scope').value = v; if (v !== 'paid') loadFdaAll(); shown = 50; save(); if (!quiet) render(); }
$('scope').addEventListener('change', () => setScope($('scope').value));
function setPack(v, quiet) { S.pack = v; $('pack').value = v; shown = 50; save(); if (!quiet) render(); }
$('pack').addEventListener('change', () => setPack($('pack').value));
function save() { RT.save(KEY, S); }
function sync() {
  const p = new URLSearchParams();
  if (S.view && S.view !== 'search') p.set('view', S.view);
  if (Q) p.set('q', Q);
  if (open.size === 1 && S.view === 'search') p.set('code', [...open][0]);
  chips.forEach((c) => p.set(c.k, c.v));
  history.replaceState(history.state, '', location.pathname + (p.toString() ? '?' + p : ''));
}
const onQ = RT.debounce(() => { Q = $('q').value.trim(); shown = 50; leaveSheet(); open.clear(); sync(); render(); }, 140);
$('q').addEventListener('input', onQ);
$('q').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('q').value = ''; onQ(); } });
document.addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement !== $('q') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('q').focus(); } });
$('fSort').onchange = () => { const v = $('fSort').value; if (v === 'grp') setByGroup(true); else { S.sort = v; setByGroup(false); } };
function setByGroup(on, quiet) { S.byGroup = !!on; $('fSort').value = S.byGroup ? 'grp' : S.sort; shown = 50; save(); if (!quiet) render(); }
// the filter panel (a sheet on phones)
function showAdv(on) {
  $('adv').hidden = !on; $('btnAdv').setAttribute('aria-expanded', String(on));
  const sheet = on && matchMedia('(max-width: 640px)').matches;
  $('advScrim').hidden = !sheet; document.body.classList.toggle('adv-open', sheet);
  S.advOpen = on; save(); if (on) loadFda();
}
$('btnAdv').onclick = () => showAdv($('adv').hidden);
['advDone', 'advDone2'].forEach((id) => ($(id).onclick = () => showAdv(false)));
$('advScrim').onclick = () => showAdv(false);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('adv').hidden && document.body.classList.contains('adv-open')) showAdv(false); });
const AF = { aPmin: 'pmin', aPmax: 'pmax', aFrom: 'from', aTo: 'to', aAtc: 'atc', aCls: 'cls', aForm: 'form', aSingle: 'single', aCat: 'cat', aCtrl: 'ctrl', aCountry: 'country', aLic: 'lic', aPkg: 'pkg', aWho: 'who', aRules: 'rules', aPhoto: 'photo', aShort: 'short', aRecall: 'recall' };
const applyAdv = RT.debounce(() => { shown = 50; save(); render(); }, 160);
Object.entries(AF).forEach(([id, k]) => {
  const el = $(id);
  el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
    A()[k] = el.type === 'checkbox' ? el.checked : el.value;
    if (needsLic()) loadFda();
    if (k === 'photo' && el.checked) loadExtra();
    if ((k === 'short' || k === 'recall') && el.checked) { loadFda(); loadAlertIdx(); }
    applyAdv();
  });
});
function syncAdv() { Object.entries(AF).forEach(([id, k]) => { const el = $(id); if (el.type === 'checkbox') el.checked = !!A()[k]; else el.value = A()[k] || ''; }); }
function clearAdv() { S.adv = { ...ADV }; syncAdv(); shown = 50; save(); render(); }
$('advClear').onclick = clearAdv; $('advClear2').onclick = clearAdv;
$('tips').innerHTML = T('例如：', 'Try: ') + T('脈優|降血壓|糖尿病|metformin 500|A10BA', 'Norvasc|metformin 500|statin|PD-1|A10BA').split('|').map((x) => `<button type="button" class="small" data-try="${esc(x)}">${esc(x)}</button>`).join(' ');
$('tips').addEventListener('click', (e) => { const b = e.target.closest('[data-try]'); if (b) { $('q').value = b.dataset.try; onQ(); } });

let fdaP = null, extraP = null;
function licOptions(d) {
    const cats = {}, countries = {};
    d.rows.forEach((f) => { if (f[F.category]) cats[f[F.category]] = (cats[f[F.category]] || 0) + 1; if (f[F.country]) countries[f[F.country]] = (countries[f[F.country]] || 0) + 1; });
    $('aCat').innerHTML = `<option value="">${T('不限', 'All')}</option>` + Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([c]) => `<option value="${esc(c)}">${esc(enName(CAT_EN, c))}</option>`).join('');
    $('aCountry').innerHTML = `<option value="">${T('不限', 'All')}</option>` + Object.entries(countries).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([c]) => `<option value="${esc(c)}">${esc(countryName(c))}</option>`).join('');
    syncAdv();
}
// several files often arrive within a few frames of each other: draw once for all of them
let renderQ = 0;
function renderSoon() { if (renderQ) return; renderQ = requestAnimationFrame(() => { renderQ = 0; render(); }); }
let warmQ = false;
function warmIndexes() {
  if (warmQ || !nhiD) return; warmQ = true;
  whenIdle(() => { warmQ = false; if (nhiD) warm(); });
}
const whenIdle = (fn) => (window.requestIdleCallback ? requestIdleCallback(() => fn(), { timeout: 1500 }) : setTimeout(fn, 200));
function loadFda() {
  if (fdaP) return fdaP;
  fdaP = TW.fda().then((d) => { fdaD = d; rxNames(); licOptions(d); renderSoon(); warmThen(); })
    .catch((e) => { fdaP = null; RT.toast(String(e.message || e), 5000); });
  return fdaP;
}
// licences of codes no longer reimbursed, and those without an NHI code
let fdaAllP = null;
let fdaAtcD = null, fdaAtcP = null;
function loadFdaAtc() {
  if (!fdaAtcP) fdaAtcP = TW.fdaAtc().then((d) => { fdaAtcD = d.atc || {}; if (here()) warmThen(); }).catch(() => { fdaAtcP = null; });
  return fdaAtcP;
}
const licAtc = (f) => (fdaAtcD && f ? fdaAtcD[f[F.licence]] || '' : '');
function loadFdaAll() {
  loadFdaAtc();
  if (!fdaAllP) fdaAllP = Promise.all([TW.fdaAll(), loadFdaAtc()]).then(([d]) => {
    fdaD = d; licIndex = null; rxNames(); licOptions(d);
    if (open.size) { loadMore(); refreshShown(); } else if (!Q) renderSoon();
    warmThen();
  }).catch((e) => { fdaAllP = null; RT.toast(String(e.message || e), 5000); });
  return fdaAllP;
}
let leafP = null;
function loadLeaflets() {
  if (!leafP) leafP = TW.leaflets().then(() => refreshShown()).catch(() => { leafP = null; });
  return leafP;
}
function loadExtra() {
  if (extraP) return extraP;
  extraP = TW.extra().then((d) => { extraD = d; if (A().photo) render(); else refreshShown(); })
    .catch((e) => { extraP = null; RT.toast(String(e.message || e), 5000); });
  return extraP;
}

/* ---------- shortages and recalls ---------- */
let alertsD = null, alertsP = null, nShort = 0;
function loadAlerts() {
  if (!alertsP) alertsP = TW.alerts().then((d) => {
    alertsD = d; if (open.size || openLic.size) refreshShown();
    nShort = Object.keys(d.short).length;
    if (S.view === 'alerts') renderAlerts();
    return d;
  }).catch(() => { alertsP = null; });
  return alertsP;
}
// which licences are short and when each was last recalled: enough for the cards and the filters
let alertIdx = null, aidxP = null;
function loadAlertIdx() {
  if (!aidxP) aidxP = TW.alertIndex().then((d) => {
    alertIdx = d;
    if (!alertsD) nShort = d.short.size;
    if (open.size && !(A().short || A().recall)) refreshShown(); else render();
    return d;
  }).catch(() => { aidxP = null; });
  return aidxP;
}
const isShort = (f) => !!(alertIdx && f && alertIdx.short.has(f[F.licence]));
// the TFDA judged there is no alternative to this short drug
const noAlt = (f) => !!(alertIdx && f && alertIdx.noAlt && alertIdx.noAlt.has(f[F.licence]));
const SUP_ST = [['stop', '廠商停止供應', 'Supply ended'], ['late', '預計時間已過', 'Past its due date'], ['due', '有預計恢復時間', 'Has a due date'], ['none', '沒有說何時恢復', 'No date given']];
const supState = (text) => { const s = supplyOf(text); return s.stop ? 'stop' : !s.when ? 'none' : s.when < todayISO().slice(0, 7) ? 'late' : 'due'; };
const altLabel = (s) => (s && s[3] === 0 ? `<span class="alt no">${T('食藥署評估：無替代藥品', 'TFDA: no alternative')}</span>` : s && s[3] === 1 ? `<span class="alt">${T('食藥署評估：有替代藥品', 'TFDA: an alternative exists')}</span>` : '');
const lastRecall = (f) => (alertIdx && f ? alertIdx.recall.get(f[F.licence]) || null : null);
const shortOf = (f) => (alertsD && f ? alertsD.short[f[F.licence]] || null : null);
const recallsOf = (f) => (alertsD && f ? alertsD.recalls[f[F.licence]] || [] : []);
const yearsAgo = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return d.toISOString().slice(0, 10); };
const firstLine = (s) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > 90 ? t.slice(0, 88) + '…' : t; };
const GRADE = (g) => (g ? T(`第${'一二三'[g - 1]}級`, `Class ${g}`) : T('未分級', 'No class given'));
/* What a notice says about the supply itself: its first point only, the later ones are about other drugs. stop: supply is ended;
   when: the last month it may take to supply again (YYYY-MM), say: that date as the notice puts it */
const SUP_STOP = /(?:停止|不再|終止|暫?無法繼續)\s*(?:供應|供貨|生產|製造|輸入|進口|販售|銷售|上市)|停產|停售|切結不製造|退出(?:台灣|臺灣)?市場|註銷/;
const QUARTER = { 一: 1, 二: 2, 三: 3, 四: 4, 1: 1, 2: 2, 3: 3, 4: 4 }, supMemo = new Map();
const firstPoint = (s) => String(s || '').split(/\s2\s*[.、．]\s*(?!\d)/)[0].replace(/\s+/g, ' ');
function supplyOf(text) {
  const head = firstPoint(text), key = T('z', 'e') + head; if (supMemo.has(key)) return supMemo.get(key);
  const out = { stop: false, when: '', say: '' };
  for (const m of head.matchAll(/(?:預計|預估|預期|預定)[^。；，]{0,14}?(\d{3,4})\s*年\s*(?:第?\s*([一二三四1-4])\s*季|(\d{1,2})\s*月|(上半年|下半年|年?底|年?中|年?初))?([^。；，]{0,14})/g)) {
    if (!/恢復|可供應|到貨/.test(m[5]) || /停止/.test(m[5])) continue;
    const y = +m[1] < 1000 ? +m[1] + 1911 : +m[1], q = m[2] && QUARTER[m[2]], mo = q ? q * 3 : m[3] ? +m[3] : /上半|中/.test(m[4] || '') ? 6 : /初/.test(m[4] || '') ? 3 : 12;
    if (mo < 1 || mo > 12) continue;
    out.when = `${y}-${String(mo).padStart(2, '0')}`;
    out.say = q ? T(`${y} 年第 ${q} 季`, `Q${q} ${y}`) : m[3] ? T(`${y} 年 ${mo} 月`, `${y}-${String(mo).padStart(2, '0')}`) : T(`${y} 年${(m[4] || '').replace('年', '').replace('上半', '上半年').replace('下半', '下半年')}`, /上半/.test(m[4] || '') ? `the first half of ${y}` : /下半/.test(m[4] || '') ? `the second half of ${y}` : String(y));
  }
  out.stop = !out.when && SUP_STOP.test(head);
  supMemo.set(key, out); return out;
}
// the same in a few words, for a tag: supply ends, back by a month, or that month has gone by
function supplyTag(text) {
  const s = supplyOf(text);
  if (s.stop) return `<span class="tag off">${T('廠商停止供應', 'Supply ended')}</span>`;
  if (!s.when) return '';
  return s.when < todayISO().slice(0, 7) ? `<span class="tag late">${T(`原預計 ${s.say}恢復，已過`, `was due back ${s.say}, now past`)}</span>` : `<span class="tag due">${T(`預計 ${s.say}恢復`, `due back ${s.say}`)}</span>`;
}
/* Why a drug is no longer on the shortage list. The list just drops it: supply may be back, or the maker may have given up. "Back" is said
   only when the TFDA has a recovery notice as new as that; ended supply when its last notice, or its licence, says so; else neither. */
function leftHow(l, w) {
  const last = (w.left || {})[l] || null, b = alertsD && alertsD.recovered[l], f = fdaD ? licIdx().byNo.get(l) : null;
  if (b && (last ? b[0] > last[0] : b[0] >= addDays(w.from, -30))) return { k: 'back', s: b };
  if ((last && supplyOf(last[2]).stop) || (f && f[F.status])) return { k: 'stop', s: last };
  return { k: 'gone', s: last };
}
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const LEFT = {
  back: () => ['ok', T('恢復供應', 'Supplied'), T('食藥署公告已恢復供應', 'The TFDA says supply is back')],
  stop: () => ['off', T('停止供應', 'Supply ended'), T('已不在缺藥清單上，因為廠商不再供應', 'Off the shortage list because the maker no longer supplies it')],
  gone: () => ['', T('離開缺藥清單', 'Off the list'), T('已不在食藥署缺藥清單上，但沒有公告是否恢復供應', 'No longer on the TFDA shortage list; no notice says whether supply is back')],
};
function alertTags(f) {
  const rc = lastRecall(f);
  return (isShort(f) ? (noAlt(f) ? `<span class="tag noalt">${T('缺藥・無替代', 'Short, no alternative')}</span>` : `<span class="tag short">${T('缺藥中', 'Short supply')}</span>`) : '') + (rc && rc[0] >= yearsAgo(2) ? `<span class="tag recall">${T('近兩年回收', 'Recalled')} ${esc(rc[0].slice(0, 7))}</span>` : '');
}
// every recall of a licence, the latest first. One of the last two years stands above the pages too
const recallText = (f) => recallsOf(f).map((x) => `<p class="rc-p"><b>${esc(x[0])} · ${GRADE(x[1])}</b>\n${T('批號', 'Batches')}：${esc(x[2] || '—')}\n${T('原因', 'Reason')}：${esc(x[3])}\n<small>${esc(x[4])}</small></p>`).join('');
function alertBanners(f) {
  if (!f || !alertsD) return '';
  const s = shortOf(f), rc = recallsOf(f), back = alertsD.recovered[f[F.licence]];
  let h = '';
  if (s) h += `<details class="banner short${s[3] === 0 ? ' noalt' : ''}"><summary><b>${T('缺藥中', 'In short supply')}</b>${supplyTag(s[2])}${s[3] === 0 ? `<span class="alt no">${T('沒有替代藥品', 'no alternative')}</span>` : ''}<span>${T('公告 ', 'notice ')}${esc(s[0])}</span></summary>${altLabel(s) ? `<p>${altLabel(s)}</p>` : ''}<p>${esc(s[2])}</p></details>`;
  else if (back) h += `<div class="banner ok"><b>${T('已恢復供應', 'Back in supply')}</b><span>${esc(back[0])} · ${esc(firstLine(back[2]))}</span></div>`;
  if (rc.length && rc[0][0] >= yearsAgo(2)) h += `<details class="banner recall"><summary><b>${T(`回收紀錄 ${rc.length} 次`, `${rc.length} recall${rc.length > 1 ? 's' : ''}`)}</b><span>${T('最近 ', 'latest ')}${esc(rc[0][0].slice(0, 7))}</span></summary>${recallText(f)}</details>`;
  return h;
}
/* ---------- a drug in short supply: what else there is ----------
   The reimbursed items of the same price group (same ingredients, strength and kind of form), else of the same ATC code, that no shortage
   notice names; one per licence, the most claimed first. Only what the lists say: whether one may stand in for another is for the doctor
   or pharmacist to judge, and no notice does not mean it is in stock. */
const licNorm = (s) => { const m = /(衛[署部][\u4e00-\u9fff]*?字)第\s*0*(\d+)\s*號/.exec(s); return m ? m[1] + m[2] : ''; };
let normIx = null;
// the licences a notice names as an alternative, in its own order: rows of the licence file
function namedAlts(f) {
  const s = shortOf(f); if (!s || !fdaD) return [];
  if (!normIx || normIx.n !== fdaD.rows.length) normIx = { n: fdaD.rows.length, m: new Map(fdaD.rows.map((x) => [licNorm(x[F.licence]), x])) };
  const own = licNorm(f[F.licence]), out = [];
  (String(s[2]).match(/衛[署部][\u4e00-\u9fff]*?字第\s*\d+\s*號/g) || []).forEach((t) => { const k = licNorm(t), g = k !== own && normIx.m.get(k); if (g && !out.includes(g)) out.push(g); });
  return out;
}
let kinIx = null;
function kinIdx() {
  if (kinIx && kinIx.n === nhiD.rows.length && kinIx.f === (fdaD ? fdaD.rows.length : 0)) return kinIx;
  const group = new Map(), atc = new Map(), add = (m, k, r) => { if (!k) return; const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); };
  nhiD.rows.forEach((r) => { if (r[N.price] > 0) { add(group, r[N.group], r); if (String(r[N.atc]).length >= 7) add(atc, r[N.atc], r); } });
  return (kinIx = { n: nhiD.rows.length, f: fdaD ? fdaD.rows.length : 0, group, atc });
}
function kinOf(f, r, skip) {
  if (!r) { const rs = licIdx().codes.get(f[F.licence]) || []; r = rs.find((x) => x[N.price] > 0) || rs[0] || null; }
  const K = kinIdx(), own = f ? f[F.licence] : '', yr = usageD ? usageD.years.reduce((a, y, i) => (y.partial ? a : i), -1) : -1;
  const used = (x) => (yr >= 0 && ((usageD.q[x[N.code]] || [])[yr] || [])[0]) || 0;
  const pick = (rows) => {
    const by = new Map();
    (rows || []).forEach((x) => { const g = licOf(x), l = g ? g[F.licence] : x[N.code]; if (l === own || isShort(g) || (skip && skip.has(l))) return; const h = by.get(l); if (!h) by.set(l, { r: x, n: used(x) }); else { h.n += used(x); if (used(x) > used(h.r)) h.r = x; } });
    return [...by.values()].sort((a, b) => b.n - a.n).map((x) => x.r);
  };
  let rows = r ? pick(K.group.get(r[N.group])) : []; if (rows.length) return { by: 'group', key: r[N.group], rows };
  const a = (r && r[N.atc]) || (f ? licAtc(f) : ''), form = r ? r[N.form] : f ? f[F.form] : '';
  rows = pick(K.atc.get(a)); return { by: 'atc', key: a, rows: [...rows.filter((x) => x[N.form] === form), ...rows.filter((x) => x[N.form] !== form)] };
}
const kinList = (k, n) => `<ul class="same">${k.rows.slice(0, n).map((x) => `<li><button type="button" data-go="${esc(x[N.code])}"><span class="sn">${nmHTML(x[N.zh], x[N.en], esc)}</span><span class="sp">$${fmtP(x[N.price])}</span><span class="sm">${esc([sizeOf(x) || x[N.strength], x[N.form], x[N.code]].filter(Boolean).join(' · '))}</span></button></li>`).join('')}</ul>`;
// the ones named in the notice: with their price when the NHI pays for them, the others in one line
function altsHTML(f) {
  const all = namedAlts(f); if (!all.length) return { html: '', has: null };
  const paid = [], other = [];
  all.forEach((g) => { const rs = (licIdx().codes.get(g[F.licence]) || []).filter((x) => x[N.price] > 0).sort((a, b) => a[N.price] - b[N.price]); if (rs.length) paid.push([g, rs[0]]); else other.push(g); });
  const li = ([g, x]) => `<li><button type="button" data-go="${esc(x[N.code])}"><span class="sn">${nmHTML(x[N.zh], x[N.en], esc)}${isShort(g) ? ` <span class="tag short">${T('也缺藥', 'Also short')}</span>` : ''}</span><span class="sp">$${fmtP(x[N.price])}</span><span class="sm">${esc([ingTidy(x[N.ingredient]), x[N.form], x[N.code]].filter(Boolean).join(' · '))}</span></button></li>`;
  return { has: new Set(paid.map(([g]) => g[F.licence])), html: `<h3>${T('食藥署公告提到的替代藥', 'Alternatives the TFDA notice names')} <small>${T(`${all.length} 種`, String(all.length))}</small></h3>${paid.length ? `<ul class="same">${paid.slice(0, 6).map(li).join('')}</ul>` : ''}${paid.length > 6 ? `<details class="kd2"><summary>${T(`再看 ${paid.length - 6} 種`, `${paid.length - 6} more`)}</summary><ul class="same">${paid.slice(6).map(li).join('')}</ul></details>` : ''}${other.length ? `<p>${T(`沒有健保價的：`, 'Without an NHI price: ')}${other.slice(0, 6).map((g) => `${esc(nmF(g))}${g[F.status] ? T('（許可證已註銷）', ' (licence cancelled)') : ''}`).join(T('、', ', '))}${other.length > 6 ? T(` 等 ${other.length} 種`, ` and ${other.length - 6} more`) : ''}</p>` : ''}` };
}
const KIN_NOTE = () => T('沒有缺藥公告，不代表現在一定有貨；能不能換，由醫師或藥師判斷。', 'No shortage notice does not mean it is in stock; whether it can stand in is for the doctor or pharmacist to judge.');
function kinHTML(f, r) {
  if (!isShort(f) || !nhiD) return '';
  if (!usageD && !usageP) loadUsage().then(refreshShown).catch(() => {});
  const named = altsHTML(f), k = kinOf(f, r, named.has), n = k.rows.length;
  if (!n && named.html) return `<section class="kin">${named.html}<p>${KIN_NOTE()}</p></section>`;
  if (!n) return `<section class="kin"><p>${T('健保給付的同成分藥品中，沒有其他品項，或都在缺藥。', 'Nothing else with this ingredient is reimbursed, or all of it is short.')}</p></section>`;
  return `<section class="kin">${named.html}<h3>${k.by === 'group' ? T('同分組、沒有缺藥公告的', 'Same price group, no shortage notice') : T(`同成分、沒有缺藥公告的（ATC ${esc(k.key)}）`, `Same ATC (${esc(k.key)}), no shortage notice`)} <small>${T(`${n} 種`, `${n}`)}</small></h3>
    ${k.by === 'atc' ? `<p>${T('同分組沒有其他可用的；以下含量或劑型可能不同。', 'Nothing left in the same price group; strength or form may differ.')}</p>` : ''}${kinList(k, 5)}
    ${n > 5 ? `<button type="button" class="small" ${k.by === 'group' ? `data-chipgroup="${esc(k.key)}"` : `data-chipatc="${esc(k.key)}"`}>${k.by === 'group' ? T('看同分組全部', 'See the whole group') : T(`看 ATC ${esc(k.key)} 全部`, `See all of ATC ${esc(k.key)}`)}</button>` : ''}<p>${KIN_NOTE()}</p></section>`;
}
// licence number → its row, and → the NHI codes that point to it
let licIndex = null;
function licIdx() {
  if (licIndex && licIndex.n === nhiD.rows.length && licIndex.f === (fdaD ? fdaD.rows.length : 0)) return licIndex;
  const byNo = new Map(fdaD ? fdaD.rows.map((f) => [f[F.licence], f]) : []), codes = new Map();
  if (fdaD) nhiD.rows.forEach((r) => { const f = licOf(r); if (f) { const a = codes.get(f[F.licence]) || []; a.push(r); codes.set(f[F.licence], a); } });
  licIndex = { n: nhiD.rows.length, f: fdaD ? fdaD.rows.length : 0, byNo, codes };
  return licIndex;
}
// the reimbursed codes; the delisted ones only when there is nothing else
const codeBtns = (licence) => { const a = licIdx().codes.get(licence) || [], paid = a.filter((r) => r[N.price] > 0), rs = (paid.length ? paid : a).slice(0, 8); return rs.length ? `<span class="codes">${rs.map((r) => `<button type="button" data-go="${esc(r[N.code])}" title="${esc(nmS(r))}">${esc(r[N.code])}${sizeOf(r) ? ' ' + esc(sizeOf(r)) : ''}${r[N.price] > 0 ? ' $' + fmtP(r[N.price]) : ''}</button>`).join('')}</span>` : ''; };

/* ---------- NHI usage ---------- */
let usageD = null, usageP = null;
function loadUsage() { if (!usageP) usageP = TW.usage().then((d) => { usageD = d; if (open.size) setTimeout(refreshShown); return d; }).catch((e) => { usageP = null; throw e; }); return usageP; }
const fmtN = (n) => (RT.lang === 'en'
  ? (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? (n / 1e3).toFixed(0) + 'k' : n.toLocaleString())
  : (n >= 1e8 ? +(n / 1e8).toFixed(2) + ' 億' : n >= 1e6 ? Math.round(n / 1e4).toLocaleString() + ' 萬' : n >= 1e4 ? +(n / 1e4).toFixed(1) + ' 萬' : n.toLocaleString()));
async function drawUsage(box, r) {
  if (!box) return;
  const none = (t, say) => { box.innerHTML = bx(USE_T(), `<p class="hint">${t}</p>`, say); };
  try { await Promise.all([loadUsage(), loadAll()]); } catch (e) { none(T('無法取得用量資料。', 'Could not load the usage data.')); return; }
  const ys = usageD.years, mine = usageD.q[r[N.code]];
  if (!ys.length) { none(T('還沒有用量資料。', 'No usage data yet.')); return; }
  const span = `${ys[0].year}–${ys[ys.length - 1].year}`;
  if (!mine || !mine.some((x) => x && x[0])) { none(T('這個健保代號在這幾年沒有申報紀錄。', 'This NHI code has no claims in these years.'), T(`${mnum(span)} 年沒有申報用量`, `No claims in ${mnum(span)}`)); return; }
  // the same ATC code: this item's share of all claims for that ingredient
  const peers = r[N.atc] ? nhiD.rows.filter((x) => x[N.atc] === r[N.atc]).map((x) => usageD.q[x[N.code]]).filter(Boolean) : [];
  const atc = ys.map((_, i) => sumOf(peers.map((p) => (p[i] || [0])[0] || 0))), v = ys.map((_, i) => mine[i] || [0, 0]), li = ys.map((y, i) => (y.partial ? -1 : i)).filter((i) => i >= 0).pop() ?? ys.length - 1, sh = (i) => (atc[i] ? VZ.pct(v[i][0] / atc[i]) : '—');
  const say = atc[li] ? T(`${mnum(ys[li].year)} 年占同成分的 ${mnum(sh(li))}`, `${mnum(sh(li))} of the substance in ${mnum(ys[li].year)}`) : T(`${mnum(ys[li].year)} 年健保用了 ${mnum(fmtN(v[li][0]))}`, `${mnum(fmtN(v[li][0]))} claimed in ${mnum(ys[li].year)}`);
  box.innerHTML = bx(USE_T(), VZ.hold({ fold: 'use', name: USE_T(), legend: [{ name: T('男性', 'Men'), cls: 'c4' }, { name: T('女性', 'Women'), cls: 'c2' }], label: ys.map((y, i) => `${y.year} ${v[i][0].toLocaleString()}`).join(T('，', ', ')),
    pic: VZ.bars({ xs: ys.map(yearLab), parts: v.map(([t, m]) => [m, Math.max(0, t - m)]), keys: ['c4', 'c2'], soft: ys.map((y) => y.partial), fmt: (n) => fmtN(Math.round(n)), tips: ys.map((y, i) => `${yearLab(y)}<br>${v[i][0].toLocaleString()}<br>${T('男性', 'Men')} ${v[i][0] ? VZ.pct(v[i][1] / v[i][0], 0) : '—'}`) }),
    table: { cap: T('醫令量，依品項自己的單位（錠、支、瓶…）', 'Claims in the item’s own unit (tablet, vial, bottle…)'), head: [T('年', 'Year'), T('醫令量', 'Claims'), T('男性', 'Men'), T('女性', 'Women'), ...(r[N.atc] ? [T('占同 ATC', 'Share of ATC')] : [])], on: li, rows: ys.map((y, i) => { const [t, m] = v[i]; return [mnum(yearLab(y)), t.toLocaleString(), t ? VZ.pct(m / t, 0) : '—', t ? VZ.pct(Math.max(0, t - m) / t, 0) : '—', ...(r[N.atc] ? [sh(i)] : [])]; }) },
    note: `${partNote(ys)}${T(`含包裹支付。占比是和所有 ${esc(r[N.atc])} 代號比，單位不同，只看大概。來源：健保署「健保藥品使用量」。`, ` Bundled payments included. The share is of every code with ATC ${esc(r[N.atc])}; units differ, so it is a rough guide. Source: NHIA drug usage data.`)}` }), say) + shareHTML(r);
}


/* ---------- A. the drug's life on one line ---------- */
const TL_KIND = {
  lic: ['許可證', 'Licence'], list: ['收載／恢復給付', 'Listed'], down: ['調降', 'Price cut'], up: ['調升', 'Price rise'],
  rule: ['給付規定修訂', 'Rule revised'], short: ['缺藥', 'Shortage'], back: ['恢復供應', 'Back in supply'], recall: ['回收', 'Recall'], safety: ['安全資訊', 'Safety notice'], off: ['取消給付／許可證註銷', 'Delisted / licence cancelled'],
};
// one mark: its shape says what happened, the warm colour is for what needs care
function tlShape(kind, x, y, w = 12) {
  const X1 = x.toFixed(1), Y1 = y.toFixed(1);
  if (kind === 'short') return `<rect class="e-short" x="${X1}" y="${y - 4}" width="${w.toFixed(1)}" height="8" rx="2"/>`;
  if (kind === 'rule') return `<path class="e-rule" d="M${X1} ${y - 6} l6 6 -6 6 -6 -6z"/>`;
  if (kind === 'recall') return `<rect class="e-recall" x="${(x - 4.5).toFixed(1)}" y="${y - 4.5}" width="9" height="9" rx="1"/>`;
  if (kind === 'down') return `<path class="e-down" d="M${(x - 5.5).toFixed(1)} ${y - 9} h11 l-5.5 8z"/>`;
  if (kind === 'up') return `<path class="e-up" d="M${(x - 5.5).toFixed(1)} ${y + 9} h11 l-5.5 -8z"/>`;
  if (kind === 'off') return `<path class="e-off" d="M${(x - 4).toFixed(1)} ${y - 4} l8 8 M${(x + 4).toFixed(1)} ${y - 4} l-8 8"/>`;
  return `<circle class="e-${kind}" cx="${X1}" cy="${Y1}" r="${kind === 'safety' || kind === 'back' ? 4 : 5}"/>`;
}
const tlKey = (kind) => { const dy = kind === 'down' ? 5 : kind === 'up' ? -5 : 0; return `<svg class="tl-k" viewBox="-8 -8 16 16" aria-hidden="true">${tlShape(kind, kind === 'short' ? -6 : 0, dy)}</svg>`; };
// price and events in one picture: the price as a step line with its changes marked on it,
// and a lane above for what does not move the price (licence, rules, shortages, recalls)
const TL_LANE = new Set(['lic', 'rule', 'short', 'back', 'recall', 'safety']);
async function drawTimeline(box, r) {
  if (!box) return;
  let h = [];
  try { [h] = await Promise.all([TW.hist(r[N.code]), loadAlerts(), loadSafety()]); } catch (e) { h = []; }
  if (!box.isConnected) return;
  const f = licOf(r), ev = [], today = new Date().toISOString().slice(0, 10);
  const add = (date, kind, label, end, p) => { const d = String(date || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today) ev.push({ date: d, kind, label, end, p }); };
  if (f) add(f[F.issued], 'lic', T('許可證核發', 'Licence issued') + ' · ' + f[F.licence]);
  // no recorded change: the current price since it took effect
  let pts = h.filter((x) => x.date);
  if (!pts.length && r[N.price] > 0) pts = [{ date: r[N.priceSince] || r[N.firstListed], price: r[N.price] }].filter((x) => x.date);
  add(r[N.firstListed], 'list', T('健保收載', 'NHI listing') + (pts[0] && pts[0].price > 0 ? ` · $${fmtP(pts[0].price)}` : ''), null, pts[0] && pts[0].price > 0 ? pts[0].price : null);
  pts.forEach((x, i) => {
    if (!i) return;
    const o = pts[i - 1].price, p = x.price;
    if (!(p > 0)) add(x.date, 'off', T('取消給付', 'Delisted'), null, o > 0 ? o : null);
    else if (!(o > 0)) add(x.date, 'list', T(`恢復給付 · $${fmtP(p)}`, `Relisted · $${fmtP(p)}`), null, p);
    else if (p !== o) add(x.date, p < o ? 'down' : 'up', `$${fmtP(o)} → $${fmtP(p)}（${p > o ? '+' : ''}${(((p - o) / o) * 100).toFixed(1)}%）`, null, p);
  });
  if (r[N.ruleChapters]) r[N.ruleChapters].split(',').filter(Boolean).forEach((c) => { const fl = ruleFile(r, c); if (fl) add(TW.ruleDate(fl), 'rule', T(`給付規定 ${c} 修訂`, `Rule ${c} revised`)); });
  if (f && f[F.status]) add(f[F.cancelDate], 'off', T('許可證', 'Licence ') + f[F.status]);
  if (f && alertsD) {
    const sh = alertsD.short[f[F.licence]], bk = alertsD.recovered[f[F.licence]];
    if (sh) add(sh[0], 'short', T('食藥署公告缺藥，至今未恢復', 'TFDA shortage notice, still short'), today);
    if (bk) add(bk[0], 'back', T('恢復供應', 'Back in supply'));
    (alertsD.recalls[f[F.licence]] || []).forEach((x) => add(x[0], 'recall', T('回收', 'Recall') + ' · ' + GRADE(x[1])));
  }
  safetyOf(r[N.ingredient], r[N.atc]).forEach((c) => add(c[0], 'safety', T('食藥署安全資訊', 'TFDA safety notice') + ' · ' + firstLine(c[1])));
  if (!ev.length) { box.innerHTML = ''; return; }
  ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // drawn at the box's own width, so marks and labels keep their size on a phone
  const W = Math.max(280, Math.round(box.clientWidth || 640)), Hh = 216, L = Math.max(50, VZ.wide('$' + fmtP(Math.max(0, ...pts.map((x) => x.price))), 12.5) + 14), R = 14, LANE = 14, P0 = 44, P1 = 174, AX = 186;
  const t = (d) => new Date(d).getTime();
  let x0 = Math.min(t(ev[0].date), pts.length ? t(pts[0].date) : Infinity), x1 = t(today);
  if (x1 - x0 < 3e10) x0 = x1 - 3e10;                 // at least about a year wide
  const X = (d) => L + ((t(d) - x0) / (x1 - x0)) * (W - L - R);
  const paid = pts.map((x) => x.price).filter((p) => p > 0);
  const pmax = paid.length ? Math.max(...paid) : 0, pmin = paid.length ? Math.min(...paid) : 0;
  const ylo = pmin === pmax ? pmin * 0.7 : Math.max(0, pmin - (pmax - pmin) * 0.18), yhi = pmin === pmax ? pmax * 1.3 || 1 : pmax + (pmax - pmin) * 0.12;
  const Y = (p) => (paid.length && p > 0 ? P1 - ((p - ylo) / (yhi - ylo)) * (P1 - P0) : (P0 + P1) / 2);
  const inLane = (e) => TL_LANE.has(e.kind) || e.p == null;
  ev.forEach((e, i) => { e.i = i; e.x = X(e.date); e.y = inLane(e) ? LANE : Y(e.p); });
  // the step line
  let line = '';
  pts.forEach((x, i) => {
    const xx = Math.max(L, X(x.date)).toFixed(1), yy = Y(x.price).toFixed(1);
    if (x.price > 0) line += i && pts[i - 1].price > 0 ? ` H${xx} V${yy}` : ` M${xx} ${yy}`;
  });
  if (pts.length && pts[pts.length - 1].price > 0) line += ` H${W - R}`;
  // marks that would sit on top of each other are drawn once, with how many there are
  const groups = [];
  [...ev.filter(inLane), ...ev.filter((e) => !inLane(e))].forEach((e) => {
    const g = e.kind === 'short' ? null : groups.find((q) => q.lane === inLane(e) && q.kind !== 'short' && Math.abs(q.x - e.x) < 9 && Math.abs(q.y - e.y) < 7);
    if (g) { g.n++; g.e = e; } else groups.push({ x: e.x, y: e.y, lane: inLane(e), kind: e.kind, e, n: 1 });
  });
  const shape = (e, x, y) => tlShape(e.kind, x, y, e.kind === 'short' ? Math.max(3, X(e.end) - x) : 0);
  const mark = (g) => {
    const e = g.e, hit = e.kind === 'short' ? `<rect class="hit" x="${g.x.toFixed(1)}" y="${g.y - 10}" width="${Math.max(16, X(e.end) - g.x).toFixed(1)}" height="20"/>` : `<circle class="hit" cx="${g.x.toFixed(1)}" cy="${(e.kind === 'down' ? g.y - 5 : e.kind === 'up' ? g.y + 5 : g.y).toFixed(1)}" r="11"/>`;
    const cnt = g.n > 1 ? `<circle class="cnt" cx="${(g.x + 8).toFixed(1)}" cy="${(g.y - 8).toFixed(1)}" r="6.5"/><text class="cnt-t" x="${(g.x + 8).toFixed(1)}" y="${(g.y - 5).toFixed(1)}" text-anchor="middle">${g.n}</text>` : '';
    return `<g class="ev" data-i="${e.i}" tabindex="0" role="button" aria-label="${esc(e.date + ' ' + e.label)}${g.n > 1 ? T(`，附近另有 ${g.n - 1} 件`, `, and ${g.n - 1} more nearby`) : ''}">${hit}${shape(e, g.x, g.y)}${cnt}</g>`;
  };
  const ya = new Date(x0).getFullYear(), yb = new Date(x1).getFullYear(), step = Math.max(1, Math.ceil((yb - ya) / Math.max(3, Math.floor((W - L) / 90))));
  const yrs = []; for (let y = Math.ceil(ya / step) * step; y <= yb; y += step) if (t(`${y}-01-01`) > x0) yrs.push(y);
  const guides = groups.filter((g) => g.lane).map((g) => `<line class="guide" x1="${g.x.toFixed(1)}" x2="${g.x.toFixed(1)}" y1="${LANE + 7}" y2="${AX}"/>`).join('');
  const kinds = Object.keys(TL_KIND).filter((k) => ev.some((e) => e.kind === k));
  const latest = ev.slice().reverse();
  const yl = paid.length ? (pmin === pmax ? [pmax] : [pmax, pmin]) : [];
  box.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${T(`價格與事件：${ev.length} 個事件，從 ${ev[0].date} 到今天${paid.length ? `，支付價 $${fmtP(pmin)}–$${fmtP(pmax)}` : ''}`, `Price and events: ${ev.length} events from ${ev[0].date} to today${paid.length ? `, price $${fmtP(pmin)}–$${fmtP(pmax)}` : ''}`)}">
      <text class="lane-l" x="${L - 8}" y="${LANE + 4}" text-anchor="end">${T('事件', 'Events')}</text>
      <line class="lane" x1="${L}" x2="${W - R}" y1="${LANE}" y2="${LANE}"/>
      ${yl.map((p) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(p).toFixed(1)}" y2="${Y(p).toFixed(1)}"/><text class="ylab" x="${L - 8}" y="${(Y(p) + 4).toFixed(1)}" text-anchor="end">$${fmtP(p)}</text>`).join('')}
      <line class="ax" x1="${L}" x2="${W - R}" y1="${AX}" y2="${AX}"/>
      ${yrs.map((y) => { const x = X(`${y}-01-01`).toFixed(1); return `<line class="ax" x1="${x}" x2="${x}" y1="${AX}" y2="${AX + 4}"/><text class="yr" x="${x}" y="${Hh - 6}" text-anchor="middle">${y}</text>`; }).join('')}
      ${guides}
      ${line ? `<path class="pl" pathLength="1" d="${line.trim()}"/>` : ''}
      ${groups.map(mark).join('')}
    </svg>
    <div class="legend">${kinds.map((k) => `<span>${tlKey(k)}${T(TL_KIND[k][0], TL_KIND[k][1])} <b>${ev.filter((e) => e.kind === k).length}</b></span>`).join('')}</div>
    <div class="vz">${VZ.fold(VZ.table({ cap: T(`${mnum(ev.length)} 個事件，最近的在前`, `${mnum(ev.length)} events, latest first`), head: [T('日期', 'Date'), T('事件', 'Event'), T('內容', 'Details')], cls: 'ev', rows: latest.map((e) => [mnum(esc(e.date)), T(...TL_KIND[e.kind]), esc(e.label).replace(/(\$[\d.,]+|[+−-]?[\d.]+%)/g, mnum)]) }), T(`${mnum(ev.length)} 個事件，最近的在前`, `${mnum(ev.length)} events, latest first`), 'tl')}</div>`;
  // the sentence over the chart: from the first price to the one now
  const first = pts.find((x) => x.price > 0), lastP = pts[pts.length - 1], nCh = pts.filter((x) => x.price > 0).filter((x, i, a) => i && x.price !== a[i - 1].price).length, head = box.closest('.tabp') && box.closest('.tabp').querySelector('[data-say="price"]');
  if (head && first) { const a = mnum('$' + fmtP(first.price)), y0 = mnum(first.date.slice(0, 4)), now = lastP.price > 0 ? lastP.price : 0, ch = now ? Math.round(((now - first.price) / first.price) * 100) : 0;
    head.innerHTML = !now ? T(`${mnum(esc(lastP.date))} 取消給付，之前是 ${mnum('$' + fmtP(r[N.lastPaidPrice] || first.price))}`, `Delisted on ${mnum(esc(lastP.date))}; it was ${mnum('$' + fmtP(r[N.lastPaidPrice] || first.price))}`) : !nCh ? T(`從 ${y0} 年到現在都是 ${a}`, `${a} ever since ${y0}`) : T(`從 ${y0} 年的 ${a} 到現在的 ${mnum('$' + fmtP(now))}${ch ? `，${ch < 0 ? '便宜' : '貴'}了 ${mnum(Math.abs(ch) + '%')}` : ''}，調過 ${mnum(nCh)} 次價`, `From ${a} in ${y0} to ${mnum('$' + fmtP(now))} now${ch ? `, ${mnum(Math.abs(ch) + '%')} ${ch < 0 ? 'less' : 'more'}` : ''}, over ${mnum(nCh)} change${nCh > 1 ? 's' : ''}`); }
  if (!box._ro) { box._ro = new ResizeObserver(() => { const w = Math.max(280, Math.round(box.clientWidth || 0)); if (box.clientWidth && w !== box._w) { box._w = w; drawTimeline(box, r); } }); box._ro.observe(box); } box._w = W;
  box._tl = { ev, today };
  box.onclick = (x) => { const g = x.target.closest('.ev'); if (g) { x.stopPropagation(); tlPop(box, g); } else if (x.target.closest('[data-tlx]')) tlClose(true); };
  box.onkeydown = (x) => { const g = x.target.closest('.ev'); if (g && (x.key === 'Enter' || x.key === ' ')) { x.preventDefault(); tlPop(box, g); } };
}
// the small note for one mark, and any others drawn on top of it
let tlOpen = null;
function tlClose(refocus) {
  if (!tlOpen) return;
  const { pop, g } = tlOpen; tlOpen = null;
  pop.remove(); g.classList.remove('on'); g.setAttribute('aria-expanded', 'false');
  if (refocus && g.isConnected) g.focus();
}
function tlPop(box, g) {
  const same = tlOpen && tlOpen.g === g;
  tlClose(false);
  if (same) return;
  const { ev, today } = box._tl, e = ev[+g.dataset.i];
  const near = ev.filter((o) => Math.abs(o.x - e.x) < 9 && Math.abs(o.y - e.y) < 7).sort((a, b) => (a.date < b.date ? -1 : 1));
  const span = (a) => {
    const d = Math.round((new Date(today) - new Date(a)) / 864e5);
    if (d < 365) return T(`${d} 天`, `${d} day${d === 1 ? '' : 's'}`);
    const y = (d / 365.25).toFixed(1);
    return T(`約 ${y} 年`, `about ${y} years`);
  };
  const pop = document.createElement('div');
  pop.className = 'tl-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', T('事件說明', 'Event details'));
  pop.innerHTML = `<button type="button" class="icon" data-tlx aria-label="${T('關閉', 'Close')}">×</button>` + near.map((o) => `<div class="it">
      <div class="k">${tlKey(o.kind)}<b>${T(...TL_KIND[o.kind])}</b><span class="d">${esc(o.date)}</span></div>
      <div>${esc(o.label)}</div>
      <div class="d">${o.kind === 'short' ? T(`至今 ${span(o.date)}`, `${span(o.date)} so far`) : T(`${span(o.date)}前`, `${span(o.date)} ago`)}</div>
    </div>`).join('');
  box.appendChild(pop);
  // under the mark, kept inside the box
  const br = box.getBoundingClientRect(), mr = g.getBoundingClientRect(), pw = pop.offsetWidth;
  pop.style.left = Math.max(0, Math.min(br.width - pw, mr.left + mr.width / 2 - br.left - pw / 2)) + 'px';
  pop.style.top = (mr.bottom - br.top + 6) + 'px';
  g.classList.add('on'); g.setAttribute('aria-expanded', 'true');
  tlOpen = { pop, g };
}
document.addEventListener('click', (x) => { if (tlOpen && !x.target.closest('.tl-pop')) tlClose(false); });
document.addEventListener('keydown', (x) => { if (x.key === 'Escape' && tlOpen) tlClose(true); });

/* ---------- B. share of the same price group (same ingredient, strength and form) ---------- */
function shareHTML(r) {
  if (!r[N.group] || !usageD || !usageD.years.length) return '';
  const ys = usageD.years, me = r[N.code].slice(0, 8), prods = new Map();
  nhiD.rows.forEach((x) => {
    if (x[N.group] !== r[N.group]) return;
    const q = usageD.q[x[N.code]]; if (!q) return;
    const k = x[N.code].slice(0, 8);                 // the 00 and G0 packs of one product count together
    const p = prods.get(k) || { k, code: x[N.code], name: nmR(x), y: ys.map(() => 0) };
    if (x === r) p.code = r[N.code];
    q.forEach((v, i) => { p.y[i] += (v && v[0]) || 0; });
    prods.set(k, p);
  });
  const list = [...prods.values()].filter((p) => sumOf(p.y) > 0), tot = ys.map((_, i) => sumOf(list.map((p) => p.y[i])));
  if (list.length < 2) return '';
  const li = ys.map((y, i) => (!y.partial && tot[i] ? i : -1)).filter((i) => i >= 0).pop() ?? ys.length - 1, sh = (p, i) => (tot[i] ? p.y[i] / tot[i] : 0);
  list.sort((a, b) => sh(b, li) - sh(a, li) || sumOf(b.y) - sumOf(a.y));
  // this drug at the foot of each column in the darkest step, then the others by size, the rest together
  const mine = list.find((p) => p.k === me), top = list.filter((p) => p !== mine).slice(0, 5), rest = list.filter((p) => p !== mine && !top.includes(p));
  const segs = [...(mine ? [{ ...mine, cls: 'c5' }] : []), ...top.map((p, i) => ({ ...p, cls: i % 2 ? 'c2' : 'c3' })), ...(rest.length ? [{ name: T(`其他 ${rest.length} 項`, `${rest.length} others`), y: ys.map((_, i) => sumOf(rest.map((p) => p.y[i]))), cls: 'c0' }] : [])], at = mine ? list.indexOf(mine) : -1;
  return bx(T('同分組各品項的占比', 'Shares within the price group'), VZ.hold({ fold: 'share', name: T('同分組各品項的占比', 'Shares within the price group'), legend: [...(mine ? [{ name: T('這個藥', 'This drug'), cls: 'c5' }] : []), { name: T('用量前幾名', 'The largest others'), cls: 'c3' }, ...(rest.length ? [{ name: segs[segs.length - 1].name, cls: 'c0' }] : [])], label: T('同分組各品項每年的占比，數字在下面的表格', 'Yearly shares within the price group; the figures are in the table below'),
    pic: VZ.stack({ xs: ys.map(yearLab), v: ys.map((_, i) => segs.map((p) => sh(p, i))), keys: segs, on: li, soft: ys.map((y) => y.partial) }),
    table: { cap: T(`依 ${mnum(ys[li].year)} 年的用量排列`, `By claims in ${mnum(ys[li].year)}`), head: [T('品項', 'Item'), ...ys.map((y) => mnum(yearLab(y)))], on: at, rows: list.map((p) => [p === mine ? `${esc(p.name)} (${T('這個藥', 'this drug')})` : press('data-go', p.code, esc(p.name)), ...ys.map((_, i) => (p.y[i] ? VZ.pct(sh(p, i)) : '—'))]) },
    note: T('單位一致，占比可以直接比。00 與 G0 包裝合併計算。', 'One unit throughout, so the shares compare directly. The 00 and G0 packs of a product count together.') }), mine ? T(`${mnum(ys[li].year)} 年占 ${mnum(VZ.pct(sh(mine, li)))}，${mnum(list.length)} 個品項裡排第 ${mnum(at + 1)}`, `${mnum(VZ.pct(sh(mine, li)))} in ${mnum(ys[li].year)}, number ${mnum(at + 1)} of ${mnum(list.length)}`) : T('同分組各品項的用量', 'Claims within the price group'));
}

/* ---------- C. new shortages, recoveries or recalls per month ---------- */
function calHTML(dates, sel, tone, title) {
  const now = new Date(), cnt = {}, ks = [];
  dates.forEach((d) => { const m = String(d || '').slice(0, 7); if (m) cnt[m] = (cnt[m] || 0) + 1; });
  for (let i = 35; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); ks.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  const v = ks.map((k) => cnt[k] || 0), pick = String(sel || '').slice(0, 7);
  return VZ.hold({ id: 'al-m' + tone, title, sub: T('近三年；點一個月只看那個月', 'last three years; press a month to see only that month'), label: T(`近三年每月件數，共 ${sumOf(v)} 件`, `Per month over three years, ${sumOf(v)} in all`),
    pic: VZ.bars({ xs: ks.map((k) => k.slice(2).replace('-', '/')), v, cls: tone === 'ok' ? 'c3' : 'w4', on: ks.indexOf(pick), h: 180, labels: false, tips: ks.map((k, i) => `${k}<br>${T(`${v[i]} 件`, String(v[i]))}`), data: ks.map((k, i) => (v[i] ? `data-amonth="${k}"` : '')) }),
    table: { cap: T('每月件數，最近的在前', 'Per month, latest first'), head: [T('月份', 'Month'), T('件數', 'Number')], on: v[ks.indexOf(pick)] ? ks.slice().reverse().filter((k) => cnt[k]).indexOf(pick) : -1, rows: ks.slice().reverse().filter((k) => cnt[k]).map((k) => [press('data-amonth', k, mnum(k), sel === k), String(cnt[k])]) } });
}

/* ---------- D. an ATC class over the years ---------- */
function classPrefix(rows) {
  const norm = (p) => (p.length === 6 ? p.slice(0, 5) : p.length === 2 ? p.slice(0, 1) : p);
  const c = chips.find((x) => x.k === 'atc'); if (c && c.v.length >= 3) return norm(c.v);
  if (A().atc && A().atc.trim().length >= 3) return norm(A().atc.trim().toUpperCase());
  const a = rows.map((r) => r[N.atc]).filter(Boolean);
  if (a.length < 2 || a.length < rows.length * 0.9) return '';
  let p = a[0];
  for (const x of a) { while (p && !x.startsWith(p)) p = p.slice(0, -1); if (p.length < 4) return ''; }
  return norm(p);
}
const ctrCache = new Map();
async function drawClassTrend(det) {
  const p = det.dataset.ctr, box = det.querySelector('[data-ctrbox]');
  if (!box) return;
  if (ctrCache.has(p)) { box.innerHTML = ctrCache.get(p)(); return; }
  box.innerHTML = `<p class="hint" style="margin:0">${T('載入歷年資料…', 'Loading the history…')}</p>`;
  let H;
  try { [, H] = await Promise.all([loadAll(), TW.histAll(), loadUsage()]); } catch (e) { box.innerHTML = `<p class="hint" style="margin:0">${T('暫時無法取得歷年資料。', 'The history is not available right now.')}</p>`; return; }
  const rows = nhiD.rows.filter((r) => r[N.atc].startsWith(p));
  const Y = new Date().getFullYear(), today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const series = rows.map((r) => {
    const hs = H.hist[r[N.code]];
    if (hs) return hs.split(';').map((x) => { const [d, v] = x.split(':'); return [d, +v]; });
    const since = (r[N.firstListed] || r[N.priceSince] || '').replace(/-/g, '');
    return r[N.price] > 0 && since ? [[since, r[N.price]]] : [];
  });
  const at = (ser, d) => { let v = 0; for (const [t, pr] of ser) { if (t <= d) v = pr; else break; } return v; };
  let snap = [];
  for (let y = Y - 14; y <= Y; y++) {
    const d = y === Y ? today : `${y}0701`;
    const ps = series.map((ser) => at(ser, d)).filter((v) => v > 0).sort((a, b) => a - b);
    const m = ps.length ? (ps.length % 2 ? ps[(ps.length - 1) / 2] : (ps[ps.length / 2 - 1] + ps[ps.length / 2]) / 2) : 0;
    snap.push({ y, n: ps.length, med: m, q: null, part: false });
  }
  usageD.years.forEach((u, i) => { const sn = snap.find((x) => x.y === u.year); if (sn) { sn.q = rows.reduce((a, r) => { const v = (usageD.q[r[N.code]] || [])[i]; return a + ((v && v[0]) || 0); }, 0); sn.part = u.partial; } });
  while (snap.length > 2 && !snap[0].n) snap.shift();
  if (!snap.some((x) => x.n)) { box.innerHTML = `<p class="hint" style="margin:0">${T('這個類別沒有價格紀錄。', 'No price records for this class.')}</p>`; return; }
  const last = snap[snap.length - 1], lastQ = snap.filter((x) => x.q != null && !x.part).pop(), hasQ = snap.some((x) => x.q);
  const html = () => VZ.hold({ label: T(`ATC ${p} 各年的給付品項數、支付價中位數與醫令量`, `ATC ${p}: items paid, median price and claims by year`),
    pic: VZ.rows({ xs: snap.map((x) => x.y), soft: snap.map((x) => x.part), sets: [
      { name: T('給付品項數', 'Items paid'), v: snap.map((x) => x.n), last: last.n.toLocaleString(), tips: snap.map((x) => x.n.toLocaleString()) },
      { name: T('支付價中位數', 'Median price'), v: snap.map((x) => x.med), last: '$' + fmtP(last.med), line: true, tips: snap.map((x) => '$' + fmtP(x.med)) },
      ...(hasQ ? [{ name: T('醫令量', 'Claims'), v: snap.map((x) => x.q), last: lastQ ? fmtN(lastQ.q) : '—', tips: snap.map((x) => (x.q == null ? '' : fmtN(x.q))) }] : [])] }),
    table: { cap: T(`ATC ${esc(p)}，${mnum(rows.length)} 個健保代號（含已取消）`, `ATC ${esc(p)}, ${mnum(rows.length)} NHI codes, delisted ones included`), head: [T('年', 'Year'), T('品項', 'Items'), T('中位價', 'Median'), ...(hasQ ? [T('醫令量', 'Claims')] : [])], rows: snap.slice().reverse().map((x) => [mnum(x.y + (x.part ? '*' : '')), x.n.toLocaleString(), x.med ? '$' + fmtP(x.med) : '—', ...(hasQ ? [x.q == null ? '—' : x.q.toLocaleString()] : [])]) },
    note: T('品項數和中位價看每年 7 月 1 日（今年看今天）。含量和劑型混在一起，只看方向。* 只有部分月份。', 'Items and median prices are as of 1 July (today for this year). Strengths and forms are mixed, so read the direction only. * part of the year.') });
  ctrCache.set(p, html);
  if (det.isConnected) box.innerHTML = html();
}

/* ---------- views ---------- */
const VIEWS = ['search', 'changes', 'alerts', 'rules', 'pill', 'batch', 'card'];
const NEWS = ['changes', 'alerts', 'rules'];
function setView(v, quiet) {
  if (v === 'news') v = NEWS.includes(S.newsSub) ? S.newsSub : 'changes';
  if (!VIEWS.includes(v)) v = 'search';
  S.view = v; if (NEWS.includes(v)) S.newsSub = v; save();
  // a drug sheet left open on a phone locks the page; only the search view has one
  if (v !== 'search') document.body.classList.remove('sheet-open');
  const top = NEWS.includes(v) ? 'news' : v;
  $('views').querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === top)));
  // on a phone the row of views is wider than the screen: the chosen one is brought into sight
  const tabBar = $('views'), on = tabBar.querySelector('[aria-selected="true"]'); if (on) tabBar.scrollLeft = on.offsetLeft - (tabBar.clientWidth - on.offsetWidth) / 2;
  $('newsBar').hidden = !NEWS.includes(v);
  $('newsBar').querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === v)));
  $('vSearch').hidden = v !== 'search'; $('vChanges').hidden = v !== 'changes'; $('vAlerts').hidden = v !== 'alerts'; $('vRules').hidden = v !== 'rules'; $('vBatch').hidden = v !== 'batch'; $('vPill').hidden = v !== 'pill'; $('vCard').hidden = v !== 'card';
  if (v === 'changes') renderChanges(); else if (v === 'alerts') renderAlerts(); else if (v === 'rules') renderRulesView(); else if (v === 'batch') renderBatch(); else if (v === 'pill') renderPill(); else if (v === 'card') renderCard();
  if (!quiet) sync();
}
$('views').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) { leaveSheet(); setView(b.dataset.view); window.scrollTo({ top: 0 }); } });
$('newsBar').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
// help: the ? button or the ? key
$('btnHelp').onclick = () => $('helpDlg').showModal();
$('helpClose').onclick = () => $('helpDlg').close();
$('helpDlg').addEventListener('click', (e) => { if (e.target === $('helpDlg')) $('helpDlg').close(); });
document.addEventListener('keydown', (e) => { if (e.key === '?' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); $('helpDlg').showModal(); } });
// a drug named in any view opens in the search view
['vChanges', 'vAlerts', 'vRules', 'vBatch'].forEach((id) => $(id).addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]'); if (!g) return;
  setView('search', true); goCode(g.dataset.go);
}));
const loadingBox = (id) => { $(id).innerHTML = `<div class="loading">${T('載入中…', 'Loading…')}</div>`; };
const nameOf = (code) => { const r = nhiD.byCode.get(code); return r ? nmR(r) : code; };
const drugBtn = (code) => `<button type="button" data-go="${esc(code)}">${esc(nameOf(code))}</button>`;


/* batch lookup: a pasted list of codes, licence numbers, ATC codes or names, one result table */
const BATCH_MAX = 2000;
// NHI codes in a line of text: ten letters and digits, one or two letters first (AC57114100, and AC368201G0 for a foil pack)
const codesIn = (l) => [...l.matchAll(/(^|[^A-Za-z0-9])([A-Za-z][A-Za-z0-9]{9})(?![A-Za-z0-9])/g)].map((m) => ({ code: m[2].toUpperCase(), at: m.index + m[1].length })).filter((x) => x.code.replace(/\D/g, '').length >= 4);
// the Sig at the end of an entry, as a pharmacist would type it (1# BID PC x28). It starts at an amount with a unit, a frequency or a route;
// a bare number counts as the amount only right after a code, since after a name it is the strength (metformin 500 BID)
const SIG_N = /^(?:\d+(?:\.\d+)?|\d+[/⁄]\d+|\d*½)$/, SIG_NU = /^(?:\d+(?:\.\d+)?|\d+[/⁄]\d+|\d*½)(?:#|tabs?|caps?|packs?|ml|puffs?|gtts?|patch|amp|[顆粒錠包片噴滴支])$/i;
// a Chinese one starts at how often (早晚飯後各一顆, 每天三次, 睡前1顆)
const SIG_ZH = /^(?:每|隔|睡前|飯[前後]|[三3]餐|需要時|必要時|早|中午|晚|[一二兩三四1-4]\s*[天日週周])/;
function sigOf(text, afterCode) {
  const toks = String(text || '').replace(/[\t,，、]/g, ' ').trim().split(/\s+/).filter(Boolean), often = (t) => { const { p, bad } = mcParseSig(t || ''); return !bad.length && !!(p.fm || p.rt); };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], next = toks[i + 1] || '', n = SIG_N.test(t);
    if (!(SIG_NU.test(t) || (n && /^#|^(tabs?|caps?|packs?|ml|puffs?|gtts?)$/i.test(next)) || (n && afterCode && !i && (often(next) || /^[+&]$/.test(next))) || (/^[A-Za-z]/.test(t) && often(t)) || (/^(?:AC|PC|CC)\d*$/i.test(t) && often(next)) || ((i || afterCode) && SIG_ZH.test(t)))) continue;
    const s = toks.slice(i).join(' '), { p } = mcParseSig(s); if (p.fm || (SIG_ZH.test(t) && p.n) || (!/[\u4e00-\u9fff]/.test(t) && (p.un || p.rt))) return { sig: s, before: toks.slice(0, i).join(' ') };
  }
  return null;
}
// one line of a pasted list → its entries. A line with one code is one entry, whatever stands beside it (a name, a Sig, a quantity);
// with several codes, one entry per code; without any, it is split at commas and tabs, and a Sig or a lone number stays with what it follows
function batchLine(line) {
  const l = line.replace(/[\s　]+/g, (x) => (x.includes('\t') ? '\t' : ' ')).trim().replace(/^(?:[(（]?\d{1,3}(?:[.)）、．]\s*(?=\D)|\s+(?=[A-Za-z]{1,2}\d{6}))|[-•·●○▪*]\s*)/, '').trim();
  const tidy = (s) => s.replace(/\t/g, ' ').replace(/^[\s,，、]+|[\s,，、]+$/g, ''), cs = codesIn(l);
  if (cs.length === 1) return [{ s: tidy(l), code: cs[0].code, after: l.slice(cs[0].at + 10) }];
  if (cs.length) return cs.map((c, i) => { const s = tidy(l.slice(c.at, i + 1 < cs.length ? cs[i + 1].at : undefined)); return { s, code: c.code, after: s.slice(10) }; });
  const no = l.match(/[^\s,，、]*字第\s*[0-9A-Za-z]+\s*號?/g); if (no && no.length === 1) return [{ s: tidy(l), no: no[0] }];
  const out = [];
  l.split(/[\t,，、]+/).map((x) => x.trim()).filter(Boolean).forEach((x) => { const g = sigOf(x, true); if (out.length && (/^\d+(\.\d+)?$/.test(x) || (g && !g.before))) out[out.length - 1] += ' ' + x; else out.push(x); });
  return out.map((s) => ({ s }));
}
function batchItems(text) {
  const seen = new Set(), out = [];
  String(text || '').split(/[\n\r;；]+/).filter((l) => l.trim()).forEach((l) => batchLine(l).forEach((e) => { const k = TW.fold(e.s); if (k && !seen.has(k)) { seen.add(k); out.push(e); } }));
  return out.slice(0, BATCH_MAX);
}
// one entry → { kind, rows (NHI), lic (licence-only), sig, miss: the part to correct when nothing was found }
function batchMatch(e) {
  if (typeof e === 'string') { const c = codesIn(e); e = c.length === 1 ? { s: e, code: c[0].code, after: e.slice(c[0].at + 10) } : { s: e }; }
  const s = e.s, k = TW.fold(s).trim();
  if (e.code) {
    const r = nhiD.byCode.get(e.code), g = r && sigOf(e.after, true);
    return { kind: 'code', rows: r ? [r] : [], lic: [], ...(r ? {} : { miss: e.code }), ...(g ? { sig: g.sig } : {}) };
  }
  if (e.no || /字第/.test(s)) {
    const no = (e.no || s).trim(), f = licIdx().byNo.get(no), g = e.no ? sigOf(s.slice(s.indexOf(e.no) + e.no.length), true) : null;
    if (f) { const rs = licIdx().codes.get(f[F.licence]) || []; return { kind: 'licence', rows: rs, lic: rs.length ? [] : [f], ...(g ? { sig: g.sig } : {}) }; }
    return { kind: 'licence', rows: [], lic: [] };
  }
  if (ATC_RE.test(k)) { const rs = nhiD.rows.filter((r) => r[N.atc].toLowerCase().startsWith(k)); if (rs.length) return { kind: 'atc', rows: rs, lic: [] }; }
  // a name: the exact Chinese or English name first, else every item that has all its words
  // a bare number (metformin 500) has to stand in the name; elsewhere it would match any code or licence number
  const num = (t) => (/^\d+(\.\d+)?$/.test(t) ? new RegExp('(^|[^\\d.])' + t.replace('.', '\\.') + '(?![\\d.])') : null);
  const H = haystack(), byName = (q) => {
    const ts = TW.fold(q).split(/\s+/).filter(Boolean).map((t) => num(t) || t), has = (h, z, e) => ts.every((t) => (typeof t === 'string' ? hasWord(h, t) : t.test(z) || t.test(e))); q = TW.fold(q).trim(); if (!ts.length) return { rows: [], lic: [] };
    let rows = nhiD.rows.filter((r, i) => zF[i] === q || eF[i] === q), lic = [];
    if (!rows.length) rows = nhiD.rows.filter((r, i) => H[i] != null && has(H[i], zF[i], eF[i]));
    if (!rows.length) lic = (licOnly || []).filter((f, i) => has(licHay[i], TW.fold(f[F.zh]), TW.fold(f[F.en])));
    return { rows, lic };
  };
  const rx = (m, q) => ({ ...m, ...rxNarrow(q, m.rows) }), dosed = /[A-Za-z]{4,}.*\d/.test(s);
  const whole = byName(k); if (whole.rows.length || whole.lic.length) return { kind: 'name', ...(dosed ? rx(whole, k) : whole) };
  // a name with a Sig or a quantity after it, or with its number in the list before it
  const g = sigOf(s, false), name = (g ? g.before : s).trim(), bare = name.replace(/(?:\s+[x×*]?\s*\d+(?:\.\d+)?)+$/i, '').trim();
  const sig = g ? { sig: g.sig } : {};
  for (const q of new Set([name, bare, bare.replace(/^\d{1,3}\s+/, '')])) { if (!q || q === s) continue; const m = byName(q); if (m.rows.length || m.lic.length) return { kind: 'name', ...(dosed ? rx(m, q) : m), ...sig }; }
  return { kind: 'name', rows: [], lic: [], miss: bare || s, ...sig };
}
let batchRes = null;
const batchPaidFirst = (a, b) => (b[N.price] > 0) - (a[N.price] > 0) || (a[N.zh] || '').localeCompare(b[N.zh] || '', 'zh-Hant');
// three ways in: a pasted list, the dates of a prescription, or SQL over all of it
function batchMode(m) {
  S.bmode = m = ['date', 'sql'].includes(m) ? m : 'list'; save();
  $('vBatch').querySelectorAll('[data-bmode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.bmode === m)));
  $('bList').hidden = m !== 'list'; $('bDate').hidden = m !== 'date'; $('bSql').hidden = m !== 'sql';
  if (m === 'sql') renderSql($('bSql')); else if (m === 'date') renderDates($('bDate'));
}
async function renderBatch() {
  const box = $('vBatch');
  if (!box.querySelector('#bq')) {
    box.innerHTML = `<div class="subv" id="batchBar" role="tablist" aria-label="${T('查詢方式', 'How to look up')}"><button type="button" role="tab" data-bmode="list">${T('貼處方或清單', 'Paste a prescription or list')}</button><button type="button" role="tab" data-bmode="date">${T('領藥日', 'Refill dates')}</button><button type="button" role="tab" data-bmode="sql">${T('SQL 查詢', 'SQL')}</button></div><div id="bList"><div class="batch">
      <label for="bq" class="batch-l">${T('每行一個藥：藥名或成分加含量，也可以是健保代號、許可證字號、ATC 碼。後面可以接用法，加入用藥卡時會帶入', 'One drug per line: a name or an ingredient with its strength, or an NHI code, licence number or ATC code. A Sig may follow; it goes along to the medication card')}</label>
      <textarea id="bq" rows="7" spellcheck="false" placeholder="amlodipine 5mg 1# QD PC x28&#10;metformin 500mg 1# BID PC x28&#10;BC23743100 1# HS&#10;A009186100"></textarea>
      <div class="batch-acts"><button type="button" class="primary" id="bGo">${T('查詢', 'Look up')}</button><button type="button" id="bClear">${T('清除', 'Clear')}</button><span class="hint" id="bCount" style="margin:0"></span></div>
      <div id="bOut"></div></div></div><div id="bDate" hidden></div><div id="bSql" hidden></div>`;
    const ta = $('bq'); ta.value = S.bq || '';
    const cnt = () => { const n = batchItems(ta.value).length; $('bCount').textContent = n ? T(`${n} 項${n >= BATCH_MAX ? `（上限 ${BATCH_MAX}）` : ''}`, `${n} items${n >= BATCH_MAX ? ` (limit ${BATCH_MAX})` : ''}`) : ''; };
    ta.oninput = RT.debounce(() => { S.bq = ta.value.length < 60000 ? ta.value : ''; save(); cnt(); }, 300);
    ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runBatch(); } };
    $('bGo').onclick = runBatch;
    $('bClear').onclick = () => { ta.value = ''; S.bq = ''; save(); batchRes = null; $('bOut').innerHTML = ''; cnt(); ta.focus(); };
    cnt();
    box.querySelector('#batchBar').addEventListener('click', (e) => { const b = e.target.closest('[data-bmode]'); if (b) batchMode(b.dataset.bmode); });
    batchMode(S.bmode);
  }
  if (batchRes) drawBatch();
}

/* ---------- questions over all of the drug data, in the browser (DuckDB-WASM, loaded only when this mode opens) ---------- */
const DUCK = 'https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.32.0/+esm';
// Every table and column: its name, the Chinese name (each table has a view under its Chinese name, so both work in SQL), what it holds, an example.
// Kinds: t text, c one of a few values, n number, d date, b yes or no. Marks: + shown at first, g worth counting by.
const SQ_T = [
  { id: 'nhi', zh: '健保藥品', row: ['一列是一個健保代號，已取消給付的也在內', 'One row per NHI code, delisted ones included'], sort: ['price_since', 1], by: 'class', cols: [
    ['code', '健保代號', 't+', '10 碼的健保藥品代號', 'The ten-character NHI code', 'AC57114100'],
    ['zh', '藥名', 't+', '中文藥名，數字統一成半形', 'Chinese product name, digits in half width', '安壓得穩錠5毫克'],
    ['en', '英文名', 't', '英文藥名', 'English product name', 'Amlodipine Tablets 5mg "CYH"'],
    ['ingredient', '成分', 't+g', '英文成分和含量，複方用 + 連起來', 'Ingredient and strength in English, + between those of a combination', 'AMLODIPINE (BESYLATE) 5 MG'],
    ['strength', '規格量', 't', '一支、一瓶或一條的量；錠劑和膠囊多半空白', 'Amount per vial, bottle or tube; mostly empty for tablets and capsules', '5 ML'],
    ['form', '劑型', 'cg', '錠劑、膠囊、注射劑、藥膏等', 'Tablet, capsule, injection, cream and so on', '膜衣錠'],
    ['class', '藥品分類', 'c+g', '研發廠（原廠）、學名藥或生物製劑', 'Originator, generic or biologic', '研發廠'],
    ['atc', 'ATC碼', 'tg', '藥理分類碼，前幾碼相同就是同一類', 'ATC code; the same first characters mean the same class', 'C08CA01'],
    ['atc1', '用途大類', 'cg', 'ATC 的第一碼和名稱', 'First character of the ATC code, with its name', () => sqAtc1('C08CA01')],
    ['price', '支付價', 'n+', '健保支付價，單位是元；已取消給付的是空白', 'NHI price in NT$; empty when delisted', '2.87'],
    ['price_since', '價格生效日', 'd', '現在這個價格從哪天開始；已取消給付的是取消那天', 'Start of the current price; for delisted items the day it ended', '2025-04-01'],
    ['first_listed', '首次收載日', 'dg', '第一次納入健保的日期', 'First day on the NHI list', '2012-07-01'],
    ['last_paid_price', '取消前支付價', 'n', '已取消給付的藥最後一次的價格', 'Last price of a delisted item', '8.8'],
    ['price_group', '分類分組', 'tg', '健保訂價時放在一起比的那一組', 'The group the NHIA prices together', 'AMLODIPINE , 一般錠劑膠囊劑 , 5.00 MG'],
    ['vendor', '藥商', 't+g', '向健保申請的藥商', 'The company listed with the NHI', '中化裕民健康事業股份有限公司'],
    ['maker', '製造廠', 'tg', '實際製造的工廠', 'The factory that makes it', '中國化學製藥股份有限公司新豐工廠'],
    ['country', '製造國', 'cg', '製造廠所在的國家', 'Country of the factory', () => countryName('TW'), 'country_name'],
    ['rule_chapters', '給付規定章節', 't', '有給付規定的藥才有，多章用逗號分開', 'Chapters of the reimbursement rules, comma between several', '2.1.4.3.'],
    ['licence', '許可證字號', 't', '食藥署許可證，可和「許可證」對照', 'TFDA licence number; links to the lic table', '衛署藥製字第057114號'],
    ['single', '單複方', 'cg', '單方是一個成分，複方是兩個以上', '單方 is one ingredient, 複方 a combination', '單方'],
    ['paid', '給付中', 'bg', '現在健保有沒有給付', 'Reimbursed now or not', true],
    ['claims', '最近一年醫令量', 'n', '最近一個完整年度健保申報的數量，單位依品項（錠、支、瓶）', 'Quantity claimed in the latest full year, in the unit of the item', '29515000'],
    ['in_shortage', '缺藥中', 'bg', '食藥署是否公告缺藥中', 'Listed by the TFDA as in short supply', false],
  ] },
  { id: 'lic', zh: '許可證', row: ['一列是一張食藥署藥品許可證，沒有健保的藥也在內', 'One row per TFDA licence, drugs without NHI included'], sort: ['issued', 1], by: 'category', cols: [
    ['licence', '許可證字號', 't+', '許可證的完整字號', 'Full licence number', '衛部藥製字第061924號'],
    ['status', '許可證狀態', 'c+g', '有效、效期已過（有效日期已過、沒有註銷紀錄）、已註銷或已廢止', '有效 valid, 效期已過 past its date with no cancellation on record, 已註銷 cancelled, 已廢止 revoked', '有效'],
    ['zh', '藥名', 't+', '中文藥名，數字統一成半形', 'Chinese product name, digits in half width', '適糖穩膜衣錠100毫克'],
    ['en', '英文名', 't', '英文藥名', 'English product name', 'Sitawin F.C. Tablets 100 mg'],
    ['form', '劑型', 'cg', '錠劑、膠囊、注射劑、藥膏等', 'Tablet, capsule, injection, cream and so on', '膜衣錠'],
    ['category', '處方類別', 'cg', '處方藥、指示藥、成藥或原料', 'Prescription, pharmacy, general sale or raw material', '須由醫師處方使用'],
    ['controlled', '管制級別', 'cg', '管制藥品的級別，一般藥是空白', 'Controlled drug schedule; empty for others', '第四級管制藥品'],
    ['ingredients', '成分', 't+g', '英文成分，不含含量，複方用 ; 分開', 'Ingredients in English without strength, ; between several', 'Sitagliptin phosphate monohydrate'],
    ['applicant', '申請商', 't+g', '申請許可證的公司', 'The company holding the licence', '十全實業股份有限公司'],
    ['maker', '製造廠', 'tg', '實際製造的工廠', 'The factory that makes it', '十全實業股份有限公司'],
    ['country', '製造國', 'cg', '製造廠所在的國家', 'Country of the factory', () => countryName('TW'), 'country_name'],
    ['issued', '發證日', 'dg', '發證日期', 'Date of issue', '2025-01-20'],
    ['valid_until', '有效期限', 'd+g', '許可證到期日', 'Expiry date of the licence', '2030-01-20'],
    ['has_nhi', '有健保代號', 'bg', '有沒有對應的健保代號', 'Has an NHI code or not', true],
    ['atc', 'ATC碼', 'tg', '食藥署登記的 ATC 碼，不是每張都有', 'ATC code given by the TFDA, not on every licence', 'A10BH01'],
  ] },
  { id: 'usage', zh: '醫令量', row: ['一列是一個健保代號在某一年的申報數量', 'One row per NHI code and year'], sort: ['claims', 1], by: 'year', metric: ['sum', 'claims'], cols: [
    ['code', '健保代號', 't+', '可和「健保藥品」對照', 'Links to the nhi table', 'AC57114100'],
    ['zh', '藥名', 't+', '中文藥名', 'Chinese product name', '安壓得穩錠5毫克'],
    ['ingredient', '成分', 't+g', '英文成分和含量', 'Ingredient and strength in English', 'AMLODIPINE (BESYLATE) 5 MG'],
    ['atc', 'ATC碼', 'tg', '藥理分類碼', 'ATC code', 'C08CA01'],
    ['class', '藥品分類', 'cg', '研發廠（原廠）、學名藥或生物製劑', 'Originator, generic or biologic', '研發廠'],
    ['vendor', '藥商', 'tg', '向健保申請的藥商', 'The company listed with the NHI', '中化裕民健康事業股份有限公司'],
    ['year', '年度', 'c+g', '西元年', 'Calendar year', '2025'],
    ['partial', '未滿一年', 'b', '今年只有前幾個月的資料，這一欄就是「是」', 'Yes for the current year, which has only some months', false],
    ['claims', '醫令量', 'n+', '健保申報的數量，單位依品項（錠、支、瓶）', 'Quantity claimed, in the unit of the item', '29515000'],
    ['male', '男性醫令量', 'n', '其中用在男性身上的數量', 'The part claimed for men', '14200000'],
  ] },
  { id: 'price_hist', zh: '價格歷程', row: ['一列是一個健保代號的一次調價', 'One row per price change of an NHI code'], sort: ['date', 1], by: 'date', cols: [
    ['code', '健保代號', 't+', '可和「健保藥品」對照', 'Links to the nhi table', 'AC57114100'],
    ['zh', '藥名', 't+', '中文藥名', 'Chinese product name', '安壓得穩錠5毫克'],
    ['ingredient', '成分', 'tg', '英文成分和含量', 'Ingredient and strength in English', 'AMLODIPINE (BESYLATE) 5 MG'],
    ['atc', 'ATC碼', 'tg', '藥理分類碼', 'ATC code', 'C08CA01'],
    ['date', '生效日', 'd+g', '新價格開始的日期', 'First day of the new price', '2025-04-01'],
    ['price', '支付價', 'n+', '新價格，單位是元；0 代表從這天起取消給付', 'The new price in NT$; 0 means delisted from that day', '2.87'],
    ['prev_price', '調整前價格', 'n+', '前一個價格；第一次收載時是空白', 'The price before; empty at first listing', '3.09'],
    ['change_pct', '漲跌幅', 'n+', '和前一個價格比，差百分之幾；降價是負的', 'Change from the price before, in per cent; cuts are negative', '-7.1'],
  ] },
  { id: 'shortage', zh: '缺藥', row: ['一列是一張目前缺藥的許可證', 'One row per licence in short supply now'], sort: ['date', 1], by: 'date', cols: [
    ['date', '公告日', 'd+g', '食藥署公告的日期', 'Date of the TFDA notice', '2026-11-02'],
    ['name', '藥名', 't+', '公告上的中英文藥名', 'Product name in the notice', '普力馬林陰道乳膏 / PREMARIN VAGINAL CREAM'],
    ['ingredient', '成分', 't+g', '英文成分', 'Ingredients in English', 'CONJUGATED ESTROGENS'],
    ['alternative', '有替代藥', 'bg', '食藥署認為有沒有可替代的藥', 'The TFDA judged an alternative to exist', true],
    ['status', '說明', 't+', '缺藥原因、預計恢復時間、替代藥', 'Cause, expected return and alternatives', '因生產問題，致國際性短缺…'],
    ['licence', '許可證字號', 't', '可和「許可證」「健保藥品」對照', 'Links to lic and nhi', '衛署藥輸字第019489號'],
  ] },
  { id: 'recall', zh: '回收', row: ['一列是一次藥品回收', 'One row per recall'], sort: ['date', 1], by: 'grade', cols: [
    ['date', '回收日', 'd+g', '公告回收的日期', 'Date of the recall', '2016-05-26'],
    ['name', '藥名', 't+', '回收的藥', 'The product recalled', '"大豐"癒尿寧膜衣錠100毫克'],
    ['holder', '藥商', 't+g', '負責回收的公司', 'The company recalling it', '大豐製藥股份有限公司'],
    ['ingredient', '成分', 'tg', '英文成分', 'Ingredients in English', 'Nitrofurantoin'],
    ['grade', '回收分級', 'c+g', '第一級最嚴重', 'Class 1 is the most serious', () => GRADE(2), 'grade_name'],
    ['reason', '原因', 't+', '回收原因', 'Why it was recalled', '未依GMP規定改包裝及儲存藥品'],
    ['batch', '批號', 't', '回收的批號', 'Batch numbers', '1087203、2087202'],
    ['licence', '許可證字號', 't', '可和「許可證」「健保藥品」對照', 'Links to lic and nhi', '衛署藥製字第026175號'],
  ] },
  { id: 'safety', zh: '安全資訊', row: ['一列是一則食藥署用藥安全資訊', 'One row per TFDA safety communication'], sort: ['date', 1], by: 'date', cols: [
    ['date', '日期', 'd+g', '發布日期', 'Date published', '2022-12-16'],
    ['ingredient', '成分', 't+', '英文成分', 'Ingredient in English', 'terlipressin'],
    ['reason', '原因', 't+', '為什麼要提醒', 'Why the warning was given', '歐洲醫藥管理局發布…'],
    ['advice', '建議', 't', '給醫療人員和病人的建議', 'Advice for professionals and patients', '…'],
  ] },
].map((t) => ({ ...t, cols: t.cols.map(([id, zh, k, mz, me, ex, src]) => ({ id, zh, k: k[0], on: k.includes('+'), g: k.includes('g'), mean: [mz, me], ex, src })) }));
const sqT = (id) => SQ_T.find((t) => t.id === id) || SQ_T[0], sqC = (t, id) => sqT(t).cols.find((c) => c.id === id);
const SQ_EN = { nhi: 'NHI drugs', lic: 'Licences', usage: 'Claims by year', price_hist: 'Price changes', shortage: 'Shortages', recall: 'Recalls', safety: 'Safety news', code: 'NHI code', zh: 'Chinese name', en: 'English name', atc: 'ATC code', atc1: 'Main use', strength: 'pack size', price: 'price (NT$)', price_since: 'price since', last_paid_price: 'last price', rule_chapters: 'rule chapters', licence: 'licence number', single: 'single or combination', paid: 'reimbursed', claims: 'claimed quantity', male: 'claimed for men', in_shortage: 'in shortage', has_nhi: 'has an NHI code', partial: 'part of a year', prev_price: 'price before', change_pct: 'change (%)', alternative: 'has an alternative', controlled: 'controlled schedule' };
// what a table or column is called on the screen, and in the SQL
const sqL = (x) => T(x.zh, (SQ_EN[x.id] || x.id.replace(/_/g, ' ')).replace(/^./, (c) => c.toUpperCase())), sqN = (x) => T(x.zh, x.id);
// the tables a query uses, in the order they appear
const sqRe = (t) => new RegExp(`(^|[^\\w\\u4e00-\\u9fff])(${t.id}|${t.zh})(?![\\w\\u4e00-\\u9fff])`, 'i');
const sqUsed = (q) => { const s = q.replace(/--[^\n]*/g, '').replace(/'[^']*'/g, "''"), from = [...s.matchAll(/\b(?:FROM|JOIN)\s+"?([\w\u4e00-\u9fff]+)/gi)].map((m) => m[1].toLowerCase()); return SQ_T.filter((t) => from.includes(t.id) || from.includes(t.zh)).sort((a, b) => s.search(sqRe(a)) - s.search(sqRe(b))); };
const sqEx = (c) => (typeof c.ex === 'function' ? c.ex() : typeof c.ex === 'boolean' ? (c.ex ? T('是', 'yes') : T('否', 'no')) : c.ex);
const sqAtc1 = (a) => (a && ATC1[a[0]] ? a[0] + ' ' + atc1Name(a[0]) : '');
const SQ_KIND = { t: ['文字', 'text'], c: ['選項', 'choice'], n: ['數字', 'number'], d: ['日期', 'date'], b: ['是／否', 'yes/no'] };
// the choices of a column: known ones first, all of them with their counts once the tables are there
const SQ_VAL = { class: CLS, single: ['單方', '複方'], status: ['有效', '效期已過', '已註銷', '已廢止'], controlled: ['第一級管制藥品', '第二級管制藥品', '第三級管制藥品', '第四級管制藥品'], category: Object.keys(CAT_EN), form: Object.keys(FORM_EN), atc1: () => Object.keys(ATC1).map(sqAtc1), country: () => ['TW', 'IN', 'JP', 'DE', 'US', 'IT', 'CN', 'CH', 'FR', 'GB'].map((c) => T(countryName(c), c)), grade: () => [1, 2, 3, 0].map((g) => T(GRADE(g), String(g))), year: () => (usageD ? usageD.years.map((y) => String(y.year)) : []) };
const sqVals = {};
const sqValues = (t, c) => sqVals[t + '.' + c.id] || (typeof SQ_VAL[c.id] === 'function' ? SQ_VAL[c.id]() : SQ_VAL[c.id] || []).map((v) => [v, 0]);
const sqVL = (v) => { const e = RT.lang === 'en' && (CLS_EN[v] || CAT_EN[v] || FORM_EN[v]); return e ? `${v} (${e})` : v; };

const SQ_OPS = {
  t: [['has', '包含', 'contains'], ['starts', '開頭是', 'starts with'], ['is', '等於', 'is'], ['not', '不包含', 'does not contain'], ['filled', '有資料', 'is filled in'], ['blank', '是空白', 'is empty']],
  c: [['is', '是', 'is'], ['isnt', '不是', 'is not'], ['filled', '有資料', 'is filled in'], ['blank', '是空白', 'is empty']],
  n: [['ge', '至少', 'at least'], ['le', '最多', 'at most'], ['is', '等於', 'equals'], ['filled', '有資料', 'is filled in'], ['blank', '是空白', 'is empty']],
  d: [['ge', '這天以後', 'on or after'], ['le', '這天以前', 'on or before'], ['filled', '有資料', 'is filled in'], ['blank', '是空白', 'is empty']],
  b: [['yes', '是', 'yes'], ['no', '否', 'no']],
};
const SQ_FN = [['n', '只算筆數', 'count only'], ['sum', '合計', 'total'], ['avg', '平均', 'average'], ['median', '中位數', 'median'], ['min', '最低', 'lowest'], ['max', '最高', 'highest'], ['distinct', '有幾種', 'how many different']];
const sqDay = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// everyday questions: each fills in the form (or, for the last two, the SQL), so it can be changed from there
const SQ_ASK = [
  ['某個成分有哪些藥、多少錢', 'Items and prices of an ingredient', () => ({ t: 'nhi', cols: ['code', 'zh', 'ingredient', 'class', 'price', 'vendor'], conds: [['ingredient', 'has', 'metformin'], ['paid', 'yes']], sort: ['price', 0] })],
  ['健保用量最大的 20 個藥', 'The 20 most claimed drugs', () => ({ t: 'nhi', cols: ['code', 'zh', 'ingredient', 'claims', 'price'], conds: [], sort: ['claims', 1], limit: 20 })],
  ['某個成分每年用多少', 'Yearly use of an ingredient', () => ({ t: 'usage', m: 'count', conds: [['ingredient', 'has', 'atorvastatin'], ['partial', 'no']], by: 'year', metric: ['sum', 'claims'], order: 'k' })],
  ['各類用途有幾個藥、中位價', 'Items and median price by use', () => ({ t: 'nhi', m: 'count', conds: [['paid', 'yes']], by: 'atc1', metric: ['median', 'price'], order: 'n' })],
  ['最多藥商在賣的成分', 'Ingredients with the most companies', () => ({ t: 'nhi', m: 'count', conds: [['paid', 'yes']], by: 'ingredient', metric: ['distinct', 'vendor'], order: 'm', limit: 20 })],
  ['近一年降價最多的藥', 'Largest price cuts in a year', () => ({ t: 'price_hist', cols: ['code', 'zh', 'date', 'prev_price', 'price', 'change_pct'], conds: [['date', 'ge', sqDay(-365)], ['change_pct', 'filled']], sort: ['change_pct', 0], limit: 20 })],
  ['現在缺哪些藥', 'What is in short supply', () => ({ t: 'shortage', conds: [], sort: ['date', 1] })],
  ['近一年的回收', 'Recalls in the past year', () => ({ t: 'recall', conds: [['date', 'ge', sqDay(-365)]], sort: ['date', 1] })],
  ['半年內到期的許可證', 'Licences ending within six months', () => ({ t: 'lic', cols: ['valid_until', 'zh', 'ingredients', 'applicant', 'has_nhi', 'licence'], conds: [['status', 'is', '有效'], ['valid_until', 'ge', sqDay(0)], ['valid_until', 'le', sqDay(183)]], sort: ['valid_until', 0] })],
  ['原廠比學名藥貴幾倍', 'Originator against the cheapest generic', () => T(`-- 同一個分類分組裡，原廠最低價和學名藥最低價相差幾倍
SELECT 分類分組,
       min(支付價) FILTER (WHERE 藥品分類 = '研發廠') AS 原廠最低價,
       min(支付價) FILTER (WHERE 藥品分類 <> '研發廠') AS 學名藥最低價,
       round(原廠最低價 / 學名藥最低價, 1) AS 幾倍
FROM 健保藥品
WHERE 給付中
GROUP BY 分類分組
HAVING 原廠最低價 > 0 AND 學名藥最低價 > 0
ORDER BY 幾倍 DESC
LIMIT 20;`, `-- the lowest originator price over the lowest generic price in each price group
SELECT price_group,
       min(price) FILTER (WHERE class = '研發廠') AS originator,
       min(price) FILTER (WHERE class <> '研發廠') AS cheapest_generic,
       round(originator / cheapest_generic, 1) AS ratio
FROM nhi
WHERE paid
GROUP BY price_group
HAVING originator > 0 AND cheapest_generic > 0
ORDER BY ratio DESC
LIMIT 20;`)],
  ['缺藥的健保代號和用量', 'Short drugs with their codes and use', () => T(`-- 兩張表用「許可證字號」對起來
SELECT 缺藥.公告日, 健保藥品.健保代號, 健保藥品.藥名, 健保藥品.最近一年醫令量
FROM 缺藥
JOIN 健保藥品 ON 健保藥品.許可證字號 = 缺藥.許可證字號
WHERE 健保藥品.給付中
ORDER BY 健保藥品.最近一年醫令量 DESC;`, `-- the two tables meet on the licence number
SELECT shortage.date, nhi.code, nhi.zh, nhi.claims
FROM shortage
JOIN nhi ON nhi.licence = shortage.licence
WHERE nhi.paid
ORDER BY nhi.claims DESC;`)],
];
const sqFresh = (t, over = {}) => { const d = sqT(t); return { t: d.id, m: 'list', cols: d.cols.filter((c) => c.on).map((c) => c.id), conds: [], sort: d.sort, limit: 100, by: d.by, metric: d.metric || ['n', ''], order: d.by === 'year' || d.by === 'date' ? 'k' : 'n', ...over }; };

/* the form as SQL */
const sqStr = (v) => "'" + String(v).replace(/'/g, "''") + "'";
const sqLike = (n, v, end, not) => { const e = /[%_\\]/.test(v), s = e ? v.replace(/[%_\\]/g, '\\$&') : v; return `${n} ${not ? 'NOT ' : ''}ILIKE ${sqStr((end ? '' : '%') + s + '%')}${e ? " ESCAPE '\\'" : ''}`; };
function sqWhere(b, [id, op, v]) {
  const c = sqC(b.t, id); if (!c) return ''; const n = sqN(c);
  if (op === 'yes') return n; if (op === 'no') return `NOT ${n}`;
  if (op === 'blank') return `${n} IS NULL`; if (op === 'filled') return `${n} IS NOT NULL`;
  v = String(v == null ? '' : v).trim(); if (!v) return '';
  if (c.k === 'n') { const x = Number(v.replace(/,/g, '')); return Number.isFinite(x) ? `${n} ${{ ge: '>=', le: '<=', is: '=' }[op]} ${x}` : ''; }
  if (c.k === 'd') return `${n} ${op === 'le' ? '<=' : '>='} DATE ${sqStr(v)}`;
  if (op === 'is') return c.id === 'year' ? `${n} = ${+v}` : `${n} = ${sqStr(v)}`;
  if (op === 'isnt') return `${n} IS DISTINCT FROM ${c.id === 'year' ? +v : sqStr(v)}`;
  if (op === 'starts') return sqLike(n, v, true);
  if (op === 'not') return sqLike(`coalesce(${n}, '')`, v, false, true);
  return v.split(/\s+/).map((w) => sqLike(n, w)).join(' AND ');
}
function sqBuild(b) {
  const t = sqT(b.t), w = b.conds.map((x) => sqWhere(b, x)).filter(Boolean), where = w.length ? `\nWHERE ${w.join('\n  AND ')}` : '', lim = b.limit ? `\nLIMIT ${b.limit}` : '';
  if (b.m !== 'count') {
    const cs = t.cols.filter((c) => b.cols.includes(c.id)), s = b.sort && sqC(b.t, b.sort[0]);
    return `SELECT ${cs.length ? cs.map(sqN).join(', ') : '*'}\nFROM ${sqN(t)}${where}${s ? `\nORDER BY ${sqN(s)}${b.sort[1] ? ' DESC' : ''}` : ''}${lim};`;
  }
  const g = sqC(b.t, b.by) || t.cols.find((c) => c.g), gd = g.k === 'd', key = gd ? T(g.zh.replace(/日期?$/, '') + '年', g.id + '_year') : sqN(g);
  const [fn, mc] = b.metric, c = fn !== 'n' && sqC(b.t, mc), cnt = T('筆數', 'items');
  const m = c && [{ sum: `sum(${sqN(c)})`, avg: `round(avg(${sqN(c)}), 2)`, median: `round(median(${sqN(c)}), 2)`, min: `min(${sqN(c)})`, max: `max(${sqN(c)})`, distinct: `count(DISTINCT ${sqN(c)})` }[fn], T({ sum: `${c.zh}合計`, avg: `平均${c.zh}`, median: `${c.zh}中位數`, min: `最低${c.zh}`, max: `最高${c.zh}`, distinct: `不同${c.zh}數` }[fn], { distinct: 'different_' }[fn] ? `different_${c.id}` : `${fn}_${c.id}`)];
  const ord = b.order === 'k' ? key : `${b.order === 'm' && m ? m[1] : cnt} DESC`;
  return `SELECT ${gd ? `year(${sqN(g)}) AS ${key}` : key}, count(*) AS ${cnt}${m ? `, ${m[0]} AS ${m[1]}` : ''}\nFROM ${sqN(t)}${where}\nGROUP BY ${key}\nORDER BY ${ord}${lim};`;
}

let duck = null, duckP = null;
const csvCell = (v) => (v == null || v === '' ? '' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '"' + String(v).replace(/"/g, '""') + '"');
const toCsv = (head, rows) => head.join(',') + '\n' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
// the engine, then every table; each step says what it is doing
function sqlEngine(status) {
  if (duckP) return duckP;
  duckP = (async () => {
    status(T('下載查詢引擎（第一次約需數 MB，之後會快取）…', 'Downloading the query engine (a few MB the first time, cached after)…'));
    const duckdb = await import(DUCK);
    const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
    const wurl = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' }));
    const db = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(duckdb.LogLevel.ERROR), new Worker(wurl));
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    URL.revokeObjectURL(wurl);
    status(T('載入健保與食藥署資料…', 'Loading the NHI and TFDA data…'));
    const [, , , , , , hd] = await Promise.all([loadAll(), loadFdaAll(), loadUsage().catch(() => null), loadAlerts(), loadSafety(), loadFdaAtc(), TW.histAll().catch(() => ({ hist: {} }))]);
    status(T('建立資料表…', 'Building the tables…'));
    const conn = await db.connect();
    // the kind of each column is given, not guessed: a table with few rows would otherwise get the wrong ones
    const put = async (name, cols, rows) => {
      const head = cols.map((c) => c.split(' ')[0]), types = cols.map((c) => `'${c.split(' ')[0]}': '${c.split(' ')[1] || 'VARCHAR'}'`).join(', ');
      await db.registerFileText(name + '.csv', toCsv(head, rows));
      await conn.query(`CREATE OR REPLACE TABLE ${name} AS SELECT * FROM read_csv('${name}.csv', header = true, auto_detect = false, delim = ',', quote = '"', escape = '"', new_line = '\\n', columns = {${types}})`);
      await db.dropFile(name + '.csv').catch(() => {});
    };
    const ys = usageD ? usageD.years : [], full = ys.reduce((a, y, i) => (!y.partial && (a < 0 || y.year > ys[a].year) ? i : a), -1), claims = (code) => { const a = usageD && usageD.q[code]; return a && full >= 0 && a[full] ? a[full][0] : null; };
    const short = (alertsD && alertsD.short) || {}, land = (c) => (c ? countryName(c) : '');
    await put('nhi', ['code', 'zh', 'en', 'ingredient', 'strength', 'form', 'class', 'atc', 'atc1', 'price DOUBLE', 'price_since DATE', 'first_listed DATE', 'last_paid_price DOUBLE', 'price_group', 'vendor', 'maker', 'country', 'country_name', 'rule_chapters', 'licence', 'single', 'paid BOOLEAN', 'claims BIGINT', 'in_shortage BOOLEAN'],
      nhiD.rows.map((r) => { const f = licOf(r), l = f ? f[F.licence] : '', c = f ? f[F.country] : ''; return [r[N.code], halfW(r[N.zh]), r[N.en], r[N.ingredient], r[N.strength], r[N.form], r[N.class], r[N.atc], sqAtc1(r[N.atc]), r[N.price] || null, r[N.priceSince] || null, r[N.firstListed] || null, r[N.lastPaidPrice] || null, r[N.group], r[N.vendor], r[N.maker], c, land(c), r[N.ruleChapters], l, r[N.single], r[N.price] > 0, claims(r[N.code]), !!short[l]]; }));
    const used = new Set(nhiD.rows.map((r) => r[N.licId]).filter(Boolean));
    await put('lic', ['licence', 'status', 'zh', 'en', 'form', 'category', 'controlled', 'ingredients', 'applicant', 'maker', 'country', 'country_name', 'issued DATE', 'valid_until DATE', 'has_nhi BOOLEAN', 'atc'],
      fdaD.rows.map((f) => [f[F.licence], licWord(f), halfW(f[F.zh]), f[F.en], f[F.form], f[F.category], f[F.controlled], f[F.ingredients], f[F.applicant], f[F.maker], f[F.country], land(f[F.country]), f[F.issued] || null, f[F.validUntil] || null, !!(f[F.licId] && used.has(f[F.licId])), licAtc(f)]));
    const ur = []; if (usageD) Object.entries(usageD.q).forEach(([code, a]) => a.forEach((x, i) => { if (x && ys[i]) ur.push([code, ys[i].year, !!ys[i].partial, x[0], x[1]]); }));
    await put('usage0', ['code', 'year INTEGER', 'partial BOOLEAN', 'claims BIGINT', 'male BIGINT'], ur);
    const hr = []; Object.entries((hd && hd.hist) || {}).forEach(([code, s]) => String(s).split(';').forEach((x) => { const [t, p] = x.split(':'); if (t) hr.push([code, `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`, +p]); }));
    await put('hist0', ['code', 'date DATE', 'price DOUBLE'], hr);
    await put('short0', ['licence', 'date DATE', 'name', 'alternative BOOLEAN', 'status'], Object.entries(short).map(([l, s]) => [l, s[0] || null, s[1], s[3] === 0 ? false : true, s[2]]));
    const rc = []; Object.entries((alertsD && alertsD.recalls) || {}).forEach(([l, a]) => a.forEach((x) => rc.push([l, x[0] || null, x[5], x[6], x[1], GRADE(x[1]), x[3], x[2]])));
    await put('recall0', ['licence', 'date DATE', 'name', 'holder', 'grade INTEGER', 'grade_name', 'reason', 'batch'], rc);
    await put('safety', ['date DATE', 'ingredient', 'reason', 'advice'], ((safetyD && safetyD.comms) || []).map((c) => [c[0] || null, c[1], c[3], c[5]]));
    // the name, ingredient and class of the drug stand in every table, so most questions need no join
    await conn.query(`CREATE OR REPLACE TABLE usage AS SELECT u.code, n.zh, n.ingredient, n.atc, n.class, n.vendor, u.year, u.partial, u.claims, u.male FROM usage0 u LEFT JOIN nhi n ON n.code = u.code`);
    await conn.query(`CREATE OR REPLACE TABLE price_hist AS SELECT h.code, n.zh, n.ingredient, n.atc, h.date, h.price, h.prev AS prev_price, CASE WHEN h.prev > 0 AND h.price > 0 THEN round((h.price - h.prev) / h.prev * 100, 1) END AS change_pct
      FROM (SELECT *, lag(price) OVER (PARTITION BY code ORDER BY date) AS prev FROM hist0) h LEFT JOIN nhi n ON n.code = h.code`);
    await conn.query(`CREATE OR REPLACE TABLE shortage AS SELECT s.date, s.name, l.ingredients AS ingredient, s.alternative, s.status, s.licence FROM short0 s LEFT JOIN lic l ON l.licence = s.licence`);
    await conn.query(`CREATE OR REPLACE TABLE recall AS SELECT r.date, coalesce(r.name, l.zh) AS name, coalesce(r.holder, l.applicant) AS holder, l.ingredients AS ingredient, r.grade, r.grade_name, r.reason, r.batch, r.licence FROM recall0 r LEFT JOIN lic l ON l.licence = r.licence`);
    for (const t of ['usage0', 'hist0', 'short0', 'recall0']) await conn.query(`DROP TABLE ${t}`);
    for (const t of SQ_T) await conn.query(`CREATE OR REPLACE VIEW ${t.zh} AS SELECT ${t.cols.map((c) => `${c.src || c.id} AS ${c.zh}`).join(', ')} FROM ${t.id}`);
    // how many rows each table has, and the choices of the columns that have a few
    for (const t of SQ_T) {
      t.n = Number((await conn.query(`SELECT count(*) AS n FROM ${t.id}`)).toArray()[0].n);
      for (const c of t.cols.filter((x) => x.k === 'c')) { const s = T(c.src || c.id, c.id); sqVals[t.id + '.' + c.id] = (await conn.query(`SELECT CAST(${s} AS VARCHAR) AS v, count(*) AS n FROM ${t.id} WHERE ${s} IS NOT NULL GROUP BY 1 ORDER BY ${c.id === 'atc1' || c.id === 'year' || c.id === 'grade' ? 'min(' + c.id + ')' : '2 DESC'}`)).toArray().map((r) => [r.v, Number(r.n)]); }
    }
    duck = { db, conn };
    return duck;
  })().catch((e) => { duckP = null; throw e; });
  return duckP;
}
// an Arrow value to something a table cell and a CSV can show
function sqlVal(v, type) {
  if (v == null) return '';
  const t = String(type);
  if (typeof v === 'bigint') return Number(v);
  if (/^Date/.test(t) && typeof v === 'number') return new Date(v).toISOString().slice(0, 10);
  if (/^Timestamp/.test(t) && typeof v === 'number') return new Date(v).toISOString().replace('T', ' ').slice(0, 19);
  if (/^Decimal/.test(t) && v && v.length) { let b = 0n; for (let i = v.length - 1; i >= 0; i--) b = (b << 32n) + BigInt(v[i] >>> 0); if (v[v.length - 1] >>> 31) b -= 1n << BigInt(32 * v.length); const sc = (type.scale || 0); return Number(b) / 10 ** sc; }
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}

/* what went wrong, in words, with a way to put it right */
function sqTrouble(msg, q) {
  const out = (t, p, fix = []) => ({ t, p, fix }), names = (s) => [...String(s || '').matchAll(/"([^"]+)"/g)].map((m) => m[1].split('.').pop());
  const inQ = sqUsed(q);
  let m = msg.match(/Referenced (?:column|table) "([^"]+)" not found|does not have a column named "([^"]+)"/);
  if (m) {
    const bad = m[1] || m[2];
    if (q.includes(`"${bad}"`)) return out(T(`「${bad}」是文字，要用單引號`, `"${bad}" is text and needs single quotes`), T('雙引號是欄位名稱用的。', 'Double quotes are for column names.'), [[`'${bad}'`, `"${bad}"`, `'${bad}'`]]);
    const own = inQ.flatMap((t) => t.cols), sim = own.filter((c) => bad.length > 1 && [c.id, c.zh].some((n) => n !== bad && (n.includes(bad.toLowerCase()) || bad.toLowerCase().includes(n))));
    const cand = [...new Set([...sim.map((c) => (/[\u4e00-\u9fff]/.test(bad) ? c.zh : c.id)), ...names((msg.match(/Candidate bindings:?([^\n]*)/i) || [])[1])])].filter((n) => n !== bad).slice(0, 4);
    const other = SQ_T.filter((t) => !inQ.includes(t) && t.cols.some((c) => c.id === bad || c.zh === bad));
    return out(T(`找不到欄位「${bad}」`, `No column called ${bad}`), other.length ? T(`這個欄位在「${other.map((t) => t.zh).join('」「')}」裡，你的查詢沒有用到那張表。`, `It is in ${other.map(sqN).join(', ')}, which the query does not use.`) : T('對照旁邊的欄位名稱，或改成下面其中一個：', 'Check the column list, or use one of these:'), cand.map((n) => [n, bad, n]));
  }
  if ((m = msg.match(/Table with name (\S+) does not exist/))) { const near = names((msg.match(/Did you mean([^\n]*)/) || [])[1]).slice(0, 1); return out(T(`沒有「${m[1]}」這張表`, `No table called ${m[1]}`), T(`可以查的表有：${SQ_T.map((t) => t.zh).join('、')}。`, `The tables are ${SQ_T.map((t) => t.id).join(', ')}.`), near.map((n) => [n, m[1], n])); }
  if ((m = msg.match(/column "([^"]+)" must appear in the GROUP BY/i))) return out(T(`「${m[1]}」要放進 GROUP BY`, `${m[1]} has to be in GROUP BY`), T('有用 count、sum 這類統計時，其他列出來的欄位都要寫在 GROUP BY 後面，或拿掉。', 'With count, sum and the like, every other column shown has to be in GROUP BY, or left out.'));
  if ((m = msg.match(/syntax error at or near "([^"]*)"/))) return out(T(`「${m[1]}」附近的寫法不對`, `Something is wrong near ${m[1]}`), T('常見原因是前面少了逗號、多了逗號，或關鍵字拼錯。', 'Often a comma missing or left over just before it, or a misspelt keyword.'));
  if (/syntax error at end of input|unterminated/i.test(msg)) return out(T('查詢還沒寫完', 'The query is not finished'), T('檢查括號和單引號有沒有成對。', 'Check that brackets and quotes come in pairs.'));
  if (/Conversion Error|Could not convert|Cannot compare values/i.test(msg)) return out(T('比較的兩邊種類不同', 'The two sides are of different kinds'), T("日期寫成 DATE '2026-01-01'，數字不要加引號。", "Write dates as DATE '2026-01-01' and numbers without quotes."));
  if (/No function matches/i.test(msg)) return out(T('這個函式不能用在這種欄位', 'That function does not take this kind of column'), T('例如平均只能算數字，year() 只能用在日期。', 'An average needs numbers, year() needs a date.'));
  if (/fetch|import|network|instantiate|NetworkError|Failed to load/i.test(msg)) return out(T('查詢引擎沒有下載成功', 'The query engine did not download'), T('檢查網路後再按一次。', 'Check the connection and try again.'));
  return out(T('查詢沒有成功', 'The query failed'), '');
}

let sqlLast = null, sqB = null;
function renderSql(box) {
  if (box.querySelector('.sq')) return;
  sqB = S.sqB && sqT(S.sqB.t).id === S.sqB.t && Array.isArray(S.sqB.conds) && Array.isArray(S.sqB.cols) ? S.sqB : sqFresh('nhi', SQ_ASK[0][2]());
  let mode = S.sqm === 'write' ? 'write' : 'pick', panelT = sqB.t, seq = 0, ran = false, sqlOpen = false;
  box.innerHTML = `<div class="sq">
    <div class="sq-top">
      <div class="sq-ask"><h2>${T('從一個題目開始', 'Start from a question')}</h2><div class="sq-chips">${SQ_ASK.map(([zh, en], i) => `<button type="button" data-sqask="${i}">${T(zh, en)}</button>`).join('')}</div></div>
      <div class="sq-src"><span class="sq-l" id="sqSrcL"></span><div class="sq-tabs" role="group" aria-labelledby="sqSrcL"></div></div>
      <div class="sq-mode"><div class="seg2" role="group" aria-label="${T('查詢方式', 'How to ask')}"><button type="button" data-sqm="pick">${T('用選的', 'Choose')}</button><button type="button" data-sqm="write">${T('自己寫 SQL', 'Write SQL')}</button></div></div>
      <p class="sq-row"></p>
    </div>
    <div class="sq-body"><div id="sqPick"></div>
      <div id="sqWrite" hidden><div class="sq-ed"><textarea id="sqlQ" rows="9" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="SQL" aria-autocomplete="list" aria-describedby="sqHint"></textarea></div>
        <p class="hint" id="sqHint">${T('打欄位名稱的前幾個字會跳出提示，按 Tab 帶入；中文、英文名稱都能用。語法是 DuckDB，接近 PostgreSQL。', 'Type the start of a column name for suggestions, Tab to take one. The dialect is DuckDB, close to PostgreSQL.')}</p></div>
      <div class="batch-acts"><button type="button" class="primary" id="sqlGo">${T('查詢', 'Run')}</button><span class="hint sq-key">Ctrl + Enter</span><span class="hint" id="sqlSt" aria-live="polite"></span><span class="spacer"></span><button type="button" class="small" id="sqSee" aria-expanded="false" aria-controls="sqSql">${T('看這個查詢的 SQL', 'See this as SQL')}</button></div>
      <div class="sq-sql" id="sqSql" hidden><pre></pre><button type="button" class="small" id="sqTake">${T('拿去自己改', 'Edit it myself')}</button></div>
    </div>
    <details class="sq-side"${phone() ? '' : ' open'}><summary></summary><div class="sq-cols"></div></details>
    <div id="sqlOut"></div></div>`;
  const $q = (s) => box.querySelector(s), ta = $q('#sqlQ'), st = (m) => { $q('#sqlSt').textContent = m; };
  ta.value = S.sqlQ || sqBuild(sqB);
  const keep = () => { S.sqB = sqB; save(); };

  /* the tables, and what the columns of the chosen one mean */
  const drawTabs = () => {
    const cur = mode === 'pick' ? sqB.t : panelT, t = sqT(cur);
    $q('#sqSrcL').textContent = mode === 'pick' ? T('要查哪種資料', 'What to look in') : T('有哪些資料表', 'The tables');
    $q('.sq-tabs').innerHTML = SQ_T.map((x) => `<button type="button" data-sqt="${x.id}" aria-pressed="${x.id === cur}">${esc(sqL(x))}</button>`).join('');
    $q('.sq-row').innerHTML = `${mode === 'write' ? `<b>${esc(sqN(t))}</b>${T(`（<code>${t.id}</code>）`, '')}${T('：', ': ')}` : ''}${esc(T(...t.row))}${t.n != null ? T(`，共 ${t.n.toLocaleString()} 列`, `, ${t.n.toLocaleString()} in all`) : ''}${T('。', '.')}${mode === 'write' ? ` <button type="button" class="lnk" id="sqPeek">${T('看 10 列樣本', 'See 10 rows')}</button>` : ''}`; $q('#sqSee').hidden = mode !== 'pick'; $q('#sqSql').hidden = mode !== 'pick' || !sqlOpen;
    box.querySelectorAll('[data-sqm]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sqm === mode)));
    $q('#sqPick').hidden = mode !== 'pick'; $q('#sqWrite').hidden = mode !== 'write';
  };
  const drawPanel = () => {
    const t = sqT(mode === 'pick' ? sqB.t : panelT), list = mode === 'pick' && sqB.m !== 'count';
    $q('.sq-side > summary').innerHTML = `<span><b>${T(`「${t.zh}」有哪些欄位`, `Columns of ${sqL(t)}`)}</b> <small>${mode === 'write' ? T('按名稱帶進 SQL', 'press a name to put it in the SQL') : list ? T('勾起來的會顯示', 'ticked ones are shown') : T('按「條件」用它來篩選', 'press Filter to narrow by one')}</small></span>`;
    $q('.sq-cols').innerHTML = `<ul>${t.cols.map((c) => {
      const vs = c.k === 'c' ? sqValues(t.id, c) : [], nm = `<b>${esc(mode === 'write' ? sqN(c) : sqL(c))}</b>${mode === 'write' ? (RT.lang === 'en' ? '' : `<code>${c.id}</code>`) : ''}<i>${T(...SQ_KIND[c.k])}</i>`;
      return `<li><div class="sq-c">${list ? `<label><input type="checkbox" data-sqcol="${c.id}"${sqB.cols.includes(c.id) ? ' checked' : ''}><span>${nm}</span></label>` : mode === 'write' ? `<button type="button" class="sq-ins" data-sqins="${esc(sqN(c))}">${nm}</button>` : `<span class="sq-nm">${nm}</span>`}${mode === 'pick' ? `<button type="button" class="small" data-sqcond="${c.id}" aria-label="${T(`用「${c.zh}」當條件`, `Filter by ${c.id}`)}">${T('＋條件', '+ Filter')}</button>` : ''}</div>
        <p>${esc(T(...c.mean))}${vs.length ? '' : `<span class="sq-ex">${T('例：', 'e.g. ')}${esc(sqEx(c))}</span>`}</p>
        ${vs.length ? `<div class="sq-vals">${vs.slice(0, 6).map(([v, n]) => `<button type="button" data-sqval="${esc(v)}" data-c="${c.id}">${esc(sqVL(v))}${n ? `<small>${n.toLocaleString()}</small>` : ''}</button>`).join('')}${vs.length > 6 ? `<span class="hint">${T(`等 ${vs.length} 種`, `and ${vs.length - 6} more`)}</span>` : ''}</div>` : ''}</li>`;
    }).join('')}</ul>`;
  };

  /* the form */
  const opt = (v, zh, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(zh)}</option>`;
  const drawPick = () => {
    const t = sqT(sqB.t), count = sqB.m === 'count', gs = t.cols.filter((c) => c.g), [fn, mc] = sqB.metric, nums = t.cols.filter((c) => (fn === 'distinct' ? c.k !== 'n' && c.g || c.id === 'code' : c.k === 'n'));
    const val = (c, [id, op, v], i) => {
      if (['yes', 'no', 'blank', 'filled'].includes(op)) return '';
      const lab = T(`「${c.zh}」的值`, `Value of ${c.id}`);
      if (c.k === 'c') { const vs = sqValues(sqB.t, c), has = vs.some((x) => x[0] === String(v)); return `<select id="sqv${i}" data-sqv="${i}" aria-label="${lab}">${v ? '' : opt('', T('選一個', 'Choose'), '')}${v && !has ? opt(v, sqVL(v), v) : ''}${vs.map(([x]) => opt(x, sqVL(x), v)).join('')}</select>`; }
      if (c.k === 'd') return `<input type="date" id="sqv${i}" data-sqv="${i}" value="${esc(v || '')}" aria-label="${lab}">`;
      return `<input type="${c.k === 'n' ? 'text' : 'search'}" id="sqv${i}" data-sqv="${i}" value="${esc(v || '')}"${c.k === 'n' ? ' inputmode="decimal"' : ''} placeholder="${T('例：', 'e.g. ')}${esc(String(sqEx(c)).split(/[\s（(]/)[0])}" aria-label="${lab}" autocomplete="off">`;
    };
    $q('#sqPick').innerHTML = `<div class="sq-form">
      <div class="sq-f"><span class="sq-l">${T('條件', 'Filters')}</span><div class="sq-conds">${sqB.conds.map((x, i) => { const c = sqC(sqB.t, x[0]); return `<div class="sq-cond" role="group" aria-label="${T(`條件 ${i + 1}`, `Filter ${i + 1}`)}"><select id="sqc${i}" data-sqc="${i}" aria-label="${T('欄位', 'Column')}">${t.cols.map((y) => opt(y.id, sqL(y), c.id)).join('')}</select><select id="sqo${i}" data-sqo="${i}" aria-label="${T('比法', 'Test')}">${SQ_OPS[c.k].map(([k, zh, en]) => opt(k, T(zh, en), x[1])).join('')}</select>${val(c, x, i)}<button type="button" class="sq-x" data-sqx="${i}" aria-label="${T('拿掉這個條件', 'Remove this filter')}">✕</button></div>`; }).join('')}<button type="button" class="small" id="sqAdd">${T('＋ 加條件', '+ Add a filter')}</button></div></div>
      <div class="sq-f"><span class="sq-l">${T('結果', 'Show')}</span><div class="sq-line"><div class="seg2" role="group" aria-label="${T('結果', 'Show')}"><button type="button" data-sqk="list" aria-pressed="${!count}">${T('一筆一筆列出來', 'Every row')}</button><button type="button" data-sqk="count" aria-pressed="${count}">${T('分組統計', 'Totals by group')}</button></div></div></div>
      ${count ? `<div class="sq-f"><span class="sq-l">${T('依什麼分組', 'Group by')}</span><div class="sq-line"><select id="sqBy" aria-label="${T('依什麼分組', 'Group by')}">${gs.map((c) => opt(c.id, sqL(c) + (c.k === 'd' ? T('（依年）', ' (by year)') : ''), sqB.by)).join('')}</select></div></div>
      <div class="sq-f"><span class="sq-l">${T('算什麼', 'Work out')}</span><div class="sq-line"><select id="sqFn" aria-label="${T('算什麼', 'Work out')}">${SQ_FN.map(([k, zh, en]) => opt(k, T(zh, en), fn)).join('')}</select>${fn === 'n' ? '' : `<select id="sqMc" aria-label="${T('用哪個欄位算', 'Of which column')}">${nums.map((c) => opt(c.id, sqL(c), mc)).join('')}</select>`}</div></div>`
    : `<div class="sq-f"><span class="sq-l">${T('顯示欄位', 'Columns')}</span><div class="sq-line sq-show">${t.cols.filter((c) => sqB.cols.includes(c.id)).map((c) => `<span class="chip f">${esc(sqL(c))}<button type="button" data-sqhide="${c.id}" aria-label="${T(`不顯示「${c.zh}」`, `Hide ${c.id}`)}">✕</button></span>`).join('')}${t.cols.some((c) => !sqB.cols.includes(c.id)) ? `<select id="sqShow" aria-label="${T('加一個欄位', 'Add a column')}">${opt('', T('＋ 加欄位', '+ Add a column'), '')}${t.cols.filter((c) => !sqB.cols.includes(c.id)).map((c) => opt(c.id, sqL(c), '')).join('')}</select>` : ''}</div></div>`}
      <div class="sq-f"><span class="sq-l">${T('排序', 'Order')}</span><div class="sq-line">${count ? `<select id="sqOrd" aria-label="${T('排序', 'Order')}">${opt('n', T('筆數多的在前', 'Most items first'), sqB.order)}${fn === 'n' ? '' : opt('m', T('算出來的數字大的在前', 'Largest figure first'), sqB.order)}${opt('k', T('依分組的順序', 'In the order of the groups'), sqB.order)}</select>`
    : `<select id="sqSc" aria-label="${T('依哪個欄位排', 'Order by')}">${t.cols.map((c) => opt(c.id, sqL(c), sqB.sort[0])).join('')}</select><select id="sqSd" aria-label="${T('方向', 'Direction')}">${(({ n: [['0', '小到大', 'low to high'], ['1', '大到小', 'high to low']], d: [['1', '新的在前', 'newest first'], ['0', '舊的在前', 'oldest first']] })[(sqC(sqB.t, sqB.sort[0]) || {}).k] || [['0', '順著排', 'A to Z'], ['1', '倒著排', 'Z to A']]).map(([k, zh, en]) => opt(k, T(zh, en), String(+!!sqB.sort[1]))).join('')}</select>`}
        <select id="sqLim" aria-label="${T('最多幾筆', 'At most')}">${[20, 100, 1000, 0].map((n) => opt(n, n ? T(`前 ${n.toLocaleString()} 筆`, `first ${n.toLocaleString()}`) : T('全部', 'all'), sqB.limit)).join('')}</select></div></div>
    </div>`;
    box.querySelectorAll(DD_SEL).forEach(dress);
    drawSqlText();
  };
  const drawSqlText = () => { $q('.sq-sql pre').textContent = sqBuild(sqB); };
  const drawAll = () => { drawTabs(); if (mode === 'pick') drawPick(); drawPanel(); };
  // the form changed: once the tables are there the answer follows by itself
  const soon = RT.debounce(() => { if (duck && ran && mode === 'pick') run(); }, 260);
  const changed = (redraw = true) => { keep(); if (redraw) { drawPick(); drawPanel(); } else drawSqlText(); soon(); };
  const setMode = (m) => { mode = m; S.sqm = m; save(); acHide(); if (m === 'write') { panelT = sqB.t; follow(); } drawAll(); fitQ(); };
  const fitQ = () => { if (mode !== 'write') return; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, Math.max(220, innerHeight * 0.55)) + 'px'; };
  const setQ = (q) => { ta.value = q; S.sqlQ = q; save(); fitQ(); };
  const follow = () => { const u = sqUsed(ta.value); if (u.length && !u.some((t) => t.id === panelT)) { panelT = u[0].id; return true; } return false; };
  const addCond = (id, v) => { const c = sqC(sqB.t, id), op = SQ_OPS[c.k][0][0]; const at = v != null ? sqB.conds.findIndex((x) => x[0] === id && x[1] === op) : -1; if (at >= 0) sqB.conds[at] = [id, op, v]; else sqB.conds.push([id, op, v == null ? '' : v]); changed(); if (v == null) { const n = sqB.conds.length - 1, el = $(`sqv${n}`) || $(`sqo${n}`), b = el && (el.closest('.dd') ? el.closest('.dd').querySelector('.dd-b') : el); if (b) b.focus(); } };

  $q('#sqPick').addEventListener('change', (e) => {
    const el = e.target, i = +(el.dataset.sqc || el.dataset.sqo || el.dataset.sqv);
    if (el.dataset.sqc != null) { const c = sqC(sqB.t, el.value); sqB.conds[i] = [c.id, SQ_OPS[c.k][0][0], '']; changed(); }
    else if (el.dataset.sqo != null) { sqB.conds[i][1] = el.value; changed(); }
    else if (el.dataset.sqv != null) { sqB.conds[i][2] = el.value; changed(el.tagName === 'SELECT'); }
    else if (el.id === 'sqBy') { sqB.by = el.value; const c = sqC(sqB.t, el.value); sqB.order = c.k === 'd' || c.id === 'year' ? 'k' : sqB.order === 'k' ? 'n' : sqB.order; changed(); }
    else if (el.id === 'sqFn') { const f = el.value, ok = sqT(sqB.t).cols.filter((c) => (f === 'distinct' ? c.g && c.k !== 'n' || c.id === 'code' : c.k === 'n')); sqB.metric = f === 'n' || !ok.length ? ['n', ''] : [f, ok.some((c) => c.id === sqB.metric[1]) ? sqB.metric[1] : (f === 'distinct' ? ok.find((c) => c.id === 'vendor' || c.id === 'ingredient') || ok[0] : ok[0]).id]; if (f === 'n' && sqB.order === 'm') sqB.order = 'n'; changed(); }
    else if (el.id === 'sqMc') { sqB.metric[1] = el.value; changed(); }
    else if (el.id === 'sqOrd') { sqB.order = el.value; changed(); }
    else if (el.id === 'sqSc') { sqB.sort = [el.value, sqC(sqB.t, el.value).k === 'd' ? 1 : 0]; changed(); }
    else if (el.id === 'sqSd') { sqB.sort = [sqB.sort[0], +el.value]; changed(); }
    else if (el.id === 'sqLim') { sqB.limit = +el.value; changed(); }
    else if (el.id === 'sqShow' && el.value) { sqB.cols.push(el.value); changed(); }
  });
  $q('#sqPick').addEventListener('input', (e) => { const i = e.target.dataset.sqv; if (i != null && e.target.tagName === 'INPUT' && e.target.type !== 'date') { sqB.conds[+i][2] = e.target.value; changed(false); } });
  $q('#sqPick').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) { e.preventDefault(); run(); } });
  $q('.sq-cols').addEventListener('change', (e) => { const id = e.target.dataset.sqcol; if (!id) return; sqB.cols = e.target.checked ? [...sqB.cols, id] : sqB.cols.filter((x) => x !== id); keep(); drawPick(); soon(); });
  box.addEventListener('click', (e) => {
    const h = (a) => e.target.closest(`[data-${a}]`); let b;
    if ((b = h('sqask'))) {
      const a = SQ_ASK[+b.dataset.sqask][2]();
      if (typeof a === 'string') { setQ(a); setMode('write'); } else { sqB = sqFresh(a.t, a); keep(); if (mode === 'write') setQ(sqBuild(sqB)); panelT = a.t; drawAll(); }
      run({ go: true }); return;
    }
    if ((b = h('sqm'))) { if (b.dataset.sqm !== mode) setMode(b.dataset.sqm); return; }
    if ((b = h('sqt'))) { const id = b.dataset.sqt; panelT = id; if (mode === 'pick' && id !== sqB.t) { sqB = sqFresh(id); keep(); soon(); } drawAll(); const n = $q(`[data-sqt="${id}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if ((b = h('sqk'))) { if (sqB.m !== b.dataset.sqk) { sqB.m = b.dataset.sqk; changed(); const n = $q(`[data-sqk="${sqB.m}"]`); if (n) n.focus({ preventScroll: true }); } return; }
    if ((b = h('sqx'))) { sqB.conds.splice(+b.dataset.sqx, 1); changed(); $q('#sqAdd').focus({ preventScroll: true }); return; }
    if ((b = h('sqhide'))) { sqB.cols = sqB.cols.filter((x) => x !== b.dataset.sqhide); changed(); return; }
    if ((b = h('sqcond'))) { addCond(b.dataset.sqcond); return; }
    if ((b = h('sqval'))) { if (mode === 'pick') addCond(b.dataset.c, b.dataset.sqval); else put(sqC(panelT, b.dataset.c).id === 'year' ? b.dataset.sqval : sqStr(b.dataset.sqval)); return; }
    if ((b = h('sqins'))) { put(b.dataset.sqins); return; }
    if ((b = h('sqfix'))) { const [from, to] = JSON.parse(b.dataset.sqfix); setQ(ta.value.replace(new RegExp(/^["']/.test(from) ? from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : `(^|[^\\w\\u4e00-\\u9fff])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w\\u4e00-\\u9fff])`, 'gi'), (m, p) => (typeof p === 'string' ? p : '') + to)); if (mode !== 'write') setMode('write'); run({ go: true }); return; }
    if ((b = h('sqsort'))) { const i = +b.dataset.sqsort, was = sqlLast.by; sqlLast.by = [i, was && was[0] === i ? !was[1] : typeof (sqlLast.rows.find((r) => r[i] !== '') || [])[i] === 'number']; drawOut(); const n = $q(`[data-sqsort="${i}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if (e.target.id === 'sqAdd') { const used = sqB.conds.map((x) => x[0]), c = sqT(sqB.t).cols.find((x) => x.on && x.id !== 'code' && !used.includes(x.id)) || sqT(sqB.t).cols[0]; addCond(c.id); return; }
    if (e.target.id === 'sqSee') { sqlOpen = !sqlOpen; e.target.setAttribute('aria-expanded', String(sqlOpen)); $q('#sqSql').hidden = !sqlOpen; return; }
    if (e.target.id === 'sqPeek') { const t = sqT(panelT); run({ q: `SELECT * FROM ${sqN(t)} LIMIT 10`, go: true }); return; }
    if (e.target.id === 'sqTake') { setQ(sqBuild(sqB)); panelT = sqB.t; setMode('write'); ta.focus(); return; }
    if (e.target.id === 'sqlGo') run({ go: true });
    if (e.target.id === 'sqlCsv' && sqlLast) RT.downloadCSV([sqlLast.head, ...sqlLast.rows], 'tw-drugs-sql.csv');
  });

  /* the editor: names put in at the caret, and suggested while typing */
  const put = (s) => { const p = ta.selectionStart, q = ta.selectionEnd, pre = ta.value.slice(0, p); ta.setRangeText((/[\w\u4e00-\u9fff,)']$/.test(pre) ? ' ' : '') + s, p, q, 'end'); setQ(ta.value); ta.focus(); };
  const ac = document.createElement('ul'); ac.className = 'sq-ac'; ac.id = 'sqAc'; ac.setAttribute('role', 'listbox'); ac.hidden = true; $q('.sq-ed').append(ac); ta.setAttribute('aria-controls', 'sqAc');
  let acL = [], acAt = -1, acW = '';
  function acHide() { ac.hidden = true; acL = []; ta.removeAttribute('aria-activedescendant'); }
  const acMark = (i) => { acAt = i; [...ac.children].forEach((x, j) => x.setAttribute('aria-selected', String(j === i))); if (i >= 0) { ta.setAttribute('aria-activedescendant', ac.children[i].id); ac.children[i].scrollIntoView({ block: 'nearest' }); } };
  const acTake = (i) => { const c = acL[i]; if (!c) return; const p = ta.selectionStart; ta.setRangeText(c[0], p - acW.length, p, 'end'); setQ(ta.value); acHide(); ta.focus(); };
  function acShow() {
    const pre = ta.value.slice(0, ta.selectionStart), quoted = (pre.replace(/--[^\n]*/g, '').match(/'/g) || []).length % 2; let l = [];
    if (quoted) {
      const m = pre.match(/([\w\u4e00-\u9fff]+)\s*(?:=|<>|!=|(?:NOT\s+)?IN\s*\([^)]*?)\s*'([^']*)$/i); if (!m) return acHide();
      acW = m[2]; for (const t of SQ_T) { const c = t.cols.find((x) => x.k === 'c' && (x.zh === m[1] || x.id === m[1].toLowerCase())); if (c) { l = sqValues(t.id, c).filter(([v]) => v.includes(acW) && v !== acW).map(([v, n]) => [v, n ? T(`${n.toLocaleString()} 筆`, `${n.toLocaleString()} rows`) : '']); break; } }
    } else {
      acW = (pre.match(/[\w\u4e00-\u9fff]+$/) || [''])[0]; if (acW.length < (/[\u4e00-\u9fff]/.test(acW) ? 1 : 2) || /^\d/.test(acW) || /--[^\n]*$/.test(pre)) return acHide();
      const w = acW.toLowerCase(), used = sqUsed(ta.value), seen = new Set(), all = [];
      (used.length ? used : SQ_T).forEach((t) => t.cols.forEach((c) => all.push([c.zh, c.id, T(...c.mean)]))); SQ_T.forEach((t) => all.push([t.zh, t.id, T('資料表', 'table') + T('：', ': ') + T(...t.row)]));
      const zhW = /[\u4e00-\u9fff]/.test(acW), rank = (x) => Math.min(...[x[0], x[1]].map((n) => (n.startsWith(w) ? 0 : n.includes(w) ? 1 : 9)));
      l = all.filter((x) => rank(x) < 9 && x[0] !== acW && x[1] !== w).sort((a, b) => rank(a) - rank(b)).map((x) => [zhW || (RT.lang !== 'en' && !x[1].startsWith(w)) ? x[0] : x[1], x[2], RT.lang === 'en' ? '' : zhW ? x[1] : x[0]]).filter((x) => !seen.has(x[0]) && seen.add(x[0]));
    }
    acL = l.slice(0, 8); if (!acL.length) return acHide();
    ac.innerHTML = acL.map((x, i) => `<li role="option" id="sqAc${i}" data-i="${i}" aria-selected="false"><b>${esc(x[0])}</b>${x[2] ? `<code>${esc(x[2])}</code>` : ''}<span>${esc(x[1])}</span></li>`).join(''); ac.hidden = false; acAt = -1;
    // where the caret is: the same text in a box of the same shape
    const m = document.createElement('div'), cs = getComputedStyle(ta); ['font', 'lineHeight', 'padding', 'border', 'letterSpacing', 'tabSize', 'boxSizing'].forEach((k) => (m.style[k] = cs[k])); m.style.cssText += ';position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;top:0;left:0;width:' + ta.clientWidth + 'px'; m.textContent = pre.slice(0, pre.length - acW.length); const k = document.createElement('span'); k.textContent = '\u200b'; m.append(k); ta.parentElement.append(m);
    const x = k.offsetLeft, y = k.offsetTop + k.offsetHeight - ta.scrollTop; m.remove();
    ac.style.left = Math.max(0, Math.min(x, ta.offsetWidth - ac.offsetWidth)) + 'px'; ac.style.top = Math.min(y + 4, ta.offsetHeight) + 'px';
  }
  const keepQ = RT.debounce(() => { S.sqlQ = ta.value.length < 20000 ? ta.value : ''; save(); }, 300);
  ta.addEventListener('input', (e) => { keepQ(); fitQ(); if (!e.isComposing) acShow(); });
  ta.addEventListener('compositionend', () => acShow());
  ta.addEventListener('blur', () => setTimeout(acHide, 150)); ta.addEventListener('click', acHide);
  ac.addEventListener('pointerdown', (e) => { const o = e.target.closest('[data-i]'); if (o) { e.preventDefault(); acTake(+o.dataset.i); } });
  ta.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); acHide(); run(); return; }
    if (ac.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); acMark((acAt + (e.key === 'ArrowDown' ? 1 : -1) + acL.length + (acAt < 0 && e.key === 'ArrowUp' ? 1 : 0)) % acL.length); }
    else if (e.key === 'Tab' || (e.key === 'Enter' && acAt >= 0)) { e.preventDefault(); acTake(Math.max(0, acAt)); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); acHide(); }
    else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) acHide();
  });

  /* the answer */
  function drawOut() {
    const { head, by, ms, count, q, pick } = sqlLast, inQ = sqUsed(q), def = head.map((h) => { for (const t of inQ) { const c = t.cols.find((x) => x.zh === h || x.id === h); if (c) return c; } return null; });
    if (by) sqlLast.rows.sort((a, b) => { const x = a[by[0]], y = b[by[0]]; return (x === '') - (y === '') || (by[1] ? -1 : 1) * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'zh-Hant')); });
    const rows = sqlLast.rows, num = head.map((h, i) => rows.some((r) => typeof r[i] === 'number') && rows.every((r) => r[i] === '' || typeof r[i] === 'number')), year = head.map((h, i) => num[i] && /年|year/i.test(h) && rows.every((r) => r[i] === '' || (r[i] > 1900 && r[i] < 2200)));
    const codeCol = head.findIndex((h, i) => (def[i] && def[i].id === 'code') || h === 'code'), bar = count ? head.length - 1 : -1, top = bar > 0 ? Math.max(1e-9, ...rows.map((r) => +r[bar] || 0)) : 0;
    const cell = (v, i) => (i === codeCol && nhiD.byCode.has(String(v)) ? `<button type="button" class="lnk" data-go="${esc(v)}">${esc(v)}</button>` : v === '' ? (count && !i ? `<span class="hint">${T('（空白）', '(empty)')}</span>` : '') : typeof v === 'boolean' ? (v ? T('是', 'yes') : T('否', 'no')) : typeof v === 'number' ? (year[i] ? String(v) : v.toLocaleString(undefined, { maximumFractionDigits: 4 })) : esc(v));
    $q('#sqlOut').innerHTML = !rows.length ? `<div class="empty-state"><b>${T('沒有符合的資料', 'Nothing matches')}</b><p>${mode === 'pick' ? T('放寬或拿掉一個條件再試。成分要用英文，例如 metformin。', 'Loosen or remove a filter. Ingredients are in English, e.g. metformin.') : T('檢查 WHERE 的條件；文字要和資料寫法一樣，可以用 ILIKE \'%字%\' 找部分文字。', "Check the WHERE conditions; text has to match as written, or use ILIKE '%part%'.")}</p></div>`
      : `<div class="batch-sum"><span><b>${rows.length.toLocaleString()}</b> ${T('列', 'rows')}${rows.length > 1000 ? T('，畫面上列前 1,000 列', '; the first 1,000 shown') : mode === 'pick' && sqB.limit && rows.length === sqB.limit ? T('，可能還有更多，到「排序」改筆數', '; there may be more, change the number under Order') : ''}</span><span class="spacer"></span><button type="button" class="small" id="sqlCsv">${T('匯出 CSV', 'Export CSV')}</button></div>
        <div class="batch-tbl"><table><thead><tr>${head.map((h, i) => `<th class="${num[i] ? 'num' : ''}"${by && by[0] === i ? ` aria-sort="${by[1] ? 'descending' : 'ascending'}"` : ''}${def[i] ? ` title="${esc(T(...def[i].mean))}"` : ''}><button type="button" data-sqsort="${i}">${esc(pick && def[i] ? sqL(def[i]) : h)}${!pick && def[i] && sqL(def[i]) !== h ? `<small>${esc(sqL(def[i]))}</small>` : ''}</button></th>`).join('')}</tr></thead><tbody>${rows.slice(0, 1000).map((r) => `<tr>${r.map((v, i) => { const s = typeof v === 'string' && v.length > 24; return `<td class="${num[i] ? 'num' : ''}${i === bar ? ' sq-bar' : ''}"${s ? ` title="${esc(v)}"` : ''}>${i === bar ? `<i style="--w:${Math.max(0, ((+v || 0) / top) * 100).toFixed(1)}%"></i>` : ''}${cell(v, i)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (rows.length && ms != null) st(T(`${ms} 毫秒`, `${ms} ms`));
  }
  // asked for by a press, the answer is brought into view; one that follows a change in the form stays where it is
  const show = (go) => { if (!go) return; const o = $q('#sqlOut'), y = o.getBoundingClientRect().top; if (y > innerHeight * 0.62) window.scrollBy({ top: y - innerHeight * (phone() ? 0.16 : 0.42), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  async function run(o = {}) {
    if (mode === 'write' && !o.q && follow()) { drawTabs(); drawPanel(); }
    const q = (o.q || (mode === 'pick' ? sqBuild(sqB) : ta.value)).trim(), me = ++seq, count = !o.q && mode === 'pick' && sqB.m === 'count'; if (!q) return;
    const go = $q('#sqlGo'), out = $q('#sqlOut'), fresh = !duck; ran = true; go.disabled = true;
    if (fresh) out.innerHTML = `<div class="loading">${T('第一次要先準備資料，大約幾秒…', 'Getting the data ready the first time, a few seconds…')}</div>`;
    try {
      const { conn } = await sqlEngine(st);
      if (fresh) { drawTabs(); drawPanel(); if (mode === 'pick' && !$q('#sqPick').contains(document.activeElement)) drawPick(); }
      if (me !== seq) return;
      const t0 = performance.now(), res = await conn.query(q), ms = Math.round(performance.now() - t0); if (me !== seq) return;
      const fields = res.schema.fields, head = fields.map((f) => f.name);
      sqlLast = { q, count, pick: mode === 'pick' && !o.q, ms, head, rows: res.toArray().map((row) => { const a = [...row]; return fields.map((f, i) => sqlVal(a[i][1], f.type)); }) };
      drawOut(); show(o.go);
    } catch (e) {
      if (me !== seq) return;
      const msg = String(e.message || e), x = sqTrouble(msg, q);
      out.innerHTML = `<div class="sql-err" role="alert"><b>${esc(x.t)}</b>${x.p ? `<p>${esc(x.p)}</p>` : ''}${x.fix.length ? `<div class="sq-fix">${x.fix.map(([l, a, b]) => `<button type="button" class="small" data-sqfix="${esc(JSON.stringify([a, b]))}">${T('改成 ', 'Use ')}${esc(l)}</button>`).join('')}</div>` : ''}<details><summary>${T('原始訊息', 'Message from the engine')}</summary><pre>${esc(msg)}</pre></details></div>`;
      st(''); show(o.go);
    } finally { if (me === seq) go.disabled = false; }
  }
  if (mode === 'write') follow();
  drawAll(); fitQ();
  // an answer is the quickest way to see what the tables hold; a phone waits until asked, as the engine is a few MB
  if (!phone()) run();
}

async function runBatch() {
  const items = batchItems($('bq').value);
  if (!items.length) { $('bOut').innerHTML = ''; return; }
  $('bOut').innerHTML = `<div class="loading">${T('載入完整資料中…', 'Loading the full lists…')}</div>`;
  try { await Promise.all([loadAll(), loadFdaAll()]); await warm(); } catch (e) { $('bOut').innerHTML = `<div class="empty-state">${esc(e.message || e)}</div>`; return; }
  try { await loadAlertIdx(); } catch (e) { /* the alert filters stay hidden */ }
  batchRes = items.map((e) => ({ s: e.s, ...batchMatch(e) }));
  drawBatch();
}
let batchOnlyMiss = false;
// what was not found: near NHI codes (one character off, or two neighbours swapped) or the spelling fix the search uses
function within1(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  if (la === lb) { const d = []; for (let i = 0; i < la; i++) if (a[i] !== b[i]) { d.push(i); if (d.length > 2) return false; } return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]); }
  const [x, y] = la > lb ? [a, b] : [b, a]; let i = 0; while (i < y.length && x[i] === y[i]) i++;
  return x.slice(i + 1) === y.slice(i);
}
function batchSuggest(str) {
  const up = str.trim().toUpperCase();
  if (/^[A-Z]{1,2}\d[0-9A-Z]{5,9}$/.test(up)) {
    const out = [];
    for (const [c, r] of nhiD.byCode) { if (within1(c, up)) { out.push({ q: c, label: c + ' ' + nmR(r) }); if (out.length >= 3) break; } }
    return out;
  }
  if (/字第/.test(str)) return [];
  const fx = fuzzyFix(str, true); if (!fx) return [];
  return [fx.q, ...fx.alts].slice(0, 3).map((q) => { const m = batchMatch(q), n = m.rows.length + m.lic.length; return n ? { q, label: T(`${q}（${n} 筆）`, `${q} (${n})`) } : null; }).filter(Boolean);
}
// filters over the matched rows; an input whose rows are all filtered out is left out
const BF0 = { q: '', st: '', cls: '', short: false, recall: false };
let bF = { ...BF0 };
const bfOn = () => !!(bF.q.trim() || bF.st || bF.cls || bF.short || bF.recall);
function bfRow(r) {
  if (bF.st === 'paid' && !(r[N.price] > 0)) return false;
  if (bF.st === 'off' && r[N.price] > 0) return false;
  if (bF.st === 'lic') return false;
  if (bF.cls && r[N.class] !== bF.cls) return false;
  const f = licOf(r);
  if (bF.short && !isShort(f)) return false;
  if (bF.recall && !lastRecall(f)) return false;
  const q = TW.fold(bF.q).trim();
  return !q || q.split(/\s+/).every((t) => TW.fold([r[N.code], r[N.zh], r[N.en], r[N.ingredient], r[N.atc], r[N.vendor], r[N.maker]].join(' ')).includes(t));
}
function bfLic(f) {
  if (bF.st && bF.st !== 'lic') return false;
  if (bF.cls) return false;
  if (bF.short && !isShort(f)) return false;
  if (bF.recall && !lastRecall(f)) return false;
  const q = TW.fold(bF.q).trim();
  return !q || q.split(/\s+/).every((t) => TW.fold([f[F.licence], f[F.zh], f[F.en], f[F.ingredients], f[F.applicant], f[F.maker]].join(' ')).includes(t));
}
// the inputs as they stand after both the "several or not found" box and the filters
function batchShown() {
  let res = batchOnlyMiss ? batchRes.filter((x) => x.rows.length + x.lic.length !== 1) : batchRes;
  if (!bfOn()) return res.map((x) => ({ x, rows: x.rows, lic: x.lic }));
  return res.map((x) => ({ x, rows: x.rows.filter(bfRow), lic: x.lic.filter(bfLic) })).filter((y) => y.rows.length + y.lic.length);
}
function drawBatch() {
  const res = batchRes;
  const one = res.filter((x) => x.rows.length + x.lic.length === 1).length, none = res.filter((x) => !x.rows.length && !x.lic.length).length, many = res.length - one - none;
  // what the filters can offer, counted over every matched row
  const all = res.flatMap((x) => x.rows), allLic = res.flatMap((x) => x.lic);
  const nPaid = all.filter((r) => r[N.price] > 0).length, nOff = all.length - nPaid;
  const cls = {}; all.forEach((r) => { if (r[N.class]) cls[r[N.class]] = (cls[r[N.class]] || 0) + 1; });
  const nShort = alertIdx ? [...all.map(licOf), ...allLic].filter(isShort).length : 0, nRecall = alertIdx ? [...all.map(licOf), ...allLic].filter(lastRecall).length : 0;
  if (bF.cls && !cls[bF.cls]) bF.cls = '';
  const opt = (v, label, n, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${label}${n != null ? `（${n}）` : ''}</option>`;
  $('bOut').innerHTML = `${rxCheckHTML(res)}<div class="batch-sum"><span>${T(`共 ${res.length} 項：<b>${one}</b> 項對到一筆、<b>${many}</b> 項對到多筆、<b>${none}</b> 項找不到`, `${res.length} items: <b>${one}</b> one match, <b>${many}</b> several, <b>${none}</b> not found`)}</span>
      <label class="batch-miss"><input type="checkbox" id="bMiss"${batchOnlyMiss ? ' checked' : ''}> ${T('只看多筆或找不到的', 'Only several or not found')}</label>
      <span class="spacer"></span><button type="button" class="small" id="bCsv">${T('匯出 CSV', 'Export CSV')}</button><button type="button" class="small" id="bCl">${T('健保代號加入代碼清單', 'Add NHI codes to code list')}</button><button type="button" class="small" id="bMc" title="${T('每個輸入取一個給付中的品項', 'One reimbursed item per input')}">${T('加入用藥卡', 'Add to med card')}</button></div>
    ${all.length + allLic.length > 1 ? `<div class="bf" role="group" aria-label="${T('篩選結果', 'Filter the results')}">
      <input type="text" id="bfQ" enterkeyhint="search" value="${esc(bF.q)}" autocomplete="off" placeholder="${T('在結果中找：藥名、成分、廠商', 'Find in results: name, ingredient, maker')}" aria-label="${T('在結果中找', 'Find in results')}">
      <select id="bfSt" aria-label="${T('給付狀態', 'Status')}">${opt('', T('全部狀態', 'Any status'), null, bF.st)}${opt('paid', T('給付中', 'Reimbursed'), nPaid, bF.st)}${nOff ? opt('off', T('已取消給付', 'Delisted'), nOff, bF.st) : ''}${allLic.length ? opt('lic', T('無健保代號', 'No NHI code'), allLic.length, bF.st) : ''}</select>
      ${Object.keys(cls).length > 1 ? `<select id="bfCls" aria-label="${T('藥品分類', 'Class')}">${opt('', T('全部分類', 'Any class'), null, bF.cls)}${['研發廠', 'BA/BE學名藥', '一般學名藥', '生物製劑'].concat(Object.keys(cls).filter((c) => !CLS_KEY[c])).filter((c) => cls[c]).map((c) => opt(c, esc(clsName(c)), cls[c], bF.cls)).join('')}</select>` : ''}
      ${nShort ? `<label class="check"><input type="checkbox" id="bfShort"${bF.short ? ' checked' : ''}> ${T('缺藥中', 'In short supply')} <b>${nShort}</b></label>` : ''}
      ${nRecall ? `<label class="check"><input type="checkbox" id="bfRecall"${bF.recall ? ' checked' : ''}> ${T('有回收紀錄', 'Recalled')} <b>${nRecall}</b></label>` : ''}
      <button type="button" class="small" id="bfClr"${bfOn() ? '' : ' hidden'}>${T('清除篩選', 'Clear filters')}</button>
      <span class="bf-n" id="bfN" aria-live="polite"></span>
    </div>` : ''}
    <div id="bTbl"></div>`;
  $('bMiss').onchange = (e) => { batchOnlyMiss = e.target.checked; drawBatchTable(); };
  const set = (k, v) => { bF[k] = v; drawBatchTable(); };
  if ($('bfQ')) $('bfQ').oninput = RT.debounce((e) => set('q', e.target.value), 200);
  if ($('bfSt')) $('bfSt').onchange = (e) => set('st', e.target.value);
  if ($('bfCls')) $('bfCls').onchange = (e) => set('cls', e.target.value);
  if ($('bfShort')) $('bfShort').onchange = (e) => set('short', e.target.checked);
  if ($('bfRecall')) $('bfRecall').onchange = (e) => set('recall', e.target.checked);
  if ($('bfClr')) $('bfClr').onclick = () => { bF = { ...BF0 }; drawBatch(); };
  $('bOut').onclick = (e) => {
    const ex = e.target.closest('[data-bexp]');
    if (ex) {
      const k = ex.dataset.bexp, y = batchShown()[+k]; if (!y) return;
      y.x.open = !y.x.open; drawBatchTable();
      const b = $('bTbl').querySelector(`[data-bexp="${k}"]`); if (b) b.focus();
      return;
    }
    const fx = e.target.closest('[data-bfix]'); if (!fx) return;
    // only the part that was wrong is replaced; a Sig beside it stays
    const ta = $('bq'), from = fx.dataset.bfrom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    ta.value = ta.value.replace(new RegExp('(^|[^A-Za-z0-9])' + from + '(?![A-Za-z0-9])', 'gi'), (_, p) => p + fx.dataset.bfix);
    S.bq = ta.value.length < 60000 ? ta.value : ''; save(); runBatch();
  };
  // export and code list follow the filters when any are on
  $('bCsv').onclick = () => {
    const rows = [];
    batchShown().forEach(({ x, rows: rs, lic }) => {
      if (!x.rows.length && !x.lic.length) rows.push([x.s, '找不到', ...csvRow(null)]);
      rs.slice().sort(batchPaidFirst).forEach((r) => rows.push([x.s, x.rows.length + x.lic.length > 1 ? '多筆' : '符合', ...csvRow(r)]));
      lic.forEach((f) => rows.push([x.s, '無健保代號', '', f[F.zh], f[F.en], f[F.ingredients], '', f[F.form], '', '', '', '', '', '', '', '', f[F.applicant], f[F.maker], f[F.licence], licWord(f), f[F.category], f[F.controlled], f[F.country]]));
    });
    RT.downloadCSV([['輸入', '比對結果', ...CSV_HEAD], ...rows], 'tw-drugs-batch.csv');
  };
  $('bCl').onclick = () => {
    const seen = new Set(), items = [];
    batchShown().forEach(({ rows: rs }) => rs.forEach((r) => { if (!seen.has(r[N.code])) { seen.add(r[N.code]); items.push(nhiItem(r)); } }));
    if (!items.length) { RT.toast(T('沒有健保代號可以加入', 'No NHI codes to add'), 3000); return; }
    if (items.length > 3000) { RT.toast(T('超過 3000 個代號，請分批', 'More than 3000 codes; split the list'), 4000); return; }
    toCodelist(items);
  };
  // one item per input: the first reimbursed match (the list is sorted reimbursed first)
  $('bMc').onclick = () => {
    const codes = [], sigs = {};
    batchShown().forEach(({ x, rows: rs }) => { const r = rs.slice().sort(batchPaidFirst)[0]; if (!r) return; if (!codes.includes(r[N.code])) codes.push(r[N.code]); if (x.sig) sigs[r[N.code]] = x.sig; });
    if (!codes.length) { RT.toast(T('沒有健保品項可以加入', 'No NHI items to add'), 3000); return; }
    const { added, full, dosed, unread, dups } = mcAdd(codes, sigs);
    RT.toast(T(`已加入 ${added} 項到用藥卡${dosed ? `，${dosed} 項帶入用法` : ''}${unread ? `，其中 ${unread} 項有看不懂的字，請到用藥卡核對` : ''}${full ? `（上限 ${MC_MAX} 項）` : ''}`, `Added ${added} to the medication card${dosed ? `, ${dosed} with dosing` : ''}${unread ? `; ${unread} not fully understood, please check them on the card` : ''}${full ? ` (limit ${MC_MAX})` : ''}`) + (dups.length ? ' · ' + mcDupMsg(dups) : ''), dups.length || unread ? 7000 : 3000);
  };
  drawBatchTable();
}
function drawBatchTable() {
  const PER = 30, shown = batchShown(), on = bfOn();
  const kindName = { code: T('代號', 'code'), licence: T('許可證', 'licence'), atc: 'ATC', name: T('名稱', 'name') };
  const flags = (f) => (isShort(f) ? ` <span class="tag short">${T('缺藥', 'Short')}</span>` : '') + (lastRecall(f) ? ` <span class="tag recall">${T('回收', 'Recall')}</span>` : '');
  const inTd = (x, n, rs, tot) => {
    const ps = rs.map((r) => r[N.price]).filter((v) => v > 0), lo = ps.length ? Math.min(...ps) : 0, hi = ps.length ? Math.max(...ps) : 0;
    const rng = ps.length > 1 && lo !== hi ? `$${fmtP(lo)}–$${fmtP(hi)}` : ps.length ? `$${fmtP(lo)}` : '';
    return `<td rowspan="${n}" class="bi"><b>${esc(x.s)}</b><small>${kindName[x.kind]}${tot > 1 ? T(` · ${tot} 筆`, ` · ${tot} rows`) : ''}${tot > 1 && rng ? ` · ${rng}` : ''}</small>${x.mix ? `<small class="mixn">${T(`沒有列出 ${x.mix} 筆含量不同或複方的`, `${x.mix} of other strengths or combinations not listed`)}</small>` : ''}</td>`;
  };
  const rowTr = (x, r, first, n, rs, tot) => `<tr${first ? ' class="first"' : ''}>${first ? inTd(x, n, rs, tot) : ''}
    <td class="cd c-code"><button type="button" data-go="${esc(r[N.code])}">${esc(r[N.code])}</button></td><td class="c-name">${nmHTML(r[N.zh], r[N.en], esc)} ${sizeTag(r)}${flags(licOf(r))}<small>${r[N.zh] ? esc(enTidy(r[N.en])) : ''}</small></td>
    <td class="c-ing">${esc(ingTidy(r[N.ingredient]))}</td><td class="cd c-atc">${esc(r[N.atc])}</td><td class="num">${r[N.price] > 0 ? '$' + fmtP(r[N.price]) : `<span class="tag off">${T('已取消給付', 'Delisted')}</span>`}</td></tr>`;
  const licTr = (x, f, first, n, rs, tot) => `<tr${first ? ' class="first"' : ''}>${first ? inTd(x, n, rs, tot) : ''}
    <td class="cd c-code">—</td><td class="c-name">${nmHTML(f[F.zh], f[F.en], esc)}${flags(f)}<small>${esc(f[F.licence])}</small></td><td class="c-ing">${esc(ingTidy(f[F.ingredients]))}</td><td class="cd c-atc"></td><td class="num"><span class="tag off">${T('無健保代號', 'No NHI code')}</span></td></tr>`;
  let nRows = 0;
  const COL = 3, body = shown.map(({ x, rows, lic }, xi) => {
    const rs = rows.slice().sort(batchPaidFirst), tot = rs.length + lic.length; nRows += tot;
    if (!tot) {
      if (!x.sug) x.sug = batchSuggest(x.miss || x.s);
      return `<tbody><tr class="first miss"><td class="bi"><b>${esc(x.s)}</b><small>${kindName[x.kind]}</small></td><td colspan="5">${T('找不到', 'Not found')}${x.sug.length ? `<span class="bsug">${T('是不是：', 'Did you mean:')}${x.sug.map((g) => `<button type="button" class="small" data-bfix="${esc(g.q)}" data-bfrom="${esc(x.miss || x.s)}" title="${T('換成這個再查一次', 'Use this and look up again')}">${esc(g.label)}</button>`).join('')}</span>` : ''}</td></tr></tbody>`;
    }
    const fold = tot > COL + 1, cap = x.open || !fold ? PER : COL;
    const list = [...rs.slice(0, cap).map((r) => ['r', r]), ...lic.slice(0, Math.max(0, cap - rs.length)).map((f) => ['l', f])];
    const more = tot - list.length, n = list.length + (more > 0 || fold ? 1 : 0);
    const csvHint = more > 0 ? `<span class="hint">${T(`另有 ${more} 筆（匯出 CSV 會全部列出）`, `${more} more (all of them go into the CSV)`)}</span>` : '';
    const foot = fold && !x.open ? `<button type="button" class="bexp" data-bexp="${xi}" aria-expanded="false">${T(`▸ 展開其餘 ${more} 筆`, `▸ Show ${more} more`)}</button>`
      : fold ? `<button type="button" class="bexp" data-bexp="${xi}" aria-expanded="true">${T('▴ 收起', '▴ Show fewer')}</button>${csvHint}` : csvHint;
    return '<tbody>' + list.map(([t, v], i) => (t === 'r' ? rowTr(x, v, i === 0, n, rs, tot) : licTr(x, v, i === 0, n, rs, tot))).join('')
      + (foot ? `<tr class="bfoot"><td colspan="5">${foot}</td></tr>` : '') + '</tbody>';
  }).join('');
  if ($('bfN')) $('bfN').innerHTML = on ? T(`篩選後 <b>${shown.length}</b> 項、<b>${nRows}</b> 筆`, `<b>${shown.length}</b> items, <b>${nRows}</b> rows after filtering`) : '';
  if ($('bfClr')) $('bfClr').hidden = !on;
  $('bCsv').textContent = on ? T('匯出 CSV（篩選後）', 'Export CSV (filtered)') : T('匯出 CSV', 'Export CSV');
  $('bTbl').innerHTML = shown.length ? `<div class="batch-tbl"><table><thead><tr><th>${T('輸入', 'Input')}</th><th>${T('健保代號', 'NHI code')}</th><th>${T('名稱', 'Name')}</th><th>${T('成分', 'Ingredient')}</th><th>ATC</th><th class="num">${T('支付價', 'Price')}</th></tr></thead>${body}</table></div>`
    : `<div class="empty-state">${T('沒有符合篩選的結果。', 'Nothing matches the filters.')}</div>`;
}


/* medication card: a list of the drugs someone takes, with how they take them, saved as a picture or printed to PDF.
   Kept only in this browser. The TFDA photo server sends no CORS headers, so the picture draws each pill from its
   recorded colour and shape; the printed card (PDF) shows the photos themselves. */
const MC_MAX = 30;
// 民眾版 (for the person taking them) and 專業版 (for a doctor or pharmacist), each with its own details shown
const MC_DEF = { title: '', date: '', items: [], ver: 'pub', tpl: 'std', show: { photo: true, ing: true, ind: true, looks: true, code: false, price: false, qr: true, tm: true, miss: true, fill: true }, showPx: { photo: true, ing: true, ind: true, looks: true, code: false, price: false, atc: false, qr: true, fill: true } };
const mc = () => { S.mcard = { ...MC_DEF, ...(S.mcard || {}) }; S.mcard.show = { ...MC_DEF.show, ...(S.mcard.show || {}) }; S.mcard.showPx = { ...MC_DEF.showPx, ...(S.mcard.showPx || {}) }; delete S.mcard.showPro; if (!Array.isArray(S.mcard.items)) S.mcard.items = []; if (S.mcard.v !== 2) { S.mcard.show.ing = true; S.mcard.showPx.price = false; S.mcard.v = 2; } return S.mcard; };
const mcPro = () => mc().ver === 'pro';
// the card's look: framed blocks, a compact list, large print (the person's card only) or colour bands
const MC_TPL = [['std', 'A 標準框', 'A Framed'], ['list', 'B 精簡清單', 'B Compact list'], ['band', 'C 色帶', 'C Colour bands']];
const mcTpl = () => { const t = mc().tpl; return MC_TPL.some((a) => a[0] === t) ? t : 'std'; };
// the colour band of a drug: by what it is for when that was written, else by its ATC group
const MC_CAT = { A: ['消化與代謝', 'Digestion', '#FAEEDA', '#633806'], B: ['血液', 'Blood', '#FCEBEB', '#791F1F'], C: ['心血管', 'Heart and vessels', '#E6F1FB', '#0C447C'], D: ['皮膚', 'Skin', '#FBEAF0', '#72243E'], G: ['泌尿生殖', 'Urogenital', '#FBEAF0', '#72243E'], H: ['荷爾蒙', 'Hormones', '#FAECE7', '#712B13'], J: ['抗感染', 'Infections', '#EAF3DE', '#27500A'], L: ['腫瘤與免疫', 'Cancer and immunity', '#EEEDFE', '#3C3489'], M: ['肌肉骨骼', 'Muscles and bones', '#FAECE7', '#712B13'], N: ['神經', 'Nervous system', '#EEEDFE', '#3C3489'], P: ['抗寄生蟲', 'Parasites', '#EAF3DE', '#27500A'], R: ['呼吸', 'Breathing', '#E1F5EE', '#085041'], S: ['眼耳', 'Eyes and ears', '#E1F5EE', '#085041'], V: ['其他', 'Other', '#F1EFE8', '#444441'] };
const MC_PU_CAT = { 降血壓: 'C', 降血糖: 'A', 降血脂: 'C', 止痛: 'M', 退燒: 'N', 胃藥: 'A', 抗生素: 'J', 抗凝血: 'B', 過敏: 'R', 咳嗽: 'R', 助眠: 'N', 便秘: 'A', 甲狀腺: 'H', 痛風: 'M', 氣喘: 'R' };
function mcBand(w) {
  const pu = (MC_PURPOSE.find((a) => a[0] === w.u.pu || a[1] === w.u.pu) || [])[0];
  const k = (pu && MC_PU_CAT[pu]) || String(w.r[N.atc] || '')[0], c = MC_CAT[k] || ['', '', '#F1EFE8', '#444441'];
  return { label: w.pu || (w.pro && c[0] ? T(c[0], c[1]) : ''), bg: c[2], ink: c[3] };
}
// the amount column of the compact list: days, how much in all, the last day
function mcQty(w) {
  const t = w.total, u = w.u, un = u.unit ? mcSigOf(MC_UNIT, MC_SIG_UN, u.unit) : '';
  const all = t ? (w.pro ? `${t.n}${un ? ' ' + un : ''}` : mcDose(u, t.n)) : '';
  return { days: w.pro ? '' : mcDaysText(u), all, end: w.end ? T(`到 ${w.end}`, `until ${w.end}`) : '' };
}
const mcShow = () => (mcPro() ? mc().showPx : mc().show);
const mcHas = (code) => mc().items.some((x) => x.c === code);
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function mcBadge() { const n = mc().items.length; if ($('nCard')) $('nCard').textContent = n || ''; }
const mcFormOf = (c) => { const r = nhiD && nhiD.byCode.get(c); return r ? r[N.form] : ''; };
function mcAdd(codes, sigs = {}) {
  const m = mc(); let added = 0, full = false, dosed = 0, unread = 0;
  codes.forEach((c) => {
    // a Sig typed after the code fills in the dosing, on a new drug or one already on the card; what could not be read stays beside it
    const s = sigs[c] ? mcParseSig(sigs[c], mcFormOf(c)) : null, had = m.items.find((x) => x.c === c);
    const put = (x) => { if (!s) return x; Object.assign(x, s.p); if (s.p.n == null) delete x.n; dosed++; if (s.bad.length) { x.bad = s.bad.join('、'); unread++; } else delete x.bad; return x; };
    if (had) { put(had); return; }
    if (m.items.length >= MC_MAX) { full = true; return; }
    // the days are counted from the day the card was begun, never from the day it is opened again
    if (!m.items.length) m.date = todayISO();
    m.items.push(put({ c, u: '' })); added++;
  });
  save(); mcBadge();
  return { added, full, dosed, unread, dups: mcDupsOf(m.items.length - added) };
}
// drugs added from `from` on that share an ingredient with one before them, or are the same kind: [new name, earlier name, kind]
function mcDupsOf(from) {
  const its = mc().items, nm = (c) => { const r = nhiD && nhiD.byCode.get(c); return r ? String(r[N.zh] || r[N.en]).normalize('NFKC').replace(/^["“「][^"”」]{1,16}["”」]\s*/, '') : c; };
  const keys = its.map((x) => { const r = nhiD && nhiD.byCode.get(x.c); return r ? mcIngKeys(r[N.ingredient]) : []; }), kin = its.map((x, i) => { const r = nhiD && nhiD.byCode.get(x.c); return r ? mcKinds(r[N.atc], keys[i]) : []; });
  const out = [];
  for (let i = Math.max(from, 0); i < its.length; i++) {
    const j = its.findIndex((x, k) => k < i && keys[k].some((v) => keys[i].includes(v))); if (j >= 0) { out.push([nm(its[i].c), nm(its[j].c)]); continue; }
    const g = kin[i].find((v) => kin.some((l, k) => k < i && l.some((h) => h.key === v.key))); if (g) out.push([nm(its[i].c), nm(its[kin.findIndex((l) => l.some((h) => h.key === g.key))].c), g]);
  }
  return out;
}
function mcDupMsg(d) {
  if (!d.length) return '';
  const said = d.slice(0, 3).map(([a, b, g]) => T(`「${a}」和「${b}」${g ? `是${mcKinText(g, false)}` : '成分相同'}`, `${a} and ${b} ${g ? `are ${mcKinText(g, false)}` : 'share an ingredient'}`)).join(T('；', '; '));
  return T(`注意：${said}${d.length > 3 ? `；另有 ${d.length - 3} 組，見用藥卡` : ''}`, `Note: ${said}${d.length > 3 ? `; ${d.length - 3} more on the card` : ''}`);
}
function mcToggle(code) {
  const m = mc();
  if (mcHas(code)) { m.items = m.items.filter((x) => x.c !== code); save(); mcBadge(); RT.toast(T('已從用藥卡移除', 'Removed from the medication card')); }
  else { const { added, full, dups } = mcAdd([code]); RT.toast(added ? T(`已加入用藥卡（共 ${m.items.length} 項）`, `Added to the medication card (${m.items.length})`) + (dups.length ? ' · ' + mcDupMsg(dups) : '') : full ? T(`用藥卡最多 ${MC_MAX} 項`, `Up to ${MC_MAX} items`) : '', dups.length ? 6000 : 2600); }
  document.querySelectorAll('#out [data-act="mcard"]').forEach((b) => b.setAttribute('aria-pressed', String(mcHas(b.closest('.detail').dataset.code))));
}
// what a pill looks like, from the first appearance record of its licence
function mcLook(r) {
  const looks = looksOf(licOf(r)); if (!looks.length) return null;
  const C = {}; extraD.lookCols.forEach((c, i) => (C[c] = i));
  const l = looks.find((x) => x[C.photo]) || looks[0];
  const tidy = (v) => [...new Set(String(v || '').split(/[;；,，、]+/).map((x) => x.trim()).filter(Boolean))].join('、');
  return { colour: tidy(l[C.colour]), shape: tidy(l[C.shape]), marks: [l[C.mark1], l[C.mark2]].filter(Boolean).join(' / '), score: l[C.score] || '', photo: l[C.photo] ? pic(l[C.photo]) : '' };
}
function mcLookText(lk) {
  if (!lk) return '';
  return [lk.colour, lk.shape, lk.score && !/^無/.test(lk.score) ? T(`${lk.score}刻痕`, `${lk.score} score`) : '', lk.marks ? T(`刻「${lk.marks}」`, `imprint “${lk.marks}”`) : ''].filter(Boolean).join(T('，', ', '));
}
// up to two colours named in the TFDA colour text, as fills
function mcColours(text) {
  const out = []; const t = String(text || '');
  PILL_COL.forEach(([zh, , hex]) => { const i = t.indexOf(zh); if (i >= 0) out.push([i, hex || '#e8eef2']); });
  out.sort((a, b) => a[0] - b[0]);
  return out.length ? out.slice(0, 2).map((x) => x[1]) : ['#f1f1ee'];
}
const mcKind = (lk, form) => { const s = (lk && lk.shape) || ''; if (/膠囊/.test(s) || /膠囊/.test(form || '')) return 'cap'; if (/橢圓|長/.test(s)) return 'oval'; if (/四邊|方|菱/.test(s)) return 'sq'; if (/三角/.test(s)) return 'tri'; if (/圓/.test(s)) return 'round'; return lk ? 'round' : ''; };
// the pill as SVG (screen) — the canvas version below draws the same shapes
function mcPillSVG(lk, form, size = 44) {
  const kind = mcKind(lk, form);
  if (!kind) return formIcon(form);
  const [c1, c2] = lk ? mcColours(lk.colour) : ['#e5e7eb'], c2b = c2 || c1, st = 'stroke="#6b7280" stroke-width="1.2"';
  const body = kind === 'cap' ? `<g transform="rotate(-30 22 22)"><path d="M10 16h12v12H10a6 6 0 0 1 0-12z" fill="${c1}" ${st}/><path d="M22 16h12a6 6 0 0 1 0 12H22z" fill="${c2b}" ${st}/></g>`
    : kind === 'oval' ? `<ellipse cx="22" cy="22" rx="17" ry="10" fill="${c1}" ${st}/>`
    : kind === 'sq' ? `<rect x="8" y="10" width="28" height="24" rx="5" fill="${c1}" ${st}/>`
    : kind === 'tri' ? `<path d="M22 7 38 35H6z" fill="${c1}" ${st} stroke-linejoin="round"/>`
    : `<circle cx="22" cy="22" r="14" fill="${c1}" ${st}/>`;
  return `<svg viewBox="0 0 44 44" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}
function mcPillCanvas(ctx, x, y, s, lk, form) {
  const kind = mcKind(lk, form) || 'round', [c1, c2] = lk ? mcColours(lk.colour) : ['#e5e7eb'], c2b = c2 || c1, k = s / 44;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineWidth = 1.2; ctx.strokeStyle = '#6b7280';
  const fillStroke = (f) => { ctx.fillStyle = f; ctx.fill(); ctx.stroke(); };
  if (kind === 'cap') {
    ctx.translate(22, 22); ctx.rotate(-Math.PI / 6); ctx.translate(-22, -22);
    ctx.beginPath(); ctx.moveTo(22, 16); ctx.lineTo(10, 16); ctx.arc(10, 22, 6, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(22, 28); ctx.closePath(); fillStroke(c1);
    ctx.beginPath(); ctx.moveTo(22, 16); ctx.lineTo(34, 16); ctx.arc(34, 22, 6, -Math.PI / 2, Math.PI / 2); ctx.lineTo(22, 28); ctx.closePath(); fillStroke(c2b);
  } else if (kind === 'oval') { ctx.beginPath(); ctx.ellipse(22, 22, 17, 10, 0, 0, Math.PI * 2); fillStroke(c1); }
  else if (kind === 'sq') { ctx.beginPath(); ctx.roundRect(8, 10, 28, 24, 5); fillStroke(c1); }
  else if (kind === 'tri') { ctx.beginPath(); ctx.moveTo(22, 7); ctx.lineTo(38, 35); ctx.lineTo(6, 35); ctx.closePath(); ctx.lineJoin = 'round'; fillStroke(c1); }
  else { ctx.beginPath(); ctx.arc(22, 22, 14, 0, Math.PI * 2); fillStroke(c1); }
  ctx.restore();
}
// how each drug is taken, picked from lists the way a medicine bag prints it; the free text (x.u) is now the note
const MC_ROUTE = [['口服', 'By mouth'], ['外用', 'On the skin'], ['舌下', 'Under the tongue'], ['吸入', 'Inhaled'], ['點眼', 'In the eye'], ['點雙眼', 'Both eyes'], ['點右眼', 'Right eye'], ['點左眼', 'Left eye'], ['點耳', 'In the ear'], ['點雙耳', 'Both ears'], ['點右耳', 'Right ear'], ['點左耳', 'Left ear'], ['點鼻', 'In the nose'], ['塞劑', 'Suppository'], ['注射', 'Injection']];
const MC_QTY = [['½', '½'], ['1', '1'], ['1½', '1½'], ['2', '2'], ['2½', '2½'], ['3', '3'], ['4', '4'], ['5', '5'], ['10', '10'], ['15', '15'], ['20', '20'], ['適量', 'Enough to cover']];
const MC_UNIT = [['顆', 'tablet'], ['粒', 'capsule'], ['包', 'sachet'], ['mL', 'mL'], ['噴', 'puff'], ['滴', 'drop'], ['片', 'patch'], ['支', 'unit'], ['', '—']];
const MC_SLOT = [['m', '早', 'Morning'], ['n', '中', 'Noon'], ['e', '晚', 'Evening'], ['b', '睡前', 'Bedtime']];
const MC_MEAL = [['', '不限', 'Any time'], ['ac', '飯前', 'Before meals'], ['pc', '飯後', 'After meals'], ['cc', '隨餐', 'With meals'], ['es', '空腹', 'Empty stomach']];
const MC_MODE = [['day', '每天', 'Daily'], ['every', '每隔', 'Every …'], ['week', '每週固定', 'Set weekdays'], ['prn', '需要時', 'When needed']];
const MC_EVU = [['h', '小時', 'hours'], ['d', '天', 'days'], ['w', '週', 'weeks'], ['m', '個月', 'months']];
const MC_WD = [['1', '一', 'Monday'], ['2', '二', 'Tuesday'], ['3', '三', 'Wednesday'], ['4', '四', 'Thursday'], ['5', '五', 'Friday'], ['6', '六', 'Saturday'], ['7', '日', 'Sunday']];
const mcDefRoute = (form) => { const f = form || ''; return /眼/.test(f) ? '點眼' : /耳/.test(f) ? '點耳' : /鼻/.test(f) ? '點鼻' : /吸入/.test(f) ? '吸入' : /舌下/.test(f) ? '舌下' : /栓|塞/.test(f) ? '塞劑' : /注射/.test(f) ? '注射' : /軟膏|乳膏|凝膠|霜|外用|貼|洗|擦/.test(f) ? '外用' : '口服'; };
const mcDefUnit = (form) => { const f = form || ''; return /膠囊/.test(f) ? '粒' : /眼|耳|滴/.test(f) ? '滴' : /噴|吸入|鼻/.test(f) ? '噴' : /貼/.test(f) ? '片' : /軟膏|乳膏|凝膠|霜/.test(f) ? '' : /液|糖漿|懸|酏/.test(f) ? 'mL' : /散|顆粒|粉/.test(f) ? '包' : /注射/.test(f) ? '支' : '顆'; };
const mcDefQty = (form) => (/軟膏|乳膏|凝膠|霜/.test(form || '') ? '適量' : '1');
// the values in force for one item: what was picked, or what the dosage form suggests
const MC_PURPOSE = [['降血壓', 'Blood pressure'], ['降血糖', 'Blood sugar'], ['降血脂', 'Cholesterol'], ['止痛', 'Pain'], ['退燒', 'Fever'], ['胃藥', 'Stomach'], ['抗生素', 'Antibiotic'], ['抗凝血', 'Blood thinner'], ['過敏', 'Allergy'], ['咳嗽', 'Cough'], ['助眠', 'Sleep'], ['便秘', 'Constipation'], ['甲狀腺', 'Thyroid'], ['痛風', 'Gout'], ['氣喘', 'Asthma']];
const MC_STEP = ['½', '1', '1½', '2', '2½', '3', '4', '5', '6', '8', '10'];
// amounts as numbers: ½, 1½ and 1/4 included
const mcNum = (v) => { const s = String(v ?? '').trim(); if (!s || /\d-\d/.test(s)) return NaN; if (s === '½') return 0.5; let m = s.match(/^(\d+)½$/); if (m) return +m[1] + 0.5; m = s.match(/^(\d+)\/(\d+)$/); if (m) return m[1] / m[2]; return parseFloat(s); };
const mcSameQ = (a, b) => String(a) === String(b) || mcNum(a) === mcNum(b);
function mcStep(v, dir, floor) {
  const cur = mcNum(v);
  // from nothing, the first tap means one whole dose; halves are a tap down from 1
  if (isNaN(cur)) return dir > 0 ? '1' : floor;
  if (dir > 0) return cur <= 0 ? '1' : MC_STEP.find((s) => mcNum(s) > cur + 1e-9) || String(Math.floor(cur) + 1);
  return [...MC_STEP].reverse().find((s) => mcNum(s) < cur - 1e-9) || floor;
}
function mcUseOf(x, form) {
  const sl = x.sl && typeof x.sl === 'object' && !Array.isArray(x.sl) ? x.sl : {};
  const ev = x.ev && typeof x.ev === 'object' ? x.ev : {};
  // once a week is a weekly drug whose day has not been chosen yet
  const wk = x.fm === 'every' && +ev.n === 1 && ev.u === 'w';
  return {
    route: x.rt ?? mcDefRoute(form), qty: x.n ?? mcDefQty(form), unit: x.un ?? mcDefUnit(form), sl: wk ? {} : sl, meal: x.ml || '', days: x.d || '', pu: x.pu || '',
    fm: wk ? 'week' : MC_MODE.some((a) => a[0] === x.fm) ? x.fm : 'day', evN: String(ev.n || ''), evU: MC_EVU.some((a) => a[0] === ev.u) ? ev.u : 'h',
    wd: !wk && Array.isArray(x.wd) ? x.wd : [], wn: wk ? '1' : String(x.wn || ''), pr: !!x.pr, pi: String(x.pi || ''), pm: String(x.pm || ''), tq: String(x.tq || ''),
  };
}
// a weekly drug: how many days a week, and whether all of them are named
const mcWk = (u) => { const n = Math.max(u.wd.length, +u.wn || 0); return { n, set: u.wd.length > 0 && u.wd.length === n }; };
// nothing says how often it is taken: the card then says so and never makes up a dose
const mcBlank = (u, st) => (u.fm === 'day' ? !st.n : u.fm === 'every' ? !+u.evN : u.fm === 'week' ? !mcWk(u).n : false);
// QD, BID, TID or QID as needed: no more than so many times a day
const MC_PRN_AB = ['', 'QD', 'BID', 'TID', 'QID'], mcPrnAb = (u) => (u.fm === 'prn' && u.pr && !+u.pi && MC_PRN_AB[+u.pm]) || '';
// a picked value in the reader's language; anything typed is shown as typed
const mcPick = (list, v) => { const o = list.find((a) => a[0] === v || a[1] === v); return o ? T(o[0], o[1]) : v; };
const mcUnitText = (u, qty) => { const k = MC_UNIT.find((a) => a[0] && (a[0] === u.unit || a[1] === u.unit)); return u.unit ? (k ? T(k[0], k[1] + (!(mcNum(qty) <= 1) && k[0] !== 'mL' ? 's' : '')) : u.unit === '單位' ? T('單位', 'units') : u.unit) : ''; };
const mcDose = (u, qty) => [qty ? mcPick(MC_QTY, qty) : '', mcUnitText(u, qty)].filter(Boolean).join(' ');
const mcUsesSlots = (u) => u.fm === 'day' || u.fm === 'week';
const mcSlotQty = (u, k) => (k in u.sl ? String(u.sl[k] ?? '').trim() || u.qty : '');
// the time-of-day slots: which are taken and how much at each
function mcSlots(u) {
  const use = mcUsesSlots(u);
  const list = MC_SLOT.map(([k, zh, en]) => { const q = use ? mcSlotQty(u, k) : '', on = !!q && mcNum(q) !== 0; return { k, label: T(zh, en), on, q: on ? q : '', dose: on ? mcDose(u, q) : '' }; });
  const meal = MC_MEAL.find((a) => a[0] && a[0] === u.meal);
  return { list, n: list.filter((a) => a.on).length, meal: meal ? T(meal[1], meal[2]) : '' };
}
// how often, in words and with the usual prescription shorthand: 每天 2 次 (BID), 每 8 小時 (Q8H), 每週一、四 (BIW)
const MC_SL_AB = { m: 'QDAM', n: 'QNOON', e: 'QDPM', b: 'HS' };
function mcDayAb(st, meal) {
  const on = st.list.filter((a) => a.on), day = on.filter((a) => a.k !== 'b'), hs = on.length > day.length;
  if (!day.length) return hs ? 'HS' : '';
  const ks = day.map((a) => a.k).join(''), ml = meal ? MC_SIG_ML[meal] || '' : '';
  if (ks === 'mne' && hs && !ml) return 'QID';
  const ab = { m: 'QDAM', n: 'QNOON', e: 'QDPM', me: 'BID', mne: 'TID' }[ks] || day.map((a) => MC_SL_AB[a.k]).join(' & ');
  return [ab, ml].filter(Boolean).join(' ') + (hs ? ' & HS' : '');
}
const mcWeekly = (n) => T(`每週 ${n} 次`, n === 1 ? 'Once a week' : n === 2 ? 'Twice a week' : `${n} times a week`);
function mcFreq(u, st) {
  const n = +u.evN || 0, pl = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  if (u.fm === 'day') {
    if (!st.n) return '';
    const ab = mcDayAb(st, '');
    if (u.pr) return `${T('需要時', 'When needed')} (${ab} PRN)`;
    return `${T(`每天 ${st.n} 次`, st.n === 1 ? 'Once a day' : st.n === 2 ? 'Twice a day' : `${st.n} times a day`)} (${ab})`;
  }
  if (u.fm === 'every') {
    if (!n) return '';
    const v = {
      h: [T(`每 ${n} 小時`, `Every ${pl(n, 'hour')}`), `Q${n}H`],
      d: n === 1 ? [T('每天 1 次', 'Once a day'), 'QD'] : n === 2 ? [T('隔天 1 次', 'Every other day'), 'QOD'] : [T(`每 ${n} 天 1 次`, `Every ${n} days`), `Q${n}D`],
      w: n === 1 ? [T('每週 1 次', 'Once a week'), 'QW'] : [T(`每 ${n} 週 1 次`, `Every ${n} weeks`), `Q${n}W`],
      m: n === 1 ? [T('每月 1 次', 'Once a month'), 'QM'] : [T(`每 ${n} 個月 1 次`, `Every ${n} months`), `Q${n}M`],
    }[u.evU];
    return `${v[0]} (${v[1]})`;
  }
  if (u.fm === 'week') {
    const ds = MC_WD.filter((a) => u.wd.includes(a[0])), k = mcWk(u); if (!k.n) return '';
    const ab = ['', 'QW', 'BIW', 'TIW'][k.n] || '';
    if (!k.set) return `${mcWeekly(k.n)}${ab ? ` (${ab})` : ''}`;
    // the days, how many a week when it has no name, and how many times on each of them
    const txt = T(`每週${ds.map((a) => a[1]).join('、')}${ab ? '' : `（每週 ${ds.length} 天）`}`, `Every ${ds.map((a) => a[2]).join(', ')}${ab ? '' : ` (${ds.length} days a week)`}`) + (st.n > 1 ? T(`，當天 ${st.n} 次`, `, ${st.n} times that day`) : '');
    return ab ? `${txt} (${ab})` : txt;
  }
  return `${T('需要時', 'When needed')} (${+u.pi ? `Q${+u.pi}H PRN` : mcPrnAb(u) ? `${mcPrnAb(u)} PRN` : 'PRN'})`;
}
const mcLimit = (u) => (u.fm !== 'prn' && !u.pr ? '' : [+u.pi ? T(`間隔至少 ${+u.pi} 小時`, `at least ${+u.pi} hours apart`) : '', +u.pm ? T(`每天最多 ${+u.pm} 次`, `no more than ${+u.pm} times a day`) : ''].filter(Boolean).join(T('，', ', ')));
// how much in all over the days written. As-needed use has no such sum: only the amount copied from the prescription, or nothing
const mcIsPrn = (u) => u.fm === 'prn' || !!u.pr;
function mcTotal(u, st, start) {
  if (mcIsPrn(u)) return +u.tq > 0 ? { n: String(+u.tq) } : null;
  if (!/^\d+$/.test(u.days)) return null;
  const D = +u.days, on = st.list.filter((a) => a.on), q = mcNum(u.qty);
  let n = NaN;
  if (mcUsesSlots(u) && (on.length || u.fm === 'week')) {
    const per = on.length ? on.reduce((t, a) => t + mcNum(a.q), 0) : q, k = mcWk(u);
    if (u.fm === 'day') n = per * D;
    else if (!k.set) n = per * Math.ceil((D * k.n) / 7);
    else {
      // set weekdays, counted from the card's date
      const d0 = new Date(`${start || todayISO()}T00:00`); let c = 0;
      for (let k = 0; k < D; k++) { const d = new Date(d0); d.setDate(d0.getDate() + k); if (u.wd.includes(String(d.getDay() || 7))) c++; }
      n = per * c;
    }
  } else if (u.fm === 'every' && +u.evN) {
    const e = +u.evN;
    n = q * (u.evU === 'h' ? Math.floor((D * 24) / e) : u.evU === 'd' ? Math.ceil(D / e) : u.evU === 'w' ? Math.ceil(D / (7 * e)) : Math.ceil(D / (30 * e)));
  }
  return isFinite(n) && n > 0 ? { n: String(+n.toFixed(2)) } : null;
}
// the last day of taking it, from the card's date; as-needed use has none
function mcEnd(u, start) {
  if (mcIsPrn(u) || !/^\d+$/.test(u.days) || +u.days < 1) return '';
  const d = new Date(`${start || todayISO()}T00:00`); if (isNaN(d)) return '';
  d.setDate(d.getDate() + +u.days - 1);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}
const mcDaysText = (u) => (!u.days ? '' : /^\d+$/.test(u.days) ? T(`${u.days} 天`, `${u.days} day${u.days === '1' ? '' : 's'}`) : u.days);
const mcSlotText = (st) => st.list.filter((a) => a.on).map((a) => `${a.label} ${a.dose}`).join(T('、', ', '));
// one line for the editor list: 口服 · 每天 2 次 (BID) · 早 1 顆、晚 2 顆 · 飯後 · 28 天
const MC_WHEN = { m: ['早上', '早', 'morning'], n: ['中午', '中', 'noon'], e: ['晚上', '晚', 'evening'], b: ['睡前', '睡前', 'bedtime'] };
function mcSigWords(u, st) {
  const rt = u.route ? mcPick(MC_ROUTE, u.route) : '', meal = st.meal, amt = (q) => mcDose(u, q);
  const on = st.list.filter((a) => a.on), extra = [];
  let main = '';
  if (mcBlank(u, st)) return { rt: '', main: '', extra, days: '', blank: true };
  if (mcLimit(u)) extra.push(mcLimit(u));
  const wk = u.fm === 'week' ? mcWk(u) : null, week = !wk ? '' : wk.set ? T(`每週${MC_WD.filter((d) => u.wd.includes(d[0])).map((d) => d[1]).join('、')}`, `Every ${MC_WD.filter((d) => u.wd.includes(d[0])).map((d) => d[2]).join(', ')}`) : mcWeekly(wk.n);
  if (wk && !on.length) main = [week, amt(u.qty) ? T(`每次 ${amt(u.qty)}`, `${amt(u.qty)} each time`) : '', meal].filter(Boolean).join(T('，', ', '));
  else if (mcUsesSlots(u) && on.length) {
    const day = on.filter((a) => a.k !== 'b'), hs = on.find((a) => a.k === 'b');
    const pre = wk ? week + T(wk.set ? '' : '，', ', ') : u.pr ? T('需要時，', 'When needed, ') : T('每天', 'Every day, ');
    if (on.every((a) => mcSameQ(a.q, on[0].q))) {
      // QDAM PC & HS → 早上飯後及睡前；BID PC → 早、晚飯後
      const dayTxt = day.length === 1 ? T(MC_WHEN[day[0].k][0], MC_WHEN[day[0].k][2]) : day.map((a) => T(MC_WHEN[a.k][1], MC_WHEN[a.k][2])).join(T('、', ', '));
      const when = [day.length ? dayTxt + (meal ? T(meal, ` ${meal.toLowerCase()}`) : '') : '', hs ? T('睡前', 'bedtime') : ''].filter(Boolean).join(T('及', ' and '));
      main = T(`${pre}${when}${on.length > 1 ? '各' : ''} ${amt(on[0].q)}`, `${pre}${when}: ${amt(on[0].q)}${on.length > 1 ? ' each time' : ''}`);
    } else {
      // 1 tab QDAM + 2 tab QDPM PC + 1 tab HS → 早上 1 顆、晚上 2 顆（飯後）、睡前 1 顆
      const dp = day.map((a) => T(`${MC_WHEN[a.k][0]} ${amt(a.q)}`, `${amt(a.q)} in the ${MC_WHEN[a.k][2]}`)).join(T('、', ', ')) + (day.length && meal ? T(`（${meal}）`, ` (${meal.toLowerCase()})`) : '');
      main = pre + [dp, hs ? T(`睡前 ${amt(hs.q)}`, `${amt(hs.q)} at bedtime`) : ''].filter(Boolean).join(T('、', ', '));
    }
  } else if (u.fm === 'every' || u.fm === 'prn') {
    // Q8H → 每 8 小時 1 次；PRN → 需要時
    let f = mcFreq(u, st).replace(/\s*\([^)]*\)$/, '');
    if (u.fm === 'every' && u.evU === 'h' && f) f += T(' 1 次', '');
    if (u.fm === 'prn') f = T('需要時', 'When needed');
    main = [f, amt(u.qty) ? T(`每次 ${amt(u.qty)}`, `${amt(u.qty)} each time`) : '', meal].filter(Boolean).join(T('，', ', '));
  }
  const days = mcDaysText(u);
  return { rt, main, extra, days: days ? T(`共 ${days}`, `for ${days}`) : '' };
}
// one line for the editor list, the same words as the person's card
const MC_NO = () => T('還沒填多久用一次', 'How often is not filled in yet');
function mcSummary(u, st) {
  const w = mcSigWords(u, st);
  return [[w.rt, w.main].filter(Boolean).join(' '), ...w.extra, w.days].filter(Boolean).join(' · ');
}
// what it is for: typed freely, or taken from the list below the box
function mcPuDraw(inp, open) {
  const ul = inp.parentElement.querySelector('ul'), all = MC_PURPOSE.map((a) => T(a[0], a[1])), q = TW.fold(inp.value).trim(), hit = all.filter((x) => TW.fold(x).includes(q));
  const os = !open ? [] : !q || all.some((x) => TW.fold(x) === q) ? all : hit;
  ul.innerHTML = os.map((o, k) => `<li role="option" id="${ul.id}-${k}" aria-selected="${o === inp.value}">${esc(o)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></li>`).join('');
  ul.hidden = !os.length; inp.setAttribute('aria-expanded', String(!!os.length)); inp.removeAttribute('aria-activedescendant');
}
const mcPuPick = (inp, li) => { inp.value = li.textContent; inp.dispatchEvent(new Event('input', { bubbles: true })); mcPuDraw(inp, false); };
// the frequency picks, as a pharmacist writes them, and what each sets
const MC_FQ = [
  ['QD', '每天 1 次', { fm: 'every', ev: { n: '1', u: 'd' } }], ['QDAM', '每天早上', { fm: 'day', sl: ['m'] }], ['QDPM', '每天晚上', { fm: 'day', sl: ['e'] }], ['HS', '睡前', { fm: 'day', sl: ['b'] }],
  ['BID', '早、晚', { fm: 'day', sl: ['m', 'e'] }], ['TID', '早、中、晚', { fm: 'day', sl: ['m', 'n', 'e'] }], ['QID', '早、中、晚、睡前', { fm: 'day', sl: ['m', 'n', 'e', 'b'] }], ['BID&HS', '早、晚及睡前', { fm: 'day', sl: ['m', 'e', 'b'] }],
  ['QOD', '隔天 1 次', { fm: 'every', ev: { n: '2', u: 'd' } }], ['QW', '每週 1 次', { fm: 'week', wn: '1' }], ['BIW', '每週 2 次', { fm: 'week', wn: '2' }], ['TIW', '每週 3 次', { fm: 'week', wn: '3' }],
  ['Q4H', '每 4 小時', { fm: 'every', ev: { n: '4', u: 'h' } }], ['Q6H', '每 6 小時', { fm: 'every', ev: { n: '6', u: 'h' } }], ['Q8H', '每 8 小時', { fm: 'every', ev: { n: '8', u: 'h' } }], ['Q12H', '每 12 小時', { fm: 'every', ev: { n: '12', u: 'h' } }],
];
const MC_FQ_EN = { QD: 'once a day', QDAM: 'every morning', QDPM: 'every evening', HS: 'at bedtime', BID: 'morning and evening', TID: 'morning, noon and evening', QID: 'morning, noon, evening and bedtime', 'BID&HS': 'morning, evening and bedtime', QOD: 'every other day', QW: 'once a week', BIW: 'twice a week', TIW: 'three times a week', Q4H: 'every 4 hours', Q6H: 'every 6 hours', Q8H: 'every 8 hours', Q12H: 'every 12 hours' };
const MC_ML_SIG = [['', '—'], ['ac', 'AC'], ['pc', 'PC'], ['cc', 'with meals'], ['es', 'fasting']];
// sets the frequency, keeping the amount; set times keep their amounts where they stay, and so does "when needed" where it can
function mcApplyFq(it, key) {
  const p = (MC_FQ.find((a) => a[0] === key) || [])[2]; if (!p) return;
  const prn = it.fm === 'prn' || it.pr, week = mcUseOf(it, '').fm === 'week';
  const old = it.sl && typeof it.sl === 'object' ? it.sl : {}, q = it.n || '1';
  MC_FQ_KEYS.forEach((k) => { if (k !== 'sl' && !(k === 'wd' && week)) delete it[k]; });
  it.fm = p.fm;
  if (p.ev) it.ev = { ...p.ev };
  // no day of the week and no time of day is made up: both are left for somebody to pick
  if (p.wn) { it.wn = p.wn; if (!Array.isArray(it.wd) || it.wd.length !== +p.wn) it.wd = []; }
  it.sl = p.sl ? Object.fromEntries(p.sl.map((k) => [k, old[k] && mcNum(old[k]) ? old[k] : q])) : p.wn && week ? old : {};
  if (prn && mcCanPrn(mcUseOf(it, ''))) mcSetPrn(it, true, true);
}
const MC_FQ_KEYS = ['fm', 'ev', 'sl', 'wd', 'wn', 'pr', 'pi', 'pm'];
// every other day, weekly or monthly "when needed" is not a thing the card can say
const mcCanPrn = (u) => u.fm === 'day' || u.fm === 'prn' || (u.fm === 'every' && (u.evU === 'h' || (u.evU === 'd' && +u.evN === 1)));
/* When needed, on or off. BID as needed is "no more than twice a day", Q6H "at least 6 hours apart"; a time of day (at bedtime, or the times
   ticked on the person's card) stays a time of day. ab: the frequency was picked as shorthand */
function mcSetPrn(it, on, ab) {
  const u = mcUseOf(it, ''), key = mcFqKey(u, mcSlots(u)), n = MC_PRN_AB.indexOf(key), h = (key.match(/^Q(\d+)H$/) || [])[1];
  if (on) {
    if (h || (n > 0 && (ab || u.fm === 'every'))) { MC_FQ_KEYS.forEach((k) => delete it[k]); it.fm = 'prn'; if (h) it.pi = h; else { it.pm = String(n); it.pr = '1'; } }
    else if (u.fm === 'day' && mcSlots(u).n) it.pr = '1';
    else { MC_FQ_KEYS.forEach((k) => delete it[k]); it.fm = 'prn'; }
    return;
  }
  delete it.tq;
  if (u.fm === 'prn') { MC_FQ_KEYS.forEach((k) => delete it[k]); if (key) mcApplyFq(it, key); }
  else { delete it.pr; delete it.pm; delete it.pi; }
}
// which frequency pick the current dosing matches, if any
function mcFqKey(u, st) {
  const ks = st.list.filter((a) => a.on).map((a) => a.k).join(''), hr = (n) => ([4, 6, 8, 12].includes(+n) ? `Q${+n}H` : '');
  if (u.fm === 'every') return u.evU === 'h' ? hr(u.evN) : { '1d': 'QD', '2d': 'QOD' }[`${+u.evN}${u.evU}`] || '';
  if (u.fm === 'day') return { m: 'QDAM', e: 'QDPM', b: 'HS', me: 'BID', mne: 'TID', mneb: 'QID', meb: 'BID&HS' }[ks] || '';
  if (u.fm === 'week') return ['', 'QW', 'BIW', 'TIW'][mcWk(u).n] || '';
  return mcPrnAb(u) || hr(u.pi);
}
// reads a typed Sig: 1 tab PO BID PC x28, 1# QD, 0.5 tab QDAM, 1 QDAM + 2 QDPM PC, Q6H PRN max 4, 1 tab QW Mon, TIDPC, 早晚飯後各一顆, 早1顆晚2顆。
// What it cannot read is always named, never left out in silence
const MC_P_UNIT = { TAB: '顆', TABS: '顆', T: '顆', '#': '顆', CAP: '粒', CAPS: '粒', PACK: '包', PACKS: '包', PK: '包', ML: 'mL', PUFF: '噴', PUFFS: '噴', GTT: '滴', GTTS: '滴', DROP: '滴', DROPS: '滴', PATCH: '片', AMP: '支', VIAL: '支', IU: '單位', U: '單位', UNIT: '單位', UNITS: '單位', 顆: '顆', 粒: '粒', 包: '包', 噴: '噴', 滴: '滴', 片: '片', 支: '支', 單位: '單位', 匙: '匙', 格: '格', 條: '條' };
const MC_P_RT = { PO: '口服', EXT: '外用', TOP: '外用', SL: '舌下', INHL: '吸入', INH: '吸入', OPH: '點眼', OU: '點雙眼', OD: '點右眼', OS: '點左眼', OTIC: '點耳', AU: '點雙耳', AD: '點右耳', AS: '點左耳', NASAL: '點鼻', PR: '塞劑', RECT: '塞劑', SUPP: '塞劑', INJ: '注射', IM: '注射', IV: '注射', SC: '注射', SQ: '注射' };
const MC_P_SLOT = { QDAM: 'm', QAM: 'm', AM: 'm', QNOON: 'n', NOON: 'n', QDPM: 'e', QPM: 'e', PM: 'e', QN: 'e', HS: 'b', QHS: 'b', QDHS: 'b' };
const MC_P_DAYS = { BID: ['m', 'e'], TID: ['m', 'n', 'e'], QID: ['m', 'n', 'e', 'b'] };
const MC_P_WD = { MON: '1', TUE: '2', WED: '3', THU: '4', FRI: '5', SAT: '6', SUN: '7' };
const MC_P_EVERY = { QD: ['1', 'd'], QOD: ['2', 'd'], QW: ['1', 'w'], QM: ['1', 'm'] };
// several written as one word (TIDPC, BIDPC&HS, HSPRN, QDAC, Q6HPRN), taken apart; null when some of it is not known
const MC_ATOM = /QDAM|QDPM|QDHS|QNOON|QAM|QPM|QHS|QOD|QID|TID|BID|TIW|BIW|Q\d+[HDWM]|QN|QD|QW|QM|HS|AC|PC|CC|PRN|X\d+D?/y;
function mcAtoms(t) {
  const out = []; let at = 0;
  while (at < t.length) { MC_ATOM.lastIndex = at; const m = MC_ATOM.exec(t); if (!m) return null; out.push(m[0]); at += m[0].length; }
  return out.length > 1 ? out : null;
}
const ZH_NUM = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const zhNum = (s) => { const m = s.match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/); return m ? (m[1] ? ZH_NUM[m[1]] : 1) * 10 + (m[2] ? ZH_NUM[m[2]] : 0) : s.length === 1 && ZH_NUM[s] ? ZH_NUM[s] : s; };
// the Chinese on a medicine bag, put into the shorthand above, in the same order. miss: what has no place on the card
function mcSigZh(s, miss) {
  const skip = (m) => { miss.push(m.trim()); return ' '; }, times = (list) => (m, n) => (list[n] ? ` ${list[n]} ` : skip(m)), DO = '(?:服用|使用|服|吃|用|各)?\\s*';
  const R = (re, to) => { s = s.replace(new RegExp(re, 'g'), to); };
  s = s.replace(/星期|禮拜/g, '週').replace(/周/g, '週');
  s = s.replace(/每?週((?:[一二三四五六日]|天)(?:[、,和及\/\s]*週?[一二三四五六日])*)(?!\s*[次顆粒錠包片天日週個])/g, (m, d) => ' W' + [...d].map((c) => '一二三四五六日'.indexOf(c === '天' ? '日' : c) + 1).filter(Boolean).join('') + ' ');
  s = s.replace(/[一二兩三四五六七八九十]+(?=\s*(?:天|日|次|顆|粒|錠|片|包|支|滴|噴|個|週|月|小時|分鐘|毫升|cc|c\.c|ml|下|吸|匙|單位|格|條|[-~至到]\s*[一二兩三四五六七八九十]))/gi, (m) => String(zhNum(m)));
  s = s.replace(/([-~至到])\s*([一二兩三四五六七八九十])(?=\s*[顆粒錠片包支滴噴次])/g, (m, a, b) => a + zhNum(b));
  s = s.replace(/(\d+)\s*([顆粒錠包片支])半/g, '$1.5$2').replace(/半\s*(?=[顆粒錠包片支匙])/g, '0.5');
  R('(?:(?:每|1)\\s*[天日]\\s*)?(?:最多|不超過|至多|上限)\\s*(\\d+)\\s*次', ' MAX$1 ');
  R('(?:最多|不超過|至多|上限)\\s*\\d+\\s*[顆粒錠包片]', skip);
  R('(?:每|1)\\s*[天日週]\\s*' + DO + '\\d+\\s*[-~至到]\\s*\\d+\\s*次', skip);
  R('(?:每|1)\\s*[天日]\\s*' + DO + '(\\d+)\\s*次', times({ 1: 'QD', 2: 'BID', 3: 'TID', 4: 'QID' }));
  R('(?:每|1)\\s*個?週\\s*' + DO + '(\\d+)\\s*次', times({ 1: 'QW', 2: 'BIW', 3: 'TIW' }));
  R('(?:每|1)\\s*個?月\\s*' + DO + '(\\d+)\\s*次', times({ 1: 'QM' }));
  R('(每隔|每|間隔)?\\s*(\\d+)\\s*(?:[-~至到]\\s*(\\d+)\\s*)?個?小時\\s*' + DO + '(1\\s*次)?', (m, a, n, to, once) => (to || !(a || once) ? skip(m) : ` Q${n}H `));
  R('每隔\\s*[2-9]\\s*[天日]', skip);
  R('(?:每隔\\s*1|隔|每\\s*2)\\s*[天日]\\s*' + DO + '(?:1\\s*次)?|2\\s*[天日]\\s*' + DO + '1\\s*次', ' QOD ');
  R('每\\s*(\\d+)\\s*[天日]\\s*' + DO + '(?:1\\s*次)?|(\\d+)\\s*[天日]\\s*' + DO + '1\\s*次', (m, a, b) => ` Q${a || b}D `);
  R('每\\s*(\\d+)\\s*個?週\\s*' + DO + '(?:1\\s*次)?|(\\d+)\\s*個?週\\s*' + DO + '1\\s*次', (m, a, b) => ` Q${a || b}W `);
  R('每\\s*(\\d+)\\s*個月\\s*' + DO + '(?:1\\s*次)?|(\\d+)\\s*個月\\s*' + DO + '1\\s*次', (m, a, b) => ` Q${a || b}M `);
  R('每\\s*週', ' QW '); R('每\\s*個?月', ' QM '); R('每\\s*[天日]|天天', ' QD ');
  R('\\d+\\s*個月(?:份|量)?', skip);
  R('(?:共|連續|連)?' + DO + '(\\d+)\\s*[天日]\\s*(?:份|量)?', ' X$1 ');
  R('(?:共|連續|連)?' + DO + '(\\d+)\\s*個?週\\s*(?:份|量)?', (m, n) => ` X${n * 7} `);
  R('有?(?:需要|必要)時(?:再|才)?(?:服用|使用|吃|用)?', ' PRN ');
  R('[\\u4e00-\\u9fff]{0,3}(?:痛|癢|燒|眠|暈|吐|咳|瀉|喘|敏|舒服)時(?:再|才)?(?:服用|使用|吃|用)?', (m) => skip(m) + ' PRN ');
  R('(飯|餐|食)\\s*([前後])\\s*(\\d+)\\s*(?:分鐘|小時)', (m, a, b, c) => { miss.push(c + (/小時/.test(m) ? T(' 小時', ' h') : T(' 分鐘', ' min'))); return a + b; });
  R('(?:三|3)餐\\s*([前後]?)', (m, a) => ' TID ' + (a ? (a === '前' ? 'AC ' : 'PC ') : ''));
  R('([早中午晚])[餐飯]\\s*([前後]?)', (m, a, b) => a + (b ? (b === '前' ? ' AC ' : ' PC ') : ' '));
  R('[飯餐食]\\s*前', ' AC '); R('[飯餐食]\\s*後', ' PC '); R('隨[餐飯]|隨食物?|[與跟和](?:餐|食物)(?:併服|同服|一起吃?)?|[飯餐]中', ' CC '); R('空腹', ' ES ');
  R('(?:每晚|晚上)?\\s*(?:臨?睡覺?前|就寢前?)', ' HS '); R('下午|午夜|半夜|凌晨', skip);
  R('每?(?:早上|上午|早晨|清晨|早)', ' AM '); R('每?(?:中午|正午|午|中)', ' NOON '); R('每?(?:晚上|傍晚|夜間|晚)', ' PM ');
  s = s.replace(/(\d)\s*毫升/g, '$1 ML ').replace(/毫克|公絲/g, ' MG ').replace(/微克/g, ' MCG ').replace(/公克/g, ' G ').replace(/錠/g, '顆');
  R('舌下(?:含服|含)?', ' SL '); R('吸入', ' INHL '); R('吸\\s*(\\d+)\\s*[下吸]?', ' $1噴'); R('(\\d)\\s*[下吸]', '$1噴');
  R('(?:點|滴)?[雙兩]眼', ' OU '); R('(?:點|滴)?右眼', ' OD '); R('(?:點|滴)?左眼', ' OS '); R('[點滴]?眼睛?', ' OPH ');
  R('(?:點|滴)?[雙兩]耳', ' AU '); R('(?:點|滴)?右耳', ' AD '); R('(?:點|滴)?左耳', ' AS '); R('[點滴]?耳朵?', ' OTIC '); R('[點滴噴]鼻|鼻噴|鼻孔', ' NASAL ');
  R('塞劑|塞?肛門塞?|肛塞', ' PR '); R('(?:皮下|肌肉|靜脈)?注射|打針?', ' INJ '); R('(?:於|在)?患[部處]|外用|塗抹|塗|擦|抹|貼', ' EXT '); R('適量', ' 適量 '); R('口服|內服', ' PO ');
  R('每次|1\\s*次(?=\\s*[\\d各服吃用])|服用|使用|各|服|吃|用|請|再|及|和|與|還有|[。；：！]', ' ');
  R('(\\d+)\\s*次', (m, n) => (n === '1' ? ' ONCE ' : skip(m)));
  return s.replace(/(\d)\s*(顆|粒|包|噴|滴|片|支|單位|匙|格|條)/g, '$1 $2 ').replace(/(\d)(?=[\u4e00-\u9fff])/g, '$1 ').replace(/([\u4e00-\u9fff])(?=\d)/g, '$1 ');
}
function mcParseSig(text, form) {
  const bad = [];
  let src = String(text || '').normalize('NFKC');
  if (/[\u4e00-\u9fff]/.test(src)) src = mcSigZh(src, bad);
  src = src.replace(/\bQ?W([1-7](?:\s*[,.\/]\s*[1-7])+)(?!\d)/ig, (m, d) => ' W' + d.replace(/\D/g, ''))
    .replace(/(\d)\s*c\.?c\.?(?![a-z])/ig, '$1 ML ').replace(/×/g, ' x ').replace(/(\d+)\s*\/\s*(\d+)/g, '$1⁄$2').replace(/\/\s*day\b/ig, ' ')
    .replace(/\b(?:once|1 time)\s+(?:a\s+day|daily)\b|\bevery\s+day\b/ig, ' QD ').replace(/\b(?:twice|2 times|two times)\s+(?:a\s+day|daily)\b/ig, ' BID ').replace(/\b(?:three|3)\s+times\s+(?:a\s+day|daily)\b/ig, ' TID ').replace(/\b(?:four|4)\s+times\s+(?:a\s+day|daily)\b/ig, ' QID ').replace(/\bdaily\b/ig, ' QD ')
    .replace(/\bevery\s+(\d+)\s*(?:h|hrs?|hours?)\b/ig, ' Q$1H ').replace(/\b(?:at\s+)?bedtime\b/ig, ' HS ').replace(/\bas\s+needed\b/ig, ' PRN ').replace(/\bbefore\s+meals?\b/ig, ' AC ').replace(/\bafter\s+meals?\b/ig, ' PC ')
    .replace(/\bwith\s+meals?\b/ig, ' CC ').replace(/\bempty\s+stomach\b/ig, ' ES ').replace(/\bfasting\b/ig, ' ES ').replace(/(\d)\s*[~至到]\s*(?=\d)/g, '$1-').replace(/(\d)\s*#/g, '$1 # ').replace(/[&+,()\/;、]/g, ' ');
  const num = (t) => { const m = t.match(/^(\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?|\d+⁄\d+|\d*½)$/); return m ? m[1].replace('⁄', '/') : null; };
  // the words, with run-together ones apart and an amount kept beside its unit
  const words = src.split(/\s+/).filter(Boolean).flatMap((w) => mcAtoms(w.toUpperCase()) || [w]), toks = [];
  const STR = /^(MG|MCG|UG|G|GM)$/;
  for (let i = 0; i < words.length; i++) {
    const raw = words[i], t = raw.toUpperCase(), m = t.match(/^(\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?|\d+⁄\d+)(#|TABS?|T|CAPS?|PACKS?|ML|PUFFS?|GTTS?|PATCH|AMP|IU|U|UNITS?|MG|MCG|UG|GM?)$/), n = num(t);
    if (m) { toks.push({ raw, q: m[1].replace('⁄', '/'), u: m[2] }); continue; }
    if (n != null) { const nx = (words[i + 1] || ''), nu = nx.toUpperCase(); if (MC_P_UNIT[nu] || STR.test(nu)) { toks.push({ raw: raw + ' ' + nx, q: n, u: nu }); i++; } else toks.push({ raw, q: n }); continue; }
    toks.push(raw === '適量' ? { raw, q: raw } : { raw, t });
  }
  let rt = '', un = '', glob = null, str = null, pending = null, days = '', prn = false, every = null, everyH = '', max = '', wantDays = false, wantMax = false, weekAb = '', once = false;
  const slotQ = {}, daySl = new Set(), wd = [];
  let dayAb = '', named = false;        // BID, or the times by name
  const slotOf = (x) => (x.t ? (MC_P_SLOT[x.t] ? [MC_P_SLOT[x.t]] : MC_P_DAYS[x.t]) : null), often = (x) => !!(slotOf(x) || (x.t && (MC_P_EVERY[x.t] || x.t === 'PRN' || /^(Q\\d+[HDWM]|BIW|TIW|Q?W[1-7]+)$/.test(x.t))));
  // 30 顆 早晚各一顆: the first is how many were given out, not the dose
  { const am = toks.map((x, i) => (x.q && x.u && !STR.test(x.u) ? i : -1)).filter((i) => i >= 0), fr = toks.map((x, i) => (often(x) ? i : -1)).filter((i) => i >= 0); if (am.length > 1 && fr.length && ((am[0] < fr[0] && am[am.length - 1] > fr[fr.length - 1]) || am[1] < fr[0])) bad.push(toks.splice(am[0], 1)[0].raw); }
  // 早1顆晚2顆 names the time first, 1 QDAM + 2 QDPM the amount first
  const s0 = toks.findIndex(slotOf), a0 = toks.findIndex((x, i) => x.q && !(i && /^(X|MAX)$/.test(toks[i - 1].t || ''))), post = s0 >= 0 && a0 > s0;
  // 早餐前…晚餐後…: the card has one line for meals, so two different ones are named instead
  const meals = new Set(), setMeal = (x) => meals.add(x.toLowerCase());
  let group = [], filled = false, freq = false;
  toks.forEach((x, j) => {
    const { raw, t } = x; let m;
    if (x.q) {
      if (!x.u && /^\d+$/.test(x.q)) {
        if (wantDays) { days = x.q; wantDays = false; return; }
        if (wantMax) { max = x.q; wantMax = false; return; }
        if (toks[j + 1] && /^(D|DAY|DAYS)$/.test(toks[j + 1].t || '')) { days = x.q; return; }
      }
      wantDays = wantMax = false;
      if (x.u && STR.test(x.u)) { if (str) bad.push(raw); else str = x; return; }        // 500 mg: the amount only when no other is given
      const last = j === toks.length - 1;
      if (!x.u && /^\d+$/.test(x.q) && freq && !(post && group.length && !filled && +x.q < 5)) {
        // a bare number after how often: the days when the amount is known and nothing follows; else an amount, if it can be one
        if (glob != null) { if (last && !days && !(toks[j - 1].q && !toks[j - 1].u)) { days = x.q; return; } if (last || !post) { if (last) { bad.push(raw); return; } } }
        else if (+x.q > 4) { bad.push(raw); return; }
      }
      if (x.u) un = un || MC_P_UNIT[x.u] || '';
      if (post) {
        if (!group.length || filled) { if (glob == null) glob = x.q; else if (x.q !== glob) bad.push(raw); return; }
        group.forEach((k) => (slotQ[k] = x.q)); filled = true; if (glob == null) glob = x.q; return;
      }
      if (pending != null && pending !== glob) bad.push(pending);
      pending = x.q; if (glob == null) glob = x.q; return;
    }
    if (often(x)) freq = true;
    if (t === 'X') { wantDays = true; return; }
    if (/^(D|DAY|DAYS)$/.test(t) && j && toks[j - 1].q) return;
    if ((m = t.match(/^X(\d+)D?$/)) || (m = t.match(/^(\d+)(?:D|DAYS?)$/))) { days = m[1]; wantDays = false; return; }
    if ((m = t.match(/^MAX(\d+)?$/))) { if (m[1]) max = m[1]; else wantMax = true; return; }
    if ((m = t.match(/^(AC|PC)(\d+)(MINS?|M)?$/))) { setMeal(m[1]); bad.push(m[2] + T(' 分鐘', ' min')); return; }
    if (MC_P_UNIT[t] || MC_P_UNIT[raw]) { un = un || MC_P_UNIT[t] || MC_P_UNIT[raw]; return; }
    if (MC_P_RT[t]) { rt = MC_P_RT[t]; return; }
    const sl = slotOf(x);
    if (sl) {
      sl.forEach((k) => daySl.add(k)); if (MC_P_DAYS[t]) dayAb = t; else named = true;
      if (post) { if (filled) { group = []; filled = false; } group.push(...sl); }
      else if (MC_P_SLOT[t]) { if (pending != null) slotQ[sl[0]] = pending; pending = null; }
      return;
    }
    if (MC_P_EVERY[t]) { every = MC_P_EVERY[t]; return; }
    if ((m = t.match(/^Q(\d+)([HDWM])$/))) { if (m[2] === 'H') everyH = m[1]; every = [m[1], m[2].toLowerCase()]; return; }
    if (t === 'BIW' || t === 'TIW') { weekAb = t; return; }
    if (t === 'PRN') { prn = true; return; }
    if (t === 'AC' || t === 'PC' || t === 'CC' || t === 'ES') { setMeal(t); return; }
    if ((m = t.match(/^Q?W([1-7]+)$/)) || /^(?:Q?W[1-7]){2,}$/.test(t)) { wd.push(...t.replace(/\D/g, '')); return; }
    if (MC_P_WD[t.slice(0, 3)] && /^[A-Z]{3,9}$/.test(t)) { wd.push(MC_P_WD[t.slice(0, 3)]); return; }
    if (t === 'ONCE') { once = true; return; }
    bad.push(raw);
  });
  if (once && !freq) bad.push(T('1 次', 'once'));
  if (!post && pending != null && pending !== glob) bad.push(pending);
  if (str) { if (glob == null) { glob = str.q; un = { MG: 'mg', MCG: 'mcg', UG: 'mcg' }[str.u] || 'g'; Object.keys(slotQ).forEach((k) => delete slotQ[k]); } else bad.push(str.raw); }
  const p = {};
  if (rt) p.rt = rt;
  // "#" and 顆 say how many, not that it is a tablet: a capsule stays a capsule, a sachet a sachet
  if (un === '顆' && form && !/\bTABS?\b|\dT\b/i.test(src)) { const d = mcDefUnit(form); if (d === '粒' || d === '包') un = d; }
  if (un) p.un = un;
  if (glob != null) p.n = glob;
  p.ml = meals.size === 1 ? [...meals][0] : '';
  if (meals.size > 1) bad.push(MC_MEAL.filter((a) => meals.has(a[0])).map((a) => T(a[1], a[2])).join(T('、', ', ')));
  p.d = days;
  // 每天早上: the time of day says more than once a day
  if (every && every[0] === '1' && every[1] === 'd' && daySl.size) every = null;
  const slots = MC_SLOT.map(([k]) => k).filter((k) => daySl.has(k)), q = (k) => slotQ[k] ?? glob ?? '';
  const setSl = () => Object.fromEntries(slots.map((k) => [k, q(k)])), said = () => slots.map((k) => T(MC_WHEN[k][1], MC_WHEN[k][2])).join(T('、', ', '));
  const weekly = wd.length || weekAb || (every && every[0] === '1' && every[1] === 'w'), daily = !!every && every[0] === '1' && every[1] === 'd';
  // what the card cannot say together is named, never dropped: a weekly drug "when needed", a time of day beside every 8 hours
  if (prn && (weekly || (every && every[1] !== 'h' && !daily))) { bad.push('PRN'); prn = false; }
  if (prn && everyH) { p.fm = 'prn'; p.pi = everyH; p.pm = max; if (slots.length) bad.push(said()); }
  else if (prn && ((dayAb && !named && !Object.keys(slotQ).length) || daily)) { p.fm = 'prn'; p.pm = max || String(MC_PRN_AB.indexOf(dayAb || 'QD')); p.pr = '1'; }
  else if (prn && slots.length) { p.fm = 'day'; p.sl = setSl(); p.pr = '1'; p.pm = max; }
  else if (prn) { p.fm = 'prn'; p.pm = max; }
  // no weekday and no time of day is made up when none was written
  else if (weekly) { p.fm = 'week'; p.wd = MC_WD.map((x) => x[0]).filter((x) => wd.includes(x)); p.wn = weekAb ? (weekAb === 'BIW' ? '2' : '3') : p.wd.length ? '' : '1'; p.sl = setSl(); }
  else if (every) { p.fm = 'every'; p.ev = { n: every[0], u: every[1] }; if (slots.length) bad.push(said()); }
  else if (slots.length) { p.fm = 'day'; p.sl = setSl(); }
  if (p.fm) ['pr', 'pi', 'pm', 'wn'].forEach((k) => { if (p[k] == null) p[k] = ''; });
  return { p, bad, any: words.length > 0 && (Object.keys(p).length > 2 || !!p.ml || !!p.d) };
}
let mcOpen = -1;          // the drug whose editor is open
/* the card travels inside a link: only after the #, so it never reaches a server */
const MC_QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
// the order is part of every link and QR code already given out: a new key goes at the end
const MC_KEYS = ['c', 'rt', 'un', 'n', 'sl', 'ml', 'd', 'fm', 'ev', 'wd', 'pi', 'pm', 'pu', 'se', 'u', 'pr', 'wn', 'bad', 'tq'];
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
const mcPipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
// the link holds each drug as a short list in MC_KEYS order, with route, unit and purpose as their place in the
// pick lists, so the QR code stays sparse enough to scan ('y' squeezed, 'k' plain; older 'z' and 'j' links still open)
const MC_ENUM = { rt: () => MC_ROUTE, un: () => MC_UNIT, pu: () => MC_PURPOSE };
const mcSlim = (x) => {
  const a = MC_KEYS.map((k) => {
    const v = x[k];
    if (k === 'pu' && v === '') return '-';
    if (v == null || v === '') return '';
    if (MC_ENUM[k]) { const j = MC_ENUM[k]().findIndex((o) => o[0] === v || o[1] === v); return j < 0 ? String(v) : j; }
    if (k === 'sl') return Object.keys(v).length ? v : '';
    if (k === 'ev') return v.n ? [v.n, v.u] : '';
    if (k === 'wd') return v.join('');
    return v;
  });
  while (a.length > 1 && a[a.length - 1] === '') a.pop();
  return a;
};
const mcFat = (a) => Object.fromEntries(MC_KEYS.map((k, j) => {
  const v = a[j];
  if (v === '' || v == null) return null;
  if (k === 'pu' && v === '-') return [k, ''];
  if (MC_ENUM[k] && typeof v === 'number') { const o = MC_ENUM[k]()[v]; return o ? [k, o[0]] : null; }
  if (k === 'ev') return Array.isArray(v) ? [k, { n: v[0], u: v[1] }] : null;
  if (k === 'wd') return [k, String(v).split('')];
  return [k, v];
}).filter(Boolean));
async function mcPack() {
  const m = mc();
  const data = [m.title || '', m.date || '', m.ver === 'pro' ? 1 : 0, Math.max(0, MC_TPL.findIndex((a) => a[0] === m.tpl)), m.items.map(mcSlim)];
  const raw = new TextEncoder().encode(JSON.stringify(data));
  // squeezed where the browser can, so the code stays small enough to scan
  if (typeof CompressionStream === 'function') { try { return 'y' + b64u(await mcPipe(raw, new CompressionStream('deflate-raw'))); } catch (e) { /* plain below */ } }
  return 'k' + b64u(raw);
}
async function mcUnpack(t) {
  const bytes = unb64u(t.slice(1));
  const raw = 'zy'.includes(t[0]) ? await mcPipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
  let d = JSON.parse(new TextDecoder().decode(raw));
  if ('yk'.includes(t[0])) {
    if (!Array.isArray(d)) throw new Error('not a card');
    d = { t: d[0], d: d[1], v: d[2] === 1 ? 'pro' : 'pub', s: (MC_TPL[d[3]] || MC_TPL[0])[0], i: (Array.isArray(d[4]) ? d[4] : []).filter(Array.isArray).map(mcFat) };
  }
  // only what a card holds, in the shapes it holds them
  const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
  const items = (Array.isArray(d.i) ? d.i : []).slice(0, MC_MAX).filter((x) => x && /^[A-Z0-9]{10}$/.test(x.c)).map((x) => {
    const o = { c: x.c, u: str(x.u, 60) };
    ['rt', 'un', 'n', 'ml', 'd', 'fm', 'pi', 'pm', 'tq'].forEach((k) => { if (x[k] != null) o[k] = str(x[k], 16); });
    ['pr', 'wn'].forEach((k) => { if (/^[1-7]$/.test(x[k])) o[k] = String(x[k]); });
    if (x.pu != null) o.pu = str(x.pu, 40);
    if (x.se != null) o.se = str(x.se, 90);
    if (x.bad) o.bad = str(x.bad, 60);
    if (x.sl && typeof x.sl === 'object') o.sl = Object.fromEntries(Object.entries(x.sl).filter(([k]) => 'mneb'.includes(k) && k.length === 1).map(([k, v]) => [k, str(v, 6)]));
    if (x.ev && typeof x.ev === 'object') o.ev = { n: str(x.ev.n, 3), u: str(x.ev.u, 1) };
    if (Array.isArray(x.wd)) o.wd = x.wd.map((v) => str(v, 1)).filter((v) => /^[1-7]$/.test(v));
    return o;
  });
  return { title: str(d.t, 40), date: /^\d{4}-\d\d-\d\d$/.test(d.d) ? d.d : '', ver: d.v === 'pro' ? 'pro' : 'pub', tpl: MC_TPL.some((a) => a[0] === d.s) ? d.s : 'std', items };
}
const mcLink = async () => `${location.origin}${location.pathname}#mc=${await mcPack()}`;
let mcQrKey = '', mcQrM = null;
async function mcQrMatrix() {
  const url = await mcLink();
  if (url === mcQrKey && mcQrM) return mcQrM;
  await RT.loadScript(MC_QR_LIB);
  const q = new window.QRCode(document.createElement('div'), { text: url, width: 64, height: 64, correctLevel: window.QRCode.CorrectLevel.L })._oQRCode, n = q.getModuleCount();
  mcQrKey = url; mcQrM = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (__, c) => q.isDark(r, c)));
  return mcQrM;
}
async function mcQrFill(root) {
  const fig = root.querySelector('[data-mcqr]'); if (!fig) return;
  try {
    const m = await mcQrMatrix(), n = m.length;
    let d = ''; m.forEach((row, r) => row.forEach((on, c) => { if (on) d += `M${c + 1} ${r + 1}h1v1h-1z`; }));
    fig.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 ${n + 2} ${n + 2}" shape-rendering="crispEdges" role="img" aria-label="${T('這張用藥卡的 QR code', 'QR code for this card')}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111827"/></svg>`);
  } catch (e) { fig.remove(); }   // offline the first time: the card goes without it
}
// a card that arrived in a link: opened straight away on an empty card, offered otherwise
let mcIn = null;
async function mcReceive(t) {
  try { mcIn = await mcUnpack(t); } catch (e) { RT.toast(T('這個用藥卡連結無法讀取', 'This card link could not be read'), 4000); return; }
  history.replaceState(history.state, '', location.pathname + location.search);
  if (!mcIn.items.length) { mcIn = null; return; }
  if (!mc().items.length) mcTake();
  if (S.view === 'card') renderCard(); else setView('card');
}
function mcTake() {
  const m = mc(); Object.assign(m, { title: mcIn.title, date: mcIn.date, ver: mcIn.ver, tpl: mcIn.tpl || 'std', items: mcIn.items }); mcIn = null; mcOpen = -1; save(); mcBadge();
}
// what was last taken off the card: [index, drug] pairs, put back where they were
let mcUndo = null, mcUndoT = 0;
function mcRemoved(pairs, text) {
  mcUndo = { pairs, text }; clearTimeout(mcUndoT);
  mcUndoT = setTimeout(() => { mcUndo = null; document.querySelector('#vCard .mc-undo')?.remove(); }, 15000);
}
const mcUndoHTML = () => (mcUndo ? `<div class="mc-undo" role="status"><span>${esc(mcUndo.text)}</span><button type="button" class="small" data-mcundo="1">${T('復原', 'Undo')}</button><button type="button" class="small x" data-mcundo="0" aria-label="${T('關閉', 'Dismiss')}">✕</button></div>` : '');
function mcPutBack() {
  if (!mcUndo) return; const m = mc();
  mcUndo.pairs.forEach(([k, x]) => { if (m.items.length < MC_MAX && !m.items.some((y) => y.c === x.c)) m.items.splice(Math.min(k, m.items.length), 0, x); });
  mcUndo = null; clearTimeout(mcUndoT); mcOpen = -1; save(); mcBadge();
}
// adding from the card itself: the first matches for a name or a code, reimbursed first
function mcFind(q) {
  q = String(q || '').trim(); if (!nhiD || q.length < 2) return [];
  let rs; try { rs = batchMatch(q).rows; } catch (e) { return []; }
  const seen = new Set();
  // a name that starts with what was typed comes first, then the reimbursed ones
  const k = TW.fold(q), head = (r) => +!TW.fold(String(r[N.zh] || '').normalize('NFKC').replace(/^["“「][^"”」]{1,16}["”」]\s*/, '')).startsWith(k) && +!TW.fold(r[N.en] || '').startsWith(k);
  return rs.slice().sort((a, b) => head(a) - head(b) || batchPaidFirst(a, b)).filter((r) => !seen.has(r[N.code]) && seen.add(r[N.code])).slice(0, 8);
}
const mcAddBox = () => `<div class="mc-add"><label for="mcAddQ" class="sr-only">${T('加入藥品', 'Add a medicine')}</label><input type="search" id="mcAddQ" autocomplete="off" enterkeyhint="search" placeholder="${T('＋ 輸入藥名或健保代號加入', '+ Type a name or NHI code to add')}" aria-controls="mcSug" aria-autocomplete="list"><ul class="mc-sug" id="mcSug" role="listbox" hidden></ul></div>`;
function mcSugDraw(q) {
  const ul = $('mcSug'); if (!ul) return;
  const rs = mcFind(q), shown = String(q || '').trim().length >= 2;
  ul.hidden = !shown;
  if (!shown) { ul.innerHTML = ''; return; }
  ul.innerHTML = rs.length ? rs.map((r) => { const on = mcHas(r[N.code]); return `<li role="option" aria-selected="false"><button type="button" data-mcpick="${esc(r[N.code])}"${on ? ' disabled' : ''}><b>${esc(nmR(r))}</b><small>${esc([ingTidy(r[N.ingredient]), sizeOf(r), r[N.code]].filter(Boolean).join(' · '))}${r[N.price] > 0 ? '' : T(' · 未給付', ' · not reimbursed')}</small>${on ? `<em>${T('已在卡上', 'On the card')}</em>` : ''}</button></li>`; }).join('')
    : `<li class="none">${nhiD ? T('找不到，試試成分名或健保代號', 'Nothing found; try the ingredient or the NHI code') : T('資料載入中…', 'Loading…')}</li>`;
}
async function mcPickAdd(code) {
  const { added, full, dups } = mcAdd([code]);
  RT.toast(added ? T('已加入', 'Added') + (dups.length ? ' · ' + mcDupMsg(dups) : '') : full ? T(`用藥卡最多 ${MC_MAX} 項`, `Up to ${MC_MAX} items`) : '', dups.length ? 6000 : 2000);
  await mcRefocus('#mcAddQ');
}
let mcPane = 'ed', mcSugT = 0;        // on a phone: the editor or the card
// the picks under the Sig box: route, frequency, food, amount and days, all in shorthand
// on a phone the long rows show the usual picks and the one chosen; the rest wait behind More
const MC_COMMON = { rt: new Set(['口服', '外用', '舌下', '吸入', '點眼']), fq: new Set(['QD', 'QDAM', 'QDPM', 'HS', 'BID', 'TID', 'QID']), fp: new Set(['QD', 'QOD', 'QW']), un: new Set(['顆', '粒', '包', 'mL']) };
const mcAllRows = new Set();
function mcPk(x, i, form, name) {
  const u = mcUseOf(x, form), st = mcSlots(u), nm = esc(name), fq = mcFqKey(u, st);
  const radio = (group, attr, list, on, keep) => list.map(([k, label, title]) => `<label class="mc-chip${keep && !keep.has(k) && !on(k) ? ' x' : ''}"${title ? ` title="${esc(title)}"` : ''}><input type="radio" name="${group}-${i}" ${attr}="${esc(k)}" data-i="${i}"${on(k) ? ' checked' : ''}><span>${esc(label)}</span></label>`).join('');
  const stepper = (key, v, label) => `<span class="mc-stp"><button type="button" data-mcstep="${key}" data-dir="-1" data-i="${i}" aria-label="${nm} ${label} ${T('減少', 'less')}">−</button><input type="text" inputmode="decimal" ${key === 'n' ? `data-mcf="n"` : `data-mcsq="${key.slice(2)}"`} data-i="${i}" value="${esc(v)}" maxlength="6" aria-label="${nm} ${label}"><button type="button" data-mcstep="${key}" data-dir="1" data-i="${i}" aria-label="${nm} ${label} ${T('增加', 'more')}">+</button></span>`;
  const on = st.list.filter((a) => a.on), same = on.every((a) => mcSameQ(a.q, on[0].q)), slotMode = mcUsesSlots(u) && on.length;
  const each = slotMode ? (same ? on[0].q : '') : u.qty;
  const rtKey = MC_ROUTE.find((a) => a[0] === u.route || a[1] === u.route), unKey = MC_UNIT.find((a) => a[0] && (a[0] === u.unit || a[1] === u.unit));
  const row = (label, body, key) => { const more = key && / class="mc-chip x"/.test(body); return `<div class="mc-qr mc-pr${more && mcAllRows.has(key) ? ' all' : ''}"${key ? ` data-mcrow="${key}"` : ''}><span class="mc-rl">${label}</span><span class="mc-cs">${body}${more ? `<button type="button" class="mc-chip mc-mo" data-mcmo="${key}" aria-expanded="${mcAllRows.has(key)}">${mcAllRows.has(key) ? T('收起', 'Less') : T('更多…', 'More…')}</button>` : ''}</span></div>`; };
  const pub = !mcPro(), prnOn = u.fm === 'prn' || u.pr, tick = (attr, k, label, o, off) => `<label class="mc-chip"><input type="checkbox" ${attr}="${k}" data-i="${i}"${o ? ' checked' : ''}${off ? ' disabled' : ''}><span>${label}</span></label>`;
  const slotCards = `<div class="mc-qr">${MC_SLOT.map(([k, zh, e]) => { const q = mcSlotQty(u, k), o = !!q && mcNum(q) !== 0; return `<div class="mc-sc s-${k}${o ? ' on' : ''}"><span class="mc-sl">${pub ? T(zh, e) : `${MC_SL_AB[k]} <small>${T(zh, e)}</small>`}</span>${stepper(`s:${k}`, o ? q : '0', pub ? T(zh, e) : MC_SL_AB[k])}</div>`; }).join('')}</div>`;
  // the days a weekly drug is taken on, still to pick when none is
  const wk = u.fm === 'week' ? mcWk(u) : null, days = !wk ? '' : row(T('星期', 'Weekday'), MC_WD.map(([k, zh], j) => tick('data-mcwd', k, pub ? T(zh, MC_SIG_WD[j]) : MC_SIG_WD[j], u.wd.includes(k))).join('') + (wk.set ? '' : `<span class="mc-ask">${wk.n > 1 ? T(`請選固定的 ${wk.n} 天`, `Pick the ${wk.n} days`) : T('請選固定的那一天', 'Pick the day')}</span>`));
  const num = (k, v, label) => `<input type="text" inputmode="numeric" class="mc-num" data-mcp="${k}" data-i="${i}" value="${esc(v)}" maxlength="3" aria-label="${nm} ${label}">`, gap = num('pi', u.pi, T('間隔小時', 'hours apart')), most = num('pm', u.pm, T('每天最多次數', 'most times a day')), tx = (t) => `<span class="mc-tx2">${t}</span>`;
  const total = !prnOn ? '' : row(T('總量', 'Total'), `${num('tq', u.tq, T('總量', 'total amount'))}${unKey && unKey[0] ? tx(pub ? T(unKey[0], unKey[1]) : MC_SIG_UN[MC_UNIT.indexOf(unKey)]) : ''}${tx(pub ? T('照藥袋填，不自動算', 'Copy it from the medicine bag; it is not worked out') : T('照處方填，不自動算', 'Copy it from the prescription; it is not worked out'))}`);
  if (pub) {
    // the person's card is filled in the words it prints: when, how often, with food, how much, for how long
    const cap = (t) => t[0].toUpperCase() + t.slice(1), en = RT.lang === 'en', plain = MC_FQ.filter((a) => a[2].fm !== 'day');
    return `
    ${row(T('時間', 'When'), MC_SLOT.map(([k]) => tick('data-mcsl', k, T(MC_WHEN[k][0], cap(MC_WHEN[k][2])), on.some((a) => a.k === k))).join(''))}
    ${row(T('多久一次', 'How often'), `<span class="mc-fq">${radio('mcfq', 'data-mcfq', plain.map(([k, zh]) => [k, en ? cap(MC_FQ_EN[k]) : zh, '']), (k) => k === fq, MC_COMMON.fp)}</span>${tick('data-mcprn', '1', T('需要時才用', 'Only when needed'), prnOn, !prnOn && !mcCanPrn(u))}`, 'fp')}
    ${days}
    ${prnOn ? row(T('上限', 'Limits'), u.fm === 'prn' ? T(`${tx('間隔至少')}${gap}${tx('小時，每天最多')}${most}${tx('次')}`, `${tx('at least')}${gap}${tx('hours apart, at most')}${most}${tx('times a day')}`) : T(`${tx('每天最多')}${most}${tx('次')}`, `${tx('at most')}${most}${tx('times a day')}`)) : ''}
    ${row(T('吃飯', 'Food'), radio('mcml', 'data-mcml', MC_MEAL.map(([k, zh, e]) => [k, T(zh, e), '']), (k) => k === u.meal))}
    ${row(T('每次', 'Each time'), `${stepper('n', each === '' ? '—' : each, T('每次', 'each dose'))}${radio('mcun', 'data-mcun', MC_UNIT.filter((a) => a[0]).map((a) => [a[0], T(a[0], a[1]), '']), (k) => unKey && unKey[0] === k, MC_COMMON.un)}`, 'un')}
    ${row(T('天數', 'Days'), `<input type="text" inputmode="numeric" class="mc-num" data-mcf="d" data-i="${i}" value="${esc(u.days)}" maxlength="4" aria-label="${nm} ${T('天數', 'days')}">${radio('mcdy', 'data-mcdy', ['7', '14', '28', '30'].map((d) => [d, T(`${d} 天`, `${d} days`), '']), (k) => k === u.days)}`)}
    ${total}
    ${row(T('怎麼用', 'How'), radio('mcrt', 'data-mcrt', MC_ROUTE.map((a) => [a[0], T(a[0], a[1]), '']), (k) => rtKey && rtKey[0] === k, MC_COMMON.rt), 'rt')}
    ${slotMode && on.length > 1 ? `<details class="mc-each"${same ? '' : ' open'}><summary>${T('每個時間的量不一樣', 'A different amount at each time')}</summary>${slotCards}</details>` : ''}`;
  }
  return `
    ${row(T('途徑', 'Route'), radio('mcrt', 'data-mcrt', MC_ROUTE.map((a, j) => [a[0], MC_SIG_RT[j], T(a[0], a[1])]), (k) => rtKey && rtKey[0] === k, MC_COMMON.rt), 'rt')}
    ${row(T('頻次', 'Freq'), `<span class="mc-fq">${radio('mcfq', 'data-mcfq', MC_FQ.map(([k, zh]) => [k, k, T(zh, MC_FQ_EN[k])]), (k) => k === fq, MC_COMMON.fq)}</span>${tick('data-mcprn', '1', 'PRN', prnOn, !prnOn && !mcCanPrn(u))}`, 'fq')}
    ${days}
    ${prnOn ? row(T('上限', 'Limits'), `${u.fm === 'prn' ? `${tx('Q')}${gap}${tx('H · ')}` : ''}${tx('max')}${most}${tx('/day')}`) : ''}
    ${row(T('飯前後', 'Meals'), radio('mcml', 'data-mcml', MC_ML_SIG.map(([k, l]) => [k, l, T((MC_MEAL.find((a) => a[0] === k) || [])[1], (MC_MEAL.find((a) => a[0] === k) || [])[2])]), (k) => k === u.meal))}
    ${row(T('每次', 'Each'), `${stepper('n', each === '' ? '—' : each, T('每次', 'each dose'))}${radio('mcun', 'data-mcun', MC_UNIT.filter((a) => a[0]).map((a) => [a[0], MC_SIG_UN[MC_UNIT.indexOf(a)], T(a[0], a[1])]), (k) => unKey && unKey[0] === k, MC_COMMON.un)}`, 'un')}
    ${row(T('天數', 'Days'), `<input type="text" inputmode="numeric" class="mc-num" data-mcf="d" data-i="${i}" value="${esc(u.days)}" maxlength="4" aria-label="${nm} ${T('天數', 'days')}">${radio('mcdy', 'data-mcdy', ['7', '14', '28', '30'].map((d) => [d, `${d}d`, '']), (k) => k === u.days)}`)}
    ${total}
    ${slotMode ? `<details class="mc-each"${same ? '' : ' open'}><summary>${T('各時段不同劑量', 'A different amount at each time')}</summary>${slotCards}</details>` : ''}`;
}
// what it is for: the uses of its class to press, or words of one's own. On the person's card a class with one use is filled in already
const mcPuText = (v) => { const o = MC_PURPOSE.find((a) => a[0] === v || a[1] === v); return o ? T(o[0], o[1]) : RX_PU[v] ? T(v, RX_PU[v]) : v; };
function mcPuRow(x, i, r, name) {
  const fo = rxFor(r[N.atc]), auto = !mcPro() && x.pu == null ? fo.auto : '', now = x.pu || auto, nm = esc(name);
  const hint = auto ? T('依藥品類別帶入，不對請改', 'Filled in from the class of the drug; change it if it is wrong') : !mcPro() && !now && fo.opts.length ? T('請選這位使用者的用途', 'Pick what this person takes it for') : '';
  return `<div class="mc-qr mc-pr"><span class="mc-rl">${T('用途', 'Used for')}</span><span class="mc-cs">${fo.opts.map((o) => `<label class="mc-chip"><input type="radio" name="mcpu-${i}" data-mcpu="${esc(o)}" data-i="${i}"${now && mcPuText(now) === mcPuText(o) ? ' checked' : ''}><span>${esc(mcPuText(o))}</span></label>`).join('')}<span class="mc-pu-w"><input type="text" class="mc-w-pu" data-mcf="pu" data-i="${i}" value="${esc(mcPuText(x.pu || ''))}" maxlength="24" placeholder="${fo.opts.length ? T('或自己填', 'or type it') : T('自己填，或從清單選', 'Type it or pick one')}" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="mcPu-${i}" aria-label="${nm} ${T('用途', 'what it is for')}"><ul class="dd-pop list" id="mcPu-${i}" role="listbox" aria-label="${T('用途', 'What it is for')}" hidden></ul></span>${hint ? `<span class="mc-${auto ? 'tx2' : 'ask'}">${hint}</span>` : ''}</span></div>`;
}
// what people are often told about this kind of drug: nothing is printed until it is pressed
const mcTellHas = (x, t) => String(x.se || '').split(/[；;]/).map((s) => s.trim()).includes(t);
const mcTellRow = (x, i, r) => { const l = rxTell(r[N.atc]); return l.length ? `<div class="mc-qr">${l.map((t) => `<button type="button" class="mc-tl" data-mctell="${esc(t)}" data-i="${i}" aria-pressed="${mcTellHas(x, t)}">${esc(t)}</button>`).join('')}</div>` : ''; };
const mcReading = (x, u, st) => `${esc(mcSummary(u, st) || MC_NO())}${mcBadHTML(x)}${x.bad ? ` <button type="button" class="lnk" data-mcok data-i="${mc().items.indexOf(x)}">${T('看過了，卡上不印', 'Seen; keep it off the card')}</button>` : ''}`;
// the editor for one drug. The person's card: what it is for, then how it is taken; the clinician's: the Sig first, the way it is written
function mcPanel(x, i, form, name) {
  const u = mcUseOf(x, form), st = mcSlots(u), nm = esc(name), r = nhiD.byCode.get(x.c), pro = mcPro();
  const sig = `<div class="mc-sigrow"><label class="mc-rl" for="mcSig-${i}">${pro ? 'Sig' : T('用法', 'Dosing')}</label><input type="text" id="mcSig-${i}" class="mc-sig" data-mcsig data-i="${i}" value="${pro ? esc(mcSig(u, st)) : ''}" autocomplete="off" spellcheck="false" ${pro ? 'autocapitalize="characters" placeholder="1 tab PO BID PC x28"' : `placeholder="${T('貼上藥袋上的用法，或在下面選', 'Type it as on the medicine bag, or pick below')}"`}></div>
    <p class="mc-sigzh" id="mcSigZh-${i}" aria-live="polite">${mcReading(x, u, st)}</p>
    <div class="mc-pk${pro ? '' : ' pub'}" id="mcPk-${i}">${mcPk(x, i, form, name)}</div>`;
  const pu = `<div class="mc-q" id="mcPuR-${i}">${mcPuRow(x, i, r, name)}</div>`;
  return `<div class="mc-pan">
    ${pro ? sig : `${pu}<div class="mc-q mc-more-q">${sig}</div>`}
    <div class="mc-q mc-more-q">
      ${pro ? pu : ''}
      <div class="mc-tls" id="mcTell-${i}">${mcTellRow(x, i, r)}</div>
      <input type="text" class="mc-note-in" data-mcse="${i}" value="${esc(x.se || '')}" maxlength="90" placeholder="${T('注意／副作用：按上面的，或自己寫', 'Care / side effects: press one above, or write your own')}" aria-label="${T(`${nm} 的注意事項`, `Care for ${nm}`)}">
      <input type="text" class="mc-note-in" data-mcuse="${i}" value="${esc(x.u || '')}" maxlength="60" placeholder="${T('備註，例如：與食物併服', 'Note, e.g. take with food')}" aria-label="${T(`${nm} 的備註`, `Note for ${nm}`)}">
    </div>
  </div>`;
}
const MC_NOTE_MAIN = () => (mcPro() ? T('用法是填卡的人寫的，請與處方核對。這張卡沒有檢查交互作用、劑量、過敏和腎功能。', 'Dosing as written by whoever made the card; check it against the prescription. Interactions, doses, allergies and kidney function were not checked.') : T('請依醫師與藥師指示用藥，有疑問請詢問藥師。', 'Take them as your doctor and pharmacist say; ask your pharmacist if unsure.'));
const MC_NOTE_SRC = () => mcPro() ? T('藥品、成分、ATC 與支付價來自健保署與食藥署公開資料，僅供參考。', 'Products, ingredients, ATC and NHI prices from NHIA and TFDA open data; for reference only.') : T('藥品資料來自健保署與食藥署公開資料；用法由本人填寫，僅供參考。', 'Drug details from NHIA and TFDA open data; how each is taken was written by the user. For reference only.');
// what to do about a forgotten dose, in the words the TFDA and hospitals use; not for a card of as-needed drugs only
const mcMiss = (rows) => (!mcPro() && mc().show.miss && rows.some((w) => !w.blank && w.u.fm !== 'prn' && !w.u.pr) ? T('忘記吃藥：不要一次吃兩份。想起來時離下一次還久，就先補吃；快到下一次了，就跳過。每週一次的藥、降血糖藥和預防血栓的藥，請先問藥師。', 'Missed a dose: never take two at once. If the next one is a long way off, take it now; if it is nearly time, skip it. For once-a-week medicines, medicines for blood sugar and those that prevent clots, ask your pharmacist first.') : '');
const MC_FILL = () => (mcPro() ? [['姓名', 'Name'], ['過敏', 'Allergies'], ['腎功能（eGFR）', 'Kidney function (eGFR)']] : [['姓名', 'Name'], ['過敏', 'Allergies'], ['藥局電話', 'Pharmacy phone']]).map((a) => T(a[0], a[1]));
const mcMark2 = () => T(`台灣藥品速查${metaD && metaD.built ? ` · 資料版本 ${metaD.built}` : ''}`, `Taiwan drug lookup${metaD && metaD.built ? ` · data of ${metaD.built}` : ''}`);
const mcDateText = (d) => String(d || todayISO()).split('-').map(Number).join('/');
// one row of the card: everything the screen, the print and the picture show
// one drug on the card, with everything the screen, the print and the picture show
// salt and form words that do not change which medicine it is
const MC_SALT = new Set(('SODIUM POTASSIUM CALCIUM MAGNESIUM DISODIUM MONOSODIUM TRISODIUM DIPOTASSIUM HYDROCHLORIDE DIHYDROCHLORIDE HCL HYDROBROMIDE HBR BESYLATE BESILATE MALEATE MESYLATE MESILATE METHANESULFONATE DIMETHANESULFONATE ETHANESULFONATE ESYLATE TOSYLATE EDISYLATE '
  + 'SULFONATE SULPHONATE BENZENESULFONATE NAPHTHALENEDISULFONATE TARTRATE HEMITARTRATE BITARTRATE SUCCINATE FUMARATE HEMIFUMARATE CITRATE SULFATE SULPHATE BISULFATE PHOSPHATE ACETATE BROMIDE BUTYLBROMIDE BROMOBUTYLATE METHYLBROMIDE METHOBROMIDE CHLORIDE NITRATE MONONITRATE '
  + 'LACTATE LACTOBIONATE PAMOATE EMBONATE STEARATE PALMITATE PROPIONATE DIPROPIONATE VALERATE BENZOATE ACETONIDE BUTYRATE CYPIONATE DECANOATE ENANTHATE FUROATE XINAFOATE HYDROXYNAPHTHOATE NICOTINATE NIACINATE ERBUMINE ARGININE LYSINE OLAMINE MEGLUMINE TROMETHAMINE TROMETAMOL CLATHRATE '
  + 'HEMIHYDRATE MONOHYDRATE SESQUIHYDRATE DIHYDRATE TRIHYDRATE TETRAHYDRATE PENTAHYDRATE HEXAHYDRATE HEPTAHYDRATE HYDRATE HYDRATED ANHYDROUS HYDROGEN SALT BASE SALIFIED MAG '
  + 'MICRONIZED MICROCRYSTALLINE MICROCRYSTALLIZED PELLET PELLETS GRANULE GRANULES CRYSTAL ENTERIC COATED DISPERSION SOLUBLE POWDER EQUIVALENT WITHIN EQ AS TO OF').split(' '));
const MC_METAL = /^(SODIUM|POTASSIUM|CALCIUM|MAGNESIUM)$/, MC_MIN = /^(BI)?CARBONATE$|^(HYDR)?OXIDE$|^(GLUCONATE|POLYSTYRENE|IODIDE|FLUORIDE|ASCORBATE|FOLINATE|POLYCARBOPHIL)$/, MC_SAME = { 'ACETYLSALICYLIC ACID': 'ASPIRIN', PARACETAMOL: 'ACETAMINOPHEN', AMOXYCILLIN: 'AMOXICILLIN', ALBUTEROL: 'SALBUTAMOL', DYPHYLLINE: 'DIPROPHYLLINE', CYCLOSPORINE: 'CICLOSPORIN' };
// the active ingredients of a drug as plain names, to spot two drugs that carry the same one. A mineral salt (calcium carbonate, potassium chloride) keeps its whole name
const mcIngKeys = (ing) => [...new Set(String(ing || '').toUpperCase().split(/[;+,、，]|\bAND\b|\bWITH\b/).map((p) => {
  const w = p.replace(/\([^)]*\)?/g, ' ').replace(/[\d.％%].*$/, '').split(/[^A-Z]+/).filter((x) => x.length > 2), k = w.filter((x) => !MC_SALT.has(x)), s = (k.length && !(MC_METAL.test(w[0]) && MC_MIN.test(k[0])) ? k : w).join(' '); return MC_SAME[s] || s;
}).filter(Boolean))];
/* Kinds of drug that are one kind although their ATC codes differ (an ACE inhibitor and an ARB, a statin alone and in a combination):
   [label zh, label en, ATC codes, ingredients]. Otherwise the same chemical group (five characters of the ATC code) counts, except the
   groups that only gather what is left over (…X) and the fixed combinations. A reminder only: many are meant to be taken together. */
const MC_KIN = [
  ['消炎止痛藥（NSAID）', 'NSAIDs', /^M01A(?!X)|^M01AX(?!05|21|25)/, /^(IBUPROFEN|NAPROXEN|DICLOFENAC|CELECOXIB|ETORICOXIB|MELOXICAM|KETOPROFEN|INDOMETHACIN)/],
  ['作用於 RAS 的降血壓藥（ACEI／ARB）', 'ACE inhibitors / ARBs', /^C09/, /(SARTAN|PRIL)$/],
  ['乙型阻斷劑', 'beta blockers', /^C07/, null],
  ['鈣離子阻斷劑', 'calcium channel blockers', /^C08/, /DIPINE$/],
  ['statin 降血脂藥', 'statins', /^C10AA/, /VASTATIN$/],
  ['抗凝血劑', 'anticoagulants', /^B01A[ABEF]|^B01AX05/, null],
  ['安眠鎮靜藥（BZD、Z-drug）', 'sedatives (benzodiazepines, Z-drugs)', /^N05BA|^N05C[DF]|^N03AE/, null],
  ['SSRI／SNRI 抗憂鬱藥', 'SSRIs / SNRIs', /^N06AB|^N06AX(16|17|21|23)/, null],
  ['DPP-4 抑制劑', 'DPP-4 inhibitors', /^A10BH/, /GLIPTIN$/],
  ['SGLT2 抑制劑', 'SGLT2 inhibitors', /^A10BK/, /GLIFLOZIN$/],
  ['GLP-1 受體促效劑', 'GLP-1 receptor agonists', /^A10BJ/, /(GLUTIDE|EXENATIDE|TIRZEPATIDE)$/],
  ['磺醯尿素類降血糖藥', 'sulfonylureas', /^A10BB/, /^(GLIPIZIDE|GLICLAZIDE|GLIMEPIRIDE|GLIBENCLAMIDE|GLYBURIDE)/],
  ['抗組織胺', 'antihistamines', /^R06/, /^(CHLORPHENIRAMINE|CHLORPHENAMINE|DIPHENHYDRAMINE|CETIRIZINE|LORATADINE|FEXOFENADINE|CYPROHEPTADINE|TRIPROLIDINE|DEXCHLORPHENIRAMINE|CARBINOXAMINE)/],
  ['鴉片類止痛藥', 'opioids', /^N02A/, /^(TRAMADOL|CODEINE|MORPHINE|OXYCODONE|FENTANYL|BUPRENORPHINE)/],
  ['甲型阻斷劑', 'alpha blockers', /^G04CA|^C02CA/, null],
];
// the kinds a drug belongs to, as { key, zh, en }. What goes on the skin or in the eye is not counted with what is swallowed
function mcKinds(atc, keys) {
  if (!atc) return [];
  const local = /^[DS]|^M02|^R01|^G01/.test(atc);
  const l = local ? [] : MC_KIN.filter(([, , a, g]) => a.test(atc) || (g && keys.some((k) => g.test(k)))).map(([zh, en]) => ({ key: en, zh, en }));
  if (!l.length && /^[A-Z]\d\d[A-Z]{2}/.test(atc) && atc[4] !== 'X' && !/^A10BD|^N02BE|^V/.test(atc)) l.push({ key: atc.slice(0, 5), zh: '', en: '' });
  return l;
}
// marks each row with the numbers of the other rows that share an ingredient, and of those of the same kind
function mcMark(rows) {
  rows.forEach((w, i) => {
    w.dup = []; w.same = [];                    // same: [[kind, [numbers]], …]
    rows.forEach((v, j) => {
      if (i === j) return;
      if (w.keys.some((k) => v.keys.includes(k))) w.dup.push(j + 1);
      else { const g = w.kin.find((k) => v.kin.some((h) => h.key === k.key)); if (g) { const had = w.same.find((s) => s[0].key === g.key); if (had) had[1].push(j + 1); else w.same.push([g, [j + 1]]); } }
    });
  });
  return rows;
}
const mcDupText = (w) => T(`與第 ${w.dup.join('、')} 項同成分`, `Same ingredient as no. ${w.dup.join(', ')}`);
// the warnings under a drug's name: the same ingredient, then the same kind
const mcKinText = (g, pro) => (g.zh ? T(`同類藥：${g.zh}`, `the same kind: ${g.en}`) : T(`同類藥${pro ? `（${g.key}）` : ''}`, `the same class${pro ? ` (${g.key})` : ''}`));
const mcWarn = (w) => [w.dup.length ? [mcDupText(w), 'dup'] : null, ...w.same.map(([g, ns]) => [T(`與第 ${ns.join('、')} 項是${mcKinText(g, w.pro)}`, `With no. ${ns.join(', ')}, ${mcKinText(g, w.pro)}`), 'same'])].filter(Boolean);
const mcWarnHTML = (w) => mcWarn(w).map(([t, k]) => `<span class="${k}">${MC_WARN_ICO}${esc(t)}</span>`).join('');
const MC_WARN_ICO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 15 14H1z" fill="currentColor"/><path d="M8 6v4M8 11.6v.4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>';
// the licence's indication by whole parts, never cut in the middle of a word
function mcClause(t, cap) {
  if (t.length <= cap) return t; const s = t.slice(0, cap), k = Math.max(...['。', '；', ';', '，', '、', ',', '.'].map((c) => s.lastIndexOf(c)));
  return k > 3 ? s.slice(0, k) + T(' 等', ' …') : '';
}
// what must be seen beside the dosing: a part that could not be read, a weekly drug without its day, not every day, methotrexate that is not weekly
function mcAlerts(x, r, u, st, blank, pro) {
  const out = [], wk = u.fm === 'week' ? mcWk(u) : null, eat = /口服|舌下/.test(u.route) ? ['吃', 'take'] : u.route === '注射' ? ['打', 'inject'] : ['用', 'use'], rare = u.fm === 'every' && ((u.evU === 'w' && +u.evN) || (u.evU === 'm' && +u.evN));
  if (!blank && rxWeekly(r) && !(wk && wk.n === 1) && !rare) out.push(pro ? T('口服 methotrexate 多為每週一次，請核對處方', 'Oral methotrexate is mostly once a week; check the prescription') : T('這個藥多半一週只吃一次，和這裡寫的不同，請先問藥師', 'This medicine is mostly taken once a week, which is not what is written here; ask your pharmacist first'));
  if (x.bad) out.push(pro ? T(`未讀懂「${x.bad}」，請核對處方`, `Not read: “${x.bad}”; check the prescription`) : T(`有看不懂的部分「${x.bad}」，請核對藥袋`, `Part not understood: “${x.bad}”; check the medicine bag`));
  if (wk && wk.n && !wk.set) { const have = MC_WD.filter((d) => u.wd.includes(d[0])), gap = Array(wk.n - have.length).fill('＿＿'); out.push(pro ? T('還沒指定星期幾', 'Weekday not set') : T(`星期${[...have.map((d) => d[1]), ...gap].join('、')}（寫上固定的${wk.n > 1 ? ` ${wk.n} 天` : '那一天'}）`, `On ${[...have.map((d) => d[2]), ...gap].join(', ')} (write the day${wk.n > 1 ? 's' : ''})`)); }
  if (!pro && wk && wk.n && wk.n < 4) out.push(T(`一週只${eat[0]} ${wk.n} 天，不要每天${eat[0]}`, `Only ${wk.n} day${wk.n > 1 ? 's' : ''} a week. Do not ${eat[1]} it every day`));
  if (!pro && rare) out.push(T(`不要每天${eat[0]}`, `Do not ${eat[1]} it every day`));
  return out;
}
// how much of the ingredient that makes: each dose, and in a day (or a week). Arithmetic on the strength as listed, for one ingredient
function mcMg(r, u, st) {
  const on = st.list.filter((a) => a.on), q = mcNum(u.qty), same = on.length && on.every((a) => mcSameQ(a.q, on[0].q)), sum = on.length ? on.reduce((t, a) => t + mcNum(a.q), 0) : q, one = on.length ? (same ? mcNum(on[0].q) : NaN) : q;
  const wk = u.fm === 'week' ? mcWk(u) : null, per = u.fm === 'day' ? [sum, 'day', u.pr] : wk && wk.n ? [sum * wk.n, 'week'] : u.fm === 'every' && u.evU === 'h' && +u.evN ? [q * Math.floor(24 / +u.evN), 'day'] : u.fm === 'every' && u.evU === 'd' && +u.evN === 1 ? [q, 'day'] : u.fm === 'prn' && +u.pm ? [q * +u.pm, 'day', true] : null;
  const say = (n) => { const m = rxMg(r, n, u.unit); return m ? `${rxN(m.v)} ${m.u}` : ''; }, a = say(one), b = per ? say(per[0]) : '';
  return [a && a !== b ? `${a}/dose` : '', b ? `${per[2] ? 'max ' : ''}${b}/${per[1]}` : ''].filter(Boolean).join(' · ');
}
// a name short enough for the timetable: the brand without its form and strength
const MC_FORMW = /^(\d|tab|cap|f\.?c\.?|film|ext|sust|slow|prolong|enteric|sugar|coated|oph|eye|ear|nasal|oral|solu|susp|syrup|inj|cream|oint|gel|lotion|patch|inhal|powder|granul|supp|for$|and$|with$)/i;
const mcShort = (r) => {
  if (RT.lang !== 'en') { const z = rxCore(r[N.zh]) || nmR(r); return z.length > 14 ? z.slice(0, 13) + '…' : z; }
  const w = String(r[N.en] || '').normalize('NFKC').replace(/\(.*$/, '').replace(/["“”「」]/g, ' ').trim().split(/\s+/).filter(Boolean), k = w.findIndex((t, i) => i && MC_FORMW.test(t)), two = w.slice(0, Math.min(k < 0 ? w.length : k, 2)).join(' ');
  return (two.length > 16 ? w[0] : two) || nmR(r);
};
/* What to take when, over the whole card: one box for each time of day, and a last one for what has no fixed time (once a day, weekly, when
   needed, not filled in). Nothing is moved to a time nobody wrote. Only with two drugs or more, and when one of them has a time */
function mcTimes(rows) {
  if (mcPro() || !mc().show.tm || rows.length < 2) return null;
  const cols = MC_SLOT.map(([k]) => ({ k, label: T(MC_WHEN[k][0], MC_WHEN[k][2][0].toUpperCase() + MC_WHEN[k][2].slice(1)), items: [] })), rest = [];
  rows.forEach((w, i) => {
    if (w.u.fm === 'day' && !w.u.pr && !w.blank) { w.st.list.forEach((a, j) => { if (a.on) cols[j].items.push({ n: i + 1, name: w.short, dose: a.dose + (w.st.meal && a.k !== 'b' ? T(` ${w.st.meal}`, `, ${w.st.meal.toLowerCase()}`) : '') }); }); return; }
    rest.push({ n: i + 1, name: w.short, dose: w.blank ? T('用法還沒填', 'dosing not filled in') : mcSigWords(w.u, w.st).main });
  });
  return cols.some((c) => c.items.length) ? { cols, rest } : null;
}
function mcTimesHTML(rows) {
  const t = mcTimes(rows); if (!t) return ''; const li = (a) => `<li><span class="no">${a.n}</span><span>${esc(a.name)} <em>${esc(a.dose)}</em></span></li>`;
  return `<section class="mc-tm" aria-label="${T('什麼時間用哪些藥', 'What to take when')}">${t.cols.map((c) => `<div class="tm-c"><h4>${esc(c.label)}</h4>${c.items.length ? `<ul>${c.items.map(li).join('')}</ul>` : '<p>—</p>'}</div>`).join('')}${t.rest.length ? `<div class="tm-r"><h4>${T('其他', 'Other')}</h4><ul>${t.rest.map(li).join('')}</ul></div>` : ''}</section>`;
}
// what the maker of the card may still want to look at. It only says so: nothing stops the card from being saved
function mcChecks(rows) {
  const at = (test) => rows.map((w, i) => (test(w) ? i : -1)).filter((i) => i >= 0), no = (l) => T(`第 ${l.map((i) => i + 1).join('、')} 項`, `No. ${l.map((i) => i + 1).join(', ')}`);
  return [
    [at((w) => w.blank), (l) => T(`${no(l)}還沒填多久用一次，卡上會請對方照${mcPro() ? '處方' : '藥袋'}`, `${no(l)}: how often is not filled in; the card says to follow the ${mcPro() ? 'prescription' : 'medicine bag'}`)],
    [at((w) => w.x.bad), (l) => T(`${no(l)}有看不懂的部分`, `${no(l)}: part of the dosing was not understood`)],
    [at((w) => !w.blank && rxWeekly(w.r) && !(w.u.fm === 'week' && mcWk(w.u).n === 1)), (l) => T(`${no(l)}：口服 methotrexate 多為每週一次，請核對處方`, `${no(l)}: oral methotrexate is mostly once a week; check the prescription`)],
    [at((w) => w.u.fm === 'week' && !w.blank && !mcWk(w.u).set), (l) => T(`${no(l)}每週用藥，還沒選星期幾`, `${no(l)}: weekly, and the day is not picked`)],
    [at((w) => w.ask), (l) => T(`${no(l)}的用途要自己選`, `${no(l)}: pick what it is for`)],
  ].filter((a) => a[0].length).map(([l, say]) => `<button type="button" class="mc-ck" data-mcfix="${l[0]}">${esc(say(l))}</button>`).join('');
}
function mcRow(x) {
  const r = nhiD.byCode.get(x.c); if (!r) return null;
  const pro = mcPro(), sh = mcShow(), lk = extraD ? mcLook(r) : null, u = mcUseOf(x, r[N.form]), st = mcSlots(u);
  // the person's card keeps the indication to a line, and only when no purpose was written
  // a use its class makes plain is filled in; one of several is left for somebody to pick; the licence's own words only when there is neither
  const lic = licOf(r), fo = rxFor(r[N.atc]), blank = mcBlank(u, st), auto = !pro && sh.ind && x.pu == null ? fo.auto : '', pu = mcPuText(u.pu || auto), rel = rxFacts(r, lic);
  const full0 = sh.ind && (pro || (!pu && x.pu == null && !fo.opts.length)) ? indText(lic).replace(/\s+/g, ' ').trim() : '', ind = pro ? (full0.length > 160 ? full0.slice(0, 159) + '…' : full0) : mcClause(full0, 40), freq = mcFreq(u, st);
  // half-width digits, and the maker's name in quotes set apart from the medicine's
  const fm = fmN(r[N.form]);
  const full = String(r[N.zh] || r[N.en]).normalize('NFKC').trim(), mk = full.match(/^["“「]([^"”」]{1,16})["”」]\s*/);
  return {
    x, r, lk, u, st, freq, pro, blank, auto: !!auto, al: mcAlerts(x, r, u, st, blank, pro), flags: pro ? rxFlags(r, lic) : [], mg: pro && !blank ? mcMg(r, u, st) : '',
    // on the person's card: a coat or matrix that must stay whole
    care: !pro && (rel.rel || rel.ppi) ? [T('剝半、咬碎或磨粉前，先問藥師', 'Ask your pharmacist before splitting, chewing or crushing it')] : [], ask: !pro && sh.ind && !pu && !ind,
    short: mcShort(r), sig: pro && !blank ? mcSig(u, st) : '', total: mcTotal(u, st, mc().date), end: mcEnd(u, mc().date),
    kin: mcKinds(r[N.atc], mcIngKeys(r[N.ingredient])), same: [], atc: pro && sh.atc ? r[N.atc] : '',
    // the clinician's card: the ingredient as listed, salt and strength included
    ingFull: pro ? ingTidy(r[N.ingredient]) : '',
    form: pro ? fm : '', maker: (mk && full.length > mk[0].length ? mk[1] : '') || (pro ? r[N.maker] || r[N.vendor] || '' : ''),
    name: mk && full.length > mk[0].length ? full.slice(mk[0].length) : full, mk: mk && full.length > mk[0].length ? mk[1] : '',
    en: r[N.zh] && (pro || RT.lang === 'en') ? String(r[N.en] || '').normalize('NFKC').replace(/\s*["“「][^"”」]{1,24}["”」]\s*/g, ' ').trim() : '', keys: mcIngKeys(r[N.ingredient]), dup: [],
    ing: sh.ing && !pro ? [ingTidy(r[N.ingredient]), fm].filter(Boolean).join(' · ') : '',
    looks: sh.looks ? mcLookText(lk) : '',
    code: pro && sh.code ? r[N.code] : '',
    price: pro && sh.price ? (r[N.price] > 0 ? T(`健保支付價 $${fmtP(r[N.price])}`, `NHI price $${fmtP(r[N.price])}`) : T('已取消給付', 'Delisted')) : '',
    ind, pu, limit: mcLimit(u),
    se: (x.se || '').trim(), note: (x.u || '').trim(),
  };
}
// prescription shorthand for the professional card
const MC_SIG_RT = ['PO', 'EXT', 'SL', 'INHL', 'OPH', 'OU', 'OD', 'OS', 'OTIC', 'AU', 'AD', 'AS', 'NASAL', 'PR', 'INJ'];
const MC_SIG_UN = ['tab', 'cap', 'pack', 'mL', 'puff', 'gtt', 'patch', 'amp', ''];
const MC_SIG_ML = { ac: 'AC', pc: 'PC', cc: 'with meals', es: 'fasting' };
const MC_SIG_SL = { m: 'QDAM', n: 'QNOON', e: 'QDPM', b: 'HS' };
const MC_SIG_WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const mcSigOf = (list, sig, v) => { const j = list.findIndex((a) => a[0] === v || a[1] === v); return j < 0 ? v : sig[j]; };
function mcSigQty(u, q) {
  if (q === '適量' || q === 'Enough to cover') return 'QS';
  const v = mcNum(q), n = isNaN(v) || /^\d+\/\d+$/.test(q) ? q : v === 0.5 ? '1/2' : String(+v.toFixed(2));
  return [n, u.unit ? mcSigOf(MC_UNIT, MC_SIG_UN, u.unit) : ''].filter(Boolean).join(' ');
}
function mcSig(u, st, noDays) {
  const rt = u.route ? mcSigOf(MC_ROUTE, MC_SIG_RT, u.route) : '', ab = (mcFreq(u, st).match(/\(([^)]+)\)$/) || [])[1] || '';
  const ml = MC_SIG_ML[u.meal] || '', days = !u.days || noDays ? '' : /^\d+$/.test(u.days) ? `x ${u.days}d` : u.days;
  const on = st.list.filter((a) => a.on), wk = u.fm === 'week' ? mcWk(u) : null;
  const ds = wk ? MC_WD.map((d, j) => (u.wd.includes(d[0]) ? MC_SIG_WD[j] : '')).filter(Boolean) : [], wab = wk ? ['', 'QW', 'BIW', 'TIW'][wk.n] || '' : '';
  let core;
  // not every day: how many days a week leads, and the time of day is a plain AM or PM. QDAM beside QW could be read as daily
  if (wk && on.length) {
    const nm = { m: 'AM', n: 'NOON', e: 'PM', b: 'HS' }, day = on.filter((a) => a.k !== 'b'), hs = on.filter((a) => a.k === 'b'), same = on.every((a) => mcSameQ(a.q, on[0].q)), one = (a) => (same ? '' : mcSigQty(u, a.q) + ' ') + nm[a.k];
    const when = [day.map(one).join(same ? ' & ' : ' + ') + (day.length && ml ? ' ' + ml : ''), hs.map(one).join('')].filter(Boolean).join(same ? ' & ' : ' + ');
    return [same ? mcSigQty(u, on[0].q) : '', rt, wab, ds.length ? (wab ? `(${ds.join('/')})` : ds.join('/')) : '', when, days].filter(Boolean).join(' ');
  }
  if (mcUsesSlots(u) && on.length) {
    const same = on.every((a) => mcSameQ(a.q, on[0].q));
    if (same) core = [mcSigQty(u, on[0].q), rt, mcDayAb(st, u.meal)].filter(Boolean).join(' ');
    else {
      // different amounts: each time with its own amount, the meal after the daytime ones, bedtime last
      const day = on.filter((a) => a.k !== 'b'), hs = on.find((a) => a.k === 'b');
      const parts = [];
      if (day.length) parts.push(day.map((a) => `${mcSigQty(u, a.q)} ${MC_SL_AB[a.k]}`).join(' + ') + (ml ? ` ${ml}` : ''));
      if (hs) parts.push(`${mcSigQty(u, hs.q)} HS`);
      core = [rt, parts.join(' + ')].filter(Boolean).join(' ');
    }
    if (u.pr) core += ` PRN${+u.pm ? ` (max ${+u.pm}/day)` : ''}`;
    return [core, days].filter(Boolean).join(' ');
  }
  core = [u.qty ? mcSigQty(u, u.qty) : '', rt, wk ? [wab, ds.length ? (wab ? `(${ds.join('/')})` : ds.join('/')) : ''].filter(Boolean).join(' ') : ab].filter(Boolean).join(' ');
  if (u.fm === 'prn' && +u.pm && !mcPrnAb(u)) core += ` (max ${+u.pm}/day)`;
  return [core, ml, days].filter(Boolean).join(' ');
}
// the 用法 column: how often first, then how much at each time, then with food and for how long
function mcUseLines(w) {
  const u = w.u, st = w.st, rt = u.route ? mcPick(MC_ROUTE, u.route) : '', dose = mcDose(u, u.qty);
  const amt = st.n ? st.list.filter((a) => a.on).map((a) => `${a.label} ${a.dose}${st.meal && a.k !== 'b' ? ` · ${st.meal}` : ''}`) : dose && w.freq ? [T(`每次 ${dose}`, `${dose} each time`)] : [];
  const tot = w.total;
  if (w.pro) {
    const un = u.unit ? mcSigOf(MC_UNIT, MC_SIG_UN, u.unit) : '';
    const sub = [w.mg, tot ? `Total ${tot.n}${un ? ' ' + un : ''}` : '', w.end && !w.blank ? `until ${w.end}` : ''].filter(Boolean).join(' · ');
    return { head: w.sig || T('用法還沒填，請照處方', 'Not filled in; follow the prescription'), blank: w.blank, al: w.al, sig: !!w.sig, amt: [], limit: '', tail: '', sub, note: w.note };
  }
  // the person's card is the Sig in words
  const sw = mcSigWords(u, st), head = [sw.rt, sw.main].filter(Boolean).join(' ');
  // 共 28 天（84 顆），用到 2027/1/5
  const sum = tot ? mcDose(u, tot.n) : '', all = sum ? T(`（${sum}）`, ` (${sum})`) : '';
  const tail = sw.days ? sw.days + all + (w.end ? T(`，用到 ${w.end}`, `, until ${w.end}`) : '') : sum ? T(`共 ${sum}`, `${sum} in all`) : '';
  return { head: head || T('用法還沒填，請照藥袋', 'Not filled in; follow the medicine bag'), blank: w.blank, al: w.al, sig: false, amt: [], limit: sw.extra.join(T('，', ', ')), tail, sub: '', note: w.note };
}
// what it is for, on the person's card: right under the name
const mcPuLine = (w) => (w.pro ? '' : w.pu ? T(`用途：${w.pu}`, `For: ${w.pu}`) : w.ind ? T(`核准用途：${w.ind}`, `Approved for: ${w.ind}`) : w.ask ? T('用途：＿＿＿＿（請問藥師）', 'For: ________ (ask your pharmacist)') : '');
// the clinician's card leads with what is in it and how strong, then the brand; the person's with the name on the box
const mcTitle = (w) => (w.pro ? w.ingFull || w.name : w.en || w.name);
const mcCodes = (w) => [w.code, w.atc && `ATC ${w.atc}`, w.price].filter(Boolean).join(' · ');
const mcSubs = (w) => (w.pro ? [[w.en, 'en'], [w.name, 'zh'], [mcCodes(w), 'cd'], [w.looks, 'lk'], [w.ind, 'ind']] : [[mcPuLine(w), w.ask ? 'pu ask' : 'pu'], [w.en ? w.name : '', 'zh'], [w.ing, 'in'], [w.looks, 'lk']]).filter((a) => a[0]);
const mcInfo = (w) => (w.pro ? [[w.en, 'en'], [w.name, 'zh'], [[w.form, w.maker].filter(Boolean).join(' · '), ''], [w.looks ? T(`外觀：${w.looks}`, `Looks: ${w.looks}`) : '', ''], [mcCodes(w), 'cd']]
  : [[mcPuLine(w), w.ask ? 'pu ask' : 'pu'], [w.en ? w.name : '', 'zh'], [w.ing, 'in'], [w.looks, 'lk']]).filter((a) => a[0]);
// under both: the clinician's use and licensed indication, and what to watch for on either
const mcSe = (w) => [w.se, ...w.care].filter(Boolean).join(T('；', '; '));
const mcEff = (w) => [w.pro && w.pu ? [T('【用途】', '[For] '), w.pu, ''] : null, w.pro && w.ind ? [T('【適應症】', '[Indication] '), w.ind, 'ind'] : null, mcSe(w) ? [T('【注意】', '[Watch for] '), mcSe(w), 'se'] : null].filter(Boolean);
// how often, picked out in bold inside a Sig
const MC_SIG_FREQ = /\b(Q\d+[HDWM]|QOD|QDAM|QDPM|QD|BID|TID|QID|HS|QAM|QPM|QNOON|NOON|BIW|TIW|PRN|QW|QM)\b/g;
const mcSigHTML = (t) => esc(t).replace(MC_SIG_FREQ, '<strong>$1</strong>');
// laid out like a Japanese pharmacy's drug information sheet: one ruled row per drug
function mcCardHTML(rows) {
  const m = mc(), sh = mcShow(), pro = mcPro(), tpl = mcTpl(); mcMark(rows);
  const blk = (w, i) => {
    const us = mcUseLines(w), ef = mcEff(w), svg = mcPillSVG(w.lk, w.r[N.form], 46), inf = mcInfo(w);
    const pic = sh.photo && w.lk && w.lk.photo ? `<img src="${esc(w.lk.photo)}" alt=""><span class="mc-fb" hidden>${svg}</span>` : svg;
    const effP = ([l, t, c]) => (c === 'ind' && pro && t.length > 70
      ? `<p class="ind clamp"><i>${l}</i>${esc(t)}</p><button type="button" class="mc-more" data-mcmore aria-expanded="false">${T('展開', 'More')}</button>`
      : `<p${c ? ` class="${c}"` : ''}><i>${l}</i>${esc(t)}</p>`);
    const al = us.al.map((t) => `<span class="al">${esc(t)}</span>`).join(''), flags = w.flags.length ? `<ul class="mc-fl">${w.flags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '', cls = us.blank ? ' class="blank"' : '', infUl = inf.length || flags ? `${inf.length ? `<ul class="mc-inf">${inf.map(([t, k]) => `<li${k ? ` class="${k}"` : ''}>${esc(t)}</li>`).join('')}</ul>` : ''}${flags}` : '';
    const use = us.sig ? `<b class="sig">${mcSigHTML(us.head)}</b>${al}` : `<b${cls}>${esc(us.head)}</b>${al}${us.limit ? `<span>${esc(us.limit)}</span>` : ''}${us.tail ? `<span class="tl">${esc(us.tail)}</span>` : ''}`;
    const picD = `<div class="mc-pic${pic === svg ? '' : ' ph'}">${pic}</div>`, warn = mcWarnHTML(w);
    const no = `<span class="no">${i + 1}</span>`, nt = us.note ? `<span class="nt">${T('備註：', 'Note: ')}${esc(us.note)}</span>` : '';
    const se = mcSe(w) ? `<span class="se">${T('注意：', 'Care: ')}${esc(mcSe(w))}</span>` : '';
    if (tpl === 'list') {
      const q = mcQty(w), use1 = us.sig ? use : `<b${cls}>${esc(us.head)}</b>${al}${us.limit ? `<span>${esc(us.limit)}</span>` : ''}`;
      return `<tr><td class="l-pic">${picD}</td><td class="l-nm"><b>${no}${esc(mcTitle(w))}</b>${mcSubs(w).map(([t, k]) => `<small class="${k}">${esc(t)}</small>`).join('')}${flags}${warn}${se}</td><td class="l-use c-use">${use1}${pro && w.mg ? `<span class="sb">${esc(w.mg)}</span>` : ''}${nt}</td><td class="l-q">${q.days ? `<b>${esc(q.days)}</b>` : ''}${q.all ? `<span>${esc(q.all)}</span>` : ''}${q.end ? `<small>${esc(q.end)}</small>` : ''}${!q.days && !q.all && !q.end ? '—' : ''}</td></tr>`;
    }
    if (tpl === 'band') {
      const bd = mcBand(w), info = pro ? infUl : inf.filter(([, k]) => k !== 'pu' || !w.pu).map(([t, k]) => `<small class="lk ${k}">${esc(t)}</small>`).join('');
      return `<article class="mc-bd" style="--bd:${bd.bg};--bdi:${bd.ink}"><header><b>${no}${esc(mcTitle(w))}</b>${bd.label ? `<em>${esc(bd.label)}</em>` : ''}</header>
        <div class="bd-body">${picD}<div class="bd-r"><div class="bd-i">${info}${warn}</div><div class="c-use"><h4>${pro ? 'Sig' : T('用法', 'How to take')}</h4>${use}${us.sub ? `<span class="sb">${esc(us.sub)}</span>` : ''}${nt}</div></div></div>
        ${ef.length ? `<div class="mc-bs c-eff">${ef.map(effP).join('')}</div>` : ''}</article>`;
    }
    return `<article class="mc-b">
      <div class="mc-pic${pic === svg ? '' : ' ph'}">${pic}</div>
      <div class="c-info"><b><span class="no">${i + 1}</span>${esc(mcTitle(w))}</b>${infUl}${mcWarnHTML(w)}</div>
      <div class="mc-br"><div class="mc-bs c-use"><h4>${pro ? 'Sig' : T('用法', 'How to take')}</h4>${use}${us.sub ? `<span class="sb">${esc(us.sub)}</span>` : ''}${us.note ? `<span class="nt">${T('備註：', 'Note: ')}${esc(us.note)}</span>` : ''}</div>${ef.length ? `<div class="mc-bs c-eff">${ef.map(effP).join('')}</div>` : ''}</div>
    </article>`;
  };
  const body = tpl === 'list'
    ? `<table class="mc-ls"><thead><tr><th class="l-pic"></th><th>${T('藥品', 'Medicine')}</th><th>${pro ? 'Sig' : T('用法', 'How to take')}</th><th class="l-q">${pro ? 'Total' : T('天數・數量', 'Days · amount')}</th></tr></thead><tbody>${rows.map(blk).join('')}</tbody></table>`
    : `<div class="mc-bl">${rows.map(blk).join('')}</div>`;
  return `<div class="mcard ${pro ? 'pro' : 'pub'} t-${tpl}" id="mcard">
    <header class="mc-top"><div class="mc-tt"><small>${pro ? T('用藥清單 · 專業版', 'Medication list · for clinicians') : T('用藥說明單', 'Medicine information')}</small><b>${esc(m.title || T('我的用藥', 'My medicines'))}</b></div><dl class="mc-meta"><div><dt>${T('拿藥日期', 'Dispensed')}</dt><dd>${esc(mcDateText(m.date))}</dd></div><div><dt>${T('藥品', 'Items')}</dt><dd>${T(`${rows.length} 種`, String(rows.length))}</dd></div></dl></header>
    ${sh.fill ? `<p class="mc-fill">${MC_FILL().map((t) => `<span>${esc(t)}<i></i></span>`).join('')}</p>` : ''}${mcTimesHTML(rows)}
    ${body}
    <footer class="mc-foot"><div class="mc-note"><p class="mn">${MC_NOTE_MAIN()}</p>${mcMiss(rows) ? `<p class="ms">${mcMiss(rows)}</p>` : ''}<p>${MC_NOTE_SRC()}</p><p class="mk">${esc(mcMark2())}</p></div>${sh.qr ? `<figure class="mc-qrc" data-mcqr><figcaption>${T('掃描在手機打開', 'Scan to open')}</figcaption></figure>` : ''}</footer>
  </div>`;
}
async function renderCard() {
  const box = $('vCard'), m = mc();
  if (!m.items.length) {
    box.innerHTML = `${mcUndoHTML()}<div class="mc-empty"><b>${T('把正在吃的藥整理成一張卡', 'Put the medicines you take on one card')}</b>${mcAddBox()}<p>${T('在藥品明細按「用藥卡」，或在「查處方」貼上藥袋上的代號後按「加入用藥卡」。可以填每個藥的用法，再存成圖片或 PDF 傳給家人、醫師或藥師。資料只存在這台裝置。', 'Press “Med card” on a drug, or paste the codes from your medicine bags into “Rx and lists” and add them all. Write how you take each one, then save the card as a picture or PDF to send to family, a doctor or a pharmacist. It stays on this device.')}</p><div class="batch-acts"><button type="button" data-mcgo="search">${T('去搜尋', 'Search')}</button><button type="button" data-mcgo="batch">${T('查處方', 'Rx and lists')}</button></div></div>`;
    return;
  }
  if (!nhiD) { loadingBox('vCard'); return; }          // drawn again once the NHI list is in
  if (!fdaD) { loadingBox('vCard'); try { await loadFda(); } catch (e) { /* no licences: no looks */ } }
  if (m.items.some((x) => !nhiD.byCode.has(x.c))) { loadingBox('vCard'); try { await loadAll(); } catch (e) { /* drawn without them */ } }
  if (!extraD) { if (!box.innerHTML) loadingBox('vCard'); try { await loadExtra(); } catch (e) { /* no looks */ } }
  if (mcShow().ind) { try { await TW.fdaMore(true); } catch (e) { /* drawn without indications */ } }
  if (mcPro() && !safetyD) { try { await loadSafety(); } catch (e) { /* no risk-plan mark */ } }
  if (S.view !== 'card') return;
  // a card from before the date was kept: its days are counted from today on, and stay there
  if (!m.date) { m.date = todayISO(); save(); }
  if (mcOpen >= m.items.length) mcOpen = -1;
  if (mcOpen < 0 && m.items.length === 1) mcOpen = 0;
  const rows = m.items.map(mcRow).filter(Boolean), sh = mcShow(), pro = mcPro();
  const chk = (k, zh, en) => `<label class="check"><input type="checkbox" data-mcshow="${k}"${sh[k] ? ' checked' : ''}> ${T(zh, en)}</label>`;
  // every drug on it has run out: a new supply wants a new date
  const ends = rows.filter((w) => !w.blank && w.end).map((w) => w.end.split('/').map((n) => n.padStart(2, '0')).join('-')).sort(), last = ends[ends.length - 1], old = last && last < todayISO();
  const offer = mcIn ? `<div class="mc-in" role="status"><b>${T(`收到一張用藥卡（${mcIn.items.length} 種藥）`, `A card arrived (${mcIn.items.length} medicine${mcIn.items.length === 1 ? '' : 's'})`)}</b><span>${T('打開會取代目前這張卡。', 'Opening it replaces the card you have.')}</span><span class="batch-acts"><button type="button" class="primary" data-mcin="take">${T('打開這張卡', 'Open it')}</button><button type="button" data-mcin="keep">${T('保留我的卡', 'Keep mine')}</button></span></div>` : '';
  const undo = mcUndoHTML();
  box.innerHTML = `${offer}${undo}<div data-cnews hidden></div><div class="mc" data-pane="${mcPane}">
    <div class="mc-tabs scope" role="group" aria-label="${T('編輯或預覽', 'Edit or preview')}"><button type="button" data-mcpane="ed" aria-pressed="${mcPane === 'ed'}">${T('編輯', 'Edit')}</button><button type="button" data-mcpane="pv" aria-pressed="${mcPane === 'pv'}">${T(`預覽（${rows.length}）`, `Preview (${rows.length})`)}</button></div>
    <div class="mc-ed">
      <div class="mc-ver"><span class="scope" role="group" aria-label="${T('這張卡給誰看', 'Who the card is for')}"><button type="button" data-mcver="pub" aria-pressed="${!pro}">${T('民眾版', 'For the patient')}</button><button type="button" data-mcver="pro" aria-pressed="${pro}">${T('專業版', 'For clinicians')}</button></span><span class="hint">${pro ? T('成分在前、Sig、藥品標示、完整適應症', 'Ingredient first, Sig, drug marks, full indication') : T('白話用法、用途、時段表，字大一點', 'Plain words, what each is for, a timetable, larger text')}</span></div>
      <div class="mc-head"><label><span>${T('標題', 'Title')}</span><input type="text" id="mcTitle" value="${esc(m.title)}" placeholder="${T('我的用藥', 'My medicines')}"></label><label><span>${T('拿藥日期', 'Dispensed on')}</span><input type="date" id="mcDate" value="${esc(m.date)}"></label></div>
      ${old ? `<p class="mc-fit">${T(`這張卡的藥到 ${mcDateText(last)} 就用完了。`, `The medicines on this card ran out on ${mcDateText(last)}.`)}<button type="button" class="small" data-mctoday>${T('拿藥日期改成今天', 'Set the date to today')}</button></p>` : ''}
      <div class="mc-sec"><h3>${T(`藥品 <small>${rows.length}</small>`, `Medicines <small>${rows.length}</small>`)}</h3><button type="button" class="small ghost" id="mcClear">${T('清空', 'Clear')}</button></div>
      <ol class="mc-list">${rows.map((w, i) => `<li data-i="${i}"${mcOpen === i ? ' class="open"' : ''}>
        <span class="mc-pic">${mcPillSVG(w.lk, w.r[N.form], 36)}<span class="mc-n" aria-hidden="true">${i + 1}</span></span>
        <span class="mc-nm"><span class="mc-h"><button type="button" class="lnk" data-go="${esc(w.r[N.code])}">${esc(w.name)}</button>${w.pu ? `<span class="mc-pu">${esc(w.pu)}</span>` : ''}</span><span class="mc-sum${pro && w.sig ? ' sig' : ''}${w.blank ? ' blank' : ''}">${esc(w.sig || mcSummary(w.u, w.st) || MC_NO())}${mcBadHTML(w.x)}</span></span>
        <span class="mc-mv"><button type="button" class="small mc-edb" data-mcopen="${i}" aria-expanded="${mcOpen === i}" aria-label="${mcOpen === i ? T('收起', 'Done') : T(`編輯 ${esc(w.name)}`, `Edit ${esc(w.name)}`)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${mcOpen === i ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>' : '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>'}</svg><span>${mcOpen === i ? T('收起', 'Done') : T('編輯', 'Edit')}</span></button><button type="button" class="ib mc-grip" data-mcdrag="${i}" aria-label="${T(`拖曳排序：${esc(w.name)}，可用上下鍵移動`, `Reorder ${esc(w.name)}: drag, or use the up and down keys`)}" title="${T('拖曳排序', 'Drag to reorder')}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button><button type="button" class="ib" data-mcdel="${i}" aria-label="${T('移除', 'Remove')}" title="${T('移除', 'Remove')}">${ICO.close}</button></span>
        ${mcOpen === i ? mcPanel(w.x, i, w.r[N.form], w.name) : ''}
      </li>`).join('')}</ol>
      ${mcAddBox()}
      <div class="mc-sec"><h3>${T('卡片', 'Card')}</h3></div>
      <div class="mc-ver"><label class="mc-tpl"><span>${T('樣式', 'Style')}</span><select data-mctpl>${MC_TPL.map(([k, zh, en]) => `<option value="${k}"${mcTpl() === k ? ' selected' : ''}>${T(zh, en)}</option>`).join('')}</select></label></div>
      <p class="mc-lbl">${T('卡片上顯示', 'Show on the card')}</p>
      <div class="mc-opts">${pro ? '' : chk('tm', '時段表（早中晚睡前）', 'Timetable')}${chk('photo', '藥品照片', 'Photos')}${pro ? '' : chk('ing', '成分與劑型', 'Ingredient and form')}${pro ? chk('ind', '適應症', 'Indication') : chk('ind', '用途', 'What it is for')}${chk('looks', '外觀說明', 'Appearance')}${pro ? chk('code', '健保代號', 'NHI code') + chk('price', '支付價', 'NHI price') + chk('atc', 'ATC 碼', 'ATC code') : ''}${pro ? '' : chk('miss', '忘記吃藥怎麼辦', 'What to do about a missed dose')}${chk('fill', '手寫欄（印在 PDF）', 'Lines to write on (PDF)')}${chk('qr', 'QR code（掃描打開這張卡）', 'QR code (scan to open the card)')}</div>
      ${mcLong(rows.length) ? `<p class="mc-fit">${T(`${rows.length} 種藥用這個樣式印出來可能超過一頁。`, `${rows.length} medicines in this style may run past one page.`)}<button type="button" class="small" data-mcfit>${T('改用 B 精簡清單', 'Use B Compact list')}</button></p>` : ''}
      <p class="hint">${T('只存在這台裝置。圖片裡的藥丸依食藥署登錄的顏色與形狀畫成；PDF 會用實際照片（在列印視窗選「另存為 PDF」）。', 'Kept on this device only. The picture draws each pill from the colour and shape the TFDA records; the PDF uses the photos (choose “Save as PDF” in the print window).')}</p>
    </div>
    <div class="mc-prev">${mcCardHTML(rows)}</div>
    <div class="mc-out" role="group" aria-label="${T('存檔與分享', 'Save and share')}"><button type="button" class="primary" id="mcPng">${T('存成圖片', 'Save picture')}</button><button type="button" id="mcPngPh" title="${T('一種藥一個區塊，直式，適合用 LINE 傳', 'One block per drug, tall, for sending in a chat')}">${T('手機版圖片', 'Phone picture')}</button><button type="button" id="mcPdf">${T('存成 PDF', 'Save PDF')}</button>${navigator.canShare ? `<button type="button" id="mcShare">${T('分享', 'Share')}</button>` : ''}<div class="mc-chk" role="status" aria-live="polite">${mcChecks(rows)}</div></div>
  </div>`;
  mcFallback(box); mcQrFill(box); drawCardNews();
}
// a photo that does not load gives way to the drawn pill
function mcFallback(root) {
  root.querySelectorAll('.mc-pic img').forEach((img) => {
    const swap = () => { const fb = img.nextElementSibling; if (fb) fb.hidden = false; img.remove(); };
    if (img.complete && !img.naturalWidth) swap(); else img.addEventListener('error', swap, { once: true });
  });
}
const mcRedraw = () => { const p = document.querySelector('#vCard .mc-prev'); if (!p) return; const rows = mc().items.map(mcRow).filter(Boolean), k = document.querySelector('#vCard .mc-chk'), h = mcChecks(rows); p.innerHTML = mcCardHTML(rows); mcFallback(p); mcQrFill(p); if (k && k.innerHTML !== h) k.innerHTML = h; };
// wraps text to a width, by words for Latin text and by character for CJK
function mcWrap(ctx, text, w) {
  const out = []; let line = '';
  const parts = String(text).match(/[⺀-鿿豈-﫿＀-￯]|[^\s⺀-鿿豈-﫿＀-￯]+|\s+/g) || [];
  parts.forEach((p) => {
    const t = line + p;
    // closing punctuation never starts a line: it hangs at the end of the one before
    if (ctx.measureText(t).width <= w || !line.trim() || /^[，。、；：！？）」』】〕…,.;:!?)]/.test(p)) { line = t; return; }
    out.push(line.trimEnd()); line = p.trimStart();
    while (ctx.measureText(line).width > w && line.length > 1) { let k = line.length - 1; while (k > 1 && ctx.measureText(line.slice(0, k)).width > w) k--; out.push(line.slice(0, k)); line = line.slice(k); }
  });
  if (line.trim()) out.push(line.trimEnd());
  return out;
}
// the card as a picture: the ruled table at 1080 px wide, or one block per drug at 900 px for reading on a phone
const MC_FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC",system-ui,sans-serif';
const MC_MONO = 'ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace';
const MC_WMARK = { dup: '▲ ', same: '△ ' };
async function mcCanvas(phone) {
  const m = mc(), rows = mcMark(m.items.map(mcRow).filter(Boolean)), pro = mcPro(), eff = rows.some((w) => mcEff(w).length);
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  const f = (px, wt = 400, mono) => `${wt} ${px}px ${mono ? MC_MONO : MC_FONT}`;
  const INK = '#111827', MUTED = '#6b7280', BODY = '#374151', LINE = '#d1d5db', FRAME = '#6b7280', HEADBG = '#f3f4f6', SEBG = '#fff1e6', SE = '#9a3412', DUPBG = '#fee2e2', DUP = '#b91c1c';
  const fit = (t, w) => { if (ctx.measureText(t).width <= w) return t; let s = t; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
  // a block of text is a list of lines: words, size, weight, colour, line height, an optional bold lead-in and a shaded band
  const box = (w) => { const L = []; L.w = w; return L; };
  const put = (L, text, px, wt, col, lh, o = {}) => {
    ctx.font = f(px, o.sig ? 800 : wt, o.mono);
    const ind = o.dot ? Math.round(px * 0.95) : o.badge ? Math.round(px * 1.45) : 0;
    let ls = mcWrap(ctx, text, L.w - (o.bg ? 12 : 0) - ind);
    if (o.max && ls.length > o.max) { ls = ls.slice(0, o.max); let t = ls[o.max - 1]; while (t.length > 1 && ctx.measureText(t + '…').width > L.w - ind) t = t.slice(0, -1); ls[o.max - 1] = t + '…'; }
    ls.forEach((t, k) => L.push({ t, px, wt, col, lh, ind, dot: o.dot && k === 0, badge: k === 0 ? o.badge : '', mono: o.mono, sig: o.sig, lead: k === 0 ? o.lead : '', bg: o.bg, gap: k === 0 ? o.gap || 0 : 0 }));
  };
  const hOf = (L) => L.reduce((s, l) => s + l.lh + l.gap, 0);
  const draw = (L, x, ty) => {
    let k = 0;
    while (k < L.length) {
      const l = L[k]; ty += l.gap;
      // one shaded band behind a whole side-effect or same-ingredient note
      if (l.bg) { let n = k, hh = 0; while (n < L.length && L[n].bg === l.bg && (n === k || !L[n].gap)) { hh += L[n].lh; n++; } ctx.fillStyle = l.bg; ctx.beginPath(); ctx.roundRect(x - 6, ty, Math.min(L.w + 12, ctx.measureText(l.t).width + 40 > L.w ? L.w + 12 : L.w + 12), hh, 8); ctx.fill(); }
      const ox = (l.bg ? 6 : 0) + (l.ind || 0), by = ty + (l.lh - l.px) / 2;
      if (l.dot) { ctx.fillStyle = MUTED; ctx.font = f(l.px, 400); ctx.fillText('•', x, by); }
      if (l.badge) {
        // the drug's number in a filled circle, as on the web card
        const rr = l.px * 0.62, cx = x + rr, cy = ty + l.lh / 2;
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = f(Math.round(l.px * (l.badge.length > 1 ? 0.62 : 0.72)), 700); ctx.textAlign = 'center'; ctx.fillText(l.badge, cx, cy - l.px * 0.36); ctx.textAlign = 'left';
      }
      ctx.fillStyle = l.col;
      if (l.sig) {
        // the Sig: how often in heavy type, the rest regular
        let xx = x + ox; l.t.split(MC_SIG_FREQ).forEach((seg, j) => { if (!seg) return; ctx.font = f(l.px, j % 2 ? 800 : 400, true); ctx.fillText(seg, xx, by); xx += ctx.measureText(seg).width; });
      } else if (l.lead && l.t.startsWith(l.lead)) {
        ctx.font = f(l.px, 700); ctx.fillText(l.lead, x + ox, by);
        const lw = ctx.measureText(l.lead).width; ctx.font = f(l.px, l.wt); ctx.fillText(l.t.slice(l.lead.length), x + ox + lw, by);
      } else { ctx.font = f(l.px, l.wt, l.mono); ctx.fillText(l.t, x + ox, by); }
      ty += l.lh; k++;
    }
  };
  // a line under the name: the use stands out, the clinician's brand name too
  const infoLine = (L, t, c, k, s, pro) => { const pu = /^pu/.test(c), en = c === 'en'; put(L, t, (pu ? 25 : en ? 21 : c === 'cd' ? 19 : pro ? 20 : 22) * s, pu || en ? 700 : 400, c === 'pu ask' ? SE : pu || en ? INK : c === 'cd' ? MUTED : BODY, (pu ? 34 : pro ? 29 : 31) * s, { dot: pro, gap: k ? 0 : 4 }); };
  const alTo = (L, us, px, lh) => us.al.forEach((t, k) => put(L, t, px, 700, DUP, lh, { bg: DUPBG, gap: k ? 6 : 8 }));
  // the three parts of a drug, for a width and a size step (phone pictures are larger)
  const nameBox = (w, i, wd, s) => {
    const L = box(wd);
    put(L, mcTitle(w), (w.pro ? 28 : 32) * s, 700, INK, (w.pro ? 38 : 42) * s, { badge: String(i + 1) });
    mcInfo(w).forEach(([t, c], k) => infoLine(L, t, c, k, s, w.pro));
    if (w.flags.length) put(L, w.flags.join(T('　', '   ')), 20 * s, 700, SE, 30 * s, { bg: SEBG, gap: 8 });
    mcWarn(w).forEach(([t, k]) => put(L, MC_WMARK[k] + t, 21 * s, 700, k === 'dup' ? DUP : SE, 31 * s, { bg: k === 'dup' ? DUPBG : SEBG, gap: 8 }));
    return L;
  };
  const useBox = (w, wd, s) => {
    const L = box(wd), us = mcUseLines(w), big = w.pro ? 0 : 3;
    if (us.sig) put(L, us.head, 25 * s, 400, INK, 36 * s, { mono: true, sig: true });
    else put(L, us.head, (28 + big) * s, 700, us.blank ? DUP : INK, (38 + big) * s);
    alTo(L, us, (w.pro ? 21 : 23) * s, (w.pro ? 31 : 33) * s);
    us.amt.forEach((t, k) => put(L, t, (27 + big) * s, 400, INK, (36 + big) * s, { gap: k ? 0 : 4 }));
    if (us.sub) put(L, us.sub, 22 * s, 400, MUTED, 30 * s, { gap: 6 });
    if (us.limit) put(L, us.limit, 24 * s, 400, BODY, 32 * s);
    if (us.tail) put(L, us.tail, 24 * s, 700, BODY, 32 * s, { gap: 4 });
    if (us.note) put(L, T(`備註：${us.note}`, `Note: ${us.note}`), 22 * s, 400, MUTED, 30 * s, { gap: 4 });
    return L;
  };
  const effBox = (w, wd, s) => {
    const L = box(wd), ef = mcEff(w);
    if (!ef.length) put(L, '—', 24 * s, 400, MUTED, 32 * s);
    ef.forEach(([l, t, k], n) => put(L, l + t, (w.pro ? 23 : 26) * s, 400, k === 'se' ? SE : k === 'ind' ? BODY : INK, 33 * s, { lead: l, bg: k === 'se' ? SEBG : '', gap: n ? 8 : 0, max: k === 'ind' ? 4 : 0 }));
    return L;
  };
  const W = phone ? 900 : 1080, P = phone ? 36 : 44, TW0 = W - 2 * P;
  const frame = (x, y, w, h, col = FRAME, lw = 2.5) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke(); };
  const hr = (x, y, w, col = LINE, lw = 1.5) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke(); };
  const times = mcTimes(rows), TT = (() => {
    if (!times) return { h: 0 };
    const n = phone ? 2 : 4, cw = TW0 / n, px = phone ? 26 : 23, lh = phone ? 36 : 32, cell = (a, w) => { const L = box(w); put(L, `${a.name} ${a.dose}`, px, 400, INK, lh, { badge: String(a.n), lead: a.name }); return L; };
    const cols = times.cols.map((c) => ({ c, L: c.items.map((a) => cell(a, cw - 28)) })), hs = cols.map((c) => c.L.reduce((t, L) => t + hOf(L) + 4, 0) || lh), HH = phone ? 46 : 42, rs = [];
    for (let k = 0; k < cols.length; k += n) rs.push(cols.slice(k, k + n).map((c, j) => ({ ...c, h: hs[k + j] })));
    const rest = times.rest.map((a) => cell(a, TW0 - 28)), rh = rest.length ? HH + rest.reduce((t, L) => t + hOf(L) + 4, 0) + 20 : 0;
    const h = rs.reduce((t, r) => t + HH + Math.max(...r.map((c) => c.h)) + 20, 0) + rh;
    return { h: h + 22, draw: (y0) => {
      let y = y0; const bar = (t, x, w) => { ctx.fillStyle = HEADBG; ctx.fillRect(x, y, w, HH); ctx.fillStyle = INK; ctx.font = f(phone ? 25 : 22, 700); ctx.fillText(t, x + 14, y + 9); };
      rs.forEach((r) => { const rowH = HH + Math.max(...r.map((c) => c.h)) + 20;
        r.forEach((c, j) => { const x = P + j * cw; bar(c.c.label, x, cw); let yy = y + HH + 10; if (!c.L.length) { ctx.fillStyle = MUTED; ctx.font = f(px); ctx.fillText('—', x + 14, yy); } c.L.forEach((L) => { draw(L, x + 14, yy); yy += hOf(L) + 4; }); if (j) { ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rowH); ctx.stroke(); } });
        if (y > y0) hr(P, y, TW0); y += rowH; });
      if (rest.length) { bar(T('其他', 'Other'), P, TW0); hr(P, y, TW0); let yy = y + HH + 10; rest.forEach((L) => { draw(L, P + 14, yy); yy += hOf(L) + 4; }); }
      ctx.strokeStyle = FRAME; ctx.lineWidth = 2.5; ctx.strokeRect(P, y0, TW0, h);
    } };
  })();
  const head = (y0) => {
    if (TT.draw) TT.draw(y0 + 126);
    ctx.fillStyle = MUTED; ctx.font = f(24, 700); ctx.fillText(pro ? T('用藥清單 · 專業版', 'Medication list · for clinicians') : T('用藥說明單', 'Medicine information'), P, y0);
    ctx.fillStyle = INK; ctx.font = f(50, 700); ctx.fillText(fit(m.title || T('我的用藥', 'My medicines'), TW0 - 300), P, y0 + 34);
    // date and count, labelled, at the right
    [[T('拿藥日期', 'Dispensed'), mcDateText(m.date)], [T('藥品', 'Items'), T(`${rows.length} 種`, String(rows.length))]].forEach(([k, v], j) => {
      const yy = y0 + 22 + j * 36; ctx.textAlign = 'right';
      ctx.fillStyle = INK; ctx.font = f(26, 700); ctx.fillText(v, W - P, yy); const vw = ctx.measureText(v).width;
      ctx.fillStyle = MUTED; ctx.font = f(21, 700); ctx.fillText(k, W - P - vw - 14, yy + 4);
    });
    ctx.textAlign = 'left';
    hr(P, y0 + 100, TW0, INK, 4); hr(P, y0 + 108, TW0, INK, 1.5);
  };
  const pill = (w, x, y, s) => { ctx.fillStyle = HEADBG; ctx.beginPath(); ctx.roundRect(x, y, s, s, 14); ctx.fill(); mcPillCanvas(ctx, x + s * 0.1, y + s * 0.1, s * 0.8, w.lk, w.r[N.form]); };
  const qr = mcShow().qr ? await mcQrMatrix().catch(() => null) : null, QS = qr ? (phone ? 210 : 170) : 0;
  const NW0 = TW0 - (QS ? QS + 36 : 0);
  ctx.font = f(24, 700); const nMain = mcWrap(ctx, MC_NOTE_MAIN(), NW0);
  const missT = mcMiss(rows); ctx.font = f(22); const nMiss = missT ? mcWrap(ctx, missT, NW0) : [];
  ctx.font = f(21); const nSrc = mcWrap(ctx, MC_NOTE_SRC(), NW0);
  const NOTE_H = 20 + nMain.length * 34 + (nMiss.length ? 6 + nMiss.length * 32 : 0) + 6 + nSrc.length * 29 + 10 + 28, FOOT = Math.max(NOTE_H, QS ? 20 + QS + 40 : 0);
  // the closing note, and the QR code that opens this card on another phone
  const foot = (y0) => {
    hr(P, y0, TW0, LINE, 2);
    let y = y0 + 20;
    ctx.fillStyle = INK; ctx.font = f(24, 700); nMain.forEach((t) => { ctx.fillText(t, P, y); y += 34; });
    if (nMiss.length) { y += 6; ctx.fillStyle = BODY; ctx.font = f(22); nMiss.forEach((t) => { ctx.fillText(t, P, y); y += 32; }); }
    y += 6; ctx.fillStyle = MUTED; ctx.font = f(21); nSrc.forEach((t) => { ctx.fillText(t, P, y); y += 29; });
    y += 10; ctx.font = f(19, 700); ctx.fillText(mcMark2(), P, y);
    if (!qr) return;
    const x0 = W - P - QS, yq = y0 + 20, n = qr.length, cell = QS / (n + 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x0, yq, QS, QS); frame(x0 - 6, yq - 6, QS + 12, QS + 12, LINE, 2); ctx.fillStyle = INK;
    qr.forEach((row, r) => row.forEach((on, c) => { if (on) ctx.fillRect(x0 + (c + 1) * cell, yq + (r + 1) * cell, Math.ceil(cell), Math.ceil(cell)); }));
    ctx.fillStyle = MUTED; ctx.font = f(19, 700); ctx.textAlign = 'center'; ctx.fillText(T('掃描在手機打開', 'Scan to open'), x0 + QS / 2, yq + QS + 12); ctx.textAlign = 'left';
  };
  const HEAD = 140 + TT.h;
  const tpl = mcTpl();
  const sheet = (H) => { c.width = W; c.height = H; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'top'; head(P); return P + HEAD - 14; };
  const warnTo = (L, w, px, lh) => mcWarn(w).forEach(([t, k]) => put(L, MC_WMARK[k] + t, px, 700, k === 'dup' ? DUP : SE, lh, { bg: k === 'dup' ? DUPBG : SEBG, gap: 6 }));
  if (tpl === 'list') {
    // B: one ruled line per drug, so a long list still fits on a page
    const PAD = 12, PIC = 58, CW0 = PIC + 2 * PAD, QW = phone ? 170 : 200, NW = Math.round((TW0 - CW0 - QW) * 0.46), UW = TW0 - CW0 - QW - NW;
    const CW = [CW0, NW, UW, QW], CX = CW.reduce((a, x, j) => (a.push(a[j] + x), a), [P]);
    const body = rows.map((w, i) => {
      const nm = box(NW - 2 * PAD), us = mcUseLines(w), ub = box(UW - 2 * PAD), qb = box(QW - 2 * PAD), q = mcQty(w);
      put(nm, mcTitle(w), 24, 700, INK, 33, { badge: String(i + 1) });
      mcSubs(w).forEach(([t, k], n) => { const pu = /^pu/.test(k); put(nm, t, pu ? 21 : 18, pu || k === 'en' ? 700 : 400, k === 'pu ask' ? SE : pu ? INK : k === 'en' ? BODY : MUTED, pu ? 29 : 25, { gap: n ? 0 : 2, max: k === 'ind' ? 2 : 0 }); });
      if (w.flags.length) put(nm, w.flags.join(T('　', '   ')), 17, 700, SE, 25, { bg: SEBG, gap: 6 });
      warnTo(nm, w, 17, 25);
      if (mcSe(w)) put(nm, T(`注意：${mcSe(w)}`, `Care: ${mcSe(w)}`), 18, 400, SE, 25, { gap: 4 });
      if (us.sig) put(ub, us.head, 20, 400, INK, 29, { mono: true, sig: true }); else put(ub, us.head, 23, 700, us.blank ? DUP : INK, 32);
      alTo(ub, us, 18, 26); if (pro && w.mg) put(ub, w.mg, 18, 400, MUTED, 25, { gap: 4 });
      if (us.limit) put(ub, us.limit, 18, 400, BODY, 25, { gap: 2 });
      if (us.note) put(ub, T(`備註：${us.note}`, `Note: ${us.note}`), 17, 400, MUTED, 24, { gap: 4 });
      if (q.days) put(qb, q.days, 21, 700, INK, 30);
      if (q.all) put(qb, q.all, 19, 400, BODY, 27);
      if (q.end) put(qb, q.end, 17, 400, MUTED, 24);
      if (!qb.length) put(qb, '—', 20, 400, MUTED, 28);
      return { w, cells: [nm, ub, qb], h: Math.max(PIC, hOf(nm), hOf(ub), hOf(qb)) + 2 * PAD };
    });
    const TH = 44;
    let y = sheet(P + HEAD + TH + body.reduce((t, r) => t + r.h, 0) + 24 + FOOT + P);
    const top = y;
    ctx.fillStyle = HEADBG; ctx.fillRect(P, y, TW0, TH); ctx.fillStyle = INK; ctx.font = f(19, 700);
    ['', T('藥品', 'Medicine'), pro ? 'Sig' : T('用法', 'How to take'), pro ? 'Total' : T('天數・數量', 'Days · amount')].forEach((t, j) => ctx.fillText(fit(t, CW[j] - 2 * PAD), CX[j] + PAD, y + 12));
    y += TH; hr(P, y, TW0, FRAME, 2);
    body.forEach(({ w, cells, h }, i) => {
      if (i) hr(P, y, TW0);
      pill(w, CX[0] + PAD, y + PAD, PIC);
      cells.forEach((L, j) => draw(L, CX[j + 1] + PAD, y + PAD));
      y += h;
    });
    ctx.strokeStyle = FRAME; ctx.lineWidth = 2; ctx.strokeRect(P, top, TW0, y - top);
    foot(y + 24);
    return c;
  }
  if (tpl === 'band') {
    // C: a coloured band per drug, by what it is for
    const BH = 52, BP = 20, PIC = phone ? 130 : 116, IW = TW0 - 2 * BP, RW = IW - PIC - 22, side = !phone, LW = side ? Math.round(RW * 0.48) : RW, UW = side ? RW - LW - 28 : RW;
    const blocks = rows.map((w, i) => {
      const rb = box(LW), bd = mcBand(w);
      mcInfo(w).filter(([, k]) => pro || k !== 'pu' || !w.pu).forEach(([t, k]) => infoLine(rb, t, k, 1, pro ? 0.95 : 0.92, pro));
      if (w.flags.length) put(rb, w.flags.join(T('　', '   ')), 19, 700, SE, 28, { bg: SEBG, gap: 6 });
      warnTo(rb, w, 19, 28);
      const us = useBox(w, UW, 1), ef = mcEff(w).length ? effBox(w, IW, 1) : null, LB = 30;
      const rh = side ? Math.max(hOf(rb), LB + hOf(us)) : hOf(rb) + (rb.length ? 12 : 0) + LB + hOf(us), body = Math.max(PIC, rh);
      return { w, i, bd, rb, us, ef, body, rh, LB, h: BH + BP + body + (ef ? 18 + hOf(ef) : 0) + BP };
    });
    let y = sheet(P + HEAD + blocks.reduce((t, b) => t + b.h + 16, 0) + 10 + FOOT + P);
    blocks.forEach(({ w, i, bd, rb, us, ef, body, rh, LB, h }) => {
      ctx.fillStyle = bd.bg; ctx.beginPath(); ctx.roundRect(P, y, TW0, BH, [14, 14, 0, 0]); ctx.fill();
      frame(P, y, TW0, h, bd.ink, 2);
      ctx.fillStyle = bd.ink; ctx.font = f(20, 700); ctx.textAlign = 'right'; const lw = bd.label ? ctx.measureText(bd.label).width : 0; if (bd.label) ctx.fillText(bd.label, P + TW0 - BP, y + 15); ctx.textAlign = 'left';
      const L = box(TW0 - 2 * BP - lw - 24); put(L, fit(mcTitle(w), TW0 - 2 * BP - lw - 70), 25, 700, bd.ink, BH - 14, { badge: String(i + 1) }); draw(L.slice(0, 1), P + BP, y + 7);
      const x0 = P + BP, y0 = y + BH + BP;
      const yr = y0 + (body - rh) / 2, xr = x0 + PIC + 22, yu = side ? yr : yr + hOf(rb) + (rb.length ? 12 : 0), xu = side ? xr + LW + 28 : xr;
      pill(w, x0, y0 + (body - PIC) / 2, PIC); draw(rb, xr, yr);
      ctx.fillStyle = MUTED; ctx.font = f(19, 700); ctx.fillText(pro ? 'Sig' : T('用法', 'How to take'), xu, yu + 2); draw(us, xu, yu + LB);
      if (side) { ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(xu - 14, y0); ctx.lineTo(xu - 14, y0 + body); ctx.stroke(); }
      if (ef) { const yy = y0 + body + 9; hr(x0, yy, IW); draw(ef, x0, yy + 9); }
      y += h + 16;
    });
    foot(y + 10);
    return c;
  }
  const useL = pro ? 'Sig' : T('用法', 'How to take');
  if (phone) {
    // one framed block per drug: picture and name on top, then how to take it, then what it does
    const S = 1.25, BP = 26, PIC = 150, IW = TW0 - 2 * BP, LBL = 40;
    const blocks = rows.map((w, i) => {
      const nm = nameBox(w, i, IW - PIC - 24, S), us = useBox(w, IW, S), ef = mcEff(w).length ? effBox(w, IW, S) : null;
      const top = Math.max(PIC, hOf(nm)), h = BP + top + 22 + LBL + hOf(us) + (ef ? 24 + hOf(ef) : 0) + BP;
      return { w, nm, us, ef, top, h };
    });
    const H = P + HEAD + blocks.reduce((s, b) => s + b.h + 20, 0) + 10 + FOOT + P;
    c.width = W; c.height = H;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'top';
    head(P);
    let y = P + HEAD - 14;
    const label = (t, yy) => { ctx.fillStyle = MUTED; ctx.font = f(24, 700); ctx.fillText(t, P + BP, yy + 6); };
    const rule = (yy) => { ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(P + BP, yy); ctx.lineTo(W - P - BP, yy); ctx.stroke(); };
    blocks.forEach(({ w, nm, us, ef, top, h }) => {
      ctx.strokeStyle = FRAME; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(P, y, TW0, h, 16); ctx.stroke();
      let yy = y + BP;
      pill(w, P + BP, yy, PIC); draw(nm, P + BP + PIC + 24, yy);
      yy += top + 22; rule(yy - 10);
      label(useL, yy); yy += LBL; draw(us, P + BP, yy); yy += hOf(us);
      if (ef) { yy += 24; rule(yy - 12); draw(ef, P + BP, yy); }
      y += h + 20;
    });
    foot(y + 10);
    return c;
  }
  // the wide picture: picture | the drug | how to take it over what it does, side by side so each drug stays short
  const BP = 20, PIC = 112, IW = TW0 - 2 * BP, NW = 372, RX = PIC + 18 + NW + 22, RW = IW - RX - 18, LBL = 34;
  const blocks = rows.map((w, i) => {
    const nm = nameBox(w, i, NW, 1), us = useBox(w, RW, 1), ef = mcEff(w).length ? effBox(w, RW, 1) : null;
    const top = Math.max(PIC, hOf(nm), LBL + hOf(us) + (ef ? 24 + hOf(ef) : 0));
    return { w, nm, us, ef, top, h: BP + top + BP };
  });
  const H = P + HEAD + blocks.reduce((t, k) => t + k.h + 14, 0) + 10 + FOOT + P;
  c.width = W; c.height = H;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'top';
  head(P);
  let y = P + HEAD - 14;
  const label = (t, x, yy) => { ctx.fillStyle = MUTED; ctx.font = f(21, 700); ctx.fillText(t, x, yy + 4); };
  blocks.forEach(({ w, nm, us, ef, top, h }) => {
    ctx.strokeStyle = FRAME; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(P, y, TW0, h, 14); ctx.stroke();
    const x0 = P + BP, xr = x0 + RX + 18, xn = x0 + PIC + 18;
    // the picture and the name sit in the middle of the row
    pill(w, x0, y + BP + (top - PIC) / 2, PIC); draw(nm, xn, y + BP + Math.max(0, (top - hOf(nm)) / 2));
    ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0 + RX, y + BP); ctx.lineTo(x0 + RX, y + BP + top); ctx.stroke();
    let yy = y + BP;
    label(useL, xr, yy); yy += LBL; draw(us, xr, yy);
    if (ef) { yy += hOf(us) + 12; hr(xr, yy, RW); yy += 12; draw(ef, xr, yy); }
    y += h + 14;
  });
  foot(y + 10);
  return c;
}
const mcBase = () => `${(mc().title || T('我的用藥', 'My medicines')).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 40) || 'medication'}-${mc().date || todayISO()}`;
const mcFile = (phone) => `${mcBase()}${mcPro() ? T('-專業版', '-clinician') : ''}${phone ? T('-手機', '-phone') : ''}.png`;
async function mcPng(phone) {
  const c = await mcCanvas(phone);
  c.toBlob((b) => { if (!b) { RT.toast(T('無法產生圖片', 'Could not make the picture'), 3000); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = mcFile(phone); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
}
// sharing happens on phones, so it sends the phone picture
async function mcShare() {
  const c = await mcCanvas(true);
  const b = await new Promise((res) => c.toBlob(res, 'image/png')); if (!b) return;
  const file = new File([b], mcFile(true), { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: mc().title || T('我的用藥', 'My medicines') }); } catch (e) { /* closed */ } }
  else mcPng(true);
}
// how many drugs a page holds in each style, roughly, on A4
const mcLong = (n) => n > ({ std: 5, band: 4 }[mcTpl()] || Infinity);
async function mcPdf() {
  // a copy of the card as the only thing on the page, so the print has no blank pages after it
  const html = document.documentElement, src = $('mcard'); if (!src || $('mcPrint')) return;
  const pr = document.createElement('div'); pr.id = 'mcPrint'; pr.appendChild(src.cloneNode(true)); pr.firstChild.removeAttribute('id');
  pr.classList.toggle('roomy', mc().items.length <= 6);   // space on the page: the list style prints more of each indication
  document.body.appendChild(pr);
  if (!pr.querySelector('[data-mcqr] svg')) await Promise.race([mcQrFill(pr), new Promise((r) => setTimeout(r, 4000))]);   // pressed before the QR code was drawn
  html.classList.add('mc-printing'); const title0 = document.title; document.title = mcBase() + (mcPro() ? T('-專業版', '-clinician') : '');
  const done = () => { html.classList.remove('mc-printing'); document.title = title0; pr.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  // let the photos arrive before the print dialog takes its snapshot
  const imgs = [...pr.querySelectorAll('img')].filter((i) => !i.complete);
  Promise.race([Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 4000))]).then(() => { mcFallback(pr); window.print(); });
}
// the part of a typed Sig that could not be read, beside what was made of the rest
const mcBadHTML = (it) => (it && it.bad ? ` <span class="mc-bad">${T('看不懂：', 'Not understood: ')}${esc(it.bad)}</span>` : '');
// after a change to one drug: save soon, redraw the card, refresh its summary, its Sig and its reading;
// the box being typed in is left alone, and the picks are redrawn when asked
function mcTouched(i, o = {}) {
  const it = mc().items[i], r = it && nhiD && nhiD.byCode.get(it.c);
  // what could not be read stays named until the dosing is written or picked anew, or somebody says it has been seen
  if (it && (o.fromSig || o.freq)) { if (o.bad && o.bad.length) it.bad = o.bad.join('、'); else delete it.bad; }
  mcSaveSoon(); mcRedraw(); if (!r) return;
  const w = mcRow(it), u = w.u, st = w.st, li = document.querySelector(`#vCard .mc-list li[data-i="${i}"]`);
  const el = li && li.querySelector('.mc-sum'); if (el) { el.innerHTML = esc(w.sig || mcSummary(u, st) || MC_NO()) + mcBadHTML(it); el.classList.toggle('sig', !!w.sig); el.classList.toggle('blank', w.blank); }
  const sig = $(`mcSig-${i}`); if (sig && !o.fromSig && !o.words) sig.value = mcPro() ? mcSig(u, st) : '';
  const zh = $(`mcSigZh-${i}`); if (zh) zh.innerHTML = mcReading(it, u, st);
  if (o.pu) {
    const h = li && li.querySelector('.mc-h'), t = h && h.querySelector('.mc-pu'); if (t) t.remove(); if (h && w.pu) h.insertAdjacentHTML('beforeend', `<span class="mc-pu">${esc(w.pu)}</span>`);
    const row = $(`mcPuR-${i}`); if (row && o.pu !== 'typed') { row.innerHTML = mcPuRow(it, i, r, w.name); row.querySelector('[data-mcpu]:checked')?.focus(); } else if (row) row.querySelectorAll('[data-mcpu]').forEach((c) => { c.checked = !!it.pu && mcPuText(it.pu) === mcPuText(c.dataset.mcpu); });
  }
  if (o.pk) {
    const pk = $(`mcPk-${i}`); if (!pk) return;
    const act = document.activeElement, sel = act && pk.contains(act) ? ['data-mcrt', 'data-mcfq', 'data-mcsl', 'data-mcprn', 'data-mcml', 'data-mcun', 'data-mcdy', 'data-mcwd', 'data-mcstep', 'data-mcf', 'data-mcp', 'data-mcsq'].map((a) => (act.hasAttribute(a) ? `[${a}="${act.getAttribute(a)}"]${act.dataset.dir ? `[data-dir="${act.dataset.dir}"]` : ''}` : '')).find(Boolean) : '';
    pk.innerHTML = mcPk(it, i, r[N.form], r[N.zh] || r[N.en]);
    if (sel) { const f = pk.querySelector(sel); if (f) f.focus(); }
  }
}
const mcSaveSoon = RT.debounce(save, 300);
async function mcRefocus(sel) { await renderCard(); const el = document.querySelector('#vCard ' + sel); if (el) el.focus(); }
const mcSlotsOf = (it) => (it.sl && typeof it.sl === 'object' ? { ...it.sl } : {});
// moves a drug in the list, keeping the open editor with its drug
function mcMove(from, to) {
  const m = mc(); if (to < 0 || to >= m.items.length || to === from) return false;
  const [x] = m.items.splice(from, 1); m.items.splice(to, 0, x);
  if (mcOpen === from) mcOpen = to; else if (from < mcOpen && mcOpen <= to) mcOpen--; else if (to <= mcOpen && mcOpen < from) mcOpen++;
  save(); return true;
}
$('vCard').addEventListener('pointerdown', (e) => {
  const g = e.target.closest('[data-mcdrag]'); if (!g || e.button > 0) return;
  e.preventDefault();
  const li = g.closest('li'), list = li.parentElement, from = +g.dataset.mcdrag;
  // the row moves in the page while dragging, which drops pointer capture, so the page listens
  li.classList.add('drag');
  const move = (ev) => {
    const over = [...list.children].find((x) => { if (x === li) return false; const r = x.getBoundingClientRect(); return ev.clientY >= r.top && ev.clientY <= r.bottom; });
    if (!over) return;
    const r = over.getBoundingClientRect(); list.insertBefore(li, ev.clientY < r.top + r.height / 2 ? over : over.nextSibling);
  };
  const done = () => {
    document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', done); document.removeEventListener('pointercancel', done); li.classList.remove('drag');
    const to = [...list.children].indexOf(li);
    if (mcMove(from, to)) mcRefocus(`[data-mcdrag="${to}"]`); else renderCard();
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', done);
  document.addEventListener('pointercancel', done);
});
['focusin', 'click'].forEach((ev) => $('vCard').addEventListener(ev, (e) => { if (e.target.matches('.mc-w-pu') && e.target.getAttribute('aria-expanded') !== 'true') mcPuDraw(e.target, true); }));
$('vCard').addEventListener('focusout', (e) => { if (e.target.matches('.mc-w-pu')) mcPuDraw(e.target, false); });
// before the box loses the focus, which would close the list
$('vCard').addEventListener('pointerdown', (e) => { const li = e.target.closest('.mc-pu-w li'); if (li) { e.preventDefault(); mcPuPick(li.closest('.mc-pu-w').querySelector('input'), li); } });
$('vCard').addEventListener('keydown', (e) => {
  if (e.target.matches('.mc-w-pu')) {
    const inp = e.target, os = [...inp.parentElement.querySelectorAll('li')], at = os.findIndex((o) => o.classList.contains('at'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!os.length) { mcPuDraw(inp, true); return; }
      const k = (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + os.length) % os.length; os.forEach((o, j) => o.classList.toggle('at', j === k)); os[k].scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', os[k].id);
    } else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); mcPuPick(inp, os[at]); }
    else if (e.key === 'Escape' && os.length) { e.preventDefault(); e.stopPropagation(); mcPuDraw(inp, false); }
    return;
  }
  if (e.target.id === 'mcAddQ') {
    const opts = [...document.querySelectorAll('#mcSug [data-mcpick]:not([disabled])')];
    if (e.key === 'Enter') { e.preventDefault(); const one = opts.length === 1 ? opts[0] : null, exact = opts.find((b) => b.dataset.mcpick === e.target.value.trim().toUpperCase()); if (exact || one) mcPickAdd((exact || one).dataset.mcpick); else if (opts.length) opts[0].focus(); }
    else if (e.key === 'ArrowDown' && opts.length) { e.preventDefault(); opts[0].focus(); }
    else if (e.key === 'Escape') { e.target.value = ''; mcSugDraw(''); }
    return;
  }
  if (e.target.matches('#mcSug [data-mcpick]') && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Escape')) {
    e.preventDefault(); const opts = [...document.querySelectorAll('#mcSug [data-mcpick]:not([disabled])')], k = opts.indexOf(e.target);
    if (e.key === 'Escape' || (e.key === 'ArrowUp' && k <= 0)) $('mcAddQ').focus(); else (opts[k + (e.key === 'ArrowDown' ? 1 : -1)] || e.target).focus();
    return;
  }
  const g = e.target.closest('[data-mcdrag]'); if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const k = +g.dataset.mcdrag, to = k + (e.key === 'ArrowUp' ? -1 : 1);
  if (mcMove(k, to)) mcRefocus(`[data-mcdrag="${to}"]`);
});
$('vCard').addEventListener('click', (e) => {
  const pk = e.target.closest('[data-mcpick]'); if (pk) { mcPickAdd(pk.dataset.mcpick); return; }
  const mo = e.target.closest('[data-mcmo]');
  if (mo) {
    const k = mo.dataset.mcmo, open = !mcAllRows.has(k); if (open) mcAllRows.add(k); else mcAllRows.delete(k);
    document.querySelectorAll(`#vCard [data-mcrow="${k}"]`).forEach((r) => { r.classList.toggle('all', open); const b = r.querySelector('[data-mcmo]'); if (b) { b.setAttribute('aria-expanded', String(open)); b.textContent = open ? T('收起', 'Less') : T('更多…', 'More…'); } });
    return;
  }
  const g = e.target.closest('[data-go]'); if (g) { setView('search', true); goCode(g.dataset.go); return; }
  const go = e.target.closest('[data-mcgo]'); if (go) { setView(go.dataset.mcgo); window.scrollTo({ top: 0 }); return; }
  const m = mc(), b = e.target.closest('button'); if (!b) return;
  const i = b.dataset.i != null ? +b.dataset.i : NaN, it = m.items[i];
  if (b.dataset.mctoday != null) { m.date = todayISO(); save(); mcRefocus('#mcDate'); return; }
  if (b.dataset.mcfix != null) { mcOpen = +b.dataset.mcfix; mcPane = 'ed'; const k = mcOpen; mcRefocus(`[data-mcopen="${k}"]`).then(() => document.querySelector(`#vCard .mc-list li[data-i="${k}"]`)?.scrollIntoView({ block: 'start', behavior: motionOK() ? 'smooth' : 'auto' })); return; }
  if (b.dataset.mcok != null && it) { delete it.bad; mcTouched(i, { words: true }); return; }
  if (b.dataset.mctell && it) {
    const t = b.dataset.mctell, l = String(it.se || '').split(/[；;]/).map((s) => s.trim()).filter(Boolean), on = !l.includes(t), n = (on ? [...l, t] : l.filter((s) => s !== t)).join(T('；', '; '));
    if (n.length > 90) { RT.toast(T('注意事項寫滿了，先刪掉一些', 'The care line is full; take something off first'), 2600); return; }
    it.se = n; b.setAttribute('aria-pressed', String(on)); const box = document.querySelector(`#vCard [data-mcse="${i}"]`); if (box) box.value = n; mcTouched(i, { words: true }); return;
  }
  if (b.dataset.mcfit != null) { m.tpl = 'list'; save(); mcRefocus('[data-mctpl]'); return; }
  if (b.dataset.mcundo) { if (b.dataset.mcundo === '1') mcPutBack(); else { mcUndo = null; clearTimeout(mcUndoT); } renderCard(); return; }
  if (b.dataset.mcdel != null) { const k = +b.dataset.mcdel, gone = m.items[k]; if (gone) { const nm = (nhiD && nhiD.byCode.get(gone.c)) ? mcRow(gone).name : gone.c; mcRemoved([[k, gone]], T(`已移除「${nm}」`, `Removed ${nm}`)); } m.items.splice(k, 1); if (mcOpen === k) mcOpen = -1; else if (mcOpen > k) mcOpen--; save(); mcBadge(); renderCard(); return; }
  if (b.hasAttribute('data-mcmore')) { const p = b.previousElementSibling, open = p.classList.toggle('open'); b.setAttribute('aria-expanded', open); b.textContent = open ? T('收起', 'Less') : T('展開', 'More'); return; }
  if (b.dataset.mcin) { if (b.dataset.mcin === 'take') mcTake(); else mcIn = null; renderCard(); return; }
  if (b.dataset.mcpane) { mcPane = b.dataset.mcpane; const box = b.closest('.mc'); box.dataset.pane = mcPane; box.querySelectorAll('[data-mcpane]').forEach((x) => x.setAttribute('aria-pressed', x === b)); box.scrollIntoView({ block: 'start' }); return; }
  if (b.dataset.mcver) { if (m.ver !== b.dataset.mcver) { m.ver = b.dataset.mcver; save(); mcRefocus(`[data-mcver="${m.ver}"]`); } return; }
  if (b.dataset.mcopen != null) { const k = +b.dataset.mcopen; mcOpen = mcOpen === k ? -1 : k; mcRefocus(`[data-mcopen="${k}"]`); return; }
  if (b.dataset.mcstep && it) {
    const key = b.dataset.mcstep, dir = +b.dataset.dir, r = nhiD.byCode.get(it.c), u = mcUseOf(it, r ? r[N.form] : ''), st = mcSlots(u);
    if (key === 'n') {
      // one amount for every dose: with set times, each time takes it
      const on = st.list.filter((a) => a.on), cur = mcUsesSlots(u) && on.length ? on[0].q : u.qty, v = mcStep(cur, dir, '½');
      it.n = v; if (mcUsesSlots(u) && on.length) it.sl = Object.fromEntries(on.map((a) => [a.k, v]));
    } else {
      const k = key.slice(2), v = mcStep(mcSlotQty(u, k) || '0', dir, '0'), sl = mcSlotsOf(it);
      if (mcNum(v) > 0) sl[k] = v; else delete sl[k];
      it.sl = Object.fromEntries(MC_SLOT.filter(([s]) => s in sl).map(([s]) => [s, sl[s]]));
    }
    mcTouched(i, { pk: true }); return;
  }
  if (b.id === 'mcPng') mcPng();
  else if (b.id === 'mcPngPh') mcPng(true);
  else if (b.id === 'mcPdf') mcPdf();
  else if (b.id === 'mcShare') mcShare();
  else if (b.id === 'mcClear') { if (m.items.length) mcRemoved(m.items.map((x, k) => [k, x]), T(`已清空 ${m.items.length} 種藥`, `Removed all ${m.items.length} medicines`)); m.items = []; mcOpen = -1; save(); mcBadge(); renderCard(); document.querySelector('#vCard [data-mcundo="1"]')?.focus(); }
});
$('vCard').addEventListener('input', (e) => {
  const t = e.target, m = mc();
  if (t.id === 'mcAddQ') { clearTimeout(mcSugT); mcSugT = setTimeout(() => mcSugDraw(t.value), 120); return; }
  if (t.id === 'mcTitle') { m.title = t.value.slice(0, 40); mcSaveSoon(); mcRedraw(); return; }
  if (t.id === 'mcDate') { m.date = t.value; mcSaveSoon(); mcRedraw(); return; }
  const i = +(t.dataset.i ?? t.dataset.mcuse ?? t.dataset.mcse), it = m.items[i]; if (!it || t.tagName !== 'INPUT' || t.type === 'radio' || t.type === 'checkbox') return;
  // the Sig box: whatever it understands goes into the picks; the rest is named
  if (t.hasAttribute('data-mcsig')) {
    const { p, bad, any } = mcParseSig(t.value, mcFormOf(it.c));
    // the box is the whole dosing: a frequency taken out of it is taken off the card too
    if (any || (mcPro() && !t.value.trim())) { if (!p.fm) MC_FQ_KEYS.forEach((k) => delete it[k]); Object.assign(it, p); if (p.n == null) delete it.n; }
    mcTouched(i, { fromSig: true, bad, pk: true }); return;
  }
  if (t.dataset.mcuse != null) { it.u = t.value.slice(0, 60); mcTouched(i, { words: true }); return; }
  if (t.dataset.mcse != null) { it.se = t.value.slice(0, 90); mcTouched(i, { words: true }); document.querySelectorAll(`#mcTell-${i} [data-mctell]`).forEach((x) => x.setAttribute('aria-pressed', String(mcTellHas(it, x.dataset.mctell)))); return; }
  if (t.dataset.mcf === 'pu') { it.pu = t.value.trim().slice(0, 40); mcPuDraw(t, true); mcTouched(i, { words: true, pu: 'typed' }); return; }
  if (t.dataset.mcp) it[t.dataset.mcp] = t.value.replace(/\D/g, '').slice(0, 3);
  else if (t.dataset.mcsq) {
    const k = t.dataset.mcsq, v = t.value.trim().slice(0, 6), sl = mcSlotsOf(it);
    if (v && mcNum(v) !== 0) sl[k] = v; else delete sl[k];
    it.sl = Object.fromEntries(MC_SLOT.filter(([s]) => s in sl).map(([s]) => [s, sl[s]]));
    t.closest('.mc-sc').classList.toggle('on', k in it.sl);
  }
  else if (t.dataset.mcf === 'n') {
    const v = t.value.trim().slice(0, 6); it.n = v;
    const r = nhiD.byCode.get(it.c), u = mcUseOf(it, r ? r[N.form] : '');
    if (mcUsesSlots(u) && v && v !== '—') it.sl = Object.fromEntries(Object.keys(mcSlotsOf(it)).map((k) => [k, v]));
  }
  else if (t.dataset.mcf === 'd') { it.d = t.value.replace(/\D/g, '').slice(0, 4); document.querySelectorAll(`#vCard [data-mcdy][data-i="${i}"]`).forEach((r) => { r.checked = r.dataset.mcdy === it.d; }); }
  else return;
  mcTouched(i);
});
$('vCard').addEventListener('change', (e) => {
  const t = e.target, m = mc();
  if (t.matches('[data-mctpl]')) { m.tpl = t.value; save(); mcRefocus('[data-mctpl]'); return; }
  if (t.dataset.mcshow) { mcShow()[t.dataset.mcshow] = t.checked; save(); if (t.dataset.mcshow === 'ind') renderCard(); else mcRedraw(); return; }
  const i = +t.dataset.i, it = m.items[i]; if (!it) return;
  if (t.dataset.mcrt) it.rt = t.dataset.mcrt;
  else if (t.dataset.mcfq) { mcApplyFq(it, t.dataset.mcfq); mcTouched(i, { pk: true, freq: true }); return; }
  else if (t.dataset.mcprn) { mcSetPrn(it, t.checked, mcPro()); mcTouched(i, { pk: true, freq: true }); return; }
  else if (t.dataset.mcpu) { it.pu = t.dataset.mcpu; mcTouched(i, { words: true, pu: 'picked' }); return; }
  else if (t.dataset.mcsl) {
    // a time of day ticked on the person's card: on a weekly drug it goes with the weekdays, otherwise it is every day (or when needed)
    const u = mcUseOf(it, mcFormOf(it.c)), sl = mcUsesSlots(u) ? { ...u.sl } : {}, k = t.dataset.mcsl, prn = u.fm === 'prn' || u.pr; if (t.checked) sl[k] = it.n || u.qty || '1'; else delete sl[k];
    if (u.fm !== 'week') { MC_FQ_KEYS.forEach((x) => delete it[x]); it.fm = 'day'; if (prn && Object.keys(sl).length) it.pr = '1'; }
    it.sl = Object.fromEntries(MC_SLOT.filter(([s]) => s in sl).map(([s]) => [s, sl[s]])); mcTouched(i, { pk: true, freq: true }); return;
  }
  else if (t.dataset.mcml != null) it.ml = t.dataset.mcml;
  else if (t.dataset.mcun) it.un = t.dataset.mcun;
  else if (t.dataset.mcdy) it.d = t.dataset.mcdy;
  else if (t.dataset.mcwd) {
    // once a week has one day: picking another moves it. For the rest, a day more than was said is a day more a week
    const u = mcUseOf(it, ''), once = mcWk(u).n === 1, w = new Set(once && t.checked ? [] : u.wd); if (t.checked) w.add(t.dataset.mcwd); else w.delete(t.dataset.mcwd);
    if (it.fm !== 'week') { MC_FQ_KEYS.forEach((x) => delete it[x]); it.fm = 'week'; }
    it.wd = MC_WD.map((d) => d[0]).filter((d) => w.has(d)); it.wn = String(Math.max(mcWk(u).n || 1, it.wd.length)); mcTouched(i, { pk: true, freq: true }); return;
  }
  else return;
  mcTouched(i, { pk: true });
});
mcBadge();

/* pill finder: colour, shape, score line, imprint and size, from the TFDA appearance data */
const PILL_COL = [['白', 'White', '#f5f4f0'], ['黃', 'Yellow', '#f0d24a'], ['粉', 'Pink', '#f1a9c0'], ['橘', 'Orange', '#f09a4c'], ['紅', 'Red', '#d6463c'], ['藍', 'Blue', '#4b7fd6'], ['綠', 'Green', '#53ad6b'], ['棕', 'Brown', '#8b5a3c'], ['紫', 'Purple', '#8f6bcf'], ['灰', 'Grey', '#9b9b9b'], ['黑', 'Black', '#2a2a2a'], ['透明', 'Clear', '']];
const PILL_SHAPE = [['圓形', 'Round'], ['橢圓形', 'Oval'], ['膠囊', 'Capsule'], ['四邊形', 'Four-sided'], ['三角形', 'Triangle'], ['多邊形', 'Polygon'], ['水滴形', 'Teardrop'], ['雙圓形', 'Double round'], ['其他', 'Other']];
const PILL_SCORE = [['無', 'None'], ['直線', 'Line'], ['十字', 'Cross']];
const PILL_DEF = { col: [], shape: '', score: '', mark: '', size: '' };
const pillS = () => (S.pill = { ...PILL_DEF, ...(S.pill || {}) });
const normMark = (s) => String(s || '').toUpperCase().replace(/[\s/|;,.\-]+/g, '');
// letters and digits that look the same on a tablet: always read as one (0 and O, 1 and I and L), or only when nothing else fits
const alikeMark = (s) => s.replace(/[OQ]/g, '0').replace(/[IL]/g, '1');
const looseMark = (s) => alikeMark(s).replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6');
/* How well the imprint fits what was typed: 0 all of it, 1 the start, 2 a part of it (either side first), 3 every piece somewhere,
   4 and 5 the same with look-alikes taken as one, 9 not at all. */
function markFit(it, q, bits) {
  const at = (sides, k, ks) => { const [a, b] = sides, ab = a + b, ba = b + a; return ab === k || ba === k || a === k || b === k ? 0 : ab.startsWith(k) || ba.startsWith(k) ? 1 : ab.includes(k) || ba.includes(k) ? 2 : ks.length > 1 && ks.every((x) => a.includes(x) || b.includes(x)) ? 3 : 9; };
  const r = at(it.sides, q, bits); if (r < 9) return r;
  const l = at(it.alike, alikeMark(q), bits.map(alikeMark)); return l < 3 ? 4 : l < 9 ? 5 : 9;
}
let pillIdx = null;
function pillIndex() {
  if (pillIdx && pillIdx.f === fdaD.rows.length && pillIdx.n === nhiD.rows.length) return pillIdx;
  const C = {}; extraD.lookCols.forEach((c, i) => (C[c] = i));
  const items = [], parts = (v) => String(v || '').split(';;;').map((x) => x.trim()).filter(Boolean);
  Object.entries(extraD.looks).forEach(([no, ls]) => {
    const f = licIdx().byNo.get(no); if (!f) return;
    const rs = (licIdx().codes.get(no) || []).slice().sort((a, b) => (b[N.price] > 0) - (a[N.price] > 0) || a[N.price] - b[N.price]);
    ls.forEach((l) => items.push({ no, f, rs, l, col: parts(l[C.colour]), shape: parts(l[C.shape]), score: parts(l[C.score]), mark: normMark([l[C.mark1], l[C.mark2]].join(' ')), sides: [normMark(l[C.mark1]), normMark(l[C.mark2])], alike: [alikeMark(normMark(l[C.mark1])), alikeMark(normMark(l[C.mark2]))], size: parseFloat(l[C.size]) || null, C }));
  });
  pillIdx = { f: fdaD.rows.length, n: nhiD.rows.length, items };
  return pillIdx;
}
const shapeHit = (want, have) => have.some((h) => (want === '多邊形' ? /[五六八]邊形/.test(h) : want === '其他' ? /其他/.test(h) : h === want));
function pillSearch(p = pillS()) {
  const q = normMark(p.mark), bits = String(p.mark || '').split(/[\s/|;,，、]+/).map(normMark).filter(Boolean), sz = parseFloat(p.size);
  if (!p.col.length && !p.shape && !p.score && !q && !(sz > 0)) return null;
  const rest = pillIndex().items.filter((it) => (!p.col.length || p.col.every((c) => it.col.includes(c)))
      && (!p.shape || shapeHit(p.shape, it.shape))
      && (!p.score || it.score.includes(p.score))
      && (!(sz > 0) || (it.size && Math.abs(it.size - sz) <= 1)));
  const fit = new Map(); let res = rest;
  if (q) {
    res = rest.filter((it) => { if (!it.mark) return false; const k = markFit(it, q, bits); fit.set(it, k); return k < 9; });
    if (!res.length && q.length > 1) { const lq = looseMark(q); res = rest.filter((it) => it.mark && (looseMark(it.sides[0] + it.sides[1]).includes(lq) || looseMark(it.sides[1] + it.sides[0]).includes(lq))); res.forEach((it) => fit.set(it, 6)); }
  }
  res.alike = q ? res.filter((it) => fit.get(it) >= 4).length : 0;
  return res.sort((a, b) => (q ? fit.get(a) - fit.get(b) || a.mark.length - b.mark.length : 0)
      || (b.rs.some((r) => r[N.price] > 0) - a.rs.some((r) => r[N.price] > 0))
      || String(a.f[F.zh] || a.f[F.en]).localeCompare(String(b.f[F.zh] || b.f[F.en]), 'zh-Hant'));
}
let pillShown = 60;
// nothing fits: which single condition is in the way, and what is left without it
function pillLoosen() {
  const p = pillS(), out = [];
  const drops = [['col', p.col.length, () => T(`不管顏色（${p.col.join('、')}）`, 'Any colour'), { col: [] }], ['shape', p.shape, () => T(`不管形狀（${p.shape}）`, 'Any shape'), { shape: '' }], ['score', p.score, () => T(`不管刻痕（${p.score}）`, 'Any score line'), { score: '' }],
    ['size', parseFloat(p.size) > 0, () => T(`不管大小（${p.size} mm）`, 'Any size'), { size: '' }], ['mark', normMark(p.mark), () => T(`不管藥上的字（${p.mark.trim()}）`, 'Any imprint'), { mark: '' }]].filter((d) => d[1]);
  if (drops.length < 2) return out;
  drops.forEach(([k, , say, chg]) => { const r = pillSearch({ ...p, ...chg }); if (r && r.length) out.push([k, say(), r.length]); });
  // two of them are off: keep the imprint alone, the surest of all
  if (!out.length && normMark(p.mark)) { const r = pillSearch({ ...PILL_DEF, mark: p.mark }); if (r && r.length) out.push(['others', T('只看藥上的字', 'The imprint alone'), r.length]); }
  return out.sort((a, b) => (a[0] === 'mark') - (b[0] === 'mark') || a[2] - b[2]);
}
async function renderPill() {
  const box = $('vPill');
  if (!box.querySelector('.pill-f')) {
    const p = pillS();
    box.innerHTML = `<div class="pill-f">
      <p class="pill-lead">${T('手上有一顆不知道是什麼的藥？依外觀找：顏色、形狀、刻痕和藥上的字，條件越多越準。資料來自食藥署藥品外觀資料集，只涵蓋有登錄外觀的許可證。', 'Holding a pill you cannot name? Find it by how it looks: colour, shape, score line and the imprint. The more you give, the fewer matches. From the TFDA appearance dataset, so only licences with a recorded appearance are covered.')}</p>
      <div class="pf-row"><span class="pf-k">${T('顏色', 'Colour')}<small>${T('膠囊可選兩色', 'two for a capsule')}</small></span><div class="pf-v">${PILL_COL.map(([zh, en, hex]) => `<button type="button" class="sw" data-pcol="${zh}" aria-pressed="${p.col.includes(zh)}"><i style="${hex ? `background:${hex}` : ''}"${hex ? '' : ' class="clear"'}></i>${T(zh, en)}</button>`).join('')}</div></div>
      <div class="pf-row"><span class="pf-k">${T('形狀', 'Shape')}</span><div class="pf-v">${PILL_SHAPE.map(([zh, en]) => `<button type="button" class="pc" data-pshape="${zh}" aria-pressed="${p.shape === zh}">${T(zh, en)}</button>`).join('')}</div></div>
      <div class="pf-row"><span class="pf-k">${T('刻痕', 'Score line')}</span><div class="pf-v">${PILL_SCORE.map(([zh, en]) => `<button type="button" class="pc" data-pscore="${zh}" aria-pressed="${p.score === zh}">${T(zh, en)}</button>`).join('')}</div></div>
      <div class="pf-row"><span class="pf-k">${T('藥上的字', 'Imprint')}</span><div class="pf-v"><input id="pMark" autocomplete="off" spellcheck="false" placeholder="${T('例如 MF 1；兩面哪面先都可以', 'e.g. MF 1; either side first')}" value="${esc(p.mark)}"><label class="pf-size">${T('大小約', 'About')} <input id="pSize" type="number" min="1" max="40" step="0.5" inputmode="decimal" value="${esc(p.size)}"> mm</label><button type="button" class="small" id="pClear">${T('清除', 'Clear')}</button></div></div>
    </div><div id="pOut"></div>`;
    box.addEventListener('click', (e) => {
      const p = pillS(), c = e.target.closest('[data-pcol]'), s = e.target.closest('[data-pshape]'), k = e.target.closest('[data-pscore]');
      if (c) { const v = c.dataset.pcol; p.col = p.col.includes(v) ? p.col.filter((x) => x !== v) : [...p.col, v].slice(-2); }
      else if (s) p.shape = p.shape === s.dataset.pshape ? '' : s.dataset.pshape;
      else if (k) p.score = p.score === k.dataset.pscore ? '' : k.dataset.pscore;
      else if (e.target.closest('[data-pdrop]')) { const k = e.target.closest('[data-pdrop]').dataset.pdrop; if (k === 'others') S.pill = { ...PILL_DEF, mark: p.mark }; else p[k] = k === 'col' ? [] : ''; $('pMark').value = pillS().mark; $('pSize').value = pillS().size; }
      else if (e.target.id === 'pClear') { S.pill = { ...PILL_DEF }; $('pMark').value = ''; $('pSize').value = ''; }
      else if (e.target.id === 'pMore') { pillShown += 60; drawPill(); return; }
      else {
        const g = e.target.closest('[data-pgo]'), l = e.target.closest('[data-plic]');
        if (g) { setView('search', true); goCode(g.dataset.pgo); } else if (l) goLic(l.dataset.plic);
        return;
      }
      box.querySelectorAll('[data-pcol]').forEach((b) => b.setAttribute('aria-pressed', String(pillS().col.includes(b.dataset.pcol))));
      box.querySelectorAll('[data-pshape]').forEach((b) => b.setAttribute('aria-pressed', String(pillS().shape === b.dataset.pshape)));
      box.querySelectorAll('[data-pscore]').forEach((b) => b.setAttribute('aria-pressed', String(pillS().score === b.dataset.pscore)));
      pillShown = 60; save(); drawPill();
    });
    const typed = RT.debounce(() => { pillS().mark = $('pMark').value; pillS().size = $('pSize').value; pillShown = 60; save(); drawPill(); }, 200);
    $('pMark').addEventListener('input', typed); $('pSize').addEventListener('input', typed);
  }
  $('pOut').innerHTML = `<div class="loading">${T('載入外觀資料中…', 'Loading the appearance data…')}</div>`;
  try { await Promise.all([loadAll(), loadFdaAll(), loadExtra()]); } catch (e) { $('pOut').innerHTML = `<div class="empty-state">${esc(e.message || e)}</div>`; return; }
  drawPill();
}
function drawPill() {
  if (!extraD || !fdaD || !fdaD.complete) return;
  const res = pillSearch();
  if (!res) { $('pOut').innerHTML = `<div class="empty-state">${T(`選一個顏色、形狀，或輸入藥上的字開始找（共 ${pillIndex().items.length.toLocaleString()} 種外觀）。`, `Pick a colour or shape, or type the imprint (${pillIndex().items.length.toLocaleString()} appearances).`)}</div>`; return; }
  if (!res.length) {
    const ls = pillLoosen();
    $('pOut').innerHTML = `<div class="empty-state">${ls.length ? T('沒有同時符合的外觀。拿掉一個條件會有：', 'Nothing fits all of it. Without one condition there are:') + `<span class="near">${ls.map(([k, s, n]) => `<button type="button" data-pdrop="${k}">${esc(s)} <b>${T(`${n.toLocaleString()} 種`, n.toLocaleString())}</b></button>`).join('')}</span>` : T('沒有符合的外觀。試著只輸入藥上字的一部分；有些藥沒有登錄外觀。', 'Nothing matches. Type only part of the imprint; some drugs have no recorded appearance.')}</div>`; return;
  }
  const card = (it) => {
    const l = it.l, C = it.C, ph = l[C.photo], r = it.rs[0];
    const lk = [lkV(l, C.colour), lkV(l, C.shape), lkV(l, C.size) ? lkV(l, C.size) + ' mm' : '', lkV(l, C.score) && !/^無/.test(lkV(l, C.score)) ? T('刻痕 ', 'score ') + lkV(l, C.score) : '', [lkV(l, C.mark1), lkV(l, C.mark2)].filter(Boolean).join(' / ')].filter(Boolean).join(' · ').replace(/;;;/g, '/');
    const go = r ? `data-pgo="${esc(r[N.code])}"` : `data-plic="${esc(it.no)}"`;
    return `<li><button type="button" class="row c" ${go}>
      <span class="card-ph${ph ? '' : ' noimg'}">${ph ? `<img src="${esc(pic(ph))}" alt="" loading="lazy" decoding="async">` : `${formIcon(it.f[F.form])}<small>${T('沒有照片', 'No photo')}</small>`}</span>
      <span class="card-nm">${nmHTML(it.f[F.zh], it.f[F.en], esc)}</span>
      <span class="card-lk">${esc(lk)}</span>
      <span class="card-lk">${esc(it.f[F.ingredients])}</span>
      <span class="card-pr">${r ? `<b>${r[N.price] > 0 ? '$' + fmtP(r[N.price]) : T('已取消給付', 'Delisted')}</b><span class="cd">${esc(r[N.code])}</span>` : `<span class="nop">${T('無健保價', 'No NHI price')}</span><span>${esc(catShort(it.f[F.category]))}</span>`}</span>
    </button></li>`;
  };
  $('pOut').innerHTML = `<p class="pill-n">${T(`符合 <b>${res.length.toLocaleString()}</b> 種外觀`, `<b>${res.length.toLocaleString()}</b> matching appearances`)}${res.length > pillShown ? T(`，先列 ${pillShown} 種`, `; the first ${pillShown} shown`) : ''}${res.alike ? T(res.alike === res.length ? '。沒有完全一樣的字，以下把容易看錯的字（0 和 O、1 和 I）當成一樣' : `。其中 ${res.alike} 種要把 0 和 O、1 和 I 或 L 當成一樣才符合，排在後面`, res.alike === res.length ? '. No exact match: look-alikes (0 and O, 1 and I) are taken as one' : `. ${res.alike} fit only with look-alikes (0 and O, 1 and I or L) taken as one; they come last`) : ''}</p>
    <ul class="res cards">${res.slice(0, pillShown).map(card).join('')}</ul>${res.length > pillShown ? `<div class="more"><button type="button" id="pMore">${T('再顯示 60 種', 'Show 60 more')}</button></div>` : ''}
    <p class="note">${T('外觀相同的藥很多，請一定再核對藥名、劑量與藥袋，必要時詢問藥師。', 'Many drugs look alike: always check the name, strength and label, and ask a pharmacist when unsure.')}</p>`;
}
// open a licence that has no NHI code, from another view
async function goLic(no) {
  await Promise.all([loadAll(), loadFdaAll()]); await warm();
  setView('search', true); leaveSheet(true);
  chips = []; Q = no; $('q').value = no; shown = 50; open.clear(); openLic.clear();
  if (S.scope !== 'every' && S.scope !== 'lic') setScope('every', true);
  sync(); render(); window.scrollTo({ top: 0 });
  const li = licLi(no); if (li && !openLic.has(no)) openLicRow(li);
  sheetGone();
}

// two columns on a wide window, the second going on where the first ends; one under the other elsewhere
function halves(xs, html, w = () => 1) {
  const tot = sumOf(xs.map(w)); let a = 0, i = 0; while (i < xs.length && (!i || a + w(xs[i]) / 2 <= tot / 2)) a += w(xs[i++]);
  const p = [xs.slice(0, i), xs.slice(i)].filter((x) => x.length).map((x) => `<div>${x.map(html).join('')}</div>`);
  return p.length ? `<div class="two">${p.join('')}</div>` : '';
}

/* this week */
let changesD = null;
async function renderChanges() {
  loadingBox('vChanges');
  try { [changesD] = await Promise.all([changesD || TW.changes(), loadAll(), loadFdaAll(), loadAlerts()]); }
  catch (e) { $('vChanges').innerHTML = `<div class="empty-state">${esc(e.message || e)}</div>`; return; }
  const weeks = changesD.weeks || [];
  if (!weeks.length) {
    $('vChanges').innerHTML = `<div class="vhead"><h2>${T('本週異動', 'This week')}</h2></div><div class="empty-state">${T('還沒有異動紀錄。每週一更新資料時會和上一週比對，第一次比對完成後，新收載、調價、取消給付、新增缺藥與回收、給付規定改版都會列在這裡。', 'No changes recorded yet. Each Monday’s update is compared with the week before; after the first comparison, new listings, price changes, delistings, new shortages and recalls and revised rules appear here.')}</div>`;
    return;
  }
  const wi = Math.min(S.week || 0, weeks.length - 1), w = weeks[wi];
  if (!wi && S.newsSeen !== w.to) { S.newsSeen = w.to; save(); } newsBadge();
  const pct = (o, n) => ((n - o) / o) * 100;
  const moves = [...w.down, ...w.up].map(([c, o, n]) => pct(o, n));
  // histogram of price moves in 2.5% steps, clipped to ±30%
  const bins = new Map(); moves.forEach((p) => { const b = Math.max(-30, Math.min(30, Math.round(p / 2.5) * 2.5)); bins.set(b, (bins.get(b) || 0) + 1); });
  const sec = S.wsec || 'all';
  const CARDS = [['added', '新收載', 'New listings'], ['down', '調降', 'Price cuts'], ['up', '調升', 'Price rises'], ['delisted', '取消給付', 'Delisted'], ['relisted', '恢復給付', 'Relisted'], ['rules', '給付規定改版', 'Rules revised'], ['newShort', '新增缺藥', 'New shortages'], ['resolved', '離開缺藥清單', 'Off the shortage list'], ['newRecalls', '新增回收', 'New recalls']];
  const lic = licIdx();
  const licName = (l) => { const f = lic.byNo.get(l); return f ? nmF(f) : l; };
  const list = (k) => {
    const a = w[k] || [];
    if (!a.length) return '';
    let items = '';
    if (k === 'added') items = a.map(([c, p]) => `<li><span class="t">${drugBtn(c)}<span class="sub">${esc(c)}</span></span><span class="r">${p > 0 ? '$' + fmtP(p) : '—'}</span></li>`).join('');
    else if (k === 'down' || k === 'up') items = a.slice().sort((x, y) => pct(x[1], x[2]) - pct(y[1], y[2])).map(([c, o, n]) => `<li><span class="t">${drugBtn(c)}<span class="sub">${esc(c)}</span></span><span class="r">$${fmtP(o)} → $${fmtP(n)} <b class="${n < o ? 'dn-t' : 'up-t'}">${pct(o, n) > 0 ? '+' : ''}${pct(o, n).toFixed(1)}%</b></span></li>`).join('');
    else if (k === 'delisted') items = a.map(([c, o]) => `<li><span class="t">${drugBtn(c)}<span class="sub">${esc(c)}</span></span><span class="r">${T('原', 'was')} $${fmtP(o)}</span></li>`).join('');
    else if (k === 'relisted') items = a.map(([c, p]) => `<li><span class="t">${drugBtn(c)}<span class="sub">${esc(c)}</span></span><span class="r">$${fmtP(p)}</span></li>`).join('');
    else if (k === 'rules') items = a.map((f) => `<li><span class="t"><b>${esc(f.split('_')[0])}</b><span class="sub">${T('修訂日期', 'revised')} ${esc(TW.ruleDate(f))}</span></span><span class="r"><a href="${TW.ruleUrl(f)}" target="_blank" rel="noopener">PDF ↗</a></span></li>`).join('');
    else if (k === 'newShort' || k === 'resolved') items = a.map((l) => { const h = k === 'resolved' && alertsD ? leftHow(l, w) : null, s = h ? h.s : alertsD ? alertsD.short[l] : null, g = h ? LEFT[h.k]() : null; return `<li><span class="t"><b>${esc(s ? halfW(s[1]) : licName(l))}</b><span class="sub">${esc(l)}</span>${g ? `<span class="tag ${g[0]}" title="${esc(g[2])}">${h.k === 'gone' ? T('沒有公告原因', 'No reason given') : g[1]}</span>` : s ? supplyTag(s[2]) : ''}${codeBtns(l)}</span><span class="r">${esc(s ? s[0] : '')}</span>${s ? `<details><summary>${esc(firstLine(s[2]))}</summary><p>${esc(s[2])}</p></details>` : ''}</li>`; }).join('');
    else if (k === 'newRecalls') items = a.map(([l, d, g]) => `<li><span class="t"><b>${esc(licName(l))}</b><span class="sub">${esc(l)}</span>${codeBtns(l)}</span><span class="r">${esc(d)} · ${GRADE(g)}</span></li>`).join('');
    const c = CARDS.find((x) => x[0] === k);
    return `<h3 class="sec">${T(c[1], c[2])} <small>${a.length}</small></h3><ul class="wl">${items}</ul>`;
  };
  $('vChanges').innerHTML = `<div class="vhead"><h2>${T('本週異動', 'This week')}</h2><p>${esc(w.from)} → ${esc(w.to)}</p></div>
    ${weeks.length > 1 ? `<div class="pills" role="group" aria-label="${T('週次', 'Week')}">${weeks.map((x, i) => `<button type="button" data-week="${i}" aria-pressed="${i === wi}">${esc(x.to.slice(5))}</button>`).join('')}</div>` : ''}
    <div class="cards">${CARDS.filter(([k]) => (w[k] || []).length).map(([k, zh, en]) => `<button type="button" data-wsec="${k}" aria-pressed="${sec === k}"><b>${(w[k] || []).length}</b><span>${T(zh, en)}</span></button>`).join('')}</div>
    ${CARDS.some(([k]) => !(w[k] || []).length) ? `<p class="hint wk0">${T('沒有變動：', 'No change: ')}${CARDS.filter(([k]) => !(w[k] || []).length).map(([, zh, en]) => T(zh, en)).join(T('、', ', '))}</p>` : ''}
    ${moves.length > 9 ? moveFig(bins, moves.length) : ''}
    ${halves((sec === 'all' ? CARDS.map((c) => c[0]) : [sec]).filter((k) => (w[k] || []).length), list, (k) => w[k].length * (/Short|resolved|Recalls/.test(k) ? 2.4 : 1) + 1) || `<p class="hint">${T('這一類本週沒有異動。', 'Nothing in this group this week.')}</p>`}${actCard()}`;
  drawActivity();
}
function moveFig(bins, n) {
  const ks = [...bins.keys()].sort((a, b) => a - b), all = []; for (let k = Math.min(ks[0], 0); k <= Math.max(ks[ks.length - 1], 0); k += 2.5) all.push(k);
  const lab = (k) => (k > 0 ? '+' : k < 0 ? '−' : '') + Math.abs(k) + '%', far = (k) => (k <= -30 ? T('以上', ' or more') : k >= 30 ? T('以上', ' or more') : ''), v = all.map((k) => bins.get(k) || 0);
  return VZ.hold({ title: T('調價的幅度', 'How far the prices moved'), sub: T(`${mnum(n)} 項，每 ${mnum('2.5%')} 一格`, `${mnum(n)} items in steps of ${mnum('2.5%')}`), legend: [{ name: T('調降', 'Cut'), cls: 'c3' }, { name: T('調升', 'Rise'), cls: 'c5' }], label: T(`${n} 項調價的幅度分布`, `Size of ${n} price changes`),
    pic: VZ.bars({ xs: all.map(lab), parts: all.map((k, i) => (k <= 0 ? [v[i], 0] : [0, v[i]])), keys: ['c3', 'c5'], h: 190, tips: all.map((k, i) => `${lab(k)}${far(k)}<br>${T(`${v[i]} 項`, `${v[i]} items`)}`) }),
    table: { cap: T('每個幅度有幾項', 'Items at each step'), head: [T('幅度', 'Change'), T('品項', 'Items'), T('占比', 'Share')], rows: all.map((k, i) => [k, v[i]]).filter((x) => x[1]).map(([k, x]) => [mnum(lab(k)) + far(k), String(x), VZ.pct(x / n)]) } });
}
$('vChanges').addEventListener('click', (e) => {
  const wk = e.target.closest('[data-week]'), sc = e.target.closest('[data-wsec]');
  if (wk) { S.week = +wk.dataset.week; S.wsec = 'all'; save(); renderChanges(); }
  else if (sc) { S.wsec = S.wsec === sc.dataset.wsec ? 'all' : sc.dataset.wsec; save(); renderChanges(); }
});

/* shortages and recalls */
const calBlock = (dates, tone, title) => calHTML(dates, S.amonth || '', tone, title);
const AL_STEP = 30;
let alShown = AL_STEP, alRows = [];
const AL_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
async function renderAlerts() {
  if (!(alertsD && here())) loadingBox('vAlerts');
  try { await Promise.all([loadAlerts(), loadAlertIdx(), loadFdaAll(), loadAll(), loadFdaAtc()]); } catch (e) { $('vAlerts').innerHTML = `<div class="empty-state">${esc(e.message || e)}</div>`; return; }
  if (S.view !== 'alerts') return;
  if (!alertsD) { $('vAlerts').innerHTML = `<div class="empty-state">${T('缺藥與回收資料暫時無法取得。', 'Shortage and recall data are not available right now.')}</div>`; return; }
  const tab = S.atab || 'short', am = S.amonth || '', g = S.agrade || '';
  const newest = (a, b) => (a[1][0] < b[1][0] ? 1 : -1);
  const shorts = Object.entries(alertsD.short).sort(newest), backs = Object.entries(alertsD.recovered).sort(newest);
  const recalls = []; Object.entries(alertsD.recalls).forEach(([l, a]) => a.forEach((x) => recalls.push([l, x]))); recalls.sort(newest);
  const src = tab === 'short' ? shorts : tab === 'back' ? backs : recalls;
  let charts, filt = '';
  if (tab === 'recall') {
    const of = recalls.filter(([, x]) => !g || String(x[1]) === g), years = {};
    recalls.forEach(([, x]) => { const y = x[0].slice(0, 4); if (!y) return; years[y] = years[y] || [0, 0, 0, 0]; years[y][x[1]]++; });
    const yk = Object.keys(years).sort(), sum = (y) => years[y].reduce((a, b) => a + b, 0);
    charts = calBlock(of.map(([, x]) => x[0]), 'rc', T('回收，依公告月份', 'Recalls by month of notice')) + VZ.hold({ id: 'al-y', title: T('每年回收件數', 'Recalls per year'), legend: [{ name: T('第一級', 'Class 1'), cls: 'w4' }, { name: T('第二級', 'Class 2'), cls: 'c4' }, { name: T('第三級／未分級', 'Class 3 / none'), cls: 'c2' }], label: yk.map((y) => y + ' ' + sum(y)).join(T('、', ', ')),
      pic: VZ.bars({ xs: yk, parts: yk.map((y) => [years[y][1], years[y][2], years[y][3] + years[y][0]]), keys: ['w4', 'c4', 'c2'], soft: yk.map((y) => +y === new Date().getFullYear()), h: 190, tips: yk.map((y) => `${y}<br>${T('第一級', 'Class 1')} ${years[y][1]}<br>${T('第二級', 'Class 2')} ${years[y][2]}<br>${T('第三級／未分級', 'Class 3 / none')} ${years[y][3] + years[y][0]}`) }),
      table: { cap: T('每年件數，依危害分級', 'Per year, by class of hazard'), head: [T('年', 'Year'), T('第一級', 'Class 1'), T('第二級', 'Class 2'), T('第三級／未分級', 'Class 3 / none'), T('合計', 'All')], rows: yk.slice().reverse().map((y) => [mnum(y), years[y][1], years[y][2], years[y][3] + years[y][0], sum(y)]) } })
      + dayHeatHTML(of.map(([, x]) => x[0]), 'rc', am, T('每天的回收公告', 'Recalls by day'));
    filt = `<div class="pills" role="group" aria-label="${T('分級', 'Class')}">${[['', '全部', 'All'], ['1', '第一級', 'Class 1'], ['2', '第二級', 'Class 2'], ['3', '第三級', 'Class 3']].map(([v, zh, en]) => `<button type="button" data-agrade="${v}" aria-pressed="${g === v}">${T(zh, en)}</button>`).join('')}</div>`;
  } else {
    const tone = tab === 'short' ? '' : 'ok', days = src.map(([, s]) => s[0]), by = {};
    src.forEach(([l]) => { const k = licAtc1(l) || '-'; by[k] = (by[k] || 0) + 1; });
    charts = shortAtcHTML(src) + calBlock(days, tone, T(tab === 'short' ? '目前缺藥，依公告月份' : '恢復供應，依公告月份', tab === 'short' ? 'Current shortages by month of notice' : 'Recoveries by month of notice')) + dayHeatHTML(days, tone, am, T(tab === 'short' ? '每天的缺藥公告' : '每天的恢復供應', tab === 'short' ? 'Shortage notices by day' : 'Recoveries by day'));
    filt = `<select id="alAtc" aria-label="${T('藥理大類', 'Drug group')}"><option value="">${T('全部大類', 'All groups')}</option>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<option value="${esc(k)}"${S.aatc === k ? ' selected' : ''}>${esc(k === '-' ? T('沒有 ATC 碼', 'No ATC code') : k + ' ' + atc1Name(k))}（${n}）</option>`).join('')}</select>`;
    if (tab === 'short') { const ns = {}; src.forEach(([, s]) => { const k = supState(s[2]); ns[k] = (ns[k] || 0) + 1; }); filt += `<select id="alSup" aria-label="${T('供應狀況', 'Supply')}"><option value="">${T('供應狀況不限', 'Any supply status')}</option>${SUP_ST.filter(([k]) => ns[k]).map(([k, zh, en]) => `<option value="${k}"${S.asup === k ? ' selected' : ''}>${T(zh, en)}（${ns[k]}）</option>`).join('')}</select>`; }
  }
  const wide = wideQ.matches;
  $('vAlerts').innerHTML = `<div class="vhead"><h2>${T('缺藥與回收', 'Shortages & recalls')}</h2><p>${T('資料來源：食藥署藥品供應資訊、回收藥品資料集，每週更新。', 'Sources: TFDA drug supply notices and recall dataset, refreshed weekly.')}</p></div>
    <div class="cards three">${[['short', shorts.length, '缺藥中', 'In short supply'], ['back', backs.length, '已恢復供應', 'Back in supply'], ['recall', recalls.length, '回收紀錄', 'Recalls']].map(([k, n, zh, en]) => `<button type="button" data-atab="${k}" aria-pressed="${tab === k}"><b>${n.toLocaleString()}</b><span>${T(zh, en)}</span></button>`).join('')}</div>
    <div class="al2"><div class="al-l">
      <div class="al-f"><label class="al-q">${AL_IC}<input type="search" id="aq" value="${esc(S.aq || '')}" placeholder="${T('搜尋藥名、成分、許可證字號、原因', 'Search name, licence, reason')}" aria-label="${T('搜尋缺藥與回收', 'Search shortages and recalls')}" autocomplete="off" enterkeyhint="search"></label>${filt}</div>
      <div id="aList"></div></div>
      <details class="al-ch"${wide ? ' open' : ''}><summary>${T('統計圖', 'Charts')} <small>${tab === 'recall' ? T('依月份、年份、每天', 'by month, year and day') : T('依大類、月份、每天', 'by group, month and day')}</small></summary><div>${charts}</div></details></div>`;
  alRows = src.map(([l, s]) => ({ l, s, a: tab === 'recall' ? '' : licAtc1(l) || '-', h: null }));
  drawAlertList();
}
// only the list: typing in the box redraws nothing else
function drawAlertList() {
  const box = $('aList'); if (!box) return;
  const tab = S.atab || 'short', am = S.amonth || '', g = S.agrade || '', q = TW.fold(S.aq || '').split(/\s+/).filter(Boolean), lic = licIdx();
  const nameOf = (l) => { const f = lic.byNo.get(l); return f ? nmF(f) : ''; };
  // the notice gives the Chinese name; the English name and the ingredients come from the licence
  const text = (x) => { if (x.h == null) { const f = lic.byNo.get(x.l); x.h = TW.fold([x.l, ...x.s.slice(1), f ? [f[F.zh], f[F.en], f[F.ingredients]].join(' ') : ''].join(' ')); } return x.h; };
  const rows = alRows.filter((x) => (!am || String(x.s[0]).startsWith(am)) && (tab === 'recall' ? !g || String(x.s[1]) === g : (!S.aatc || x.a === S.aatc) && (tab !== 'short' || !S.asup || supState(x.s[2]) === S.asup)) && q.every((t) => text(x).includes(t)));
  const row = tab === 'recall'
    ? ({ l, s: x }) => `<li><span class="t"><b>${esc(halfW(x[5] || nameOf(l) || l))}</b><span class="sub">${esc(l)}${x[6] ? ' · ' + esc(x[6]) : ''}</span>${codeBtns(l)}</span><span class="r">${esc(x[0])}<br><span class="tag ${x[1] === 1 ? 'recall' : ''}">${GRADE(x[1])}</span></span><details><summary>${esc(firstLine(x[3]))}</summary><p>${T('批號', 'Batches')}：${esc(x[2] || '—')}\n${T('原因', 'Reason')}：${esc(x[3])}\n${esc(x[4])}</p></details></li>`
    : ({ l, s }) => { const f = tab === 'short' ? lic.byNo.get(l) : null, al = f ? altsHTML(f) : null, na = al && al.has ? al.has.size : 0, k = f && kinOf(f, null, al && al.has), n = k ? k.rows.length : 0; return `<li><span class="t"><b>${esc(halfW(s[1]))}</b><span class="sub">${esc(l)}</span>${tab === 'short' ? supplyTag(s[2]) + altLabel(s) : ''}${codeBtns(l)}</span><span class="r">${esc(s[0])}</span><details><summary>${esc(firstLine(s[2]))}</summary><p>${esc(s[2])}</p></details>${n || na ? `<details class="kd" data-kin="${esc(l)}"><summary>${[na ? T(`公告提到的替代藥 ${na} 種`, `${na} alternative${na > 1 ? 's' : ''} named in the notice`) : '', !n ? '' : k.by === 'group' ? T(`同分組還有 ${n} 種沒有缺藥公告`, `${n} more in the price group without a notice`) : T(`同成分（ATC ${esc(k.key)}）還有 ${n} 種沒有缺藥公告`, `${n} more with ATC ${esc(k.key)} without a notice`)].filter(Boolean).join(T('；', '; '))}</summary></details>` : ''}</li>`; };
  box.innerHTML = `<p class="al-n"><span aria-live="polite">${T(`<b>${rows.length.toLocaleString()}</b> 筆`, `<b>${rows.length.toLocaleString()}</b> ${rows.length === 1 ? 'item' : 'items'}`)}</span>${am ? `<button type="button" class="small" data-amonth="${esc(am)}">${T(`只看 ${esc(am)}`, `Only ${esc(am)}`)} ×</button>` : ''}</p>
    ${rows.length ? `<ul class="wl">${rows.slice(0, alShown).map(row).join('')}</ul>` : `<p class="hint">${T('沒有符合的項目。', 'Nothing matches.')}</p>`}
    ${rows.length > alShown ? `<button type="button" class="al-more" data-amore>${T(`再顯示 ${Math.min(60, rows.length - alShown)} 筆`, `Show ${Math.min(60, rows.length - alShown)} more`)}</button>` : ''}`;
}
$('vAlerts').addEventListener('input', RT.debounce((e) => { if (e.target.id !== 'aq') return; S.aq = e.target.value; alShown = AL_STEP; drawAlertList(); }, 120));
$('vAlerts').addEventListener('change', (e) => { if (e.target.id === 'alAtc') { S.aatc = e.target.value; alShown = AL_STEP; renderAlerts(); } else if (e.target.id === 'alSup') { S.asup = e.target.value; alShown = AL_STEP; save(); drawAlertList(); } });
// the other items of a group are written when the fold is opened
$('vAlerts').addEventListener('toggle', (e) => {
  const d = e.target; if (!d.open || !d.matches || !d.matches('[data-kin]') || d.querySelector('.kin')) return;
  const f = licIdx().byNo.get(d.dataset.kin); if (!f) return;
  const draw = () => { const al = altsHTML(f), k = kinOf(f, null, al.has), n = k.rows.length, h = document.createElement('div'); h.className = 'kin'; h.innerHTML = `${al.html}${al.html && n ? `<h3>${k.by === 'group' ? T('同分組、沒有缺藥公告的', 'Same price group, no shortage notice') : T(`同成分、沒有缺藥公告的（ATC ${esc(k.key)}）`, `Same ATC (${esc(k.key)}), no shortage notice`)}</h3>` : ''}${n && k.by === 'atc' ? `<p>${T('同分組沒有其他可用的；以下含量或劑型可能不同。', 'Nothing left in the same price group; strength or form may differ.')}</p>` : ''}${n ? kinList(k, 8) : ''}${n > 8 ? `<p>${T(`另外還有 ${n - 8} 種，點開任何一個，再按「同分組」可以看全部。`, `${n - 8} more; open any of them to see its whole group.`)}</p>` : ''}<p>${KIN_NOTE()}</p>`; d.append(h); };
  loadUsage().catch(() => {}).then(() => { if (!d.querySelector('.kin')) draw(); });
}, true);
wideQ.addEventListener('change', () => { const d = document.querySelector('#vAlerts .al-ch'); if (d) d.open = wideQ.matches; });
$('vAlerts').addEventListener('click', (e) => {
  if (e.target.closest('[data-amore]')) { alShown += 60; drawAlertList(); return; }
  const t = e.target.closest('[data-atab]'), g = e.target.closest('[data-agrade]'), am = e.target.closest('[data-amonth]'), aa = e.target.closest('[data-aatc]');
  if (!t && !g && !am && !aa) return;
  if (am) S.amonth = S.amonth === am.dataset.amonth ? '' : am.dataset.amonth;
  else if (aa) S.aatc = S.aatc === aa.dataset.aatc ? '' : aa.dataset.aatc;
  else if (t) { S.atab = t.dataset.atab; S.amonth = ''; S.aatc = ''; S.asup = ''; }
  else S.agrade = g.dataset.agrade;
  const ch = document.querySelector('#vAlerts .al-ch'), was = ch && ch.open; alShown = AL_STEP; save();
  renderAlerts().then(() => { const d = document.querySelector('#vAlerts .al-ch'); if (d && was) d.open = true; });
});

/* rule revisions: every chapter, searched in full */
let ruleIx = null, ruleShown = 40;
function ruleIndex() {
  if (ruleIx && ruleIx.n === nhiD.rows.length && ruleIx.d === rulesD) return ruleIx;
  const ch = new Map(), rows = [];
  nhiD.rows.forEach((r) => {
    if (!r[N.ruleChapters]) return;
    const cs = r[N.ruleChapters].split(',').filter(Boolean); if (r[N.price] > 0) rows.push({ r, cs, h: '' });
    cs.forEach((c) => { const fl = ruleFile(r, c); if (!fl) return; const e = ch.get(c) || { c, file: fl, date: TW.ruleDate(fl), n: 0 }; e.n += r[N.price] > 0 ? 1 : 0; ch.set(c, e); });
  });
  const list = [...ch.values()].sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : x.c.localeCompare(y.c, undefined, { numeric: true })));
  list.forEach((e) => { e.text = rulesD.files[e.file] || ''; const h = ruleHead(e.text, e.file); e.title = h.title; e.from = h.end; });
  ruleIx = { n: nhiD.rows.length, d: rulesD, list, rows }; return ruleIx;
}
/* A chapter fits when its number starts with what was typed, when its title or its text has all the words, or when it applies to a
   drug of that name: the texts name classes and ingredients, not the brand on the box. */
function ruleFind(q) {
  const ix = ruleIndex(), ts = TW.fold(q).split(/\s+/).filter(Boolean), no = /^\d+(\.\d+)*\.?$/.test(q.trim()) && q.trim().replace(/\.$/, '');
  if (no) return { words: [], hits: ix.list.filter((e) => { const c = e.c.replace(/\.$/, ''); return c === no || c.startsWith(no + '.') || (no.includes('.') && c.startsWith(no)); }).map((e) => ({ e, k: 0, at: [] })).sort((x, y) => x.e.c.localeCompare(y.e.c, undefined, { numeric: true })) };
  const by = new Map(), ps = plan(ts), named = new Set(); let nr = 0;
  if (ts.join('').length > 1) ix.rows.forEach((x) => {
    const r = x.r; if (!x.h) x.h = TW.fold(r[N.zh] + ' ' + r[N.en] + ' ' + r[N.ingredient]);
    if (!ps.every((p) => x.h.includes(p.t) || (p.c && termHit(p.c, r[N.atc], r[N.ingredient].toLowerCase())))) return;
    nr++; x.cs.forEach((c) => by.set(c, (by.get(c) || 0) + 1)); if (named.size < 4) ruleMarks(r).slice(0, 2).forEach((w) => named.add(w));
  });
  if (nr > 800) by.clear();
  const res = ts.map((t) => new RegExp(looseRe(t), 'gi')), one = wordsRe(ts), out = [];
  ix.list.forEach((e) => {
    const has = (s) => res.every((re) => { re.lastIndex = 0; return re.test(s); }), inTitle = has(e.c + ' ' + e.title), inText = has(e.text), n = by.get(e.c) || 0;
    if (!inTitle && !inText && !n) return;
    const at = inText ? [...e.text.slice(e.from).matchAll(one)].map((m) => m.index + e.from) : [];
    out.push({ e, k: inTitle ? 0 : n ? 1 : 2, n, at });
  });
  return { words: [...ts, ...(by.size ? named : [])], hits: out.sort((x, y) => x.k - y.k || (x.k === 2 ? y.at.length - x.at.length : 0) || (x.e.date < y.e.date ? 1 : x.e.date > y.e.date ? -1 : 0)) };
}
// where in the text the words are, with a little of what is around them
function ruleBits(e, at, re) {
  const out = []; let end = -1;
  for (const i of at) { if (i < end) continue; const s = Math.max(0, i - 16); end = Math.min(e.text.length, i + 54); out.push((s ? '…' : '') + markText(e.text.slice(s, end).replace(/\s+/g, ' '), re) + '…'); if (out.length === 2) break; }
  return out;
}
const R_SPAN = { 1: ['近 1 個月', 'the last month'], 3: ['近 3 個月', 'the last 3 months'], 6: ['近 6 個月', 'the last 6 months'], 12: ['近 1 年', 'the last year'] };
function drawRules() {
  const box = $('rvList'); if (!box) return;
  const ix = ruleIndex(), months = S.rmonths || '6', q = (S.rq || '').trim();
  const since = months === 'all' ? '' : (() => { const d = new Date(); d.setMonth(d.getMonth() - +months); return d.toISOString().slice(0, 10); })();
  const f = q ? ruleFind(q) : { words: [], hits: ix.list.map((e) => ({ e, k: 0, at: [] })) }, re = wordsRe(f.words);
  const now = f.hits.filter((h) => h.e.date >= since), old = q ? f.hits.filter((h) => h.e.date < since) : [];
  const row = ({ e, k, n, at }) => {
    const bits = q ? ruleBits(e, at, re) : [];
    return `<details class="rv" data-file="${esc(e.file)}" data-c="${esc(e.c)}"><summary><span class="d">${esc(e.date)}</span><span class="tt"><span class="c">${esc(e.c)}</span>${markText(e.title, re)}</span><span class="r hint">${T(`${e.n} 項給付中`, `${e.n} reimbursed`)}</span>${
      k === 1 || bits.length ? `<span class="rv-s">${k === 1 ? `<b>${T(`適用於「${esc(q)}」的 ${n} 項藥`, `Applies to ${n} item${n > 1 ? 's' : ''} matching “${esc(q)}”`)}</b>` : ''}${bits.map((b) => `<span>${b}</span>`).join('')}${at.length > bits.length ? `<small>${T(`全文共 ${at.length} 處`, `${at.length} places in the text`)}</small>` : ''}</span>` : ''}</summary></details>`;
  };
  ruleShown = Math.max(ruleShown, 40);
  const a = now.slice(0, ruleShown), b = old.slice(0, Math.max(0, ruleShown - a.length)), left = now.length + old.length - a.length - b.length, span = R_SPAN[months] ? T(...R_SPAN[months]) : '';
  box.innerHTML = `<p class="al-n"><span aria-live="polite">${q ? T(`<b>${f.hits.length}</b> 章符合`, `<b>${f.hits.length}</b> matching chapter${f.hits.length === 1 ? '' : 's'}`) + (old.length && !now.length ? T(`，${span}都沒有修訂`, `, none revised in ${span}`) : '') : T(`<b>${now.length}</b> 章`, `<b>${now.length}</b> chapters`)}</span></p>${
    now.length && old.length ? `<h3 class="sec">${T(`${span}修訂的`, `Revised in ${span}`)} <small>${now.length}</small></h3>` : ''}${halves(a, row)}${
    b.length && !now.length ? halves(b, row) : b.length ? `<h3 class="sec">${T('更早修訂的', 'Revised before that')} <small>${old.length}</small></h3>${halves(b, row)}` : ''}${
    left > 0 ? `<button type="button" class="al-more" data-rmore>${T(`再顯示 ${Math.min(60, left)} 章`, `Show ${Math.min(60, left)} more`)}</button>` : ''}${
    !f.hits.length ? `<div class="empty-state">${T(`給付規定裡沒有「${esc(q)}」。試試英文成分名、疾病或章節編號。`, `The rules do not mention “${esc(q)}”. Try the ingredient, a disease or a chapter number.`)}</div>` : !now.length && !q ? `<p class="hint">${T('這段期間沒有修訂。', 'No revisions in this period.')}</p>` : ''}`;
  box._re = f.words;
}
async function renderRulesView() {
  loadingBox('vRules');
  try { await Promise.all([loadAll(), rulesD || TW.rules().then((d) => (rulesD = d))]); } catch (e) { $('vRules').innerHTML = `<div class="empty-state">${esc(e.message || e)}</div>`; return; }
  const all = ruleIndex().list, months = S.rmonths || '6';
  // revisions per month over the last two years
  const mon = {}; const cut = (() => { const d = new Date(); d.setMonth(d.getMonth() - 24); return d.toISOString().slice(0, 7); })();
  all.forEach((e) => { const m = e.date.slice(0, 7); if (m >= cut) mon[m] = (mon[m] || 0) + 1; });
  const mk = []; { const d = new Date(cut + '-01'); const end = new Date().toISOString().slice(0, 7); while (d.toISOString().slice(0, 7) <= end) { mk.push(d.toISOString().slice(0, 7)); d.setMonth(d.getMonth() + 1); } }
  $('vRules').innerHTML = `<div class="vhead"><h2>${T('給付規定修訂', 'Rule revisions')}</h2><p>${T(`共 ${all.length} 個章節；日期取自健保署公告的 PDF 檔名。`, `${all.length} chapters; dates come from the NHIA PDF file names.`)}</p></div>
    <div class="al-f"><label class="al-q">${AL_IC}<input type="search" id="rq" value="${esc(S.rq || '')}" placeholder="${T('藥名、疾病、章節編號', 'Drug, disease or chapter')}" aria-label="${T('搜尋給付規定全文', 'Search the full rule texts')}" autocomplete="off" enterkeyhint="search"></label>
      <select id="rmonths" aria-label="${T('期間', 'Period')}">${[['1', '近 1 個月', 'Last month'], ['3', '近 3 個月', 'Last 3 months'], ['6', '近 6 個月', 'Last 6 months'], ['12', '近 1 年', 'Last year'], ['all', '全部章節', 'All chapters']].map(([v, zh, en]) => `<option value="${v}"${v === months ? ' selected' : ''}>${T(zh, en)}</option>`).join('')}</select></div>
    <div id="rvList"></div>
    ${VZ.hold({ title: T('每月修訂的章節數', 'Chapters revised per month'), sub: T('近兩年', 'two years'), label: T(`近兩年共修訂 ${sumOf(Object.values(mon))} 章次`, `${sumOf(Object.values(mon))} revisions in two years`), pic: VZ.bars({ xs: mk.map((m) => m.slice(2).replace('-', '/')), v: mk.map((m) => mon[m] || 0), h: 180, labels: false, tips: mk.map((m) => `${m}<br>${T(`${mon[m] || 0} 章`, `${mon[m] || 0} chapters`)}`) }), table: { cap: T('每月章節數，最近的在前', 'Chapters per month, latest first'), head: [T('月份', 'Month'), T('章節', 'Chapters')], rows: mk.slice().reverse().filter((m) => mon[m]).map((m) => [mnum(m), String(mon[m])]) } })}`;
  ruleShown = 40; drawRules();
}
// only the list is written again while typing, so a Chinese input method is never cut off
$('vRules').addEventListener('input', RT.debounce((e) => { const i = $('rq'); if (!i) return; S.rq = i.value; ruleShown = 40; save(); drawRules(); }, 200));
$('vRules').addEventListener('change', (e) => { if (e.target.id === 'rmonths') { S.rmonths = e.target.value; ruleShown = 40; save(); drawRules(); } });
$('vRules').addEventListener('click', (e) => { if (e.target.closest('[data-rmore]')) { ruleShown += 60; drawRules(); } });
$('vRules').addEventListener('toggle', (e) => {
  const d = e.target; if (!d.matches || !d.matches('details.rv') || !d.open || d.dataset.filled) return;
  d.dataset.filled = '1'; d.insertAdjacentHTML('beforeend', ruleBox(d.dataset.c, d.dataset.file, $('rvList')._re || []));
  const box = d.querySelector('.txt'), m = box && box.querySelector('mark'); if (m) scrollIn(box, m);
}, true);

/* ---------- start ---------- */
let startCode = '';
$('srcNote').textContent = TW.sourceNote();
$('refs').innerHTML = RT.noticeHTML([T('資料來源：健保署「健保用藥品項」與藥品給付規定；食藥署「全部藥品許可證資料集」「藥品外觀資料集」「藥品仿單外盒資料集」（政府資料開放授權條款第 1 版）。外觀照片、仿單與外盒直接連到食藥署網站。', 'Sources: NHIA “NHI drug list” and reimbursement rules; TFDA “All drug licences”, “Drug appearance” and “Leaflets and cartons” datasets (Open Government Data License, Taiwan v1.0). Photos, leaflets and cartons link straight to the TFDA site.')]);
(() => {
  const p = new URLSearchParams(location.search);
  Q = p.get('q') || ''; $('q').value = Q;
  startCode = (p.get('code') || '').trim().toUpperCase();
  if (p.get('group')) chips.push({ k: 'group', v: p.get('group') });
  if (p.get('atc')) chips.push({ k: 'atc', v: p.get('atc').toUpperCase() });
  if (p.get('watch')) { chips.push({ k: 'watch', v: '1' }); loadAll(); }
})();
$('scope').value = S.scope;
setPack(['foil', 'can', 'both'].includes(S.pack) ? S.pack : 'foil', true);
$('fSort').value = S.sort;
setByGroup(S.byGroup, true);
// a shared link to a search or a drug opens the search, whatever view was used last
const mcHash = location.hash.startsWith('#mc=') ? location.hash.slice(4) : '';
{ const u = new URLSearchParams(location.search); setView(mcHash ? 'card' : u.get('view') || (['q', 'code', 'atc', 'group'].some((k) => u.get(k)) ? 'search' : S.view) || 'search', true); }
if (mcHash) mcReceive(mcHash);
addEventListener('hashchange', () => { if (location.hash.startsWith('#mc=')) mcReceive(location.hash.slice(4)); });
// the filter sheet never opens by itself on a phone
showAdv(!!S.advOpen && !matchMedia('(max-width: 640px)').matches);
$('aCls').innerHTML = `<option value="">${T('不限', 'All')}</option>` + CLS.map((c) => `<option value="${esc(c)}">${esc(clsName(c))}</option>`).join('');
$('aCat').innerHTML = $('aCountry').innerHTML = `<option value="">${T('不限', 'All')}</option>`;
syncAdv();
window.addEventListener('twdrugs-newer', (e) => { RT.toast(T(`藥品資料已更新到 ${e.detail.built}，重新整理頁面即可使用。`, `Drug data of ${e.detail.built} is out; reload the page to use it.`), 6000); });
TW.nhi().then((d) => {
  nhiD = d; paidN = d.rows.length;
  drawTray();
  const forms = {}; d.rows.forEach((r) => { if (r[N.price] > 0 && r[N.form]) forms[r[N.form]] = (forms[r[N.form]] || 0) + 1; });
  $('aForm').innerHTML = `<option value="">${T('不限', 'All')}</option>` + Object.entries(forms).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([f]) => `<option value="${esc(f)}">${esc(enName(FORM_EN, f))}</option>`).join('');
  syncAdv();
  if (S.scope !== 'paid') { loadAll(); loadFdaAll(); }
  TW.meta().then((m) => { const first = !metaD; metaD = m; if (first && $('act')) drawActivity(); $('srcNote').textContent = TW.sourceNote() + T(` 本次資料整理於 ${m.built}。`, ` This copy was built on ${m.built}.`); drawOffline(); });
  render();
  if (S.view === 'card') renderCard();
  if (startCode) { if (S.view !== 'search') setView('search', true); goCode(startCode); }
  // licences come second: search works as soon as the NHI list is in
  loadFda();
  loadAlertIdx(); whenIdle(loadCardNews);
  if (A().photo) loadExtra();
}).catch((e) => { $('out').innerHTML = `<div class="empty-state">${esc(e.message || e)}</div>`; });

/* ---------- E. pictures: the home dashboard, the ingredient page, the alerts calendar, made-in ---------- */
var ATC1 = { A: ['消化道與代謝', 'Alimentary & metabolism'], B: ['血液', 'Blood'], C: ['心血管', 'Cardiovascular'], D: ['皮膚', 'Dermatologicals'], G: ['泌尿生殖與性荷爾蒙', 'Genito-urinary & sex hormones'], H: ['全身性荷爾蒙', 'Systemic hormones'], J: ['全身性抗感染', 'Anti-infectives'], L: ['抗腫瘤與免疫調節', 'Antineoplastic & immunomodulating'], M: ['肌肉骨骼', 'Musculo-skeletal'], N: ['神經系統', 'Nervous system'], P: ['抗寄生蟲', 'Antiparasitic'], R: ['呼吸系統', 'Respiratory'], S: ['感覺器官', 'Sensory organs'], V: ['其他', 'Various'] };
function atc1Name(l) { const a = ATC1[l]; return a ? T(a[0], a[1]) : T('未分類', 'No ATC'); }
/* 1. home: the reimbursed drugs by ATC class, by items or by claims, one level at a time */
function dashHTML() {
  return `<section class="dash" aria-label="${T('資料庫概覽', 'The database at a glance')}">
    <div class="dcard tm-card"><div class="dh"><h2>${T('依用途找', 'Browse by use')}</h2>
      <div class="seg2" role="group" aria-label="${T('長條代表', 'Bars show')}"><button type="button" data-tmby="n" aria-pressed="${S.tmBy !== 'q'}">${T('給付中品項', 'Reimbursed items')}</button><button type="button" data-tmby="q" aria-pressed="${S.tmBy === 'q'}">${T('醫令量', 'Claims')}</button></div></div>
      <div class="tm-path" id="tmPath" hidden></div>
      <div class="tm" id="tm" role="group" aria-label="${T('依 ATC 分類，點一類看下一層', 'By ATC class; choose one to go deeper')}"></div>
      <p class="hint tm-note" id="tmNote"></p></div>
    <div class="dcard sh-card"><div class="dh"><h2>${T('缺藥中，用量最大的', 'Short now, most used')}</h2><button type="button" class="small" data-home="alerts">${T('全部', 'All')}</button></div><div id="rxShort"><ul class="same rxs gh">${'<li><button type="button" disabled><span class="thumb"></span><span class="sn">&nbsp;</span><span class="sm">&nbsp;</span><span class="sp"></span></button></li>'.repeat(8)}</ul></div></div>
  </section>`;
}
// second-level ATC names (WHO therapeutic subgroups)
var ATC2 = {
  A01: ['口腔用藥', 'Stomatological'], A02: ['制酸與抗潰瘍', 'Acid-related disorders'], A03: ['腸胃功能障礙', 'Functional GI disorders'], A04: ['止吐', 'Antiemetics'], A05: ['膽與肝臟', 'Bile and liver'], A06: ['便秘', 'Constipation'], A07: ['止瀉與腸道消炎', 'Antidiarrhoeals, intestinal anti-inflammatory'], A08: ['抗肥胖', 'Antiobesity'], A09: ['消化酵素', 'Digestives'], A10: ['糖尿病用藥', 'Diabetes'], A11: ['維生素', 'Vitamins'], A12: ['礦物質', 'Mineral supplements'], A13: ['補藥', 'Tonics'], A14: ['同化劑', 'Anabolic agents'], A16: ['其他代謝用藥', 'Other alimentary and metabolism'],
  B01: ['抗血栓', 'Antithrombotics'], B02: ['止血', 'Antihaemorrhagics'], B03: ['抗貧血', 'Antianaemics'], B05: ['輸液與血液代用品', 'Blood substitutes and infusions'], B06: ['其他血液用藥', 'Other haematological'],
  C01: ['心臟治療', 'Cardiac therapy'], C02: ['抗高血壓', 'Antihypertensives'], C03: ['利尿劑', 'Diuretics'], C04: ['周邊血管擴張', 'Peripheral vasodilators'], C05: ['血管保護', 'Vasoprotectives'], C07: ['乙型阻斷劑', 'Beta blockers'], C08: ['鈣離子通道阻斷劑', 'Calcium channel blockers'], C09: ['腎素-血管張力素系統', 'Renin–angiotensin system'], C10: ['調血脂', 'Lipid modifying'],
  D01: ['皮膚抗黴菌', 'Topical antifungals'], D02: ['潤膚與保護', 'Emollients'], D03: ['傷口與潰瘍', 'Wounds and ulcers'], D04: ['止癢', 'Antipruritics'], D05: ['乾癬', 'Antipsoriatics'], D06: ['皮膚抗生素', 'Topical antibiotics'], D07: ['皮膚類固醇', 'Topical corticosteroids'], D08: ['消毒防腐', 'Antiseptics'], D09: ['含藥敷料', 'Medicated dressings'], D10: ['抗痘', 'Anti-acne'], D11: ['其他皮膚用藥', 'Other dermatologicals'],
  G01: ['婦科抗感染', 'Gynaecological anti-infectives'], G02: ['其他婦科', 'Other gynaecologicals'], G03: ['性荷爾蒙', 'Sex hormones'], G04: ['泌尿科用藥', 'Urologicals'],
  H01: ['腦下垂體與下視丘荷爾蒙', 'Pituitary and hypothalamic hormones'], H02: ['全身性類固醇', 'Systemic corticosteroids'], H03: ['甲狀腺', 'Thyroid therapy'], H04: ['胰臟荷爾蒙', 'Pancreatic hormones'], H05: ['鈣恆定', 'Calcium homeostasis'],
  J01: ['全身性抗細菌', 'Systemic antibacterials'], J02: ['全身性抗黴菌', 'Systemic antimycotics'], J04: ['抗分枝桿菌', 'Antimycobacterials'], J05: ['全身性抗病毒', 'Systemic antivirals'], J06: ['免疫血清與免疫球蛋白', 'Immune sera and immunoglobulins'], J07: ['疫苗', 'Vaccines'],
  L01: ['抗腫瘤', 'Antineoplastics'], L02: ['內分泌治療', 'Endocrine therapy'], L03: ['免疫刺激', 'Immunostimulants'], L04: ['免疫抑制', 'Immunosuppressants'],
  M01: ['消炎與抗風濕', 'Anti-inflammatory and antirheumatic'], M02: ['關節肌肉疼痛外用', 'Topical for joint and muscle pain'], M03: ['肌肉鬆弛劑', 'Muscle relaxants'], M04: ['痛風', 'Antigout'], M05: ['骨病用藥', 'Bone diseases'], M09: ['其他肌肉骨骼', 'Other musculo-skeletal'],
  N01: ['麻醉', 'Anaesthetics'], N02: ['止痛', 'Analgesics'], N03: ['抗癲癇', 'Antiepileptics'], N04: ['抗巴金森', 'Anti-parkinson'], N05: ['抗精神病、安眠、抗焦慮', 'Psycholeptics'], N06: ['抗憂鬱、失智、興奮劑', 'Psychoanaleptics'], N07: ['其他神經系統', 'Other nervous system'],
  P01: ['抗原蟲', 'Antiprotozoals'], P02: ['驅蟲', 'Anthelmintics'], P03: ['體外寄生蟲', 'Ectoparasiticides'],
  R01: ['鼻用', 'Nasal'], R02: ['喉用', 'Throat'], R03: ['阻塞性呼吸道疾病', 'Obstructive airway diseases'], R05: ['咳嗽與感冒', 'Cough and cold'], R06: ['全身性抗組織胺', 'Systemic antihistamines'], R07: ['其他呼吸系統', 'Other respiratory'],
  S01: ['眼科', 'Ophthalmologicals'], S02: ['耳科', 'Otologicals'], S03: ['眼耳科', 'Eye and ear'],
  V01: ['過敏原', 'Allergens'], V03: ['其他治療用藥', 'All other therapeutic'], V04: ['診斷用藥', 'Diagnostic agents'], V06: ['一般營養', 'General nutrients'], V07: ['其他非治療用', 'Other non-therapeutic'], V08: ['顯影劑', 'Contrast media'], V09: ['診斷用放射藥品', 'Diagnostic radiopharmaceuticals'], V10: ['治療用放射藥品', 'Therapeutic radiopharmaceuticals']
};
// ATC levels by code length: anatomical 1, therapeutic 3, pharmacological 4, chemical 5, substance 7
var TM_NEXT = { 0: 1, 1: 3, 3: 4, 4: 5, 5: 7 };
const ingOf = (r) => ingKey(r[N.ingredient], '+').split('+').join(' + ');
function tmName(code, rs) {
  if (!code) return T('未分類', 'No ATC');
  if (code.length === 1) return atc1Name(code);
  if (code.length === 3 && ATC2[code]) return T(ATC2[code][0], ATC2[code][1]);
  // deeper levels have no names here: the ingredients in them say more anyway
  const by = {}; rs.forEach((r) => { const k = ingOf(r); if (k) by[k] = (by[k] || 0) + r._v; });
  const top = Object.entries(by).sort((x, y) => y[1] - x[1]).map((x) => x[0].toLowerCase());
  return code.length === 7 ? (top[0] || code) : top.slice(0, 2).join(', ') + (top.length > 2 ? ' …' : '');
}
async function drawDash() {
  const box = $('tm'); if (!box || !nhiD) return;
  const byQ = S.tmBy === 'q';
  let SM = null;
  if (byQ) { try { SM = await TW.summary(); } catch (e) { SM = null; } if (!$('tm')) return; }
  if (byQ && !(SM && SM.claims) && !usageD) { box.innerHTML = `<p class="hint">${T('載入醫令量…', 'Loading claims…')}</p>`; try { await loadUsage(); } catch (e) { /* fall back to items */ } if (!$('tm')) return; }
  const yi = usageD ? usageD.years.map((y, i) => (y.partial ? -1 : i)).filter((i) => i >= 0).pop() : -1;
  // with the summary, an ATC code's claims are shared evenly among its reimbursed items (only the sums are drawn)
  let perAtc = null;
  if (byQ && SM && SM.claims) { const n = {}; nhiD.rows.forEach((r) => { if (r[N.price] > 0) n[r[N.atc] || ''] = (n[r[N.atc] || ''] || 0) + 1; }); perAtc = (r) => (SM.claims.atc[r[N.atc] || ''] || 0) / (n[r[N.atc] || ''] || 1); }
  const claimYear = perAtc ? SM.claims.year : usageD && yi >= 0 ? usageD.years[yi].year : null;
  const val = (r) => (!byQ ? 1 : perAtc ? perAtc(r) : usageD && yi >= 0 ? ((usageD.q[r[N.code]] || [])[yi] || [0])[0] || 0 : 1);
  let path = S.tmPath || '';
  const pool = nhiD.rows.filter((r) => r[N.price] > 0 && (!path || String(r[N.atc] || '').startsWith(path)));
  pool.forEach((r) => { r._v = val(r); });
  const len = TM_NEXT[path.length] || 7;
  const groups = new Map();
  pool.forEach((r) => { if (!r._v) return; const a = String(r[N.atc] || ''); const k = a.length >= len ? a.slice(0, len) : (path ? a : ''); const g = groups.get(k) || { n: 0, rs: [] }; g.n += r._v; g.rs.push(r); groups.set(k, g); });
  const total = [...groups.values()].reduce((s, g) => s + g.n, 0) || 1;
  const items = [...groups.entries()].map(([l, g]) => ({ l, n: g.n, rs: g.rs, items: g.rs.length }));
  // the fourteen main groups keep their order; deeper down the largest come first
  items.sort((x, y) => (path ? y.n - x.n : (x.l || '~') < (y.l || '~') ? -1 : 1));
  const top = Math.max(1, ...items.map((x) => x.n)), on = (chips.find((x) => x.k === 'atc') || {}).v;
  const fmt = (n) => (byQ ? fmtN(n) : n.toLocaleString());
  box.innerHTML = items.map((x, i) => {
    const pct = (x.n / total) * 100, name = tmName(x.l, x.rs), leaf = !x.l || x.l.length >= 7;
    return `<button type="button" class="tc${on === x.l ? ' on' : ''}" data-tmatc="${esc(x.l)}" data-leaf="${leaf ? 1 : ''}" style="--i:${Math.min(i, 16)}" title="${esc((x.l || '—') + ' ' + name)}${T('：', ': ')}${fmt(x.n)}${T('（', ' (')}${pct.toFixed(1)}%${T('）', ')')} · ${T(`${x.items} 項`, `${x.items} items`)}">
      <b>${esc(x.l || '—')}</b><span class="tn">${esc(name)}</span><span class="tv">${fmt(x.n)}</span><i style="--w:${((x.n / top) * 100).toFixed(1)}%"></i></button>`;
  }).join('');
  box.classList.toggle('deep', !!path);
  // where we are, and a way back up
  const crumbs = [['', T('全部', 'All')]];
  [1, 3, 4, 5].forEach((n) => { if (path.length >= n) { const p = path.slice(0, n); crumbs.push([p, p + (n <= 3 ? ' ' + tmName(p, []) : '')]); } });
  $('tmPath').innerHTML = path ? crumbs.map(([p, t], i) => (i === crumbs.length - 1 ? `<b>${esc(t)}</b>` : `<button type="button" class="lnk" data-tmup="${esc(p)}">${esc(t)}</button><span aria-hidden="true">›</span>`)).join('') +
    `<button type="button" class="small tm-list" data-tmlist="${esc(path)}">${T(`列出這 ${pool.length.toLocaleString()} 項`, `List these ${pool.length.toLocaleString()}`)} ›</button>` : '';
  $('tmPath').hidden = !path;
  $('tmNote').textContent = (byQ && claimYear ? T(`數字是 ${claimYear} 年健保醫令量。`, `The figures are NHI claims in ${claimYear}. `) : T('數字是給付中的品項數。', 'The figures are reimbursed items. '))
    + (len >= 7 ? T('這一層是成分，點一個就列出它的品項。', 'This level is single substances; choose one to list its items.') : T('點一類看下一層，最深到單一成分。', 'Choose a class to go one level deeper, down to single substances.'));
  rxShortTop();
}

/* 2. home: what changed month by month, from the price history and the shortage notices */
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let actCache = null;
async function drawActivity() {
  const box = $('act'); if (!box) return;
  if (!metaD) return;          // drawn again once the data version is known
  const ck = 'rt:drugs:act3', key = metaD.v || '';
  if (!actCache) { try { localStorage.removeItem('rt:drugs:act2'); const k = JSON.parse(localStorage.getItem(ck) || 'null'); if (k && k.key === key) actCache = k.d; } catch (e) { /* none */ } }
  if (actCache) { box.innerHTML = actHTML(actCache); return; }
  if (!drawActivity.waited) { drawActivity.waited = true; await new Promise((r) => whenIdle(r)); if (!$('act')) return; if (actCache) { $('act').innerHTML = actHTML(actCache); return; } }
  let H = null, SM = null;
  try { SM = await TW.summary(); } catch (e) { SM = null; }
  if (!SM) try { [H] = await Promise.all([TW.histAll(), loadAlerts().catch(() => null)]); } catch (e) { box.innerHTML = `<p class="hint">${T('歷史價格讀不到。', 'Could not load the price history.')}</p>`; return; }
  const end = SM ? SM.end : metaD && metaD.built ? metaD.built.slice(0, 7) : new Date().toISOString().slice(0, 7);
  const months = []; { let [y, m] = end.split('-').map(Number); for (let i = 0; i < 12; i++) { months.unshift(`${y}-${String(m).padStart(2, '0')}`); m--; if (!m) { m = 12; y--; } } }
  const idx = new Map(months.map((m, i) => [m, i])), z = () => months.map(() => 0);
  const R = { add: z(), down: z(), up: z(), off: z(), short: z(), back: z() };
  const first = months[0].replace('-', '');
  if (SM) Object.keys(R).forEach((k) => { R[k] = SM.act[k] || z(); });
  else Object.values(H.hist).forEach((s) => {
    if (s.slice(s.lastIndexOf(';') + 1, s.lastIndexOf(';') + 7) < first) return;     // the last change is before the window: skip the parse
    let prev = null;
    s.split(';').forEach((x) => {
      const t = x.slice(0, 8), p = +x.slice(9), m = `${t.slice(0, 4)}-${t.slice(4, 6)}`, i = idx.get(m);
      if (i != null) {
        if (prev == null || (prev === 0 && p > 0)) R.add[i]++;
        else if (p === 0 && prev > 0) R.off[i]++;
        else if (p < prev) R.down[i]++;
        else if (p > prev) R.up[i]++;
      }
      prev = p;
    });
  });
  const withAlerts = SM ? SM.hasAlerts : !!alertsD;
  if (!SM && alertsD) {
    Object.values(alertsD.short).forEach((s) => { const i = idx.get(String(s[0]).slice(0, 7)); if (i != null) R.short[i]++; });
    Object.values(alertsD.recovered).forEach((s) => { const i = idx.get(String(s[0]).slice(0, 7)); if (i != null) R.back[i]++; });
  }
  actCache = { months, R, end, alerts: withAlerts };
  if ($('act')) $('act').innerHTML = actHTML(actCache);
  try { localStorage.setItem(ck, JSON.stringify({ key, d: actCache })); } catch (e) { /* full */ }
}
const actCard = () => `<div class="dcard act-card"><div class="dh"><h2>${T('最近 12 個月的動態', 'The last 12 months')}</h2></div><div id="act"><p class="hint">${T('載入中…', 'Loading…')}</p></div></div>`;
function actHTML({ months, R, end, alerts }) {
  const K = [['add', '新收載', 'Newly listed', 'c4'], ['down', '調降價', 'Price cut', 'c3'], ['up', '調升價', 'Price raised', 'c5'], ['off', '取消給付', 'Delisted', 'c2'], ...(alerts ? [['short', '缺藥公告', 'Shortage notices', 'w4'], ['back', '恢復供應', 'Back in supply', 'c3']] : [])], f = (v) => v.toLocaleString();
  return VZ.hold({ label: K.map(([k, zh, en]) => `${T(zh, en)} ${f(sumOf(R[k]))}`).join(T('、', ', ')), pic: VZ.rows({ xs: months.map((m) => +m.slice(5)), rh: 46, sets: K.map(([k, zh, en, cls]) => ({ name: T(zh, en), v: R[k], last: f(sumOf(R[k])), cls, tips: R[k].map(f) })) }),
    table: { cap: T(`每月件數，到 ${mnum(esc(end))}`, `Per month, up to ${mnum(esc(end))}`), head: [T('月份', 'Month'), ...K.map(([, zh, en]) => T(zh, en))], rows: [...months.map((m, i) => [mnum(m), ...K.map(([k]) => f(R[k][i]))]).reverse(), [T('合計', 'Total'), ...K.map(([k]) => f(sumOf(R[k])))]] },
    note: alerts ? T('缺藥只算到現在還沒恢復的公告。', 'Shortages count only the notices still open.') : '' });
}

/* 3. ingredient page: every item's price, one row per strength and form, originators marked */
function priceDotsHTML(grows) {
  const gs = grows.filter((x) => x.np >= 1), nm = (x) => grpTidy(x.g).split(' · ').slice(1).join(' · ') || grpTidy(x.g), paid = gs.flatMap((x) => x.items.filter((r) => r[N.price] > 0)), anyFoil = paid.some((r) => TW.isFoil(r[N.code]));
  // how much dearer the originator is than the middle generic of the same strength
  const ratio = (x) => { const g = x.items.filter((r) => r[N.price] > 0 && /學名藥/.test(r[N.class])).map((r) => r[N.price]).sort((a, b) => a - b); return x.orig && g.length ? (x.orig / midOf(g)).toFixed(1) + T(' 倍', '×') : '—'; };
  const rows = gs.slice(0, 16).map((x) => ({ name: nm(x), xs: x.items.filter((r) => r[N.price] > 0).sort((a, b) => CLS_ORDER.indexOf(clsOf(a)) - CLS_ORDER.indexOf(clsOf(b))).map((r) => ({ p: r[N.price], cls: clsC(clsOf(r)), sq: TW.isFoil(r[N.code]), data: `data-ingdot="${esc(r[N.code])}"`, tip: `${nmS(r)}<br>${r[N.vendor] || ''}<br>$${fmtP(r[N.price])}` })) }));
  const spec = { title: T('每一項的支付價', 'The price of every item'), sub: T('一列是一種含量與劑型，點一個點打開那個品項', 'one row per strength and form; press a dot to open the item'), legend: [...clsLegend(new Set(paid.map(clsOf))), ...(anyFoil ? [{ name: T('方點是鋁箔包裝', 'square: foil pack'), cls: 'foil' }] : [])], label: T(`${gs.length} 種含量與劑型的支付價，數字在下面的表格`, `Prices of ${gs.length} strengths and forms; the figures are in the table below`),
    pic: rows.length ? VZ.strips({ rows, fmt: (p) => '$' + fmtP(p).replace(/\.00$/, '') }) : null,
    table: { cap: T(`${mnum(grows.length)} 種含量與劑型`, `${mnum(grows.length)} strengths and forms`), head: [T('分類分組', 'Price group'), T('給付中', 'Paid'), T('支付價', 'Price'), T('原廠', 'Originator'), T('原廠對學名藥', 'vs generics')], rows: grows.map((x) => [`<button type="button" data-inggrp="${esc(x.r[N.group] || '')}" data-ingq="${esc(x.r[N.code])}">${esc(grpTidy(x.g))}</button>`, `${x.np}/${x.n}`, x.np ? `$${fmtP(x.lo)}${x.hi > x.lo ? '–$' + fmtP(x.hi) : ''}` : '—', x.orig ? '$' + fmtP(x.orig) : '—', ratio(x)]) } };
  return rows.length ? VZ.hold(spec) : `<div class="vz"><div class="vz-t">${VZ.table(spec.table)}</div></div>`;
}

/* 4. ingredient page: who supplies it (latest full year) and the originator's share over the years */
function shareHTML4(rows) {
  if (!usageD || !usageD.years.length) return '';
  const ys = usageD.years, q = (r, i) => ((usageD.q[r[N.code]] || [])[i] || [0])[0] || 0, by = ys.map((_, i) => { const o = {}; rows.forEach((r) => { const v = q(r, i); if (v) o[clsOf(r)] = (o[clsOf(r)] || 0) + v; }); return o; });
  const sums = by.map((o) => sumOf(Object.values(o))), cs = CLS_ORDER.filter((c) => by.some((o) => o[c])), yi = ys.map((y, i) => (y.partial || !sums[i] ? -1 : i)).filter((i) => i >= 0).pop(); if (yi == null) return '';
  const legend = clsLegend(new Set(cs)), keys = cs.map((c) => ({ name: clsLab(c), cls: clsC(c) })), soft = ys.map((y) => y.partial), sh = (c, i) => (sums[i] ? (by[i][c] || 0) / sums[i] : 0);
  const a = VZ.hold({ title: T('每年的醫令量', 'Claims per year'), legend, label: ys.map((y, i) => `${y.year} ${sums[i].toLocaleString()}`).join(T('，', ', ')), pic: VZ.bars({ xs: ys.map(yearLab), parts: by.map((o) => cs.map((c) => o[c] || 0)), keys: cs.map(clsC), soft, fmt: (n) => fmtN(Math.round(n)), tips: ys.map((y, i) => `${yearLab(y)}<br>${sums[i].toLocaleString()}`) }),
    table: { cap: T('依藥品分類', 'By class'), head: [T('年', 'Year'), ...cs.map(clsLab), T('合計', 'All')], on: yi, rows: ys.map((y, i) => [mnum(yearLab(y)), ...cs.map((c) => (by[i][c] || 0).toLocaleString()), sums[i].toLocaleString()]) }, note: partNote(ys) });
  const b = cs.length > 1 ? VZ.hold({ title: T('各分類的占比', 'Shares by class'), legend, label: cs.map((c) => `${clsLab(c)} ${VZ.pct(sh(c, yi))}`).join(T('、', ', ')), pic: VZ.stack({ xs: ys.map(yearLab), v: ys.map((_, i) => cs.map((c) => sh(c, i))), keys, on: yi, soft }), table: { cap: T('占每年醫令量的比例', 'Share of each year’s claims'), head: [T('年', 'Year'), ...cs.map(clsLab)], on: yi, rows: ys.map((y, i) => [mnum(yearLab(y)), ...cs.map((c) => (sums[i] ? VZ.pct(sh(c, i)) : '—'))]) } }) : '';
  const vs = new Map(); rows.forEach((r) => { const v = q(r, yi); if (!v) return; const k = r[N.vendor] || T('不明', 'Unknown'), o = vs.get(k) || { n: 0, cls: {} }; o.n += v; o.cls[clsOf(r)] = (o.cls[clsOf(r)] || 0) + v; vs.set(k, o); });
  const list = [...vs.entries()].sort((x, y) => y[1].n - x[1].n), top = list.slice(0, 8), rest = sumOf(list.slice(8).map((x) => x[1].n)), main = (o) => Object.entries(o.cls).sort((x, y) => y[1] - x[1])[0][0], t = sums[yi];
  const c = VZ.hold({ title: T('各藥商的占比', 'Shares by vendor'), sub: T(`${mnum(ys[yi].year)} 年醫令量`, `claims in ${mnum(ys[yi].year)}`), legend: clsLegend(new Set(top.map((x) => main(x[1])))), label: top.slice(0, 3).map(([k, o]) => `${k} ${VZ.pct(o.n / t)}`).join(T('、', ', ')), pic: VZ.hbars({ rows: [...top.map(([k, o]) => ({ name: k, v: o.n / t, txt: VZ.pct(o.n / t), cls: clsC(main(o)), tip: `${k}<br>${VZ.pct(o.n / t)}<br>${o.n.toLocaleString()}` })), ...(rest ? [{ name: T(`其他 ${list.length - 8} 家`, `${list.length - 8} others`), v: rest / t, txt: VZ.pct(rest / t), cls: 'c0' }] : [])] }),
    table: { cap: T('顏色和分類是這家藥商用量最多的一種', 'Colour and class are the vendor’s largest'), head: [T('藥商', 'Vendor'), T('分類', 'Class'), T('醫令量', 'Claims'), T('占比', 'Share')], rows: list.map(([k, o]) => [esc(k), `<span class="t">${esc(clsLab(main(o)))}</span>`, o.n.toLocaleString(), VZ.pct(o.n / t)]) } });
  return a + b + c;
}

/* 7. alerts: every day of the past year as a square, GitHub style */
function dayHeatHTML(dates, tone, sel, title) {
  const cnt = {}; dates.forEach((d) => { const k = String(d || '').slice(0, 10); if (k.length === 10) cnt[k] = (cnt[k] || 0) + 1; });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - 7 * 52 - today.getDay());
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const days = []; for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) days.push(iso(d));
  const v = days.map((k) => cnt[k] || 0), n = sumOf(v), months = [];
  for (let w = 0; w * 7 < days.length; w++) { const k = days[w * 7]; if (w === 0 || +k.slice(8) <= 7) months.push([w, T(`${+k.slice(5, 7)}月`, MONTHS_EN[+k.slice(5, 7) - 1])]); }
  const has = days.filter((k) => cnt[k]).reverse();
  return VZ.hold({ title, sub: T(`過去一年 ${mnum(n)} 件；點一天只看那天`, `${mnum(n)} in the past year; press a day to see only that day`), label: T(`過去一年每天的件數，共 ${n} 件`, `Per day over the past year, ${n} in all`),
    pic: VZ.heat({ days, n: v, cls: tone === 'ok' ? 'c' : 'w', on: String(sel || '').length === 10 ? sel : '', months, data: (d) => `data-amonth="${d}"`, tip: (d, x) => `${d}<br>${T(`${x} 件`, String(x))}` }),
    table: has.length ? { cap: T('有公告的日子，最近的在前', 'Days with a notice, latest first'), head: [T('日期', 'Date'), T('件數', 'Number')], on: has.indexOf(sel), rows: has.map((k) => [press('data-amonth', k, mnum(k), sel === k), String(cnt[k])]) } : null });
}

/* 8. alerts: current shortages by ATC group */
function licAtc1(l) {
  const rs = licIdx().codes.get(l) || [];
  const a = (rs.find((r) => r[N.atc]) || [])[N.atc] || licAtc(licIdx().byNo.get(l));
  return a ? a[0] : '';
}
function shortAtcHTML(src) {
  const by = {}; src.forEach(([l]) => { const k = licAtc1(l) || '-'; by[k] = (by[k] || 0) + 1; });
  const list = Object.entries(by).sort((a, b) => b[1] - a[1]), n = src.length, nm = (k) => (k === '-' ? T('沒有 ATC 碼', 'No ATC code') : atc1Name(k)), ok = (S.atab || 'short') !== 'short';
  return VZ.hold({ id: 'al-a' + (S.atab || ''), title: T('依用途', 'By use'), sub: T('點一列只看那一類', 'press a row to see only that group'), label: list.slice(0, 4).map(([k, v]) => nm(k) + ' ' + v).join(T('、', ', ')),
    pic: VZ.hbars({ rows: list.map(([k, v]) => ({ name: nm(k), v, txt: String(v), on: S.aatc === k, cls: S.aatc === k ? 'c5' : ok ? 'c3' : 'w4', data: `data-aatc="${esc(k)}" data-go1` })) }),
    table: { cap: T('各大類的件數', 'Number in each group'), head: [T('大類', 'Group'), 'ATC', T('件數', 'Number'), T('占比', 'Share')], on: list.findIndex(([k]) => k === S.aatc), rows: list.map(([k, v]) => [press('data-aatc', k, esc(nm(k)), S.aatc === k), k === '-' ? '—' : esc(k), String(v), VZ.pct(v / n)]) } });
}

/* 9. results: made in Taiwan or abroad, and where */
function countryHTML(rows, lic) {
  if (!fdaD) return '';
  const by = {}; let n = 0;
  const seen = new Set();
  const add = (f) => { if (!f || seen.has(f[F.licence])) return; seen.add(f[F.licence]); const c = f[F.country]; if (!c) return; by[c] = (by[c] || 0) + 1; n++; };
  rows.forEach((r) => add(licOf(r))); (lic || []).forEach(add);
  if (n < 2) return '';
  const list = Object.entries(by).sort((a, b) => b[1] - a[1]), top = list.slice(0, 6), rest = sumOf(list.slice(6).map((x) => x[1])), on = A().country, tw = by.TW || 0, nm = (c) => (RT.lang === 'en' ? c : COUNTRY[c] || c);
  return VZ.hold({ id: 'ov-m', title: T('製造國', 'Made in'), sub: T(`國產 ${mnum(VZ.pct(tw / n, 0))}`, `Taiwan ${mnum(VZ.pct(tw / n, 0))}`), label: T('各製造國的許可證數：', 'Licences by country: ') + top.map(([c, v]) => nm(c) + ' ' + v).join(T('、', ', ')),
    pic: VZ.hbars({ rows: [...top.map(([c, v]) => ({ name: nm(c), v, txt: v.toLocaleString(), on: on === c, cls: c === 'TW' ? 'c5' : 'c3', data: `data-ovcountry="${esc(c)}" data-go1` })), ...(rest ? [{ name: T(`其他 ${list.length - 6} 國`, `${list.length - 6} others`), v: rest, txt: rest.toLocaleString(), cls: 'c0' }] : [])] }),
    table: { cap: T(`依 ${mnum(n.toLocaleString())} 張許可證`, `From ${mnum(n.toLocaleString())} licences`), head: [T('製造國', 'Country'), T('許可證', 'Licences'), T('占比', 'Share')], on: list.findIndex(([c]) => c === on), rows: list.map(([c, v]) => [press('data-ovcountry', c, esc(countryName(c)), on === c), v.toLocaleString(), VZ.pct(v / n)]) } });
}


/* ---------- F. without a connection ---------- */
// every data file into this browser (IndexedDB), so the lookup works on a ward or a plane; the page itself is kept
// by the service worker
async function drawOffline() {
  const box = $('offline'); if (!box) return;
  const ready = await TW.offlineReady();
  box.innerHTML = ready
    ? `<span class="off-ok">${T(`已可離線使用（資料 ${esc(metaD ? metaD.built : '')}）`, `Ready to use offline (data of ${esc(metaD ? metaD.built : '')})`)}</span>`
    : `<button type="button" class="small" id="offBtn">${T('下載全部資料，離線也能查', 'Download all data for offline use')}</button> <span class="hint" id="offMsg">${T('約 25 MB，存在這個瀏覽器裡', 'about 25 MB, kept in this browser')}</span>`;
  const b = $('offBtn'); if (!b) return;
  b.onclick = async () => {
    b.disabled = true;
    const r = await TW.fetchAll((d, n) => { $('offMsg').textContent = T(`下載中 ${d}/${n}…`, `Downloading ${d} of ${n}…`); });
    if (r.failed.length) { b.disabled = false; $('offMsg').textContent = T(`有 ${r.failed.length} 個檔案沒有下載成功，請再試一次`, `${r.failed.length} file(s) failed; try again`); return; }
    loadAll(); loadFdaAll(); loadMore();
    drawOffline();
  };
}

/* ---------- G. the compare dialog in pictures: price now, price over the years, claims per year ---------- */
var CMP_COL = ['k1', 'k2', 'k3', 'k4'];
function cmpName(r) {
  const n = nmR(r) || r[N.code], z = sizeOf(r), twin = cmpList().map((c) => nhiD.byCode.get(c)).some((x) => x && x !== r && nmR(x) === nmR(r) && sizeOf(x) === z), tail = twin ? r[N.code] : z, max = 18 - (tail ? 5 : 0);
  return (n.length > max ? n.slice(0, max - 1) + '…' : n) + (tail ? ' ' + tail : '');
}
function cmpVizHTML(rs) {
  const legend = rs.map((r, i) => ({ name: cmpName(r), cls: CMP_COL[i] })), lo = Math.min(...rs.map((r) => r[N.price]).filter((p) => p > 0));
  return `<section class="cmp-viz">${VZ.hold({ title: T('支付價', 'NHI price'), label: rs.map((r) => `${cmpName(r)} ${r[N.price] > 0 ? '$' + fmtP(r[N.price]) : T('已取消', 'delisted')}`).join(T('、', ', ')), pic: VZ.hbars({ rows: rs.map((r, i) => ({ name: cmpName(r), v: r[N.price] || 0, txt: r[N.price] > 0 ? '$' + fmtP(r[N.price]) : T('已取消', 'Delisted'), cls: CMP_COL[i] })) }), table: { cap: T('和最便宜的比', 'Against the cheapest'), head: [T('品項', 'Item'), T('支付價', 'Price'), T('相差', 'Difference')], rows: rs.map((r) => [esc(cmpName(r)), r[N.price] > 0 ? '$' + fmtP(r[N.price]) : '—', !(r[N.price] > 0) ? '—' : r[N.price] === lo ? T('最低', 'lowest') : `+${VZ.pct(r[N.price] / lo - 1, 0)}`]) } })}
    <div id="cvHist"><p class="hint">${T('載入中…', 'Loading…')}</p></div><div id="cvUse"><p class="hint">${T('載入中…', 'Loading…')}</p></div></section>`;
}
// step lines on one time axis; each item from its first listing
async function drawCmpHist(rs) {
  let H;
  try { H = await Promise.all(rs.map((r) => TW.hist(r[N.code]))); } catch (e) { if ($('cvHist')) $('cvHist').innerHTML = `<p class="hint">${T('價格歷程讀不到。', 'Could not load the price history.')}</p>`; return; }
  const box = $('cvHist'); if (!box) return;
  H = H.map((h) => h.filter((x) => x.date)); if (!H.some((h) => h.length)) { box.innerHTML = `<p class="hint">${T('沒有價格歷程。', 'No price history.')}</p>`; return; }
  const at = (h, d) => { let v = null; for (const x of h) { if (x.date <= d) v = x.price; else break; } return v; }, y1 = new Date().getFullYear(), y0 = Math.max(y1 - 14, +H.flat().map((x) => x.date).sort()[0].slice(0, 4)), ys = []; for (let y = y1; y >= y0; y--) ys.push(y);
  box.innerHTML = VZ.hold({ title: T('價格歷程', 'Price over the years'), legend: rs.map((r, i) => ({ name: cmpName(r), cls: CMP_COL[i], line: true })), label: T('各品項的支付價歷程，數字在下面的表格', 'Price history of each item; the figures are in the table below'), pic: VZ.steps({ series: H.map((h, i) => ({ name: cmpName(rs[i]), cls: CMP_COL[i], pts: h.map((x) => [Date.parse(x.date + 'T00:00:00Z'), x.price]) })), fmt: (p) => '$' + fmtP(p) }),
    table: { cap: T('每年 7 月 1 日的支付價（今年是今天）', 'Price on 1 July of each year (today for this year)'), head: [T('年', 'Year'), ...rs.map((r) => esc(cmpName(r)))], rows: ys.map((y) => [mnum(y), ...H.map((h) => { const v = at(h, y === y1 ? '9999' : `${y}-07-01`); return v ? '$' + fmtP(v) : v === 0 ? T('取消給付', 'delisted') : '—'; })]) } });
}
// claims per year, grouped bars
function drawCmpUse(rs) {
  const box = $('cvUse'); if (!box) return;
  if (!usageD || !usageD.years.length) { box.innerHTML = `<p class="hint">${T('沒有醫令量資料。', 'No claims data.')}</p>`; return; }
  const ys = usageD.years, q = (r, i) => ((usageD.q[r[N.code]] || [])[i] || [0])[0] || 0;
  if (!rs.some((r) => ys.some((_, i) => q(r, i)))) { box.innerHTML = `<p class="hint">${T('這幾個品項都沒有醫令量。', 'None of these items has claims.')}</p>`; return; }
  const li = ys.map((y, i) => (y.partial ? -1 : i)).filter((i) => i >= 0).pop() ?? ys.length - 1;
  box.innerHTML = VZ.hold({ title: T('每年的醫令量', 'Claims per year'), sub: T('每一列用自己的高度', 'each row has its own height'), label: rs.map((r) => `${cmpName(r)} ${fmtN(q(r, li))}`).join(T('、', ', ')), pic: VZ.rows({ xs: ys.map(yearLab), soft: ys.map((y) => y.partial), sets: rs.map((r, k) => ({ name: cmpName(r), v: ys.map((_, i) => q(r, i)), last: fmtN(q(r, li)), cls: CMP_COL[k], tips: ys.map((_, i) => q(r, i).toLocaleString()) })) }),
    table: { cap: T('醫令量，依各品項自己的單位', 'Claims in each item’s own unit'), head: [T('年', 'Year'), ...rs.map((r) => esc(cmpName(r)))], on: li, rows: ys.map((y, i) => [mnum(yearLab(y)), ...rs.map((r) => q(r, i).toLocaleString())]) }, note: partNote(ys) });
}
/* ---------- the first page while the list is still on its way ---------- */
if (!nhiD && S.view === 'search' && !startCode && noAsk()) {
  layout(false, true); $('out').innerHTML = homeHTML(true);
  if (!S.tmPath) $('tm').innerHTML = Object.keys(ATC1).map((l) => `<span class="tc gh"><b>${l}</b><span class="tn">${esc(atc1Name(l))}</span><span class="tv">&nbsp;</span></span>`).join('');
  $('tmNote').textContent = T('數字是給付中的品項數。點一類看下一層，最深到單一成分。', 'The figures are reimbursed items. Choose a class to go one level deeper, down to single substances.');
}
