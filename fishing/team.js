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
  if (league === "NFL") html += `<div id="playoff"></div><div id="draft"></div>`;
  html += card(league === "NFL" ? "Who's playing" : "Pitching and lineup", whoPlays(t, next));
  html += card("Injuries", t.injuries.length ? `<table class="stand small"><tbody>${t.injuries.map(i => `<tr><td>${escH(i.name)}</td><td class="dim">${escH(i.pos)}</td><td class="note">${escH(i.status)}</td></tr>`).join("")}</tbody></table>`
    : '<p class="dim">No injuries listed.</p>');
  html += `<div id="stand"></div>`;
  const row = g => `<tr><td class="dim">${escH(g.week || new Date(g.date).toLocaleDateString("en-US", { month: "numeric", day: "numeric" }))}</td><td>${g.home ? "vs" : "@"} ${escH(g.opp)}</td>
    <td>${g.state === "post" ? `<b class="${g.win ? "c-ideal" : "v-poor"}">${g.win ? "W" : "L"}</b> ${escH(g.my)}-${escH(g.their)}` : g.state === "in" ? "Live " + escH(g.my) + "-" + escH(g.their) : (g.detail === "TBD" ? escH(new Date(g.date).toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" })) + " · time TBD" : escH(new Date(g.date).toLocaleString("en-US", { weekday: "short", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })))}</td></tr>`;
  html += card("Schedule", t.games.length ? `<table class="stand small"><tbody>${[...past.slice(-6), ...t.games.filter(g => g.state !== "post").slice(0, 5)].map(row).join("")}</tbody></table>
    <details><summary>Whole season (${t.games.length} games)</summary><table class="stand small"><tbody>${t.games.map(row).join("")}</tbody></table></details>` : '<p class="dim">No games listed.</p>');
  html += `<div id="pstats"></div>`;
  html += card("Season stats", t.stats.map(c => `<h3>${escH(c.name)}</h3><p class="small">${c.stats.map(x => `${escH(x.label)}: <b>${escH(x.value)}</b>${x.rank ? ` <span class="dim">(${escH(x.rank)})</span>` : ""}`).join(" · ")}</p>`).join(""));
  html += card("News", (t.news.length ? `<ul class="plain">${t.news.map(n => `<li><a href="${escH(n.url)}" target="_blank" rel="noopener">${escH(n.title)}</a>${n.at ? ` <span class="dim small">${n.at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>` : ""}</li>`).join("")}</ul>` : '<p class="dim">No news right now.</p>') +
    `<p><a class="btn" href="https://x.com/search?q=${encodeURIComponent('"' + t.name + '"')}&f=live" target="_blank" rel="noopener">See posts on X →</a>${t.web ? ` &nbsp; <a class="btn" href="${escH(t.web)}" target="_blank" rel="noopener">ESPN team page →</a>` : ""}</p>
     <p class="dim small">X doesn't let free apps show posts, so this opens X instead.</p>`);
  $("#body").innerHTML = html;
  if (league === "NFL") { showPlayoff(); showDraft(); }
  showPlayerStats();
  try {
    const divs = await Sports.standings(path), d = divs.find(x => x.teams.some(y => y.id == id));
    if (d) $("#stand").innerHTML = card(escH(d.name), `<table class="stand"><tbody>${d.teams.map(x => `<tr class="${x.id == id ? "mine" : ""}"><td>${x.clinch ? `<span class="dim small">${escH(x.clinch)}-</span>` : ""}<a class="tlink" href="team.html?league=${league}&id=${x.id}">${escH(x.name)}</a></td><td>${escH(x.record)}</td><td class="dim">${escH(x.gb)}</td><td class="dim">${escH(x.streak)}</td></tr>`).join("")}</tbody></table>${keyLine(d.teams.map(x => [x.clinch, divs.key[x.clinch]]))}`);
  } catch (e) { /* standings unavailable */ }
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-follow]"); if (!b) return;
  const s = new Set(cfg.get("teams", [])), k = b.dataset.follow;
  s.has(k) ? s.delete(k) : s.add(k); cfg.set("teams", [...s]);
  b.classList.toggle("on", s.has(k)); b.textContent = s.has(k) ? "⭐ My team" : "☆ Add to my teams";
});
load();

