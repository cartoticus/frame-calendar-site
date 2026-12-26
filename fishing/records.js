"use strict";
// Record fish by species: each state's own list plus the largest found for the U.S. and the world.
// The data is in fish-records.json. A record the sources don't give is shown as "Not listed", never guessed.

const $ = s => document.querySelector(s);
const STATES = { MA: "Massachusetts", CT: "Connecticut", NY: "New York", VT: "Vermont", NH: "New Hampshire" };
// Names used on lake pages that share a record with another name here.
const SAME = { "Atlantic salmon": "Landlocked salmon" };
// So a search for "sunfish" also finds the kinds that don't have it in their name.
const GROUP = { Bluegill: "sunfish panfish", Pumpkinseed: "sunfish panfish", "Black crappie": "calico bass panfish", "White crappie": "panfish", Muskellunge: "muskie" };
let REC = null;
const link = ([text, url]) => `<a href="${escH(url)}" target="_blank" rel="noopener">${escH(text)} ↗</a>`;
const cap = s => s[0].toUpperCase() + s.slice(1);

// ---------- list ----------
/** The headline record for the chosen place: heaviest by weight if there is one, otherwise by length. */
function headline(f, st) {
  if (st === "US") return f.us;
  const r = f.rec.filter(x => x.st === st);
  return r.find(x => x.kind === "weight" && !(x.note || "").includes("bow")) || r[0];
}
function draw() {
  const st = $("#st").value, q = $("#q").value.trim().toLowerCase();
  const rows = REC.fish.filter(f => `${f.name} ${GROUP[f.name] || ""}`.toLowerCase().includes(q)).map(f => [f, headline(f, st)]).filter(([, r]) => r || st === "US");
  $("#rows").innerHTML = rows.length ? `<ul class="lakes">${rows.map(([f, r]) => `<li><a href="#${encodeURIComponent(f.name)}">
    <span class="ln"><b>${escH(f.name)}</b><span class="dim small">${r ? escH(r.water) + (r.when ? `, ${escH(r.when)}` : "") : "No U.S. record found"}</span></span>
    <span class="ld">${r ? escH(r.size) : ""}</span></a></li>`).join("")}</ul>` : `<p>No records match that.</p>`;
}

// ---------- one species ----------
const one = r => `<p><b>${escH(r.size)}</b>${r.also ? `, ${escH(r.also)}` : ""}<br>${escH(r.water)}${r.when ? `, ${escH(r.when)}` : ""}${r.note ? `<br><span class="dim small">${escH(cap(r.note))}.</span>` : ""}</p>`;
function big(title, r) {
  return `<section class="card"><div class="head"><h2>${title}</h2></div>${one(r)}<p class="small">Source: ${link(r.src)}</p></section>`;
}
function stateHtml(f, st) {
  const by = (kind, title) => {
    const r = f.rec.filter(x => x.st === st && x.kind === kind);
    return r.length ? `<h3>${title}${r.length > 1 && !r.some(x => (x.note || "")) ? " (tie)" : ""}</h3>${r.map(one).join("")}` : "";
  };
  const body = by("weight", "By weight") + by("length", "Catch and release, by length");
  return `<section class="card"><div class="head"><h2>${STATES[st]}</h2></div>${body || `<p class="dim">Not listed</p>`}<p class="small">Source: ${link(REC.states[st])}</p></section>`;
}
function showFish(f) {
  $("#detail").innerHTML = `<div class="lhead"><a class="back" href="#">← Records</a><h1>${escH(f.name)}</h1></div>
    ${f.us ? big(f.us.world ? "🇺🇸 Largest in the U.S. and the world" : "🇺🇸 Largest in the U.S.", f.us) : `<section class="card"><div class="head"><h2>🇺🇸 Largest in the U.S.</h2></div><p class="dim">Not listed</p></section>`}
    ${f.world ? big("🌎 World record", f.world) : ""}
    ${Object.keys(STATES).map(st => stateHtml(f, st)).join("")}
    <p class="dim small">Checked ${escH(REC.checked)}. State records come from each state's own list. New York's list is dated December 10, 2025. U.S. and world records are rod-and-reel catches by weight, gathered from the sources linked, so a very new record may be missing.</p>`;
}
let listScroll = 0;
function route() {
  let want = decodeURIComponent(location.hash.slice(1));
  want = SAME[want] || want;
  const f = want && REC.fish.find(x => x.name === want);
  const wasList = !$("#list").hidden;
  if (f && wasList) listScroll = scrollY;
  $("#list").hidden = !!f; $("#detail").hidden = !f;
  document.title = f ? `${f.name} records` : "Record fish";
  if (f) { showFish(f); scrollTo(0, 0); return; }
  // A lake may only say "Trout" or "Sunfish": show every fish with that in its name.
  if (want) { $("#q").value = want; $("#st").value = "US"; }
  draw();
  if (!wasList) scrollTo(0, listScroll);
}

// ---------- start ----------
$("#st").insertAdjacentHTML("beforeend", Object.entries(STATES).map(([k, v]) => `<option value="${k}">${v}</option>`).join(""));
$("#st").value = cfg.get("records.state", "US");
$("#st").onchange = () => { cfg.set("records.state", $("#st").value); draw(); };
$("#q").oninput = draw;
addEventListener("hashchange", () => REC && route());
getJSON("fish-records.json").then(j => { REC = j; route(); })
  .catch(e => { $("#rows").innerHTML = `<p class="err">Couldn't open the records: ${escH(e.message)}</p>`; });
