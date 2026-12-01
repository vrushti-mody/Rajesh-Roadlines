/* node --test tests/   — runs the Netlify functions against the in-memory database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fakeDb } from "./fake-mongo.mjs";

process.env.SESSION_SECRET = "test-secret-test-secret-test-secret";
process.env.ADMIN_EMAIL = "Owner@RajeshRPL.in";
process.env.ADMIN_PASSWORD = "first-password-123";
globalThis.__RRPL_TEST_DB__ = fakeDb();
const { default: admin } = await import("../netlify/functions/admin.mjs");
const { default: content } = await import("../netlify/functions/content.mjs");
const { default: miss } = await import("../netlify/functions/chat-miss.mjs");
const { SECTIONS, contentJs, section } = await import("../website/admin/sections.mjs");

/* token here is the session cookie value; requests send it as a cookie plus the X-RRPL-Admin header. */
const call = async (fn, path, { method = "GET", body, token, csrf = true } = {}) => {
  const headers = { "Content-Type": "application/json", ...(csrf ? { "X-RRPL-Admin": "1" } : {}), ...(token ? { Cookie: "other=1; rrpl_admin=" + token } : {}) };
  const r = await fn(new Request("https://x" + path, { method, body: body ? JSON.stringify(body) : undefined, headers }));
  const cookie = r.headers.get("set-cookie") || "";
  return { status: r.status, body: await r.json(), cookie, token: (/rrpl_admin=([^;]*)/.exec(cookie) || [])[1] };
};
let token;

test("first sign-in creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD", async () => {
  assert.equal((await call(admin, "/api/admin/me")).status, 401);
  const bad = await call(admin, "/api/admin/login", { method: "POST", body: { email: "owner@rajeshrpl.in", password: "nope" } });
  assert.equal(bad.status, 401);
  const ok = await call(admin, "/api/admin/login", { method: "POST", body: { email: "owner@rajeshrpl.in", password: "first-password-123" } });
  assert.equal(ok.status, 200); token = ok.token;
  assert.match(ok.cookie, /HttpOnly/); assert.match(ok.cookie, /SameSite=Strict/); assert.match(ok.cookie, /Secure/);
  assert.equal(ok.body.token, undefined, "token never goes to page JavaScript");
  assert.equal((await call(admin, "/api/admin/me", { token })).body.email, "owner@rajeshrpl.in");
  const stored = await globalThis.__RRPL_TEST_DB__.collection("users").findOne({ _id: "owner@rajeshrpl.in" });
  assert.match(stored.password, /^scrypt\$/);
});

test("changes without the X-RRPL-Admin header are refused (CSRF)", async () => {
  const r = await call(admin, "/api/admin/sections/qa", { method: "PUT", token, csrf: false, body: { value: [] } });
  assert.equal(r.status, 403);
});

test("logout clears the cookie and ends the session on the server", async () => {
  const r = await call(admin, "/api/admin/logout", { method: "POST", token });
  assert.match(r.cookie, /Max-Age=0/);
  assert.equal((await call(admin, "/api/admin/me", { token })).status, 401, "old cookie no longer works");
  token = (await call(admin, "/api/admin/login", { method: "POST", body: { email: "owner@rajeshrpl.in", password: "first-password-123" } })).token;
});

test("a forged or tampered token is refused", async () => {
  assert.equal((await call(admin, "/api/admin/me", { token: token.slice(0, -2) + "xx" })).status, 401);
  assert.equal((await call(admin, "/api/admin/me", { token: "abc.def" })).status, 401);
});

test("bootstrap password stops working once users exist; lockout after 5 failures", async () => {
  for (let i = 0; i < 5; i++) await call(admin, "/api/admin/login", { method: "POST", body: { email: "x@y.in", password: "first-password-123" } });
  const r = await call(admin, "/api/admin/login", { method: "POST", body: { email: "x@y.in", password: "whatever" } });
  assert.equal(r.status, 429);
});