// ---------- NFL playoff picture ----------
const ord = n => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
const gms = n => { const v = Math.abs(n); return `${v % 1 ? v.toFixed(1) : v} game${v === 1 ? "" : "s"}`; };
const tl = t => `<a class="tlink" href="team.html?league=NFL&id=${t.id}">${escH(t.name)}</a>`;
function seedWords(n, conf) {
  return n <= 4 ? `#${n} seed in the ${conf}, as a division leader${n === 1 ? ", with the only first-round bye" : ""}`
    : n <= 7 ? `#${n} seed in the ${conf}, a wild-card spot${n === 7 ? " (the last one)" : ""}` : `${ord(n)} in the ${conf}, outside the playoff spots${n === 8 ? " (first team out)" : ""}`;
}
async function showPlayoff() {
  const el = document.getElementById("playoff"); if (!el) return;
  let p;
  try { p = Playoff.picture(await Playoff.load(), id); } catch (e) { return; }
  if (!p) return;
  const { me, conf, need } = p;
  let h = "";
  if (me.clinch === "e") h += `<p class="big2">❌ Eliminated from the playoffs.</p>`;
  else if (["x", "y", "z", "*"].includes(me.clinch)) h += `<p class="big2">✅ ${escH(me.clinchText || "Clinched a playoff spot")}</p><p>${seedWords(me.seed, me.conf)}.</p>`;
  else h += `<p class="big2">${me.seed <= 7 ? "In for now" : "Out for now"}: ${seedWords(me.seed, me.conf)}.</p>`;
  h += `<p class="dim">${p.divBack > 0 ? `${gms(p.divBack)} behind the ${tl(p.divLeader)} in the ${escH(me.div)}.` : `Leads the ${escH(me.div)}.`} ${p.left} game${p.left === 1 ? "" : "s"} left.</p>`;
  // what they need
  let needs = "";
  if (need.kind === "holding") {
    needs += `<p>${need.ahead > 0 ? `${gms(need.ahead)} ahead of the ${tl(need.eighth)}, the first team out.` : `Tied in record with the ${tl(need.eighth)}, the first team out; tiebreakers have them ahead right now.`}</p>`;
    if (need.vs && need.magic > 0) needs += `<p><b>Magic number: ${need.magic}.</b> Any mix of ${need.magic} ${escH(me.name)} wins or ${escH(need.vs.name)} losses keeps them ahead of the ${escH(need.vs.name)}, the toughest team chasing.</p>`;
  } else if (need.kind === "chasing" && need.seventh) {
    needs += `<p>${need.back > 0 ? `${gms(need.back)} behind the ${tl(need.seventh)} for the last wild-card spot.` : `Same record as the ${tl(need.seventh)}, who hold the last wild-card spot on tiebreakers.`} The most they can win is ${need.maxWins}.</p>`;
    if (need.elim > 0) needs += `<p><b>Elimination number: ${need.elim}.</b> Any mix of ${need.elim} ${escH(need.seventh.name)} wins or ${escH(me.name)} losses and they can't pass the ${escH(need.seventh.name)}. They also need to stay ahead of the teams behind them.</p>`;
    else needs += `<p>They can't pass the ${escH(need.seventh.name)} on record alone; they need help from tiebreakers or other teams falling.</p>`;
  } else if (need.kind === "in" && p.top && p.top.id !== me.id) {
    needs += `<p>Still playing for seeding: ${p.topBack > 0 ? `${gms(p.topBack)} behind the ${tl(p.top)} for the #1 seed and the bye.` : `tied with the ${tl(p.top)} for the #1 seed.`}</p>`;
  } else if (need.kind === "in" && me.seed === 1) needs += `<p>Holds the #1 seed: home field and the only first-round bye.</p>`;
  if (needs) h += `<h3>What they need</h3>${needs}`;
  // this week
  const g = p.mine || p.done;
  if (g && me.clinch !== "e") {
    const home = g.home.id == id, my = home ? g.home : g.away, them = home ? g.away : g.home, opp = Playoff && p.opp ? p.opp : null;
    const oppName = escH((opp || {}).name || "");
    h += `<h3>This week${p.week ? " (week " + escH(p.week) + ")" : ""}</h3>`;
    if (g.state === "post") h += `<p>Played: ${my.score > them.score ? "won" : my.score < them.score ? "lost" : "tied"} ${my.score}-${them.score}. Already counted above.</p>`;
    else {
      h += `<p>${home ? "vs" : "@"} ${oppName || "opponent"} · ${g.state === "in" ? `<b>live, ${my.score}-${them.score}</b> (${escH(g.detail)})` : escH(new Date(g.startMs).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }))}</p>`;
      if (p.ifWin && p.ifLose) h += `<p>If they win: <b>${seedWords(p.ifWin, me.conf).replace(/, as a division leader.*|, a wild-card spot.*|, outside.*/, "")}${p.ifWin > 7 ? " (out)" : ""}</b> · If they lose: <b>${seedWords(p.ifLose, me.conf).replace(/, as a division leader.*|, a wild-card spot.*|, outside.*/, "")}${p.ifLose > 7 ? " (out)" : ""}</b></p>`;
    }
  }
  if (p.root.length) {
    h += `<p><b>Other games to watch this week:</b></p><ul class="plain">${p.root.map(r => {
      const when = r.g.state === "in" ? "live" : new Date(r.g.startMs).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
      return `<li>Root for the ${tl(r.pick)} over the ${tl(r.against)} <span class="dim small">(${escH(when)})</span>${r.big ? ` <span class="note">changes their seed</span>` : ""}</li>`;
    }).join("")}</ul>`;
  }
  // the race
  const shown = conf.filter(t => t.seed <= 7 || t.clinch !== "e");
  h += `<details><summary>${escH(me.conf)} playoff race</summary><table class="stand small"><tbody>${shown.map(t =>
    `<tr class="${t.id == id ? "mine" : ""}${t.seed === 7 ? " cutline" : ""}"><td class="dim">${t.seed}</td><td>${t.clinch ? `<span class="dim small">${escH(t.clinch)}-</span>` : ""}${tl(t)}</td><td>${t.w}-${t.l}${t.t ? "-" + t.t : ""}</td><td class="dim small">${escH(t.div.replace(/^(AFC|NFC) /, ""))}</td></tr>`).join("")}</tbody></table>
    ${keyLine(shown.map(t => [t.clinch, t.clinchText]))}<p class="dim small">Top 7 make the playoffs: the four division leaders, then three wild cards. The line is the cutoff.</p></details>`;
  h += `<p class="dim small">Seeds and clinches are ESPN's. The what-ifs count this week's other games as they stand right now and go by win percentage, so tiebreakers can change them. Magic numbers count a tie in record as a loss.</p>`;
  el.innerHTML = card("Playoff picture", h);
  // Keep it current while games that matter are being played.
  clearTimeout(showPlayoff.timer);
  if ((p.mine && p.mine.state === "in") || p.root.some(r => r.g.state === "in")) showPlayoff.timer = setTimeout(showPlayoff, 2 * 60000);
}

