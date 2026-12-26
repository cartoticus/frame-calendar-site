"use strict";
// Phone version of the frame's Fishing page. Everything is worked out on the phone;
// settings live only in this browser (localStorage). No sign-in, no personal data.

const DEFAULT_PLACE = { zip: "01230", name: "Great Barrington, MA", lat: 42.19592, lon: -73.36206 };
const DEFAULT_GAUGES = ["01197500", "01198000"];
const STATS_MAX_AGE = 30 * 24 * HOUR;

const store = {
  get(k, def) { try { const v = localStorage.getItem("fish." + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem("fish." + k, JSON.stringify(v)); } catch (e) { /* storage full: skip cache */ } },
};
const state = {
  place: store.get("place", DEFAULT_PLACE),
  gauges: store.get("gauges", DEFAULT_GAUGES),
  weather: store.get("weather", null),
  rivers: store.get("rivers", null),
  month: midnight(new Date()),
  open: new Set(),
  river: new URLSearchParams(location.search).get("river") || store.get("river", null),
  status: "",
};
state.month.setDate(1);

// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const t = d => d ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "—";
const fish = n => "🐟".repeat(n) + "·".repeat(4 - n);
const ratingWord = n => ({ 4: "Excellent", 3: "Good", 2: "Fair" }[n] || "Slow");
const titleCase = s => s.toLowerCase().split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").replace(/, (\w\w)$/, (m, st) => ", " + st.toUpperCase());
const fmt = (v, digits) => v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const inHgOf = hpa => hpa * 0.02953;
const arrowOf = w => w.startsWith("falling") ? "↓" : w.startsWith("rising") ? "↑" : "→";
function until(ms) {
  const m = Math.round(ms / MIN); if (m < 60) return `${m} minute${m === 1 ? "" : "s"}`;
  const h = Math.floor(m / 60), r = m % 60;
  return `${h} hour${h === 1 ? "" : "s"}` + (r ? ` ${r} minute${r === 1 ? "" : "s"}` : "");
}

async function getJson(url) { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }
async function getText(url) { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); }

// ---------- data ----------
async function fetchWeather() {
  const p = state.place;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}` +
    "&hourly=pressure_msl,wind_speed_10m,temperature_2m,cloud_cover" +
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,snowfall_sum" +
    "&past_days=1&forecast_days=16&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto";
  state.weather = await getJson(url);
  store.set("weather", state.weather);
}

async function refreshStats(site, param) {
  const key = `stats.${site}.${param}`, old = store.get(key, null);
  if (old && Date.now() - old.saved < STATS_MAX_AGE) return;
  try {
    let j = null;
    if (param === "00060") {
      try { j = River.parseStat(await getText(`https://waterservices.usgs.gov/nwis/stat/?format=rdb&sites=${site}&statReportType=daily&statTypeCd=all&parameterCd=${param}`)); }
      catch (e) { j = null; }
    }
    if (!j) {
      const start = new Date(); start.setFullYear(start.getFullYear() - 10);
      const ds = start.toISOString().slice(0, 10);
      j = River.parseDv(await getJson(`https://waterservices.usgs.gov/nwis/dv/?format=json&sites=${site}&parameterCd=${param}&statCd=00003&startDT=${ds}`));
    }
    if (j) { j.saved = Date.now(); store.set(key, j); }
  } catch (e) { console.warn("stats", site, param, e); }
}
const normals = (site, param) => River.forDate(store.get(`stats.${site}.${param}`, null), new Date());

async function fetchRivers() {
  await Promise.all(state.gauges.flatMap(g => [refreshStats(g, "00060"), refreshStats(g, "00065")]));
  const j = await getJson(`https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${state.gauges.join(",")}&parameterCd=00060,00010,00065&siteStatus=all`);
  state.rivers = River.parseIv(j, state.gauges);
  store.set("rivers", state.rivers);
}

async function refresh() {
  state.status = "Updating…"; render();
  const results = await Promise.allSettled([fetchWeather(), fetchRivers()]);
  const failed = results.filter(r => r.status === "rejected").length;
  state.status = failed ? (navigator.onLine ? "Some readings couldn't be updated; showing the last ones saved." : "Offline: showing the last readings saved.")
    : "Updated " + t(new Date());
  render();
}

// ---------- explanations (shown under ⓘ and read aloud) ----------
function todayParts() {
  const d = Fishing.day(new Date(), state.place, state.weather);
  const c = state.weather ? Fishing.conditionsNow(state.weather) : null;
  return { d, c };
}

