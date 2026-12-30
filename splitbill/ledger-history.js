// ============================================================
// 修改紀錄（v1072）：誰在什麼時候改了、刪了、復原了哪一筆。
//
// 資料在 ledger_history，由資料庫的 trigger 寫（scripts/2026-12-ledger-history.sql），
// 這裡只負責讀出來、把「改之前」和「改之後」整理成看得懂的幾行。
// 兩個地方用：支出／還款明細裡的「修改紀錄」一段（mountRow），
// 和紀錄頁的「修改紀錄」視窗（openSheet，刪掉的也在這裡復原）。
// app.js 打開明細或按下按鈕時才載入。
// ============================================================
const COLS = "id,kind,row_id,op,actor,before,after,at";
const PAGE = 40;

export function setupLedgerHistory(d){
  const { sb, t, esc } = d;
  const extraNames = {};   // 已經合併掉、不在成員名單裡的人
  const name = (id) => id ? (d.nameOf(id) || extraNames[id] || "?") : t("lh.system");
  const money = (v, cur) => d.symbolOf(cur) + d.formatAmt(v);
  const near = (a, b) => Math.abs(a - b) < 0.005;
  const text = (s) => String(s == null ? "" : s).trim();

  // ---------- 兩個版本差在哪 ----------
  const sums = (list) => {
    const m = new Map();
    (Array.isArray(list) ? list : []).forEach(x => m.set(x.member_id, (m.get(x.member_id) || 0) + (Number(x.amount) || 0)));
    [...m].forEach(([id, v]) => { if(near(v, 0)) m.delete(id); });
    return m;
  };
  // 每個人的金額變化；全部人都從同一個數字變成同一個數字，就合成一行「每人」
  function people(a, b, curA, curB){
    const A = sums(a), B = sums(b), ids = [...new Set([...A.keys(), ...B.keys()])];
    const rows = ids.filter(id => !A.has(id) || !B.has(id) || !near(A.get(id), B.get(id)))
      .map(id => ({ who: name(id), from: A.has(id) ? money(A.get(id), curA) : "", to: B.has(id) ? money(B.get(id), curB) : "" }));
    if(rows.length > 1 && rows.length === ids.length && rows.every(r => r.from && r.to && r.from === rows[0].from && r.to === rows[0].to)) return [{ who: t("lh.each"), from: rows[0].from, to: rows[0].to }];
    return rows;
  }
  const titleOf = (r) => text(d.split(r.description || "", r.note || "").title);
  const noteOf = (kind, r) => kind === "expense" ? text(d.split(r.description || "", r.note || "").note) : (r.note ? text(d.cleanNote(r.note)) : "");
  const isItems = (r) => /AI_RECEIPT_DATA|📋 品項明細/.test((r.description || "") + (r.note || ""));
  const catName = (r) => { const m = d.catMeta(titleOf(r), r.note, r.category); return (m && m.name) || ""; };

  // [{ label, from, to }] 或 [{ label, people:[…] }]；什麼都看不出來就給一句話
  function diff(kind, a, b){
    const out = [], put = (label, from, to) => { if(from !== to) out.push({ label, from, to }); };
    if(kind === "expense") put(t("lh.item"), titleOf(a), titleOf(b));
    else {
      if(a.from_member !== b.from_member) put(t("lh.from"), name(a.from_member), name(b.from_member));
      if(a.to_member !== b.to_member) put(t("lh.to"), name(a.to_member), name(b.to_member));
    }
    put(t("lh.amount"), money(a.amount, a.currency), money(b.amount, b.currency));
    const dk = kind === "expense" ? "expense_date" : "payment_date";
    put(t("af.date"), sbDay(a[dk]), sbDay(b[dk]));
    if(kind === "expense"){
      if(text(a.category) !== text(b.category)) put(t("record.category"), catName(a), catName(b));
      const pa = [...sums(a.payers).keys()], pb = [...sums(b.payers).keys()];
      if(pa.length === 1 && pb.length === 1) put(t("record.payer"), name(pa[0]), name(pb[0]));   // 一個人付：金額上面已經寫了
      else { const p = people(a.payers, b.payers, a.currency, b.currency); if(p.length) out.push({ label: t("record.payer"), people: p }); }
      const s = people(a.shares, b.shares, a.currency, b.currency);
      if(s.length) out.push({ label: t("record.split"), people: s });
    }
    const na = noteOf(kind, a), nb = noteOf(kind, b);
    if(na !== nb){
      if(isItems(a) || isItems(b)) out.push({ say: t("lh.itemsChanged") });
      else put(t("af.noteTitle"), na, nb);
    }
    if(!out.length) out.push({ say: JSON.stringify([a.payers, a.shares]) !== JSON.stringify([b.payers, b.shares]) ? t("lh.calcChanged") : t("lh.other") });
    return out;
  }
  const clip = (s) => s.length > 90 ? s.slice(0, 89) + "…" : s;
  const change = (from, to) => `${from ? `<del>${esc(clip(from))}</del>` : `<span class="lh-none">${esc(t("lh.blank"))}</span>`}<i aria-hidden="true">→</i><ins>${esc(clip(to) || t("lh.blank"))}</ins>`;
  const personLine = (p) => `<span class="lh-p">${esc(p.who)} ${p.from && p.to ? change(p.from, p.to) : p.to ? `<ins>${esc(t("lh.joined", { amt: p.to }))}</ins>` : `<del>${esc(p.from)}</del><i aria-hidden="true">→</i><ins>${esc(t("lh.left"))}</ins>`}</span>`;
  const diffHTML = (kind, a, b) => `<div class="lh-diff">${diff(kind, a, b).map(x => x.say ? `<p>${esc(x.say)}</p>`
    : `<div class="lh-d"><span>${esc(x.label)}</span><b>${x.people ? x.people.map(personLine).join("") : change(x.from, x.to)}</b></div>`).join("")}</div>`;

  // ---------- 一則紀錄 ----------
  const rowOf = (h) => h.op === "edit" ? h.after : h.before || h.after || {};
  function headline(h){
    const r = rowOf(h);
    if(h.kind === "expense") return titleOf(r);
    if(h.pair) return t("lh.offset", { a: name(r.from_member), b: name(r.to_member) });
    return t("currency.repayFromTo", { from: name(r.from_member), to: name(r.to_member) });
  }
  const summary = (h) => {
    const r = rowOf(h), bits = [money(r.amount, r.currency), sbDay(r[h.kind === "expense" ? "expense_date" : "payment_date"])];
    if(h.kind === "expense"){ const p = [...sums(r.payers).keys()]; if(p.length) bits.push(t("lh.paidBy", { name: p.map(name).join("、") })); }
    return bits.filter(Boolean).join("　");
  };
  // 每種語言的語順不同，整句放在翻譯裡：{who} 改了 {what}
  const inRowKey = { add: "lh.didAdd", edit: "lh.didEdit", delete: "lh.didDelete", restore: "lh.didRestore" };
  const sheetKey = { edit: "lh.lineEdit", delete: "lh.lineDelete", restore: "lh.lineRestore" };
  const say = (key, who, what) => esc(t(key)).replace("{who}", () => `<b>${esc(who)}</b>`).replace("{what}", () => what || "");
  const avatar = (id) => id ? d.avatar(id, name(id)) : `<span class="lh-sys" aria-hidden="true">${d.icon("clock")}</span>`;
  const entryHTML = (h, inRow) => `<li class="lh-i is-${h.op}" data-h="${h.id}">
      ${avatar(h.actor)}
      <div class="lh-m">
        <div class="lh-h"><span>${inRow ? say(inRowKey[h.op], name(h.actor)) : say(sheetKey[h.op], name(h.actor), h.live ? `<button type="button" class="lh-open" data-open="${h.id}">${esc(headline(h))}</button>` : `<b class="lh-t">${esc(headline(h))}</b>`)}</span><time>${esc(d.timeText(h.at))}</time></div>
        ${h.op === "edit" ? diffHTML(h.kind, h.before || {}, h.after || {}) : inRow ? "" : `<p class="lh-s">${esc(summary(h))}</p>`}
        ${h.back ? `<button type="button" class="btn secondary small lh-back" data-back="${h.id}">${esc(t("lh.restore"))}</button>` : ""}
      </div>
    </li>`;

  async function loadNames(rows){
    const ids = new Set();
    rows.forEach(h => { ids.add(h.actor); [h.before, h.after].forEach(r => { if(!r) return; [r.created_by, r.from_member, r.to_member].forEach(x => ids.add(x)); [].concat(r.payers || [], r.shares || []).forEach(x => ids.add(x.member_id)); }); });
    const miss = [...ids].filter(id => id && !d.nameOf(id) && !extraNames[id]);
    if(!miss.length) return;
    const { data } = await sb.from("members").select("id,name,nickname").in("id", miss);
    (data || []).forEach(m => { extraNames[m.id] = m.nickname || m.name; });
  }

  // ---------- 明細裡的一段：平常一行，點開看每一次改了什麼 ----------
  async function mountRow(host, kind, ids, row){
    if(!host) return;
    const head = (tail, open) => `<button type="button" class="lh-sum" aria-expanded="${!!open}"${open == null ? " disabled" : ""}>${d.icon("clock")}<b>${esc(t("lh.title"))}</b><span>${esc(tail)}</span>${open == null ? "" : `<i class="lh-car" aria-hidden="true"></i>`}</button>`;
    host.innerHTML = head(t("common.loading"), null);
    const { data, error } = await sb.from("ledger_history").select(COLS).in("row_id", ids).order("id", { ascending: false }).limit(60);
    if(!host.isConnected) return;
    if(error){ host.remove(); return; }   // 沒有網路：不顯示這段
    const rows = data || [];
    await loadNames(rows).catch(()=>{});
    if(!rows.length){ host.innerHTML = head(t("lh.none"), null); return; }
    const edits = rows.filter(h => h.op === "edit").length, last = rows[0];
    host.innerHTML = head(edits ? t("lh.count", { n: edits, name: name(last.actor), time: d.timeText(last.at) }) : t("lh.lastRestore", { name: name(last.actor), time: d.timeText(last.at) }), false)
      + `<ol class="lh-list" hidden>${rows.map(h => entryHTML(h, true)).join("")}
        <li class="lh-i is-add">${avatar(row.created_by)}<div class="lh-m"><div class="lh-h"><span>${say(inRowKey.add, name(row.created_by))}</span><time>${esc(d.timeText(row.created_at))}</time></div></div></li></ol>`;
    const btn = host.querySelector(".lh-sum"), list = host.querySelector(".lh-list");
    btn.addEventListener("click", () => { list.hidden = !list.hidden; btn.setAttribute("aria-expanded", String(!list.hidden)); });
  }

  // ---------- 紀錄頁的「修改紀錄」視窗 ----------
  let sheet = null;
  function openSheet(){
    if(sheet) return;
    const opener = document.activeElement, m = sheet = document.createElement("div");
    let kind = "all", rows = [], more = false, turn = 0;
    m.className = "calc-modal"; m.id = "ledgerHistoryModal";
    const seg = (k, label) => `<button type="button" class="hist-kind-btn${k === kind ? " active" : ""}" role="radio" aria-checked="${k === kind}" tabindex="${k === kind ? 0 : -1}" data-lh="${k}">${esc(label)}</button>`;
    m.innerHTML = `<div class="calc-card card lh-card" role="dialog" aria-modal="true" aria-labelledby="lhTitle">
        <div class="calc-header"><span class="calc-header-name" id="lhTitle">${d.icon("clock")} ${esc(t("lh.title"))}</span><button type="button" class="calc-close" data-lh-close aria-label="${esc(t("common.close"))}">✕</button></div>
        <div class="hist-kind lh-kind" role="radiogroup" aria-label="${esc(t("lh.title"))}">${seg("all", t("currency.histKindAll"))}${seg("edit", t("lh.kindEdit"))}${seg("delete", t("lh.kindDelete"))}</div>
        <div class="lh-body" aria-live="polite"><p class="lh-empty">${esc(t("common.loading"))}</p></div>
      </div>`;
    document.body.appendChild(m);
    m.classList.add("show");
    const body = m.querySelector(".lh-body");

    const xcur = (r) => /xcur/i.test((r.note || "") + (r.description || "") + (r.offset_group || ""));
    const party = (h, r) => { const me = d.myId(); return [h.actor, r.created_by, r.from_member, r.to_member].includes(me) || [].concat(r.payers || [], r.shares || []).some(x => x.member_id === me); };
    // 抵銷是兩筆一組，合成一則；每一筆只有「最後一次刪除、而且現在真的不在」的那則給復原
    function shaped(){
      const seen = new Set(), pairs = new Set(), out = [];
      rows.forEach(h => {
        const r = rowOf(h), key = h.kind === "repayment" && r.offset_group && !xcur(r) ? h.op + r.offset_group + h.at : "";
        if(key && pairs.has(key)) return;
        if(key){ pairs.add(key); h.pair = true; }
        h.live = d.exists(h.kind, h.row_id);
        h.back = h.op === "delete" && !h.live && !seen.has(h.row_id) && !xcur(r) && party(h, r);
        seen.add(h.row_id);
        out.push(h);
      });
      return out;
    }
    function draw(){
      const list = shaped();
      body.innerHTML = (list.length ? `<ol class="lh-list">${list.map(h => entryHTML(h, false)).join("")}</ol>` : `<p class="lh-empty">${esc(t(kind === "delete" ? "lh.emptyDelete" : "lh.empty"))}</p>`)
        + (more ? `<div class="hist-more"><button type="button" class="btn secondary small" data-lh-more>${esc(t("lh.more"))}</button></div>` : `<p class="lh-since">${esc(t("lh.since"))}</p>`);
    }
    async function load(next){
      const mine = ++turn;
      let q = sb.from("ledger_history").select(COLS).eq("group_id", d.groupId()).contains("currencies", [d.currency]);
      if(kind === "edit") q = q.eq("op", "edit");
      if(kind === "delete") q = q.in("op", ["delete", "restore"]);
      if(next && rows.length) q = q.lt("id", rows[rows.length - 1].id);
      const { data, error } = await q.order("id", { ascending: false }).limit(PAGE + 1);
      if(mine !== turn || !m.isConnected) return;
      if(error){ body.innerHTML = `<p class="lh-empty">${esc(t("lh.loadFailed"))}</p>`; return; }
      more = data.length > PAGE;
      const got = data.slice(0, PAGE);
      rows = next ? rows.concat(got) : got;
      await loadNames(got).catch(()=>{});
      if(mine === turn && m.isConnected) draw();
    }
    const close = () => {
      if(sheet !== m) return;
      sheet = null;
      m.classList.remove("show");
      setTimeout(() => m.remove(), 200);
      if(opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
    const pick = (b, focus) => {
      if(b.dataset.lh === kind) return;
      kind = b.dataset.lh;
      m.querySelectorAll("[data-lh]").forEach(x => { const on = x === b; x.classList.toggle("active", on); x.setAttribute("aria-checked", String(on)); x.tabIndex = on ? 0 : -1; });
      if(focus) b.focus();
      rows = []; load();
    };
    const byId = (id) => rows.find(h => String(h.id) === id);
    m.addEventListener("click", async (ev) => {
      if(ev.target === m || ev.target.closest("[data-lh-close]")){ close(); return; }
      const k = ev.target.closest("[data-lh]"); if(k){ pick(k); return; }
      const mo = ev.target.closest("[data-lh-more]"); if(mo){ mo.disabled = true; load(true); return; }
      const op = ev.target.closest("[data-open]"); if(op){ const h = byId(op.dataset.open); close(); d.open(h.kind, h.row_id); return; }
      const back = ev.target.closest("[data-back]"); if(!back || back.disabled) return;
      const h = byId(back.dataset.back);
      back.disabled = true;
      const ok = await restore(h.kind, [h.row_id]);
      if(!ok){ back.disabled = false; return; }
      d.toast(t("lh.restored"), headline(h));
      await d.refresh();
      rows = []; load();
    });
    m.addEventListener("keydown", (ev) => {
      if(ev.key === "Escape"){ ev.stopPropagation(); close(); return; }
      const k = ev.target.closest && ev.target.closest("[data-lh]");
      if(k && (ev.key === "ArrowRight" || ev.key === "ArrowLeft")){
        const l = [...m.querySelectorAll("[data-lh]")]; ev.preventDefault();
        pick(l[(l.indexOf(k) + (ev.key === "ArrowRight" ? 1 : l.length - 1)) % l.length], true); return;
      }
      if(ev.key !== "Tab") return;   // 焦點留在視窗裡
      const f = [...m.querySelectorAll("button:not([disabled])")].filter(b => b.tabIndex >= 0 && (!b.checkVisibility || b.checkVisibility()));
      const i = f.indexOf(document.activeElement);
      if(ev.shiftKey && i <= 0){ ev.preventDefault(); f[f.length - 1].focus(); }
      else if(!ev.shiftKey && i === f.length - 1){ ev.preventDefault(); f[0].focus(); }
    });
    m.querySelector(".calc-close").focus({ preventScroll: true });
    load();
  }

  // 放回刪掉的：由資料庫放回原樣（連留言、原本的記帳者），不會再通知大家一次
  async function restore(kind, ids){
    const { data, error } = await sb.rpc("restore_ledger_rows", { p_kind: kind, p_ids: ids });
    if(error || !data){ await d.alert(error ? t("currency.undoFailed") + d.errText(error) : t("lh.restoreGone")); return false; }
    return true;
  }

  return { mountRow, openSheet, diff };
}
