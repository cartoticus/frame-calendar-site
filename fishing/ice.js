"use strict";
// Ice reports: people's reports (collected by the frame and shared through Google Tasks list "Frame ice")
// plus a rough ice estimate per lake from past air temperatures. Same rules as the frame
// (spec: ice-reports-spec.md in the project files). Nothing here ever calls ice safe.

const HOME = { lat: 42.19592, lon: -73.36206 };
// name, town, state, lat, lon, size (pond / lake / big): freeze-up needs more cold for bigger water.
const LAKES = [
  ["Onota Lake", "Pittsfield", "MA", 42.4710, -73.2840, "lake"],
  ["Pontoosuc Lake", "Pittsfield/Lanesborough", "MA", 42.4950, -73.2560, "lake"],
  ["Stockbridge Bowl", "Stockbridge", "MA", 42.3460, -73.3170, "lake"],
  ["Laurel Lake", "Lee/Lenox", "MA", 42.3220, -73.2730, "lake"],
  ["Goose Pond", "Lee/Tyringham", "MA", 42.2860, -73.1980, "lake"],
  ["Lake Garfield", "Monterey", "MA", 42.1850, -73.1950, "lake"],
  ["Lake Buel", "Monterey", "MA", 42.1620, -73.2650, "lake"],
  ["Prospect Lake", "Egremont", "MA", 42.1430, -73.4450, "pond"],
  ["Richmond Pond", "Richmond", "MA", 42.3970, -73.3370, "lake"],
  ["Cheshire Reservoir", "Cheshire", "MA", 42.5490, -73.1650, "lake"],
  ["Otis Reservoir", "Otis", "MA", 42.1500, -73.0490, "big"],
  ["Congamond Lakes", "Southwick", "MA", 42.0270, -72.7570, "lake"],
  ["Lake Wononscopomuc", "Salisbury", "CT", 41.9590, -73.4400, "lake"],
  ["East Twin Lake", "Salisbury", "CT", 42.0160, -73.4050, "lake"],
  ["Highland Lake", "Winchester", "CT", 41.9200, -73.0800, "lake"],
  ["West Hill Pond", "New Hartford", "CT", 41.9030, -73.0350, "lake"],
  ["Mohawk Pond", "Goshen", "CT", 41.8140, -73.2900, "pond"],
  ["Bantam Lake", "Litchfield", "CT", 41.7020, -73.2130, "lake"],
  ["Lake Waramaug", "Kent/Washington", "CT", 41.6980, -73.3640, "lake"],
  ["Candlewood Lake", "New Fairfield", "CT", 41.5300, -73.4600, "big"],
  ["Copake Lake", "Copake", "NY", 42.1430, -73.5900, "lake"],
  ["Rudd Pond", "Millerton", "NY", 41.9760, -73.5100, "pond"],
  ["Lake Taghkanic", "Ancram", "NY", 42.0890, -73.7080, "lake"],
  ["Queechy Lake", "Canaan", "NY", 42.4040, -73.4400, "pond"],
  ["Kinderhook Lake", "Niverville", "NY", 42.4430, -73.6600, "lake"],
  ["Burden Lake", "Averill Park", "NY", 42.6150, -73.5600, "lake"],
  ["Saratoga Lake", "Saratoga Springs", "NY", 43.0280, -73.7300, "big"],
  ["Great Sacandaga Lake", "Northville", "NY", 43.1800, -74.1200, "big"],
  ["Lake George (south end)", "Lake George", "NY", 43.4300, -73.6900, "big"],
  ["Lake Paran", "North Bennington", "VT", 42.9380, -73.2580, "pond"],
  ["Lake Shaftsbury", "Shaftsbury", "VT", 43.0200, -73.1780, "pond"],
  ["Harriman Reservoir", "Whitingham", "VT", 42.7700, -72.8800, "big"],
  ["Lake St. Catherine", "Wells", "VT", 43.4650, -73.2150, "lake"],
  ["Lake Bomoseen", "Castleton", "VT", 43.6450, -73.2240, "big"],
].map(([name, town, state, lat, lon, size]) => ({ name, town, state, lat, lon, size, miles: miles(HOME, { lat, lon }) }))
  .sort((a, b) => a.miles - b.miles);
