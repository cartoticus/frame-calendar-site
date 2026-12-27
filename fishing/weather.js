"use strict";
// Weather for the phone: the frame's Weather page (now, alerts, next 24 hours, 7 days, air quality).
const $ = s => document.querySelector(s);
mountNav("WEATHER");
let sel = +(sessionStorage.getItem("wx.sel") || 0);

const AQI = [[50, "Good", "#3cb45a"], [100, "Moderate", "#e6c228"], [150, "Unhealthy for sensitive groups", "#f08c28"], [200, "Unhealthy", "#d24a3c"], [300, "Very unhealthy", "#8f3fa0"], [9999, "Hazardous", "#7e0023"]];
const aqiCat = v => AQI.find(a => v <= a[0]);
// Open-Meteo gives times as the place's own wall-clock time ("2026-12-27T07:00", timezone=auto).
// Read them as UTC and format in UTC to show that wall-clock time, whatever the phone's own time zone.
const wall = (s, o) => new Date(s + (s.length <= 10 ? "T12:00" : "") + "Z").toLocaleString("en-US", { timeZone: "UTC", ...o });
const hourLabel = s => wall(s, { hour: "numeric" });
/** The real moment a place-local time string stands for. */
const instant = (s, f) => Date.parse(s + "Z") - (f.utc_offset_seconds || 0) * 1000;
/** "3:42 PM there · 2 hours behind you" when the place is in another time zone, else "". */
function localTimeThere(f) {
  const mine = -new Date().getTimezoneOffset() * 60, theirs = f.utc_offset_seconds;
  if (theirs == null || theirs === mine || !f.timezone) return "";
  let now; try { now = new Date().toLocaleString("en-US", { timeZone: f.timezone, weekday: "short", hour: "numeric", minute: "2-digit" }); }
  catch (e) { now = wall(new Date(Date.now() + theirs * 1000).toISOString().slice(0, 16), { weekday: "short", hour: "numeric", minute: "2-digit" }); }
  const diff = (theirs - mine) / 3600, n = Math.abs(diff), unit = n === 1 ? "hour" : "hours";
  return `🕒 ${now} there${f.timezone_abbreviation ? " (" + escH(f.timezone_abbreviation) + ")" : ""} · ${n} ${unit} ${diff < 0 ? "behind" : "ahead of"} you`;
}

function drawPlaces() {
  const ps = places(); if (sel >= ps.length) sel = 0;
  $("#places").innerHTML = ps.length > 1 ? ps.map((p, i) => `<button class="${i === sel ? "on" : ""}" data-place="${i}">${i === 0 ? "🏠 " : ""}${escH(p.name)}</button>`).join("") : "";
}

