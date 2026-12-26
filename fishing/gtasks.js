"use strict";
// Google sign-in shared by the companion pages. One sign-in covers Tasks (notes and questions for the
// frame, and the task counts on Home), Calendar read-only (event counts on Home) and the account email.
// Nothing is stored on any server of ours: the access token stays in this browser tab.

// OAuth "Web application" client in the Frame Calendar Google Cloud project (public, not a secret).
const CLIENT_ID = "206664455622-7a7ukgiqhk23v0omrdk8g1320eu7hg2a.apps.googleusercontent.com";
// Tasks, Calendar (read-only), plus the account email so the page can show which Google account it is using.
const SCOPE = "https://www.googleapis.com/auth/tasks https://www.googleapis.com/auth/calendar.readonly email";
const API = "https://tasks.googleapis.com/tasks/v1";

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let token = null, tokenExp = 0, tokenScope = "", tokenClient = null, pending = null;
const listIds = {};
try { const t = JSON.parse(sessionStorage.getItem("notes.token3") || "null"); if (t && t.exp > Date.now()) { token = t.token; tokenExp = t.exp; tokenScope = t.scope || ""; } } catch (e) {}

function status(msg, err) { const el = $("#status"); if (!el) return; el.textContent = msg; el.className = "status" + (err ? " err" : ""); }
/** True once this phone has signed in before (so a quiet sign-in can be tried). */
const wasSignedIn = () => !!localStorage.getItem("notes.signedIn");
/** True if the current sign-in allows calendar reading (sign-ins from before the companion app only had Tasks). */
const hasCalendar = () => /calendar/.test(tokenScope);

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
      token = r.access_token; tokenExp = Date.now() + (r.expires_in || 3600) * 1000; tokenScope = r.scope || "";
      sessionStorage.setItem("notes.token3", JSON.stringify({ token, exp: tokenExp, scope: tokenScope }));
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

/** Calls a Google API (full URL) with the sign-in token. */
async function gfetch(url, opts = {}, what = "Google") {
  const t = await getToken(false);
  const r = await fetch(url, { ...opts, headers: { Authorization: "Bearer " + t, "Content-Type": "application/json", ...(opts.headers || {}) } });
  if (r.status === 401) { token = null; sessionStorage.removeItem("notes.token3"); throw new Error("Your sign-in expired. Tap again to sign in."); }
  if (!r.ok) { const e = new Error(what + " said " + r.status); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const api = (path, opts = {}) => gfetch(API + path, opts, "Google Tasks");

/** Id of the task list with this title (trimmed, any case), created if missing. */
async function findList(name) {
  if (listIds[name]) return listIds[name];
  const res = await api("/users/@me/lists?maxResults=100");
  const hit = (res.items || []).find(l => l.title.trim().toLowerCase() === name.toLowerCase());
  listIds[name] = hit ? hit.id : (await api("/users/@me/lists", { method: "POST", body: JSON.stringify({ title: name }) })).id;
  return listIds[name];
}

/** Shows "Signed in as …" in #account (to compare with the frame's account). */
async function showAccount() {
  const el = document.querySelector("#account"); if (!el) return;
  try {
    const t = await getToken(false);
    const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: "Bearer " + t } });
    const u = r.ok ? await r.json() : null;
    el.textContent = u && u.email ? `Signed in as ${u.email}. The frame must use this same Google account.` : "";
  } catch (e) { el.textContent = ""; }
}

function signOut() {
  if (token && window.google) google.accounts.oauth2.revoke(token, () => {});
  token = null; for (const k in listIds) delete listIds[k];
  tokenScope = ""; sessionStorage.removeItem("notes.token3"); localStorage.removeItem("notes.signedIn");
}