/** "z = clinched division · e = eliminated" for the letters shown in a table. */
function keyLine(pairs) {
  const m = {}; for (const [k, v] of pairs) if (k && v) m[k] = v;
  const ks = Object.keys(m).sort();
  return ks.length ? `<p class="dim small">Key: ${ks.map(k => `<b>${escH(k)}</b> = ${escH(m[k].toLowerCase())}`).join(" · ")}</p>` : "";
}

// ---------- NFL draft picture ----------
async function showDraft() {
  const el = document.getElementById("draft"); if (!el) return;
  let d, news = [];
  try { d = Playoff.draft(await Playoff.load(), id); } catch (e) { return; }
  if (!d) return;
  try { news = await Playoff.draftNews(id); } catch (e) { /* no news */ }
  const me = d.me;
  let h = `<p class="dim small">2027 NFL Draft: April 29 – May 1, on the National Mall in Washington, D.C.</p>`;
  if (d.kind === "set") {
    h += `<p class="big2">${d.seasonOver ? "First pick" : "If the season ended today"}: #${d.pick} overall</p>`;
    h += `<p class="dim">${d.seasonOver ? "The regular season is over, so this is set, apart from ties decided by strength of schedule." : "<b>Projected</b>: it moves every week as records change. The worst record picks first."}</p>`;
    if (d.ties.length) h += `<p class="note small">Same record as the ${d.ties.map(escH).join(", ")}; the NFL breaks that tie by strength of schedule (weaker schedule picks first).</p>`;
    h += `<table class="stand small"><tbody>${d.near.map((t, i) => { const n = d.pick - d.near.indexOf(me) + i;
      return `<tr class="${t.id == id ? "mine" : ""}"><td class="dim">#${n}</td><td>${tl(t)}</td><td>${t.w}-${t.l}${t.t ? "-" + t.t : ""}</td></tr>`; }).join("")}</tbody></table>`;
  } else {
    h += `<p class="big2">Playoff team: picks #19–#32</p><p class="dim">The further they go in the playoffs, the later they pick.${d.pick ? ` Losing in the wild-card round would put them around <b>#${d.pick}</b>.` : " As a #1 seed with a bye, they pick no earlier than #25."}</p>`;
  }
  if (d.rounds.length) h += `<p class="small"><b>${d.kind === "set" ? "Their picks" : "If out in the wild-card round"}:</b> ${d.rounds.map(([r, n]) => `R${r} #${n}`).join(" · ")}</p>
    <p class="dim small">Before traded picks and compensatory picks (rounds 3–7), which free feeds don't list.</p>`;
  if (news.length) h += `<h3>Draft talk</h3><ul class="plain">${news.map(n => `<li><a href="${escH(n.url)}" target="_blank" rel="noopener">${escH(n.title)}</a>${n.at ? ` <span class="dim small">${n.at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>` : ""}${n.mine ? "" : ' <span class="dim small">(all teams)</span>'}</li>`).join("")}</ul>`;
  h += `<p class="small"><a href="https://www.tankathon.com/nfl" target="_blank" rel="noopener">Full order with traded picks (Tankathon) ↗</a> · <a href="https://www.nfl.com/draft/" target="_blank" rel="noopener">NFL.com draft ↗</a></p>`;
  el.innerHTML = card("Draft picture", h);
}