async function air(p) {
  try {
    const j = await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.lat}&longitude=${p.lon}&current=us_aqi,pm2_5,ozone&hourly=us_aqi&forecast_days=2&timezone=auto`);
    return j;
  } catch (e) { return null; }
}

async function show(force) {
  drawPlaces();
  const p = places()[sel];
  let f;
  try { f = await forecast(p, force); } catch (e) { $("#wx").innerHTML = `<p class="status err">Couldn't load the forecast for ${escH(p.name)}.</p>`; return; }
  const [alerts, aq] = await Promise.all([nwsAlerts(p).catch(() => null), air(p)]);
  const c = f.current, [em, desc] = describeWx(c.weather_code, c.is_day === 1), d = f.daily;
  let html = `<section class="card now"><div class="nowtop"><span class="wxem">${em}</span><div><div class="temp">${Math.round(c.temperature_2m)}°</div><div>${desc}</div></div></div>
    <p class="dim">Feels like ${Math.round(c.apparent_temperature)}° · Wind ${Math.round(c.wind_speed_10m)} mph · Humidity ${Math.round(c.relative_humidity_2m)}%</p>
    ${localTimeThere(f) ? `<p class="big2">${localTimeThere(f)}</p>` : ""}
    ${d.sunrise ? `<p class="dim small">Sunrise ${wall(d.sunrise[0], { hour: "numeric", minute: "2-digit" })} · Sunset ${wall(d.sunset[0], { hour: "numeric", minute: "2-digit" })}${localTimeThere(f) ? " (their time)" : ""}</p>` : ""}
    ${f.stale ? '<p class="note">Offline: showing the last saved forecast.</p>' : ""}</section>`;

  if (alerts && alerts.length) html += alerts.map((a, i) => `<details class="card alertc"><summary><b>⚠️ ${escH(a.event)}</b><br><span class="small">${escH(a.headline || "")}</span></summary>
      <p class="small pre">${escH(a.description || "")}</p>${a.instruction ? `<p class="small pre"><b>What to do:</b> ${escH(a.instruction)}</p>` : ""}
      <p class="dim small">${escH(a.senderName || "National Weather Service")}</p></details>`).join("");
  else if (alerts) html += `<p class="dim small">No weather alerts from the National Weather Service.</p>`;

  // next 24 hours
  const now = Date.now() - 3600000;
  const h = f.hourly, hours = [];
  for (let i = 0; i < h.time.length && hours.length < 24; i++) if (instant(h.time[i], f) > now) hours.push(i);
  html += `<section class="card"><div class="head"><h2>Next 24 hours${localTimeThere(f) ? ` <span class="dim small">(their time)</span>` : ""}</h2></div><div class="hours">${hours.map(i => {
    const amt = amountWx(h.precipitation[i] || 0, h.snowfall[i] || 0);
    return `<div class="hr"><div class="dim small">${hourLabel(h.time[i])}</div><div class="em">${describeWx(h.weather_code[i], h.is_day ? h.is_day[i] === 1 : true)[0]}</div>
      <div><b>${Math.round(h.temperature_2m[i])}°</b></div><div class="small c-rain">${h.precipitation_probability[i] ? "💧" + h.precipitation_probability[i] + "%" : "&nbsp;"}</div><div class="tiny2 dim">${amt || "&nbsp;"}</div></div>`;
  }).join("")}</div></section>`;

  // 7 days
  html += `<section class="card"><div class="head"><h2>7 days</h2></div><ul class="days">${d.time.map((t, i) => {
    const [e2, w] = describeWx(d.weather_code[i]), amt = amountWx(d.precipitation_sum[i] || 0, d.snowfall_sum[i] || 0);
    const name = i === 0 ? "Today" : wall(t, { weekday: "short" });
    return `<li><span class="dn">${name}</span><span class="em">${e2}</span><span class="dw">${w}${d.precipitation_probability_max[i] ? ` · 💧${d.precipitation_probability_max[i]}%` : ""}${amt ? ` · ${amt}` : ""}${d.wind_gusts_10m_max[i] >= 30 ? ` · 💨 ${Math.round(d.wind_gusts_10m_max[i])} mph gusts` : ""}</span>
      <span class="hl"><b>${Math.round(d.temperature_2m_max[i])}°</b> <span class="dim">${Math.round(d.temperature_2m_min[i])}°</span></span></li>`;
  }).join("")}</ul></section>`;

  // air quality
  if (aq && aq.current && aq.current.us_aqi != null) {
    const v = Math.round(aq.current.us_aqi), cat = aqiCat(v);
    const hh = (aq.hourly || {}).us_aqi || [], tk = (aq.hourly || {}).time || [], td = dayKey(new Date());
    const maxOf = key => { const vs = tk.map((t, i) => t.startsWith(key) ? hh[i] : null).filter(x => x != null); return vs.length ? Math.round(Math.max(...vs)) : null; };
    const tm = new Date(); tm.setDate(tm.getDate() + 1);
    const mt = maxOf(td), mm = maxOf(dayKey(tm));
    html += `<section class="card"><div class="head"><h2>Air quality</h2></div>
      <p><span class="aqi" style="background:${cat[2]}">${v}</span> ${cat[1]}</p>
      <p class="dim small">${aq.current.pm2_5 != null ? `Fine particles (PM2.5) ${aq.current.pm2_5.toFixed(1)} µg/m³ · ` : ""}${aq.current.ozone != null ? `Ozone ${Math.round(aq.current.ozone)} µg/m³` : ""}</p>
      ${mt != null ? `<p class="dim small">Worst today ${mt} (${aqiCat(mt)[1].toLowerCase()})${mm != null ? ` · tomorrow ${mm} (${aqiCat(mm)[1].toLowerCase()})` : ""}</p>` : ""}
      <p class="dim small">US air quality index: 0–50 good, 51–100 moderate, over 100 unhealthy for some people.</p></section>`;
  }
  $("#wx").innerHTML = html;
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-place]");
  if (b) { sel = +b.dataset.place; sessionStorage.setItem("wx.sel", sel); show(); }
  if (e.target.closest("[data-refresh]")) show(true);
});
show();
