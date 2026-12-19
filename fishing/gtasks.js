"use strict";
// Google sign-in and Tasks calls shared by the Notes and Ask pages. The phone signs in with Google
// (Tasks access only) and talks to the frame through two task lists: "Frame notes" and "Frame ask".
// Nothing is stored on any server of ours: the access token stays in this browser tab.

// OAuth "Web application" client in the Frame Calendar Google Cloud project (public, not a secret).
const CLIENT_ID = "206664455622-7a7ukgiqhk23v0omrdk8g1320eu7hg2a.apps.googleusercontent.com";
const SCOPE = "https://www.googleapis.com/auth/tasks";
const API = "https://tasks.googleapis.com/tasks/v1";

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let token = null, tokenExp = 0, tokenClient = null, pending = null;
const listIds = {};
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

/** Id of the task list with this title (trimmed, any case), created if missing. */
async function findList(name) {
  if (listIds[name]) return listIds[name];
  const res = await api("/users/@me/lists?maxResults=100");
  const hit = (res.items || []).find(l => l.title.trim().toLowerCase() === name.toLowerCase());
  listIds[name] = hit ? hit.id : (await api("/users/@me/lists", { method: "POST", body: JSON.stringify({ title: name }) })).id;
  return listIds[name];
}

function signOut() {
  if (token && window.google) google.accounts.oauth2.revoke(token, () => {});
  token = null; for (const k in listIds) delete listIds[k];
  sessionStorage.removeItem("notes.token"); localStorage.removeItem("notes.signedIn");
}