// ---------- player stats (ESPN /teams/{id}/athletes/statistics, which allows browser requests) ----------
// Just the few stats fantasy drafts mostly go by.
const PCOLS = {
  passing: ["YDS", "TD", "INT"], rushing: ["YDS", "TD"], receiving: ["REC", "YDS", "TD"],
  defensive: ["TOT", "SACK", "INT"], kicking: ["FGM", "FG%", "PTS"],
  batting: ["AVG", "HR", "RBI", "R", "SB"], pitching: ["W", "SV", "ERA", "WHIP", "K"],
};
const PNAMES = { passing: "Passing", rushing: "Rushing", receiving: "Receiving", defensive: "Defense", kicking: "Kicking", punting: "Punting", batting: "Batting", pitching: "Pitching" };
async function showPlayerStats() {
  const el = document.getElementById("pstats"); if (!el) return;
  let j;
  try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/teams/${id}/athletes/statistics`); if (!r.ok) return; j = await r.json(); } catch (e) { return; }
  const season = ((j.season || {}).displayName || "") + (((j.season || {}).name || "").includes("Post") ? " playoffs" : "");
  let h = "";
  for (const c of j.results || []) {
    const cols = PCOLS[c.name]; if (!cols || !(c.leaders || []).length) continue;
    const val = (l, ab) => {
      const groups = l.statistics || [], mine = groups.find(g => g.name === c.name), order = mine ? [mine, ...groups.filter(g => g !== mine)] : groups;
      if (c.name === "defensive" && ab === "INT") { const g = groups.find(g => /interception/i.test(g.name)); const x = g && (g.stats || []).find(x => x.abbreviation === "INT"); return x ? x.displayValue : "0"; }
      for (const g of order) { const x = (g.stats || []).find(x => x.abbreviation === ab); if (x) return x.displayValue; }
      return "";
    };
    const rows = c.leaders.map(l => `<tr><td>${escH(l.athlete.shortName || l.athlete.displayName)} <span class="dim small">${escH((l.athlete.position || {}).abbreviation || "")}</span></td>${cols.map(ab =>
      `<td>${escH(val(l, ab))}${RANKED.has(ab) && parseFloat(String(val(l, ab)).replace(/,/g, "")) > 0 ? `<span class="rk" data-a="${escH(l.athlete.id)}" data-c="${c.name}" data-s="${escH(ab)}"></span>` : ""}</td>`).join("")}</tr>`);
    const head = `<tr><th></th>${cols.map(ab => `<th>${escH(ab)}</th>`).join("")}</tr>`;
    const top = rows.slice(0, 4).join(""), more = rows.slice(4).join("");
    h += `<h3>${escH(PNAMES[c.name] || c.displayName)}</h3><div class="pscroll"><table class="stand small pstat"><thead>${head}</thead><tbody>${top}</tbody></table></div>` +
      (more ? `<details><summary>All ${rows.length}</summary><div class="pscroll"><table class="stand small pstat"><thead>${head}</thead><tbody>${more}</tbody></table></div></details>` : "");
  }
  if (h) el.innerHTML = card(`Player stats${season ? " · " + escH(season) : ""}`, h + `<p class="dim small">The main stats fantasy drafts go by, from ESPN, best first. Tap "All" for everyone.
    The small #number is the player's place in the whole league in that stat (#1 = most).</p>`);
  addRanks(el);
}

