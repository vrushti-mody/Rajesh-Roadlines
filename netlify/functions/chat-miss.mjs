/* POST /api/chat-miss  {q, page, lang}  ->  counts a question Ask RRPL could not answer, so staff can add an answer. */
import { getDb } from "./_lib/db.mjs";
import { json, handle, readJson, norm } from "./_lib/http.mjs";

export default handle(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = await readJson(req, 4000);
  const q = String(b.q || "").replace(/\s+/g, " ").trim().slice(0, 300), key = norm(q).slice(0, 200);
  if (key.length < 3) return json({ ok: true });
  const db = await getDb();
  const misses = db.collection("chat_misses");
  if ((await misses.countDocuments({})) >= 5000) return json({ ok: true }); // keep the list bounded
  await misses.updateOne({ _id: key }, {
    $set: { q, lastAt: new Date(), page: String(b.page || "").slice(0, 80), lang: String(b.lang || "").slice(0, 5) },
    $inc: { count: 1 }, $setOnInsert: { firstAt: new Date() }
  }, { upsert: true });
  return json({ ok: true });
});

export const config = { path: "/api/chat-miss" };
