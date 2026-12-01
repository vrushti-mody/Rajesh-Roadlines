/* RRPL admin: sign in, edit every section, answer the questions Ask RRPL missed, test the bot, publish. */
import { SECTIONS, section, validate, isEmpty } from "./sections.mjs";

const R = window.RRPL, D = window.RRPL_DATA, T = window.RRPL_TOOLS, C = window.RRPL_CONFIG, esc = R.esc;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const API = "/api/admin";
let state = { inboxNew: 0, inboxKind: "", inboxStatus: "", inboxOpen: null, view: null, value: null, saved: null, dirty: false, meta: null, filter: "", open: new Set(), pendingMiss: null, misses: [] };

/* ---------------- API ---------------- */
async function api(path, opts = {}) {
  /* The session lives in an HttpOnly cookie set by the server; the header proves the request comes from this page. */
  const r = await fetch(API + path, { ...opts, credentials: "same-origin", headers: { "Content-Type": "application/json", "X-RRPL-Admin": "1" }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  let j = {};
  try { j = await r.json(); } catch { /* empty */ }
  if (r.status === 401 && path !== "/login" && path !== "/me") { showLogin("Your session ended. Please sign in again."); throw Object.assign(new Error(j.error || "Please sign in again."), { status: 401 }); }
  if (!r.ok) throw Object.assign(new Error(j.error || "Request failed (" + r.status + ")"), { status: r.status });
  return j;
}
function toast(msg, bad) {
  const t = $("#toast"); t.textContent = msg; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3800);
}
const when = (d) => d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "never";

/* ---------------- Sign in ---------------- */
function showLogin(msg) {
  $("#app").hidden = true; $("#login").hidden = false;
  $("#l-status").textContent = msg || ""; $("#l-status").className = "form-status" + (msg ? " bad" : "");
  setTimeout(() => $("#l-email").focus(), 50);
}
async function signOut(msg) { try { await api("/logout", { method: "POST" }); } catch { /* ignore */ } showLogin(msg); }
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const st = $("#l-status"); st.className = "form-status"; st.textContent = "Signing in…";
  try {
    await api("/login", { method: "POST", body: { email: $("#l-email").value, password: $("#l-pass").value } });
    $("#l-pass").value = "";
    start();
  } catch (err) { st.className = "form-status bad"; st.textContent = err.message; }
});
$("#signout").addEventListener("click", () => { if (confirmLeave()) signOut(); });

/* ---------------- Shell ---------------- */
async function start() {
  try {
    const me = await api("/me");
    $("#me").textContent = me.email;
    $("#login").hidden = true; $("#app").hidden = false;
    await refreshMeta();
    try { state.misses = (await api("/misses")).misses; } catch { state.misses = []; }
    try { state.inboxNew = (await api("/inbox?status=new")).newTotal; } catch { state.inboxNew = 0; }
    drawNav();
    go(location.hash.slice(1) || "inbox");
  } catch (err) {
    showLogin(err.status === 401 ? "" : err.message);
  }
}
async function refreshMeta() { state.meta = await api("/sections"); drawPublish(); }
function savedInfo(key) { return (state.meta?.sections || []).find((s) => s.key === key); }
function unpublished() {
  const p = state.meta?.publishedAt ? new Date(state.meta.publishedAt) : null;
  return (state.meta?.sections || []).filter((s) => !state.meta.live.includes(s.key) && (!p || new Date(s.updatedAt) > p));
}
function drawPublish() {
  const bar = $("#publish-bar"), n = unpublished().length;
  bar.innerHTML = `<span>${n ? `<strong>${n}</strong> change${n > 1 ? "s" : ""} not on the site yet` : "Site is up to date"} · last published ${esc(when(state.meta.publishedAt))}</span>` +
    `<button class="btn btn-primary btn-sm" type="button" id="publish"${n ? "" : " disabled"}>Publish site</button>`;
  $("#publish").addEventListener("click", publish);
}
async function publish() {
  if (state.dirty && !confirm("You have unsaved changes in this section. Publish without them?")) return;
  try {
    await api("/publish", { method: "POST" });
    toast("Publishing. The site updates in about a minute.");
    await refreshMeta(); drawNav();
  } catch (err) { toast(err.message, true); }
}
function drawNav() {
  const groups = [];
  SECTIONS.forEach((s) => { let g = groups.find((x) => x.name === s.group); if (!g) groups.push(g = { name: s.group, items: [] }); g.items.push(s); });
  const unpub = unpublished().map((s) => s.key);
  $("#nav").innerHTML = `<h2>Inbox</h2><button type="button" data-go="inbox">Requests and applications${state.inboxNew ? `<span class="badge red">${state.inboxNew}</span>` : ""}</button>` +
    `<h2>Shipments</h2><button type="button" data-go="lrs">LR tracking<span class="badge">Live</span></button>` + groups.map((g) => `<h2>${esc(g.name)}</h2>` + g.items.map((s) =>
    `<button type="button" data-go="${s.key}">${esc(s.title)}${s.live ? '<span class="badge">Live</span>' : unpub.includes(s.key) ? '<span class="badge warn">To publish</span>' : ""}</button>`).join("")
    + (g.name === "Chatbot" ? `<button type="button" data-go="misses">Unanswered questions${state.misses.length ? `<span class="badge red">${state.misses.length}</span>` : ""}</button><button type="button" data-go="test">Test the bot</button>` : "")).join("")
    + `<h2>Account</h2><button type="button" data-go="import">Import site data</button><button type="button" data-go="team">Team and password</button>`;
  $$("#nav [data-go]").forEach((b) => b.setAttribute("aria-current", String(b.dataset.go === state.view)));
}
$("#nav").addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) go(b.dataset.go); });
function confirmLeave() { return !state.dirty || confirm("You have unsaved changes. Leave without saving?"); }
window.addEventListener("beforeunload", (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });

async function go(view) {
  if (view !== state.view && !confirmLeave()) return;
  state.view = view; state.dirty = false; state.filter = ""; state.open = new Set();
  history.replaceState(null, "", "#" + view);
  drawNav();
  const main = $("#main");
  main.innerHTML = '<p class="a-meta">Loading…</p>';
  try {
    if (view === "misses") return drawMisses();
    if (view === "test") return drawTest();
    if (view === "team") return drawTeam();
    if (view === "import") return drawImport();
    if (view === "inbox") return drawInbox();
    if (view === "lrs") return drawLrs();
    const s = section(view) || section("qa");
    state.view = s.key;
    const j = await api("/sections/" + s.key);
    const fromSite = j.value == null;
    let v = clone(fromSite ? s.fromSite(D, T, C) : j.value);
    if (v == null) v = s.kind === "object" ? blank(s) : [];
    state.value = v;
    state.saved = JSON.stringify(state.value);
    state.fromSite = fromSite; state.info = j;
    drawSection();
    if (state.pendingMiss && s.key === "qa") addItem({ question: state.pendingMiss.q });
  } catch (err) { main.innerHTML = `<div class="card setup"><h2>Can't load this section</h2><p>${esc(err.message)}</p></div>`; }
  main.focus({ preventScroll: true });
}
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));

