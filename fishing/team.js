"use strict";
// One team's page: record, next game, standings, schedule, who's playing, injuries, stats and news.
const $ = s => document.querySelector(s);
mountNav("SPORTS");
const q = new URLSearchParams(location.search), league = q.get("league") || "NFL", id = q.get("id");
const L = Sports.LEAGUES.find(x => x[0] === league) || Sports.LEAGUES[0], path = L[2], emoji = L[1];
const when = ms => new Date(ms).toLocaleString("en-US", { weekday: "short", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
const card = (title, inner) => inner ? `<section class="card"><div class="head"><h2>${title}</h2></div>${inner}</section>` : "";

function whoPlays(t, next) {
  const find = (pos, sheet) => { for (const d of t.depth) if (!sheet || sheet.test(d.name)) { const s = d.spots.find(x => x.pos === pos); if (s) return s.players; } return []; };
  const hurt = n => {
    const i = t.injuries.find(x => x.name === n);
    let st = i ? i.status : ""; if (!st) for (const d of t.depth) for (const sp of d.spots) if (sp.hurt && sp.hurt[n]) st = sp.hurt[n];
    return st ? ` <span class="note">(${escH(st)})</span>` : "";
  };
  let html = "";
  if (league === "NFL") {
    const qb = find("QB");
    if (qb.length) html += `<p class="big2">🏈 QB: ${escH(qb[0])}${hurt(qb[0])}</p>` + (qb.length > 1 ? `<p class="dim">Backups: ${qb.slice(1).map(n => escH(n) + hurt(n)).join(", ")}</p>` : "");
    else if (t.lastQB) {
      const [first, ...rest] = t.lastQB.players, others = (t.roster.QB || []).filter(n => !t.lastQB.players.some(p => p.name === n));
      html += `<p class="big2">🏈 QB last game: ${escH(first.name)}${hurt(first.name)}</p><p class="dim small">${t.lastQB.home ? "vs" : "@"} ${escH(t.lastQB.opp)}: ${escH(first.line)}` +
        (rest.length ? `. Also threw: ${rest.map(p => escH(p.name) + " (" + escH(p.line) + ")").join(", ")}` : "") + `</p>` +
        (others.length ? `<p class="dim">Other QBs: ${others.map(n => escH(n) + hurt(n)).join(", ")}</p>` : "");
    } else if ((t.roster.QB || []).length) html += `<p>QBs on the roster: ${t.roster.QB.map(n => escH(n) + hurt(n)).join(", ")}</p>`;
  } else {
    const pr = next && next.probables.length ? next.probables : [];
    if (pr.length) html += `<p class="big2">⚾ Probable pitchers next game: ${pr.map(escH).join(" vs ")}</p>`;
    const sp = find("SP").length ? find("SP") : find("P");
    if (sp.length) html += `<p><b>Starting pitchers:</b> ${sp.slice(0, 5).map(n => escH(n) + hurt(n)).join(", ")}</p>`;
    const cl = find("CL"); if (cl.length) html += `<p class="dim">Closer: ${escH(cl[0])}${hurt(cl[0])}</p>`;
    if (!t.depth.length && (t.roster.SP || t.roster.P || t.roster.RP)) {
      const ps = [...(t.roster.SP || []), ...(t.roster.P || []), ...(t.roster.RP || [])];
      html += `<p class="dim">Pitchers on the roster: ${ps.map(n => escH(n) + hurt(n)).join(", ")}</p>`;
    }
  }
  for (const d of t.depth) {
    html += `<details><summary>${escH(d.name)} · starters and backups</summary><table class="stand small"><tbody>${d.spots.map(s =>
      `<tr><td><b>${escH(s.pos)}</b></td><td>${s.players[0] ? escH(s.players[0]) + hurt(s.players[0]) : "—"}</td><td class="dim">${s.players.slice(1, 3).map(escH).join(", ")}</td></tr>`).join("")}</tbody></table></details>`;
  }
  if (t.depth.length) html += `<p class="dim small">The first name at each spot is the starter. The others are backups.${t.depthSource && t.depthSource !== "ESPN" ? ` Depth chart from ${t.depthSource === "MLB" ? "MLB.com" : "Sleeper"}.` : ""}</p>`;
  else if (html) html += `<p class="dim small">ESPN's depth chart (starters and backups) didn't load, so this is from the last game and the roster.</p>`;
  return html;
}

async function load() {
  if (!id) { $("#body").innerHTML = '<p class="dim">No team picked.</p>'; return; }
  let t;
  try { t = await Sports.team(path, id); } catch (e) { $("#body").innerHTML = '<p class="status err">Couldn\'t reach ESPN. Check your connection.</p><p><button onclick="location.reload()">Try again</button></p>'; return; }
  document.title = t.name;
  const key = `${league}:${t.short}`, mine = cfg.get("teams", []).includes(key);
  const now = Date.now(), past = t.games.filter(g => g.state === "post"), next = t.games.find(g => g.state !== "post");
  let html = `<section class="card thead"${t.color ? ` style="border-top:4px solid ${escH(t.color)}"` : ""}>
    <div class="trow">${t.logo ? `<img src="${escH(t.logo)}" alt="" width="64" height="64">` : ""}<div><h1 style="margin:0">${escH(t.name)}</h1>
    <div class="big2">${escH(t.record)}</div><div class="dim">${escH(t.standing)}</div></div></div>
    <p><button data-follow="${escH(key)}" class="${mine ? "on" : ""}">${mine ? "⭐ My team" : "☆ Add to my teams"}</button></p></section>`;
  if (next) html += card("Next game", `<p class="big2">${next.home ? "vs" : "@"} ${escH(next.oppName)}</p><p class="dim">${next.state === "in" ? "Live now · " + escH(next.detail) : (next.detail === "TBD" ? escH(new Date(next.date).toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" })) + " · time TBD" : escH(when(next.date)))}${next.tv ? " · " + escH(next.tv) : ""}${next.week ? " · " + escH(next.week) : ""}</p>`);
  html += card(league === "NFL" ? "Who's playing" : "Pitching and lineup", whoPlays(t, next));
  html += card("Injuries", t.injuries.length ? `<table class="stand small"><tbody>${t.injuries.map(i => `<tr><td>${escH(i.name)}</td><td class="dim">${escH(i.pos)}</td><td class="note">${escH(i.status)}</td></tr>`).join("")}</tbody></table>`
    : '<p class="dim">No injuries listed.</p>');
  html += `<div id="stand"></div>`;
  const row = g => `<tr><td class="dim">${escH(g.week || new Date(g.date).toLocaleDateString("en-US", { month: "numeric", day: "numeric" }))}</td><td>${g.home ? "vs" : "@"} ${escH(g.opp)}</td>
    <td>${g.state === "post" ? `<b class="${g.win ? "c-ideal" : "v-poor"}">${g.win ? "W" : "L"}</b> ${escH(g.my)}-${escH(g.their)}` : g.state === "in" ? "Live " + escH(g.my) + "-" + escH(g.their) : (g.detail === "TBD" ? escH(new Date(g.date).toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" })) + " · time TBD" : escH(new Date(g.date).toLocaleString("en-US", { weekday: "short", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })))}</td></tr>`;
  html += card("Schedule", t.games.length ? `<table class="stand small"><tbody>${[...past.slice(-6), ...t.games.filter(g => g.state !== "post").slice(0, 5)].map(row).join("")}</tbody></table>
    <details><summary>Whole season (${t.games.length} games)</summary><table class="stand small"><tbody>${t.games.map(row).join("")}</tbody></table></details>` : '<p class="dim">No games listed.</p>');
  html += card("Season stats", t.stats.map(c => `<h3>${escH(c.name)}</h3><p class="small">${c.stats.map(x => `${escH(x.label)}: <b>${escH(x.value)}</b>${x.rank ? ` <span class="dim">(${escH(x.rank)})</span>` : ""}`).join(" · ")}</p>`).join(""));
  html += card("News", (t.news.length ? `<ul class="plain">${t.news.map(n => `<li><a href="${escH(n.url)}" target="_blank" rel="noopener">${escH(n.title)}</a>${n.at ? ` <span class="dim small">${n.at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>` : ""}</li>`).join("")}</ul>` : '<p class="dim">No news right now.</p>') +
    `<p><a class="btn" href="https://x.com/search?q=${encodeURIComponent('"' + t.name + '"')}&f=live" target="_blank" rel="noopener">See posts on X →</a>${t.web ? ` &nbsp; <a class="btn" href="${escH(t.web)}" target="_blank" rel="noopener">ESPN team page →</a>` : ""}</p>
     <p class="dim small">X doesn't let free apps show posts, so this opens X instead.</p>`);
  $("#body").innerHTML = html;
  try {
    const divs = await Sports.standings(path), d = divs.find(x => x.teams.some(y => y.id == id));
    if (d) $("#stand").innerHTML = card(escH(d.name), `<table class="stand"><tbody>${d.teams.map(x => `<tr class="${x.id == id ? "mine" : ""}"><td>${x.clinch ? `<span class="dim small">${escH(x.clinch)}-</span>` : ""}<a class="tlink" href="team.html?league=${league}&id=${x.id}">${escH(x.name)}</a></td><td>${escH(x.record)}</td><td class="dim">${escH(x.gb)}</td><td class="dim">${escH(x.streak)}</td></tr>`).join("")}</tbody></table>`);
  } catch (e) { /* standings unavailable */ }
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-follow]"); if (!b) return;
  const s = new Set(cfg.get("teams", [])), k = b.dataset.follow;
  s.has(k) ? s.delete(k) : s.add(k); cfg.set("teams", [...s]);
  b.classList.toggle("on", s.has(k)); b.textContent = s.has(k) ? "⭐ My team" : "☆ Add to my teams";
});
load();
