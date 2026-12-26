"use strict";
// Fly fishing rivers. fly.json holds each river's stretches, their rules, and the public places to park or walk in.
// Only spots a state source shows as public are in it. A spot placed from a printed map is marked "approx".

const NEAR_WHAT = "rivers";
let LIB = null;

const spotsOf = r => r.secs.flatMap(s => s.spots);
const distance = r => Math.min(...spotsOf(r).map(p => miles(here, p)));
const tagClass = t => t === "Fly fishing only" ? "fo" : t.startsWith("Catch and release") ? "cr" : "";
const tag = t => `<span class="tag ${tagClass(t)}">${escH(t)}</span>`;

// ---------- list ----------
function draw() {
  if (!LIB || !here) return;
  const reach = +$("#reach").value, rule = $("#rule").value, q = $("#q").value.trim().toLowerCase();
  const near = LIB.rivers.map(r => ({ r, mi: distance(r) })).filter(x => driveMin(x.mi) <= reach);
  const rows = near.filter(({ r }) => (!rule || r.secs.some(s => s.tag.startsWith(rule))) &&
    (!q || `${r.name} ${r.state} ${spotsOf(r).map(p => `${p.n} ${p.town}`).join(" ")}`.toLowerCase().includes(q))).sort((a, b) => a.mi - b.mi);
  const who = here.name === "you" ? "you" : here.name;
  const left = `<p class="dim small">Covers ${escH(LIB.covers)}. ${escH(LIB.leftOut)}</p>`;
  if (!near.length) { $("#rows").innerHTML = `<p>No rivers in the list are that close to ${escH(who)}.</p>${left}`; return; }
  $("#rows").innerHTML = `<p class="dim small">${rows.length} of ${near.length} near ${escH(who)}, closest first</p>` +
    (rows.length ? `<ul class="lakes">${rows.map(({ r, mi }) => {
      const n = spotsOf(r).length, flags = ["Fly fishing only", "Catch and release"].filter(t => r.secs.some(s => s.tag.startsWith(t)));
      return `<li><a href="#${escH(r.id)}">
      <span class="ln"><b>${escH(r.name)}</b><span class="dim small">${escH(r.state)} · ${n} spot${n === 1 ? "" : "s"}${flags.length ? ` · ${flags.map(escH).join(", ")}` : ""}</span></span>
      <span class="ld small">${Math.round(mi)} mi<br><span class="dim">${driveText(driveMin(mi))}</span></span></a></li>`;
    }).join("")}</ul>` : `<p>None match those choices.</p>`) + left;
}

// ---------- one river ----------
function spotHtml(p) {
  const mi = here ? miles(here, p) : null;
  return `<div class="spot"><p><b>${escH(p.n)}</b></p>
    <p class="dim small">${escH(p.town)}${mi != null ? ` · ${Math.round(mi)} mi, ${driveText(driveMin(mi))}` : ""}</p>
    ${p.how ? `<p class="small">${escH(p.how)}</p>` : ""}
    ${p.approx ? `<p class="small dim">The pin is approximate, taken from the state's map. Look for the signs when you get close.</p>` : ""}
    <p><a class="btn" href="${mapsTo(p.lat, p.lon)}" target="_blank" rel="noopener">🧭 Directions</a></p></div>`;
}
function secHtml(s) {
  const spots = here ? [...s.spots].sort((a, b) => miles(here, a) - miles(here, b)) : s.spots;
  return `<section class="card"><div class="head"><h2>${escH(s.name)}</h2></div>
    ${tag(s.tag)}
    ${s.where ? `<p class="small">${escH(s.where)}</p>` : ""}
    <h3>Rules here</h3><ul class="rules">${s.rules.map(x => `<li>${escH(x)}</li>`).join("")}</ul>
    ${spots.length ? `<h3>Where to go</h3>${spots.map(spotHtml).join("")}` : ""}
    ${s.src ? `<p class="small">${link(s.src[1], s.src[0])}</p>` : ""}</section>`;
}
function showRiver(r) {
  $("#detail").innerHTML = `<div class="lhead"><a class="back" href="#">← Rivers</a><h1>${escH(r.name)}</h1></div>
    <p>${escH(r.about)}</p>
    ${r.warn ? `<p class="warn">⚠ ${escH(r.warn)}</p>` : ""}
    <p class="small"><b>License:</b> ${escH(r.license)}</p>
    ${r.gauge ? `<p><a class="btn" href="fishing.html?river=${escH(r.gauge)}">Live river gauge →</a></p>` : ""}
    ${r.secs.map(secHtml).join("")}
    <section class="card"><div class="head"><h2>Official rules and sources</h2></div>
      <ul class="ilinks">${r.src.map(([t, u]) => `<li>${link(u, t)}</li>`).join("")}</ul>
      <p class="small"><a href="learn.html">Learn: fish, best months and methods</a></p>
      <p class="dim small">Checked ${escH(LIB.checked)}. Rules can change during the year, so check the state page and the signs at the river before you fish.</p></section>`;
}
let listScroll = 0;
function route() {
  const r = LIB && location.hash.length > 1 && LIB.rivers.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
  const wasList = !$("#list").hidden;
  if (r && wasList) listScroll = scrollY;
  $("#list").hidden = !!r; $("#detail").hidden = !r;
  document.title = r ? r.name : "Fly fishing rivers";
  if (r) { showRiver(r); scrollTo(0, 0); } else if (!wasList) { draw(); scrollTo(0, listScroll); }
}

// ---------- start ----------
fillNear();
$("#reach").value = String(cfg.get("fly.reach", 120));
$("#near").onchange = () => { cfg.set("lakes.near", $("#near").value); locate(); };
$("#reach").onchange = () => { cfg.set("fly.reach", +$("#reach").value); draw(); };
$("#rule").onchange = $("#q").oninput = draw;
addEventListener("hashchange", route);
getJSON("fly.json").then(j => { LIB = j; locate(); route(); })
  .catch(e => { $("#rows").innerHTML = `<p class="err">Couldn't open the rivers list: ${escH(e.message)}</p>`; });