function explainRating(d, label = "Today") {
  const lines = [`${label} is rated ${ratingWord(d.rating)}, ${d.rating} out of 4 fish.`,
    "Every day starts at 1 fish. Points are added or taken away like this:"];
  const pts = [];
  if (d.daysFromNewOrFull <= 1.5) pts.push("Plus 2: within a day and a half of a new or full moon, when feeding is usually strongest.");
  else if (d.daysFromNewOrFull <= 3.5) pts.push("Plus 1: within a few days of a new or full moon.");
  else pts.push(`No moon bonus: we are about ${Math.round(d.daysFromNewOrFull)} days from the nearest new or full moon.`);
  if (d.reasons.includes("A major period lines up with sunrise or sunset")) pts.push("Plus 1: a major feeding period lines up with sunrise or sunset, the two best times of day anyway.");
  else pts.push("No dawn or dusk bonus: the major periods don't line up with sunrise or sunset that day.");
  if (d.pressureChange == null) pts.push("Pressure: no forecast for that day yet.");
  else {
    const w = Fishing.trendWord(d.pressureChange);
    pts.push(w.startsWith("falling") ? `Plus 1: the barometer is ${w}, which often gets fish feeding.`
      : w === "rising fast" ? "Minus 1: the barometer is rising fast, which usually shuts fish down for a day or so."
      : `No change: the barometer is ${w}.`);
  }
  if (d.maxWind != null) pts.push(d.maxWind >= 20 ? `Minus 1: wind up to ${d.maxWind} mph makes fishing hard.` : `Wind is fine, up to ${d.maxWind} mph.`);
  return lines.concat(pts);
}

/** The next feeding period (today or tomorrow) that rates Fair or better, or "". */
function nextWindow(d, river, now) {
  const tm = Fishing.day(addDays(now, 1), state.place, state.weather);
  for (const [day, label] of [[d, ""], [tm, "tomorrow "]]) for (const p of day.periods) {
    if (p.end <= now) continue;
    const mid = new Date((+p.start + +p.end) / 2), v = Fishing.nowVerdict(day, null, river, mid);
    if (v.word !== "Poor" && !v.dark && mid > now) return { p, label, v };
  }
  return null;
}
function nextBetter(d, river, now) {
  const n = nextWindow(d, river, now);
  return n ? `<p class="dim">Next better window: ${n.label}${t(n.p.start)} – ${t(n.p.end)} (${n.p.major ? "major" : "minor"} period, ${n.v.word.toLowerCase()})</p>` : "";
}
function explainNow(v, d) {
  const out = [`Right now is a ${v.word.toLowerCase()} time to fish. Today is rated ${ratingWord(d.rating).toLowerCase()}, ${d.rating} out of 4 fish.`];
  for (const x of v.plus) out.push("Helping: " + x + ".");
  for (const x of v.minus) out.push("Hurting: " + x + ".");
  out.push("How it's worked out: it starts from today's rating of 1 to 4 fish. Being inside a major feeding period adds 1, a minor one adds a half, and being within an hour of sunrise or sunset adds a half.",
    "Darkness takes 1 away. Pressure that is falling adds 1, and pressure rising fast or very high takes 1 away. Wind of 20 miles an hour or more takes 1 away.",
    "A river much above normal takes 1 away, because high muddy water is hard to fish. Much below normal takes a half away.",
    "4 or more is good, 2 and a half or more is fair, and anything lower is poor.");
  return out;
}

function explainPeriods(d) {
  const now = new Date();
  const out = ["Solunar theory says fish feed more at set times each day, driven by the moon.",
    "A major period (★, 2 hours) is centered on the moon passing straight overhead or straight underneath.",
    "A minor period (☆, 1 hour) is centered on moonrise or moonset.",
    "They matter most when they land near sunrise or sunset."];
  const active = d.periods.find(p => now >= p.start && now < p.end);
  if (active) out.push(`Right now you are in a ${active.major ? "major" : "minor"} period, until ${t(active.end)}.`);
  let next = d.periods.find(p => p.start > now);
  if (!next) {
    const tm = Fishing.day(addDays(new Date(), 1), state.place, null);
    next = tm.periods[0]; if (next) next = { ...next, tomorrow: true };
  }
  if (next) out.push(`Next up: a ${next.major ? "major" : "minor"} period ${next.tomorrow ? "tomorrow " : ""}from ${t(next.start)} to ${t(next.end)}, starting in ${until(next.start - now)}.`);
  return out;
}

function explainMoon(d) {
  const toward = d.phase < 0.5 ? "growing toward full" : "shrinking toward new";
  const out = [`The moon is a ${d.moonName.toLowerCase()}, ${d.illumination} percent lit and ${toward}.`,
    `It is about ${fmt(d.daysFromNewOrFull, 1)} days from the nearest new or full moon.`,
    "Around new and full moon the sun and moon pull in line. Many anglers find fish feed hardest in the few days either side."];
  if (d.moonName === "Full moon" || d.moonName === "Waxing gibbous" || d.moonName === "Waning gibbous")
    out.push("On bright moonlit nights fish can feed after dark, so early mornings may be a bit slower.");
  out.push(`Sun up ${t(d.sunrise)}, down ${t(d.sunset)}. Moon rises ${t(d.moonrise)} and sets ${t(d.moonset)}.`);
  return out;
}

