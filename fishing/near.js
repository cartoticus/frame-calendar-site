"use strict";
// Shared by the lakes and fly fishing pages: where to measure from, distances, drive times and map links.
// Each page sets NEAR_WHAT (the word for what it lists) and draw(). The phone's location is never sent anywhere or saved.

const $ = s => document.querySelector(s);
let here = null;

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
  const fail = why => { here = home; $("#where").textContent = `${why} Showing ${NEAR_WHAT} near ${home.name}.`; draw(); };
  if (!navigator.geolocation) { fail("This phone doesn't share its location."); return; }
  $("#where").textContent = "Finding your location…";
  navigator.geolocation.getCurrentPosition(
    p => { if ($("#near").value !== "gps") return; here = { name: "you", lat: p.coords.latitude, lon: p.coords.longitude }; $("#where").textContent = ""; draw(); },
    e => { if ($("#near").value === "gps") fail(e.code === 1 ? "Location is turned off for this site." : "Couldn't get your location."); },
    { maximumAge: 5 * 60000, timeout: 15000 });
}
