/* Admin API, used by /admin. Every route except /login needs a signed-in admin.
 *
 *   POST   /api/admin/login              {email, password} -> {email}, and sets the session cookie
 *   POST   /api/admin/logout             clears it
 * Every request except GET must send the header X-RRPL-Admin: 1.
 *   GET    /api/admin/me
 *   GET    /api/admin/sections           saved sections with update times, and the last publish
 *   GET    /api/admin/sections/:key      {value, updatedAt}   (value null = not saved yet: the admin shows the site's current data)
 *   PUT    /api/admin/sections/:key      {value}
 *   POST   /api/admin/publish            rebuilds the site through the Netlify build hook
 *   GET    /api/admin/misses             questions Ask RRPL could not answer
 *   DELETE /api/admin/misses/:id
 *   GET    /api/admin/inbox?kind=&status=   form submissions (newest first) and counts of new ones
 *   GET    /api/admin/inbox/:id    PATCH {status?, note?}    DELETE
 *   GET    /api/admin/lrs?q=   GET/PUT/DELETE /api/admin/lrs/item?id=BRANCH/LR (PUT without id adds)   POST /api/admin/lrs/bulk {rows}
 *   GET    /api/admin/users     POST /api/admin/users {email, password}     DELETE /api/admin/users/:email
 *   POST   /api/admin/password           {current, next}
 */
import { getDb } from "./_lib/db.mjs";
import { json, handle, readJson } from "./_lib/http.mjs";
import { login, requireAdmin, hashPassword, checkPassword, checkCsrf, sessionCookie, clearCookie, sign } from "./_lib/auth.mjs";
import { section, validate, LIVE_KEYS } from "../../website/admin/sections.mjs";
import { lrId, cleanLr, istStamp } from "./_lib/lr.mjs";

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

