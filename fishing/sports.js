"use strict";
// Sports for the phone: scores (my teams first), game details and standings, like the frame's Sports page.
const $ = s => document.querySelector(s);
mountNav("SPORTS");
let tab = sessionStorage.getItem("sports.tab") || "scores", games = [];
const followed = cfg.get("teams", []);

function gameCard(g) {
  const mine = Sports.isFollowed(g, followed);
  const row = (s, other) => `<div class="team${g.state === "post" && s.winner ? " win" : ""}"><span class="abbr">${escH(s.abbr)}</span><span class="tn"><a class="tlink" data-team="${g.league}|${escH(s.id)}" href="team.html?league=${g.league}&id=${escH(s.id)}">${escH(s.name)}</a> <span class="dim small">${escH(s.record)}</span></span><span class="sc">${g.state === "pre" ? "" : escH(s.score)}</span></div>`;
  const when = g.state === "pre" ? new Date(g.startMs).toLocaleString("en-US", { weekday: "short", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }) : g.status;
  return `<button class="game${g.live ? " live" : ""}${mine ? " mine" : ""}" data-game="${g.id}">
    <div class="gs">${g.emoji} ${g.live ? '<b class="livedot">● LIVE</b> ' : ""}${escH(when)}${g.tv ? ` · ${escH(g.tv)}` : ""}${mine ? " · ⭐" : ""}</div>
    ${row(g.away)}${row(g.home)}
    ${g.live && g.situation ? `<div class="small dim">${escH(g.situation)}</div>` : ""}</button>`;
}

function section(title, list) { return list.length ? `<h3>${title}</h3><div class="games">${list.map(gameCard).join("")}</div>` : ""; }

async function scores() {
  $("#body").innerHTML = '<p class="dim">Loading scores…</p>';
  games = Sports.sorted(await Sports.games(), followed);
  if (!games.length) { $("#body").innerHTML = '<p class="dim">No games right now.</p>'; return; }
  const mine = games.filter(g => Sports.isFollowed(g, followed)), rest = games.filter(g => !Sports.isFollowed(g, followed));
  const live = rest.filter(g => g.live), done = rest.filter(g => g.state === "post"), next = rest.filter(g => g.state === "pre");
  $("#body").innerHTML = (followed.length ? section("⭐ My teams", mine) : `<p class="dim small">Tip: choose your teams in <a href="settings.html">Settings</a> to see them first.</p>`) +
    section("Live now", live) + section("Final", done) + section("Coming up", next);
}

async function openGame(id) {
  const g = games.find(x => x.id === id); if (!g) return;
  const dlg = $("#game"), body = dlg.querySelector(".body");
  dlg.querySelector(".ohead span").textContent = `${g.emoji} ${g.away.abbr} @ ${g.home.abbr}`;
  const head = `<h2 style="color:var(--text)">${escH(g.away.fullName)} @ ${escH(g.home.fullName)}</h2>
    <p class="big2">${g.state === "pre" ? escH(new Date(g.startMs).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }))
      : `${escH(g.away.abbr)} ${escH(g.away.score)} – ${escH(g.home.abbr)} ${escH(g.home.score)} · ${escH(g.status)}`}</p>
    ${g.note ? `<p class="dim">${escH(g.note)}</p>` : ""}
    ${g.situation ? `<p>${escH(g.situation)}</p>` : ""}${g.lastPlay ? `<p class="dim small">Last play: ${escH(g.lastPlay)}</p>` : ""}
    ${g.leaders.length ? `<p class="small">${g.leaders.map(escH).join("<br>")}</p>` : ""}
    <p class="dim small">${[g.tv && "📺 " + g.tv, g.venue && "📍 " + g.venue].filter(Boolean).map(escH).join(" · ")}</p>`;
  body.innerHTML = head + '<p class="dim small">Loading details…</p>';
  dlg.showModal();
  try {
    const s = await Sports.summary(g);
    let more = "";
    if (s.predictor && g.state !== "post") more += `<p>Win chance: ${escH(g.away.abbr)} ${s.predictor.away.toFixed(0)}% · ${escH(g.home.abbr)} ${s.predictor.home.toFixed(0)}%</p>`;
    if (s.line) more += `<p class="dim">Line: ${escH(s.line)}</p>`;
    if (s.plays.length) more += `<h3>Recent</h3><ul class="plain small">${s.plays.map(p => `<li>${escH(p)}</li>`).join("")}</ul>`;
    for (const t of s.teams) if (t.stats.length) more += `<h3>${escH(t.abbr)}</h3><p class="small dim">${t.stats.map(escH).join(" · ")}</p>`;
    body.innerHTML = head + more;
  } catch (e) { body.innerHTML = head; }
}

async function standings(path) {
  $("#body").innerHTML = '<p class="dim">Loading standings…</p>';
  const divs = await Sports.standings(path), league = path.endsWith("nfl") ? "NFL" : "MLB";
  $("#body").innerHTML = divs.map(d => `<section class="card"><div class="head"><h2>${escH(d.name)}</h2></div><table class="stand"><tbody>${d.teams.map(t =>
    `<tr class="${followed.includes(league + ":" + t.name) ? "mine" : ""}"><td>${t.clinch ? `<span class="dim small">${escH(t.clinch)}-</span>` : ""}<a class="tlink" href="team.html?league=${league}&id=${escH(t.id)}">${escH(t.name)}</a></td><td>${escH(t.record)}</td><td class="dim">${escH(t.gb)}</td><td class="dim">${escH(t.streak)}</td></tr>`).join("")}</tbody></table></section>`).join("") +
    `<section class="card"><div class="head"><h2>Key</h2></div><p class="small">Columns: team, record, games behind, streak.</p>${Object.entries(divs.key || {}).sort().map(([k, v]) =>
      `<p class="small"><b>${escH(k)}</b> = ${escH(v.toLowerCase())}</p>`).join("")}<p class="dim small">The letters come from ESPN and differ between the NFL and MLB.</p></section>`;
}

async function show() {
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  try {
    if (tab === "scores") await scores();
    else await standings(tab === "nfl" ? "football/nfl" : "baseball/mlb");
    $("#status").textContent = "Updated " + timeOf(new Date());
  } catch (e) { $("#status").textContent = "Couldn't reach ESPN. Check your connection."; }
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-tab]"); if (t) { tab = t.dataset.tab; sessionStorage.setItem("sports.tab", tab); show(); return; }
  const tl = e.target.closest("a.tlink"); if (tl) return; // a team name opens its own page
  const g = e.target.closest("[data-game]"); if (g) { openGame(g.dataset.game); return; }
  if (e.target.closest("[data-close]")) $("#game").close();
  if (e.target.closest("[data-refresh]")) show();
});
show();
setInterval(() => { if (tab === "scores" && games.some(g => g.live)) show(); }, 60000);
