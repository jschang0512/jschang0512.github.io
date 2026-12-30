// The category guess: everyday names land in the right category, and a word inside another word does not count.
// Run: node splitbill/tests/category-test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("..", import.meta.url));
const w = { addEventListener(){}, sbIcon: k => k };
const ctx = { window: w, console, t: k => k, sbIcon: k => k, navigator: {}, setTimeout(){}, fetch: () => Promise.reject(new Error("no network")),
  localStorage: { getItem: () => null, setItem(){} }, document: { addEventListener(){}, documentElement: {}, querySelectorAll: () => [], getElementById: () => null } };
vm.createContext(ctx);
for(const f of ["category-words.js", "currencies.js"]) vm.runInContext(fs.readFileSync(dir + f, "utf8"), ctx);

const WANT = {
  bills: "水費 電費 瓦斯費 水電費 管理費 第四台 房租 房東押金 Netflix YouTube|Premium Spotify ChatGPT Disney+ rent water|bill electric|bill 家賃 電気代",
  network: "手機費 電話費 網路費 sim卡 網卡",
  shopping: "衛生紙 洗衣精 垃圾袋 家具 冷氣 漫畫 書 買書 書桌 文具 貓飼料 蘋果手機 全聯 家樂福 Costco 好市多 IKEA 蝦皮 全家 7-11 小七 萊爾富 scarf carrefour groceries gift 隱形眼鏡 球鞋 外套 化妝品 面膜 魚缸 牛仔褲 雞毛撢子 鴨舌帽 冰箱 茶几 香水 cat|food コンビニ",
  general: "剪頭髮 理髮 洗衣店 繳稅 紅包 barber haircut credit|card laundry 行李寄放 簽證 派對 玉山登山 95折 香油錢 eraser training pineapple 小張代墊 手續費",
  ticket: "Steam Steam|遊戲 Switch|遊戲 桌遊 密室逃脫 健身房月費 環球影城快速通關 釣魚 museum|ticket Disney 瑜珈課 太魯閣",
  car: "牌照稅 Uber parking gas 機場接送 計程車到機場 飯店停車費 租車 airport|taxi taxi|to|airport eTag|儲值",
  medical: "獸醫 旅平險 保險套 口罩 維他命 牙醫 肉毒 酒精",
  food: "尾牙 聚餐 謝師宴 雞蛋 水果 蘋果 香蕉 Uber|Eats team|dinner steak 飯店早餐 機場午餐 高鐵便當 溫泉蛋 車站便當 牛肉麵 牛肉麵x2 牛肉麵套餐 牛肉麵（小張） hotel|breakfast restarant 蘋果派 居酒屋",
  drink: "蛋糕 草莓蛋糕 冰淇淋 豆花 剉冰 鮮奶 買水 礦泉水 全家咖啡 美式 starbuck",
  transit: "bus|ticket 機場捷運 東京駅 JR|pass 太魯閣號車票 一卡通加值",
  hotel: "business|hotel Airbnb 飯店 溫泉 湯屋 泡湯",
  flight: "機票 機場 airport"
};
let n = 0; const wrong = [];
for(const [cat, list] of Object.entries(WANT)) for(const raw of list.split(" ")){
  const name = raw.replace(/\|/g, " "), got = w.getCategoryMeta(name, "", null).type;
  n++;
  if(got !== cat) wrong.push(`${name}: ${got}, not ${cat}`);
}
// the form also has category-more.js: the same names stay right with the extra words
vm.runInContext(fs.readFileSync(dir + "category-more.js", "utf8") + "\nthis.pick = pickCategory;", ctx);
for(const [cat, list] of Object.entries(WANT)) for(const raw of list.split(" ")){
  const name = raw.replace(/\|/g, " "), got = ctx.pick(name, null);
  if(got !== cat) wrong.push(`${name}: ${got} with the extra words, not ${cat}`);
}
// a category that is already on the record is never guessed again
if(w.getCategoryMeta("水費", "", "drink").type !== "drink") wrong.push("a stored category was changed");
// every category in the word list has a name, a colour and an icon
for(const c of Object.keys(w.SB_CATEGORY_KEYWORDS)) if(!w.CATEGORY_MAP[c] || !w.CATEGORY_MAP[c].icon || !w.CATEGORY_MAP[c].color) wrong.push("no such category: " + c);
// quick enough for a long list of records without a category
const t0 = performance.now();
for(let i = 0; i < 1500; i++) w.getCategoryMeta("和朋友去吃牛肉麵 " + i, "記得拿發票", null);
const ms = performance.now() - t0;
if(ms > 1500) wrong.push("1500 names took " + Math.round(ms) + " ms");
const t1 = performance.now();
for(let i = 0; i < 1500; i++) ctx.pick("和朋友去吃牛肉麵 " + i, null);
if(performance.now() - t1 > 1500) wrong.push("1500 names took " + Math.round(performance.now() - t1) + " ms with the extra words");
if(wrong.length){ console.error("FAILED\n" + wrong.join("\n")); process.exit(1); }
console.log(`category-test: ${n} names in the right category, 1500 names in ${Math.round(ms)} ms`);
