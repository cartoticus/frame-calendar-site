"use strict";
// Phone -> frame notes through Google Tasks. The phone signs in with Google (Tasks access only),
// and adds a task to the "Frame notes" list; the frame shows open tasks there as fridge notes.
// Nothing is stored on any server of ours: the access token stays in this browser tab.

// OAuth "Web application" client in the Frame Calendar Google Cloud project (public, not a secret).
const CLIENT_ID = "";
const SCOPE = "https://www.googleapis.com/auth/tasks";
const LIST_NAME = "Frame notes";
const API = "https://tasks.googleapis.com/tasks/v1";

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let token = null, tokenExp = 0, listId = null, tokenClient = null, pending = null;
try { const t = JSON.parse(sessionStorage.getItem("notes.token") || "null"); if (t && t.exp > Date.now()) { token = t.token; tokenExp = t.exp; } } catch (e) {}

function status(msg, err) { const el = $("#status"); el.textContent = msg; el.className = "status" + (err ? " err" : ""); }

/** Resolves with a valid access token, asking Google (silently after the first time) when needed. */
function getToken(interactive) {
  if (token && Date.now() < tokenExp - 60000) return Promise.resolve(token);
  if (!CLIENT_ID) return Promise.reject(new Error("The Notes page isn't set up yet (no Google sign-in key)."));
  if (!window.google || !google.accounts) return Promise.reject(new Error("Google sign-in is still loading. Try again in a moment."));
  if (!tokenClient) tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID, scope: SCOPE,
    callback: r => {
      const p = pending; pending = null;
      if (r.error) { p && p.reject(new Error(r.error_description || r.error)); return; }
      token = r.access_token; tokenExp = Date.now() + (r.expires_in || 3600) * 1000;
      sessionStorage.setItem("notes.token", JSON.stringify({ token, exp: tokenExp }));
      localStorage.setItem("notes.signedIn", "1");
      p && p.resolve(token);
    },
    error_callback: e => { const p = pending; pending = null; p && p.reject(new Error(e.message || e.type || "Sign-in was closed.")); },
  });
  return new Promise((resolve, reject) => {
    pending = { resolve, reject };
    tokenClient.requestAccessToken({ prompt: localStorage.getItem("notes.signedIn") && !interactive ? "" : "consent" });
  });
}

async function api(path, opts = {}) {
  const t = await getToken(false);
  const r = await fetch(API + path, { ...opts, headers: { Authorization: "Bearer " + t, "Content-Type": "application/json", ...(opts.headers || {}) } });
  if (r.status === 401) { token = null; sessionStorage.removeItem("notes.token"); throw new Error("Your sign-in expired. Tap Send again."); }
  if (!r.ok) throw new Error("Google Tasks said " + r.status);
  return r.status === 204 ? null : r.json();
}

async function findList() {
  if (listId) return listId;
  const res = await api("/users/@me/lists?maxResults=100");
  const hit = (res.items || []).find(l => l.title.trim().toLowerCase() === LIST_NAME.toLowerCase());
  listId = hit ? hit.id : (await api("/users/@me/lists", { method: "POST", body: JSON.stringify({ title: LIST_NAME }) })).id;
  return listId;
}

async function send() {
  const text = $("#text").value.trim();
  if (!text) { status("Type a note first."); return; }
  $("#send").disabled = true; status("Sending…");
  try {
    const id = await findList();
    // Same shape the frame reads: first line as the title, any further lines as notes.
    const [title, ...rest] = text.split("\n");
    const body = { title: title.trim() };
    if (rest.join("\n").trim()) body.notes = rest.join("\n").trim();
    await api(`/lists/${id}/tasks`, { method: "POST", body: JSON.stringify(body) });
    $("#text").value = ""; localStorage.removeItem("notes.draft");
    status("Sent ✓ It shows on the frame within about a minute.");
    load();
  } catch (e) { status(e.message, true); }
  finally { $("#send").disabled = false; }
}

async function load() {
  try {
    const id = await findList();
    const res = await api(`/lists/${id}/tasks?showCompleted=true&showHidden=true&maxResults=30`);
    const items = (res.items || []).filter(t => t.title || t.notes).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    $("#list").innerHTML = items.length ? items.map(t => {
      const when = new Date(t.updated).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
      const seen = t.status === "completed";
      return `<li><div>${esc([t.title, t.notes && t.notes !== t.title ? t.notes : ""].filter(Boolean).join("\n"))}<br><span class="dim small">${when} · ${seen ? "✓ read on the frame" : "on the frame now"}</span></div>
        <button data-del="${esc(t.id)}" aria-label="Remove">✕</button></li>`;
    }).join("") : `<li class="dim">No notes yet.</li>`;
  } catch (e) { $("#list").innerHTML = `<li class="dim">${esc(e.message)}</li>`; }
}

async function remove(taskId) {
  try { await api(`/lists/${await findList()}/tasks/${taskId}`, { method: "DELETE" }); load(); }
  catch (e) { status(e.message, true); }
}

$("#send").addEventListener("click", send);
$("#reload").addEventListener("click", () => getToken(false).then(load, e => status(e.message, true)));
$("#list").addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (b) remove(b.dataset.del); });
$("#signout").addEventListener("click", () => {
  if (token && window.google) google.accounts.oauth2.revoke(token, () => {});
  token = null; listId = null; sessionStorage.removeItem("notes.token"); localStorage.removeItem("notes.signedIn");
  $("#list").innerHTML = `<li class="dim">Signed out.</li>`; status("");
});
$("#text").value = localStorage.getItem("notes.draft") || "";
$("#text").addEventListener("input", e => localStorage.setItem("notes.draft", e.target.value));
if (!CLIENT_ID) status("Almost ready: waiting for the Google sign-in key to be added.");
else if (token) load();
