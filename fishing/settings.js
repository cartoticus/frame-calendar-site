"use strict";
// Settings for the phone companion. Everything is saved in this browser only.
mountNav("SETTINGS");

function drawPlaces() {
  const ps = places();
  $("#plist").innerHTML = ps.map((p, i) => `<li><span>${i === 0 ? "🏠 " : ""}${escH(p.name)} <span class="dim small">${escH(p.zip)}</span></span>
    ${i ? `<button data-home="${i}">Make home</button>` : ""}${ps.length > 1 ? `<button data-del="${i}" aria-label="Remove">✕</button>` : ""}</li>`).join("");
}
function drawTeams() {
  const mine = new Set(cfg.get("teams", []));
  $("#teams").innerHTML = Sports.LEAGUES.map(([lg, em]) => `<h3>${em} ${lg}</h3><div class="chips">${Sports.TEAMS[lg].slice().sort().map(t =>
    `<button class="${mine.has(lg + ":" + t) ? "on" : ""}" data-team="${escH(lg + ":" + t)}">${escH(t)}</button>`).join("")}</div>`).join("");
}
function drawCopied() {
  const at = cfg.get("copiedAt", 0);
  $("#copied").textContent = at ? `Last copied from a frame backup made ${new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.` : "";
}

async function drawLists() {
  try {
    const hc = new Set(cfg.get("hiddenCalendars", [])), ht = new Set(cfg.get("hiddenTaskLists", []));
    let html = "";
    if (hasCalendar()) {
      const cals = (await gfetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250", {}, "Google Calendar")).items || [];
      html += "<h3>📅 Calendars</h3>" + cals.map(c => `<label class="tog"><input type="checkbox" data-cal="${escH(c.id)}" ${hc.has(c.id) ? "" : "checked"}>
        <i style="background:${escH(c.backgroundColor || "#5cc8ff")}"></i>${escH(c.summaryOverride || c.summary || c.id)}</label>`).join("");
    }
    const skip = ["frame notes", "frame ask", "frame backup"];
    const lists = ((await api("/users/@me/lists?maxResults=100")).items || []).filter(l => !skip.includes(l.title.trim().toLowerCase()));
    html += "<h3>✅ Task lists</h3>" + lists.map(l => `<label class="tog"><input type="checkbox" data-list="${escH(l.title)}" ${ht.has(l.title) ? "" : "checked"}>${escH(l.title)}</label>`).join("");
    $("#cals").innerHTML = html;
  } catch (e) { $("#cals").innerHTML = `<p class="dim small">${escH(e.message)}</p>`; }
}

async function signedIn(interactive) {
  try {
    await getToken(interactive);
    showAccount(); drawLists();
  } catch (e) { if (interactive) status(e.message, true); }
}

document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (b.id === "signin") { token = null; tokenExp = 0; signedIn(true); }
  else if (b.id === "signout") { signOut(); $("#account").textContent = "Signed out."; $("#cals").innerHTML = '<p class="dim small">Sign in to choose.</p>'; }
  else if (b.id === "copy") {
    status("Reading the frame's backup…");
    try {
      await getToken(!wasSignedIn());
      const r = await copyFromFrame();
      status(`Copied: ${r.places} weather place${r.places === 1 ? "" : "s"} and ${r.teams} team${r.teams === 1 ? "" : "s"}.`);
      drawPlaces(); drawTeams(); drawCopied(); drawLists(); mountNavAgain();
    } catch (err) { status(err.message, true); }
  } else if (b.id === "addzip") {
    const zip = $("#zip").value.trim();
    if (!/^\d{5}$/.test(zip)) { status("Enter a 5-digit zip code.", true); return; }
    if (places().some(p => p.zip === zip)) { status("That place is already here."); return; }
    status("Looking up " + zip + "…");
    const p = await findPlace(zip);
    if (!p) { status("Couldn't find that zip code.", true); return; }
    cfg.set("places", [...places(), p]); $("#zip").value = ""; status("Added " + p.name + "."); drawPlaces();
  } else if (d.home) { const ps = places(), p = ps.splice(+d.home, 1)[0]; cfg.set("places", [p, ...ps]); drawPlaces(); }
  else if (d.del) { const ps = places(); ps.splice(+d.del, 1); cfg.set("places", ps); drawPlaces(); }
  else if (d.team) {
    const mine = new Set(cfg.get("teams", [])); mine.has(d.team) ? mine.delete(d.team) : mine.add(d.team);
    cfg.set("teams", [...mine]); b.classList.toggle("on");
  }
});
document.addEventListener("change", e => {
  const c = e.target;
  if (c.dataset.cal) { const s = new Set(cfg.get("hiddenCalendars", [])); c.checked ? s.delete(c.dataset.cal) : s.add(c.dataset.cal); cfg.set("hiddenCalendars", [...s]); }
  if (c.dataset.list) { const s = new Set(cfg.get("hiddenTaskLists", [])); c.checked ? s.delete(c.dataset.list) : s.add(c.dataset.list); cfg.set("hiddenTaskLists", [...s]); }
});
function mountNavAgain() { const n = document.querySelector(".menu"); if (n) { n.outerHTML = '<div id="nav"></div>'; mountNav("SETTINGS"); } }

drawPlaces(); drawTeams(); drawCopied();
if (wasSignedIn()) window.addEventListener("load", () => signedIn(false));
