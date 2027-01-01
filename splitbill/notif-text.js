// ============================================================
// 通知文字（2026-10）
// ============================================================
// 頁面（<script>）跟 Service Worker（importScripts）共用這一份，所以
// 只用 self 不用 window。
//
// 資料庫 trigger / notify-push 只存「種類 + 數值」（notifications.type +
// params），文字在這裡依讀者的語言組：
//   splitbillNotifParams()：從一筆 expenses / repayments 算出「對某位成員」
//     的 params（他分攤多少、先付多少、要付給誰…），規則跟資料庫
//     notify_expense_or_repayment() 與 notify-push 一致；回傳 null 代表
//     這個人不用通知。頁面的即時提示用它。
//   splitbillNotifText()：kind + params + 語言 → { title, body }。
// ============================================================
(function(){
  const SYMBOLS = { TWD:"NT$", JPY:"¥", KRW:"₩", CNY:"CN¥", HKD:"HK$", MOP:"MOP$", USD:"$", VND:"₫", THB:"฿", PHP:"₱",
    SGD:"S$", MYR:"RM", IDR:"Rp", KHR:"៛", EUR:"€", GBP:"£", CHF:"Fr", AUD:"A$", NZD:"NZ$", TRY:"₺", CZK:"Kč", HUF:"Ft",
    SEK:"kr", NOK:"kr", DKK:"kr", ISK:"kr" };
  const ZERO_DECIMALS = ["TWD", "JPY", "KRW", "VND", "IDR", "KHR", "HUF", "ISK"];

  function money(amount, currency){
    const num = Number(amount);
    const digits = ZERO_DECIMALS.includes(currency) ? 0 : 2;
    const txt = isNaN(num) ? String(amount) : num.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits });
    return (SYMBOLS[currency] || (currency ? currency + " " : "")) + txt;
  }

  // 日期寫法跟其他頁一樣：12/30，不是今年才寫年份（這份也給 Service Worker 用，不能靠 sbDay）
  function day(v){
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || "");
    return m ? (Number(m[1]) === new Date().getFullYear() ? "" : m[1] + "/") + Number(m[2]) + "/" + Number(m[3]) : v || "";
  }

  function cleanDesc(desc){
    return String(desc || "")
      .replace(/<!--[\s\S]*?-->/gi, "")
      .replace(/AI_RECEIPT_DATA:[\s\S]*/gi, "")
      .replace(/\s*\[xcur[:_][^\]]+\]/gi, "")
      .trim()
      .split("\n")[0]
      .replace(/\(AI自動拆單\)/g, "")
      .trim();
  }

  function sumFor(list, id){
    return (list || []).reduce((s, x) => s + (x && x.member_id === id ? Number(x.amount) || 0 : 0), 0);
  }
  function involves(rec, id){
    return (rec.payers || []).some(p => p.member_id === id) || (rec.shares || []).some(s => s.member_id === id);
  }
  const same = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);

  // op: "INSERT" | "UPDATE"；old 可以是 null（拿不到舊資料時就不比對改了什麼）
  function splitbillNotifParams(table, op, rec, old, recipientId, nameOf){
    if(!rec || !recipientId) return null;
    const name = (id) => (id && nameOf(id)) || "";
    const hasOld = old && Object.keys(old).length > 1;

    if(table === "expenses"){
      if(op === "UPDATE" && hasOld &&
         ["amount", "currency", "payers", "shares", "description", "expense_date"].every(f => same(rec[f], old[f]))) return null;
      const recurring = op === "INSERT" && String(rec.note || "").includes("[recurring:");
      const nowIn = involves(rec, recipientId);
      const wasIn = op === "UPDATE" && hasOld && involves(old, recipientId);
      if(!nowIn && !wasIn) return null;
      if(!recurring && rec.created_by === recipientId) return null;

      const payers = (rec.payers || []).filter(p => Number(p.amount) > 0);
      const paid = sumFor(rec.payers, recipientId);
      const single = payers.length === 1 ? payers[0].member_id : null;
      const params = {
        actor: name(rec.created_by),
        desc: cleanDesc(rec.description),
        amount: Number(rec.amount),
        currency: rec.currency,
        share: sumFor(rec.shares, recipientId),
        paid,
        payee: single && single !== recipientId ? name(single) : null,
        payee_is_actor: !!single && single === rec.created_by
      };
      if(op === "UPDATE" && hasOld){
        if(!same(Number(rec.amount), Number(old.amount))) params.old_amount = Number(old.amount);
        if(nowIn && !wasIn) params.added = true;
        if(!nowIn && wasIn) params.removed = true;
      }
      return { kind: recurring ? "recurring_generated" : "expenses_" + op.toLowerCase(), params };
    }

    if(table === "repayments"){
      if(op === "UPDATE" && hasOld &&
         ["amount", "currency", "from_member", "to_member", "payment_date"].every(f => same(rec[f], old[f]))) return null;
      if(recipientId !== rec.from_member && recipientId !== rec.to_member) return null;
      if(rec.created_by === recipientId) return null;
      const params = {
        actor: name(rec.created_by),
        from: name(rec.from_member),
        to: name(rec.to_member),
        role: recipientId === rec.to_member ? "to" : "from",
        amount: Number(rec.amount),
        currency: rec.currency
      };
      if(op === "UPDATE" && hasOld && !same(Number(rec.amount), Number(old.amount))) params.old_amount = Number(old.amount);
      return { kind: "repayments_" + op.toLowerCase(), params };
    }
    return null;
  }

  const TEXT = {
    "zh-Hant": {
      someone: "有人", item: "支出",
      expNew: "{actor}記了一筆支出", expEdit: "{actor}修改了「{desc}」",
      expAdded: "{actor}把你加入「{desc}」", expRemoved: "{actor}把你從「{desc}」移除", removedBody: "你不用分攤了",
      recur: "{desc}已自動記錄",
      manyNew: "{actor}記了 {n} 筆支出", manyRecur: "{n} 筆固定支出已自動記錄", manyShare: "你共分攤 {sum}", sep: "、",
      line: "{desc} {amount}", amountChange: "金額 {old} → {amount}",
      share: "（你分攤其中 {share}）", owe: "・你應付 {share} 給{payee}",
      paidMore: "你先付 {paid}，別人欠你 {diff}", paidLess: "你先付 {paid}，還要付 {diff}", paidEven: "你先付 {paid}",
      repNew: "{actor}記了一筆還款", repEdit: "{actor}修改了一筆還款",
      repTo: "{from}還你 {amount}", repFrom: "你還給{to} {amount}", repWas: "（原本 {old}）",
      offNew: "{actor}抵銷了一筆帳", offBody: "你和{other}互欠的部分各少 {amount}，不用轉帳",
      remind: "還款提醒", remindBody: "{creditor}提醒你結清 {amount}",
      eventNew: "{actor}開了新活動", eventBody: "{desc}・{date}",
      recurSoon: "明天會自動記錄「{desc}」", recurNeed: "{desc}該填金額了", recurNeedBody: "這期金額不固定，點開填好就會記帳",
      cmtNew: "{actor}在「{desc}」留言", cmtAsk: "{actor}對「{desc}」有疑問",
      disputed: "{to}說還沒收到這筆還款", disputedBody: "{date} {amount}・確認一下有沒有轉成功，或修改這筆還款",
      claimReq: "{actor}說自己是「{ph}」", claimReqBody: "確認是本人就按同意",
      claimOk: "你現在就是「{ph}」了", claimOkBody: "之前記在「{ph}」的帳都算到你身上了",
      claimNo: "建群人沒有同意你認領「{ph}」", claimNoBody: "可以先跟建群人確認一下",
      claimDone: "{actor}認領了「{ph}」", claimDoneBody: "之前記在「{ph}」的帳都算到{actor}身上了・72 小時內可以取消",
      claimUndo: "{actor}取消認領「{ph}」", claimUndoBody: "「{ph}」的帳已經還原",
      noticeNew: "{actor}貼了公告", noticeAgain: "{actor}更新了公告",
      pollNew: "{actor}發起了投票", pollRemind: "{actor}提醒你投票", pollClosing: "投票再一小時就截止了", pollDice: "{actor}擲骰子決定了：{winner}",
      evTmr: "明天：{title}", evTmrBody: "你有報名，別忘了", evDl: "今天截止報名：{title}", evDlBody: "要去的話記得報名"
    },
    "ja": {
      someone: "誰か", item: "支出",
      expNew: "{actor}さんが支出を記録しました", expEdit: "{actor}さんが「{desc}」を修正しました",
      expAdded: "{actor}さんがあなたを「{desc}」に追加しました", expRemoved: "{actor}さんがあなたを「{desc}」から外しました", removedBody: "あなたの負担はなくなりました",
      recur: "{desc}を自動記録しました",
      manyNew: "{actor}さんが支出を {n} 件記録しました", manyRecur: "固定費 {n} 件を自動記録しました", manyShare: "あなたの負担は合計 {sum}", sep: "、",
      line: "{desc} {amount}", amountChange: "金額 {old} → {amount}",
      share: "（あなたの負担 {share}）", owe: "・{payee}さんに {share} を支払い",
      paidMore: "{paid} を立て替え、{diff} を受け取る予定", paidLess: "{paid} を立て替え、あと {diff} を支払い", paidEven: "{paid} を立て替え",
      repNew: "{actor}さんが返済を記録しました", repEdit: "{actor}さんが返済を修正しました",
      repTo: "{from}さんから {amount} の返済", repFrom: "{to}さんに {amount} を返済", repWas: "（変更前 {old}）",
      offNew: "{actor}さんが貸し借りを相殺しました", offBody: "あなたと{other}さんの貸し借りがそれぞれ {amount} 減りました。送金は不要です",
      remind: "返済リマインド", remindBody: "{creditor}さんから {amount} の精算リマインドが届きました",
      eventNew: "{actor}さんがイベントを作成しました", eventBody: "{desc}・{date}",
      recurSoon: "明日「{desc}」を自動記録します", recurNeed: "{desc}の金額を入力してください", recurNeedBody: "今回の金額は毎回変わります。入力すると記録されます",
      cmtNew: "{actor}さんが「{desc}」にコメントしました", cmtAsk: "{actor}さんが「{desc}」について質問しています",
      disputed: "{to}さんはこの返済をまだ受け取っていないそうです", disputedBody: "{date} {amount}・送金できているか確認するか、返済を修正してください",
      claimReq: "{actor}さんが「{ph}」は自分だと言っています", claimReqBody: "本人なら承認してください",
      claimOk: "あなたが「{ph}」になりました", claimOkBody: "「{ph}」の記録はすべてあなたのものになりました",
      claimNo: "「{ph}」の引き継ぎは承認されませんでした", claimNoBody: "グループの作成者に確認してみてください",
      claimDone: "{actor}さんが「{ph}」を引き継ぎました", claimDoneBody: "「{ph}」の記録は{actor}さんのものになりました・72 時間以内なら取り消せます",
      claimUndo: "{actor}さんが「{ph}」の引き継ぎを取り消しました", claimUndoBody: "「{ph}」の記録を元に戻しました",
      noticeNew: "{actor}さんがお知らせを投稿しました", noticeAgain: "{actor}さんがお知らせを更新しました",
      pollNew: "{actor}さんが投票を作成しました", pollRemind: "{actor}さんから投票のリマインドが届きました", pollClosing: "投票の締め切りまであと 1 時間です", pollDice: "{actor}さんがサイコロで決めました：{winner}",
      evTmr: "明日：{title}", evTmrBody: "参加予定です。お忘れなく", evDl: "今日が申込締切：{title}", evDlBody: "参加するなら申し込みを"
    },
    "en": {
      someone: "Someone", item: "Expense",
      expNew: "{actor} added an expense", expEdit: "{actor} edited \"{desc}\"",
      expAdded: "{actor} added you to \"{desc}\"", expRemoved: "{actor} removed you from \"{desc}\"", removedBody: "You no longer share this expense",
      recur: "\"{desc}\" was recorded automatically",
      manyNew: "{actor} added {n} expenses", manyRecur: "{n} fixed costs were recorded automatically", manyShare: "Your share: {sum} in total", sep: ", ",
      line: "{desc} {amount}", amountChange: "Amount {old} → {amount}",
      share: " (your share {share})", owe: " · you owe {payee} {share}",
      paidMore: "You paid {paid}; others owe you {diff}", paidLess: "You paid {paid}; you still owe {diff}", paidEven: "You paid {paid}",
      repNew: "{actor} recorded a repayment", repEdit: "{actor} edited a repayment",
      repTo: "{from} paid you {amount}", repFrom: "You paid {to} {amount}", repWas: " (was {old})",
      offNew: "{actor} offset what you both owed", offBody: "You and {other} each owe {amount} less. No transfer needed",
      remind: "Repayment reminder", remindBody: "{creditor} asked you to settle {amount}",
      eventNew: "{actor} created an event", eventBody: "{desc} · {date}",
      recurSoon: "\"{desc}\" will be recorded tomorrow", recurNeed: "Time to enter the amount for {desc}", recurNeedBody: "This one changes each period. Enter it and it gets recorded",
      cmtNew: "{actor} commented on \"{desc}\"", cmtAsk: "{actor} has a question about \"{desc}\"",
      disputed: "{to} says this repayment hasn't arrived", disputedBody: "{date} {amount} · Check the transfer went through, or edit the repayment",
      claimReq: "{actor} says they're \"{ph}\"", claimReqBody: "Approve it if that's really them",
      claimOk: "You're now \"{ph}\"", claimOkBody: "Everything recorded for \"{ph}\" is now yours",
      claimNo: "Your claim to \"{ph}\" wasn't approved", claimNoBody: "Check with the group creator",
      claimDone: "{actor} claimed \"{ph}\"", claimDoneBody: "Everything recorded for \"{ph}\" now belongs to {actor} · can be undone within 72 hours",
      claimUndo: "{actor} undid the claim on \"{ph}\"", claimUndoBody: "\"{ph}\" is back as it was",
      noticeNew: "{actor} posted a notice", noticeAgain: "{actor} updated a notice",
      pollNew: "{actor} started a poll", pollRemind: "{actor} reminded you to vote", pollClosing: "A poll closes in an hour", pollDice: "{actor} rolled the dice: {winner}",
      evTmr: "Tomorrow: {title}", evTmrBody: "You signed up — don’t forget", evDl: "Sign-up closes today: {title}", evDlBody: "Sign up if you’re going"
    }
  };

  function splitbillNotifText(kind, p, lang){
    if(!p || typeof p !== "object") return null;
    const L = TEXT[lang] || TEXT["zh-Hant"];
    const cur = p.currency;
    const round = (v) => ZERO_DECIMALS.includes(cur) ? Math.round(v) : Math.round(v * 100) / 100;
    const vals = {
      actor: p.actor || L.someone, desc: p.desc || L.item, from: p.from || "?", to: p.to || "?", other: p.other || "?",
      creditor: p.creditor || L.someone, payee: p.payee || "", date: day(p.date),
      amount: money(p.amount, cur), old: p.old_amount != null ? money(p.old_amount, cur) : "",
      share: money(round(p.share || 0), cur), paid: money(round(p.paid || 0), cur),
      diff: money(Math.abs(round((p.paid || 0) - (p.share || 0))), cur),
      text: p.text || "", ph: p.ph || "?", winner: p.winner || "",
      title: p.title || ""
    };
    const f = (tpl) => tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vals ? vals[k] : m));

    // 「你的份」那一段：有先付錢 → 另起一行講誰欠誰；只有一個付款人且不是記帳的人 → 講要付給誰；其他 → 括號寫分攤多少
    function mine(){
      const share = round(p.share || 0), paid = round(p.paid || 0);
      if(paid > 0){
        const diff = round(paid - share);
        return { tail: share > 0 ? f(L.share) : "", extra: f(diff > 0 ? L.paidMore : diff < 0 ? L.paidLess : L.paidEven) };
      }
      if(p.payee && !p.payee_is_actor) return { tail: f(L.owe), extra: "" };
      return { tail: f(L.share), extra: "" };
    }
    const join = (head, m) => head + m.tail + (m.extra ? "\n" + m.extra : "");

    switch(kind){
      case "expenses_insert":
      case "expenses_update": {
        if(p.removed) return { title: f(L.expRemoved), body: f(L.removedBody) };
        const title = f(p.added ? L.expAdded : kind === "expenses_insert" ? L.expNew : L.expEdit);
        const head = kind === "expenses_update" && !p.added && p.old_amount != null ? f(L.amountChange) : f(L.line);
        return { title, body: join(head, mine()) };
      }
      case "recurring_generated":
        return { title: f(L.recur), body: join(vals.amount, mine()) };
      case "repayments_insert":
      case "repayments_update": {
        // 互相抵銷是方向相反的兩筆還款，資料庫只通知一次（v1073）
        if(p.role === "offset") return { title: f(L.offNew), body: f(L.offBody) };
        const body = f(p.role === "from" ? L.repFrom : L.repTo) + (kind === "repayments_update" && p.old_amount != null ? f(L.repWas) : "");
        return { title: f(kind === "repayments_insert" ? L.repNew : L.repEdit), body };
      }
      case "debt_reminder":
        return { title: f(L.remind), body: f(L.remindBody) };
      case "event_created":
        return { title: f(L.eventNew), body: f(L.eventBody) };
      case "recurring_upcoming":
        return { title: f(L.recurSoon), body: vals.amount + (p.share > 0 ? f(L.share) : "") };
      case "recurring_need_amount":
        return { title: f(L.recurNeed), body: f(L.recurNeedBody) };
      case "expense_comment":
        return { title: f(p.kind === "not_involved" || p.kind === "wrong_amount" ? L.cmtAsk : L.cmtNew), body: vals.text };
      case "repayment_disputed":
        return { title: f(L.disputed), body: f(L.disputedBody) };
      case "member_claim_request": return { title: f(L.claimReq), body: f(L.claimReqBody) };
      case "member_claim_approved": return { title: f(L.claimOk), body: f(L.claimOkBody) };
      case "member_claim_rejected": return { title: f(L.claimNo), body: f(L.claimNoBody) };
      case "member_claim_done": return { title: f(L.claimDone), body: f(L.claimDoneBody) };
      case "member_claim_undone": return { title: f(L.claimUndo), body: f(L.claimUndoBody) };
      case "notice_created": return { title: f(p.again ? L.noticeAgain : L.noticeNew), body: String(p.title || "") };
      case "poll_created": return { title: f(L.pollNew), body: String(p.title || "") };
      case "poll_reminder": return { title: f(L.pollRemind), body: String(p.title || "") };
      case "poll_closing": return { title: f(L.pollClosing), body: String(p.title || "") };
      case "poll_dice": return { title: f(L.pollDice), body: String(p.title || "") };
      case "event_tomorrow": return { title: f(L.evTmr), body: p.location ? String(p.location) : f(L.evTmrBody) };
      case "event_deadline": return { title: f(L.evDl), body: f(L.evDlBody) };
    }
    return null;
  }

  // 同一個人同一天連著記的幾筆，清單上合成一則；固定支出一次自動記好幾筆也一樣。
  // 只合「新增」：修改、還款（要按收到了）、留言都還是一則一則
  function mergeKey(n){
    if(!n || !n.params) return "";
    const d = new Date(n.created_at), day = d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
    if(n.type === "expenses_insert" && n.params.actor && !n.params.removed) return "add|" + n.params.actor + "|" + day;
    return n.type === "recurring_generated" ? "recur|" + day : "";
  }
  function splitbillNotifGroups(list){
    const out = [];
    let last = "";
    (list || []).forEach(n => {
      const key = mergeKey(n);
      if(key && key === last) out[out.length - 1].push(n); else out.push([n]);
      last = key;
    });
    return out;
  }
  function splitbillNotifMerged(group, lang){
    const L = TEXT[lang] || TEXT["zh-Hant"], p0 = group[0].params, sums = {};
    group.forEach(n => { const v = Number(n.params.share) || 0; if(v > 0) sums[n.params.currency] = (sums[n.params.currency] || 0) + v; });
    const sum = Object.keys(sums).map(c => money(sums[c], c)).join(L.sep);
    return {
      title: (group[0].type === "recurring_generated" ? L.manyRecur : L.manyNew).replace("{actor}", () => p0.actor || L.someone).replace("{n}", group.length),
      body: sum ? L.manyShare.replace("{sum}", () => sum) : "",
      names: group.map(n => n.params.desc || L.item).join(L.sep)
    };
  }

  self.splitbillNotifMoney = money;
  self.splitbillNotifGroups = splitbillNotifGroups;
  self.splitbillNotifMerged = splitbillNotifMerged;
  self.splitbillNotifParams = splitbillNotifParams;
  self.splitbillNotifText = splitbillNotifText;
})();
