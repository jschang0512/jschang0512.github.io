// ============================================================
// 新增支出的分攤演算法（ES module）
//
// 「新增支出」完整表單（app.js/currency.html）跟「快速記帳」（summary.html）
// 原本各自寫了一份幾乎一模一樣的均分／自訂分攤計算邏輯，只有變數命名跟
// DOM 讀取方式不同。這支檔案只抽出「不碰 DOM 的純數學計算」這一段——
// 表單驗證（金額格式、錯誤訊息）、個人加點/共同品項的 DOM 讀取、編輯模式
// 沿用原分攤的捷徑，這些跟兩邊各自的 DOM 結構、控制流程綁得很緊，硬要
// 抽成共用元件風險大於好處，所以刻意保留在各自檔案裡。
//
// 這裡兩個函式都是純函式：給同一組輸入，保證兩邊算出來的分攤結果一致，
// 不會再發生像「類別自動學習」那種只改到一邊、另一邊沒跟著改的問題。
// ============================================================

// 均分模式：扣除個人加點/共同品項後，剩餘款項由分攤名單平分，未被整除的
// 餘數優先分給「沒有代墊付款」的人；服務費/稅可選「依消費比例」或「全員平分」。
//
// 參數：
//   subtotal      不含稅金額
//   taxAmount     服務費/稅額（0 表示沒有）
//   taxSplitMode  "ratio"（依消費比例）或 "equal"（全員平分）
//   participantIds  分攤名單（member id 陣列）
//   payerIds      代墊付款人 id 陣列（用來決定餘數優先分給誰）
//   addonAmounts  { memberId: 金額 } 個人加點/共同品項，已經是算好的最終金額
// 計算機打的算式接在金額後面、用方括號包起來（計算機只會出現數字、運算子和小括號，
// 不會有方括號），例如「自付180[120+60]」「自訂410[280+130]」，明細才看得到當初怎麼算的
const calcTag = expr => {
  const e = String(expr || "").replace(/[\[\]\s]/g, "");
  return e && /[-+*/()]/.test(e) ? `[${e}]` : "";
};

// 美金這種有小數的幣別：全部先換成「分」（整數）再分，最後換回來，加起來才會剛好等於總額。
// decimals 沒給就當作整數幣別，跟以前一樣
const inUnits = (decimals) => {
  const U = Math.pow(10, decimals || 0);
  return U === 1 ? { up: v => v, down: v => v, all: o => o || {} }
    : { up: v => Math.round((Number(v) || 0) * U), down: v => Math.round(v) / U, all: o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Math.round((Number(v) || 0) * U)])) };
};

