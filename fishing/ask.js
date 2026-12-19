"use strict";
// 🎤 Ask: the phone turns speech into text, adds it as a task in "Frame ask"; the frame asks Gemini,
// says the answer out loud, then completes the task with the answer in its notes.
const LIST_NAME = "Frame ask";
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, watching = null;

function setMic(on) { listening = on; $("#mic").classList.toggle("on", on); $("#hint").textContent = on ? "Listening… ask your question." : "Tap the mic and ask your question. The frame answers out loud."; }

function startMic() {
  if (!Rec) { status("This browser can't listen. Type your question instead.", true); return; }
  if (listening) { rec && rec.stop(); return; }
  rec = new Rec();
  rec.lang = "en-US"; rec.interimResults = true; rec.maxAlternatives = 1;
  let final = "";
  rec.onresult = e => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) final += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
    }
    $("#text").value = (final + interim).trim();
  };
  rec.onerror = e => { setMic(false); if (e.error !== "no-speech" && e.error !== "aborted") status("Mic problem: " + e.error, true); };
  rec.onend = () => { setMic(false); if (final.trim()) ask(); };
  // Ask for a sign-in token now, while the tap still counts as a user action, so sending later needs no popup.
  getToken(false).catch(() => {});
  rec.start(); setMic(true); status("");
}

async function ask() {
  const q = $("#text").value.trim();
  if (!q) { status("Say or type a question first."); return; }
  $("#send").disabled = true; status("Sending to the frame…");
  try {
    const id = await findList(LIST_NAME);
    const t = await api(`/lists/${id}/tasks`, { method: "POST", body: JSON.stringify({ title: q }) });
    $("#text").value = "";
    status("Sent ✓ The frame will answer out loud in a moment.");
    load(); showAccount(); watch(id, t.id);
  } catch (e) { status(e.message, true); }
  finally { $("#send").disabled = false; }
}

/** Checks every few seconds (for up to 3 minutes) until the frame has answered this question. */
function watch(listId, taskId) {
  clearInterval(watching);
  const started = Date.now(), until = started + 3 * 60000;
  let warned = false;
  watching = setInterval(async () => {
    if (Date.now() > until) {
      clearInterval(watching);
      // Close it so the frame doesn't answer it a second time later (e.g. after a restart).
      try { await api(`/lists/${listId}/tasks/${taskId}`, { method: "PATCH", body: JSON.stringify({ status: "completed" }) }); } catch (e) { /* fine */ }
      status("The answer didn't come back to the phone. If the frame spoke it, all is well; otherwise check that the frame is on.");
      load(); return;
    }
    if (!warned && Date.now() - started > 30000) {
      warned = true;
      status("Sent. The frame answers out loud, but it can only send the answer back to the phone once it has been signed in again with write access.");
    }
    try {
      const t = await api(`/lists/${listId}/tasks/${taskId}`);
      if (t.status === "completed") { clearInterval(watching); status("The frame answered ✓"); load(); }
    } catch (e) { /* keep trying */ }
  }, 4000);
}

function answerOf(t) {
  return (t.notes || "").trim();
}

async function load() {
  try {
    const id = await findList(LIST_NAME);
    const res = await api(`/lists/${id}/tasks?showCompleted=true&showHidden=true&maxResults=20`);
    const items = (res.items || []).filter(t => t.title).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    $("#list").innerHTML = items.length ? items.map(t => {
      const a = answerOf(t), done = t.status === "completed";
      return `<li><div><b>${esc(t.title)}</b><br>${done ? (a ? esc(a) : `<span class="dim">Answered out loud on the frame.</span>`) : `<span class="dim">Waiting for the frame…</span>`}</div>
        ${done && a ? `<button data-say="${esc(t.id)}" aria-label="Read on phone">🔊</button>` : ""}
        <button data-del="${esc(t.id)}" aria-label="Remove">✕</button></li>`;
    }).join("") : `<li class="dim">No questions yet.</li>`;
    window._asks = items;
  } catch (e) { $("#list").innerHTML = `<li class="dim">${esc(e.message)}</li>`; }
}

$("#mic").addEventListener("click", startMic);
$("#send").addEventListener("click", ask);
$("#reload").addEventListener("click", () => getToken(false).then(() => { load(); showAccount(); }, e => status(e.message, true)));
$("#list").addEventListener("click", async e => {
  const del = e.target.closest("[data-del]"), say = e.target.closest("[data-say]");
  if (del) { try { await api(`/lists/${await findList(LIST_NAME)}/tasks/${del.dataset.del}`, { method: "DELETE" }); load(); } catch (err) { status(err.message, true); } }
  if (say && "speechSynthesis" in window) {
    const t = (window._asks || []).find(x => x.id === say.dataset.say);
    speechSynthesis.cancel(); speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(answerOf(t)), { lang: "en-US" }));
  }
});
$("#signout").addEventListener("click", () => { signOut(); $("#list").innerHTML = `<li class="dim">Signed out.</li>`; status(""); });
if (!CLIENT_ID) status("Almost ready: waiting for the Google sign-in key to be added.");
else if (token) { load(); showAccount(); }
