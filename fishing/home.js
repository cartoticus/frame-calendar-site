"use strict";
// Home: the frame's Overview page for the phone. Weather, games and holidays need no sign-in.
// Calendar and Tasks show only counts (the phone has its own calendar and tasks apps).

mountNav("HOME");
const boxes = {};
const ORDER = ["weather", "calendar", "tasks", "games", "coming"];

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

// ---------- counts from Google (only numbers are shown) ----------
const signInBtn = what => `<button class="mini" data-signin>Sign in with Google</button><span class="dim small"> to see ${what}</span>`;
function needSignIn() {
  box("calendar", "📅", "Calendar", ["—", signInBtn("how many events you have")]);
  box("tasks", "✅", "Tasks", ["—", signInBtn("how many tasks are due")]);
}
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

async function calendarBox() {
  if (!hasCalendar()) { box("calendar", "📅", "Calendar", ["—", `<button class="mini" data-signin="1">Allow calendar counts</button><span class="dim small"> (one more Google OK)</span>`]); return; }
  const hidden = cfg.get("hiddenCalendars", []);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  const tomorrow = new Date(start); tomorrow.setDate(tomorrow.getDate() + 1);
  const cals = ((await gfetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250", {}, "Google Calendar")).items || []).filter(c => !hidden.includes(c.id));
  let today = 0, week = 0, next = null, left = 0;
  const now = Date.now();
  await Promise.all(cals.map(async c => {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(c.id)}/events?singleEvents=true&orderBy=startTime&maxResults=2500` +
      `&timeMin=${encodeURIComponent(start.toISOString())}&timeMax=${encodeURIComponent(end.toISOString())}&fields=items(status,start,end)`;
    let items = [];
    try { items = (await gfetch(url, {}, "Google Calendar")).items || []; } catch (e) { return; }
    for (const ev of items) {
      if (ev.status === "cancelled" || !ev.start) continue;
      const allDay = !!ev.start.date;
      const s = allDay ? new Date(ev.start.date + "T00:00") : new Date(ev.start.dateTime);
      const e = allDay ? new Date((ev.end || ev.start).date + "T00:00") : new Date((ev.end || ev.start).dateTime);
      const endEx = +e > +s ? e : new Date(+s + 1);
      week++;
      if (s < tomorrow && endEx > start) {
        today++;
        if (!allDay && +s > now) { left++; if (!next || s < next) next = s; }
      }
    }
  }));
  const lines = [today ? plural(today, "event") + " today" : "Nothing scheduled today"];
  if (next) lines.push(`${left} still to come · next at ${timeOf(next)}`);
  lines.push(`${plural(week, "event")} in the next 7 days`);
  box("calendar", "📅", "Calendar", lines, null);
}

async function tasksBox() {
  const hidden = cfg.get("hiddenTaskLists", []), skip = ["frame notes", "frame ask", "frame backup"];
  const lists = ((await api("/users/@me/lists?maxResults=100")).items || []).filter(l => !skip.includes(l.title.trim().toLowerCase()) && !hidden.includes(l.title));
  const today = dayKey(new Date());
  let overdue = 0, due = 0, upcoming = 0, nodate = 0;
  await Promise.all(lists.map(async l => {
    let pageToken = "";
    for (let page = 0; page < 5; page++) {
      const r = await api(`/lists/${l.id}/tasks?showCompleted=false&maxResults=100${pageToken ? "&pageToken=" + pageToken : ""}`);
      for (const t of r.items || []) {
        if (t.status === "completed" || !t.title) continue;
        const d = t.due ? t.due.slice(0, 10) : null;
        if (!d) nodate++; else if (d < today) overdue++; else if (d === today) due++; else upcoming++;
      }
      if (!(pageToken = r.nextPageToken)) break;
    }
  }));
  const open = overdue + due + upcoming + nodate;
  const lines = [overdue ? `${overdue} overdue` : `${open} open, none overdue`];
  lines.push(`${due} due today · ${upcoming} upcoming`);
  if (nodate) lines.push(`${nodate} with no date`);
  box("tasks", "✅", "Tasks", lines, null, overdue > 0);
}

async function counts(interactive) {
  if (!interactive && !wasSignedIn()) { needSignIn(); return; }
  try {
    await getToken(interactive);
    await Promise.all([calendarBox().catch(e => box("calendar", "📅", "Calendar", ["—", escH(e.message)])), tasksBox()]);
  } catch (e) {
    needSignIn();
    if (interactive) status(e.message, true);
  }
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-signin]"); if (!b) return;
  e.preventDefault();
  if (b.dataset.signin) { token = null; tokenExp = 0; }
  counts(true);
});

hello();
comingBox();
weatherBox();
gamesBox();
counts(false);
setInterval(() => { hello(); weatherBox(); gamesBox(); }, 10 * 60000);
