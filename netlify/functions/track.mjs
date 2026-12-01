/* GET /api/track?branch=BHW&lr=245831  ->  the LR's status and details, as entered by RRPL staff in the admin.
 * Without a branch code, an LR number that matches exactly one record is accepted.
 */
import { getDb } from "./_lib/db.mjs";
import { json, handle } from "./_lib/http.mjs";
import { lrId, publicLr } from "./_lib/lr.mjs";

const LIMIT = 60, WINDOW_MS = 10 * 60_000;

export default handle(async (req) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const url = new URL(req.url);
  const branch = String(url.searchParams.get("branch") || "").trim().toUpperCase();
  const lr = String(url.searchParams.get("lr") || "").trim().toUpperCase();
  if (!/^[0-9A-Z/-]{3,15}$/.test(lr) || !/^[0-9A-Z]{0,10}$/.test(branch)) return json({ error: "Invalid branch code or LR number." }, 400);

  const db = await getDb();
  const ip = (req.headers.get("x-nf-client-connection-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "unknown").trim();
  const rates = db.collection("submit_rate"), now = Date.now(), key = "track:" + ip;
  const r = await rates.findOne({ _id: key });
  if (r && r.resetAt > now && r.count >= LIMIT) return json({ error: "Too many lookups. Please wait a few minutes or call 022-6228 4444." }, 429);
  if (!r || r.resetAt <= now) await rates.updateOne({ _id: key }, { $set: { count: 1, resetAt: now + WINDOW_MS } }, { upsert: true });
  else await rates.updateOne({ _id: key }, { $inc: { count: 1 } });

  const lrs = db.collection("lrs");
  let doc = null;
  if (branch) doc = await lrs.findOne({ _id: lrId(branch, lr) });
  else {
    const found = await lrs.find({ lrNumber: lr }).limit(2).toArray();
    if (found.length === 1) doc = found[0];
    else if (found.length > 1) return json({ error: "More than one LR has this number. Please add the branch code from your consignment note." }, 409);
  }
  if (!doc) return json({ error: "We could not find that LR. Check the branch code and LR number on your consignment note, or call 022-6228 4444." }, 404);
  return json(publicLr(doc));
});

export const config = { path: "/api/track" };