/* ---------------- Section editor ---------------- */
function fieldDefault(f) { return f.default != null ? f.default : f.type === "bool" ? false : f.type === "lines" || f.type === "pairs" ? [] : f.type === "number" ? 0 : ""; }
function blank(s) { const o = {}; s.fields.forEach((f) => { o[f.k] = fieldDefault(f); }); return o; }
function summaryOf(s, it) {
  const keys = Array.isArray(s.summary) ? s.summary : [s.summary || s.fields[0].k];
  return keys.map((k) => {
    const f = s.fields.find((x) => x.k === k), v = it[k];
    const o = f && f.type === "select" && f.options.find((x) => String(x[0]) === String(v));
    return o ? o[1] : v;
  }).filter((x) => x !== "" && x != null).join(" → ") || "(new item)";
}
function fieldHtml(f, v, idx) {
  const id = `f-${idx}-${f.k}`, attrs = `id="${id}" data-i="${idx}" data-k="${f.k}"`;
  const wide = ["textarea", "lines", "pairs"].includes(f.type) || f.k === "question" || f.k === "answer" ? " wide" : "";
  if (f.type === "bool") return `<div class="f${wide}"><label class="chk"><input type="checkbox" ${attrs}${v ? " checked" : ""}> ${esc(f.label)}</label></div>`;
  let input;
  if (f.type === "select") input = `<select ${attrs}>${f.options.map((o) => `<option value="${esc(o[0])}"${String(v) === String(o[0]) ? " selected" : ""}>${esc(o[1])}</option>`).join("")}</select>`;
  else if (f.type === "textarea") input = `<textarea ${attrs} rows="${f.rows || 3}">${esc(v)}</textarea>`;
  else if (f.type === "lines") input = `<textarea ${attrs} rows="${f.rows || 3}">${esc((v || []).join("\n"))}</textarea>`;
  else if (f.type === "pairs") input = `<textarea ${attrs} rows="${f.rows || 3}">${esc((v || []).map((p) => p.join(" | ")).join("\n"))}</textarea>`;
  else input = `<input type="${f.type === "number" ? "number" : "text"}" ${f.type === "number" ? 'step="any"' : ""} ${attrs} value="${esc(v)}"${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ""}>`;
  return `<div class="f${wide}"><label for="${id}">${esc(f.label)}${f.required ? " *" : ""}</label>${input}</div>`;
}
function readField(f, el) {
  if (f.type === "bool") return el.checked;
  if (f.type === "number") return el.value === "" ? 0 : Number(el.value);
  if (f.type === "lines") return el.value.split("\n").map((x) => x.trim()).filter(Boolean);
  if (f.type === "pairs") return el.value.split("\n").map((x) => x.split("|").map((y) => y.trim())).filter((p) => p[0]).map((p) => [p[0], p[1] || ""]);
  return el.value;
}
function matchesFilter(s, it) {
  if (!state.filter) return true;
  const hay = R.norm((s.search || s.fields.map((f) => f.k)).map((k) => [].concat(it[k] ?? "").join(" ")).join(" "));
  return R.norm(state.filter).split(" ").every((w) => hay.includes(w));
}
function drawSection() {
  const s = section(state.view), main = $("#main"), info = state.info;
  const meta = state.fromSite ? "Not saved to the database yet: showing what is on the site now. Save to start managing it here."
    : `Saved ${esc(when(info.updatedAt))}${info.updatedBy ? " by " + esc(info.updatedBy) : ""}.`;
  const liveNote = s.live ? "Changes here go live as soon as you save." : "Changes go on the site when you press Publish site.";
  let body = "";
  if (s.kind === "list") {
    const rows = state.value.map((it, i) => ({ it, i })).filter((x) => matchesFilter(s, x.it));
    body = `<div class="a-tools">${s.search || state.value.length > 12 ? `<input class="search" type="search" id="filter" placeholder="Search ${esc(s.title.toLowerCase())}" value="${esc(state.filter)}">` : ""}
      <button class="btn btn-ink btn-sm" type="button" id="add">+ Add</button><span class="a-meta">${state.value.length} item${state.value.length === 1 ? "" : "s"}${state.filter ? `, ${rows.length} shown` : ""}</span></div>
      <div class="items">${rows.map(({ it, i }) => `<details class="item" data-item="${i}"${state.open.has(i) ? " open" : ""}><summary><span class="n">${i + 1}</span><span class="sum">${esc(summaryOf(s, it))}</span>${it.active === false ? '<span class="off">Off</span>' : ""}</summary>
        <div class="item-body"><div class="grid2">${s.fields.map((f) => fieldHtml(f, it[f.k] ?? fieldDefault(f), i)).join("")}</div>
        <div class="item-actions"><button class="btn btn-ghost-dark" type="button" data-act="up" data-i="${i}">Move up</button><button class="btn btn-ghost-dark" type="button" data-act="down" data-i="${i}">Move down</button><button class="btn btn-ghost-dark" type="button" data-act="copy" data-i="${i}">Duplicate</button><button class="btn btn-danger" type="button" data-act="del" data-i="${i}">Delete</button></div></div></details>`).join("") || '<p class="a-meta">Nothing here yet.</p>'}</div>`;
  } else if (s.kind === "object") {
    body = `<div class="card"><div class="grid2">${s.fields.map((f) => fieldHtml(f, state.value[f.k] ?? fieldDefault(f), 0)).join("")}</div></div>`;
  } else {
    body = `<div class="card"><div class="f"><label for="strings">${esc(s.title)} (one per line)</label><textarea id="strings" rows="10">${esc(state.value.join("\n"))}</textarea></div></div>`;
  }
  main.innerHTML = `<div class="a-head"><h1>${esc(s.title)}</h1><span class="a-meta">${s.live ? '<span class="badge">Live</span> ' : ""}${liveNote}</span></div>
    ${s.help ? `<p class="a-help">${esc(s.help)}</p>` : ""}<p class="a-meta" style="margin-bottom:14px">${meta}</p>${body}
    <div class="save-bar"><p id="save-msg">${state.dirty ? "Unsaved changes" : state.fromSite ? "Not saved yet" : "All changes saved"}</p>
    <button class="btn btn-ghost-dark btn-sm" type="button" id="discard"${state.dirty ? "" : " disabled"}>Discard</button>
    <button class="btn btn-primary btn-sm" type="button" id="save"${state.dirty || state.fromSite ? "" : " disabled"}>Save</button></div>`;
  wireSection(s);
}
function markDirty() {
  state.dirty = JSON.stringify(state.value) !== state.saved || state.fromSite;
  $("#save-msg").textContent = state.dirty ? "Unsaved changes" : "All changes saved"; $("#save-msg").className = "";
  $("#save").disabled = !state.dirty; $("#discard").disabled = JSON.stringify(state.value) === state.saved;
}
function wireSection(s) {
  const main = $("#main");
  main.oninput = main.onchange = (e) => {
    const el = e.target;
    if (el.id === "filter") { state.filter = el.value; const pos = el.selectionStart; drawSection(); const f = $("#filter"); f.focus(); f.setSelectionRange(pos, pos); return; }
    if (el.id === "strings") { state.value = el.value.split("\n").map((x) => x.trim()).filter(Boolean); markDirty(); return; }
    const k = el.dataset.k; if (!k) return;
    const f = s.fields.find((x) => x.k === k), i = +el.dataset.i;
    const target = s.kind === "object" ? state.value : state.value[i];
    target[k] = readField(f, el);
    el.removeAttribute("aria-invalid");
    if (s.kind === "list" && e.type === "input") { const sum = el.closest(".item")?.querySelector(".sum"); if (sum) sum.textContent = summaryOf(s, target); }
    markDirty();
  };
  if (!main.dataset.toggleWired) main.dataset.toggleWired = "1", main.addEventListener("toggle", (e) => { const d = e.target.closest?.(".item"); if (d) { const i = +d.dataset.item; d.open ? state.open.add(i) : state.open.delete(i); } }, true);
  $("#add")?.addEventListener("click", () => addItem());
  main.onclick = (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const i = +b.dataset.i, v = state.value;
    if (b.dataset.act === "del") { if (!confirm(`Delete "${summaryOf(s, v[i])}"?`)) return; v.splice(i, 1); state.open = new Set(); }
    if (b.dataset.act === "up" && i > 0) { [v[i - 1], v[i]] = [v[i], v[i - 1]]; state.open = new Set([i - 1]); }
    if (b.dataset.act === "down" && i < v.length - 1) { [v[i + 1], v[i]] = [v[i], v[i + 1]]; state.open = new Set([i + 1]); }
    if (b.dataset.act === "copy") { v.splice(i + 1, 0, clone(v[i])); state.open = new Set([i + 1]); }
    drawSection(); markDirty();
  };
  $("#discard").addEventListener("click", () => { state.value = JSON.parse(state.saved); state.open = new Set(); drawSection(); markDirty(); });
  $("#save").addEventListener("click", save);
}
function addItem(prefill) {
  const s = section(state.view);
  state.value.unshift(Object.assign(blank(s), prefill || {}));
  state.filter = ""; state.open = new Set([0]);
  drawSection(); markDirty();
  const first = $(".item[data-item='0'] input, .item[data-item='0'] textarea");
  if (first) setTimeout(() => (prefill && $("#f-0-answer") ? $("#f-0-answer") : first).focus(), 30);
}
async function save() {
  const s = section(state.view);
  const err = validate(s.key, state.value);
  const msg = $("#save-msg");
  if (err) {
    msg.textContent = err; msg.className = "err";
    const m = /^Item (\d+)/.exec(err);
    if (m) { state.open.add(+m[1] - 1); drawSection(); msg.textContent = err; msg.className = "err"; $(`.item[data-item='${+m[1] - 1}']`)?.scrollIntoView({ block: "center" }); }
    return;
  }
  $("#save").disabled = true; msg.textContent = "Saving…";
  try {
    const j = await api("/sections/" + s.key, { method: "PUT", body: { value: state.value } });
    state.saved = JSON.stringify(state.value); state.fromSite = false; state.dirty = false;
    state.info = { updatedAt: j.updatedAt, updatedBy: $("#me").textContent };
    if (state.pendingMiss && s.key === "qa") {
      try { await api("/misses/" + encodeURIComponent(state.pendingMiss.id), { method: "DELETE" }); state.misses = state.misses.filter((x) => x.id !== state.pendingMiss.id); } catch { /* keep it */ }
      state.pendingMiss = null;
    }
    if (s.key === "qa") D.qa = state.value.filter((x) => x.active !== false);
    await refreshMeta(); drawNav(); drawSection();
    toast(j.live ? "Saved. It is live on the site now." : "Saved. Press Publish site to put it on the website.");
  } catch (err2) { msg.textContent = err2.message; msg.className = "err"; $("#save").disabled = false; }
}

