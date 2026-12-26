"use strict";
// Learn section: same content as the frame (fishing-guide.json is shared with the frame app).
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const TABS = [["month", "This month"], ["fish", "Fish"], ["rivers", "Rivers & lakes"], ["calendar", "Calendar"], ["knots", "Knots"], ["methods", "Methods"], ["rules", "Rules"]];
const STATE_AB = { Massachusetts: "MA", Connecticut: "CT", "New York": "NY", Vermont: "VT", "New Hampshire": "NH", Maine: "ME", "New Jersey": "NJ" };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let G = null, player = null, riverMonth = new Date().getMonth() + 1, calendarFish = null, knotIndex = +(localStorage.getItem("learn.knot") || 0);
const speeches = {};

// ---- helpers ----
function monthList(arr) {
  const ms = new Set(arr || []); if (!ms.size) return "—";
  const sorted = [...ms].sort((a, b) => a - b);
  const start = sorted.find(m => !ms.has((m + 10) % 12 + 1)) ?? sorted[0];
  const order = [...Array(12).keys()].map(i => (start - 1 + i) % 12 + 1).filter(m => ms.has(m));
  const runs = [];
  for (const m of order) { const r = runs[runs.length - 1]; if (r && (r[r.length - 1] % 12) + 1 === m) r.push(m); else runs.push([m]); }
  return runs.map(r => r.length === 1 ? MON[r[0] - 1] : `${MON[r[0] - 1]} to ${MON[r[r.length - 1] - 1]}`).join(", ");
}
const fishName = id => { const f = G.fish.find(x => x.id === id); return f ? f.name.split(" (")[0] : null; };
const nowMonth = () => new Date().getMonth() + 1;
function doing(f, m) {
  return [f.spawn.includes(m) && "spawning", f.run.includes(m) && !f.spawn.includes(m) && "running", f.best.includes(m) && "good fishing"].filter(Boolean).join(", ");
}
let cardN = 0;
function card(title, inner, speech) {
  const id = "s" + (cardN++); speeches[id] = speech;
  return `<section class="card"><div class="head"><h2 class="lt">${esc(title)}</h2>${speech ? `<button class="icon" data-speak="${id}" aria-label="Read aloud">🔊</button>` : ""}</div>${inner}</section>`;
}
const bullets = items => `<ul class="bl">${items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
function monthBar(values, sel = nowMonth()) {
  return `<div class="mbar">${values.map((v, i) => `<span class="mv${v} ${i + 1 === sel ? "now" : ""}" data-rm="${i + 1}">${MON[i][0]}</span>`).join("")}</div>`;
}
/** Typical best time of day for the month; tidal water goes by the tide instead (same rules as the frame). */
function timeOfDay(r, m) {
  if (r.name.includes("Canal")) return "around the tide change, best at dawn.";
  if (r.name.includes("Hudson")) return "on a moving tide, early morning and evening.";
  if (r.name.includes("lakes") && [1, 2, 12].includes(m)) return "first light and the last hour before dark through the ice.";
  if ([12, 1, 2].includes(m)) return "midday, when the water is warmest.";
  if (m === 3) return "afternoons as the water warms.";
  if (m === 4 || m === 5) return "afternoon and evening hatches; cloudy days are great.";
  if (m === 6) return "mornings and evenings.";
  if (m === 7 || m === 8) return "first light and dusk; skip hot afternoons.";
  if (m === 9) return "mornings and evenings, more of the day as it cools.";
  return "all day; afternoons on cold days.";
}
const activeFish = (r, m) => r.fish.map(id => G.fish.find(f => f.id === id)).filter(f => f && doing(f, m));
function riverMonthText(r, m) {
  const v = r.months[m - 1] || 0, word = v === 2 ? "good." : v === 1 ? "fair." : "slow or closed.";
  const fish = activeFish(r, m).map(f => `${f.name.split(" (")[0]}: ${doing(f, m)}`).join(". ");
  return `${word} ${(r.monthNotes || {})[m] || ""} ${fish}. Best time of day: ${timeOfDay(r, m)}`;
}
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = "en-US"; u.rate = 0.95;
  speechSynthesis.speak(u);
}

// ---- tabs ----
function month() {
  const m = nowMonth(), mm = G.months[m - 1], name = MONTH_FULL[m - 1];
  let h = card(`${name} around ${G.home.split(",")[0]}`, bullets(mm.tips) + (mm.notes.length ? `<h3>Rules and dates this month</h3>${bullets(mm.notes)}` : ""),
    `${name}. ${mm.tips.join(" ")} ${mm.notes.join(" ")}`);
  h += card("Best places right now", mm.top.map(n => {
    const r = G.rivers.find(x => x.name === n); if (!r) return `<h3>${esc(n)}</h3>`;
    return `<h3>${esc(r.name)}</h3><p class="dim small">${esc(r.drive)} · ${esc(r.fish.map(fishName).filter(Boolean).join(", "))}</p><p>${esc(r.about)}</p>${r.warning ? `<p class="warn">⚠ ${esc(r.warning)}</p>` : ""}`;
  }).join(""), "Best places right now: " + mm.top.join(", "));
  const active = G.fish.filter(f => f.spawn.includes(m) || f.run.includes(m) || f.best.includes(m));
  h += card("What the fish are doing", active.map(f => `<p><b>${esc(f.name)}:</b> ${esc(doing(f, m))}</p>`).join(""),
    active.map(f => `${f.name} ${doing(f, m)}`).join(". "));
  h += `<section class="card"><p class="dim small">No salmon or steelhead run in the Berkshires. The closest are Connecticut's stocked salmon (Naugatuck) and the Salmon River in Pulaski, NY.</p></section>`;
  return h;
}

