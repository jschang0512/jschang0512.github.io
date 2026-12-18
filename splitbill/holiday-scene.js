// 節日場景（繪本風）：只有節日期間才由 holiday.js 載入。
// 畫法像手繪繪本：淡淡的水彩天空加紙紋，色塊先塗，再用抖動的墨線描一次邊，
// 線和色塊稍微錯開，像印刷套色沒對準。角色都圓圓的、有小臉和腮紅。
// 左右插畫分開貼齊兩側，避開中間的標題；手機只留右邊。
(function holidayScene(){
  const GOLD = "#F2C14E", CREAM = "#FFF8EC", BLUSH = "#F4A3A0";

  // 描邊：把同一組形狀再畫一次，只留線，交給 .bk-line 上墨線和抖動
  const ink = (s, w) => s + `<g class="bk-line"${w ? ` style="stroke-width:${w}px"` : ""}>${s.replace(/\sfill="(?!none)[^"]*"/g, ' fill="none"').replace(/\s(?:fill-)?opacity="[^"]*"/g, "")}</g>`;
  // 單獨的墨線（線條、嘴巴、繩子）；color 給了就換成彩色蠟筆線
  const mark = (d, color, w) => `<path class="bk-mark" d="${d}"${color || w ? ` style="${color ? `stroke:${color};` : ""}${w ? `stroke-width:${w}px` : ""}"` : ""}/>`;
  const face = (x, y, s, mood) => `<g transform="translate(${x} ${y}) scale(${s || 1})">
      ${mood === "sleep" ? mark("M-9 0q3 3 6 0M3 0q3 3 6 0") : `<circle class="bk-dot" cx="-6" cy="0" r="2"/><circle class="bk-dot" cx="6" cy="0" r="2"/>`}
      ${mark("M-3 5q3 3 6 0")}
      <ellipse cx="-11" cy="5" rx="3.6" ry="2.2" fill="${BLUSH}" opacity=".75"/><ellipse cx="11" cy="5" rx="3.6" ry="2.2" fill="${BLUSH}" opacity=".75"/>
    </g>`;
  const star = (x, y, r, fill) => {
    let d = "";
    for(let i = 0; i < 10; i++){
      const a = (i * 36 - 90) * Math.PI / 180, rr = i % 2 ? r * .48 : r;
      d += (i ? "L" : "M") + (x + Math.cos(a) * rr).toFixed(1) + " " + (y + Math.sin(a) * rr).toFixed(1);
    }
    return ink(`<path d="${d}Z" fill="${fill}"/>`, 1.8);
  };
  const sway = (x, delay, body, soft) => `<g class="sb-sway${soft ? " is-soft" : ""}" style="transform-origin:${x}px 0;animation-delay:${delay}s">${body}</g>`;
  const bob = (delay, body) => `<g class="sb-bob" style="animation-delay:${delay}s">${body}</g>`;

  // ---------- 角色與道具 ----------
  function tree(x, base, h, fill, light){
    let out = ink(`<rect x="${x - h * .05}" y="${base - h * .14}" width="${h * .1}" height="${h * .14}" rx="2" fill="#9A6B4F"/>`);
    for(let k = 2; k >= 0; k--){
      const top = base - h + k * h * .24, bottom = top + h * .44 - (k === 2 ? h * .1 : 0), w = h * (.17 + .1 * k);
      out += ink(`<path d="M${x} ${top}C${x + w * .3} ${top + (bottom - top) * .45} ${x + w * .75} ${bottom - 8} ${x + w} ${bottom}Q${x} ${bottom + 9} ${x - w} ${bottom}C${x - w * .75} ${bottom - 8} ${x - w * .3} ${top + (bottom - top) * .45} ${x} ${top}Z" fill="${fill}"/>`);
      out += `<path d="M${x - w * .1} ${top + 10}C${x - w * .3} ${top + (bottom - top) * .5} ${x - w * .55} ${bottom - 10} ${x - w * .75} ${bottom - 4}" fill="none" stroke="${light}" stroke-width="${Math.max(3, h * .03)}" stroke-linecap="round" opacity=".8"/>`;
    }
    return out;
  }
  function snowman(x, base){
    return ink(`<circle cx="${x}" cy="${base - 26}" r="27" fill="${CREAM}"/><circle cx="${x}" cy="${base - 68}" r="19" fill="${CREAM}"/>`)
      + ink(`<path d="M${x - 17} ${base - 54}q17 9 34 0l2 8q-19 9-38 0z" fill="#D9544D"/><path d="M${x + 8} ${base - 50}l6 18 8-3-6-16z" fill="#D9544D"/>`, 1.8)
      + ink(`<path d="M${x - 16} ${base - 82}h32l-4-24h-24z" fill="#4B5A73"/><rect x="${x - 22}" y="${base - 86}" width="44" height="6" rx="3" fill="#4B5A73"/>`, 1.8)
      + `<rect x="${x - 12}" y="${base - 92}" width="24" height="5" fill="#D9544D"/>`
      + face(x, base - 72, .9) + `<path d="M${x} ${base - 68}l14 3-14 3z" fill="#F08A3C"/>`
      + `<circle class="bk-dot" cx="${x}" cy="${base - 34}" r="2.4"/><circle class="bk-dot" cx="${x}" cy="${base - 22}" r="2.4"/>`
      + mark(`M${x - 26} ${base - 34}l-16-10M${x + 26} ${base - 34}l16-12`, "#8A5A3C", 2.4);
  }
  function cottage(x, base){
    return ink(`<rect x="${x + 18}" y="${base - 84}" width="12" height="26" fill="#C77B5A"/>`)
      + ink(`<rect x="${x - 40}" y="${base - 52}" width="80" height="52" fill="#F3C98B"/>`)
      + ink(`<path d="M${x - 52} ${base - 48}L${x} ${base - 92}L${x + 52} ${base - 48}z" fill="#D9544D"/>`)
      + ink(`<path d="M${x - 54} ${base - 47}L${x} ${base - 94}L${x + 54} ${base - 47}q-6 6-13 0t-13 0-14 0-14 0-14 0-14 0-12 0z" fill="${CREAM}"/>`, 1.8)
      + ink(`<rect x="${x - 28}" y="${base - 38}" width="22" height="20" rx="2" fill="#FFE08A"/><rect x="${x + 8}" y="${base - 34}" width="18" height="34" rx="9" fill="#9A6B4F"/>`, 1.8)
      + mark(`M${x - 17} ${base - 38}v20M${x - 28} ${base - 28}h22`, null, 1.6)
      + mark(`M${x + 24} ${base - 92}c-6-8 6-12 0-20s6-12 0-18`, "#B7C4C0", 2.6);
  }
  function gift(x, base, w, fill, ribbon){
    return ink(`<rect x="${x - w / 2}" y="${base - w * .8}" width="${w}" height="${w * .8}" rx="2" fill="${fill}"/><rect x="${x - w * .1}" y="${base - w * .8}" width="${w * .2}" height="${w * .8}" fill="${ribbon}"/>`, 1.8)
      + ink(`<path d="M${x} ${base - w * .8}c-10-12-20-4-12 2zM${x} ${base - w * .8}c10-12 20-4 12 2z" fill="${ribbon}"/>`, 1.6);
  }
  function blossom(x, y, r, fill){
    let p = "";
    for(let i = 0; i < 5; i++){
      const a = (i * 72 - 90) * Math.PI / 180;
      p += `<circle cx="${(x + Math.cos(a) * r * .62).toFixed(1)}" cy="${(y + Math.sin(a) * r * .62).toFixed(1)}" r="${(r * .5).toFixed(1)}" fill="${fill}"/>`;
    }
    return ink(p, 1.5) + `<circle cx="${x}" cy="${y}" r="${(r * .28).toFixed(1)}" fill="${GOLD}"/>`;
  }
  function lantern(x, cord, s, delay, word, smile){
    const y = cord + 36 * s, rx = 38 * s, ry = 30 * s;
    return sway(x, delay, mark(`M${x} 0V${cord}`, null, 1.8)
      + ink(`<rect x="${x - 13 * s}" y="${cord}" width="${26 * s}" height="${8 * s}" rx="${3 * s}" fill="${GOLD}"/>`, 1.6)
      + ink(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#E0533F"/>`)
      + `<ellipse cx="${x - rx * .42}" cy="${y - ry * .3}" rx="${rx * .2}" ry="${ry * .36}" fill="#FFFFFF" opacity=".28"/>`
      + mark(`M${x} ${y - ry}c${-rx * .5} ${ry * .5} ${-rx * .5} ${ry * 1.5} 0 ${ry * 2}M${x} ${y - ry}c${rx * .5} ${ry * .5} ${rx * .5} ${ry * 1.5} 0 ${ry * 2}`, "#B8392C", 1.4)
      + (word ? `<text x="${x}" y="${y + 8 * s}" text-anchor="middle" font-size="${22 * s}" font-weight="700" fill="${GOLD}" font-family="serif">福</text>` : "")
      + (smile ? face(x, y + 2 * s, s * .9) : "")
      + ink(`<rect x="${x - 11 * s}" y="${y + ry - 3 * s}" width="${22 * s}" height="${7 * s}" rx="${3 * s}" fill="${GOLD}"/>`, 1.6)
      + mark(`M${x - 5 * s} ${y + ry + 5 * s}l-2 ${20 * s}M${x} ${y + ry + 5 * s}v${22 * s}M${x + 5 * s} ${y + ry + 5 * s}l2 ${20 * s}`, "#D9483B", 2.2));
  }
  function tangyuan(x, y, r, fill){
    return ink(`<path d="M${x - r} ${y}a${r} ${r * .92} 0 0 1 ${r * 2} 0c0 ${r * .5}-${r * .4} ${r * .75}-${r} ${r * .75}s-${r}-${r * .25}-${r}-${r * .75}z" fill="${fill}"/>`, 1.8)
      + `<ellipse cx="${x - r * .4}" cy="${y - r * .45}" rx="${r * .2}" ry="${r * .12}" fill="#FFFFFF" opacity=".8"/>` + face(x, y - r * .05, r / 22);
  }
  function bowl(x, y, s){
    return `<g transform="translate(${x} ${y}) scale(${s})">
      ${mark("M-28-74c-8-8 8-14 0-24M4-80c-8-8 8-14 0-24M34-72c-8-8 8-14 0-24", "#C9B8D8", 2.6)}
      ${tangyuan(-30, -34, 20, "#FFFFFF")}${tangyuan(30, -34, 19, "#FFD1DC")}${tangyuan(0, -46, 21, "#FFF0C8")}
      ${ink(`<path d="M-76-26h152c-6 32-32 48-58 48h-36c-26 0-52-16-58-48z" fill="#8FB8E0"/>`)}
      ${mark("M-56-6q8 7 16 0t16 0 16 0 16 0 16 0 16 0 16 0", CREAM, 2.6)}
      ${ink(`<rect x="-24" y="20" width="48" height="8" rx="4" fill="#6E98C4"/>`, 1.6)}
    </g>`;
  }
  function rabbitLantern(x, base, s){
    return `<g transform="translate(${x} ${base}) scale(${s})">
      ${mark("M58-66l46-44", "#9A6B4F", 4)}${ink(`<circle cx="104" cy="-110" r="4" fill="${GOLD}"/>`, 1.4)}
      ${ink(`<path d="M18-92c-6-30 4-46 12-44 8 2 4 26-4 46zM34-88c4-30 18-42 25-38s-4 26-14 42z" fill="${CREAM}"/>`)}
      <path d="M22-96c-3-18 2-30 6-30M38-92c3-18 11-28 15-26" fill="none" stroke="#F6B3C0" stroke-width="5" stroke-linecap="round"/>
      ${ink(`<ellipse cx="0" cy="-46" rx="62" ry="40" fill="${CREAM}"/><circle cx="34" cy="-76" r="26" fill="${CREAM}"/>`)}
      ${mark("M-40-56q20 14 44 0t40 0", "#E0533F", 3.2)}${mark("M-50-36q24 12 52 0", GOLD, 3)}
      <circle cx="44" cy="-80" r="4" fill="#E0533F"/><ellipse cx="50" cy="-70" rx="4" ry="2.4" fill="${BLUSH}" opacity=".8"/>
      ${mark("M50-68q4 3 8 0")}
      ${ink(`<circle cx="-34" cy="-8" r="10" fill="#E0533F"/><circle cx="30" cy="-8" r="10" fill="#E0533F"/>`, 1.8)}
      <circle cx="-34" cy="-8" r="3" fill="${GOLD}"/><circle cx="30" cy="-8" r="3" fill="${GOLD}"/>
      ${ink(`<path d="M-62-46c-12-4-16 8-8 14z" fill="${CREAM}"/>`, 1.6)}
    </g>`;
  }
  const HEART = "M0 12C-8-4-34-2-34 20c0 20 22 32 34 44 12-12 34-24 34-44C34-2 8-4 0 12z";
  function balloon(x, y, s, fill, delay, smile){
    return bob(delay, mark(`M${x} ${y + 62 * s}c-8 20 8 40-2 ${170 - y - 62 * s}`, null, 1.4)
      + `<g transform="translate(${x} ${y}) scale(${s})">${ink(`<path d="${HEART}" fill="${fill}"/>`, 2.2 / s)}
        <ellipse cx="-16" cy="16" rx="6" ry="9" fill="#FFFFFF" opacity=".45" transform="rotate(-20 -16 16)"/>${smile ? face(0, 30, 1.1) : ""}</g>`);
  }
  function tulip(x, base, h, fill, lean){
    return mark(`M${x} ${base}q${lean} ${-h * .5} ${lean * .6} ${-h}`, "#5E9E7A", 3)
      + ink(`<path d="M${x + lean * .6 - 11} ${base - h}c-2 -14 2-22 4-24l7 8 7-8c2 2 6 10 4 24-2 10-20 10-22 0z" fill="${fill}"/>`, 1.8)
      + ink(`<path d="M${x} ${base - h * .35}c-14-4-20-14-20-22 10 2 18 10 20 22z" fill="#7DB592"/>`, 1.6);
  }
  function envelope(x, y, r){
    return `<g transform="translate(${x} ${y}) rotate(${r})">
      ${ink(`<rect x="-48" y="-32" width="96" height="64" rx="4" fill="${CREAM}"/>`)}
      ${mark("M-48-32L0 6 48-32M-48 32L-12 2M48 32L12 2", null, 1.6)}
      <g transform="translate(0 -4) scale(.34)">${ink(`<path d="${HEART}" fill="#E8607F"/>`, 5)}</g>
    </g>`;
  }
  function zongzi(x, y, s, smile){
    return `<g transform="translate(${x} ${y}) scale(${s})">
      ${ink(`<path d="M0-50C10-50 52 26 52 38c0 9-8 14-16 14h-72c-8 0-16-5-16-14C-52 26-10-50 0-50z" fill="#7DB592"/>`, 2.2 / s)}
      <path d="M-4-40C-16-10-28 14-34 40" fill="none" stroke="#A8D1B5" stroke-width="5" stroke-linecap="round"/>
      ${mark("M-44 10C-16 20 16 20 44 10", "#C9895B", 4 / s)}${mark("M-14-26L18 50", "#C9895B", 3.4 / s)}
      ${smile ? face(0, 28, 1.15) : ""}
    </g>`;
  }
  function boat(x, y){
    let rowers = "";
    [70, 112, 154, 196, 238].forEach((rx, i) => {
      rowers += ink(`<path d="M${rx - 10} ${y - 10}v-12q10-10 20 0v12z" fill="${["#5B8FD1", "#F0A04B", "#5E9E7A", "#E8607F", "#8E7CC3"][i]}"/><circle cx="${rx}" cy="${y - 30}" r="9" fill="#F6D3B3"/>`, 1.6)
        + `<circle class="bk-dot" cx="${rx + 3}" cy="${y - 31}" r="1.4"/>` + mark(`M${rx + 8} ${y - 18}l-22 44`, "#9A6B4F", 2.6);
    });
    return bob(0, rowers
      + ink(`<path d="M24 ${y - 8}h260c-6 22-26 34-50 34H72c-26 0-42-14-48-34z" fill="#E0533F"/>`)
      + mark(Array.from({ length: 11 }, (_, i) => `M${54 + i * 20} ${y + 4}q10 8 20 0`).join(""), GOLD, 2)
      + ink(`<path d="M24 ${y - 8}c-14-4-20-18-12-32 4 8 12 14 14 24z" fill="${GOLD}"/>`, 1.8)
      + ink(`<path d="M278 ${y - 6}c18-4 26-18 24-40 10-2 28 0 38 6 8 4 8 14 0 18-8 4-18 2-24 0 0 12-10 24-30 28z" fill="#E0533F"/>`)
      + ink(`<path d="M304 ${y - 46}c-4-10-2-18 4-24 6 6 6 14 4 24zM320 ${y - 46}c0-10 4-16 12-20 2 8-2 16-8 22z" fill="${GOLD}"/>`, 1.6)
      + `<circle cx="326" cy="${y - 38}" r="5" fill="#FFFFFF"/><circle class="bk-dot" cx="327" cy="${y - 38}" r="2.2"/><ellipse cx="334" cy="${y - 28}" rx="4" ry="2.4" fill="${BLUSH}" opacity=".8"/>`);
  }
  function bamboo(x, top, base, w, fill){
    let joints = "";
    for(let y = top + 40; y < base; y += 44) joints += `M${x - w / 2} ${y}h${w}`;
    return ink(`<rect x="${x - w / 2}" y="${top}" width="${w}" height="${base - top}" rx="${w / 2}" fill="${fill}"/>`) + mark(joints, null, 1.8);
  }
  function leaf(x, y, len, rot, fill){
    return `<g transform="translate(${x} ${y}) rotate(${rot})">${ink(`<path d="M0 0c${len * .3}-${len * .22} ${len * .7}-${len * .22} ${len} 0-${len * .3} ${len * .22}-${len * .7} ${len * .22}-${len} 0z" fill="${fill}"/>`, 1.6)}${mark(`M4 0h${len * .8}`, null, 1.2)}</g>`;
  }
  function magpie(x, y, s, flip){
    return `<g transform="translate(${x} ${y}) scale(${flip * s} ${s})">
      ${ink(`<path d="M-30 10l-40 22 10 8 38-18z" fill="#3D4A8A"/>`, 2.2 / s)}
      ${ink(`<path d="M-32 8c4-26 34-36 56-22 8 5 10 14 8 22-4 22-26 30-46 26-14-3-20-14-18-26z" fill="#3D4A8A"/>`, 2.2 / s)}
      ${ink(`<path d="M-8 18c10 10 28 8 36-6 0 16-18 26-32 22-6-2-6-10-4-16z" fill="#FFFFFF"/>`, 1.8 / s)}
      ${ink(`<path d="M-20 4c8-14 24-14 32-4-8 13-22 15-32 4z" fill="#6F8FE0"/>`, 1.8 / s)}
      ${ink(`<path d="M30-12l14 4-14 5z" fill="${GOLD}"/>`, 1.6 / s)}
      <circle cx="20" cy="-12" r="3.6" fill="#FFFFFF"/><circle class="bk-dot" cx="21" cy="-12" r="1.8"/><ellipse cx="18" cy="-2" rx="4" ry="2.4" fill="${BLUSH}" opacity=".8"/>
    </g>`;
  }
  function moon(x, y, r, sleepy){
    return ink(`<circle cx="${x}" cy="${y}" r="${r}" fill="#F7DD8E"/>`, 2.4)
      + `<circle cx="${x - r * .35}" cy="${y - r * .4}" r="${r * .14}" fill="#EFC968"/><circle cx="${x + r * .45}" cy="${y + r * .35}" r="${r * .18}" fill="#EFC968"/><circle cx="${x + r * .4}" cy="${y - r * .45}" r="${r * .08}" fill="#EFC968"/>`
      + (sleepy ? face(x - r * .05, y + r * .05, r / 34, "sleep") : "");
  }
  function crescent(x, y, r){
    return ink(`<path d="M${x + r * .3} ${y - r}a${r} ${r} 0 1 0 ${r * .6} ${r * 1.9} ${r * .78} ${r * .78} 0 0 1-${r * .6}-${r * 1.9}z" fill="#F7DD8E"/>`, 2.2)
      + mark(`M${x - r * .5} ${y - r * .05}q3 3 6 0`) + `<ellipse cx="${x - r * .45}" cy="${y + r * .22}" rx="3.4" ry="2" fill="${BLUSH}" opacity=".8"/>`;
  }
  function cloud(x, y, s, fill){
    return `<g transform="translate(${x} ${y}) scale(${s})">${ink(`<path d="M-64 14a14 14 0 0 1 6-26 22 22 0 0 1 40-10 28 28 0 0 1 48 2 18 18 0 0 1 30 34z" fill="${fill}"/>`, 2.2 / s)}</g>`;
  }
  function rabbit(x, base, s, hat){
    return `<g transform="translate(${x} ${base}) scale(${s})">
      ${ink(`<path d="M-14-74c-8-28-2-44 6-44s10 22 4 44zM8-72c2-28 12-42 20-40s4 24-6 42z" fill="#FFFFFF"/>`)}
      <path d="M-10-80c-4-16-2-28 2-30M14-78c2-16 8-26 12-26" fill="none" stroke="#F6B3C0" stroke-width="5" stroke-linecap="round"/>
      ${ink(`<path d="M-34 0c-6-26 8-44 34-44s40 18 34 44z" fill="#FFFFFF"/><circle cx="0" cy="-58" r="24" fill="#FFFFFF"/>`)}
      ${face(0, -56, .95)}
      ${hat ? ink(`<path d="M-24-74c4-16 44-16 48 0-14-4-34-4-48 0z" fill="#B8D46A"/>`, 1.8) + leaf(4, -86, 22, -60, "#5E9E7A") : ""}
    </g>`;
  }
  function mooncake(x, base, r){
    let sc = "";
    for(let i = 0; i < 12; i++){
      const a = i * Math.PI / 6;
      sc += `<circle cx="${(x + Math.cos(a) * r).toFixed(1)}" cy="${(base - r + Math.sin(a) * r * .9).toFixed(1)}" r="${(r * .24).toFixed(1)}" fill="#D99A4E"/>`;
    }
    return ink(sc + `<ellipse cx="${x}" cy="${base - r}" rx="${r}" ry="${r * .9}" fill="#D99A4E"/>`, 1.6)
      + ink(`<ellipse cx="${x}" cy="${base - r}" rx="${r * .6}" ry="${r * .54}" fill="#E8B46A"/>`, 1.4)
      + mark(`M${x - r * .25} ${base - r}h${r * .5}M${x} ${base - r * 1.25}v${r * .5}`, "#B8783A", 2);
  }
  function pomelo(x, base, r){
    return ink(`<path d="M${x} ${base - r * 1.9}c${r * .9} 0 ${r} ${r * .7} ${r} ${r * 1.1}0 ${r * .5}-${r * .4} ${r * .8}-${r} ${r * .8}s-${r}-${r * .3}-${r}-${r * .8}c0-${r * .4} ${r * .1}-${r * 1.1} ${r}-${r * 1.1}z" fill="#C6DB72"/>`)
      + `<ellipse cx="${x - r * .4}" cy="${base - r * 1.2}" rx="${r * .18}" ry="${r * .28}" fill="#FFFFFF" opacity=".4"/>` + leaf(x, base - r * 1.9, r * .9, -40, "#5E9E7A");
  }
  function pumpkin(x, base, s, grin){
    return `<g transform="translate(${x} ${base}) scale(${s})">
      ${mark("M2-80c-2-10 2-18 10-20", "#5E7A3A", 5 / s)}${leaf(8, -88, 26, -20, "#7DB592")}
      ${ink(`<ellipse cx="-30" cy="-40" rx="30" ry="38" fill="#EE8A3C"/><ellipse cx="30" cy="-40" rx="30" ry="38" fill="#EE8A3C"/><ellipse cx="0" cy="-40" rx="30" ry="42" fill="#F59E4C"/>`, 2.2 / s)}
      <path d="M-44-62c-6 10-6 26-2 36" fill="none" stroke="#FFC37A" stroke-width="5" stroke-linecap="round" opacity=".8"/>
      ${grin ? ink(`<path d="M-24-52l8-12 8 12zM8-52l8-12 8 12zM-22-28q22 18 44 0q-22 8-44 0z" fill="#5A3B2A"/>`, 1.4 / s) : face(0, -40, 1.3 / s * s)}
    </g>`;
  }
  function ghost(x, y, s){
    return bob(-1, `<g transform="translate(${x} ${y}) scale(${s})">${ink(`<path d="M-26 30v-36c0-18 12-30 26-30s26 12 26 30v36l-9-8-8 8-9-8-9 8-8-8z" fill="#FFFFFF"/>`, 2.2 / s)}${face(0, -6, .95)}${ink(`<path d="M-26 4c-10 2-14-6-10-10 4 2 8 4 10 4z" fill="#FFFFFF"/>`, 1.6 / s)}</g>`);
  }
  const BAT = "M0 0c-3-3-3-7-1-9l3 4h4l3-4c2 2 2 6-1 9 8-6 20-6 28 2-6 0-9 3-10 8-3-3-7-4-11-1-2-3-4-4-6-4s-4 1-6 4c-4-3-8-2-11 1-1-5-4-8-10-8 8-8 20-8 28-2z";
  function bat(x, y, s, delay){
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="sb-flap" style="animation-delay:${delay}s">${ink(`<path d="${BAT}" fill="#6C5A86"/>`, 1.4 / s)}</g></g>`;
  }
  function burst(x, y, r, colors, delay){
    let rays = "";
    for(let i = 0; i < 14; i++){
      const a = i / 14 * Math.PI * 2 + .2, c = colors[i % colors.length];
      const x1 = x + Math.cos(a) * r * .35, y1 = y + Math.sin(a) * r * .35, x2 = x + Math.cos(a) * r, y2 = y + Math.sin(a) * r;
      rays += mark(`M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`, c, 5.5)
        + `<circle cx="${(x + Math.cos(a) * (r + 7)).toFixed(1)}" cy="${(y + Math.sin(a) * (r + 9)).toFixed(1)}" r="4.2" fill="${c}"/>`;
    }
    return `<g class="sb-burst" style="transform-origin:${x}px ${y}px;animation-delay:${delay}s">${rays}${star(x, y, r * .2, GOLD)}</g>`;
  }
  function bunting(x1, x2, y, colors){
    let flags = "", n = Math.floor((x2 - x1) / 30);
    for(let i = 0; i < n; i++){
      const fx = x1 + i * 30 + 4, fy = y + Math.sin(i / n * Math.PI) * 18;
      flags += ink(`<path d="M${fx} ${fy}h22l-11 20z" fill="${colors[i % colors.length]}"/>`, 1.6);
    }
    return mark(`M${x1} ${y}Q${(x1 + x2) / 2} ${y + 36} ${x2} ${y}`, null, 1.6) + flags;
  }
  function houses(x, base){
    const H = [[0, 46, "#F3C98B", "#D9544D"], [46, 60, "#BFD6EE", "#5B8FD1"], [92, 40, "#F6C6D2", "#8E7CC3"]];
    return H.map(([dx, h, wall, roof]) => ink(`<rect x="${x + dx}" y="${base - h}" width="40" height="${h}" fill="${wall}"/><path d="M${x + dx - 4} ${base - h}l24-20 24 20z" fill="${roof}"/>`, 1.8)
      + ink(`<rect x="${x + dx + 13}" y="${base - h + 12}" width="14" height="12" rx="2" fill="#FFE08A"/>`, 1.4)).join("");
  }

  // ---------- 跨年：台北 101 站在中間，年份分兩邊 ----------
  // 手寫的數字（36 × 52 的格子）
  const DIGITS = ["M18 4C7 4 4 15 4 26S7 48 18 48 32 37 32 26 29 4 18 4Z", "M9 14L20 5V48", "M6 15C7 3 29 1 30 15 31 26 10 34 5 47H32", "M6 10C12 1 30 3 29 14 28 23 19 24 15 24 22 24 32 26 31 36 30 50 10 51 5 41", "M24 48V5L4 34H33", "M29 5H10L7 23C15 18 31 20 31 34 31 49 11 51 5 41", "M27 6C14 8 5 22 5 34 5 52 31 52 31 35 31 20 10 20 6 32", "M5 6H31C24 18 16 30 14 47", "M18 24C4 23 4 4 18 4S32 23 18 24C1 25 1 48 18 48S35 25 18 24Z", "M9 46C22 44 31 30 31 18 31 0 5 0 5 17 5 32 26 32 30 20"];
  const SHOW = [GOLD, "#E8607F", "#5B8FD1", "#7DB592"];
  const DIGIT_X = [74, 115, 249, 290];
  const digit = (n, i) => `<g transform="translate(${DIGIT_X[i]} 136)"><path class="ny-num" d="${DIGITS[n]}"/><path class="ny-num is-in" d="${DIGITS[n]}" style="stroke:${SHOW[i]}"/></g>`;
  function tower101(){
    let out = ink(`<rect x="158" y="184" width="84" height="16" rx="2" fill="#DCE8DF"/><path d="M172 184L180 150h40l8 34z" fill="#7DB5A8"/>`, 2)
      + mark("M184 172h32M186 162h28", "#A9D3C8", 2);
    for(let i = 0; i < 8; i++){
      const y = 150 - i * 12;
      out += ink(`<path d="M185 ${y}L179 ${y - 12}h42l-6 12z" fill="${i % 2 ? "#8FC6B8" : "#7DB5A8"}"/>`, 1.8)
        + `<path class="ny-lit" style="--i:${i}" d="M187 ${y - 6}h5M197.5 ${y - 6}h5M208 ${y - 6}h5"/>`;
    }
    return out + ink(`<rect x="189" y="42" width="22" height="12" rx="1.5" fill="#8FC6B8"/><rect x="194" y="33" width="12" height="9" rx="1.5" fill="#7DB5A8"/>`, 1.8)
      + ink(`<path d="M197 33L199.2 15h1.6L203 33z" fill="#8FC6B8"/>`, 1.6) + ink(`<circle cx="200" cy="160" r="7" fill="${GOLD}"/>`, 1.6) + `<g class="ny-top">${star(200, 11, 8, GOLD)}</g>`;
  }
  // 101 兩側噴出來的煙火：一層接一層往上。會動的部分不加抖動濾鏡，舊手機才跑得動
  function fans(){
    let out = "";
    for(let i = 0; i < 8; i++) for(const side of [1, -1]){
      const x = 200 + side * 22, y = 142 - i * 12;
      let rays = "";
      [[14, 36], [40, 48], [66, 38]].forEach(([deg, len], k) => {
        const a = deg * Math.PI / 180, r = len + i * 2.4, ex = x + side * Math.cos(a) * r, ey = y - Math.sin(a) * r, c = SHOW[(i + k) % 4];
        rays += `<path d="M${x} ${y}Q${(x + side * Math.cos(a) * r * .5).toFixed(1)} ${(y - Math.sin(a) * r * .5 - 7).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="${c}"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="2.6" fill="${c}"/>`;
      });
      out += `<g class="ny-fan" style="--d:${(i * .13).toFixed(2)}s;transform-origin:${x}px ${y}px">${rays}</g>`;
    }
    return out;
  }
  function boom(x, y, r, colors, delay){
    let rays = "";
    for(let i = 0; i < 12; i++){
      const a = i / 12 * Math.PI * 2 + .2, c = colors[i % colors.length], cos = Math.cos(a), sin = Math.sin(a);
      rays += `<path d="M${(x + cos * r * .34).toFixed(1)} ${(y + sin * r * .34).toFixed(1)}L${(x + cos * r * .84).toFixed(1)} ${(y + sin * r * .84).toFixed(1)}" stroke="${c}"/><circle cx="${(x + cos * r).toFixed(1)}" cy="${(y + sin * r).toFixed(1)}" r="3" fill="${c}"/>`;
    }
    return `<g class="ny-boom" style="--d:${delay}s;transform-origin:${x}px ${y}px">${rays}</g>`;
  }
  function yearScene(){
    const ny = window.splitbillNewYear(), was = String(ny.from), now = String(ny.to);
    let digits = "";
    for(let i = 0; i < 4; i++) digits += was[i] === now[i] ? digit(now[i], i)
      : `<g class="ny-old">${digit(was[i], i)}</g><g class="ny-new" style="transform-origin:${DIGIT_X[i] + 18}px 188px">${digit(now[i], i)}</g>`;
    return `<svg class="sb-scene-c" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true">`
      + fans() + boom(308, 70, 36, [GOLD, "#E8607F"], .45) + boom(92, 66, 36, ["#5B8FD1", "#7DB592"], 1.3) + boom(262, 30, 24, ["#7DB592", "#5B8FD1"], 2.2) + boom(142, 28, 24, ["#E8607F", GOLD], 2.9) + boom(350, 112, 22, ["#E8607F", "#5B8FD1"], 3.5) + boom(50, 110, 22, [GOLD, "#7DB592"], 3.9)
      + tower101() + digits + "</svg>";
  }
  // 平常（沒有 is- 開頭的狀態）就是新的一年：燈全亮、煙火輪流放。
  // is-eve 等午夜、is-count 一層一層亮燈、is-turn 換年的那一下
  const YEAR_CSS = `
    html[data-holiday="newyear"] body.sb-has-scene :is(.app-header:has(> .header-utility-row), .g-head){ margin-bottom:184px !important; }
    html body .sb-scene > svg.sb-scene-c{ left:var(--scene-cx,50%); bottom:44px; width:296px; max-width:none; height:148px; transform:translateX(-50%); }
    html body .sb-scene .sb-scene-ground{ background-position-x:calc(var(--scene-cx,50vw) - 37px); }
    .ny-lit{ fill:none; stroke:#FFE9A8; stroke-width:4; }
    .ny-num{ fill:none; stroke:var(--bk-ink); stroke-width:13; stroke-linecap:round; stroke-linejoin:round; }
    .ny-num.is-in{ stroke-width:8; }
    .ny-old{ opacity:0; }
    .ny-fan, .ny-boom{ fill:none; stroke-width:3.4; stroke-linecap:round; opacity:.9; }
    .ny-fan circle, .ny-boom circle{ stroke:none; }
    .ny-fan{ animation:nyFan 6.4s ease-out calc(var(--d) - 6.4s) infinite; }
    .ny-boom{ animation:nyBoom 6.4s ease-out calc(var(--d) - 6.4s) infinite; }
    .is-turn .ny-fan, .is-turn .ny-boom{ animation-delay:var(--d); animation-fill-mode:backwards; }
    :is(.is-eve, .is-count) :is(.ny-fan, .ny-boom, .ny-new){ animation:none; opacity:0; }
    :is(.is-eve, .is-count) .ny-old{ opacity:1; }
    .is-eve .ny-lit{ animation:nyWait 3.2s ease-in-out calc(var(--i) * .2s) infinite alternate both; }
    .is-count .ny-lit{ animation:nyLit .25s ease-out calc(var(--i) * var(--step)) both; }
    .ny-top{ transform-origin:200px 11px; }
    .is-turn .ny-top{ animation:nyPop .6s cubic-bezier(.2,1.5,.4,1) both; }
    .is-turn .ny-old{ animation:nyLaunch .6s cubic-bezier(.5,0,.8,.6) both; }
    .is-turn .ny-new{ animation:nyPop .6s cubic-bezier(.2,1.5,.4,1) .4s both; }
    .is-turn ~ .wrap .sb-holiday-greet{ animation:nyChip .6s ease-out; }
    @keyframes nyFan{ 0%{ transform:scale(.1); opacity:0; } 3%{ opacity:1; } 14%{ transform:scale(1); opacity:1; } 27%,100%{ transform:scale(1.06); opacity:0; } }
    @keyframes nyBoom{ 0%{ transform:scale(.15); opacity:0; } 4%{ opacity:1; } 14%,30%{ transform:scale(1); opacity:1; } 42%,100%{ transform:scale(1.05); opacity:0; } }
    @keyframes nyWait{ from{ opacity:.25; } to{ opacity:1; } }
    @keyframes nyLit{ from{ opacity:0; } to{ opacity:1; } }
    @keyframes nyPop{ from{ transform:scale(0); } to{ transform:scale(1); } }
    @keyframes nyLaunch{ 0%{ transform:translateY(0); opacity:1; } 80%{ opacity:1; } 100%{ transform:translateY(-92px); opacity:0; } }
    @keyframes nyChip{ 40%{ transform:rotate(1.5deg) scale(1.14); } }
    @media (max-width:767px){
      html[data-holiday="newyear"] body.sb-has-scene :is(.app-header:has(> .header-utility-row), .g-head){ margin-bottom:160px !important; }
      html body .sb-scene > svg.sb-scene-c{ width:250px; height:125px; }
    }`;

  // ---------- 畫布 ----------
  const svg = (cls, hang, body) => `<svg class="${cls}" viewBox="0 0 420 180" preserveAspectRatio="${cls.includes("-r") ? "xMax" : "xMin"}${hang ? "YMin" : "YMax"} meet" aria-hidden="true">${body}</svg>`;
  // 手機上右側插畫會靠近標題，離標題最近的小配件先收起來
  const far = body => `<g class="sb-far">${body}</g>`;
  // 地面紋樣：一格一格橫向重複；墨線顏色跟著深淺模式換
  const tile = (w, h, body, inkColor) => "url('data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body.replace(/INK/g, inkColor)}</svg>`) + "')";
  const hill = (w, fill, extra) => `<path d="M0 12C${w * .25} 2 ${w * .25} 2 ${w * .5} 8S${w * .75} 14 ${w} 12V90H0z" fill="${fill}"/><path d="M0 12C${w * .25} 2 ${w * .25} 2 ${w * .5} 8S${w * .75} 14 ${w} 12" fill="none" stroke="INK" stroke-width="2.2" stroke-linecap="round"/>${extra || ""}`;

  const SCENES = {
    christmas: {
      sky: ["#DCEBE3", "#16261F"], particle: "snow", count: 10,
      ground: { h: 30, w: 200, body: hill(200, CREAM, `<circle cx="40" cy="24" r="1.6" fill="#B7C4C0"/><circle cx="130" cy="28" r="1.6" fill="#B7C4C0"/>`) },
      left: svg("sb-scene-l", false, tree(52, 172, 132, "#5E9E7A", "#8CC4A0") + tree(124, 172, 88, "#7DB592", "#A8D6B5") + cottage(232, 172)),
      right: svg("sb-scene-r", false, far(gift(196, 170, 30, "#E8607F", GOLD) + gift(226, 170, 22, "#5B8FD1", CREAM))
        + tree(296, 172, 156, "#4F8F6C", "#7DB592")
        + mark("M262 92q34 18 68-2M246 128q50 22 100-4", GOLD, 2)
        + [[266, 98, "#E0533F"], [298, 106, GOLD], [322, 94, "#5B8FD1"], [252, 134, GOLD], [282, 146, "#E0533F"], [316, 142, "#5B8FD1"], [338, 128, "#E0533F"]].map(([x, y, c], i) => `<g class="sb-twinkle" style="animation-delay:${-i * .5}s">${ink(`<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`, 1.4)}</g>`).join("")
        + star(296, 18, 15, GOLD) + snowman(382, 172))
    },
    lunar: {
      sky: ["#FBE3D6", "#2A1916"],
      ground: { h: 30, w: 64, body: `<path d="M0 14a16 16 0 0 1 32 0 16 16 0 0 1 32 0V90H0z" fill="#F2B6A0"/><path d="M0 14a16 16 0 0 1 32 0 16 16 0 0 1 32 0" fill="none" stroke="INK" stroke-width="2"/><path d="M10 16a6 6 0 0 1 12 0M42 16a6 6 0 0 1 12 0" fill="none" stroke="#D9483B" stroke-width="1.8" stroke-linecap="round"/>` },
      left: svg("sb-scene-l", true, mark("M0 18c60 8 96 26 150 22 40-2 66 14 104 8", "#7A4B3A", 7)
        + mark("M78 28c14 18 26 40 54 50M150 40c6 22 24 34 30 58M214 46c10 8 16 18 34 22", "#7A4B3A", 4)
        + blossom(52, 26, 15, "#FFD1CC") + blossom(132, 80, 16, "#FFE4E0") + blossom(182, 102, 12, "#FFD1CC") + blossom(250, 68, 14, "#FFE4E0") + blossom(112, 44, 10, "#F6B3B0")),
      right: svg("sb-scene-r", true, lantern(344, 18, 1, 0, true) + lantern(248, 6, .74, -1.4, false, true) + far(lantern(164, 28, .56, -2.6, false, true)))
    },
    lantern: {
      sky: ["#EEE1F0", "#1F1828"], particle: "star", count: 8,
      ground: { h: 28, w: 120, body: hill(120, "#D9C6E8") },
      left: svg("sb-scene-l", false, bowl(120, 150, 1) + far(tangyuan(236, 150, 18, "#FFD1DC"))),
      right: svg("sb-scene-r", false, far(lantern(190, 0, .5, -1, false, true)) + rabbitLantern(320, 168, .95))
    },
    valentine: {
      sky: ["#FBE1E8", "#2A1820"], particle: "petal", count: 8,
      ground: { h: 26, w: 90, body: hill(90, "#F6C6D2", `<path transform="translate(45 26) scale(.12)" d="${HEART}" fill="#E8607F"/>`) },
      left: svg("sb-scene-l", false, ink(`<path d="M44 172l-6-34h52l-6 34z" fill="#D98A64"/><rect x="34" y="132" width="60" height="10" rx="3" fill="#C77B5A"/>`)
        + tulip(52, 134, 64, "#E8607F", -8) + tulip(66, 134, 80, "#F4A3B8", 2) + tulip(80, 134, 60, "#E0533F", 10) + envelope(186, 138, -8)),
      right: svg("sb-scene-r", false, far(balloon(178, 70, .55, "#FFD1DC", -2)) + balloon(262, 34, .78, "#F4A3B8", -1) + balloon(350, 14, 1.05, "#E8607F", 0, true))
    },
    dragonboat: {
      sky: ["#DCEFE8", "#132621"],
      ground: { h: 30, w: 80, body: `<path d="M0 12q20-10 40 0t40 0V90H0z" fill="#9CCFC2"/><path d="M0 12q20-10 40 0t40 0" fill="none" stroke="INK" stroke-width="2.2" stroke-linecap="round"/><path d="M14 24q8-5 16 0M54 24q8-5 16 0" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".8"/>` },
      left: svg("sb-scene-l", false, boat(0, 150)),
      right: svg("sb-scene-r", false, bamboo(372, -10, 180, 20, "#7DB592") + bamboo(404, -10, 180, 16, "#5E9E7A")
        + leaf(372, 40, 56, 200, "#8CC4A0") + leaf(404, 90, 50, 160, "#7DB592")
        + far(sway(180, -1, mark("M180 0v30") + zongzi(180, 66, .5, false), true)) + zongzi(296, 120, .95, true))
    },
    qixi: {
      sky: ["#E0DDF3", "#17162A"], particle: "star", count: 10,
      ground: { h: 24, w: 120, body: hill(120, "#C9C3EC", `<circle cx="20" cy="24" r="1.6" fill="#FFFFFF"/><circle cx="84" cy="30" r="1.4" fill="#FFFFFF"/>`) },
      left: svg("sb-scene-l", false, mark("M30 160Q170 40 310 160", "#B4ADE6", 18) + mark("M30 160Q170 40 310 160", "#FFFFFF", 2.4)
        + magpie(128, 84, .5, 1) + magpie(212, 84, .5, -1) + `<g transform="translate(170 56) scale(.26)">${ink(`<path d="${HEART}" fill="#F4A3B8"/>`, 7)}</g>`),
      right: svg("sb-scene-r", true, mark("M340 0v26M240 0v46M290 0v84", null, 1.4) + sway(340, 0, crescent(344, 66, 40), true)
        + sway(240, -1.5, star(240, 58, 13, GOLD)) + far(sway(290, -2.5, star(290, 96, 10, "#FFD1DC"))))
    },
    midautumn: {
      sky: ["#DCE3F3", "#141A2B"], particle: "star", count: 8,
      ground: { h: 28, w: 160, body: hill(160, "#BFD6B0") },
      left: svg("sb-scene-l", false, rabbit(110, 170, .95, true) + mooncake(210, 172, 24) + far(pomelo(268, 172, 22))),
      right: svg("sb-scene-r", true, moon(326, 76, 58, true) + bob(-1, cloud(250, 122, .6, "#FFFFFF")) + far(bob(-2, cloud(380, 146, .44, "#EEF1FA"))))
    },
    halloween: {
      sky: ["#F6E3CC", "#21181F"], particle: "star", count: 6,
      ground: { h: 34, w: 60, body: `<rect y="16" width="60" height="5" fill="#B08968"/><path d="M10 40V8l6-6 6 6v32zM40 40V8l6-6 6 6v32z" fill="#C9A27E"/><path d="M10 40V8l6-6 6 6v32M40 40V8l6-6 6 6v32M0 16h60M0 21h60" fill="none" stroke="INK" stroke-width="1.8" stroke-linejoin="round"/><path d="M0 28q15-6 30 0t30 0V90H0z" fill="#A9C48A"/>` },
      left: svg("sb-scene-l", false, pumpkin(96, 172, .95, true) + pumpkin(206, 172, .6, false) + far(ink(`<path d="M262 172l6-16h12l6 16z" fill="#8E7CC3"/>`) + mark("M266 156c-2-14 18-14 16 0", "#8E7CC3", 3))),
      right: svg("sb-scene-r", true, moon(320, 70, 50, false) + ghost(244, 96, .9) + far(bat(160, 50, .9, 0) + bat(196, 92, .6, -.3)) + bat(388, 130, .7, -.6))
    },
    newyear: {
      sky: ["#DEE4F4", "#151A2B"], particle: "star", count: 8,
      ground: { h: 30, w: 150, body: hill(150, "#C7D2EA") },
      strip: { h: 40, w: 300, body: `<path d="M0 4Q150 40 300 4" fill="none" stroke="INK" stroke-width="1.6"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const x = 10 + i * 32, y = 4 + Math.sin((x + 11) / 300 * Math.PI) * 17; return `<path d="M${x} ${y}h22l-11 18z" fill="${["#E8607F", GOLD, "#5B8FD1", "#7DB592"][i % 4]}" stroke="INK" stroke-width="1.4" stroke-linejoin="round"/>`; }).join("")}` },
      left: svg("sb-scene-l", false, far(burst(72, 58, 42, [GOLD, "#E8607F"], 0) + burst(206, 44, 28, ["#5B8FD1", "#7DB592"], -2.2)) + houses(4, 172)),
      right: svg("sb-scene-r", false, far(burst(348, 60, 42, ["#E8607F", GOLD, "#5B8FD1"], -1.1) + burst(214, 46, 28, [GOLD, "#7DB592"], -3.1)) + houses(280, 172)),
      center: yearScene, css: YEAR_CSS, start: startYear
    }
  };

  function particles(type, count){
    let html = "";
    for(let i = 0; i < count; i++){
      const side = i % 2 === 0;
      const x = side ? (i * 37 + 7) % 24 : 76 + (i * 29 + 3) % 24, y = (i * 53 + 11) % 62;
      const dur = 7 + (i * 5) % 9, delay = -((i * 7) % 12);
      const size = 3 + (i * 3) % 4;
      html += `<i class="sb-p sb-p-${type}${side ? " is-left" : ""}" style="--x:${x}%;--y:${y}%;--s:${size}px;--drift:${((i % 2) ? 1 : -1) * (10 + (i * 7) % 26)}px;animation-duration:${dur}s;animation-delay:${delay}s"></i>`;
    }
    return html;
  }

  // 抖動墨線用的濾鏡，整份文件放一份就好（彈窗裡的主角也用得到）
  function ensureDefs(){
    if(document.getElementById("bk-defs")) return;
    const d = document.createElement("div");
    d.id = "bk-defs";
    d.setAttribute("aria-hidden", "true");
    d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    d.innerHTML = `<svg width="0" height="0"><filter id="bk-wob" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
    document.body.appendChild(d);
  }

  // 結清彩蛋與記帳成功：畫面中央出現節日主角
  const EMBLEMS = {
    lunar: () => lantern(100, 30, 1.7, 0, true),
    lantern: () => rabbitLantern(92, 178, 1),
    christmas: () => tree(100, 190, 168, "#5E9E7A", "#8CC4A0") + star(100, 22, 18, GOLD) + [[78, 110, "#E0533F"], [122, 128, GOLD], [96, 154, "#5B8FD1"], [134, 166, "#E0533F"]].map(([x, y, c]) => ink(`<circle cx="${x}" cy="${y}" r="7" fill="${c}"/>`, 1.6)).join(""),
    midautumn: () => moon(100, 100, 78, true),
    halloween: () => pumpkin(100, 176, 1.5, true),
    dragonboat: () => zongzi(100, 108, 1.6, true),
    valentine: () => `<g transform="translate(100 56) scale(1.7)">${ink(`<path d="${HEART}" fill="#E8607F"/>`, 1.5)}<ellipse cx="-16" cy="16" rx="6" ry="9" fill="#FFFFFF" opacity=".45" transform="rotate(-20 -16 16)"/>${face(0, 30, .9)}</g>`,
    qixi: () => magpie(46, 128, .9, 1) + magpie(154, 128, .9, -1) + `<g transform="translate(100 44) scale(.5)">${ink(`<path d="${HEART}" fill="#F4A3B8"/>`, 4)}</g>`,
    newyear: () => burst(100, 100, 74, ["#E8607F", GOLD, "#5B8FD1", "#7DB592"], 0)
  };
  window.splitbillHolidayDressReceipt = function(pop){
    const h = document.documentElement.getAttribute("data-holiday");
    const markEl = pop.querySelector(".sb-record-mark");
    if(!h || !EMBLEMS[h] || !markEl) return;
    ensureDefs();
    pop.classList.add("is-holiday");
    markEl.innerHTML = `<svg class="bk-art" viewBox="0 0 200 200" aria-hidden="true">${EMBLEMS[h]()}</svg>`;
  };

  const SPARK_COLORS = [GOLD, "#F4A3B8", "#8FB8E0", "#A8D6B5"];
  window.splitbillHolidayCelebrate = function(){
    const h = document.documentElement.getAttribute("data-holiday");
    if(!h || !EMBLEMS[h] || document.querySelector(".sb-moment")) return;
    // 還款成功的視窗還開著就先等，按確認之後才播
    if(document.querySelector(".sb-record-pop")){
      document.addEventListener("splitbill-record-closed", window.splitbillHolidayCelebrate, { once:true });
      return;
    }
    ensureDefs();
    const el = document.createElement("div");
    el.className = "sb-moment";
    el.setAttribute("role", "status");
    let sparks = "";
    for(let i = 0; i < 14; i++){
      const a = i / 14 * Math.PI * 2, r = 130 + (i % 3) * 26;
      sparks += `<i style="--dx:${(Math.cos(a) * r).toFixed(0)}px;--dy:${(Math.sin(a) * r).toFixed(0)}px;background:${SPARK_COLORS[i % 4]}"></i>`;
    }
    el.innerHTML = `<div class="sb-moment-stage">${sparks}<svg class="bk-art" viewBox="0 0 200 200" aria-hidden="true">${EMBLEMS[h]()}</svg></div><p></p>`;
    el.lastElementChild.textContent = t("holiday.settled");
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  };

  let observer = null, headerObserver = null, themeObserver = null;
  // 登入畫面也有 .app-header，要找的是主畫面的頁首
  const findHeader = () => document.querySelector(".app-header.g-head, .app-header:has(> .header-utility-row)");
  function placeHeight(scene){
    const header = findHeader();
    if(!header) return;
    const box = header.getBoundingClientRect();
    scene.style.setProperty("--scene-cx", Math.round(box.left + box.width / 2) + "px");   // 電腦版有側邊欄，標題不在視窗正中間
    scene.style.setProperty("--scene-h", Math.round(header.getBoundingClientRect().bottom + window.scrollY + parseFloat(getComputedStyle(header).marginBottom) + 16) + "px");
  }
  function onResize(){
    const scene = document.querySelector(".sb-scene");
    if(scene) placeHeight(scene);
  }
  const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";

  // 換年：每開一次 app 放一次，之後的頁面直接是新的一年；點年份小標可以再放。
  // 12/31 頁面開著的話，最後八秒一秒亮一層，正好在午夜換年
  const TURNED_KEY = "splitbill-year-turned";
  let yearTimer = 0, turned = false;
  const calm = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;
  function turnYear(scene, step){
    const ny = window.splitbillNewYear();
    turned = true;
    try{ sessionStorage.setItem(TURNED_KEY, String(ny.to)); }catch(e){}
    clearTimeout(yearTimer);
    scene.classList.remove("is-eve", "is-turn");
    scene.style.setProperty("--step", step + "s");
    scene.classList.add("is-count");
    yearTimer = setTimeout(() => {
      scene.classList.remove("is-count");
      scene.classList.add("is-turn");
      if(ny.eve) window.splitbillSyncHolidayChip();
    }, step * 8000 + 60);
  }
  function startYear(scene){
    const ny = window.splitbillNewYear();
    if(ny.eve){
      scene.classList.add("is-eve");
      // 手機睡著時計時器會晚到，醒來已經過了午夜就快快放一次
      yearTimer = setTimeout(() => turnYear(scene, Math.min(1, Math.max(.3, (ny.midnight - Date.now()) / 8000))), Math.max(0, ny.midnight - 8000 - Date.now()));
      return;
    }
    let seen = turned;
    try{ seen = seen || (!ny.preview && sessionStorage.getItem(TURNED_KEY) === String(ny.to)); }catch(e){}
    if(!seen && !calm()) turnYear(scene, .3);
  }
  window.splitbillTurnYear = function(){
    const scene = document.querySelector(".sb-scene");
    if(scene && scene.querySelector(".ny-new") && !scene.classList.contains("is-count") && !calm()) turnYear(scene, .3);
  };

  window.splitbillMountHolidayScene = function(h){
    clearTimeout(yearTimer);
    document.querySelectorAll(".sb-scene").forEach(el => el.remove());
    if(observer){ observer.disconnect(); observer = null; }
    if(headerObserver){ headerObserver.disconnect(); headerObserver = null; }
    window.removeEventListener("resize", onResize);
    document.body.classList.remove("sb-has-scene");
    const def = h && SCENES[h];
    // 每個有頁首的主畫面都有場景；登入頁和條款頁的版面不同，維持配色就好
    const header = findHeader();
    if(!def || !header) return;
    ensureDefs();

    const dark = isDark(), inkColor = dark ? "#EDE3D3" : "#3B2F2A";
    const scene = document.createElement("div");
    scene.className = "sb-scene";
    scene.setAttribute("aria-hidden", "true");
    scene.style.setProperty("--scene-sky", def.sky[dark ? 1 : 0]);
    scene.innerHTML = (def.css ? `<style>${def.css}</style>` : "") + (def.strip ? `<div class="sb-scene-strip" style="height:${def.strip.h}px;background-image:${tile(def.strip.w, def.strip.h, def.strip.body, inkColor)}"></div>` : "")
      + def.left + def.right + (def.center ? def.center() : "") + (def.particle ? particles(def.particle, def.count) : "")
      + `<div class="sb-scene-ground" style="height:${def.ground.h + 28}px;background-image:${tile(def.ground.w, 90, def.ground.body, inkColor)}"></div><div class="sb-scene-grain"></div>`;
    document.body.classList.add("sb-has-scene");
    document.body.insertBefore(scene, document.body.firstChild);
    placeHeight(scene);
    if(def.start) def.start(scene);
    window.addEventListener("resize", onResize);
    // 匯率小字、成員頭像等內容晚一點才出現，頁首變高時場景要跟著長
    if("ResizeObserver" in window){
      headerObserver = new ResizeObserver(onResize);
      headerObserver.observe(header);
    }
    // 捲到看不見時先停下來，省電
    if("IntersectionObserver" in window){
      observer = new IntersectionObserver(entries => scene.classList.toggle("is-paused", !entries[0].isIntersecting));
      observer.observe(scene);
    }
    // 切深淺模式時重畫：天空和墨線顏色要換
    if(!themeObserver){
      themeObserver = new MutationObserver(() => {
        const cur = document.documentElement.getAttribute("data-holiday");
        if(document.querySelector(".sb-scene") && cur) window.splitbillMountHolidayScene(cur);
      });
      themeObserver.observe(document.documentElement, { attributes:true, attributeFilter:["data-theme"] });
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if(meta) meta.setAttribute("content", def.sky[dark ? 1 : 0]);
  };
})();