test("save a section: validation, history, live flag", async () => {
  const bad = await call(admin, "/api/admin/sections/qa", { method: "PUT", token, body: { value: [{ question: "", answer: "x" }] } });
  assert.equal(bad.status, 422); assert.match(bad.body.error, /Question is required/);
  const qa = [
    { question: "Do you deliver on Sundays?", alternates: ["sunday delivery", "open on sunday"], answer: "No dispatch or delivery on Sundays.", linkHref: "", linkText: "", keywords: "sunday", category: "Booking", showOnFaq: true, active: true },
    { question: "Can I pay by UPI?", alternates: [], answer: "Yes, at any branch.", linkHref: "", linkText: "", keywords: "upi gpay phonepe", category: "", showOnFaq: false, active: true },
    { question: "Old answer", alternates: [], answer: "Hidden", keywords: "", showOnFaq: true, active: false }
  ];
  const ok = await call(admin, "/api/admin/sections/qa", { method: "PUT", token, body: { value: qa } });
  assert.equal(ok.status, 200); assert.equal(ok.body.live, true);
  await call(admin, "/api/admin/sections/qa", { method: "PUT", token, body: { value: qa.slice(0, 2) } });
  assert.equal((await globalThis.__RRPL_TEST_DB__.collection("section_history").countDocuments({ key: "qa" })), 1);
  const lanes = await call(admin, "/api/admin/sections/lanes", { method: "PUT", token, body: { value: [{ origin: "mumbai", destination: "goa", cutoff: "7pm", days: 1 }] } });
  assert.equal(lanes.status, 422);
  assert.equal((await call(admin, "/api/admin/sections/nope", { token })).status, 404);
});

test("public content returns only active Q&A and no internal fields", async () => {
  const r = await call(content, "/api/content");
  assert.equal(r.status, 200);
  assert.equal(r.body.qa.length, 2);
  assert.deepEqual(Object.keys(r.body.qa[0]).sort(), ["alternates", "answer", "keywords", "linkHref", "linkText", "question"]);
});

test("chat misses are counted once per wording, then listed and dismissed", async () => {
  await call(miss, "/api/chat-miss", { method: "POST", body: { q: "Do you have cold storage?" } });
  await call(miss, "/api/chat-miss", { method: "POST", body: { q: "do you have COLD storage" } });
  await call(miss, "/api/chat-miss", { method: "POST", body: { q: "x" } });
  const list = await call(admin, "/api/admin/misses", { token });
  assert.equal(list.body.misses.length, 1); assert.equal(list.body.misses[0].count, 2);
  await call(admin, "/api/admin/misses/" + encodeURIComponent(list.body.misses[0].id), { method: "DELETE", token });
  assert.equal((await call(admin, "/api/admin/misses", { token })).body.misses.length, 0);
});

test("publish needs the build hook", async () => {
  delete process.env.NETLIFY_BUILD_HOOK;
  assert.equal((await call(admin, "/api/admin/publish", { method: "POST", token })).status, 503);
});

test("team: add, refuse duplicate, change password, cannot remove self", async () => {
  assert.equal((await call(admin, "/api/admin/users", { method: "POST", token, body: { email: "ops@rajeshrpl.in", password: "short" } })).status, 400);
  assert.equal((await call(admin, "/api/admin/users", { method: "POST", token, body: { email: "ops@rajeshrpl.in", password: "a-long-password" } })).status, 200);
  assert.equal((await call(admin, "/api/admin/users", { method: "POST", token, body: { email: "OPS@rajeshrpl.in", password: "a-long-password" } })).status, 400);
  assert.equal((await call(admin, "/api/admin/users/owner%40rajeshrpl.in", { method: "DELETE", token })).status, 400);
  const pw = await call(admin, "/api/admin/password", { method: "POST", token, body: { current: "first-password-123", next: "second-password-456" } });
  assert.equal(pw.status, 200);
  assert.equal((await call(admin, "/api/admin/me", { token })).status, 401, "other sessions end after a password change");
  token = pw.token;
  assert.equal((await call(admin, "/api/admin/me", { token })).status, 200, "this session continues");
  assert.equal((await call(admin, "/api/admin/login", { method: "POST", body: { email: "owner@rajeshrpl.in", password: "second-password-456" } })).status, 200);
});

