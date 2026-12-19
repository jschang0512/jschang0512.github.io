/* trip-core.js — row builders used by each trip's data.js (load before data.js) */
function T(mode,from,ft,to,tt,line,price,transfer){
  return {type:"transit",mode,from,ft,to,tt,line,price,transfer};
}
function A(tag,text,time,map){ return {type:"activity",tag,text,time,map}; }
function N(text){ return {type:"note",text}; }
function S(label){ return {type:"section",label}; }

/* ---- interface language: same choice as Splitbill and the group home (splitbill-lang) ----
   Trip content (place names, notes) stays as written; only the page's own words change.
   tl("還有 {0} 天出發", 3) → the text in the chosen language with {0}, {1}… filled in. */
const TRIP_LANG = (function(){
  try{
    const s = localStorage.getItem("splitbill-lang");
    if(s === "zh-Hant" || s === "ja" || s === "en") return s;
  }catch(e){}
  const n = (navigator.language || "").toLowerCase();
  return n.startsWith("ja") ? "ja" : n.startsWith("en") ? "en" : "zh-Hant";
})();
const TRIP_WORDS = {
  "旅程已結束": ["旅行は終了しました", "The trip is over"],
  "旅行中・第 {0} 天": ["旅行中・{0}日目", "On the trip · day {0}"],
  "明天出發": ["明日出発", "Leaving tomorrow"],
  "還有 {0} 天出發": ["出発まであと {0} 日", "{0} days to go"],
  "讀取中…": ["読み込み中…", "Loading…"],
  "匯率讀取失敗": ["為替レートを取得できません", "Couldn't load the exchange rate"],
  "淺色模式": ["ライトモード", "Light mode"],
  "深色模式": ["ダークモード", "Dark mode"],
  "淺色": ["ライト", "Light"],
  "深色": ["ダーク", "Dark"],
  "地圖": ["地図", "Map"],
  "下載優惠券PDF": ["クーポンPDF", "Coupon PDF"],
  "{0} 個行程": ["予定 {0} 件", "{0} stops"],
  "交通": ["交通費", "Fares"],
  "住宿：{0}": ["宿泊：{0}", "Staying at {0}"],
  "今日移動路線": ["今日のルート", "Today's route"],
  "放大地圖": ["地図を広げる", "Expand map"],
  "縮小地圖": ["地図を縮める", "Shrink map"],
  "這一天還沒有安排。": ["この日はまだ予定がありません。", "Nothing planned for this day yet."],
  "今晚住": ["今夜の宿", "Tonight"],
  "下一天": ["次の日", "Next day"],
  "行程最後一天": ["旅行の最終日", "Last day of the trip"],
  "行李清單": ["持ち物リスト", "Packing list"],
  "全部清空": ["すべてクリア", "Clear all"],
  "讀取天氣資料中…": ["天気を読み込み中…", "Loading the weather…"],
  "天氣預報": ["天気予報", "Weather"],
  "上午": ["午前", "Morning"],
  "下午": ["午後", "Afternoon"],
  "晚上": ["夜", "Evening"],
  "選一天": ["日を選ぶ", "Choose a day"],
  "點一天就看那天。": ["日付を押すとその日が見られます。", "Tap a day to see it."],
  "有顏色的日期": ["色つきの日付", "Coloured dates"],
  "是行程的日子。": ["は旅行の日です。", " are days of the trip. "],
  "{0} 起看得到行程第一天的天氣。": ["旅行初日の天気は {0} から見られます。", "The first day of the trip shows up from {0}. "],
  "{0}的預報": ["{0} の予報", "Forecast for {0}"],
  "天氣資料載入失敗，請確認網路連線後重新整理頁面。": ["天気を読み込めませんでした。接続を確認して再読み込みしてください。", "Couldn't load the weather. Check your connection and reload."],
  "行程": ["旅程", "Trip"],
  "每日行程": ["毎日の予定", "Day by day"],
  "航班": ["フライト", "Flights"],
  "住宿與聯絡": ["宿泊と連絡先", "Stays & contacts"],
  "出發前": ["出発前", "Before you go"],
  "天氣": ["天気", "Weather"],
  "在當地": ["現地で", "On the ground"],
  "美食地圖": ["グルメマップ", "Food map"],
  "租車自駕": ["レンタカー", "Car rental"],
  "地震": ["地震", "Earthquakes"],
  "旅費分帳": ["旅費の割り勘", "Split the costs"],
  "工具": ["ツール", "Tools"],
  "列印": ["印刷", "Print"],
  "行事曆": ["カレンダー", "Calendar"],
  "語言": ["言語", "Language"],
  "今天": ["今日", "Today"],
  "尚未訂票": ["未予約", "Not booked yet"],
  "下一班 {0}": ["次の便 {0}", "Next: {0}"],
  "航班都已結束": ["すべてのフライトが終了", "All flights done"],
  "今晚：{0}": ["今夜：{0}", "Tonight: {0}"],
  "{0} 間住宿": ["宿 {0} 件", "{0} stays"],
  "{0} / {1} 完成": ["{0} / {1} 完了", "{0} of {1} done"],
  "{0}美食・伴手禮": ["{0}のグルメ・お土産", "{0} food & souvenirs"],
  "取還車・注意事項": ["受け取り・返却・注意点", "Pick-up, return, tips"],
  "最近的地震": ["最近の地震", "Recent earthquakes"],
  "美食・伴手禮": ["グルメ・お土産", "Food & souvenirs"],
  "美食": ["グルメ", "Food"],
  "伴手禮": ["お土産", "Souvenirs"],
  "團員聯絡方式": ["メンバーの連絡先", "Group contacts"],
  "團員的電話只有群組成員看得到。": ["メンバーの電話番号はグループのメンバーだけが見られます。", "Phone numbers are visible to group members only."],
  "還沒有團員聯絡資訊。": ["メンバーの連絡先はまだありません。", "No contacts yet."],
  "住宿": ["宿泊", "Stays"],
  "住宿還沒訂好，訂好後會出現在這裡。": ["宿はまだ予約されていません。予約するとここに表示されます。", "No stays booked yet; they'll show here once booked."],
  "入住 {0}": ["チェックイン {0}", "Check-in {0}"],
  "退房 {0}": ["チェックアウト {0}", "Check-out {0}"],
  "給司機看": ["運転手に見せる", "Show the driver"],
  "查詢航班動態／時刻表 →": ["運航状況・時刻表 →", "Flight status & times →"],
  "航班資訊": ["フライト情報", "Flights"],
  "讀取地震資訊中…": ["地震情報を読み込み中…", "Loading earthquakes…"],
  "詳細列表（依時間近到遠）": ["一覧（新しい順）", "List (newest first)"],
  "地震資料載入失敗，請確認網路連線後重新整理頁面。": ["地震情報を読み込めませんでした。接続を確認して再読み込みしてください。", "Couldn't load earthquake data. Check your connection and reload."],
  "回群組首頁": ["グループのホームに戻る", "Back to group home"],
  "群組": ["グループ", "Group"],
  "← 回群組首頁": ["← グループのホームへ", "← Back to group home"],
  "選單": ["メニュー", "Menu"],
  "‹ 回到 DAY {0}": ["‹ DAY {0} に戻る", "‹ Back to day {0}"],
  "復原": ["元に戻す", "Undo"],
  "已複製": ["コピーしました", "Copied"],
  "已清空行李清單": ["持ち物リストをクリアしました", "Packing list cleared"],
  "已下載行事曆檔（{0} 個事件），打開即可加入行事曆": ["カレンダーファイルを保存しました（{0} 件）。開くと追加できます", "Calendar file saved ({0} events); open it to add them"],
  "離線中：顯示上次存下的行程": ["オフライン：前回保存した旅程を表示中", "Offline: showing the last saved trip"],
  "下一站": ["次", "Next"],
  "現在 {0}": ["現在 {0}", "Now {0}"],
  "約 {0}": ["約 {0}", "~{0}"],
  "移動：{0} → {1}": ["移動：{0} → {1}", "{0} → {1}"],
  "{0} 段": ["{0} 区間", "{0} legs"],
  "收起": ["閉じる", "Collapse"],
  "展開每一段": ["各区間を表示", "Show each leg"],
  "已結束": ["終了", "Done"],
  "複製 {0}": ["{0} をコピー", "Copy {0}"],
  "答對了！": ["正解！", "Correct!"],
  "不對喔，再想想～": ["違います、もう一度～", "Not quite, try again"],
  "輸入答案": ["答えを入力", "Your answer"],
  "解鎖": ["解除", "Unlock"],
  "鐵路": ["鉄道", "Train"], "巴士": ["バス", "Bus"], "步行": ["徒歩", "Walk"], "渡船": ["フェリー", "Ferry"],
  "纜車": ["ロープウェイ", "Cable car"], "船": ["船", "Boat"], "車": ["車", "Car"], "飛機": ["飛行機", "Flight"],
  "計程車": ["タクシー", "Taxi"], "地鐵": ["地下鉄", "Subway"], "新幹線": ["新幹線", "Shinkansen"]
};
function tl(zh, ...vals){
  const row = TRIP_WORDS[zh];
  const s = TRIP_LANG === "ja" && row ? row[0] : TRIP_LANG === "en" && row ? row[1] : zh;
  return s.replace(/\{(\d)\}/g, (_, n)=> vals[n] == null ? "" : vals[n]);
}
