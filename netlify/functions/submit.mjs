/* POST /api/submit  {kind, fields, page}  ->  {reference}
 * Saves a website form (quote, pickup, contract rate, problem report, job application) to the admin Inbox.
 * Text only: no files are accepted. Spam guards: a hidden "website" field must stay empty, and each
 * visitor can send at most 10 forms in 10 minutes.
 */
import { getDb } from "./_lib/db.mjs";
import { json, handle, readJson } from "./_lib/http.mjs";

export const KINDS = {
  quote: { prefix: "QT", label: "Quote", required: ["name", "phone", "from", "to"] },
  pickup: { prefix: "PU", label: "Pickup", required: ["name", "phone", "to"] },
  rate: { prefix: "CR", label: "Contract rate", required: ["company", "name", "phone"] },
  report: { prefix: "PR", label: "Problem report", required: ["lrNumber", "issue", "description", "name", "phone"] },
  apply: { prefix: "AP", label: "Job application", required: ["name", "phone", "role"] }
};
const MAX_FIELDS = 30, MAX_LEN = 2000, LIMIT = 10, WINDOW_MS = 10 * 60_000;
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

export default handle(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = await readJson(req, 40_000);
  const kind = String(b.kind || "");
  const spec = KINDS[kind];
  if (!spec) throw bad("Unknown form.");
  const raw = b.fields && typeof b.fields === "object" ? b.fields : {};
  if (raw.website) return json({ reference: spec.prefix + "-OK" }, 201); // honeypot: pretend it worked

  const fields = {};
  for (const [k, v] of Object.entries(raw).slice(0, MAX_FIELDS)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(k) || k === "website") continue;
    if (typeof v === "boolean") fields[k] = v;
    else if (typeof v !== "string" && typeof v !== "number") continue; // text only: no objects or files
    else if (v != null && String(v).trim() !== "") fields[k] = String(v).trim().slice(0, MAX_LEN);
  }
  const missing = spec.required.filter((k) => !fields[k]);
  if (missing.length) throw bad("Please fill in: " + missing.join(", ") + ".", 422);
  if (!/^[0-9+ -]{10,15}$/.test(fields.phone || "")) throw bad("Enter a valid mobile number.", 422);
  if (fields.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fields.email)) throw bad("Check the email address.", 422);

  const db = await getDb();
  const ip = (req.headers.get("x-nf-client-connection-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "unknown").trim();
  const rates = db.collection("submit_rate"), now = Date.now();
  const r = await rates.findOne({ _id: ip });
  if (r && r.resetAt > now && r.count >= LIMIT) throw bad("Too many requests from this connection. Please call 022-6228 4444.", 429);
  if (!r || r.resetAt <= now) await rates.updateOne({ _id: ip }, { $set: { count: 1, resetAt: now + WINDOW_MS } }, { upsert: true });
  else await rates.updateOne({ _id: ip }, { $inc: { count: 1 } });

  const subs = db.collection("submissions");
  const d = new Date(now + 330 * 60_000).toISOString(); // IST date in the reference
  let ref;
  for (let i = 0; i < 5; i++) {
    ref = `${spec.prefix}-${d.slice(2, 4)}${d.slice(5, 7)}${d.slice(8, 10)}-${Math.floor(1000 + Math.random() * 9000)}`;
    if (!(await subs.findOne({ _id: ref }))) break;
  }
  await subs.insertOne({ _id: ref, kind, status: "new", createdAt: new Date(now), page: String(b.page || "").slice(0, 80), fields, notes: [] });
  return json({ reference: ref }, 201);
});

export const config = { path: "/api/submit" };
