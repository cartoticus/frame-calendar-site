"use strict";
// Holidays for the next 12 months, with the same kinds and countdowns as the frame's Holidays page.
const $ = s => document.querySelector(s);
mountNav("HOLIDAYS");
let off = new Set(cfg.get("holidayKindsOff", []));

function render() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const cds = Holidays.countdowns(today);
  $("#count").innerHTML = cds.length ? `<section class="card"><div class="head"><h2>Countdowns</h2></div>${cds.map(c => `<p class="big2">${c.emoji} ${escH(Holidays.countdownText(c, today))}</p>`).join("")}</section>` : "";
  $("#kinds").innerHTML = Holidays.ORDER.map(k => `<button class="${off.has(k) ? "" : "on"}" data-kind="${k}">${Holidays.KINDS[k]}</button>`).join("");
  const end = new Date(today); end.setFullYear(end.getFullYear() + 1);
  const list = Holidays.between(today, end).filter(h => !off.has(h.kind) && !/^Hanukkah \(day/.test(h.name));
  let html = "", month = "";
  for (const h of list) {
    const m = h.date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (m !== month) { html += (month ? "</ul></section>" : "") + `<section class="card"><div class="head"><h2>${m}</h2></div><ul class="hols">`; month = m; }
    const n = Holidays.daysTo(h.date, today);
    html += `<li class="${n === 0 ? "today" : ""}" data-h="${escH(h.name)}" data-k="${h.kind}" data-d="${dayKey(h.date)}"><span class="hd">${h.date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })}</span><span class="em">${h.emoji}</span>
      <span class="hn">${escH(h.name)}${h.note ? `<br><span class="dim small">${escH(h.note)}</span>` : ""}</span><span class="dim small">${n === 0 ? "today" : n === 1 ? "tomorrow" : n + " days"}</span></li>`;
  }
  $("#list").innerHTML = html ? html + "</ul></section>" : '<p class="dim">Turn on a kind of holiday above.</p>';
}

// What each holiday is (holiday_info.json, the same file the frame uses).
let INFO = null;
getJSON("holiday_info.json").then(j => { INFO = j; }).catch(() => { INFO = {}; });
function infoFor(name, kind) {
  const I = INFO || {}, noEmoji = name.replace(/\s*\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D]*$/u, "").trim();
  return I[name] || I[noEmoji] || I[name.replace(/ \(day \d+\)$/, "")] || (kind === "FUN" ? I._fun : "") || "No description yet.";
}
function showInfo(li) {
  const dlg = document.getElementById("info"), d = new Date(li.dataset.d + "T12:00");
  dlg.querySelector(".ohead span").textContent = li.dataset.h;
  dlg.querySelector(".body").innerHTML = `<p class="dim">${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })} · ${escH(Holidays.KINDS[li.dataset.k])}</p><p>${escH(infoFor(li.dataset.h, li.dataset.k))}</p>`;
  dlg.showModal();
}

document.addEventListener("click", e => {
  if (e.target.closest("[data-close]")) { e.target.closest("dialog").close(); return; }
  const li = e.target.closest("[data-h]"); if (li) { showInfo(li); return; }
  const b = e.target.closest("[data-kind]"); if (!b) return;
  const k = b.dataset.kind; off.has(k) ? off.delete(k) : off.add(k);
  cfg.set("holidayKindsOff", [...off]); render();
});
render();