function explainPressure(c) {
  if (!c) return ["No pressure reading yet."];
  const inHg = inHgOf(c.pressureHpa), w = Fishing.trendWord(c.trend), zone = Fishing.pressureZone(inHg);
  const [verdict, why] = Fishing.pressureVerdict(inHg, c.trend);
  const hg = Math.abs(c.trend) * 0.02953;
  const out = [`The barometer reads ${fmt(inHg, 2)} inches at sea level, which is ${zone.toLowerCase()}.`,
    `Over the last 6 hours it has ${w === "steady" ? "stayed steady" : (c.trend < 0 ? "dropped " : "climbed ") + fmt(hg, 2) + " inches, so it is " + w}.`,
    `Verdict: ${verdict}. ${why}.`,
    "The normal range is about 29.80 to 30.20 inches. The direction it is moving matters more than the number: falling is good for fishing, steady is normal, rising slowly slows fishing, and rising fast is poor."];
  const tip = { Best: "Good time to be out. Fish are likely active, so cover water with moving lures.",
    Good: "Normal day. Fish your usual spots and patterns.",
    Fair: "Fish may be picky. Slow down a little.",
    Poor: "Fish are likely deep and sluggish. Go slow, fish deeper, and use smaller baits." }[verdict];
  out.push(tip);
  return out;
}

function explainConditions(c) {
  if (!c) return ["Waiting for weather."];
  const out = [`Air is ${c.airF} degrees, wind ${c.windMph} miles an hour, clouds ${c.cloud} percent.`];
  if (c.windMph >= 20) out.push("That is a lot of wind: casting and boat control get hard. Fish the sheltered side.");
  else if (c.windMph >= 8) out.push("A light chop is good. It cuts light and pushes bait toward the downwind bank, so fish that side.");
  else out.push("Calm water is clear and bright, so fish can be wary. Use longer casts and lighter line.");
  if (c.cloud >= 70) out.push("Cloudy skies keep fish shallower and more willing to bite through the day.");
  else if (c.cloud <= 20) out.push("Bright sun pushes fish toward shade and deeper water. Early and late will be best.");
  if (c.airF <= 35) out.push("It is cold. Fish are slow, so fish slowly near the bottom in the warmest part of the afternoon.");
  return out;
}

function riverMeaning(cls) {
  return {
    "Much above normal": "The river is running high and fast, likely muddy. Fish the slow edges and eddies, and be careful wading, or skip it.",
    "Above normal": "Higher than usual, probably stained. Fish hug the banks and slower seams. Bigger, darker flies and lures show up better.",
    "Normal": "A normal level for this time of year. Good, fishable water.",
    "Below normal": "Lower and clearer than usual. Fish are spookier, so approach quietly and fish deeper pools and riffles.",
    "Much below normal": "Very low. Fish crowd into deep pools and stress easily, especially when it is warm. Fish early and go light.",
  }[cls] || "";
}

function explainRiver(r) {
  const name = titleCase(r.name);
  const out = [];
  const nf = normals(r.site, "00060"), nh = normals(r.site, "00065");
  if (r.flow != null) {
    let s = `${name}: flow is ${fmt(r.flow, 0)} cubic feet per second`;
    if (nf) { const cls = River.classify(r.flow, nf); s += `, which is ${cls.toLowerCase()} for today's date. Typical is ${fmt(nf.p25, 0)} to ${fmt(nf.p75, 0)}. ${riverMeaning(cls)}`; }
    else s += ". There is no history to compare it with yet.";
    out.push(s);
  } else out.push(`${name}: no flow reading right now.`);
  if (r.height != null) {
    let s = `Water height is ${fmt(r.height, 2)} feet on the gauge`;
    if (nh) s += `, ${River.classify(r.height, nh).toLowerCase()} (typical ${fmt(nh.p25, 2)} to ${fmt(nh.p75, 2)} feet).`;
    else s += ".";
    out.push(s);
  }
  if (r.temp != null) {
    const w = Math.round(r.temp);
    out.push(`Water is ${w} degrees. ` + (w < 45 ? "Cold water: trout are sluggish, so fish slow and deep in the middle of the day."
      : w <= 65 ? "A good range for trout." : w <= 68 ? "Getting warm for trout. Fish early in the morning."
      : "Too warm for trout. Please give them a break; catch and release is hard on them now."));
  }
  return out;
}

function explainWeek() {
  return ["Each day shows the moon, the rating out of 4 fish, and the middle of each major period.",
    "Ratings include the pressure and wind forecast, so they can change as the forecast changes. Tap a day to see its full outlook."];
}
function explainMonth() {
  return ["Days within the 16-day weather forecast are rated with the moon plus the pressure and wind forecast. Days further out are rated on the moon and solunar times alone.",
    "Look for clusters of good days around new and full moons to plan trips. Tap any day to see its full outlook."];
}

