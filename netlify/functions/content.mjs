/* GET /api/content  ->  the live sections (chatbot Q&A and alerts) for the public site. */
import { getDb } from "./_lib/db.mjs";
import { json, handle } from "./_lib/http.mjs";
import { LIVE_KEYS } from "../../website/admin/sections.mjs";

export default handle(async (req) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const db = await getDb();
  const docs = await db.collection("sections").find({ _id: { $in: LIVE_KEYS } }).toArray();
  const out = {};
  for (const d of docs) out[d._id] = d.value;
  if (out.qa) out.qa = out.qa.filter((x) => x.active !== false).map(({ question, alternates, answer, linkHref, linkText, keywords }) => ({ question, alternates, answer, linkHref, linkText, keywords }));
  return json(out, 200, { "Cache-Control": "public, max-age=60" });
});

export const config = { path: "/api/content" };