/* ---------------- Unanswered questions ---------------- */
async function drawMisses() {
  try { state.misses = (await api("/misses")).misses; } catch (err) { $("#main").innerHTML = `<div class="card setup"><p>${esc(err.message)}</p></div>`; return; }
  drawNav();
  $("#main").innerHTML = `<div class="a-head"><h1>Unanswered questions</h1></div>
    <p class="a-help">Questions visitors asked that Ask RRPL could not answer, most asked first. Answer one and it is added to Questions and answers; the bot will match it, and questions worded like it, from then on.</p>
    ${state.misses.length ? `<table class="a-table"><thead><tr><th>Question</th><th>Asked</th><th>Last asked</th><th></th></tr></thead><tbody>${state.misses.map((m, i) =>
      `<tr><td>${esc(m.q)}</td><td class="num">${m.count}</td><td>${esc(when(m.lastAt))}</td><td style="white-space:nowrap"><button class="btn btn-primary" type="button" data-answer="${i}">Answer it</button> <button class="btn btn-ghost-dark" type="button" data-dismiss="${i}">Dismiss</button></td></tr>`).join("")}</tbody></table>`
      : '<div class="card"><p>Nothing waiting. Ask RRPL has answered everything so far.</p></div>'}`;
  $("#main").onclick = async (e) => {
    const a = e.target.closest("[data-answer]"), d = e.target.closest("[data-dismiss]");
    if (a) { state.pendingMiss = state.misses[+a.dataset.answer]; go("qa"); }
    if (d) { const m = state.misses[+d.dataset.dismiss]; await api("/misses/" + encodeURIComponent(m.id), { method: "DELETE" }).catch((err) => toast(err.message, true)); drawMisses(); }
  };
  $("#main").oninput = $("#main").onchange = null;
}

/* ---------------- Test the bot ---------------- */
function drawTest() {
  $("#main").innerHTML = `<div class="a-head"><h1>Test the bot</h1></div>
    <p class="a-help">Type a question the way a customer would. You see the answer Ask RRPL gives and why. It uses your saved questions and answers, plus any unsaved edits you made in this visit.</p>
    <div class="card"><form id="test-form" class="inline-form"><input class="search" id="test-q" placeholder="e.g. can you pick up from vapi tomorrow" autocomplete="off"><button class="btn btn-ink" type="submit">Ask</button></form><div class="test-out" id="test-out"></div></div>`;
  $("#main").onclick = $("#main").oninput = $("#main").onchange = null;
  $("#test-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("#test-q").value.trim(); if (!q) return;
    const r = R.chatExplain(q), m = r.match;
    const why = r.source === "qa" ? `Matched your question <strong>“${esc(m.entry.question)}”</strong>${m.phrase !== m.entry.question ? ` through “${esc(m.phrase)}”` : ""} with a score of <strong>${m.score}</strong>.`
      : r.source === "built-in" ? `Answered by a built-in rule (towns, cut-offs, UN numbers, e-way bill, contact).${m ? ` Closest saved question: “${esc(m.entry.question)}” (score ${m.score}, needs 0.7 to override a built-in rule, 0.42 otherwise).` : ""}`
      : `No answer. ${m ? `Closest saved question: “${esc(m.entry.question)}” (score ${m.score}, needs 0.42).` : ""} Add it in Questions and answers, or add this wording to an existing question's “Other ways people ask”.`;
    $("#test-out").insertAdjacentHTML("afterbegin", `<div><div class="msg me" style="margin-left:auto">${esc(q)}</div><div class="msg bot">${r.html}</div><p class="why">${why}</p></div>`);
    $("#test-q").value = "";
  });
  $("#test-q").focus();
}

/* ---------------- Inbox: forms sent from the website (text only) ---------------- */
const KINDS = { quote: "Quote", pickup: "Pickup", rate: "Contract rate", report: "Problem report", apply: "Job application" };
const STATUS = { new: "New", "in-progress": "In progress", done: "Done" };
const LABELS = { type: "Request", name: "Name", company: "Company", phone: "Mobile", email: "Email", from: "From", to: "To", goods: "Goods", weight: "Weight (kg)",
  packages: "Packages", date: "Date", hazardous: "Hazardous goods", notes: "Notes from customer", town: "Pickup town", address: "Pickup address", slot: "Time slot",
  consignee: "Consignee", lanes: "Lanes", volume: "Shipments a month", tonnes: "Tonnes a month", mode: "Mostly", lrNumber: "LR number", issue: "Issue",
  description: "What happened", role: "Role", experience: "Experience (years)", licence: "Licence", message: "About them" };