const F0 = { pond: 50, lake: 100, big: 200 };
const LINKS = [
  ["MassWildlife: ice fishing and safety", "https://www.mass.gov/info-details/get-started-ice-fishing"],
  ["CT DEEP: ice safety", "https://portal.ct.gov/deep/outdoor-recreation/ice-safety"],
  ["CT DEEP: ice fishing", "https://portal.ct.gov/DEEP/Fishing/General-Information/Ice-Fishing"],
  ["NYSDEC: ice fishing", "https://dec.ny.gov/things-to-do/freshwater-fishing/ice-fishing"],
  ["Vermont Fish & Wildlife", "https://vtfishandwildlife.com/fish"],
  ["ctfisherman.com forum (ice threads)", "https://www.ctfisherman.com/"],
];

function miles(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

/** Ice estimate for one lake from daily mean/max °F and rain (inches), oldest first, today last. */
function iceEstimate(lake, means, maxes, rain) {
  let s = 0;
  for (const t of means) { if (t == null) continue; s += t <= 32 ? 32 - t : -2 * (t - 32); if (s < 0) s = 0; }
  const n = means.length, last3 = [];
  for (let i = Math.max(0, n - 3); i < n; i++) last3.push(i);
  const thaw = last3.some(i => (maxes[i] ?? 0) > 40 || (rain[i] ?? 0) >= 0.25);
  const f0 = F0[lake.size], over = s - f0;
  let word, lo = 0, hi = 0, cls;
  if (over <= 0) { word = "Probably open water or skim ice"; cls = "open"; }
  else {
    lo = Math.floor(0.4 * Math.sqrt(over)); hi = Math.ceil(0.7 * Math.sqrt(over));
    if (hi < 2) { word = "Thin new ice at best. Stay off."; cls = "thin"; }
    else { word = `Estimated ${lo}–${hi} in.`; cls = "est"; }
  }
  return { fdd: Math.round(s), word, lo, hi, cls, thaw };
}

async function estimates(force) {
  const old = cfg.get("ice.est", null);
  if (!force && old && Date.now() - old.at < 3 * 3600000) return old;
  const url = "https://api.open-meteo.com/v1/forecast?latitude=" + LAKES.map(l => l.lat).join(",") +
    "&longitude=" + LAKES.map(l => l.lon).join(",") +
    "&daily=temperature_2m_mean,temperature_2m_max,rain_sum&past_days=92&forecast_days=1" +
    "&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=America%2FNew_York";
  try {
    let j = await getJSON(url); if (!Array.isArray(j)) j = [j];
    const out = { at: Date.now(), lakes: j.map((d, i) => {
      // Past days only: the last entry is today's forecast, which is left out.
      const cut = a => (a || []).slice(0, -1);
      return iceEstimate(LAKES[i], cut(d.daily.temperature_2m_mean), cut(d.daily.temperature_2m_max), cut(d.daily.rain_sum));
    }) };
    cfg.set("ice.est", out); return out;
  } catch (e) { if (old) { old.stale = true; return old; } throw e; }
}

// ---------- reports from the frame ----------
async function readReports() {
  const lists = await api("/users/@me/lists?maxResults=100");
  const list = (lists.items || []).find(l => l.title.trim().toLowerCase() === "frame ice");
  if (!list) return null;
  const res = await api(`/lists/${list.id}/tasks?showCompleted=true&showHidden=true&maxResults=100`);
  const t = (res.items || []).filter(x => (x.notes || "").startsWith("ICE1:")).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""))[0];
  if (!t) return null;
  const bytes = Uint8Array.from(atob(t.notes.slice(5).replace(/\s/g, "")), c => c.charCodeAt(0));
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  const j = JSON.parse(text); cfg.set("ice.reports", j); return j;
}

