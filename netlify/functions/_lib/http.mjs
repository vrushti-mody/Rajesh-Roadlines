import { NotConfigured } from "./db.mjs";

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}

export async function readJson(req, max = 1_500_000) {
  const text = await req.text();
  if (text.length > max) throw Object.assign(new Error("Request too large"), { status: 413 });
  try { return text ? JSON.parse(text) : {}; } catch { throw Object.assign(new Error("Invalid JSON"), { status: 400 }); }
}

/* Wraps a handler: turns thrown errors into JSON responses without leaking internals. */
export function handle(fn) {
  return async (req, context) => {
    try {
      return await fn(req, context);
    } catch (e) {
      if (e instanceof NotConfigured) return json({ error: "The database is not connected yet. Set MONGODB_URI in Netlify." }, 503);
      if (e && e.status) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  };
}

export const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
