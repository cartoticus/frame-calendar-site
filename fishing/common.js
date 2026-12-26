"use strict";
// Shared by the companion pages: the menu, the phone's own settings, weather helpers, and copying
// settings from the frame's backup in Google Tasks. Settings stay in this browser (localStorage).

const PAGES = [
  { id: "HOME", href: "./", label: "🏠 Home" },
  { id: "ASK", href: "ask.html", label: "🎤 Ask" },
  { id: "NOTE", href: "notes.html", label: "📝 Note" },
  { id: "HOLIDAYS", href: "holidays.html", label: "🎉 Holidays" },
  { id: "WEATHER", href: "weather.html", label: "🌦️ Weather" },
  { id: "FISHING", href: "fishing.html", label: "🎣 Fishing" },
  { id: "WORKOUT", href: "workout.html", label: "💪 Workout" },
  { id: "SPORTS", href: "sports.html", label: "🏆 Sports" },
  { id: "SETTINGS", href: "settings.html", label: "⚙️ Settings" },
];

const cfg = {
  get(k, def) { try { const v = localStorage.getItem("frame." + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem("frame." + k, JSON.stringify(v)); } catch (e) { /* storage full */ } },
};

/** The menu, in the frame's order when it has been copied from the frame. */
function navHtml(current) {
  const order = cfg.get("menuOrder", []);
  const pages = PAGES.slice(1).sort((a, b) => {
    const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const last = pages.filter(p => p.id === "SETTINGS"), rest = pages.filter(p => p.id !== "SETTINGS");
  return `<nav class="menu">${[PAGES[0], ...rest, ...last].map(p =>
    `<a href="${p.href}" data-id="${p.id}"${p.id === current ? ' class="on" aria-current="page"' : ""}>${p.label}</a>`).join("")}</nav>`;
}
/** Puts the menu into #nav and scrolls the current tab into view. */
function mountNav(current) {
  const el = document.getElementById("nav"); if (!el) return;
  el.outerHTML = navHtml(current);
  const nav = document.querySelector(".menu");
  const on = nav.querySelector("a.on"); if (on) nav.scrollLeft = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  dragMenu(nav);
}
/** Long-press a tab, then slide it left or right to move it. The order is saved on this phone. */
function dragMenu(nav) {
  let timer = 0, tab = null, startX = 0, startY = 0, dragging = false, moved = false, scroller = 0;
  const save = () => cfg.set("menuOrder", [...nav.querySelectorAll("a")].map(a => a.dataset.id));
  const down = (target, x, y) => {
    const a = target.closest && target.closest("a"); if (!a) return;
    tab = a; startX = x; startY = y; moved = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!tab || a.dataset.id === "HOME") { tab = null; return; } // Home stays first
      dragging = true; a.classList.add("lift"); nav.classList.add("dragging");
      if (navigator.vibrate) navigator.vibrate(30);
    }, 450);
  };
  const move = (x, y) => {
    if (!tab) return false;
    if (!dragging) { if (Math.abs(x - startX) > 8 || Math.abs(y - startY) > 8) { clearTimeout(timer); tab = null; } return false; }
    moved = true;
    const r = nav.getBoundingClientRect();
    clearInterval(scroller);
    if (x < r.left + 30) scroller = setInterval(() => { nav.scrollLeft -= 8; }, 16);
    else if (x > r.right - 30) scroller = setInterval(() => { nav.scrollLeft += 8; }, 16);
    for (const o of nav.querySelectorAll("a")) {
      if (o === tab || o.dataset.id === "HOME") continue;
      const b = o.getBoundingClientRect();
      if (x > b.left && x < b.right) { nav.insertBefore(tab, x < b.left + b.width / 2 ? o : o.nextSibling); break; }
    }
    return true;
  };
  const up = () => {
    clearTimeout(timer); clearInterval(scroller);
    if (dragging) { tab.classList.remove("lift"); nav.classList.remove("dragging"); save(); }
    dragging = false; tab = null;
  };
  nav.addEventListener("touchstart", e => down(e.target, e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  nav.addEventListener("touchmove", e => { if (move(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault(); }, { passive: false });
  nav.addEventListener("touchend", e => { if (dragging) e.preventDefault(); up(); });
  nav.addEventListener("touchcancel", up);
  nav.addEventListener("mousedown", e => down(e.target, e.clientX, e.clientY));
  window.addEventListener("mousemove", e => move(e.clientX, e.clientY));
  window.addEventListener("mouseup", up);
  nav.addEventListener("contextmenu", e => e.preventDefault());
  nav.addEventListener("dragstart", e => e.preventDefault());
  nav.addEventListener("click", e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}

const escH = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
async function getJSON(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const timeOf = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

// ---------- places (weather zips; the first is home) ----------
const HOME_PLACE = { zip: "01230", name: "Great Barrington, MA", lat: 42.19592, lon: -73.36206 };
const ST = { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY", "District of Columbia": "DC" };
const places = () => { const p = cfg.get("places", null); return p && p.length ? p : [HOME_PLACE]; };
async function findPlace(zip) {
  try {
    const res = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${zip}&count=10&countryCode=US&language=en&format=json`);
    for (const r of res.results || []) if ((r.postcodes || []).includes(zip))
      return { zip, name: r.name + (r.admin1 ? ", " + (ST[r.admin1] || r.admin1) : ""), lat: r.latitude, lon: r.longitude };
  } catch (e) { /* try the backup */ }
  try {
    const res = await getJSON(`https://api.zippopotam.us/us/${zip}`), pl = res.places[0];
    return { zip, name: `${pl["place name"]}, ${pl["state abbreviation"]}`, lat: +pl.latitude, lon: +pl.longitude };
  } catch (e) { return null; }
}

// ---------- weather (same request and wording as the frame's Weather.kt) ----------
function describeWx(code, isDay = true) {
  const m = { 0: [isDay ? "☀️" : "🌙", "Clear"], 1: [isDay ? "🌤️" : "🌙", "Mostly clear"], 2: ["⛅", "Partly cloudy"], 3: ["☁️", "Cloudy"],
    45: ["🌫️", "Fog"], 48: ["🌫️", "Fog"], 51: ["🌦️", "Drizzle"], 53: ["🌦️", "Drizzle"], 55: ["🌦️", "Drizzle"], 56: ["🌧️", "Freezing drizzle"], 57: ["🌧️", "Freezing drizzle"],
    61: ["🌧️", "Rain"], 63: ["🌧️", "Rain"], 65: ["🌧️", "Heavy rain"], 66: ["🌧️", "Freezing rain"], 67: ["🌧️", "Freezing rain"],
    71: ["🌨️", "Snow"], 73: ["🌨️", "Snow"], 75: ["❄️", "Heavy snow"], 77: ["🌨️", "Snow grains"], 80: ["🌦️", "Showers"], 81: ["🌦️", "Showers"], 82: ["🌦️", "Showers"],
    85: ["🌨️", "Snow showers"], 86: ["🌨️", "Snow showers"], 95: ["⛈️", "Thunderstorms"], 96: ["⛈️", "Storms with hail"], 99: ["⛈️", "Storms with hail"] };
  return m[code] || ["🌡️", "—"];
}
const amountWx = (precip, snow) => snow >= 0.1 ? `${snow.toFixed(1)}" snow` : precip >= 0.01 ? `${precip.toFixed(2)}" rain` : "";
/** Forecast for a place, kept for 10 minutes (and shown from the last copy when offline). */
async function forecast(p, force) {
  const k = "wx." + p.zip, old = cfg.get(k, null);
  if (!force && old && Date.now() - old.at < 10 * 60000) return old;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}` +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day" +
    "&hourly=temperature_2m,weather_code,precipitation_probability,precipitation,snowfall,is_day" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,wind_gusts_10m_max,sunrise,sunset" +
    "&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto&forecast_days=7";
  try { const j = await getJSON(url); j.at = Date.now(); cfg.set(k, j); return j; }
  catch (e) { if (old) { old.stale = true; return old; } throw e; }
}
/** Official National Weather Service alerts for a place. */
async function nwsAlerts(p) {
  const j = await getJSON(`https://api.weather.gov/alerts/active?point=${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, { headers: { Accept: "application/geo+json" } });
  return (j.features || []).map(f => f.properties).filter(a => a && a.status !== "Test");
}

// ---------- copy settings from the frame ----------
/** Reads the newest "Frame backup" task (needs the Tasks sign-in) and copies the frame's choices to this phone. */
async function copyFromFrame() {
  const lists = await api("/users/@me/lists?maxResults=100");
  const list = (lists.items || []).find(l => l.title.trim().toLowerCase() === "frame backup");
  if (!list) throw new Error('No "Frame backup" list yet. On the frame, open Settings and tap Back up now.');
  const res = await api(`/lists/${list.id}/tasks?showCompleted=true&showHidden=true&maxResults=100`);
  const t = (res.items || []).filter(x => (x.notes || "").startsWith("FRAMEBACKUP1:")).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""))[0];
  if (!t) throw new Error("The frame's backup list is empty.");
  const bytes = Uint8Array.from(atob(t.notes.slice(13).replace(/\s/g, "")), c => c.charCodeAt(0));
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  const b = JSON.parse(text), fp = b.frame_prefs || {}, wx = b.weather || {};
  const val = (o, k) => { const v = o[k]; return v == null ? undefined : ("s" in v ? v.s : "b" in v ? v.b : "i" in v ? v.i : "l" in v ? v.l : "f" in v ? v.f : v.ss); };
  if (val(fp, "followed_teams")) cfg.set("teams", val(fp, "followed_teams"));
  if (val(fp, "menu_order")) { const o = val(fp, "menu_order").split(",").filter(Boolean); cfg.set("menuOrder", o); cfg.set("frameMenuOrder", o); }
  if (val(fp, "main_account_name")) cfg.set("mainName", val(fp, "main_account_name"));
  if (val(fp, "week_start")) cfg.set("weekStart", val(fp, "week_start"));
  const zips = (val(wx, "zips") || "").split(",").filter(Boolean), got = [];
  for (const z of zips) {
    const raw = val(wx, "place_" + z); let p = null;
    try { if (raw) { const o = JSON.parse(raw); p = { zip: z, name: o.name, lat: o.lat, lon: o.lon }; } } catch (e) { /* look it up */ }
    p = p || await findPlace(z); if (p) got.push(p);
  }
  if (got.length) cfg.set("places", got);
  cfg.set("copiedAt", b.at || Date.now());
  return { at: new Date(b.at || Date.now()), places: got.length, teams: (val(fp, "followed_teams") || []).length };
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