export default handle(async (req) => {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const [route, id] = parts, m = req.method;

  if (route === "login" && m === "POST") {
    checkCsrf(req);
    const b = await readJson(req, 4000);
    const r = await login(b.email, b.password);
    return json({ email: r.email }, 200, { "Set-Cookie": sessionCookie(req, r.token) });
  }
  if (route === "logout" && m === "POST") {
    try { const who = await requireAdmin(req); await (await getDb()).collection("users").updateOne({ _id: who }, { $inc: { sv: 1 } }); } catch { /* already signed out */ }
    return json({ ok: true }, 200, { "Set-Cookie": clearCookie(req) });
  }

  const me = await requireAdmin(req);
  const db = await getDb();
  const sections = db.collection("sections"), meta = db.collection("meta");

  if (route === "me" && m === "GET") return json({ email: me });

  if (route === "sections" && !id && m === "GET") {
    const docs = await sections.find({}, { projection: { value: 0 } }).toArray();
    const pub = await meta.findOne({ _id: "publish" });
    return json({ sections: docs.map((d) => ({ key: d._id, updatedAt: d.updatedAt, updatedBy: d.updatedBy })), publishedAt: pub ? pub.at : null, publishedBy: pub ? pub.by : null, live: LIVE_KEYS, canPublish: !!process.env.NETLIFY_BUILD_HOOK });
  }
  if (route === "sections" && id) {
    if (!section(id)) throw bad("Unknown section", 404);
    if (m === "GET") {
      const d = await sections.findOne({ _id: id });
      return json({ value: d ? d.value : null, updatedAt: d ? d.updatedAt : null, updatedBy: d ? d.updatedBy : null });
    }
    if (m === "PUT") {
      const b = await readJson(req);
      const err = validate(id, b.value);
      if (err) throw bad(err, 422);
      const prev = await sections.findOne({ _id: id });
      if (prev) await db.collection("section_history").insertOne({ key: id, value: prev.value, at: prev.updatedAt, by: prev.updatedBy, replacedAt: new Date(), replacedBy: me });
      const now = new Date();
      await sections.updateOne({ _id: id }, { $set: { value: b.value, updatedAt: now, updatedBy: me } }, { upsert: true });
      return json({ ok: true, updatedAt: now, live: LIVE_KEYS.includes(id) });
    }
  }

  if (route === "publish" && m === "POST") {
    const hook = process.env.NETLIFY_BUILD_HOOK;
    if (!hook) throw bad("Publishing is not set up: add NETLIFY_BUILD_HOOK in Netlify.", 503);
    const r = await fetch(hook, { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
    if (!r.ok) throw bad("Netlify did not accept the publish request (" + r.status + ").", 502);
    const at = new Date();
    await meta.updateOne({ _id: "publish" }, { $set: { at, by: me } }, { upsert: true });
    return json({ ok: true, publishedAt: at });
  }

  if (route === "misses") {
    const misses = db.collection("chat_misses");
    if (m === "GET") return json({ misses: (await misses.find({}).sort({ count: -1, lastAt: -1 }).limit(300).toArray()).map((x) => ({ id: x._id, q: x.q, count: x.count, lastAt: x.lastAt, page: x.page })) });
    if (m === "DELETE" && id) { await misses.deleteOne({ _id: id }); return json({ ok: true }); }
  }

  if (route === "inbox") {
    const subs = db.collection("submissions");
    if (!id && m === "GET") {
      const all = await subs.find({}, { projection: { notes: 0 } }).sort({ createdAt: -1 }).limit(1000).toArray();
      const kind = url.searchParams.get("kind") || "", status = url.searchParams.get("status") || "";
      const newByKind = {};
      for (const x of all) if (x.status === "new") newByKind[x.kind] = (newByKind[x.kind] || 0) + 1;
      const items = all.filter((x) => (!kind || x.kind === kind) && (!status || x.status === status)).slice(0, 500)
        .map((x) => ({ id: x._id, kind: x.kind, status: x.status, createdAt: x.createdAt, name: x.fields.name || x.fields.company || "", phone: x.fields.phone || "", fields: x.fields }));
      return json({ items, newByKind, newTotal: Object.values(newByKind).reduce((a, b) => a + b, 0) });
    }
    if (id) {
      const doc = await subs.findOne({ _id: id });
      if (!doc) throw bad("Not found", 404);
      if (m === "GET") return json({ item: { id: doc._id, ...doc, _id: undefined } });
      if (m === "PATCH") {
        const b = await readJson(req, 10_000), set = {};
        if (b.status) {
          if (!["new", "in-progress", "done"].includes(b.status)) throw bad("Unknown status");
          set.status = b.status;
        }
        if (b.note) set.notes = (doc.notes || []).concat([{ by: me, at: new Date(), text: String(b.note).slice(0, 2000) }]);
        if (b.status || b.note) { set.updatedAt = new Date(); set.updatedBy = me; await subs.updateOne({ _id: id }, { $set: set }); }
        return json({ ok: true });
      }
      if (m === "DELETE") { await subs.deleteOne({ _id: id }); return json({ ok: true }); }
    }
  }

  if (route === "lrs") {
    const lrs = db.collection("lrs");
    /* LR ids contain "/" (BRANCH/LR), so single records use ?id= instead of a path segment. */
    const rid = id === "item" ? String(url.searchParams.get("id") || "") : "";
    if (!id && m === "GET") {
      const q = String(url.searchParams.get("q") || "").trim().toUpperCase();
      let all = await lrs.find({}, { projection: { history: 0 } }).sort({ updatedAt: -1 }).limit(5000).toArray();
      const total = all.length;
      if (q) all = all.filter((x) => [x._id, x.partyInvoiceNumber, x.fromStation, x.toStation, x.status].some((v) => String(v || "").toUpperCase().includes(q)));
      return json({ total, items: all.slice(0, 200).map((x) => ({ id: x._id, ...x, _id: undefined })) });
    }
    if (id === "bulk" && m === "POST") {
      const b = await readJson(req, 2_000_000);
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : [];
      let saved = 0; const errors = [];
      for (let i = 0; i < rows.length; i++) {
        const c = cleanLr(rows[i]);
        if (c.error) { errors.push(`Row ${i + 1}: ${c.error}`); continue; }
        const key = lrId(c.rec.branch, c.rec.lrNumber), prev = await lrs.findOne({ _id: key });
        const history = prev ? prev.history || [] : [];
        if (!prev || prev.status !== c.rec.status) history.push({ at: istStamp(), label: c.rec.status, place: "" });
        const { history: _h, ...fields } = c.rec;
        await lrs.updateOne({ _id: key }, { $set: { ...fields, history, updatedAt: new Date(), updatedBy: me }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
        saved++;
      }
      return json({ saved, errors: errors.slice(0, 50) });
    }
    if (id === "item" && rid) {
      if (m === "GET") { const d = await lrs.findOne({ _id: rid }); if (!d) throw bad("Not found", 404); return json({ item: { id: d._id, ...d, _id: undefined } }); }
      if (m === "DELETE") { await lrs.deleteOne({ _id: rid }); return json({ ok: true }); }
    }
    if (id === "item" && m === "PUT") {
      const b = await readJson(req, 50_000);
      const c = cleanLr(b.item || {});
      if (c.error) throw bad(c.error, 422);
      const key = lrId(c.rec.branch, c.rec.lrNumber);
      const prev = rid ? await lrs.findOne({ _id: rid }) : null;
      if (!rid && (await lrs.findOne({ _id: key }))) throw bad("LR " + key + " already exists. Open it from the list to change it.", 409);
      if (rid && rid !== key && (await lrs.findOne({ _id: key }))) throw bad("Another record already uses " + key + ".", 409);
      const history = c.rec.history;
      if (!prev || prev.status !== c.rec.status) { if (!history.length || history[history.length - 1].label !== c.rec.status) history.push({ at: istStamp(), label: c.rec.status, place: "" }); }
      if (prev && prev._id !== key) await lrs.deleteOne({ _id: prev._id });
      await lrs.updateOne({ _id: key }, { $set: { ...c.rec, history, updatedAt: new Date(), updatedBy: me }, $setOnInsert: { createdAt: (prev && prev.createdAt) || new Date() } }, { upsert: true });
      return json({ ok: true, id: key });
    }
  }

  if (route === "users") {
    const users = db.collection("users");
    if (m === "GET") return json({ users: (await users.find({}, { projection: { password: 0 } }).sort({ createdAt: 1 }).toArray()).map((u) => ({ email: u._id, createdAt: u.createdAt, lastLogin: u.lastLogin })) });
    if (m === "POST") {
      const b = await readJson(req, 4000);
      const email = String(b.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad("Enter a valid email.");
      if (String(b.password || "").length < 10) throw bad("Use a password of at least 10 characters.");
      if (await users.findOne({ _id: email })) throw bad("That person already has access.");
      await users.insertOne({ _id: email, password: hashPassword(b.password), createdAt: new Date(), createdBy: me });
      return json({ ok: true });
    }
    if (m === "DELETE" && id) {
      if (id === me) throw bad("You can't remove yourself.");
      await users.deleteOne({ _id: id });
      return json({ ok: true });
    }
  }

  if (route === "password" && m === "POST") {
    const b = await readJson(req, 4000);
    const users = db.collection("users"), u = await users.findOne({ _id: me });
    if (!checkPassword(String(b.current || ""), u.password)) throw bad("Your current password is not right.");
    if (String(b.next || "").length < 10) throw bad("Use a new password of at least 10 characters.");
    await users.updateOne({ _id: me }, { $set: { password: hashPassword(b.next) }, $inc: { sv: 1 } });
    const u2 = await users.findOne({ _id: me });
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, sign(me, u2.sv)) });
  }

  throw bad("Not found", 404);
});

export const config = { path: ["/api/admin", "/api/admin/*"] };