// League ranks: ESPN's league-wide player lists (common/v3 byathlete, CORS allowed), kept 6 hours per team.
const RANKED = new Set(["YDS", "TD", "INT", "REC", "TOT", "SACK", "FGM", "HR", "RBI", "R", "SB", "W", "SV", "K"]);
const RANKSRC = {
  passing: ["offense:passing", "passing.passingYards", 150], rushing: ["offense:rushing", "rushing.rushingYards", 400],
  receiving: ["offense:receiving", "receiving.receivingYards", 600], defensive: ["defense:defensive", "defensive.totalTackles", 300],
  kicking: ["specialTeams:kicking", "kicking.fieldGoalsMade", 60], batting: ["batting", "batting.homeRuns", 700], pitching: ["pitching", "pitching.wins", 900],
};
async function addRanks(el) {
  const spans = [...el.querySelectorAll(".rk")]; if (!spans.length) return;
  const cats = [...new Set(spans.map(x => x.dataset.c))];
  const key = `ranks.${path}.${id}`, old = cfg.get(key, null), ranks = old && Date.now() - old.at < 6 * 3600000 ? old.r : {};
  await Promise.all(cats.filter(c => !ranks[c] && RANKSRC[c]).map(async c => {
    const [cat, sort, limit] = RANKSRC[c];
    try {
      const r = await fetch(`https://site.api.espn.com/apis/common/v3/sports/${path}/statistics/byathlete?isqualified=false&limit=${limit}&category=${encodeURIComponent(cat)}&sort=${encodeURIComponent(sort + ":desc")}`);
      if (!r.ok) return; const j = await r.json(), labels = (j.categories || []).map(x => [x.name.toLowerCase(), x.labels || []]), out = {};
      for (const a of j.athletes || []) {
        if (String((a.athlete || {}).teamId) !== String(id)) continue;
        const m = {};
        (a.categories || []).forEach((x, i) => {
          const [name, labs] = labels[i] || [x.name.toLowerCase(), []];
          const want = name === c || (c === "defensive" && name === "defensiveinterceptions");
          if (!want) return;
          labs.forEach((lab, k) => { const v = (x.ranks || [])[k]; if (v && v !== "-" && v !== "0" && !(lab in m)) m[lab] = v; });
        });
        out[a.athlete.id] = m;
      }
      ranks[c] = out;
    } catch (e) { /* ranks are extra */ }
  }));
  cfg.set(key, { at: (old && old.r === ranks) ? old.at : Date.now(), r: ranks });
  for (const sp of spans) { const v = ((ranks[sp.dataset.c] || {})[sp.dataset.a] || {})[sp.dataset.s]; if (v) sp.textContent = " #" + v; }
}