function summarySpeech() {
  const { d, c } = todayParts();
  const rv = (state.rivers || []).find(x => x.site === currentRiver()), rn = rv && rv.flow != null ? normals(rv.site, "00060") : null;
  const nv = Fishing.nowVerdict(d, c, rn ? River.classify(rv.flow, rn) : null);
  const parts = [`Fishing for ${state.place.name}.`, `Right now is a ${nv.word.toLowerCase()} time to fish.`, explainRating(d)[0]];
  parts.push(`The moon is a ${d.moonName.toLowerCase()}, ${d.illumination} percent lit.`);
  if (c) {
    const inHg = inHgOf(c.pressureHpa), [verdict, why] = Fishing.pressureVerdict(inHg, c.trend);
    parts.push(`Pressure is ${fmt(inHg, 2)} and ${Fishing.trendWord(c.trend)}. That's ${verdict.toLowerCase()} for fishing. ${why}.`);
    parts.push(`It's ${c.airF} degrees with ${c.windMph} mile an hour wind.`);
  }
  parts.push(explainPeriods(d).slice(4).join(" "));
  for (const r of (state.rivers || []).filter(x => x.site === currentRiver())) {
    const nf = normals(r.site, "00060");
    if (r.flow != null) parts.push(`The ${titleCase(r.name).replace(/ (Near|At) .*/, "")} is at ${fmt(r.flow, 0)} cubic feet per second` + (nf ? `, ${River.classify(r.flow, nf).toLowerCase()}.` : "."));
  }
  return parts.join(" ");
}

// ---------- look-ahead: one day's outlook ----------
const pad2 = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
function lastForecastDay() {
  const h = state.weather && state.weather.hourly && state.weather.hourly.time;
  return h && h.length ? midnight(new Date(h[h.length - 1])) : null;
}
const inForecast = date => { const l = lastForecastDay(); return !!l && midnight(date) <= l; };

function outlook(date) {
  const d = Fishing.day(date, state.place, state.weather);
  const w = state.weather, fc = inForecast(date);
  const label = sameDay(date, new Date()) ? "Today" : date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const o = { d, label, fc, lines: [] };
  if (fc) {
    const p = hourly(w, "pressure_msl").filter(([t]) => sameDay(t, date));
    const mid = p.find(([t]) => t.getHours() === 12) || p[Math.floor(p.length / 2)];
    if (mid) {
      o.inHg = inHgOf(mid[1]);
      const ch = d.pressureChange ?? 0;
      o.trend = Fishing.trendWord(ch);
      [o.verdict, o.why] = Fishing.pressureVerdict(o.inHg, ch);
    }
    const dl = w.daily, i = dl && dl.time ? dl.time.indexOf(ymd(date)) : -1;
    if (i >= 0) {
      o.hi = dl.temperature_2m_max[i]; o.lo = dl.temperature_2m_min[i];
      o.rain = dl.precipitation_sum[i]; o.rainChance = dl.precipitation_probability_max[i];
      o.gust = dl.wind_gusts_10m_max ? dl.wind_gusts_10m_max[i] : null; o.snow = dl.snowfall_sum ? dl.snowfall_sum[i] : null;
    }
    o.wind = d.maxWind;
  }
  const L = o.lines;
  L.push(...explainRating(d, label));
  if (o.inHg != null) L.push(`Pressure around midday: ${fmt(o.inHg, 2)} inches, ${Fishing.pressureZone(o.inHg).toLowerCase()}, ${o.trend} through the day. ${o.verdict}: ${o.why}.`);
  if (o.hi != null) L.push(`High ${Math.round(o.hi)}, low ${Math.round(o.lo)} degrees.` +
    (o.rain != null ? ` Rain ${o.rain > 0 ? fmt(o.rain, 2) + " inches" : "none expected"}` + (o.rainChance != null ? ` (${o.rainChance} percent chance).` : ".") : ""));
  if (o.gust != null) L.push(`Wind up to ${o.wind} miles an hour, gusts to ${Math.round(o.gust)}.` + (o.snow > 0 ? ` Snow ${fmt(o.snow, 1)} inches.` : ""));
  const rv = (state.rivers || []).find(x => x.site === currentRiver());
  if (rv && rv.flow != null) {
    const n = River.forDate(store.get(`stats.${rv.site}.00060`, null), date);
    L.push(`${shortName(rv)}: there's no official river forecast for this gauge. It is ${fmt(rv.flow, 0)} cubic feet per second now` +
      (n ? `; normal for that date is ${fmt(n.p25, 0)} to ${fmt(n.p75, 0)}.` : "."));
  }
  if (!fc) L.push("This day is past the 16-day weather forecast, so it is rated on the moon and solunar times only. Check back closer to the day for pressure and wind.");
  else if (midnight(date) - midnight(new Date()) > 7 * 86400000) L.push("This is more than a week out, so the weather can still change. Check again closer to the day.");
  L.push(`Moon: ${d.moonName.toLowerCase()}, ${d.illumination} percent lit. Sun up ${t(d.sunrise)}, down ${t(d.sunset)}.`);
  const maj = d.periods.filter(p => p.major).map(p => `${t(p.start)} to ${t(p.end)}`);
  const min = d.periods.filter(p => !p.major).map(p => `${t(p.start)} to ${t(p.end)}`);
  if (maj.length) L.push(`Major periods: ${maj.join(" and ")}.`);
  if (min.length) L.push(`Minor periods: ${min.join(" and ")}.`);
  return o;
}

