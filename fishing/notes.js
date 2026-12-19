"use strict";
// Phone -> frame fridge notes: a task in the "Frame notes" list; the frame shows open ones.
const LIST_NAME = "Frame notes";

async function send() {
  const text = $("#text").value.trim();
  if (!text) { status("Type a note first."); return; }
  $("#send").disabled = true; status("Sending…");
  try {
    const id = await findList(LIST_NAME);
    // Same shape the frame reads: first line as the title, any further lines as notes.
    const [title, ...rest] = text.split("\n");
    const body = { title: title.trim() };
    if (rest.join("\n").trim()) body.notes = rest.join("\n").trim();
    await api(`/lists/${id}/tasks`, { method: "POST", body: JSON.stringify(body) });
    $("#text").value = ""; localStorage.removeItem("notes.draft");
    status("Sent ✓ The frame checks for new notes about once a minute.");
    load(); showAccount();
  } catch (e) { status(e.message, true); }
  finally { $("#send").disabled = false; }
}

async function load() {
  try {
    const id = await findList(LIST_NAME);
    const res = await api(`/lists/${id}/tasks?showCompleted=true&showHidden=true&maxResults=30`);
    const items = (res.items || []).filter(t => t.title || t.notes).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    $("#list").innerHTML = items.length ? items.map(t => {
      const when = new Date(t.updated).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
      const seen = t.status === "completed";
      return `<li><div>${esc([t.title, t.notes && t.notes !== t.title ? t.notes : ""].filter(Boolean).join("\n"))}<br><span class="dim small">${when} · ${seen ? "✓ read on the frame" : "Sent, waiting for the frame"}</span></div>
        <button data-del="${esc(t.id)}" aria-label="Remove">✕</button></li>`;
    }).join("") : `<li class="dim">No notes yet.</li>`;
  } catch (e) { $("#list").innerHTML = `<li class="dim">${esc(e.message)}</li>`; }
}

async function remove(taskId) {
  try { await api(`/lists/${await findList(LIST_NAME)}/tasks/${taskId}`, { method: "DELETE" }); load(); }
  catch (e) { status(e.message, true); }
}

$("#send").addEventListener("click", send);
$("#reload").addEventListener("click", () => getToken(false).then(() => { load(); showAccount(); }, e => status(e.message, true)));
$("#list").addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (b) remove(b.dataset.del); });
$("#signout").addEventListener("click", () => {
  signOut();
  $("#list").innerHTML = `<li class="dim">Signed out.</li>`; status("");
});
$("#text").value = localStorage.getItem("notes.draft") || "";
$("#text").addEventListener("input", e => localStorage.setItem("notes.draft", e.target.value));
if (!CLIENT_ID) status("Almost ready: waiting for the Google sign-in key to be added.");
else if (token) { load(); showAccount(); }
