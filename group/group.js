/* group.js — the group home: pick a group (the same groups as Splitbill),
   then open its Splitbill or one of its trips. Signing in happens on the
   Splitbill page, which sends you back here afterwards. Everything shown
   is written with textContent. */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const $ = (id)=> document.getElementById(id);
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    if(attrs) Object.entries(attrs).forEach(([k, v])=>{
      if(v == null || v === false) return;
      if(k === "text") el.textContent = v; else el.setAttribute(k, v);
    });
    kids.flat().forEach((k)=>{ if(k != null && k !== false) el.append(k); });
    return el;
  }
  const show = (id, on)=>{ $(id).hidden = !on; };
  function done(){ $("app").setAttribute("aria-busy", "false"); show("loading", false); }

  /* theme */
  function setTheme(t){
    document.documentElement.setAttribute("data-theme", t);
    try{ localStorage.setItem("group-theme", t); }catch(e){}
    $("themeBtn").textContent = t === "dark" ? "切換淺色" : "切換深色";
    document.querySelector('meta[name="theme-color"]').content = t === "dark" ? "#0F1115" : "#F5F6F8";
  }
  setTheme(document.documentElement.getAttribute("data-theme") || "light");
  $("themeBtn").addEventListener("click", ()=> setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"));

  $("signinBtn").addEventListener("click", ()=>{
    try{ localStorage.setItem("splitbill-post-login-redirect", "../group/index.html"); }catch(e){}
    location.href = "/splitbill/index.html?stay=1";
  });

  if(!window.supabase){
    done();
    $("loading").hidden = false;
    $("loading").textContent = "連不上伺服器，請檢查網路後重新整理。";
    return;
  }
  const sb = window.supabase.createClient(SB_URL, SB_KEY);

  async function main(){
    const { data: { session } } = await sb.auth.getSession();
    if(!session){ done(); show("signin", true); return; }
    const uid = session.user.id;

    const { data: mine, error } = await sb.from("members")
      .select("group_id, groups(name)").eq("user_id", uid).is("left_at", null);
    if(error) throw error;
    if(!mine || !mine.length){ done(); show("noGroup", true); show("foot", true); return; }

    let { data: active } = await sb.rpc("my_group_id");
    if(!active || !mine.some((m)=> m.group_id === active)){
      active = mine[0].group_id;
      await sb.rpc("switch_active_group", { p_group_id: active });
    }
    renderSwitch(mine, active);
    await renderGroup(active);
    done();
    show("tiles", true); show("foot", true); show("groupSettings", true);
  }

  function renderSwitch(mine, active){
    const box = $("groupSwitch");
    const name = (m)=> (m.groups && m.groups.name) || "未命名群組";
    if(mine.length === 1){
      box.replaceChildren(h("h1", { class: "g-name", text: name(mine[0]) }));
      return;
    }
    const sel = h("select", { "aria-label": "切換群組" },
      mine.map((m)=>{ const o = h("option", { value: m.group_id, text: name(m) }); if(m.group_id === active) o.selected = true; return o; }));
    const label = h("h1", { class: "g-name", text: name(mine.find((m)=> m.group_id === active)) });
    box.replaceChildren(h("label", { class: "g-pick" }, label, h("span", { class: "g-chev", "aria-hidden": "true", text: "▾" }), sel));
    sel.addEventListener("change", async ()=>{
      sel.disabled = true;
      const { error } = await sb.rpc("switch_active_group", { p_group_id: sel.value });
      if(error){ sel.value = active; sel.disabled = false; alert("切換失敗，請稍後再試"); return; }
      active = sel.value;
      label.textContent = sel.options[sel.selectedIndex].textContent;
      $("app").setAttribute("aria-busy", "true");
      await renderGroup(active);
      $("app").setAttribute("aria-busy", "false");
      sel.disabled = false;
    });
  }

  /* a new trip: one empty day per date, a starter packing list; opens on 行程設定 */
  const WEEK = "日一二三四五六";
  function blankTrip(title, start, end){
    const days = [];
    const d = new Date(start + "T00:00:00"), last = new Date(end + "T00:00:00");
    for(; d <= last; d.setDate(d.getDate() + 1)) days.push({ date: (d.getMonth() + 1) + "/" + d.getDate() + "（" + WEEK[d.getDay()] + "）", theme: "待安排", route: "", hotel: "", items: [] });
    const ymd = (x)=> x.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$1年$2月$3日");
    const pending = "還沒訂票，訂好後補進這裡。";
    return {
      days, INFO: {}, COORDS: {}, CONTACTS: [], LODGING: [], WEATHER_CITIES: [],
      FLIGHTS: days.length > 1
        ? [{ date: days[0].date, note: "去程", entries: [], pending }, { date: days[days.length - 1].date, note: "回程", entries: [], pending }]
        : [{ date: days[0].date, note: "航班", entries: [], pending }],
      PACKING: [
        { cat: "證件與金錢", items: ["護照", "信用卡", "當地貨幣現金"] },
        { cat: "交通與通訊", items: ["上網 SIM 卡 / eSIM", "行動電源", "充電線"] },
        { cat: "衣物", items: ["走路鞋", "薄外套"] }
      ],
      TRIP: { title, dests: [], start, end, dateRange: ymd(start) + (end !== start ? "～" + ymd(end) : ""), departISO: start + "T08:00:00+08:00" }
    };
  }
  let activeGroup = null;
  function setupNewTrip(){
    const form = $("newTrip"), btn = $("newTripBtn"), err = $("ntErr");
    const toggle = (on)=>{ form.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if(on) $("ntTitle").focus(); else { form.reset(); err.textContent = ""; } };
    btn.addEventListener("click", ()=> toggle(form.hidden));
    $("ntCancel").addEventListener("click", ()=> toggle(false));
    form.addEventListener("input", ()=>{ err.textContent = ""; });
    $("ntStart").addEventListener("change", ()=>{ if(!$("ntEnd").value || $("ntEnd").value < $("ntStart").value) $("ntEnd").value = $("ntStart").value; });
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const title = $("ntTitle").value.trim(), start = $("ntStart").value, end = $("ntEnd").value;
      if(!title){ err.textContent = "請填行程名稱"; $("ntTitle").focus(); return; }
      if(!start || !end){ err.textContent = "請選出發日和回程日"; return; }
      if(end < start){ err.textContent = "回程日不能比出發日早"; return; }
      if((new Date(end) - new Date(start)) / 86400000 > 59){ err.textContent = "一個行程最多 60 天"; return; }
      $("ntGo").disabled = true; $("ntGo").textContent = "建立中…";
      const { data: slug, error } = await sb.rpc("create_trip", { p_group_id: activeGroup, p_title: title, p_start: start, p_end: end, p_data: blankTrip(title, start, end) });
      $("ntGo").disabled = false; $("ntGo").textContent = "建立";
      if(error || !slug){ err.textContent = /too_many/.test(error && error.message || "") ? "這個群組的行程太多了" : "建立失敗，請稍後再試"; return; }
      try{ sessionStorage.setItem("trip-edit-reopen", "settings"); }catch(x){}
      location.href = "/trip/shared/schedule.html?t=" + encodeURIComponent(slug) + "#day-0";
    });
  }
  setupNewTrip();
  // 登出：跟 Splitbill 的登出按鈕一樣，順便清掉登入時間（90 天的滑動時效用的）
  $("logoutBtn").addEventListener("click", async ()=>{
    $("logoutBtn").disabled = true;
    try{ localStorage.removeItem("sb_login_time"); await sb.auth.signOut(); }catch(e){}
    location.reload();
  });

  async function renderGroup(gid){
    activeGroup = gid;
    const [people, trips] = await Promise.all([
      sb.from("members").select("name, nickname, avatar_url, user_id").eq("group_id", gid).is("left_at", null).is("merged_into", null),
      sb.from("trips").select("slug, title, path, start_date, end_date").eq("group_id", gid)
    ]);
    renderPeople(people.data || []);
    renderTrips(trips.error ? null : (trips.data || []));
  }

  function renderPeople(list){
    const ul = $("people");
    const real = list.filter((p)=> p.user_id);
    const shown = (real.length ? real : list).slice(0, 5);
    const more = (real.length ? real : list).length - shown.length;
    ul.replaceChildren(...shown.map((p)=>{
      const nm = p.nickname || p.name || "?";
      const url = typeof p.avatar_url === "string" && /^https:\/\//.test(p.avatar_url) ? p.avatar_url : "";
      return h("li", { title: nm }, url ? h("img", { src: url, alt: nm, loading: "lazy", referrerpolicy: "no-referrer" }) : h("span", { "aria-label": nm, text: Array.from(nm)[0] }));
    }), ...(more > 0 ? [h("li", { class: "more", text: "+" + more, "aria-label": "還有 " + more + " 人" })] : []));
  }

  const DAY = 86400000;
  function parse(d){ if(!d) return null; const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd); }
  function status(t){
    const s = parse(t.start_date), e = parse(t.end_date) || s;
    if(!s) return { rank: 2, text: "" };
    const now = new Date(); const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if(today < s){ const n = Math.round((s - today) / DAY); return { rank: 1, text: n === 1 ? "明天出發" : "還有 " + n + " 天出發", soon: n <= 30 }; }
    if(today <= e){ return { rank: 0, text: "旅途中 · 第 " + (Math.round((today - s) / DAY) + 1) + " 天", live: true }; }
    return { rank: 3, text: "已結束" };
  }
  function range(t){
    const s = parse(t.start_date), e = parse(t.end_date);
    if(!s) return "";
    const a = s.getFullYear() + "/" + (s.getMonth() + 1) + "/" + s.getDate();
    if(!e || +e === +s) return a;
    return a + "–" + (e.getFullYear() !== s.getFullYear() ? e.getFullYear() + "/" : "") + (e.getMonth() + 1) + "/" + e.getDate();
  }
  function renderTrips(list){
    const ol = $("trips");
    if(list === null){ ol.replaceChildren(h("li", { class: "g-none", text: "讀不到行程，請稍後再試。" })); return; }
    if(!list.length){ ol.replaceChildren(h("li", { class: "g-none", text: "這個群組還沒有旅遊行程。" })); return; }
    const rows = list.map((t)=> ({ t, s: status(t) }))
      .sort((a, b)=> a.s.rank - b.s.rank || (a.s.rank === 3 ? (b.t.start_date || "").localeCompare(a.t.start_date || "") : (a.t.start_date || "").localeCompare(b.t.start_date || "")));
    ol.replaceChildren(...rows.map(({ t, s })=> h("li", {},
      h("a", { class: "g-trip", href: /^\/trip\/([a-z0-9_-]+\/schedule\.html|shared\/schedule\.html\?t=[a-z0-9-]+)$/.test(t.path) ? t.path : "#" },
        h("span", { class: "g-trip-txt" },
          h("b", { text: t.title }),
          h("span", { class: "g-trip-meta" },
            range(t) ? h("span", { text: range(t) }) : null,
            s.text ? h("span", { class: "g-badge" + (s.live ? " live" : s.soon ? " soon" : ""), text: s.text }) : null)),
        h("span", { class: "g-arr", "aria-hidden": "true", text: "›" })))));
  }

  main().catch(()=>{
    done();
    $("loading").hidden = false;
    $("loading").textContent = "讀取失敗，請檢查網路後重新整理。";
  });
})();