function openOutlook(ds) {
  const [y, m, dd] = ds.split("-").map(Number);
  const date = new Date(y, m - 1, dd), o = outlook(date), d = o.d;
  explainers.outlook = () => o.lines;
  const g = o.inHg != null ? `<p><b>${fmt(o.inHg, 2)} inHg ${arrowOf(o.trend)} ${o.trend}</b> · <b class="v-${o.verdict.toLowerCase()}">Pressure: ${o.verdict}</b></p>` : "";
  const wx = o.hi != null ? `<p class="dim">🌡️ ${Math.round(o.hi)}° / ${Math.round(o.lo)}° · 💨 up to ${o.wind ?? "?"} mph${o.gust != null ? `, gusts ${Math.round(o.gust)}` : ""}${o.snow > 0 ? ` · ❄️ ${fmt(o.snow, 1)} in` : ""} · 🌧️ ${o.rain > 0 ? fmt(o.rain, 2) + " in" : "dry"}${o.rainChance != null ? ` (${o.rainChance}%)` : ""}</p>` : "";
  $("#outlook .body").innerHTML = `
    <h2>${esc(o.label)}</h2>
    <div class="today"><div class="moon">${d.moonEmoji}</div><div>
      <div class="rating">${ratingWord(d.rating)} <span>${fish(d.rating)}</span></div>
      <div class="dim">${d.moonName} · ${d.illumination}% lit</div>
      <div class="dim">☀️ ${t(d.sunrise)} – ${t(d.sunset)}<br>🌙 rise ${t(d.moonrise)} · set ${t(d.moonset)}</div></div></div>
    ${g}${wx}
    ${o.fc ? "" : `<p class="note">Beyond the 16-day forecast: rated on moon and solunar times only.</p>`}
    <ul class="periods">${d.periods.map(p => `<li>${p.major ? "★ Major" : "☆ Minor"} <span>${t(p.start)} – ${t(p.end)}</span></li>`).join("")}</ul>
    <div class="explain">${o.lines.map(l => `<p>${esc(l)}</p>`).join("")}</div>`;
  const dlg = $("#outlook");
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}

// ---------- speech ----------
let speakingId = null;
function speak(id, text) {
  if (!("speechSynthesis" in window)) { alertBox("This phone's browser can't read aloud."); return; }
  const synth = window.speechSynthesis;
  const was = speakingId;
  synth.cancel(); speakingId = null; markSpeaking();
  if (was === id) return; // second tap stops
  const u = new SpeechSynthesisUtterance(text.replace(/[★☆🐟·]/g, "").replace(/ – /g, " to "));
  u.lang = "en-US"; u.rate = 0.95;
  const v = synth.getVoices().find(v => v.lang === "en-US" && /google|natural/i.test(v.name)) || synth.getVoices().find(v => v.lang === "en-US");
  if (v) u.voice = v;
  u.onend = u.onerror = () => { if (speakingId === id) { speakingId = null; markSpeaking(); } };
  speakingId = id; markSpeaking();
  synth.speak(u);
}
function markSpeaking() {
  document.querySelectorAll("[data-speak]").forEach(b => b.classList.toggle("on", b.dataset.speak === speakingId));
}
function alertBox(msg) { state.status = msg; render(); }

// ---------- rendering ----------
const KNOWN = { "01197500": "Housatonic", "01198000": "Green" };
const shortName = r => titleCase(r.name).replace(/ (Near|At|Above|Below) .*/i, "");
const currentRiver = () => state.gauges.includes(state.river) ? state.river : state.gauges[0];
const explainers = {};
function card(id, title, inner, explain) {
  explainers[id] = explain;
  const open = state.open.has(id);
  return `<section class="card" id="c-${id}">
    <div class="head"><h2>${title}</h2>
      <button class="icon ${open ? "on" : ""}" data-explain="${id}" aria-label="Explain">ⓘ</button>
      <button class="icon" data-speak="${id}" aria-label="Read aloud">🔊</button></div>
    ${inner}
    ${open ? `<div class="explain">${explain().map(l => `<p>${esc(l)}</p>`).join("")}</div>` : ""}
  </section>`;
}

