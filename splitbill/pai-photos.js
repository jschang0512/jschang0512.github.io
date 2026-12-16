// ============================================================
// 派派照片（2026-12）：從 paipai.js 拆出來的這一段——
// 跨裝置同步（私人 bucket「pai」）、選照片、裁切、找臉、去背、設定頁「派派的樣子」和配件位置。
// 設定頁直接載入；其他頁由 paipai.js 在要同步時才載入（sbAsset("pai-photos.js")）。
// 要在 shared-ui.js、paipai.js 後面：用到 paipai.js 放在 window.__sbPaiCore 的幾個小工具。
// 對外：window.sbPaiPhotosModule = { mountPhotos, syncPull, syncPush }
// ============================================================
(function(){
  const { store, reduced, has, pick, say, refreshHeader, wardrobeHTML, wardrobeClick } = window.__sbPaiCore || {};
  if(!store) return;

  // ---------- 派派照片跨裝置同步（2026-12） ----------
  // 存在私人的 Storage bucket「pai」、自己的 user id 資料夾裡（只有本人讀得到；v1008–v1010 放在公開的 avatars，第一次同步時搬過來）：
  //   {uid}/pai.json            清單：{ updated, moods: { smile: { f: 檔名, free } } }
  //   {uid}/pai-smile-xxxx.jpg  照片本身；每次換照片都用新檔名，舊的刪掉，快取不會卡到舊圖
  // 本機照樣存一份（畫派派不用等網路）。本機改了先標 dirty，傳上去才拿掉；
  // 刪掉的表情記在 sb-pai-del，傳上去才清。沒登入、沒網路就先放著，下次再傳。
  let syncChain = Promise.resolve();
  const EMPTY_MAN = () => ({ v: 1, updated: 0, moods: {} });
  async function cloud(){
    const sb = window.sb;
    if(!sb || !sb.auth || !sb.storage || !navigator.onLine) return null;
    const { data } = await sb.auth.getSession();
    const u = data && data.session && data.session.user;
    if(!u) return null;
    const c = { uid: u.id, bucket: sb.storage.from("pai"), sb };
    // 舊檔還沒搬完就先不同步：不然新的私人空間是空的，會被當成「別台刪掉了」把這台的照片也刪掉
    return (await moveLegacy(c)) ? c : null;
  }
  // 私人 bucket 沒有公開網址：用登入身分下載
  const notFound = err => { const st = Number(err && (err.statusCode || err.status || (err.originalError && err.originalError.status))); return st === 400 || st === 404 || /not.?found/i.test(String(err && err.message)); };
  // 清單要繞過 Storage 的 CDN：就算 cacheControl 是 0，剛寫完的幾十秒內還是會讀到舊的那份
  async function download(c, name){
    const fresh = name === "pai.json";
    const { data, error } = await c.bucket.download(c.uid + "/" + name, fresh ? { cacheNonce: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) } : undefined, fresh ? { cache: "no-store" } : undefined);
    if(error){ if(notFound(error)) return null; throw error; }
    return data;
  }
  async function readManifest(c){
    const blob = await download(c, "pai.json");
    const seen = seenManifest(c);
    if(!blob) return seen && Date.now() - seen.updated < 120000 ? seen : EMPTY_MAN(); // 還沒有清單（或剛寫完、還讀不到）
    const j = JSON.parse(await blob.text());
    const man = j && j.moods ? j : EMPTY_MAN();
    // 讀到的比這台看過的還舊：是快取裡的舊清單。照它做會把剛切好的「我的照片」切回派派，所以用看過的那份
    if(seen && seen.updated > (man.updated || 0)) return seen;
    keepManifest(c, man);
    return man;
  }
  // 這台看過（讀到或寫出）最新的一份清單
  function seenManifest(c){ const s = store.get("sb-pai-man", null); return s && s.uid === c.uid && s.man && s.man.moods ? s.man : null; }
  function keepManifest(c, man){ store.set("sb-pai-man", { uid: c.uid, man }); }
  // 舊版放在公開的 avatars：複製到私人的 pai，全部複製成功才刪舊的。每個帳號在每台裝置只做一次；
  // 中途失敗就下次再來（複製用 upsert，重來不會出錯）。回傳 true＝搬好了（或本來就沒有舊檔）
  let legacyP = null;
  function moveLegacy(c){
    const key = "sb-pai-moved-" + c.uid;
    if(store.get(key, false)) return Promise.resolve(true);
    if(!legacyP){
      legacyP = (async () => {
        const old = c.sb.storage.from("avatars");
        const { data: list, error } = await old.list(c.uid, { limit: 100, search: "pai" });
        if(error) throw error;
        const files = (list || []).map(o => o.name).filter(n => /^pai(.json|-[a-z]+-[a-z0-9]+.(jpg|png))$/.test(n));
        // 清單最後搬：照片都到了才讓別台看得到新清單
        files.sort((a, b) => (a === "pai.json") - (b === "pai.json"));
        for(const n of files){
          const { data: blob, error: e1 } = await old.download(c.uid + "/" + n);
          if(e1) throw e1;
          const type = n.endsWith(".json") ? "application/json" : n.endsWith(".png") ? "image/png" : "image/jpeg";
          const { error: e2 } = await c.bucket.upload(c.uid + "/" + n, blob, { contentType: type, cacheControl: n.endsWith(".json") ? "0" : "31536000", upsert: true });
          if(e2) throw e2;
        }
        if(files.length){
          const { error: e3 } = await old.remove(files.map(n => c.uid + "/" + n));
          if(e3) console.warn("舊的派派照片沒刪掉（下次再試）：", e3);
          else store.set(key, true);
        } else store.set(key, true);
        return true;
      })().catch(e => { console.warn("派派照片搬到私人空間失敗（下次再試）：", e); return false; }).finally(() => { legacyP = null; });
    }
    return legacyP;
  }
  async function writeManifest(c, man){
    const blob = new Blob([JSON.stringify(man)], { type: "application/json" });
    const { error } = await c.bucket.upload(c.uid + "/pai.json", blob, { contentType: "application/json", cacheControl: "0", upsert: true });
    if(error) throw error;
    keepManifest(c, man);
  }
  const pendingDel = () => store.get("sb-pai-del", []);
  function markDeleted(moods){ store.set("sb-pai-del", Array.from(new Set(pendingDel().concat(moods)))); }
  function photosChanged(){
    refreshHeader();
    document.dispatchEvent(new Event("sb-pai-photos-changed"));
  }
  // 舊版（還沒有每張各自的配件位置時）存的整體位置；有調過才回傳，沒調過是 null。
  // 沒單獨調過的照片在這台是照它畫的，所以上傳時要一起帶上去，別台才會畫在同一個位置
  function legacyFit(){
    const d = typeof sbPaiAccFit === "function" ? sbPaiAccFit() : null;
    return d && (d.x || d.y || d.s !== 1 || d.r) ? { x: d.x, y: d.y, s: d.s, r: d.r || 0 } : null;
  }
  const blobToDataURL = blob => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(blob); });

  async function pushNow(moods){
    await sbPaiPhotosReady(); // 照片還沒從 IndexedDB 讀進來就同步，會以為這台什麼都沒有
    const c = await cloud();
    if(!c) return;
    const man = await readManifest(c);
    const stale = [];
    const del = pendingDel();
    const onDirty = store.get("sb-pai-on-dirty", false);
    let touched = onDirty;
    for(const m of moods){
      const loc = sbPaiPhotos()[m], rem = man.moods[m];
      if(loc && loc.src){
        if(!loc.dirty && rem && rem.f === loc.f){
          if(loc.fitDirty){
            rem.fit = loc.fit;
            touched = true;
            const now = sbPaiPhotos()[m];
            if(now && now.f === loc.f && JSON.stringify(now.fit) === JSON.stringify(loc.fit)) sbPaiSetPhoto(m, Object.assign({}, now, { fitDirty: undefined }));
          }
          continue;
        }
        const f = "pai-" + m + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + (loc.free ? ".png" : ".jpg");
        const blob = await (await fetch(loc.src)).blob();
        const { error } = await c.bucket.upload(c.uid + "/" + f, blob, { contentType: loc.free ? "image/png" : "image/jpeg", cacheControl: "31536000", upsert: false });
        if(error) throw error;
        if(rem && rem.f) stale.push(rem.f);
        const fit = loc.fit || legacyFit() || undefined;
        man.moods[m] = { f, free: !!loc.free, fit };
        // 上傳的時候使用者又換了一張：不要蓋掉，下一輪再傳
        const now = sbPaiPhotos()[m];
        if(now && now.src === loc.src) sbPaiSetPhoto(m, { src: loc.src, free: !!loc.free, f, fit: now.fit || fit, fitDirty: JSON.stringify(now.fit || fit) !== JSON.stringify(fit) || undefined });
        touched = true;
      } else if(del.includes(m)){
        if(rem){ if(rem.f) stale.push(rem.f); delete man.moods[m]; touched = true; }
      }
    }
    if(touched){
      // 「派派／我的照片」只有這台真的按過才寫上去；只是換照片、調位置時沿用雲端的，
      // 不然還沒同步的那台會把別台剛切好的選擇蓋回去
      if(onDirty || typeof man.on !== "boolean") man.on = sbPaiUsePhotos();
      man.updated = Math.max(Date.now(), (man.updated || 0) + 1); // 兩台的時鐘不一樣也要越寫越新
      await writeManifest(c, man);
      store.set("sb-pai-synced", man.updated);
      // 寫的時候使用者又按了一次：這次寫的已經不是最新的，留著 dirty 讓排在後面的那輪再寫
      if(onDirty && sbPaiUsePhotos() === man.on) store.set("sb-pai-on-dirty", false);
      if(!store.get("sb-pai-on-dirty", false) && man.on !== sbPaiUsePhotos()){ setUsePhotos(man.on, true); photosChanged(); }
    }
    store.set("sb-pai-del", pendingDel().filter(m => !moods.includes(m)));
    if(stale.length) c.bucket.remove(stale.map(f => c.uid + "/" + f)).catch(() => {});
  }
  // 切換「派派／我的照片」：fromCloud＝從別台同步來的，不用再傳回去
  function setUsePhotos(on, fromCloud){
    try { localStorage.setItem("sb-pai-use-photos", on ? "1" : "0"); } catch(e){}
    if(!fromCloud) store.set("sb-pai-on-dirty", true);
  }
  function syncPush(moods){
    syncChain = syncChain.then(() => pushNow(moods)).catch(e => console.warn("派派照片同步失敗（下次再試）：", e));
    return syncChain;
  }
  // 從雲端抓：別台換了、刪了的照片跟著改；本機還沒傳上去的就傳上去。一般五分鐘最多看一次
  async function pullNow(){
    await sbPaiPhotosReady();
    const c = await cloud();
    if(!c) return;
    const man = await readManifest(c);
    const del = pendingDel();
    const toPush = [];
    let changed = false;
    for(const m of SB_PIE_MOODS){
      const loc = sbPaiPhotos()[m], rem = man.moods[m];
      if(del.includes(m)){ toPush.push(m); continue; }
      if(loc && (loc.dirty || !loc.f || loc.fitDirty)){ toPush.push(m); continue; }
      if(rem){
        if(loc && loc.f === rem.f){
          // 舊版上傳的照片清單裡沒有位置：這台是照舊的整體位置畫的，補傳上去讓別台一樣
          const old = !rem.fit && !loc.fit && legacyFit();
          if(old){ sbPaiSetPhoto(m, Object.assign({}, loc, { fit: old, fitDirty: true })); toPush.push(m); continue; }
          if(JSON.stringify(loc.fit || null) !== JSON.stringify(rem.fit || null)){ sbPaiSetPhoto(m, Object.assign({}, loc, { fit: rem.fit })); changed = true; }
          continue;
        }
        const blob = await download(c, rem.f).catch(() => null);
        if(!blob) continue;
        const src = await blobToDataURL(blob);
        if(sbPaiSetPhoto(m, { src, free: !!rem.free, f: rem.f, fit: rem.fit })) changed = true;
      } else if(loc){
        sbPaiSetPhoto(m, null); // 別台刪掉了
        changed = true;
      }
    }
    // 「派派／我的照片」也跟著帳號走（本機剛切換、還沒傳上去的就以本機為準）
    if(!store.get("sb-pai-on-dirty", false) && typeof man.on === "boolean" && man.on !== sbPaiUsePhotos()){
      setUsePhotos(man.on, true);
      changed = true;
    }
    store.set("sb-pai-synced", man.updated || 0);
    if(changed) photosChanged();
    if(toPush.length || store.get("sb-pai-on-dirty", false)) await pushNow(toPush);
  }
  function syncPull(force){
    if(!force && Date.now() - store.get("sb-pai-sync-at", 0) < 5 * 60 * 1000) return syncChain;
    store.set("sb-pai-sync-at", Date.now());
    syncChain = syncChain.then(pullNow).catch(e => console.warn("派派照片同步失敗（下次再試）：", e));
    return syncChain;
  }

  // ---------- 設定頁：每種表情換成自己的照片（只存在這台裝置） ----------
  // 有透明背景的圖（貼圖、去背照）不裁圓，其他照片裁成正方形、畫的時候裁成派的圓。
  const PHOTO_PX = 192;
  function loadImage(file){
    return new Promise((ok, bad) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => ok(img); // 裁切視窗還要用這個網址，用完才收
      img.onerror = () => { URL.revokeObjectURL(url); bad(new Error("image")); };
      img.src = url;
    });
  }
  async function photoFromFile(file){
    const img = await loadImage(file);
    try { return await photoFromImage(img); } finally { URL.revokeObjectURL(img.src); }
  }
  async function photoFromImage(img){
    const w = img.naturalWidth, h = img.naturalHeight;
    if(!w || !h) throw new Error("image");
    // 先看四個角是不是透明的
    const probe = document.createElement("canvas");
    probe.width = probe.height = 24;
    const pc = probe.getContext("2d");
    pc.drawImage(img, 0, 0, 24, 24);
    const px = pc.getImageData(0, 0, 24, 24).data;
    const alphaAt = (x, y) => px[(y * 24 + x) * 4 + 3];
    const free = [[0, 0], [23, 0], [0, 23], [23, 23]].some(([x, y]) => alphaAt(x, y) < 245);
    const c = document.createElement("canvas");
    c.width = c.height = PHOTO_PX;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    // 每張都進裁切視窗。已經去背的圖（四角透明）一開始整張放進框裡、可以縮得比框小，存成透明 PNG
    const side = free ? Math.max(w, h) : Math.min(w, h);
    const pick = await cropDialog(img, { cx: w / 2, cy: h / 2, side }, { transparent: free });
    if(!pick || pick === "retake") return pick;
    if(pick.cutout) return pick.cutout;
    const failed = !!pick.cutFailed;
    const k = PHOTO_PX / pick.side;
    ctx.drawImage(img, -(pick.cx - pick.side / 2) * k, -(pick.cy - pick.side / 2) * k, w * k, h * k);
    return free ? { src: c.toDataURL("image/png"), free: true } : { src: c.toDataURL("image/jpeg", 0.85), cutFailed: failed || undefined };
  }

  // ---------- 找臉：MediaPipe 臉部偵測，在手機上跑、照片不會傳出去 ----------
  // 第一次選照片時才下載（壓縮後約 3.6 MB，之後瀏覽器會快取）。載不到、找不到就回傳 null。
  const MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
  const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
  let faceDetP = null;
  function faceDetector(){
    if(!faceDetP){
      faceDetP = (async () => {
        const vision = await import(MP_BASE + "/vision_bundle.mjs");
        const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        return vision.FaceDetector.createFromOptions(files, {
          baseOptions: { modelAssetPath: MP_MODEL, delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: 0.5
        });
      })();
      faceDetP.catch(() => { faceDetP = null; });
    }
    return faceDetP;
  }
  // 回傳建議的正方形 { cx, cy, side }（原圖像素）：最大那張臉往外放大，頭髮、下巴都進來
  async function findFace(img){
    const w = img.naturalWidth, h = img.naturalHeight;
    const det = await Promise.race([faceDetector(), new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), 25000))]);
    // 大照片先縮到 1024，偵測比較快
    const s = Math.min(1, 1024 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const faces = (det.detect(c).detections || []).map(d => d.boundingBox).filter(Boolean);
    if(!faces.length) return null;
    const b = faces.sort((x, y) => y.width * y.height - x.width * x.height)[0];
    const bw = b.width / s, bh = b.height / s;
    return { cx: (b.originX + b.width / 2) / s, cy: (b.originY + b.height / 2) / s - bh * 0.12, side: Math.max(bw, bh) * 1.7,
      box: { x: b.originX / s, y: b.originY / s, w: bw, h: bh } };
  }

  // ---------- 去背：只留頭（2026-12）----------
  // 用 MediaPipe 的人像分割（selfie_segmenter，約 250 KB）找出人，再從下巴以下慢慢淡掉，只剩頭和頭髮。
  // 更細的「頭髮／臉／衣服」分割模型要 16 MB，手機上太重，所以用下巴位置切。
  const SEG_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
  let segP = null;
  function segmenter(){
    if(!segP){
      segP = (async () => {
        const vision = await import(MP_BASE + "/vision_bundle.mjs");
        const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        return vision.ImageSegmenter.createFromOptions(files, {
          baseOptions: { modelAssetPath: SEG_MODEL, delegate: "CPU" }, runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false
        });
      })();
      segP.catch(() => { segP = null; });
    }
    return segP;
  }
  // pick：{ cx, cy, side, box }（原圖像素，box＝找到的臉）。成功回傳 { src: 透明背景 PNG, free: true }，做不到回傳 null
  async function cutoutHead(img, pick){
    const N = 256;
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, pick.cx - pick.side / 2, pick.cy - pick.side / 2, pick.side, pick.side, 0, 0, N, N);
    const seg = await Promise.race([segmenter(), new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), 25000))]);
    const res = seg.segment(c);
    const masks = (res && res.confidenceMasks) || [];
    if(!masks.length) return null;
    const m = masks[masks.length - 1].getAsFloat32Array();
    masks.forEach(x => { try { x.close(); } catch(e){} });
    if(m.length !== N * N) return null;
    // 有的模型「人」是 1、有的是 0：中間（臉）跟四個角比一比就知道
    const patch = (x0, y0) => { let s = 0; for(let y = y0; y < y0 + 8; y++) for(let x = x0; x < x0 + 8; x++) s += m[y * N + x]; return s / 64; };
    const mid = patch(N / 2 - 4, N / 2 - 4), edge = (patch(0, 0) + patch(N - 8, 0)) / 2;
    const inv = mid < edge;
    // 下巴：臉框底下一點開始淡掉，淡到全透明
    const k = N / pick.side, top = pick.cy - pick.side / 2;
    const chin = pick.box ? (pick.box.y + pick.box.h * 0.9 - top) * k : null;
    const fade = N * 0.06;
    const id = ctx.getImageData(0, 0, N, N), px = id.data;
    let kept = 0;
    for(let y = 0; y < N; y++){
      const g = chin == null ? 1 : Math.min(1, Math.max(0, 1 - (y - chin) / fade));
      for(let x = 0; x < N; x++){
        let p = m[y * N + x];
        if(inv) p = 1 - p;
        const t2 = Math.min(1, Math.max(0, (p - 0.3) / 0.4));
        const a = t2 * t2 * (3 - 2 * t2) * g;
        px[(y * N + x) * 4 + 3] = Math.round(a * 255);
        kept += a;
      }
    }
    if(kept < N * N * 0.04) return null; // 幾乎什麼都沒留：當作失敗，用一般照片
    ctx.putImageData(id, 0, 0);
    const out = document.createElement("canvas");
    out.width = out.height = PHOTO_PX;
    const o = out.getContext("2d");
    o.imageSmoothingQuality = "high";
    o.drawImage(c, 0, 0, PHOTO_PX, PHOTO_PX);
    return { src: out.toDataURL("image/png"), free: true, cut: true };
  }

  // ---------- 卡通、寵物去背：MediaPipe 的 magic touch（點一下就分出那個東西，約 6 MB）----------
  // 沒找到人臉時用：使用者已經把頭擺在圓框中間，就拿正中間當作要留下來的東西。只有需要時才下載
  const OBJ_MODEL = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/latest/magic_touch.tflite";
  let objP = null;
  function objSegmenter(){
    if(!objP){
      objP = (async () => {
        const vision = await import(MP_BASE + "/vision_bundle.mjs");
        const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        return vision.InteractiveSegmenterLegacy.createFromOptions(files, {
          baseOptions: { modelAssetPath: OBJ_MODEL, delegate: "CPU" }, outputCategoryMask: false, outputConfidenceMasks: true
        });
      })();
      objP.catch(() => { objP = null; });
    }
    return objP;
  }
  async function cutoutObject(img, pick){
    const N = 256;
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    const k0 = N / pick.side;
    ctx.drawImage(img, -(pick.cx - pick.side / 2) * k0, -(pick.cy - pick.side / 2) * k0, img.naturalWidth * k0, img.naturalHeight * k0);
    const seg = await Promise.race([objSegmenter(), new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), 40000))]);
    const res = seg.segment(c, { keypoint: { x: 0.5, y: 0.5 } });
    const masks = (res && res.confidenceMasks) || [];
    if(!masks.length) return null;
    const mk = masks[masks.length - 1], mw = mk.width, mh = mk.height, m = mk.getAsFloat32Array();
    masks.forEach(x => { try { x.close(); } catch(e){} });
    const id = ctx.getImageData(0, 0, N, N), px = id.data;
    let kept = 0;
    for(let y = 0; y < N; y++){
      const row = Math.min(mh - 1, Math.floor(y * mh / N)) * mw;
      for(let x = 0; x < N; x++){
        const p = m[row + Math.min(mw - 1, Math.floor(x * mw / N))];
        const t2 = Math.min(1, Math.max(0, (p - 0.3) / 0.4));
        const a = t2 * t2 * (3 - 2 * t2) * (px[(y * N + x) * 4 + 3] / 255);
        px[(y * N + x) * 4 + 3] = Math.round(a * 255);
        kept += a;
      }
    }
    // 幾乎什麼都沒留、或幾乎整張都留（等於沒去背）都算失敗
    if(kept < N * N * 0.04 || kept > N * N * 0.96) return null;
    ctx.putImageData(id, 0, 0);
    const out = document.createElement("canvas");
    out.width = out.height = PHOTO_PX;
    const o = out.getContext("2d");
    o.imageSmoothingQuality = "high";
    o.drawImage(c, 0, 0, PHOTO_PX, PHOTO_PX);
    return { src: out.toDataURL("image/png"), free: true, cut: true };
  }


  // ---------- 裁切視窗：先放整張照片，找到臉就自動對準，使用者可以再拖曳、縮放 ----------
  // 回傳 { cx, cy, side }、"retake"（重新選）或 null（關掉）
  function cropDialog(img, start, opts){
    const clear = !!(opts && opts.transparent);
    const W = img.naturalWidth, H = img.naturalHeight, maxSide = clear ? Math.max(W, H) : Math.min(W, H);
    let modal = document.getElementById("paiCropModal");
    if(!modal){
      modal = document.createElement("div");
      modal.className = "calc-modal";
      modal.id = "paiCropModal";
      modal.innerHTML = '<div class="calc-card card avatar-crop-modal-card" role="dialog" aria-modal="true" aria-labelledby="paiCropTitle">'
        + '<div class="avatar-modal-header"><div class="avatar-modal-title" id="paiCropTitle"></div><button type="button" class="calc-close" data-act="close">✕</button></div>'
        + '<div class="avatar-crop-stage"><img class="avatar-crop-img" draggable="false" alt=""><div class="avatar-crop-frame"></div></div>'
        + '<p class="avatar-crop-hint" aria-live="polite"></p>'
        + '<input type="range" class="avatar-crop-zoom-slider" min="100" max="800" value="100">'
        + '<label class="sb-pai-crop-cut"><input type="checkbox"><span></span></label>'
        + '<div class="avatar-crop-actions"><button type="button" class="btn secondary small" data-act="retake"></button><button type="button" class="btn small" data-act="ok"></button></div></div>';
      document.body.appendChild(modal);
    }
    const stage = modal.querySelector(".avatar-crop-stage");
    const im = modal.querySelector(".avatar-crop-img");
    const hint = modal.querySelector(".avatar-crop-hint");
    const zoom = modal.querySelector(".avatar-crop-zoom-slider");
    modal.querySelector("#paiCropTitle").textContent = t("pai.cropTitle");
    modal.querySelector('[data-act="retake"]').textContent = t("settings.retake");
    modal.querySelector('[data-act="ok"]').textContent = t("common.confirmCropping");
    hint.textContent = t("pai.cropFinding");
    const cutBox = modal.querySelector(".sb-pai-crop-cut input");
    modal.querySelector(".sb-pai-crop-cut span").textContent = t("pai.cropCutout");
    cutBox.checked = store.get("sb-pai-cutout", true);
    modal.querySelector(".sb-pai-crop-cut").hidden = clear; // 本來就去背了
    stage.classList.toggle("is-clear", clear);
    const okBtn = modal.querySelector('[data-act="ok"]');
    okBtn.disabled = false;
    let faceBox = null;
    let st = Object.assign({}, start), touched = false, ended = false;
    const clamp = () => {
      st.side = Math.min(maxSide, Math.max(maxSide / 8, st.side));
      // 框比圖小：框不能跑出圖；框比圖大（去背圖縮小）：圖不能跑出框
      const lim = (c, len) => { const a = st.side / 2, b = len - st.side / 2; return Math.min(Math.max(a, b), Math.max(Math.min(a, b), c)); };
      st.cx = lim(st.cx, W);
      st.cy = lim(st.cy, H);
    };
    const draw = () => {
      clamp();
      const size = stage.getBoundingClientRect().width || 240;
      const k = size / st.side;
      im.style.width = W * k + "px";
      im.style.height = H * k + "px";
      im.style.transform = "translate(-50%, -50%) translate(" + (W / 2 - st.cx) * k + "px, " + (H / 2 - st.cy) * k + "px)";
      zoom.value = String(Math.round(maxSide / st.side * 100));
    };
    im.src = img.src;
    modal.classList.add("show");
    draw();
    findFace(img).then(face => {
      if(ended) return;
      if(!face){ hint.textContent = t("pai.cropNoFace"); return; }
      hint.textContent = t("pai.cropFound");
      if(touched) return; // 使用者已經自己調了，就不要搶
      im.style.transition = reduced() ? "" : "transform .35s cubic-bezier(.16,1,.3,1), width .35s cubic-bezier(.16,1,.3,1), height .35s cubic-bezier(.16,1,.3,1)";
      faceBox = face.box;
      st = { cx: face.cx, cy: face.cy, side: face.side }; draw();
      setTimeout(() => { im.style.transition = ""; }, 400);
    }).catch(() => { if(!ended) hint.textContent = t("pai.cropNoFace"); });

    return new Promise(done => {
      let drag = null;
      const onDown = e => { touched = true; drag = { x: e.clientX, y: e.clientY, cx: st.cx, cy: st.cy }; stage.classList.add("dragging"); stage.setPointerCapture(e.pointerId); };
      const onMove = e => {
        if(!drag) return;
        const k = (stage.getBoundingClientRect().width || 240) / st.side;
        st.cx = drag.cx - (e.clientX - drag.x) / k;
        st.cy = drag.cy - (e.clientY - drag.y) / k;
        draw();
      };
      const onUp = () => { drag = null; stage.classList.remove("dragging"); };
      const setZoom = z => { touched = true; st.side = maxSide / (z / 100); draw(); };
      const onZoom = () => setZoom(Number(zoom.value));
      const onWheel = e => { e.preventDefault(); setZoom(Math.min(800, Math.max(100, Number(zoom.value) - Math.sign(e.deltaY) * 20))); };
      const onClick = e => {
        const act = e.target.closest("[data-act]");
        if(act && act.dataset.act === "ok") confirm();
        else if(act) finish(act.dataset.act === "retake" ? "retake" : null);
        else if(e.target === modal) finish(null);
      };
      const onKey = e => { if(e.key === "Escape") finish(null); };
      // 確定：要去背的話在這裡先做好（按鈕顯示處理中），做不到就用一般裁切
      async function confirm(){
        const sel = Object.assign({}, st, { box: faceBox });
        store.set("sb-pai-cutout", cutBox.checked);
        if(clear || !cutBox.checked) return finish(sel);
        okBtn.disabled = true;
        okBtn.textContent = t("common.processing");
        let cut = null;
        // 有人臉：用人像分割、下巴以下切掉；沒有人臉（卡通、寵物）或人像分割失敗：改用 magic touch
        if(faceBox){ try { cut = await cutoutHead(img, sel); } catch(err){ console.warn("人像去背失敗：", err); } }
        if(!cut){
          if(!objP) hint.textContent = t("pai.cutoutDownloading");
          try { cut = await cutoutObject(img, sel); } catch(err){ console.warn("去背失敗，改用一般照片：", err); }
        }
        okBtn.disabled = false;
        okBtn.textContent = t("common.confirmCropping");
        finish(Object.assign(sel, { cutout: cut, cutFailed: !cut }));
      }
      function finish(v){
        ended = true;
        modal.classList.remove("show");
        stage.removeEventListener("pointerdown", onDown); stage.removeEventListener("pointermove", onMove);
        stage.removeEventListener("pointerup", onUp); stage.removeEventListener("pointercancel", onUp);
        stage.removeEventListener("wheel", onWheel); zoom.removeEventListener("input", onZoom);
        modal.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey);
        done(v);
      }
      stage.addEventListener("pointerdown", onDown); stage.addEventListener("pointermove", onMove);
      stage.addEventListener("pointerup", onUp); stage.addEventListener("pointercancel", onUp);
      stage.addEventListener("wheel", onWheel, { passive: false }); zoom.addEventListener("input", onZoom);
      modal.addEventListener("click", onClick); document.addEventListener("keydown", onKey);
      setTimeout(() => modal.querySelector('[data-act="ok"]').focus(), 50);
    });
  }
  function mountPhotos(after){
    if(document.getElementById("paiPhotos") || typeof sbPaiSetPhoto !== "function") return;
    // 一列「派派的樣子」切換按鈕；選「我的照片」時下面才出現 14 個表情的照片格子
    const row = document.createElement("div");
    row.className = "sbs-row sbs-row-seg sb-pai-look";
    row.id = "paiPhotos";
    row.innerHTML = '<span class="sbs-ico sb-nag-setting-icon sb-pai-look-icon" aria-hidden="true"></span>'
      + '<div class="sbs-body"><span class="sbs-title"></span><p class="sbs-hint"></p></div>'
      + '<div class="sbs-ctl"><div class="sb-seg" role="radiogroup">'
      + '<button type="button" role="radio" data-look="pie"></button><button type="button" role="radio" data-look="photo"></button></div></div>';
    const panel = document.createElement("div");
    panel.className = "sbs-row sb-pai-photo-panel";
    after.after(row);
    row.after(panel);
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.hidden = true;
    let target = "";
    const render = () => {
      const on = sbPaiUsePhotos();
      const mine = sbPaiPhotos();
      const n = SB_PIE_MOODS.filter(m => mine[m]).length;
      const seg = row.querySelector(".sb-seg");
      seg.setAttribute("aria-label", t("pai.lookTitle"));
      row.querySelector(".sbs-title").textContent = t("pai.lookTitle");
      row.querySelector(".sbs-hint").textContent = !on ? t("pai.lookHintPie") : n ? t("pai.photoHintSome", { n }) : t("pai.photoHint");
      row.querySelector(".sb-pai-look-icon").innerHTML = sbPieMascotSVG(0, "smile", true, { outfit: "none" });
      seg.querySelectorAll("[data-look]").forEach(b => {
        const sel = (b.dataset.look === "photo") === on;
        b.textContent = t(b.dataset.look === "photo" ? "pai.lookPhoto" : "pai.lookPie");
        b.classList.toggle("is-on", sel);
        b.setAttribute("aria-checked", String(sel));
      });
      panel.hidden = !on;
      if(!on){ panel.innerHTML = ""; return; }
      // 微笑是主要那張：放大擺最前面；其他表情是選填，沒放就用微笑那張加表情符號
      const cell = m => {
        const name = t("pai.mood." + m);
        return '<li' + (mine[m] ? ' class="has-photo"' : '') + '><button type="button" class="sb-pai-photo-pick" data-mood="' + m + '" aria-label="' + escapeHtml(t("pai.photoPick", { mood: name })) + '">'
          + sbPieMascotSVG(m === "dead" ? 4 : m === "sob" ? 3 : 0, m, true, { outfit: "none" }) + '</button>'
          + '<span class="sb-pai-photo-name">' + (SB_PAI_MOOD_EMOJI[m] || "") + " " + escapeHtml(name) + '</span>'
          + (mine[m] ? '<button type="button" class="sb-pai-photo-del" data-mood="' + m + '" aria-label="' + escapeHtml(t("pai.photoRemove", { mood: name })) + '">✕</button>' : '')
          + '</li>';
      };
      const main = mine.smile;
      panel.innerHTML = '<div class="sb-pai-photo-main' + (main ? " has-photo" : "") + '">'
          + '<button type="button" class="sb-pai-photo-pick sb-pai-photo-main-pick" data-mood="smile" aria-label="' + escapeHtml(t("pai.photoPick", { mood: t("pai.mood.smile") })) + '">'
          + sbPieMascotSVG(0, "smile", true, { weather: true }) + '</button>'
          + '<div class="sb-pai-photo-main-body"><span class="sb-pai-photo-main-title">' + escapeHtml(t("pai.photoMainTitle")) + '</span>'
          + '<span class="sb-pai-photo-main-hint">' + escapeHtml(t("pai.photoMainHint")) + '</span>'
          + '<span class="sb-pai-photo-main-acts"><button type="button" class="sbs-btn sb-pai-photo-main-change" data-mood="smile">' + escapeHtml(t(main ? "pai.photoChange" : "pai.photoChoose")) + '</button>'
          + (main ? '<button type="button" class="sbs-btn sbs-btn-quiet sb-pai-photo-main-del" data-mood="smile">' + escapeHtml(t("pai.photoRemoveShort")) + '</button>' : "") + '</span></div></div>'
        + '<p class="sb-pai-photo-sub">' + escapeHtml(t("pai.photoOthers")) + '</p>'
        + '<ul class="sb-pai-dex-grid sb-pai-photo-grid">' + SB_PIE_MOODS.filter(m => m !== "smile").map(cell).join("") + '</ul>'
        + '<div class="sb-pai-photo-wd">' + wardrobeHTML(sbPaiSeenCount()) + '<p class="sb-pai-photo-wd-note">' + escapeHtml(t("pai.wardrobeNote")) + '</p></div>'
        + (n ? fitHTML() : "")
        + (n ? '<div class="sb-pai-photo-foot"><button type="button" class="sb-pai-photo-clear">' + escapeHtml(t("pai.photoClear")) + '</button></div>' : '');
      panel.appendChild(input);
    };
    const changed = () => { render(); refreshHeader(); };
    const note = msg => (typeof window.sbAlert === "function" ? window.sbAlert(msg) : window.alert(msg));
    row.addEventListener("click", e => {
      const b = e.target.closest("[data-look]");
      if(!b) return;
      const on = b.dataset.look === "photo";
      if(on === sbPaiUsePhotos()) return;
      setUsePhotos(on);
      changed();
      syncPush([]);
      if(on) syncPull(true);
    });
    // ---- 調整配件位置：在大圖上拖曳配件、滑桿調大小；放開才存（也跟著帳號同步）----
    const clampFit = f => ({ x: Math.max(-20, Math.min(20, f.x)), y: Math.max(-20, Math.min(20, f.y)), s: Math.max(0.6, Math.min(1.6, f.s)), r: Math.max(-45, Math.min(45, f.r || 0)) });
    const fitOutfit = () => sbPaiOutfit() || "bow"; // 沒穿衣服時拿蝴蝶結來對位置
    // 每張照片各自調：要調哪一張（有自己照片的表情，微笑排第一）
    let fitMood = "smile";
    const fitMoods = () => SB_PIE_MOODS.filter(m => sbPaiPhotos()[m]);
    const fitTarget = () => { const list = fitMoods(); if(!list.includes(fitMood)) fitMood = list[0] || "smile"; return fitMood; };
    const curFit = () => { const e = sbPaiPhotos()[fitTarget()]; const f = e && e.fit; return f && isFinite(f.x) ? { x: f.x, y: f.y, s: f.s, r: f.r || 0 } : sbPaiAccFit(); };
    const fitSVG = f => sbPieMascotSVG(0, fitTarget(), true, { outfit: fitOutfit(), fit: f });
    function fitHTML(){
      const f = curFit(), list = fitMoods();
      return '<div class="sb-pai-fit"><p class="sb-pai-wd-title">' + escapeHtml(t("pai.fitTitle")) + '</p>'
        + '<p class="sb-pai-photo-wd-note">' + escapeHtml(t("pai.fitHint")) + '</p>'
        + (list.length > 1 ? '<div class="sb-pai-fit-pick" role="radiogroup" aria-label="' + escapeHtml(t("pai.fitWhich")) + '">' + list.map(m =>
            '<button type="button" role="radio" class="sb-pai-fit-chip' + (m === fitMood ? " is-on" : "") + '" data-fitmood="' + m + '" aria-checked="' + (m === fitMood) + '">'
            + (SB_PAI_MOOD_EMOJI[m] || "") + " " + escapeHtml(t("pai.mood." + m)) + '</button>').join("") + '</div>' : "")
        + '<div class="sb-pai-fit-row"><div class="sb-pai-fit-stage" tabindex="0" role="application" aria-label="' + escapeHtml(t("pai.fitTitle")) + '">' + fitSVG(f) + '</div>'
        + '<div class="sb-pai-fit-ctl"><label class="sb-pai-fit-size"><span>' + escapeHtml(t("pai.fitSize")) + '</span>'
        + '<input type="range" min="60" max="160" step="2" value="' + Math.round(f.s * 100) + '"></label>'
        + '<label class="sb-pai-fit-size sb-pai-fit-rot"><span>' + escapeHtml(t("pai.fitAngle")) + ' <output>' + Math.round(f.r) + '°</output></span>'
        + '<input type="range" min="-45" max="45" step="1" value="' + Math.round(f.r) + '"></label>'
        + '<button type="button" class="sbs-btn sbs-btn-quiet sb-pai-fit-reset">' + escapeHtml(t("pai.fitReset")) + '</button></div></div></div>';
    }
    function saveFit(f){
      f = clampFit(f);
      const m = fitTarget(), entry = sbPaiPhotos()[m];
      if(!entry) return;
      sbPaiSetPhoto(m, Object.assign({}, entry, { fit: { x: +f.x.toFixed(2), y: +f.y.toFixed(2), s: +f.s.toFixed(2), r: Math.round(f.r) }, fitDirty: true }));
      render();
      refreshHeader();
      syncPush([m]);
    }
    let fitDrag = null, fitLive = null;
    const fitStage = () => panel.querySelector(".sb-pai-fit-stage");
    const showFit = f => { fitLive = clampFit(f); const st = fitStage(); if(st) st.innerHTML = fitSVG(fitLive); };
    panel.addEventListener("pointerdown", e => {
      const st = e.target.closest(".sb-pai-fit-stage");
      if(!st) return;
      e.preventDefault();
      st.setPointerCapture(e.pointerId);
      fitDrag = { x: e.clientX, y: e.clientY, f: curFit(), k: 64 / (st.getBoundingClientRect().width || 160) };
      st.classList.add("is-dragging");
    });
    panel.addEventListener("pointermove", e => {
      if(!fitDrag) return;
      showFit({ x: fitDrag.f.x + (e.clientX - fitDrag.x) * fitDrag.k, y: fitDrag.f.y + (e.clientY - fitDrag.y) * fitDrag.k, s: fitDrag.f.s, r: fitDrag.f.r });
    });
    const endFit = () => { if(!fitDrag) return; fitDrag = null; if(fitLive) saveFit(fitLive); fitLive = null; };
    panel.addEventListener("pointerup", endFit);
    panel.addEventListener("pointercancel", endFit);
    panel.addEventListener("keydown", e => {
      if(!e.target.closest(".sb-pai-fit-stage")) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if(!d) return;
      e.preventDefault();
      const f = curFit();
      saveFit({ x: f.x + d[0], y: f.y + d[1], s: f.s, r: f.r });
      const st = fitStage(); if(st) st.focus();
    });
    const sliderFit = el => {
      const f = curFit(), v = Number(el.value);
      if(el.closest(".sb-pai-fit-rot")){
        const out = el.closest(".sb-pai-fit-rot").querySelector("output");
        if(out) out.textContent = v + "°";
        return { x: f.x, y: f.y, s: f.s, r: v };
      }
      return { x: f.x, y: f.y, s: v / 100, r: f.r };
    };
    panel.addEventListener("input", e => { if(e.target.closest(".sb-pai-fit-size")) showFit(sliderFit(e.target)); });
    panel.addEventListener("change", e => { if(e.target.closest(".sb-pai-fit-size")) saveFit(sliderFit(e.target)); });
    panel.addEventListener("click", e => {
      if(e.target.closest(".sb-pai-fit-reset")) saveFit({ x: 0, y: 0, s: 1, r: 0 });
      const chip = e.target.closest(".sb-pai-fit-chip");
      if(chip){ fitMood = chip.dataset.fitmood; render(); const c = panel.querySelector('.sb-pai-fit-chip[data-fitmood="' + fitMood + '"]'); if(c) c.focus(); }
    });
    panel.addEventListener("click", wardrobeClick);
    document.addEventListener("sb-pai-outfit-changed", render);
    panel.addEventListener("click", async e => {
      const pick = e.target.closest(".sb-pai-photo-pick, .sb-pai-photo-main-change");
      const del = e.target.closest(".sb-pai-photo-del, .sb-pai-photo-main-del");
      const clear = e.target.closest(".sb-pai-photo-clear");
      if(pick){ target = pick.dataset.mood; input.value = ""; input.click(); }
      else if(del){ const m = del.dataset.mood; sbPaiSetPhoto(m, null); markDeleted([m]); changed(); syncPush([m]); }
      else if(clear){
        const msg = t("pai.photoClearConfirm");
        if(!(typeof window.sbConfirm === "function" ? await window.sbConfirm(msg) : window.confirm(msg))) return;
        SB_PIE_MOODS.forEach(m => sbPaiSetPhoto(m, null));
        markDeleted(SB_PIE_MOODS);
        setUsePhotos(false);
        syncPush(SB_PIE_MOODS);
        changed();
        say(t("pai.photoBack"), { mood: "joy" });
      }
    });
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if(!file || !target) return;
      try {
        const photo = await photoFromFile(file);
        const cutFailed = !!(photo && photo.cutFailed);
        if(photo && photo.cutFailed) delete photo.cutFailed;
        if(photo === "retake"){ input.value = ""; input.click(); return; }
        if(!photo) return;
        if(!sbPaiSetPhoto(target, Object.assign(photo, { dirty: true }))){ note(t("pai.photoFull")); return; }
        changed();
        store.set("sb-pai-del", pendingDel().filter(m => m !== target));
        syncPush([target]);
        if(cutFailed) say(t("pai.cutoutFailed"), { mood: "cry", hold: 6000 });
        else say(t("pai.photoSaved", { mood: t("pai.mood." + target) }), { mood: target });
      } catch(err){ note(t("pai.photoBad")); }
    });
    render();
    document.addEventListener("splitbill-lang-changed", render);
    document.addEventListener("sb-pai-photos-changed", render);
    document.addEventListener("sb-pai-photos-save-failed", () => note(t("pai.photoFull")));
    syncPull(true);
  }

  window.sbPaiPhotosModule = { mountPhotos, syncPull, syncPush };
})();
