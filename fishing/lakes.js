"use strict";
// Lakes and ponds library. The list comes from lakes.json (state fish, boating and lake records, one entry per lake).
// Distances are worked out here, so the phone's location is never sent anywhere or saved.
// A detail the sources don't give is left out of lakes.json and shown as "Not listed", never guessed.

const $ = s => document.querySelector(s);
let LIB = null, here = null;

function miles(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
/** Rough drive time: roads wind, and longer trips use faster roads. Google Maps gives the real one. */
const driveMin = mi => 8 + 1.25 * mi;
function driveText(min) {
  const m = Math.max(5, Math.round(min / 5) * 5);
  return m < 60 ? `about ${m} min` : `about ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}
const mapsTo = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
const mapsAt = (lat, lon) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
const link = (url, text) => `<a href="${escH(url)}" target="_blank" rel="noopener">${escH(text)} ↗</a>`;

// ---------- where to measure from ----------
function fillNear() {
  $("#near").innerHTML = `<option value="gps">My location</option>` +
    places().map(p => `<option value="${escH(p.zip)}">${escH(p.name)}</option>`).join("");
  const want = cfg.get("lakes.near", "gps");
  $("#near").value = want;
  if ($("#near").value !== want) $("#near").value = "gps";
}
function locate() {
  const home = places()[0], v = $("#near").value;
  if (v !== "gps") { here = places().find(p => p.zip === v) || home; $("#where").textContent = ""; draw(); return; }
  if (!here) { here = home; draw(); }
  const fail = why => { here = home; $("#where").textContent = `${why} Showing lakes near ${home.name}.`; draw(); };
  if (!navigator.geolocation) { fail("This phone doesn't share its location."); return; }
  $("#where").textContent = "Finding your location…";
  navigator.geolocation.getCurrentPosition(
    p => { if ($("#near").value !== "gps") return; here = { name: "you", lat: p.coords.latitude, lon: p.coords.longitude }; $("#where").textContent = ""; draw(); },
    e => { if ($("#near").value === "gps") fail(e.code === 1 ? "Location is turned off for this site." : "Couldn't get your location."); },
    { maximumAge: 5 * 60000, timeout: 15000 });
}

// ---------- list ----------
const allFish = l => [...(l.fish || []), ...(l.alsoFish || [])];
/** A lake's distance is to its nearest launch when it has one, otherwise to the lake itself. */
const distance = l => Math.min(...((l.launches || []).filter(x => x.lat != null).concat(l).map(x => miles(here, x))));

function draw() {
  if (!LIB || !here) return;
  const reach = +$("#reach").value, fish = $("#fish").value, ramp = $("#ramp").checked, q = $("#q").value.trim().toLowerCase();
  const near = LIB.lakes.map(l => ({ l, mi: distance(l) })).filter(x => driveMin(x.mi) <= reach);
  const rows = near.filter(({ l }) => (!fish || allFish(l).includes(fish)) && (!ramp || (l.launches || []).length) &&
    (!q || `${l.name} ${l.aka || ""} ${l.town} ${l.state}`.toLowerCase().includes(q))).sort((a, b) => a.mi - b.mi);
  const who = here.name === "you" ? "you" : here.name;
  if (!near.length) {
    $("#rows").innerHTML = `<p>No lakes in the library are that close to ${escH(who)}.</p><p class="dim small">It covers ${escH(LIB.covers)} so far.</p>`;
    return;
  }
  $("#rows").innerHTML = `<p class="dim small">${rows.length} of ${near.length} near ${escH(who)}, closest first</p>` +
    (rows.length ? `<ul class="lakes">${rows.map(({ l, mi }) => `<li><a href="#${escH(l.id)}">
      <span class="ln"><b>${escH(l.name)}</b><span class="dim small">${escH(l.town)}, ${escH(l.state)}${l.acres ? ` · ${l.acres.toLocaleString()} acres` : ""}${(l.launches || []).length ? " · 🚤 launch" : ""}</span></span>
      <span class="ld small">${Math.round(mi)} mi<br><span class="dim">${driveText(driveMin(mi))}</span></span></a></li>`).join("")}</ul>`
      : `<p>None match those choices.</p>`);
}

// ---------- one lake ----------
const NONE = `<span class="dim">Not listed</span>`;
const fact = (k, v) => `<dt>${k}</dt><dd>${v || NONE}</dd>`;
function launchHtml(x) {
  const bits = [["Type", x.type], ["Parking", x.parking], ["Open", x.season], ["Run by", x.manager], ["Good to know", x.notes]].filter(b => b[1]);
  return `<div class="launch"><h3>${escH(x.name || "Boat launch")}</h3>
    <p>📍 ${x.address ? escH(x.address) : `<span class="dim">No street address listed.</span>`}</p>
    ${x.directions ? `<p class="small">${escH(x.directions)}</p>` : ""}
    ${x.lat != null ? `<p><a class="btn" href="${mapsTo(x.lat, x.lon)}" target="_blank" rel="noopener">🧭 Directions to the launch</a></p>` : ""}
    ${bits.map(([k, v]) => `<p class="small"><b>${k}:</b> ${escH(v)}</p>`).join("")}</div>`;
}
function showLake(l) {
  const mi = here ? distance(l) : null;
  const acres = l.acres ? `${l.acres.toLocaleString()} acres` : "";
  const depth = [l.maxDepth ? `${l.maxDepth} ft at the deepest` : "", l.avgDepth ? `${l.avgDepth} ft on average` : ""].filter(Boolean).join(", ");
  const launches = l.launches || [];
  $("#detail").innerHTML = `<div class="lhead"><a class="back" href="#">← Lakes</a><h1>${escH(l.name)}</h1></div>
    <p class="dim">${escH(l.town)}, ${escH(l.state)}${mi != null ? ` · ${Math.round(mi)} mi, ${driveText(driveMin(mi))}` : ""}${l.aka ? `<br>Also called ${escH(l.aka)}` : ""}</p>
    <section class="card"><div class="head"><h2>🚤 Public boat launch</h2></div>
      ${launches.length ? launches.map(launchHtml).join("") : `<p>${escH(l.noLaunch || "None listed by the state. Ask locally before you go.")}</p>`}
      ${l.access ? `<p class="small"><b>Boats and access:</b> ${escH(l.access)}</p>` : ""}</section>
    <section class="card"><div class="head"><h2>About the water</h2></div><dl class="facts">
      ${fact("Natural or man-made", l.origin && escH(l.origin))}
      ${fact("Fed by", l.fedBy && escH(l.fedBy))}
      ${l.dam ? fact("Dam", escH(l.dam)) : ""}
      ${fact("Size", acres)}${fact("Depth", depth)}
      ${fact("Location", `<a href="${mapsAt(l.lat, l.lon)}" target="_blank" rel="noopener">See it on the map ↗</a>`)}</dl></section>
    <section class="card"><div class="head"><h2>🐟 Fish</h2></div>
      ${(l.fish || []).length ? `<div class="chips">${l.fish.map(f => `<a href="records.html#${encodeURIComponent(f)}">${escH(f)}</a>`).join("")}</div><p class="dim small">Tap a fish for state and U.S. records.</p>` : `<p class="dim">Not listed</p>`}
      ${l.fishNote ? `<p class="small">${escH(l.fishNote)}</p>` : ""}
      ${(l.alsoFish || []).length ? `<p class="small"><b>Also there:</b> ${escH(l.alsoFish.join(", "))}</p>` : ""}
      ${l.stocked ? `<p class="small"><b>Stocking:</b> ${escH(l.stocked)}</p>` : ""}
      <p class="small"><a href="learn.html">Learn: rules, seasons and how to catch them</a></p></section>
    <section class="card"><div class="head"><h2>Where this came from</h2></div>
      <ul class="ilinks">${(l.src || []).map(([t, u]) => `<li>${link(u, t)}</li>`).join("")}</ul>
      <p class="dim small">Checked ${escH(LIB.checked)}. Access, fees and boat rules change, so read the signs at the launch.</p></section>`;
}
let listScroll = 0;
function route() {
  const l = LIB && location.hash.length > 1 && LIB.lakes.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
  const wasList = !$("#list").hidden;
  if (l && wasList) listScroll = scrollY;
  $("#list").hidden = !!l; $("#detail").hidden = !l;
  document.title = l ? l.name : "Lakes & ponds";
  if (l) { showLake(l); scrollTo(0, 0); } else if (!wasList) { draw(); scrollTo(0, listScroll); }
}

// ---------- start ----------
fillNear();
$("#reach").value = String(cfg.get("lakes.reach", 120));
$("#near").onchange = () => { cfg.set("lakes.near", $("#near").value); locate(); };
$("#reach").onchange = () => { cfg.set("lakes.reach", +$("#reach").value); draw(); };
$("#fish").onchange = $("#ramp").onchange = $("#q").oninput = draw;
addEventListener("hashchange", route);
getJSON("lakes.json").then(j => {
  LIB = j;
  $("#fish").insertAdjacentHTML("beforeend", [...new Set(j.lakes.flatMap(allFish))].sort().map(f => `<option>${escH(f)}</option>`).join(""));
  locate(); route();
}).catch(e => { $("#rows").innerHTML = `<p class="err">Couldn't open the lakes list: ${escH(e.message)}</p>`; });