const DAY = 86400000;
function ageDays(date) {
  const [y, m, d] = String(date).split("-").map(Number);
  const then = new Date(y, m - 1, d), now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.round((now - then) / DAY);
}
function dateLabel(date) {
  const a = ageDays(date), [y, m, d] = String(date).split("-").map(Number);
  const s = new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${s} (${a <= 0 ? "today" : a === 1 ? "yesterday" : a + " days ago"})`;
}
function reportHtml(r) {
  const a = ageDays(r.date);
  const tag = a <= 3 ? `<span class="itag new">New</span>` : a <= 7 ? "" : a <= 14 ? `<span class="itag older">Older, ice may have changed</span>` : `<span class="itag old">Old, don't rely on it</span>`;
  const lake = LAKES.find(l => l.name.toLowerCase().startsWith(String(r.lake || "").toLowerCase().replace(/ \(.*/, "")));
  let host = ""; try { host = new URL(r.url).hostname.replace(/^www\./, ""); } catch (e) { /* no link */ }
  return `<div class="irep${a > 14 ? " stale" : ""}" data-lake="${escH(r.lake || "")}">
    <div class="ihead"><b>${escH(r.lake || "Unnamed water")}</b> <span class="dim small">${escH([r.town, r.state].filter(Boolean).join(", "))}${lake ? ` · ${Math.round(lake.miles)} mi` : ""}</span></div>
    <div class="small">${escH(dateLabel(r.date))} ${tag}</div>
    ${r.thickness ? `<div>Reported thickness: <b>${escH(r.thickness)}</b></div>` : ""}
    ${r.text ? `<div class="small">“${escH(r.text)}”</div>` : ""}
    <div class="small dim">Source: ${r.url && host ? `<a href="${escH(r.url)}" target="_blank" rel="noopener">${escH(r.source || host)} ↗</a>` : escH(r.source || "unknown")}</div>
  </div>`;
}
function showReports(j, note) {
  const el = $("#reports");
  const head = `<div class="head"><h2>Reports</h2></div>`;
  if (!j) { el.innerHTML = head + `<p class="dim small">${note || "No reports yet."}</p>`; return; }
  const all = (j.reports || []).filter(r => r.date && ageDays(r.date) <= 30).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const fresh = all.filter(r => ageDays(r.date) <= 14), old = all.filter(r => ageDays(r.date) > 14);
  const at = j.at ? new Date(j.at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "?";
  el.innerHTML = head +
    (fresh.length ? fresh.map(reportHtml).join("") : `<p class="dim small">No reports from the last two weeks.</p>`) +
    (old.length ? `<details><summary>Old reports, don't rely on these (${old.length})</summary>${old.map(reportHtml).join("")}</details>` : "") +
    `<p class="dim small">Collected by the frame from news, forums and state agencies; last checked ${escH(at)}. They are what people said on that day. Ice changes fast.</p>`;
}
async function loadReports() {
  const cached = cfg.get("ice.reports", null);
  if (!wasSignedIn()) {
    showReports(cached, `Sign in with Google (in <a href="settings.html">Settings</a>) to see the reports the frame collects. Use the same account as the frame.`);
    return;
  }
  if (cached) showReports(cached);
  try {
    const j = await readReports();
    showReports(j, "The frame hasn't shared any ice reports yet. It checks every 6 hours from December to March.");
  } catch (e) { if (!cached) showReports(null, "Couldn't read the frame's reports: " + escH(e.message)); }
}

// ---------- estimate ----------
async function loadEstimate(force) {
  const el = $("#estimate"), head = `<div class="head"><h2>Estimate by lake</h2><button class="mini" id="reest">↻</button></div>`;
  try {
    const est = await estimates(force);
    const rows = LAKES.map((l, i) => {
      const e = est.lakes[i]; if (!e) return "";
      return `<tr><td><b>${escH(l.name)}</b><div class="dim small">${escH(l.town)}, ${l.state} · ${Math.round(l.miles)} mi</div></td>
        <td class="ice-${e.cls}">${escH(e.word)}${e.thaw ? `<div class="small warnc">Recent thaw or rain: ice weakens and can be honeycombed or slushy.</div>` : ""}</td></tr>`;
    }).join("");
    el.innerHTML = head + `<p class="small"><b>Estimate from air temperatures, not a measurement.</b></p>
      <table class="icet">${rows}</table>
      <p class="dim small">Worked out from the last 92 days of air temperature (freezing degree-days) at each lake. Real ice varies across a lake:
      springs, inlets, currents, snow cover and pressure cracks make thin spots.${est.stale ? " Offline: showing the last copy." : ""}</p>`;
  } catch (e) { el.innerHTML = head + `<p class="status err">Couldn't get temperatures: ${escH(e.message)}</p>`; }
  const b = $("#reest"); if (b) b.onclick = () => loadEstimate(true);
}

$("#links").innerHTML = `<div class="head"><h2>Ice safety and rules</h2></div><ul class="ilinks">` +
  LINKS.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${escH(t)} ↗</a></li>`).join("") +
  `</ul><p class="dim small">Some water-supply reservoirs don't allow ice fishing. See <a href="learn.html">Learn › Rules</a>.</p>`;
loadEstimate(false);
// Google sign-in loads asynchronously; give it a moment before asking for a quiet token.
window.addEventListener("load", () => setTimeout(loadReports, 300));
