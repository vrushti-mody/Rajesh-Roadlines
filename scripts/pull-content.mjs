/* Runs during the Netlify build (before site-src/build.py): reads the admin's saved sections from MongoDB
 * and writes website/assets/content.js, which applies them over data.js and tools-data.js.
 * Without MONGODB_URI it leaves content.js as it is, so the site still builds from the files alone.
 *
 *   node scripts/pull-content.mjs
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { getDb } from "../netlify/functions/_lib/db.mjs";
import { contentJs } from "../website/admin/sections.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(root, "website", "assets", "content.js");

if (!process.env.MONGODB_URI && !globalThis.__RRPL_TEST_DB__) {
  console.log("pull-content: MONGODB_URI not set, keeping website/assets/content.js as it is.");
  process.exit(0);
}
try {
  const db = await getDb();
  const docs = await db.collection("sections").find({}).toArray();
  const saved = {};
  for (const d of docs) saved[d._id] = d.value;
  writeFileSync(out, contentJs(saved, new Date().toISOString()));
  console.log(`pull-content: wrote content.js with ${docs.length} section(s): ${docs.map((d) => d._id).join(", ") || "none"}`);
  process.exit(0);
} catch (e) {
  console.error("pull-content: could not read the database:", e.message);
  process.exit(1);
}