test("content.js applies saved sections over the site data, and every section round-trips", () => {
  const ctx = { window: {} }; vm.createContext(ctx);
  for (const f of ["config.js", "data.js", "tools-data.js"]) vm.runInContext(readFileSync(new URL("../website/assets/" + f, import.meta.url), "utf8"), ctx);
  const D = ctx.window.RRPL_DATA, T = ctx.window.RRPL_TOOLS;
  const saved = {};
  for (const s of SECTIONS) {
    const v = s.fromSite(D, T, ctx.window.RRPL_CONFIG);
    saved[s.key] = JSON.parse(JSON.stringify(v ?? (s.kind === "object" ? {} : [])));
  }
  saved.lanes = [{ origin: "mumbai", destination: "goa", cutoff: "20:30", days: 1 }];
  saved.settings = { whatsappNumber: "919800000000", showSampleNotes: false };
  saved.eway = { interState: 50000, intraMH: 100000, intraGA: 50000, intraGJ: 50000, eInvoiceTurnoverCr: 5 };
  saved.contact.phone = "022-0000 0000";
  saved.qa = [{ question: "Q1", answer: "A1", showOnFaq: true, active: true, category: "X", alternates: ["q one"], keywords: "" }];
  const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== "").sort()) : x));
  const before = canon(D.serviceDetails);
  vm.runInContext(contentJs(saved, "test"), ctx);
  assert.equal(T.lanes[0][2], "20:30");
  assert.equal(ctx.window.RRPL_CONFIG.whatsappNumber, "919800000000");
  assert.equal(ctx.window.RRPL_CONFIG.showSampleNotes, false);
  assert.equal(T.eway.interState, 50000);
  assert.equal(D.company.phone, "022-0000 0000");
  assert.ok(D.company.offices.length >= 3, "merge keeps offices");
  assert.equal(JSON.stringify(D.faqs), JSON.stringify([{ cat: "X", q: "Q1", a: "A1", k: " q one" }]));
  assert.equal(D.qa.length, 1);
  assert.equal(canon(D.serviceDetails), before, "services round-trip unchanged");
});

test("settings: WhatsApp number must be digits; empty e-way limits stay empty", async () => {
  const bad = await call(admin, "/api/admin/sections/settings", { method: "PUT", token, body: { value: { whatsappNumber: "+91 98", showSampleNotes: true } } });
  assert.equal(bad.status, 422);
  const ok = await call(admin, "/api/admin/sections/settings", { method: "PUT", token, body: { value: { whatsappNumber: "", showSampleNotes: true } } });
  assert.equal(ok.status, 200);
  const e = section("eway");
  assert.equal(e.toSite({ interState: 0 }), null);
});

test("website forms: saved as text with a reference, validated, honeypot, rate limit; inbox lists and updates them", async () => {
  const { default: submit } = await import("../netlify/functions/submit.mjs");
  const send = (body, ip = "1.2.3.4") => submit(new Request("https://x/api/submit", { method: "POST", headers: { "Content-Type": "application/json", "x-nf-client-connection-ip": ip }, body: JSON.stringify(body) })).then(async (r) => ({ status: r.status, body: await r.json() }));
  assert.equal((await send({ kind: "nope", fields: {} })).status, 400);
  assert.equal((await send({ kind: "quote", fields: { name: "A" } })).status, 422);
  assert.equal((await send({ kind: "quote", fields: { name: "A", phone: "12", from: "X", to: "Y" } })).status, 422);
  const ok = await send({ kind: "quote", fields: { name: "Asha", phone: "9800000001", from: "Bhiwandi", to: "Verna", hazardous: true, website: "", "bad key!": "x", photo: { evil: 1 } }, page: "/contact.html" });
  assert.equal(ok.status, 201); assert.match(ok.body.reference, /^QT-\d{6}-\d{4}$/);
  const hp = await send({ kind: "apply", fields: { name: "Bot", phone: "9800000002", role: "x", website: "spam" } });
  assert.equal(hp.status, 201);
  for (let i = 0; i < 9; i++) await send({ kind: "apply", fields: { name: "Ravi", phone: "9800000003", role: "Heavy vehicle driver" } }, "5.5.5.5");
  assert.equal((await send({ kind: "apply", fields: { name: "Ravi", phone: "9800000003", role: "Driver" } }, "5.5.5.5")).status, 201);
  assert.equal((await send({ kind: "apply", fields: { name: "Ravi", phone: "9800000003", role: "Driver" } }, "5.5.5.5")).status, 429);

  const list = await call(admin, "/api/admin/inbox", { token });
  assert.equal(list.status, 200);
  assert.equal(list.body.newByKind.quote, 1); assert.equal(list.body.newByKind.apply, 10, "honeypot submission was not saved");
  const q = list.body.items.find((x) => x.kind === "quote");
  assert.deepEqual(Object.keys(q.fields).sort(), ["from", "hazardous", "name", "phone", "to"], "only clean text fields are kept");
  assert.equal((await call(admin, "/api/admin/inbox/" + q.id, { method: "PATCH", token, body: { status: "in-progress", note: "Called, sent rate" } })).status, 200);
  const one = await call(admin, "/api/admin/inbox/" + q.id, { token });
  assert.equal(one.body.item.status, "in-progress"); assert.equal(one.body.item.notes[0].text, "Called, sent rate");
  assert.equal((await call(admin, "/api/admin/inbox?status=new&kind=quote", { token })).body.items.length, 0);
  assert.equal((await call(admin, "/api/admin/inbox/" + q.id, { method: "PATCH", token, body: { status: "weird" } })).status, 400);
  assert.equal((await call(admin, "/api/admin/inbox/" + q.id, { method: "DELETE", token })).status, 200);
  assert.equal((await call(admin, "/api/admin/inbox", {})).status, 401, "inbox needs sign-in");
});

