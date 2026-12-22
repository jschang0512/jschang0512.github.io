/* xlsx.js — /salary/ 讀空白薪資單（private/form.xlsx，加密後才公開）、把整個月填進去。
   只動「部份工時申請表」標題的年月（A1）、員編、姓名（E3、F3）和 1 到 31 日的 B 到 J 欄。
   單位、職稱、時薪、獎勵金、公式、列印設定和其他工作表都照原檔，頁面上也不能改（使用者指定）。
   xlsx 就是一包 zip，解壓和壓縮用瀏覽器內建的 CompressionStream，不需要另外下載程式，檔案也不會離開這台裝置。 */
(function(root, make){
  if(typeof module === "object" && module.exports) module.exports = make(); else root.SalaryXlsx = make();
})(typeof self !== "undefined" ? self : this, function(){
  "use strict";
  const enc = new TextEncoder(), dec = new TextDecoder();

  /* ---------- zip ---------- */
  async function pipe(u8, stream){ return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); }
  const CRC = (()=>{ const t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8){ let c = 0xFFFFFFFF; for(let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  async function unzip(u8){
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), files = [];
    let p = u8.length - 22;
    while(p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
    if(p < 0) throw new Error("not-xlsx");
    let at = v.getUint32(p + 16, true);
    for(let i = v.getUint16(p + 10, true); i > 0; i--){
      if(v.getUint32(at, true) !== 0x02014b50) throw new Error("not-xlsx");
      const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nl = v.getUint16(at + 28, true), xl = v.getUint16(at + 30, true), cl = v.getUint16(at + 32, true), head = v.getUint32(at + 42, true);
      const name = dec.decode(u8.subarray(at + 46, at + 46 + nl)), from = head + 30 + v.getUint16(head + 26, true) + v.getUint16(head + 28, true), raw = u8.subarray(from, from + size);
      if(!name.endsWith("/")) files.push({ name, data: how === 0 ? raw.slice() : await pipe(raw, new DecompressionStream("deflate-raw")) });
      at += 46 + nl + xl + cl;
    }
    return files;
  }
  async function zip(files){
    const parts = [], dir = [];
    let at = 0;
    for(const f of files){
      const name = enc.encode(f.name), body = await pipe(f.data, new CompressionStream("deflate-raw")), crc = crc32(f.data);
      const fill = (o, v)=>{ v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, 8, true); v.setUint32(o + 6, 0x00210000, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, body.length, true); v.setUint32(o + 18, f.data.length, true); v.setUint16(o + 22, name.length, true); };
      const h = new Uint8Array(30 + name.length), hv = new DataView(h.buffer); hv.setUint32(0, 0x04034b50, true); fill(4, hv); h.set(name, 30);
      const c = new Uint8Array(46 + name.length), cv = new DataView(c.buffer); cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); fill(6, cv); cv.setUint32(42, at, true); c.set(name, 46);
      parts.push(h, body); dir.push(c); at += h.length + body.length;
    }
    const size = dir.reduce((n, x)=> n + x.length, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, size, true); ev.setUint32(16, at, true);
    const out = new Uint8Array(at + size + 22);
    let o = 0;
    for(const x of [...parts, ...dir, end]){ out.set(x, o); o += x.length; }
    return out;
  }

  /* ---------- 工作表的 xml ---------- */
  const unesc = (s)=> s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n)=> String.fromCharCode(+n)).replace(/&amp;/g, "&");
  const esc = (s)=> String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "&#10;");
  const attr = (tag, k)=>{ const m = new RegExp("\\s" + k + '="([^"]*)"').exec(tag); return m ? m[1] : null; };
  const colNo = (ref)=> [...ref.replace(/\d+/g, "")].reduce((n, c)=> n * 26 + c.charCodeAt(0) - 64, 0);
  const CELL = /<c(?=\s)([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  const rowRe = (n)=> new RegExp('<row(?=[^>]*\\sr="' + n + '")([^>]*?)(?:/>|>([\\s\\S]*?)</row>)');

  function readCells(xml, strings){
    const out = {};
    for(const m of xml.matchAll(CELL)){
      const ref = attr(m[1], "r"), t = attr(m[1], "t"), v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(m[2] || ""), inl = t === "inlineStr" ? [...(m[2] || "").matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x)=> unesc(x[1])).join("") : null;
      if(inl !== null) out[ref] = inl; else if(v) out[ref] = t === "s" ? strings[+v[1]] : t === "str" ? unesc(v[1]) : Number(v[1]);
    }
    return out;
  }
  const most = (list)=>{ const n = new Map(); let best = list[0]; for(const x of list){ n.set(x, (n.get(x) || 0) + 1); if(n.get(x) > n.get(best)) best = x; } return best; };

  // 讀空白薪資單；不是這份表單就丟出錯誤
  async function readForm(u8){
    if(typeof DecompressionStream !== "function") throw new Error("這個瀏覽器太舊，開不了 Excel 檔，請更新後再試。");
    let files;
    try{ files = await unzip(u8); }catch(e){ throw new Error("這個檔案不是 .xlsx，請選 Excel 的薪資單。"); }
    const text = (name)=>{ const f = files.find((x)=> x.name === name); return f ? dec.decode(f.data) : ""; };
    const sheets = [...text("xl/workbook.xml").matchAll(/<sheet\s([^>]*?)\/?>/g)].map((m)=> ({ name: unesc(attr(" " + m[1], "name") || ""), id: (/\s\w+:id="([^"]+)"/.exec(" " + m[1]) || [])[1] }));
    const rels = [...text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s([^>]*?)\/?>/g)].map((m)=> ({ id: attr(" " + m[1], "Id"), to: attr(" " + m[1], "Target") || "" }));
    const pathOf = (s)=>{ const r = rels.find((x)=> x.id === s.id); return r ? (r.to[0] === "/" ? r.to.slice(1) : "xl/" + r.to) : ""; };
    const sheet = sheets.find((s)=> /部[份分]工時申請表/.test(s.name));
    if(!sheet) throw new Error("找不到「部份工時申請表」這張工作表，請確認選的是薪資申請單。");
    const strings = [...text("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m)=> [...(m[1] || "").replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x)=> unesc(x[1])).join(""));
    const c = readCells(text(pathOf(sheet)), strings);
    let top = 0;
    for(let r = 10; r < 40 && !top; r++) if(c["A" + r] === "日期" && c["A" + (r + 1)] === 1 && c["A" + (r + 31)] === 31 && c["A" + (r + 32)] === "總計") top = r + 1;
    if(!top) throw new Error("這份表單的格子跟我認得的不一樣（找不到 1 到 31 日那幾列）。");
    const sum = top + 31, num = (ref)=> typeof c[ref] === "number" ? c[ref] : 0, str = (ref)=> String(c[ref] === undefined ? "" : c[ref]).trim();
    const info = { name: str("F3"), no: str("E3"), code: str("A3"), unit: str("C3"), title: str("H3"), wage: num("B" + (sum + 2)), bonus1: num("C" + (sum + 1)), bonus2: num("E" + (sum + 1)) };
    return { files, path: pathOf(sheet), sheet: sheet.name, title: String(c.A1 || ""), others: sheets.filter((s)=> s !== sheet).map(pathOf), top, sum, info };
  }

  const cellXml = (ref, s, v)=>{
    const a = '<c r="' + ref + '"' + (s === null ? "" : ' s="' + s + '"');
    if(v === null || v === undefined || v === "") return a + "/>";
    return typeof v === "number" ? a + "><v>" + v + "</v></c>" : a + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + "</t></is></c>";
  };
  // 換掉一列裡的格子；fix(ref, 原本的標籤) 回傳新的 xml，或 null 表示不動
  function putCell(body, ref, make){
    let hit = false;
    const next = body.replace(CELL, (all, tag, inner)=>{ if(attr(tag, "r") !== ref) return all; hit = true; return make(attr(tag, "s"), all, inner || ""); });
    if(hit) return next;
    const add = make(null, "", ""), after = [...body.matchAll(CELL)].find((m)=> colNo(attr(m[1], "r")) > colNo(ref));
    return after ? body.slice(0, after.index) + add + body.slice(after.index) : body + add;
  }
  // 只換公式的結果；不是公式的格子不動
  const putValue = (body, ref, v)=> putCell(body, ref, (s, all)=> !/<f/.test(all) ? all : /<v[^>]*>/.test(all) ? all.replace(/<v[^>]*>[\s\S]*?<\/v>/, "<v>" + v + "</v>") : all.replace("</c>", "<v>" + v + "</v></c>"));

  // data = { rows:[{ B…J }], sum, pay, info:{ name, no }, y: 西元年, m: 月 }，回傳新的 xlsx（Uint8Array）
  async function fill(form, data){
    const text = (name)=> dec.decode(form.files.find((x)=> x.name === name).data), next = new Map();
    let xml = text(form.path), styles = text("xl/styles.xml");
    const cols = "BCDEFGHIJ", dayRows = Array.from({ length: 31 }, (x, i)=> form.top + i);
    const editRow = (n, go)=>{ if(!rowRe(n).test(xml)) throw new Error("row " + n); xml = xml.replace(rowRe(n), (all, tag, body)=> { const r = go(tag, body || ""); return "<row" + r[0] + ">" + r[1] + "</row>"; }); };

    // 每一欄用最常見的格式，範本裡單獨上色的格子就不會留下來
    const base = {}, tags = dayRows.map((n)=> rowRe(n).exec(xml));
    for(const c of cols) base[c] = most(tags.map((m, i)=>{ const hit = [...(m[2] || "").matchAll(CELL)].find((x)=> attr(x[1], "r") === c + dayRows[i]); return hit ? attr(hit[1], "s") : null; }));
    const ht = most(tags.map((m)=> attr(m[1], "ht")));
    // 一天兩段班要換行：複製一份格式，加上自動換行
    const wrap = {}, list = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles), xfs = [...list[1].matchAll(/<xf\s[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].map((m)=> m[0]);
    const wrapOf = (s)=>{
      if(wrap[s] === undefined){
        let x = xfs[+(s || 0)];
        if(/<alignment/.test(x)) x = x.replace(/\swrapText="[^"]*"/, "").replace("<alignment", '<alignment wrapText="1"');
        else x = x.endsWith("/>") ? x.slice(0, -2) + ' applyAlignment="1"><alignment wrapText="1"/></xf>' : x.replace(">", '><alignment wrapText="1"/>');
        wrap[s] = xfs.push(x) - 1;
      }
      return wrap[s];
    };
    dayRows.forEach((n, i)=> editRow(n, (tag, body)=>{
      const row = data.rows[i] || {}, two = /\n/.test((row.B || "") + (row.E || "")), lines = Math.max(...[row.B, row.E].map((x)=> String(x || "").split("\n").length));
      for(const c of cols) body = putCell(body, c + n, ()=> cellXml(c + n, typeof row[c] === "string" && /\n/.test(row[c]) ? wrapOf(base[c]) : base[c], row[c]));
      // 列高只動兩段班的那天，和舊檔案裡上個月留下來的高列
      if(two || attr(tag, "ht") !== ht){
        tag = tag.replace(/\s(?:ht|customHeight)="[^"]*"/g, "");
        if(two) tag += ' ht="' + 17 * lines + '" customHeight="1"'; else if(ht) tag += ' ht="' + ht + '" customHeight="1"';
      }
      return [tag, body];
    }));
    if(Object.keys(wrap).length) styles = styles.replace(list[0], '<cellXfs count="' + xfs.length + '">' + xfs.join("") + "</cellXfs>");

    // 標題的年月：只換兩個括號裡面，寫法照以前交的薪資單（115、09）
    const title = form.title.replace(/([(（])\s*\d*\s*([)）]\s*年\s*[(（])\s*\d*\s*([)）]\s*月)/, (all, a, b, c)=> a + "   " + (data.y - 1911) + "   " + b + "   " + String(data.m).padStart(2, "0") + "   " + c);
    if(title !== form.title) editRow(1, (tag, body)=> [tag, putCell(body, "A1", (s)=> cellXml("A1", s, title))]);
    // 員編和姓名，格式照原本的格子
    const S = data.sum, Y = data.pay, I = data.info, r = form.sum;
    editRow(3, (tag, body)=> [tag, [["E3", I.no], ["F3", I.name]].reduce((b, [ref, v])=> putCell(b, ref, (s)=> cellXml(ref, s, v)), body)]);
    // 公式照原檔，只把上次算好的結果換掉；Excel 打開時也會自己重算一次
    editRow(r, (tag, body)=> [tag, [["C", S.plan], ["F", S.n], ["G", S.g], ["H", S.h], ["I", S.i], ["J", S.j]].reduce((b, [c, v])=> putValue(b, c + r, v), body)]);
    editRow(r + 1, (tag, body)=> [tag, [["F", Y.n], ["G", Y.g], ["H", Y.h], ["I", Y.i], ["J", Y.j]].reduce((b, [c, v])=> putValue(b, c + (r + 1), v), body)]);
    editRow(r + 2, (tag, body)=> [tag, putValue(body, "F" + (r + 2), Y.work)]);
    editRow(r + 3, (tag, body)=> [tag, putValue(body, "E" + (r + 3), Y.total)]);
    next.set(form.path, xml); next.set("xl/styles.xml", styles);
    // 彙總表的員編、姓名、工時和薪資都是連過來的公式，一樣只換結果
    for(const p of form.others){
      let x = text(p);
      const link = new RegExp("<f>'?" + form.sheet + "'?!(\\w+)</f>"), val = { ["F" + r]: S.n, ["F" + (r + 2)]: Y.work, E3: I.no, F3: I.name }, moved = {};
      x = x.replace(CELL, (all, tag, inner)=>{ const m = link.exec(inner || ""); if(!m || !(m[1] in val)) return all; const v = val[m[1]]; moved[attr(tag, "r")] = v; return all.replace(/<v>[\s\S]*?<\/v>|<v\/>/, ()=> "<v>" + esc(v) + "</v>"); });
      // 下一列是只加一列的合計
      for(const ref in moved) if(typeof moved[ref] === 'number'){ const c = ref.replace(/\d+/g, ''), under = c + (Number(ref.slice(c.length)) + 1); x = x.replace(CELL, (all, tag, inner)=> attr(tag, 'r') === under && /<f/.test(inner || '') ? all.replace(/<v>[\s\S]*?<\/v>/, '<v>' + moved[ref] + '</v>') : all); }
      if(Object.keys(moved).length) next.set(p, x);
    }
    // 用標準模式從最上面打開：分頁預覽一開檔就要先連印表機（使用者指定）。列印設定不動
    for(const f of form.files) if(/^xl\/worksheets\/[^/]+\.xml$/.test(f.name)){
      const x = next.get(f.name) || text(f.name), y = x.replace(/<sheetView\b[^>]*>/g, (tag)=> /\sview="(?:pageBreakPreview|pageLayout)"/.test(tag) ? tag.replace(/\s(?:view|topLeftCell|zoomScale)="[^"]*"/g, "").replace(/\szoomScaleNormal="([^"]*)"/, (all, z)=> ' zoomScale="' + z + '"' + all) : tag);
      if(y !== x) next.set(f.name, y);
    }
    const wb = text("xl/workbook.xml");
    next.set("xl/workbook.xml", /<calcPr/.test(wb) ? wb.replace(/<calcPr([^>]*?)\/>/, (all, a)=> "<calcPr" + a.replace(/\sfullCalcOnLoad="[^"]*"/, "") + ' fullCalcOnLoad="1"/>') : wb.replace("</workbook>", '<calcPr fullCalcOnLoad="1"/></workbook>'));
    return zip(form.files.map((f)=> next.has(f.name) ? { name: f.name, data: enc.encode(next.get(f.name)) } : f));
  }

  return { unzip, zip, readForm, fill, readCells, crc32 };
});