function fish() {
  const groups = [...new Set(G.fish.map(f => f.group))];
  return groups.map(g => `<h2 class="grp">${esc(g)}</h2>` + G.fish.filter(f => f.group === g).map(f => card(f.name, `
    <p class="dim">${esc(f.look)}</p>
    <p><b>Spawns:</b> ${monthList(f.spawn)} · <b>Runs:</b> ${monthList(f.run)} · <b>Best:</b> ${monthList(f.best)}</p>
    ${f.runNote ? `<p>${esc(f.runNote)}</p>` : ""}
    <p><b>How:</b> ${esc(f.methods)}</p><p><b>Where:</b> ${esc(f.where)}</p><p class="tip">Tip: ${esc(f.tip)}</p>`,
    `${f.name}. ${f.look} Spawns ${monthList(f.spawn)}. ${f.runNote} Best ${monthList(f.best)}. ${f.methods} ${f.tip}`)).join("")).join("");
}

function rivers() {
  const m = riverMonth, full = MONTH_FULL[m - 1], top = G.months[m - 1].top;
  let h = `<section class="card"><p class="dim small">Showing ${full}. Tap any month to see what each place is usually like then.</p>
    <div class="mpick">${MON.map((x, i) => `<button class="${i + 1 === m ? "on" : ""}" data-rm="${i + 1}">${x}</button>`).join("")}</div>
    <p class="dim small">Green = good, amber = fair, grey = slow or closed. Drive times are from ${esc(G.home)}.</p></section>`;
  for (const area of ["Close by", "Day trip", "Trip"]) {
    h += `<h2 class="grp">${area}</h2>`;
    for (const r of G.rivers.filter(x => x.area === area)) {
      const v = r.months[m - 1] || 0, word = v === 2 ? "Good" : v === 1 ? "Fair" : "Slow or closed";
      const act = activeFish(r, m), note = (r.monthNotes || {})[m];
      h += card(r.name, `
      <p class="dim small">${esc(r.drive)} · ${esc(r.fish.map(fishName).filter(Boolean).join(", "))}</p>
      ${monthBar(r.months, m)}
      <div class="mout"><p class="mw mw${v}">In ${full}: ${word}${top.includes(r.name) ? "  ★ a top pick this month" : ""}</p>
        ${note ? `<p>${esc(note)}</p>` : ""}
        ${act.length ? act.map(f => `<p class="small">${esc(f.name.split(" (")[0])}: ${esc(doing(f, m))}</p>`).join("") : `<p class="dim small">No species at their best here this month.</p>`}
        <p class="tip small">Best time of day: ${esc(timeOfDay(r, m))}</p></div>
      <p>${esc(r.about)}</p><p class="small"><b>Rules:</b> ${esc(r.rules)}</p>
      ${r.warning ? `<p class="warn">⚠ ${esc(r.warning)}</p>` : ""}
      ${r.gauge ? `<p><a class="btn" href="fishing.html?river=${esc(r.gauge)}">Live river gauge →</a></p>` : ""}`,
      `${r.name}. ${r.drive} away. In ${full}: ${riverMonthText(r, m)} ${r.rules} ${r.warning || ""}`);
    }
  }
  return h;
}