export function computeEqualSplitShares({ subtotal, taxAmount, taxSplitMode, participantIds, payerIds, addonAmounts, addonCalcs, taxLabel, decimals }){
  const { up, down, all } = inUnits(decimals);
  subtotal = up(subtotal); taxAmount = up(taxAmount);
  // taxLabel：算式裡稅費那一段叫什麼——「服務費」「稅金」或不確定時的「稅額」（顯示成「稅／服務費」）
  // addonCalcs：{ memberId: 計算機算式 }，個人項目用計算機打的話一起存
  const TL = taxLabel || "稅額";
  const addons = all(addonAmounts);
  const AC = id => calcTag((addonCalcs || {})[id]);
  const n = participantIds.length;
  let totalAddon = 0;
  participantIds.forEach(id => { totalAddon += Number(addons[id]) || 0; });
  Object.keys(addons).forEach(id => { if(!participantIds.includes(id)) totalAddon += Number(addons[id]) || 0; });

  const baseAmount = Math.max(0, subtotal - totalAddon);
  const base = Math.floor(baseAmount / n);
  const remainder = Math.round(baseAmount - base * n);

  const payerIdSet = new Set(payerIds || []);
  const shuffle = arr => {
    const a = arr.slice();
    for(let i = a.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const priority = [
    ...shuffle(participantIds.filter(id => !payerIdSet.has(id))),
    ...shuffle(participantIds.filter(id => payerIdSet.has(id)))
  ];

  const shareAmt = {};
  const memberPreTax = {};
  participantIds.forEach(id => { shareAmt[id] = base; memberPreTax[id] = base; });
  priority.slice(0, remainder).forEach(id => { shareAmt[id] += 1; memberPreTax[id] += 1; });
  participantIds.forEach(id => {
    const add = Number(addons[id]) || 0;
    if(add > 0){ shareAmt[id] += add; memberPreTax[id] += add; }
  });

  const memberTax = {};
  if(taxAmount > 0){
    if(taxSplitMode === "ratio" && subtotal > 0){
      let taxSum = 0;
      participantIds.forEach(id => {
        const rawTax = Math.round((memberPreTax[id] / subtotal) * taxAmount);
        memberTax[id] = rawTax;
        taxSum += rawTax;
      });
      const taxDiff = taxAmount - taxSum;
      if(taxDiff !== 0 && participantIds.length > 0) memberTax[participantIds[0]] += taxDiff;
    } else {
      const baseTax = Math.floor(taxAmount / n);
      const taxRem = taxAmount - (baseTax * n);
      participantIds.forEach((id, idx) => { memberTax[id] = baseTax + (idx < taxRem ? 1 : 0); });
    }
  }

  const shares = participantIds.map(id => {
    const baseVal = shareAmt[id];
    const taxVal = memberTax[id] || 0;
    const finalVal = baseVal + taxVal;
    const add = Number(addons[id]) || 0;
    let calc = "";
    if(add > 0 && taxVal > 0) calc = `平分${down(baseVal - add)}+自付${down(add)}${AC(id)}+${TL}${down(taxVal)}`;
    else if(add > 0) calc = `平分${down(baseVal - add)}+自付${down(add)}${AC(id)}`;
    else if(taxVal > 0) calc = `平分${down(baseVal)}+${TL}${down(taxVal)}`;
    const obj = { member_id: id, amount: down(finalVal) };
    if(calc) obj.calc = calc;
    return obj;
  });

  // 個人自付名單跟「怎麼分攤」勾選名單是分開的：有人只掛了個人加點卻沒被
  // 勾進共同分攤，他不會平分到公費，但自己的加點金額還是要記進帳，不然
  // 這筆錢就無聲無息地憑空消失了。
  Object.keys(addons).forEach(id => {
    if(participantIds.includes(id)) return;
    const add = Number(addons[id]) || 0;
    if(add > 0) shares.push({ member_id: id, amount: down(add), calc: `自付${down(add)}${AC(id)}` });
  });

  return shares;
}

// 自訂分攤模式：每人金額由使用者自己填，這裡只負責把服務費/稅按比例或
// 平分加進每個人的金額裡（沒有稅的話原樣退回）。
//
// 參數：
//   subtotal      不含稅金額（給比例分配當分母用）
//   taxAmount     服務費/稅額（0 表示沒有）
//   taxSplitMode  "ratio" 或 "equal"
//   rows          [{ member_id, amount, calc? }]，amount 是使用者填的自訂金額（已排除 0/空白列）
export function computeCustomSplitShares({ subtotal, taxAmount, taxSplitMode, rows, taxLabel, decimals }){
  const { up, down } = inUnits(decimals);
  // taxLabel：算式裡稅費那一段叫什麼——「服務費」「稅金」或不確定時的「稅額」（顯示成「稅／服務費」）
  const TL = taxLabel || "稅額";
  if(!(taxAmount > 0)){
    return rows.map(r => {
      const obj = { member_id: r.member_id, amount: r.amount };
      if(r.calc) obj.calc = r.calc;
      return obj;
    });
  }

  taxAmount = up(taxAmount);
  const customBaseSum = rows.reduce((s,r)=>s+r.amount, 0);
  const memberTax = {};
  if(taxSplitMode === "ratio" && customBaseSum > 0){
    let taxSum = 0;
    rows.forEach(r => {
      const rawTax = Math.round((r.amount / customBaseSum) * taxAmount);
      memberTax[r.member_id] = rawTax;
      taxSum += rawTax;
    });
    const taxDiff = taxAmount - taxSum;
    if(taxDiff !== 0) memberTax[rows[0].member_id] += taxDiff;
  } else {
    const baseTax = Math.floor(taxAmount / rows.length);
    const taxRem = taxAmount - (baseTax * rows.length);
    rows.forEach((r, idx) => { memberTax[r.member_id] = baseTax + (idx < taxRem ? 1 : 0); });
  }

  return rows.map(r => {
    const taxVal = memberTax[r.member_id] || 0;
    const calc = taxVal > 0 ? `自訂${r.amount}${calcTag(r.calc)}+${TL}${down(taxVal)}` : (r.calc || "");
    const obj = { member_id: r.member_id, amount: down(up(r.amount) + taxVal) };
    if(calc) obj.calc = calc;
    return obj;
  });
}

// 依比例分攤模式：跟均分邏輯幾乎一樣（先扣個人加點/共同品項、餘數優先
// 給非代墊人、稅費依比例或平分加回去），差別只在於本金不是平分，而是
// 依每個人設定的權重份數分配（例如房間比例 2:1:1、食量默契 3:2:1），
// 權重不用加總到 100，函式內部自己正規化；沒有人填權重時自動退化成
// 均分，不會讓整筆金額卡在 0。
//
// 參數：
//   subtotal      不含稅金額
//   taxAmount     服務費/稅額（0 表示沒有）
//   taxSplitMode  "ratio"（依消費比例）或 "equal"（全員平分）
//   rows          [{ member_id, weight }]，weight 是使用者填的正數份數
//   payerIds      代墊付款人 id 陣列（用來決定餘數優先分給誰）
//   addonAmounts  { memberId: 金額 } 個人加點/共同品項，已經是算好的最終金額
export function computeRatioSplitShares({ subtotal, taxAmount, taxSplitMode, rows, payerIds, addonAmounts, addonCalcs, taxLabel, decimals }){
  const { up, down, all } = inUnits(decimals);
  subtotal = up(subtotal); taxAmount = up(taxAmount);
  // taxLabel：算式裡稅費那一段叫什麼——「服務費」「稅金」或不確定時的「稅額」（顯示成「稅／服務費」）
  const TL = taxLabel || "稅額";
  const addons = all(addonAmounts);
  const AC = id => calcTag((addonCalcs || {})[id]);
  const participantIds = rows.map(r => r.member_id);
  const weights = {};
  rows.forEach(r => { weights[r.member_id] = Number(r.weight) || 0; });

  let totalAddon = 0;
  participantIds.forEach(id => { totalAddon += Number(addons[id]) || 0; });
  Object.keys(addons).forEach(id => { if(!participantIds.includes(id)) totalAddon += Number(addons[id]) || 0; });

  const baseAmount = Math.max(0, subtotal - totalAddon);
  const weightSum = participantIds.reduce((s, id) => s + (weights[id] || 0), 0);
  // 沒有人填權重（或全部填 0）時退化成均分，不要讓整筆金額卡在 0 元。
  const useEqualFallback = !(weightSum > 0);
  const n = participantIds.length;

  const floored = {};
  let flooredSum = 0;
  participantIds.forEach(id => {
    const raw = useEqualFallback ? (baseAmount / n) : (baseAmount * weights[id] / weightSum);
    const f = Math.floor(raw);
    floored[id] = f;
    flooredSum += f;
  });
  const remainder = Math.round(baseAmount - flooredSum);

  const payerIdSet = new Set(payerIds || []);
  const shuffle = arr => {
    const a = arr.slice();
    for(let i = a.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const priority = [
    ...shuffle(participantIds.filter(id => !payerIdSet.has(id))),
    ...shuffle(participantIds.filter(id => payerIdSet.has(id)))
  ];

  const shareAmt = {};
  const memberPreTax = {};
  participantIds.forEach(id => { shareAmt[id] = floored[id]; memberPreTax[id] = floored[id]; });
  priority.slice(0, remainder).forEach(id => { shareAmt[id] += 1; memberPreTax[id] += 1; });
  participantIds.forEach(id => {
    const add = Number(addons[id]) || 0;
    if(add > 0){ shareAmt[id] += add; memberPreTax[id] += add; }
  });

  const memberTax = {};
  if(taxAmount > 0){
    if(taxSplitMode === "ratio" && subtotal > 0){
      let taxSum = 0;
      participantIds.forEach(id => {
        const rawTax = Math.round((memberPreTax[id] / subtotal) * taxAmount);
        memberTax[id] = rawTax;
        taxSum += rawTax;
      });
      const taxDiff = taxAmount - taxSum;
      if(taxDiff !== 0 && participantIds.length > 0) memberTax[participantIds[0]] += taxDiff;
    } else {
      const baseTax = Math.floor(taxAmount / n);
      const taxRem = taxAmount - (baseTax * n);
      participantIds.forEach((id, idx) => { memberTax[id] = baseTax + (idx < taxRem ? 1 : 0); });
    }
  }

  const shares = participantIds.map(id => {
    const baseVal = shareAmt[id];
    const taxVal = memberTax[id] || 0;
    const finalVal = baseVal + taxVal;
    const add = Number(addons[id]) || 0;
    const baseLabel = useEqualFallback ? `平分${down(baseVal - add)}` : `比例${weights[id]}份${down(baseVal - add)}`;
    let calc = "";
    if(add > 0 && taxVal > 0) calc = `${baseLabel}+自付${down(add)}${AC(id)}+${TL}${down(taxVal)}`;
    else if(add > 0) calc = `${baseLabel}+自付${down(add)}${AC(id)}`;
    else if(taxVal > 0) calc = `${baseLabel}+${TL}${down(taxVal)}`;
    const obj = { member_id: id, amount: down(finalVal) };
    if(calc) obj.calc = calc;
    return obj;
  });

  Object.keys(addons).forEach(id => {
    if(participantIds.includes(id)) return;
    const add = Number(addons[id]) || 0;
    if(add > 0) shares.push({ member_id: id, amount: down(add), calc: `自付${down(add)}${AC(id)}` });
  });

  return shares;
}

// ============================================================
// 📝 Step-by-step 表單導覽：「新增支出」跟「快速記帳」欄位結構、驗證
// 時機幾乎一樣（都是 支出內容→誰付的錢→怎麼分攤→備註與日期 四步），
// 這裡只抽「顯示/隱藏哪個區塊、目前第幾步、下一步前擋不擋得住」這件
// 事本身，完全不碰欄位讀取或驗證細節（那些留在呼叫端，因為兩邊 DOM
// id 前綴不一樣）。呼叫端負責：build steps 陣列（每步給一個 sectionEl
// + validate()）、把回傳的 goNext/goBack 接到自己的按鈕上。
//
// steps: [{ id, sectionEl, validate }]
//   sectionEl：這一步要顯示的區塊 DOM 元素
//   validate：() => { ok, message }，不傳就視為永遠通過
// onStepChange(index, step)：每次切換步驟後呼叫，用來更新進度圓點/
//   標題文字、或是把「下一步」按鈕在最後一步換成「送出」文字
// ============================================================
export function createFormWizard({ steps, onStepChange }){
  let currentStepIndex = 0;

  function applyVisibility(){
    steps.forEach((step, idx) => {
      if(step.sectionEl) step.sectionEl.classList.toggle("hidden", idx !== currentStepIndex);
    });
  }

  function goToStep(index){
    if(index < 0 || index >= steps.length) return;
    currentStepIndex = index;
    applyVisibility();
    if(onStepChange) onStepChange(currentStepIndex, steps[currentStepIndex]);
  }

  function goNext(){
    const step = steps[currentStepIndex];
    const result = (step && step.validate) ? step.validate() : { ok: true };
    if(!result || result.ok === false) return result || { ok: false };
    if(currentStepIndex < steps.length - 1) goToStep(currentStepIndex + 1);
    return { ok: true };
  }

  function goBack(){
    if(currentStepIndex > 0) goToStep(currentStepIndex - 1);
  }

  applyVisibility();
  if(onStepChange) onStepChange(currentStepIndex, steps[currentStepIndex]);

  return {
    goNext,
    goBack,
    goToStep,
    getCurrentIndex: () => currentStepIndex,
    getStepCount: () => steps.length
  };
}