function pressureGauge(c) {
  const lo = 29.2, hi = 30.8;
  const x = v => ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo) * 100).toFixed(2) + "%";
  const inHg = inHgOf(c.pressureHpa), w = Fishing.trendWord(c.trend);
  const [verdict, why] = Fishing.pressureVerdict(inHg, c.trend);
  const zones = [[29.2, 29.6, "poor"], [29.6, 29.8, "fair"], [29.8, 30.2, "ideal"], [30.2, 30.5, "fair"], [30.5, 30.8, "poor"]];
  const steps = [["falling fast", "↓↓", "good"], ["falling", "↓", "good"], ["steady", "→", "neutral"], ["rising", "↑", "slow"], ["rising fast", "↑↑", "poor"]];
  const trend = `<div class="trend">${steps.map(([k, a, e]) => `<span class="t-${e}${k === w ? " on" : ""}">${a} ${k}</span>`).join("")}</div>`;
  return `<div class="gauge">
    <div class="grow"><b>${fmt(inHg, 2)} inHg ${arrowOf(w)} ${w}</b><b class="v-${verdict.toLowerCase()}">Pressure: ${verdict}</b></div>
    <div class="ticks">${[29.6, 29.8, 30.2, 30.5].map(v => `<span style="left:${x(v)}">${v.toFixed(1)}</span>`).join("")}</div>
    <div class="bar">${zones.map(([a, b, k]) => `<i class="z-${k}" style="left:${x(a)};width:calc(${x(b)} - ${x(a)})"></i>`).join("")}
      <em style="left:${x(inHg)}"></em></div>
    <div class="labels"><span style="left:${x(29.4)}">Low</span><span style="left:${x(30)}">Normal</span><span style="left:${x(30.65)}">High</span></div>
    <p class="dim small" style="margin-top:10px">Change in the last 6 hours</p>${trend}
    <p class="dim">${esc(why)}</p>
    <p class="dim small">The bar is the reading itself. The row under it is how fast it's changing, which matters more:
      falling is good for fishing, rising fast is poor.</p>
  </div>`;
}

function riverGauge(title, v, unit, digits, n) {
  const val = v == null ? "no reading" : `${fmt(v, digits)} ${unit}`;
  if (v == null) return `<div class="rg"><div class="grow"><b>${title} ${val}</b></div></div>`;
  if (!n) return `<div class="rg"><div class="grow"><b>${title} ${val}</b></div><p class="dim small">No history for this gauge yet (or USGS doesn't keep one)</p></div>`;
  const cls = River.classify(v, n);
  const lo = Math.min(n.p10 - (n.p25 - n.p10), v), hi = Math.max(n.p90 + (n.p90 - n.p75), v);
  const x = a => ((a - lo) / Math.max(hi - lo, 1e-6) * 100).toFixed(2) + "%";
  const zones = [[lo, n.p10, "mlow"], [n.p10, n.p25, "fair"], [n.p25, n.p75, "ideal"], [n.p75, n.p90, "fair"], [n.p90, hi, "high"]];
  const k = { "Normal": "ideal", "Below normal": "fair", "Above normal": "fair", "Much below normal": "mlow" }[cls] || "high";
  return `<div class="rg">
    <div class="grow"><b>${title} ${val}</b><b class="c-${k}">${cls}</b></div>
    <div class="bar thin">${zones.map(([a, b, z]) => `<i class="z-${z}" style="left:${x(a)};width:calc(${x(b)} - ${x(a)})"></i>`).join("")}<em style="left:${x(v)}"></em></div>
    <div class="labels"><span style="left:${x((lo + n.p10) / 2)}">Low</span><span style="left:${x(n.p50)}">Normal</span><span style="left:${x((n.p90 + hi) / 2)}">High</span></div>
    <p class="dim small">Typical for today: ${fmt(n.p25, digits)}–${fmt(n.p75, digits)} ${unit} · median ${fmt(n.p50, digits)}${n.years ? ` (${n.years})` : ""}</p>
  </div>`;
}