function calendar() {
  const now = nowMonth();
  const head = `<tr><th></th>${MON.map((m, i) => `<th class="${i + 1 === now ? "now" : ""}">${m[0]}</th>`).join("")}</tr>`;
  const one = calendarFish ? G.fish.find(f => f.id === calendarFish) : null;
  const rows = (one ? [one] : G.fish).map(f => `<tr class="${one ? "big" : ""}"><td class="fn"><button class="fbtn" data-fish="${esc(f.id)}">${esc(f.name.split(" (")[0])}</button></td>${MON.map((_, i) => {
    const m = i + 1;
    return `<td class="${m === now ? "now" : ""}">${f.best.includes(m) ? `<i class="cb"></i>` : ""}${f.run.includes(m) ? `<i class="cr"></i>` : ""}${f.spawn.includes(m) ? `<i class="cs"></i>` : ""}</td>`;
  }).join("")}</tr>`).join("");
  return card("Fish by month", `
    <div class="key"><span><i class="cb"></i>Best fishing</span><span><i class="cr"></i>Running / moving</span><span><i class="cs"></i>Spawning</span><span><i class="ct"></i>Today</span></div>
    ${one ? `<p><button data-fish="">← Show all fish</button></p>` : `<p class="dim small">Tap a fish to see just that one.</p>`}
    <div class="calwrap"><table class="fcal">${head}${rows}</table></div>
    <p class="dim small">Typical timing. Spawning and runs shift a few weeks with water temperature each year.</p>`) + (one ? oneFish(one) : "");
}
function oneFish(f) {
  const now = nowMonth();
  const months = MONTH_FULL.map((name, i) => { const w = doing(f, i + 1) || "quiet";
    return `<p class="small ${i + 1 === now ? "tip" : w === "quiet" ? "dim" : ""}">${i + 1 === now ? "<b>" : ""}${name}: ${w}${i + 1 === now ? "</b>" : ""}</p>`; }).join("");
  const spots = G.rivers.filter(r => r.fish.includes(f.id)).map(r => {
    const best = [...Array(12).keys()].map(i => i + 1).filter(m => r.months[m - 1] === 2 && f.best.includes(m));
    return `<p class="small">${esc(r.name)} (${esc(r.drive)})${best.length ? `: best ${monthList(best)}` : ""}</p>`;
  }).join("");
  return card(f.name, `${f.runNote ? `<p class="dim">${esc(f.runNote)}</p>` : ""}${months}<h3>Where</h3>${spots}<h3>How</h3><p class="small">${esc(f.methods)}</p><p class="tip">Tip: ${esc(f.tip)}</p>`,
    `${f.name}. ` + MONTH_FULL.map((n, i) => `${n}: ${doing(f, i + 1) || "quiet"}`).join(". "));
}

function knots() {
  const k = G.knots[knotIndex] || G.knots[0];
  const speed = +(localStorage.getItem("learn.speed") || 1);
  return `<div class="kpick">${G.knots.map((x, i) => `<button class="${i === knotIndex ? "on" : ""}" data-knot="${i}">${esc(x.name)}</button>`).join("")}</div>
    <section class="card">
      <div class="head"><h2 class="lt">${esc(k.name)}</h2><button class="icon" data-speak="knot" aria-label="Read aloud">🔊</button></div>
      <p class="dim">${esc(k.use)}</p>
      <canvas id="knot" class="knot"></canvas>
      <p class="kcap" id="kcap"></p>
      <div class="kctl"><button data-kstep="-1">⏮ Back</button><button id="kplay">⏸ Pause</button><button data-kstep="1">Next ⏭</button></div>
      <label class="kspeed">Speed <b id="kspd">${speed}×</b><input id="kspeed" type="range" min="0.25" max="2" step="0.25" value="${speed}"></label>
      <p class="tip">Tip: ${esc(k.tip)}</p>
    </section>`;
}
function startKnot() {
  const k = G.knots[knotIndex] || G.knots[0];
  speeches.knot = `${k.name}. ${k.use} ` + k.steps.map((s, n) => `Step ${n + 1}. ${s}`).join(" ") + ` Tip: ${k.tip}`;
  const cv = $("#knot");
  if (!player) player = new Knots.Player(cv, getComputedStyle(document.documentElement).getPropertyValue("--card").trim() || "#18232f");
  player.c = cv;
  player.speed = +(localStorage.getItem("learn.speed") || 1);
  player.onStep = i => {
    const s = k.steps;
    $("#kcap").textContent = i < s.length ? `Step ${i + 1} of ${s.length}: ${s[i]}` : `Step ${s.length} of ${s.length}: ${s[s.length - 1]}`;
  };
  player.show(k.id);
  syncPlay();
}
const syncPlay = () => { const b = $("#kplay"); if (b && player) b.textContent = player.playing ? "⏸ Pause" : "▶ Play"; };