test("LR tracking: staff add, edit and paste LRs; the public lookup returns them; history builds itself", async () => {
  const { default: track } = await import("../netlify/functions/track.mjs");
  const look = (q) => track(new Request("https://x/api/track?" + q, { headers: { "x-nf-client-connection-ip": "9.9.9.9" } })).then(async (r) => ({ status: r.status, body: await r.json() }));
  assert.equal((await call(admin, "/api/admin/lrs/item", { method: "PUT", token, body: { item: { branch: "bh w", lrNumber: "245831" } } })).status, 422);
  const add = await call(admin, "/api/admin/lrs/item", { method: "PUT", token, body: { item: { branch: "bhw", lrNumber: "245831", lrDate: "2026-12-01", lrType: "To pay", fromStation: "Bhiwandi", toStation: "Verna", packages: "24", weightKg: "1180", status: "Booked", branchAddress: "Verna" } } });
  assert.equal(add.status, 200); assert.equal(add.body.id, "BHW/245831");
  assert.equal((await call(admin, "/api/admin/lrs/item", { method: "PUT", token, body: { item: { branch: "BHW", lrNumber: "245831" } } })).status, 409, "no duplicate add");
  const cur = (await call(admin, "/api/admin/lrs/item?id=" + encodeURIComponent("BHW/245831"), { token })).body.item;
  assert.equal(cur.history.length, 1);
  await call(admin, "/api/admin/lrs/item?id=" + encodeURIComponent("BHW/245831"), { method: "PUT", token, body: { item: { ...cur, status: "In transit" } } });
  const t = await look("branch=bhw&lr=245831");
  assert.equal(t.status, 200);
  assert.equal(t.body.status, "In transit"); assert.equal(t.body.packages, 24); assert.equal(t.body.events.length, 2); assert.equal(t.body.branch, undefined);
  assert.equal((await look("lr=245831")).status, 200, "LR alone works when it is unique");
  assert.equal((await look("branch=VRN&lr=245831")).status, 404);
  const bulk = await call(admin, "/api/admin/lrs/bulk", { method: "POST", token, body: { rows: [
    { branch: "VRN", lrNumber: "245831", status: "Delivered", fromStation: "Verna", toStation: "Kudal" },
    { branch: "BHW", lrNumber: "245831", status: "At delivery branch" },
    { branch: "", lrNumber: "1" }
  ] } });
  assert.equal(bulk.body.saved, 2); assert.equal(bulk.body.errors.length, 1);
  assert.equal((await look("lr=245831")).status, 409, "ambiguous without a branch code");
  assert.equal((await look("branch=BHW&lr=245831")).body.events.length, 3);
  assert.equal((await call(admin, "/api/admin/lrs?q=kudal", { token })).body.items.length, 1);
  assert.equal((await call(admin, "/api/admin/lrs/item?id=" + encodeURIComponent("VRN/245831"), { method: "DELETE", token })).status, 200);
  assert.equal((await look("branch=VRN&lr=245831")).status, 404);
  assert.equal((await call(admin, "/api/admin/lrs", {})).status, 401);
});