function render() {
  const now = new Date();
  const { d, c } = todayParts();
  const picks = state.gauges.map(g => {
    const rv = (state.rivers || []).find(x => x.site === g);
    const label = rv ? shortName(rv) : (KNOWN[g] || g);
    return `<button class="${g === currentRiver() ? "on" : ""}" data-river="${g}">${esc(label.replace(/ River$/, ""))}</button>`;
  }).join("");
  let html = `<header>${navHtml("FISHING")}<h1>Fishing · ${esc(state.place.name)}</h1>
    ${state.gauges.length > 1 ? `<div class="picker">${picks}</div>` : ""}
    <button class="big" data-speak="summary">🔊 Tell me today's conditions</button>
    <a class="btn learn" href="learn.html">📚 Learn: fish, rivers, knots, rules</a>
    <a class="btn learn ice" href="ice.html">🧊 Ice reports</a>
    <a class="btn learn lakesb" href="lakes.html">🏞️ Lakes &amp; ponds</a>
    <a class="btn learn flyb" href="fly.html">🎣 Fly fishing rivers</a>
    <a class="btn learn recordsb" href="records.html">🏆 Record fish</a>
    <p class="status">${esc(state.status)}</p></header>`;

  const periods = d.periods.map(p => {
    const active = now >= p.start && now < p.end;
    return `<li class="${active ? "now" : ""}">${p.major ? "★ Major" : "☆ Minor"} <span>${t(p.start)} – ${t(p.end)}</span>${active ? " ← happening now" : ""}</li>`;
  }).join("");
  const rv = (state.rivers || []).find(x => x.site === currentRiver()) || (state.rivers || [])[0];
  const rn = rv && rv.flow != null ? normals(rv.site, "00060") : null;
  const nv = Fishing.nowVerdict(d, c, rn ? River.classify(rv.flow, rn) : null, now);
  html += card("now", "Right now", `<div class="verdict v-${nv.word.toLowerCase()}">${{ Good: "✅ Good time to fish", Fair: "🟡 Fair time to fish", Poor: "⛔ Poor time to fish" }[nv.word]}</div>
    <p class="dim small">Starts from today's rating: ${ratingWord(d.rating)}, ${d.rating} of 4 fish</p>
    <ul class="whys">${nv.plus.map(x => `<li class="plus">✓ ${esc(x)}</li>`).join("")}${nv.minus.map(x => `<li class="minus">✗ ${esc(x)}</li>`).join("")}</ul>
    ${nextBetter(d, rn ? River.classify(rv.flow, rn) : null, now)}`, () => explainNow(nv, d));
  html += card("today", "Today", `
    <div class="today"><div class="moon">${d.moonEmoji}</div><div>
      <div class="rating">${ratingWord(d.rating)} <span>${fish(d.rating)}</span></div>
      <div class="dim">${d.moonName} · ${d.illumination}% lit</div>
      <div class="dim">☀️ ${t(d.sunrise)} – ${t(d.sunset)}<br>🌙 rise ${t(d.moonrise)} · set ${t(d.moonset)}</div></div></div>
    ${d.reasons.length ? `<p class="dim small">${esc(d.reasons.join("  ·  "))}</p>` : ""}`, () => explainRating(d));

  // Gauges together: barometer, then flow and height for the river picked at the top.
  const rivers = state.rivers || [];
  const r = rivers.find(x => x.site === currentRiver()) || rivers[0];
  const gauges = `<div class="gauges">
      <div class="gcell"><h3>Barometer</h3>${c ? pressureGauge(c) : `<p class="dim">Waiting for weather…</p>`}</div>
      ${r ? `<div class="gcell"><h3>${esc(shortName(r))} flow</h3>${riverGauge("Flow", r.flow, "cfs", 0, normals(r.site, "00060"))}</div>
      <div class="gcell"><h3>${esc(shortName(r))} height</h3>${riverGauge("Height", r.height, "ft", 2, normals(r.site, "00065"))}
        ${r.temp != null ? `<p class="dim small">Water ${Math.round(r.temp)}°</p>` : ""}</div>`
        : `<div class="gcell"><p class="dim">No river readings yet (gauges ${esc(state.gauges.join(", "))}).</p></div>`}
    </div>`;
  html += card("gauges", "Gauges", gauges, () => explainPressure(c).concat(r ? explainRiver(r) : ["No river readings yet."]));

  html += card("times", "Best times", `<ul class="periods">${periods || "<li>No periods today</li>"}</ul>`, () => explainPeriods(d));
  html += card("moon", "Moon & sun", `<p>${d.moonEmoji} ${d.moonName}, ${d.illumination}% lit</p>
    <p class="dim">Sunrise ${t(d.sunrise)} · Sunset ${t(d.sunset)}<br>Moonrise ${t(d.moonrise)} · Moonset ${t(d.moonset)}</p>`, () => explainMoon(d));
  html += card("conditions", "Conditions now", c ? `<p>Pressure ${fmt(inHgOf(c.pressureHpa), 2)} inHg (sea level) ${arrowOf(Fishing.trendWord(c.trend))} ${Fishing.trendWord(c.trend)}</p>
    <p class="dim">Air ${c.airF}° · Wind ${c.windMph} mph · Clouds ${c.cloud}%</p>` : `<p class="dim">Waiting for weather…</p>`, () => explainConditions(c));

  let week = "";
  for (let i = 1; i <= 7; i++) {
    const day = Fishing.day(addDays(now, i), state.place, state.weather);
    week += `<div class="wd" data-day="${ymd(day.date)}"><b>${day.date.toLocaleDateString("en-US", { weekday: "short" })}</b><div class="em">${day.moonEmoji}</div>
      <div class="fish">${fish(day.rating)}</div>${day.periods.filter(p => p.major).map(p => `<div class="dim tiny2">★ ${t(new Date(+p.start + 60 * MIN))}</div>`).join("")}</div>`;
  }
  html += card("week", "This week", `<div class="week">${week}</div>`, explainWeek);

  const m = state.month, first = new Date(m.getFullYear(), m.getMonth(), 1), days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  let grid = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(s => `<div class="dow">${s}</div>`).join("");
  grid += "<div></div>".repeat(first.getDay());
  for (let dom = 1; dom <= days; dom++) {
    const date = new Date(m.getFullYear(), m.getMonth(), dom), md = Fishing.day(date, state.place, state.weather);
    grid += `<div class="md ${sameDay(date, now) ? "today" : ""} ${inForecast(date) ? "" : "far"}" data-day="${ymd(date)}"><b>${dom}</b><div class="em">${md.moonEmoji}</div><div class="tiny">${"🐟".repeat(md.rating)}</div></div>`;
  }
  html += card("month", `Moon & fishing calendar · ${m.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`,
    `<div class="mnav"><button data-month="-1">‹ Prev</button><button data-month="0">Today</button><button data-month="1">Next ›</button></div>
     <div class="grid">${grid}</div>`, explainMonth);

  html += `<p class="dim small foot">★ Major = moon overhead or underfoot (2 hours) · ☆ Minor = moonrise or moonset (1 hour).
    Ratings use the moon and, within the 16-day forecast, pressure and wind. Tap any day for its outlook.<br>
    Weather: Open-Meteo. Rivers: USGS. Your settings stay on this phone.</p>
    <p class="foot"><button data-settings>⚙︎ Location & river gauges</button> <button data-refresh>↻ Refresh</button></p>`;
  $("#app").innerHTML = html;
  markSpeaking();
}

