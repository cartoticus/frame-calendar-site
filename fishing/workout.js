"use strict";
// Workout for the phone: the frame's programs, moves and guided timer (a port of WorkoutScreen.kt and
// FigureView.kt), using the same workouts.json. Levels and the weekly log are kept on this phone.
const $ = s => document.querySelector(s);
mountNav("WORKOUT");
const W = {
  get: (k, d) => { try { const v = localStorage.getItem("workout." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => localStorage.setItem("workout." + k, JSON.stringify(v)),
};
let lib = null, tab = "programs", selected = null;

// ---------- stick figures ----------
const BONES = [["neck", "hip"], ["fsh", "felb"], ["felb", "fhand"], ["fhip", "fknee"], ["fknee", "ffoot"], ["nhip", "nknee"], ["nknee", "nfoot"], ["nsh", "nelb"], ["nelb", "nhand"]];
const figures = new Set();
function drawFigure(cv, e, animate, t0) {
  const ctx = cv.getContext("2d"), dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  const s = Math.min(w, h) / 100, ox = (w - 100 * s) / 2, oy = (h - 100 * s) / 2, X = v => ox + v * s, Y = v => oy + v * s;
  const now = performance.now() - t0, frames = e.frames;
  const t = !animate || frames.length < 2 ? 1 : (1 - Math.cos((now % 2600) / 2600 * 2 * Math.PI)) / 2;
  const breathe = animate && frames.length < 2 ? Math.sin(now / 700) * 0.6 : 0;
  const a = frames[0], b = frames[frames.length - 1];
  const p = k => { const p0 = a[k] || [0, 0], p1 = b[k] || p0; return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t + (k === "head" || k === "neck" ? breathe : 0)]; };
  const line = (x1, y1, x2, y2, col, width) => { ctx.strokeStyle = col; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  line(X(2), Y(94), X(98), Y(94), "#2b3a4a", 2.5 * s);
  for (const pr of e.props || []) {
    if (pr.type === "wall") line(X(pr.x), Y(4), X(pr.x), Y(94), "#9fb0c0", 3 * s);
    if (pr.type === "chair") {
      const wood = "#b08048", cx = pr.x, cw = pr.w, seat = pr.seat;
      line(X(cx), Y(seat), X(cx + cw), Y(seat), wood, 2.6 * s); line(X(cx + 2), Y(seat), X(cx + 2), Y(94), wood, 2.6 * s);
      line(X(cx + cw - 2), Y(seat), X(cx + cw - 2), Y(94), wood, 2.6 * s);
      if (pr.back !== false) line(X(cx + 2), Y(seat), X(cx + 2), Y(seat - 24), wood, 2.6 * s);
    }
  }
  const near = "#5cc8ff", far = e.front ? near : "rgba(92,200,255,.6)";
  for (const [k1, k2] of BONES) { const p1 = p(k1), p2 = p(k2); line(X(p1[0]), Y(p1[1]), X(p2[0]), Y(p2[1]), k1.startsWith("f") ? far : near, 4.2 * s); }
  if (e.front) { const ls = p("fsh"), rs = p("nsh"), lh = p("fhip"), rh = p("nhip"); line(X(ls[0]), Y(ls[1]), X(rs[0]), Y(rs[1]), near, 4.2 * s); line(X(lh[0]), Y(lh[1]), X(rh[0]), Y(rh[1]), near, 4.2 * s); }
  const hd = p("head"); ctx.fillStyle = near; ctx.beginPath(); ctx.arc(X(hd[0]), Y(hd[1]), 6.2 * s, 0, 2 * Math.PI); ctx.fill();
}
function loop() {
  for (const cv of [...document.querySelectorAll("canvas[data-fig]")]) {
    const e = lib.exercises[cv.dataset.fig]; if (!e) continue;
    if (!cv._t0) { cv._t0 = performance.now(); figures.add(cv); }
    if (cv.dataset.anim || !cv._drawn) { drawFigure(cv, e, !!cv.dataset.anim, cv._t0); cv._drawn = true; }
  }
  requestAnimationFrame(loop);
}
const fig = (id, cls = "fig", anim = false) => `<canvas class="${cls}" data-fig="${id}"${anim ? ' data-anim="1"' : ""}></canvas>`;

// ---------- log ----------
const focusId = () => W.get("focus", "all");
const focus = () => lib.sports.find(s => s.id === focusId() && s.program) || null;
const level = l => Math.max(0, Math.min(l.steps.length - 1, W.get("level_" + l.id, l.start)));
const programs = () => [...(focus() ? [focus().program] : []), ...lib.programs, ...(focus() ? [] : lib.sports.filter(s => s.program).map(s => s.program))];
function weekText() {
  const days = { SUNDAY: 0, MONDAY: 1, SATURDAY: 6 }, ws = days[cfg.get("weekStart", "SATURDAY")] ?? 6;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const first = new Date(today); first.setDate(first.getDate() - ((today.getDay() - ws + 7) % 7));
  const done = W.get("log", []).filter(x => x.date >= dayKey(first));
  const nDays = new Set(done.map(x => x.date)).size, mins = done.reduce((a, x) => a + x.minutes, 0);
  const strength = new Set(done.filter(x => x.program !== "seven").map(x => x.date)).size;
  return !done.length ? "This week: nothing yet · goal 2+ strength days"
    : `This week: ${nDays} day${nDays === 1 ? "" : "s"} · ${mins} min · strength ${strength}/2` + (strength >= 2 ? " ✓" : "");
}
function logIt(program, minutes) {
  const cut = new Date(); cut.setDate(cut.getDate() - 400);
  W.set("log", [...W.get("log", []).filter(x => x.date > dayKey(cut)), { date: dayKey(new Date()), program, minutes: Math.max(1, minutes) }]);
}

// ---------- pages ----------
function render() {
  $("#week").textContent = weekText();
  $("#focus").innerHTML = lib.sports.map(s => `<button class="${(focus() ? focus().id : "all") === s.id ? "on" : ""}" data-focus="${s.id}">${s.emoji} ${escH(s.name)}</button>`).join("");
  $("#tabs").innerHTML = [["programs", "Programs"], ["exercises", "Exercises"], ["sources", "Sources"]].map(([k, l]) => `<button class="${tab === k ? "on" : ""}" data-tab="${k}">${l}</button>`).join("");
  $("#body").innerHTML = tab === "programs" ? renderPrograms() : tab === "exercises" ? renderExercises() : renderSources();
}
function renderPrograms() {
  const list = programs(); if (!list.some(p => p.id === selected)) selected = null;
  const f = focus();
  let html = f ? `<section class="card"><h2>${f.emoji} ${escH(f.name)} focus</h2><p>Muscles that matter: ${escH(f.muscles)}</p><p class="dim small">${escH(f.why)}</p></section>` : "";
  for (const p of list) {
    const on = p.id === selected;
    html += `<section class="card prog${on ? " sel" : ""}"><button class="ptitle" data-prog="${p.id}"><b>${p.emoji} ${escH(p.title)}</b><br><span class="dim small">${escH(p.subtitle)}</span><span class="chev">${on ? "▾" : "▸"}</span></button>
      ${on ? detail(p) : ""}</section>`;
  }
  return html;
}
function detail(p) {
  const f = focus();
  let html = `<div class="row2">${p.id === "seven" ? [1, 2, 3].map(r => `<button class="${W.get("sevenRounds", 1) === r ? "on" : ""}" data-rounds="${r}">${r} round${r > 1 ? "s" : ""}</button>`).join("") : ""}
    <button class="start" data-start="${p.id}">▶ Start</button></div>
    <p>${escH(p.why)}</p><p class="acc">📅 ${escH(p.schedule)}</p>${p.caution ? `<p class="note">⚠️ ${escH(p.caution)}</p>` : ""}`;
  if (p.type === "strength") {
    html += `<p class="dim small">Your levels: 3 sets of ${escH(p.reps)} reps each. Tap + when you hit 12 on all 3 sets.</p>`;
    for (const l of p.ladders) {
      const lv = level(l), e = lib.exercises[l.steps[lv]];
      html += `<div class="ladder"><button class="figb" data-ex="${e.id}">${fig(e.id, "fig sm")}</button><div class="lt"><span class="dim small"><b>${escH(l.name)}</b></span><br><b>${escH(e.name)}</b><br>
        <span class="dim small">Step ${lv + 1} of ${l.steps.length}${e.perSide ? " · each side" : ""}${e.kind === "hold" ? " · hold 20–40 s" : ""}</span></div>
        <div class="lb"><button data-level="${l.id}" data-d="-1">− easier</button><button data-level="${l.id}" data-d="1">+ harder</button></div></div>`;
    }
    if (f) html += `<p class="acc small">${f.emoji} ${escH(f.name)} finisher (added at the end): ${f.finisher.map(id => escH(lib.exercises[id].name)).join(", ")}</p>`;
  } else html += grid([...new Set(p.items)]);
  html += `<h3 class="dim">Sources</h3>` + p.sources.map(id => lib.sources.find(s => s.id === id)).filter(Boolean).map(s => `<p class="dim small">• ${escH(s.cite)}<br>&nbsp;&nbsp;${escH(s.finding)}</p>`).join("");
  return html;
}
const grid = ids => `<div class="exgrid">${ids.map(id => `<button class="exc" data-ex="${id}">${fig(id)}<span>${escH(lib.exercises[id].name)}</span></button>`).join("")}</div>`;
function renderExercises() {
  const f = focus(), list = Object.values(lib.exercises).filter(e => !f || (e.tags || []).includes(f.id));
  return `<p class="dim">${f ? `${list.length} moves that target the muscles that matter for ${escH(f.name.toLowerCase())}. Tap one for details.` : `All ${list.length} moves. Tap one to see it move and how to do it.`}</p>` + grid(list.map(e => e.id));
}
function renderSources() {
  return `<p class="dim">The research these programs are built on.</p>` + lib.sources.map(s => `<section class="card"><b>${escH(s.finding)}</b><p class="small">${escH(s.cite)}</p><p class="small"><a href="${escH(s.url)}" target="_blank" rel="noopener">${escH(s.url)}</a></p></section>`).join("") +
    `<p class="note">Not medical advice. If you have a heart, blood-pressure, joint or back condition, check with your doctor before starting. Stop if you feel pain, dizziness or chest discomfort.</p>`;
}
function showExercise(id) {
  const e = lib.exercises[id], dlg = $("#ex"), sports = lib.sports.filter(s => (e.tags || []).includes(s.id));
  dlg.querySelector(".ohead span").textContent = e.name;
  dlg.querySelector(".body").innerHTML = `${fig(e.id, "fig big", true)}<p class="acc">Works: ${escH(e.muscles)}</p><ul class="plain">${e.cues.map(c => `<li>${escH(c)}</li>`).join("")}</ul>
    ${e.perSide ? '<p class="dim small">Do both sides.</p>' : ""}${e.easier ? `<p class="dim small">Easier: ${escH(e.easier)}</p>` : ""}${e.harder ? `<p class="dim small">Harder: ${escH(e.harder)}</p>` : ""}
    ${sports.length ? `<p class="dim small">Good for: ${sports.map(s => s.emoji + " " + escH(s.name)).join("  ")}</p>` : ""}`;
  dlg.showModal();
}

// ---------- guided session ----------
function stepsFor(p) {
  const out = [], ex = id => lib.exercises[id];
  const circuit = (items, work, rest, rounds, roundRest, label) => {
    for (let r = 1; r <= rounds; r++) items.forEach((id, i) => {
      const e = ex(id), round = rounds > 1 ? `${label}round ${r} of ${rounds} · ` : label;
      out.push({ ex: e, title: e.name, seconds: work, note: round + `move ${i + 1} of ${items.length}` + (e.perSide ? " · switch sides halfway" : "") });
      const last = i === items.length - 1;
      if (!last && rest > 0) out.push({ ex: ex(items[i + 1]), title: "Rest", seconds: rest, note: "Next up", rest: true });
      if (last && r < rounds) out.push({ ex: ex(items[0]), title: "Rest", seconds: roundRest, note: `Round ${r + 1} starts with`, rest: true });
    });
  };
  if (p.type === "strength") {
    for (const id of p.warmup || []) out.push({ ex: ex(id), title: ex(id).name, seconds: p.warmupSeconds || 40, note: "Warm-up · easy pace" });
    p.ladders.forEach((l, li) => {
      const e = ex(l.steps[level(l)]);
      for (let s = 1; s <= p.sets; s++) {
        out.push({ ex: e, title: e.name, seconds: e.kind === "hold" ? 30 : 0, note: `${l.name} · set ${s} of ${p.sets} · ` + (e.kind === "hold" ? "hold" : `${p.reps} reps` + (e.perSide ? " each side" : "")) });
        const lastSet = s === p.sets && li === p.ladders.length - 1;
        if (!lastSet) out.push({ ex: s < p.sets ? e : ex(p.ladders[li + 1].steps[level(p.ladders[li + 1])]), title: "Rest", seconds: p.rest, note: "Next up", rest: true });
      }
    });
    const f = focus();
    if (f) { out.push({ ex: ex(f.finisher[0]), title: "Rest", seconds: 60, note: `${f.name} finisher next`, rest: true }); circuit(f.finisher, 40, 20, 1, 0, `${f.emoji} Finisher · `); }
  } else {
    const rounds = p.id === "seven" ? W.get("sevenRounds", 1) : p.rounds;
    if (p.items.length === 1) {
      const e = ex(p.items[0]);
      for (let r = 1; r <= rounds; r++) { out.push({ ex: e, title: e.name, seconds: p.work, note: `Hold ${r} of ${rounds}` }); if (r < rounds) out.push({ ex: e, title: "Rest", seconds: p.rest, note: `Next: hold ${r + 1} of ${rounds}`, rest: true }); }
    } else circuit(p.items, p.work, p.rest, rounds, p.roundRest, "");
  }
  return out;
}

const S = { p: null, steps: [], i: 0, endAt: 0, paused: -1, started: 0, lastBeep: -1, half: false, timer: 0, audio: null, wake: null };
function beep(freq, ms, vol = 0.25) {
  try {
    S.audio = S.audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = S.audio.createOscillator(), g = S.audio.createGain(); o.frequency.value = freq; g.gain.value = vol;
    o.connect(g); g.connect(S.audio.destination); o.start(); o.stop(S.audio.currentTime + ms / 1000);
  } catch (e) { /* no sound */ }
}
async function start(p) {
  S.p = p; S.steps = stepsFor(p); S.started = Date.now();
  try { S.wake = await navigator.wakeLock.request("screen"); } catch (e) { S.wake = null; }
  $("#session").hidden = false; document.body.classList.add("insession");
  go(0); clearInterval(S.timer); S.timer = setInterval(tick, 200);
}
function go(i) {
  if (i >= S.steps.length) { finish(true); return; }
  S.i = Math.max(0, i); const st = S.steps[S.i];
  S.endAt = st.seconds > 0 ? Date.now() + st.seconds * 1000 : 0; S.paused = -1; S.lastBeep = -1; S.half = false;
  const next = S.steps.slice(S.i + 1).find(x => !x.rest);
  $("#session").innerHTML = `<div class="stop">${escH(S.p.emoji)} ${escH(S.p.title)} · ${escH(st.note)}</div>
    ${st.ex ? fig(st.ex.id, "fig sess", true) : ""}
    <div class="stitle${st.rest ? " dim" : ""}">${st.rest ? "Rest" : escH(st.title)}</div>
    <div class="clock" id="clock"></div>
    ${!st.rest && st.ex ? `<ul class="plain cues">${st.ex.cues.map(c => `<li>${escH(c)}</li>`).join("")}</ul>` : ""}
    <div class="dim" id="upnext">${st.rest ? `${escH(st.note)}: ${escH(st.ex ? st.ex.name : "")}` : next ? `Then: ${escH(next.title)}` : "Last one!"}</div>
    <div class="dim small">Step ${S.i + 1} of ${S.steps.length}</div>
    <div class="ctl">${st.seconds === 0 ? '<button class="start" data-s="done">✓ Done with this set</button>' : `<button data-s="pause">${S.paused >= 0 ? "▶ Resume" : "⏸ Pause"}</button>`}
      <button data-s="back">⏮ Back</button><button data-s="skip">⏭ Skip</button><button data-s="stop">■ Stop</button></div>`;
  if (!st.rest) beep(880, 300);
  tick();
}
function tick() {
  if ($("#session").hidden || !S.steps.length) return;
  const st = S.steps[S.i], clock = $("#clock"); if (!clock) return;
  if (st.seconds === 0) { clock.textContent = "Go"; return; }
  const left = S.paused >= 0 ? S.paused : S.endAt - Date.now(), secs = Math.max(0, Math.ceil(left / 1000));
  clock.textContent = secs >= 60 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : secs;
  clock.classList.toggle("dim", S.paused >= 0 || !!st.rest);
  if (S.paused >= 0) return;
  if (secs >= 1 && secs <= 3 && secs !== S.lastBeep) { S.lastBeep = secs; beep(660, 120); }
  if (!st.rest && st.ex && st.ex.perSide && !S.half && left <= st.seconds * 500) { S.half = true; beep(1000, 400); $("#upnext").textContent = "Switch sides!"; }
  if (left <= 0) go(S.i + 1);
}
function finish(completed) {
  clearInterval(S.timer);
  const minutes = Math.floor((Date.now() - S.started) / 60000);
  if (completed || minutes >= 5) logIt(S.p.id, minutes);
  if (completed) beep(1200, 600);
  if (S.wake) { S.wake.release().catch(() => {}); S.wake = null; }
  $("#session").hidden = true; document.body.classList.remove("insession"); $("#session").innerHTML = "";
  render();
  if (completed) { $("#ex .ohead span").textContent = "Nice work! 🎉"; $("#ex .body").innerHTML = `<p class="big2">${escH(S.p.title)} done in ${Math.max(1, minutes)} min.</p><p>${escH(weekText())}</p>`; $("#ex").showModal(); }
}

document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.close) b.closest("dialog").close();
  else if (d.focus) { W.set("focus", d.focus); selected = null; render(); }
  else if (d.tab) { tab = d.tab; render(); }
  else if (d.prog) { selected = selected === d.prog ? null : d.prog; render(); b.scrollIntoView && document.querySelector(`[data-prog="${d.prog}"]`).scrollIntoView({ block: "nearest" }); }
  else if (d.rounds) { W.set("sevenRounds", +d.rounds); render(); }
  else if (d.level) { const l = programs().flatMap(p => p.ladders || []).find(x => x.id === d.level); W.set("level_" + l.id, Math.max(0, Math.min(l.steps.length - 1, level(l) + +d.d))); render(); }
  else if (d.ex) showExercise(d.ex);
  else if (d.start) start(programs().find(p => p.id === d.start));
  else if (d.s === "done" || d.s === "skip") go(S.i + 1);
  else if (d.s === "back") go(S.i - 1);
  else if (d.s === "stop") finish(false);
  else if (d.s === "pause") {
    if (S.paused >= 0) { S.endAt = Date.now() + S.paused; S.paused = -1; } else S.paused = Math.max(0, S.endAt - Date.now());
    b.textContent = S.paused >= 0 ? "▶ Resume" : "⏸ Pause"; tick();
  }
});

getJSON("workouts.json").then(j => {
  lib = { exercises: Object.fromEntries(j.exercises.map(e => [e.id, e])), programs: j.programs, sports: j.sports, sources: j.sources };
  render(); requestAnimationFrame(loop);
}).catch(() => { $("#body").innerHTML = '<p class="status err">Couldn\'t load the workouts.</p>'; });
