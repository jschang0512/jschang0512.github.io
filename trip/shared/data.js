/* ============================================================
   data.js for trips made on the group home (/group/). They have no folder of
   their own: this file only holds defaults, and engine/cloud.js fills in the
   days, places, flights, contacts, packing list, weather cities and TRIP
   (title, dests, dateRange, departISO) from the cloud copy before the engine runs.
   ============================================================ */

const TRIP = {
  key: "trip-shared",            // replaced with trip-<slug> by cloud.js
  dests: [],
  dateRange: "",
  departISO: "2030-01-01T08:00:00+08:00",     // countdown target (from the cloud copy)
  sun: true,                     // show sunrise/sunset on each day
  food: null,                    // null = no food map page; or { city: "城市A" } and fill FOOD_AREAS
  couponFile: null,              // PDF in this folder for INFO[...].coupon entries
  contactsGate: null,            // optional quiz before contacts show: { question: "…", answer: "…" }
  branch: null,                  // e.g. { fromDay: 3 } — from that day on the route map uses colors.branch
  colors: {
    route: "#33518A",
    branch: "#A65D2E",
    shindo3: "#33518A",          // earthquake markers, 震度3・4
    shindo1: "#8FA3CC",          // earthquake markers, 震度1・2
    confetti: ["#6E86B8", "#D9A73B", "#33518A", "#F0DDB0"]
  },
  weatherNote: "氣象預報僅能顯示最近約16天，建議出發前一週再回來查看最新預報。資料來源：Open-Meteo。",
  quake: {
    title: "日本地震資訊",
    mapLabel: "日本震央位置圖",
    region: "日本",
    note: "僅顯示日本附近的近期地震，供旅途中參考，<b>不是</b>緊急地震速報或警報系統。若人在日本遇到地震，請以手機的「緊急速報メール」及當地廣播為準。",
    bbox: { latMin: 24, latMax: 46, lngMin: 122, lngMax: 146 },
    center: [36.2, 138.2]
  },
  // a string, or a function that receives the total passenger count
  flightsNote: "時間皆為當地時間，已標註時區（台灣 UTC+8／日本 UTC+9，時差1小時）。",
};

const MODE = {
  air:   {color:"var(--air)",   icon:"✈️", label:"飛機"},
  rail:  {color:"var(--rail)",  icon:"🚃", label:"鐵路"},
  bus:   {color:"var(--bus)",   icon:"🚌", label:"巴士"},
  boat:  {color:"var(--boat)",  icon:"⛴",  label:"船"},
  cable: {color:"var(--cable)", icon:"🚡", label:"纜車"},
  walk:  {color:"var(--walk)",  icon:"🚶", label:"步行"},
  car:   {color:"var(--car)",   icon:"🚕", label:"車"}
};

const TAG = {
  meal:{icon:"🍽"}, sight:{icon:"🏯"}, shop:{icon:"🛍"}, view:{icon:"🌄"}, onsen:{icon:"♨"}, hotel:{icon:"🏨"}, fire:{icon:"🎆"}
};

// exact Google Maps links for places whose plain-name search lands on the wrong spot
const MAP_URL_OVERRIDE = {};

// everything below is filled from the cloud copy
const INFO = {};

const days = [];

const PACKING = [];
const WEATHER_CITIES = [];

// CONTACTS {name, phone, fb?}; LODGING {city, name, addr}
const CONTACTS = [];
const LODGING = [];

// entries: [] with a pending note until the flight is booked; pax is optional
const FLIGHTS = [];

// [lat, lng] for every place name used above — this draws the day maps
const COORDS = {};

// free-form page; keep the section id and the day-head block
function buildDrivingPage(){
  return `<section class="day-page" id="page-driving">
    <div class="day-head">
      <div class="dnum mono">🚗</div>
      <div class="dmeta">
        <div class="ddate">SELF-DRIVE INFO</div>
        <div class="dtitle">租車自駕資訊</div>
      </div>
    </div>
    <p class="wx-note">這趟沒有租車自駕資訊。</p>
  </section>`;
}

// food map page (only used when TRIP.food is set) — copy the shape from ../fukuoka/data.js
const FOOD_AREAS = [];