function inboxSummary(x) {
  const f = x.fields || {};
  if (x.kind === "quote") return `${f.from || "?"} → ${f.to || "?"}${f.goods ? ", " + f.goods : ""}`;
  if (x.kind === "pickup") return `${f.town || f.from || "?"} → ${f.to || "?"}${f.date ? ", " + f.date : ""}${f.slot ? " " + f.slot : ""}`;
  if (x.kind === "rate") return f.lanes || f.goods || "";
  if (x.kind === "report") return `LR ${f.lrNumber || "?"}: ${f.issue || ""}`;
  if (x.kind === "apply") return `${f.role || ""}${f.town ? ", " + f.town : ""}`;
  return "";
}
const telOf = (p) => { const d = String(p || "").replace(/\D/g, ""); return d.length === 10 ? "91" + d : d.replace(/^0/, "91"); };
async function drawInbox() {
  let data;
  try { data = await api(`/inbox?kind=${encodeURIComponent(state.inboxKind)}&status=${encodeURIComponent(state.inboxStatus)}`); }
  catch (err) { $("#main").innerHTML = `<div class="card setup"><p>${esc(err.message)}</p></div>`; return; }
  state.inboxNew = data.newTotal; drawNav();
  const chip = (attr, val, label, cur, n) => `<button type="button" class="chip${cur === val ? " is-on" : ""}" data-${attr}="${val}">${esc(label)}${n ? ` (${n})` : ""}</button>`;
  $("#main").innerHTML = `<div class="a-head"><h1>Requests and applications</h1><span class="a-meta">${data.newTotal} new</span></div>
    <p class="a-help">Everything sent from the website's forms: quotes, pickups, contract rates, problem reports and job applications. Text only. Mark each one In progress when someone picks it up, and Done when it is closed.</p>
    <div class="a-tools"><div class="chip-row">${chip("kind", "", "All", state.inboxKind, data.newTotal)}${Object.entries(KINDS).map(([k, l]) => chip("kind", k, l, state.inboxKind, data.newByKind[k])).join("")}</div></div>
    <div class="a-tools"><div class="chip-row">${chip("status", "", "Any status", state.inboxStatus)}${Object.entries(STATUS).map(([k, l]) => chip("status", k, l, state.inboxStatus)).join("")}</div></div>
    <div class="items">${data.items.map((x) => `<details class="item" data-sub="${esc(x.id)}"${state.inboxOpen === x.id ? " open" : ""}>
      <summary><span class="pill ${x.status === "new" ? "bad" : x.status === "done" ? "ok" : "warn"}">${STATUS[x.status]}</span><span class="sum">${esc(KINDS[x.kind] || x.kind)} · ${esc(x.name)} · ${esc(inboxSummary(x))}</span><span class="a-meta" style="margin-left:auto;white-space:nowrap">${esc(x.id)} · ${esc(when(x.createdAt))}</span></summary>
      <div class="item-body" id="sub-${esc(x.id)}"><p class="a-meta">Loading…</p></div></details>`).join("") || '<div class="card"><p>Nothing here.</p></div>'}</div>`;
  $("#main").oninput = $("#main").onchange = null;
  $("#main").onclick = async (e) => {
    const k = e.target.closest("[data-kind]"), s = e.target.closest("[data-status]"), act = e.target.closest("[data-set]"), del = e.target.closest("[data-del-sub]");
    if (k) { state.inboxKind = k.dataset.kind; state.inboxOpen = null; return drawInbox(); }
    if (s && !act) { state.inboxStatus = s.dataset.status; state.inboxOpen = null; return drawInbox(); }
    if (act) { await api("/inbox/" + encodeURIComponent(act.dataset.id), { method: "PATCH", body: { status: act.dataset.set } }).catch((err) => toast(err.message, true)); state.inboxOpen = act.dataset.id; return drawInbox(); }
    if (del && confirm("Delete " + del.dataset.delSub + "? This cannot be undone.")) { await api("/inbox/" + encodeURIComponent(del.dataset.delSub), { method: "DELETE" }).catch((err) => toast(err.message, true)); state.inboxOpen = null; return drawInbox(); }
  };
  $$("#main details[data-sub]").forEach((d) => {
    const load = () => loadSubmission(d.dataset.sub);
    d.addEventListener("toggle", () => { if (d.open) { state.inboxOpen = d.dataset.sub; load(); } });
    if (d.open) load();
  });
}
async function loadSubmission(id) {
  const box = document.getElementById("sub-" + id);
  let x;
  try { x = (await api("/inbox/" + encodeURIComponent(id))).item; } catch (err) { box.innerHTML = `<p class="err">${esc(err.message)}</p>`; return; }
  const f = x.fields || {};
  const rows = Object.entries(f).map(([k, v]) => `<div><dt>${esc(LABELS[k] || k)}</dt><dd>${esc(v === true ? "Yes" : v === false ? "No" : v)}</dd></div>`).join("");
  const wa = `https://wa.me/${telOf(f.phone)}?text=${encodeURIComponent(`Hello ${f.name || ""}, this is Rajesh Roadlines about your ${(KINDS[x.kind] || "request").toLowerCase()} ${x.id}.`)}`;
  box.innerHTML = `<dl class="result-grid">${rows}</dl>
    <div class="item-actions" style="justify-content:flex-start">
      ${f.phone ? `<a class="btn btn-ink" href="tel:+${telOf(f.phone)}">Call ${esc(f.phone)}</a><a class="btn btn-wa" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
      ${f.email ? `<a class="btn btn-ghost-dark" href="mailto:${esc(f.email)}?subject=${encodeURIComponent("Rajesh Roadlines: " + x.id)}">Email</a>` : ""}
    </div>
    <div class="item-actions" style="justify-content:flex-start"><span class="a-meta" style="align-self:center">Status:</span>${Object.entries(STATUS).map(([k, l]) => `<button type="button" class="btn ${x.status === k ? "btn-ink" : "btn-ghost-dark"}" data-set="${k}" data-status="${k}" data-id="${esc(x.id)}">${l}</button>`).join("")}</div>
    <div class="f"><label>Notes for the team</label>${(x.notes || []).map((n) => `<p class="a-meta"><strong>${esc(n.by)}</strong>, ${esc(when(n.at))}: ${esc(n.text)}</p>`).join("") || '<p class="a-meta">No notes yet.</p>'}
      <form class="inline-form" data-note="${esc(x.id)}"><input class="search" placeholder="e.g. Called, quote sent on WhatsApp" maxlength="2000"><button class="btn btn-ghost-dark btn-sm" type="submit">Add note</button></form></div>
    <p class="a-meta">Received ${esc(when(x.createdAt))} from ${esc(x.page || "the website")}${x.updatedBy ? ` · last updated by ${esc(x.updatedBy)}` : ""}</p>
    <div class="item-actions"><button type="button" class="btn btn-danger" data-del-sub="${esc(x.id)}">Delete</button></div>`;
  box.querySelector("[data-note]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = e.target.querySelector("input").value.trim(); if (!t) return;
    try { await api("/inbox/" + encodeURIComponent(id), { method: "PATCH", body: { note: t } }); loadSubmission(id); } catch (err) { toast(err.message, true); }
  });
}

/* ---------------- LR tracking: what customers see on Track LR ---------------- */
const LR_STATUSES = ["Booked", "Loaded", "Dispatched", "In transit", "At delivery branch", "Out for delivery", "Delivered", "On hold", "Returned"];
const LR_COLS = [["branch", "Branch code"], ["lrNumber", "LR number"], ["lrDate", "LR date"], ["lrType", "LR type"], ["partyInvoiceNumber", "Party invoice no."], ["fromStation", "From station"], ["toStation", "To station"], ["packages", "No. of packages"], ["weightKg", "Total weight (kg)"], ["status", "Status"], ["branchAddress", "Delivery branch address"]];
let lrState = { q: "", editing: null };
async function drawLrs() {
  let data;
  try { data = await api("/lrs?q=" + encodeURIComponent(lrState.q)); } catch (err) { $("#main").innerHTML = `<div class="card setup"><p>${esc(err.message)}</p></div>`; return; }
  const towns = R.branchTowns || [];
  $("#main").innerHTML = `<div class="a-head"><h1>LR tracking</h1><span class="a-meta"><span class="badge">Live</span> Customers see changes as soon as you save.</span></div>
    <p class="a-help">The details customers see when they enter their branch code and LR number on Track LR: the same fields the old tracking page showed. Changing the status adds a line to the history with today's date and time, which builds the step-by-step timeline.</p>
    <div class="a-tools"><input class="search" type="search" id="lr-q" placeholder="Search LR, branch, invoice, town or status" value="${esc(lrState.q)}">
      <button class="btn btn-ink btn-sm" type="button" id="lr-add">+ Add LR</button><button class="btn btn-ghost-dark btn-sm" type="button" id="lr-paste-open">Paste from Excel</button>
      <span class="a-meta">${data.total} LR${data.total === 1 ? "" : "s"} saved${lrState.q ? `, ${data.items.length} match` : ""}</span></div>
    <div id="lr-edit"></div>
    <div class="card" id="lr-paste" hidden><h2>Paste from Excel</h2>
      <p class="a-help">Copy rows from Excel or Google Sheets and paste them here, columns in this order (a header row is skipped): <strong>${LR_COLS.map((c) => c[1]).join(" · ")}</strong>. An existing LR (same branch code and LR number) is updated.</p>
      <div class="f"><textarea id="lr-paste-text" rows="8" placeholder="BHW&#9;245831&#9;2026-12-01&#9;To pay&#9;INV/2526/0412&#9;Bhiwandi&#9;Verna&#9;24&#9;1180&#9;In transit&#9;Rajesh House, Verna Industrial Estate"></textarea></div>
      <div class="item-actions" style="justify-content:flex-start"><button class="btn btn-primary btn-sm" type="button" id="lr-paste-go">Save these LRs</button><span class="a-meta" id="lr-paste-status"></span></div></div>
    <table class="a-table" style="margin-top:14px"><thead><tr><th>LR</th><th>Date</th><th>From → To</th><th>Status</th><th>Updated</th></tr></thead><tbody>${data.items.map((x) =>
      `<tr data-lr="${esc(x.id)}" style="cursor:pointer"><td><strong>${esc(x.id)}</strong>${x.partyInvoiceNumber ? `<br><span class="a-meta">${esc(x.partyInvoiceNumber)}</span>` : ""}</td><td>${esc(x.lrDate || "")}</td><td>${esc(x.fromStation || "?")} → ${esc(x.toStation || "?")}</td><td>${esc(x.status)}</td><td>${esc(when(x.updatedAt))}</td></tr>`).join("") || '<tr><td colspan="5">No LRs yet. Add one, or paste rows from Excel.</td></tr>'}</tbody></table>
    <datalist id="lr-towns">${towns.map((t) => `<option value="${esc(t)}">`).join("")}</datalist>`;
  $("#main").oninput = $("#main").onchange = null;
  $("#main").onclick = (e) => { const row = e.target.closest("[data-lr]"); if (row) openLr(row.dataset.lr); };
  let t; $("#lr-q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { lrState.q = e.target.value; drawLrs().then(() => { const q = $("#lr-q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 300); });
  $("#lr-add").addEventListener("click", () => openLr(null));
  $("#lr-paste-open").addEventListener("click", () => { $("#lr-paste").hidden = !$("#lr-paste").hidden; });
  $("#lr-paste-go").addEventListener("click", pasteLrs);
  if (lrState.editing !== null) openLr(lrState.editing || null);
}
async function openLr(id) {
  let x = { branch: "", lrNumber: "", lrDate: new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10), lrType: "To pay", status: "Booked", history: [] };
  if (id) { try { x = (await api("/lrs/item?id=" + encodeURIComponent(id))).item; } catch (err) { toast(err.message, true); return; } }
  lrState.editing = id || "";
  const f = (k, label, input) => `<div class="f"><label for="lr-${k}">${label}</label>${input}</div>`;
  const txt = (k, extra = "") => `<input type="text" id="lr-${k}" value="${esc(x[k] ?? "")}" ${extra}>`;
  const sel = (k, opts) => `<select id="lr-${k}">${opts.map((o) => `<option${String(x[k]) === o ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  $("#lr-edit").innerHTML = `<div class="card" style="margin-bottom:14px"><h2>${id ? "LR " + esc(id) : "Add an LR"}</h2>
    <div class="grid2">${f("branch", "Branch code *", txt("branch", 'maxlength="10" placeholder="e.g. BHW"'))}${f("lrNumber", "LR number *", txt("lrNumber", 'maxlength="15"'))}
    ${f("lrDate", "LR date", `<input type="date" id="lr-lrDate" value="${esc(x.lrDate || "")}">`)}${f("lrType", "LR type", sel("lrType", ["Paid", "To pay", "TBB"]))}
    ${f("partyInvoiceNumber", "Party invoice no.", txt("partyInvoiceNumber"))}${f("status", "Status", sel("status", LR_STATUSES))}
    ${f("fromStation", "From station", txt("fromStation", 'list="lr-towns"'))}${f("toStation", "To station", txt("toStation", 'list="lr-towns"'))}
    ${f("packages", "No. of packages", txt("packages", 'inputmode="numeric"'))}${f("weightKg", "Total weight (kg)", txt("weightKg", 'inputmode="decimal"'))}
    <div class="f wide"><label for="lr-branchAddress">Delivery branch address</label><textarea id="lr-branchAddress" rows="2">${esc(x.branchAddress || "")}</textarea></div>
    <div class="f wide"><label for="lr-history">History (one per line: date and time | status | place). Changing the status adds a line for you.</label><textarea id="lr-history" rows="4">${esc((x.history || []).map((h) => [h.at, h.label, h.place].join(" | ")).join("\n"))}</textarea></div></div>
    <div class="item-actions"><span class="a-meta" id="lr-msg" style="margin-right:auto"></span>${id ? `<button class="btn btn-danger" type="button" id="lr-del">Delete</button>` : ""}<button class="btn btn-ghost-dark" type="button" id="lr-cancel">Close</button><button class="btn btn-primary" type="button" id="lr-save">Save</button></div></div>`;
  $("#lr-edit").scrollIntoView({ behavior: "smooth", block: "start" });
  $("#lr-toStation").addEventListener("change", () => {
    const town = $("#lr-toStation").value.trim().toLowerCase(), addr = $("#lr-branchAddress");
    const b = D.branches.find((br) => br.town.toLowerCase().replace(/ \(.*\)$/, "") === town && br.address);
    if (b && !addr.value.trim()) addr.value = b.address;
  });
  $("#lr-cancel").addEventListener("click", () => { lrState.editing = null; $("#lr-edit").innerHTML = ""; });
  $("#lr-del")?.addEventListener("click", async () => {
    if (!confirm("Delete LR " + id + "? Customers will no longer be able to track it.")) return;
    try { await api("/lrs/item?id=" + encodeURIComponent(id), { method: "DELETE" }); lrState.editing = null; toast("Deleted."); drawLrs(); } catch (err) { toast(err.message, true); }
  });
  $("#lr-save").addEventListener("click", async () => {
    const item = {};
    LR_COLS.forEach(([k]) => { item[k] = $("#lr-" + k).value.trim(); });
    item.history = $("#lr-history").value.split("\n").map((l) => l.split("|").map((p) => p.trim())).filter((p) => p[1]).map((p) => ({ at: p[0], label: p[1], place: p[2] || "" }));
    try {
      const j = await api("/lrs/item" + (id ? "?id=" + encodeURIComponent(id) : ""), { method: "PUT", body: { item } });
      lrState.editing = j.id; toast("Saved. Customers can track it now."); drawLrs();
    } catch (err) { $("#lr-msg").textContent = err.message; $("#lr-msg").style.color = "var(--alert)"; }
  });
}
async function pasteLrs() {
  const lines = $("#lr-paste-text").value.split(/\r?\n/).filter((l) => l.trim());
  const rows = lines.map((l) => l.includes("\t") ? l.split("\t") : l.split(",")).map((c) => c.map((v) => v.trim()))
    .filter((c, i) => !(i === 0 && /branch/i.test(c[0] || "")))
    .map((c) => Object.fromEntries(LR_COLS.map(([k], i) => [k, c[i] || ""])));
  const st = $("#lr-paste-status");
  if (!rows.length) { st.textContent = "Paste some rows first."; return; }
  st.textContent = `Saving ${rows.length}…`;
  try {
    const j = await api("/lrs/bulk", { method: "POST", body: { rows } });
    toast(`Saved ${j.saved} LR${j.saved === 1 ? "" : "s"}.`);
    await drawLrs();
    if (j.errors.length) { $("#lr-paste").hidden = false; $("#lr-paste-status").textContent = "Not saved: " + j.errors.join("; "); $("#lr-paste-status").style.color = "var(--alert)"; }
  } catch (err) { st.textContent = err.message; }
}

/* ---------------- Import site data (one shot) ---------------- */
function importPlan() {
  const saved = new Set((state.meta?.sections || []).map((s) => s.key));
  return SECTIONS.map((s) => {
    const v = s.fromSite(D, T, C);
    return { s, value: v, saved: saved.has(s.key), empty: isEmpty(v) };
  });
}
function drawImport() {
  const plan = importPlan(), todo = plan.filter((p) => !p.saved && !p.empty);
  const row = (p) => `<tr><td>${esc(p.s.group)}</td><td>${esc(p.s.title)}</td><td>${p.saved ? "Already in the database" : p.empty ? "<strong>Empty: to be filled in by RRPL</strong>" : "Will be imported" + (Array.isArray(p.value) ? ` (${p.value.length})` : "")}</td></tr>`;
  $("#main").innerHTML = `<div class="a-head"><h1>Import site data</h1></div>
    <p class="a-help">Copies everything the website shows today into MongoDB in one go, so it can all be edited here. Sections already in the database are left alone. Empty sections are skipped: open them from the menu to fill them in.</p>
    <div class="card"><p><strong>${todo.length}</strong> section${todo.length === 1 ? "" : "s"} to import.</p>
    <div><button class="btn btn-primary" type="button" id="do-import"${todo.length ? "" : " disabled"}>Import ${todo.length} section${todo.length === 1 ? "" : "s"}</button></div><p class="a-meta" id="imp-status" role="status"></p>
    <table class="a-table"><thead><tr><th>Group</th><th>Section</th><th>Status</th></tr></thead><tbody>${plan.map(row).join("")}</tbody></table></div>`;
  $("#main").onclick = $("#main").oninput = $("#main").onchange = null;
  $("#do-import").addEventListener("click", async () => {
    const st = $("#imp-status"), failed = [];
    $("#do-import").disabled = true;
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i];
      st.textContent = `Importing ${i + 1} of ${todo.length}: ${p.s.title}…`;
      try { await api("/sections/" + p.s.key, { method: "PUT", body: { value: p.value } }); }
      catch (err) { failed.push(p.s.title + ": " + err.message); }
    }
    await refreshMeta(); drawNav(); drawImport();
    if (failed.length) { $("#imp-status").textContent = "Some sections need fixing first: " + failed.join("; "); $("#imp-status").style.color = "var(--alert)"; }
    else toast(`Imported ${todo.length} section${todo.length === 1 ? "" : "s"}. Press Publish site to rebuild the website from the database.`);
  });
}

/* ---------------- Team ---------------- */
async function drawTeam() {
  let users = [];
  try { users = (await api("/users")).users; } catch (err) { toast(err.message, true); }
  const me = $("#me").textContent;
  $("#main").innerHTML = `<div class="a-head"><h1>Team and password</h1></div>
    <div class="card"><h2>People with access</h2><table class="a-table"><thead><tr><th>Email</th><th>Added</th><th>Last sign-in</th><th></th></tr></thead><tbody>${users.map((u) =>
      `<tr><td>${esc(u.email)}${u.email === me ? " (you)" : ""}</td><td>${esc(when(u.createdAt))}</td><td>${esc(when(u.lastLogin))}</td><td>${u.email === me ? "" : `<button class="btn btn-danger" type="button" data-rm="${esc(u.email)}">Remove</button>`}</td></tr>`).join("")}</tbody></table>
      <form id="add-user" class="grid2"><div class="f"><label for="nu-email">Email</label><input type="email" id="nu-email" required></div><div class="f"><label for="nu-pass">Password (10+ characters)</label><input type="password" id="nu-pass" autocomplete="new-password" required></div><div><button class="btn btn-ink btn-sm" type="submit">Give access</button></div></form></div>
    <div class="card" style="margin-top:16px"><h2>Change my password</h2><form id="pw" class="grid2"><div class="f"><label for="pw-cur">Current password</label><input type="password" id="pw-cur" autocomplete="current-password"></div><div class="f"><label for="pw-new">New password (10+ characters)</label><input type="password" id="pw-new" autocomplete="new-password"></div><div><button class="btn btn-ink btn-sm" type="submit">Change password</button></div></form></div>`;
  $("#main").oninput = $("#main").onchange = null;
  $("#main").onclick = async (e) => { const b = e.target.closest("[data-rm]"); if (b && confirm(`Remove ${b.dataset.rm}?`)) { await api("/users/" + encodeURIComponent(b.dataset.rm), { method: "DELETE" }).catch((err) => toast(err.message, true)); drawTeam(); } };
  $("#add-user").addEventListener("submit", async (e) => { e.preventDefault(); try { await api("/users", { method: "POST", body: { email: $("#nu-email").value, password: $("#nu-pass").value } }); toast("Access given."); drawTeam(); } catch (err) { toast(err.message, true); } });
  $("#pw").addEventListener("submit", async (e) => { e.preventDefault(); try { await api("/password", { method: "POST", body: { current: $("#pw-cur").value, next: $("#pw-new").value } }); toast("Password changed."); e.target.reset(); } catch (err) { toast(err.message, true); } });
}

start();