function methods() {
  return G.methods.map(m => card(m.name, `<p class="dim">${esc(m.summary)}</p><h3>Gear</h3>${bullets(m.gear)}<h3>Tips</h3>${bullets(m.tips)}`,
    `${m.name}. ${m.summary} Gear: ${m.gear.join(". ")}. Tips: ${m.tips.join(" ")}`)).join("");
}

function rules() {
  const checked = new Date(G.checked + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  let h = `<p class="dim small">Rules change every year. These are short summaries checked on ${checked}. Check the official rules before you go.</p>`;
  G.rules.forEach((r, i) => {
    if (i === 0) h += `<h2 class="grp">Where we fish most: MA, CT and NY</h2>`;
    if (i === 3) h += `<h2 class="grp">Neighboring states: ${G.rules.slice(3).map(x => STATE_AB[x.state] || x.state).join(", ").replace(/, ([^,]*)$/, " and $1")}</h2>`;
    h += card(r.state, `<p class="dim small">Checked ${checked}</p>${bullets(r.points)}
    <p><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener">Official ${esc(r.state)} rules →</a></p>`, `${r.state}. ` + r.points.join(" "));
  });
  h += card("Sources", G.sources.map(s => `<p class="small"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></p>`).join(""));
  return h;
}

// ---- page ----
function show(tab) {
  if (!TABS.some(t => t[0] === tab)) tab = "month";
  if (player) player.playing = false;
  speechSynthesis && speechSynthesis.cancel();
  $("#tabs").innerHTML = TABS.map(([id, label]) => `<a class="${id === tab ? "on" : ""}" href="#${id}">${label}</a>`).join("");
  cardN = 0;
  $("#body").innerHTML = { month, fish, rivers, calendar, knots, methods, rules }[tab]();
  if (tab === "knots") startKnot();
  document.querySelector("#tabs .on")?.scrollIntoView({ inline: "center", block: "nearest" });
}

document.addEventListener("click", e => {
  const rm = e.target.closest("[data-rm]");
  if (rm) { riverMonth = +rm.dataset.rm; const y = scrollY; show("rivers"); scrollTo(0, y); return; }
  const fb = e.target.closest("[data-fish]");
  if (fb) { calendarFish = fb.dataset.fish || null; show("calendar"); scrollTo(0, 0); return; }
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.speak) speak(speeches[b.dataset.speak]);
  else if (b.dataset.knot) { knotIndex = +b.dataset.knot; localStorage.setItem("learn.knot", knotIndex); show("knots"); }
  else if (b.dataset.kstep) { player.goTo(player.step + +b.dataset.kstep); syncPlay(); }
  else if (b.id === "kplay") { player.playing = !player.playing; syncPlay(); }
});
document.addEventListener("input", e => {
  if (e.target.id === "kspeed") { const v = +e.target.value; player.speed = v; localStorage.setItem("learn.speed", v); $("#kspd").textContent = v + "×"; }
});
window.addEventListener("hashchange", () => show(location.hash.slice(1)));
fetch("fishing-guide.json").then(r => r.json()).then(g => { G = g; show(location.hash.slice(1)); })
  .catch(() => { $("#body").innerHTML = `<p class="dim">Couldn't load the guide. Check your connection and try again.</p>`; });