// ---------- settings ----------
async function lookupZip(zip) {
  try {
    const res = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${zip}&count=10&countryCode=US&language=en&format=json`);
    for (const r of res.results || []) if ((r.postcodes || []).includes(zip))
      return { zip, name: r.name + (r.admin1 ? ", " + (STATES[r.admin1] || r.admin1) : ""), lat: r.latitude, lon: r.longitude };
  } catch (e) { /* try backup */ }
  try {
    const res = await getJson(`https://api.zippopotam.us/us/${zip}`), pl = res.places[0];
    return { zip, name: `${pl["place name"]}, ${pl["state abbreviation"]}`, lat: +pl.latitude, lon: +pl.longitude };
  } catch (e) { return null; }
}
const STATES = { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY" };

function openSettings() {
  const dlg = $("#settings");
  dlg.querySelector("[name=zip]").value = state.place.zip;
  dlg.querySelector("[name=gauges]").value = state.gauges.join(", ");
  dlg.querySelector(".msg").textContent = "";
  dlg.showModal();
}
async function saveSettings(ev) {
  ev.preventDefault();
  const dlg = $("#settings"), msg = dlg.querySelector(".msg");
  const zip = dlg.querySelector("[name=zip]").value.trim();
  const gauges = dlg.querySelector("[name=gauges]").value.split(/[ ,]+/).map(s => s.trim()).filter(g => /^\d{8,}$/.test(g));
  if (zip !== state.place.zip) {
    msg.textContent = "Looking up " + zip + "…";
    const p = /^\d{5}$/.test(zip) ? await lookupZip(zip) : null;
    if (!p) { msg.textContent = "Couldn't find that zip code."; return; }
    state.place = p; store.set("place", p); state.weather = null;
  }
  if (gauges.length && gauges.join() !== state.gauges.join()) { state.gauges = gauges; store.set("gauges", gauges); state.rivers = null; }
  dlg.close();
  refresh();
}

// ---------- events ----------
document.addEventListener("click", e => {
  const day = e.target.closest("[data-day]");
  if (day) { openOutlook(day.dataset.day); return; }
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.explain) { const id = b.dataset.explain; state.open.has(id) ? state.open.delete(id) : state.open.add(id); render(); }
  else if (b.dataset.speak) {
    const id = b.dataset.speak;
    speak(id, id === "summary" ? summarySpeech() : explainers[id]().join(" "));
  }
  else if (b.dataset.river) { state.river = b.dataset.river; store.set("river", state.river); render(); }
  else if (b.dataset.month) {
    const k = +b.dataset.month;
    state.month = k === 0 ? new Date(new Date().getFullYear(), new Date().getMonth(), 1) : new Date(state.month.getFullYear(), state.month.getMonth() + k, 1);
    render();
  }
  else if ("settings" in b.dataset) openSettings();
  else if ("refresh" in b.dataset) refresh();
  else if ("cancel" in b.dataset) $("#settings").close();
  else if ("close" in b.dataset) { $("#outlook").close(); window.speechSynthesis && speechSynthesis.cancel(); speakingId = null; }

});
$("#settings form").addEventListener("submit", saveSettings);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => {};
setInterval(render, 60000);
setInterval(refresh, 30 * 60000);
render();
refresh();
