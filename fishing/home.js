"use strict";
// Home: the frame's Overview page for the phone: weather, games and holidays. No sign-in needed.
// (No calendar or tasks here: the phone has its own apps for those.)

mountNav("HOME");
const boxes = {};
const ORDER = ["weather", "games", "coming"];

function box(id, emoji, title, lines, href, alert) {
  boxes[id] = `<a class="box${alert ? " alert" : ""}" ${href ? `href="${href}"` : ""} id="box-${id}">
    <div class="bt">${emoji} ${escH(title)}</div>
    ${lines.map((l, i) => `<div class="${i === 0 ? "big1" : "bl"}">${l}</div>`).join("")}</a>`;
  draw();
}
function draw() { $("#boxes").innerHTML = ORDER.filter(k => boxes[k]).map(k => boxes[k]).join(""); }

function hello() {
  const now = new Date(), h = now.getHours();
  const part = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  $("#hello").textContent = `${part} · ${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`;
}

async function weatherBox() {
  const p = places()[0];
  try {
    const [f, alerts] = await Promise.all([forecast(p), nwsAlerts(p).catch(() => [])]);
    const c = f.current, [em, desc] = describeWx(c.weather_code, c.is_day === 1), d = f.daily, today = dayKey(new Date());
    const lines = [`${em} ${Math.round(c.temperature_2m)}° ${desc}`, `Feels like ${Math.round(c.apparent_temperature)}° · Wind ${Math.round(c.wind_speed_10m)} mph · Humidity ${Math.round(c.relative_humidity_2m)}%`];
    const i = d.time.indexOf(today);
    if (i >= 0) {
      const amt = amountWx(d.precipitation_sum[i] || 0, d.snowfall_sum[i] || 0), rain = d.precipitation_probability_max[i] || 0;
      lines.push(`Today ${Math.round(d.temperature_2m_max[i])}° / ${Math.round(d.temperature_2m_min[i])}°` + (rain > 0 ? ` · 💧${rain}%` : "") + (amt ? ` · ${amt}` : ""));
      if (i + 1 < d.time.length) lines.push(`Tomorrow ${Math.round(d.temperature_2m_max[i + 1])}° / ${Math.round(d.temperature_2m_min[i + 1])}° ${describeWx(d.weather_code[i + 1])[1]}`);
    }
    for (const a of alerts) lines.push(`⚠️ ${escH(a.event)}` + (a.ends || a.expires ? ` until ${new Date(a.ends || a.expires).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}` : ""));
    if (f.stale) lines.push('<span class="dim">Offline: last saved forecast</span>');
    box("weather", "🌦️", "Weather · " + p.name, lines, "weather.html", alerts.length > 0);
  } catch (e) { box("weather", "🌦️", "Weather · " + p.name, ["Couldn't load the forecast"], "weather.html"); }
}

async function gamesBox() {
  const followed = cfg.get("teams", []);
  try {
    const all = await Sports.games(), today = dayKey(new Date());
    const games = Sports.sorted(all.filter(g => g.state !== "pre"), followed);
    const live = games.filter(g => g.live).length, upcoming = all.filter(g => g.state === "pre" && dayKey(g.day) === today);
    const lines = [live ? `${live} live now` : games.length ? "Recent scores" : upcoming.length ? `${upcoming.length} games today` : "No games right now"];
    lines.push(...games.slice(0, 5).map(g => escH(g.line)));
    if (games.length < 5) lines.push(...upcoming.slice(0, 5 - games.length).map(g => escH(g.line)));
    box("games", "🏆", "Games", lines, "sports.html", live > 0);
  } catch (e) { box("games", "🏆", "Games", ["Couldn't load scores"], "sports.html"); }
}

function comingBox() {
  const today = new Date(), now = Holidays.between(today, today).filter(h => h.kind !== "FUN");
  const lines = Holidays.countdowns(today).filter(c => Holidays.daysTo(c.date, today) > 0 || !now.length).map(c => `${c.emoji} ${escH(Holidays.countdownText(c, today))}`);
  const first = now.length ? `${now[0].emoji} ${escH(now[0].name)} today` : lines.shift() || "No big holidays soon";
  box("coming", "🎉", "Coming up", [first, ...lines, ...now.slice(1, 3).map(h => `${h.emoji} ${escH(h.name)}`)], "holidays.html");
}

hello();
comingBox();
weatherBox();
gamesBox();
setInterval(() => { hello(); weatherBox(); gamesBox(); }, 10 * 60000);
