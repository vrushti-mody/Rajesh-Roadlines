/* Admin sign-in: users in MongoDB with scrypt-hashed passwords, and an 8-hour session in an HttpOnly cookie
 * (signed with SESSION_SECRET; JavaScript on the page cannot read it). Changes also need the X-RRPL-Admin
 * header, which another website cannot send, so the cookie can't be used from elsewhere.
 * Env: SESSION_SECRET (long random text). ADMIN_EMAIL and ADMIN_PASSWORD create the first admin
 * the first time someone signs in with them while there are no users yet.
 */
import crypto from "node:crypto";
import { getDb } from "./db.mjs";

const SESSION_HOURS = 8, MAX_FAILS = 5, LOCK_MIN = 15;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 24) throw Object.assign(new Error("SESSION_SECRET is not set (use at least 24 random characters)."), { status: 503 });
  return s;
}
const b64 = (buf) => Buffer.from(buf).toString("base64url");

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}
export function checkPassword(pw, stored) {
  const [, salt, hash] = String(stored).split("$");
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(pw, Buffer.from(salt, "hex"), 64), b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
/* sv = the user's session version: signing out or changing the password raises it, which ends every session. */
export function sign(email, sv = 0) {
  const body = b64(JSON.stringify({ e: email, sv, exp: Date.now() + SESSION_HOURS * 3600_000 }));
  return body + "." + b64(crypto.createHmac("sha256", secret()).update(body).digest());
}
export function verify(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const want = b64(crypto.createHmac("sha256", secret()).update(body).digest());
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url").toString()); return p.exp > Date.now() ? { email: p.e, sv: p.sv || 0 } : null; } catch { return null; }
}

export const COOKIE = "rrpl_admin";
function cookieAttrs(req) { return "Path=/api/admin; HttpOnly; SameSite=Strict" + (new URL(req.url).protocol === "https:" ? "; Secure" : ""); }
export function sessionCookie(req, token) { return `${COOKIE}=${token}; Max-Age=${SESSION_HOURS * 3600}; ${cookieAttrs(req)}`; }
export function clearCookie(req) { return `${COOKIE}=; Max-Age=0; ${cookieAttrs(req)}`; }
function readCookie(req) {
  const m = new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]+)").exec(req.headers.get("cookie") || "");
  return m ? m[1] : "";
}
export function checkCsrf(req) {
  if (req.method !== "GET" && req.headers.get("x-rrpl-admin") !== "1") throw Object.assign(new Error("Request refused."), { status: 403 });
}

export async function requireAdmin(req) {
  checkCsrf(req);
  const s = verify(readCookie(req));
  if (!s) throw Object.assign(new Error("Please sign in again."), { status: 401 });
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: s.email });
  if (!user || (user.sv || 0) !== s.sv) throw Object.assign(new Error("Please sign in again."), { status: 401 });
  return s.email;
}

export async function login(emailIn, password) {
  const email = String(emailIn || "").trim().toLowerCase();
  if (!email || !password) throw Object.assign(new Error("Enter your email and password."), { status: 400 });
  const db = await getDb();
  const users = db.collection("users"), fails = db.collection("login_fails");
  const f = await fails.findOne({ _id: email });
  if (f && f.until && f.until > Date.now()) throw Object.assign(new Error(`Too many tries. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} minutes.`), { status: 429 });

  let user = await users.findOne({ _id: email });
  if (!user && (await users.countDocuments({})) === 0) {
    const be = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase(), bp = process.env.ADMIN_PASSWORD || "";
    if (be && bp.length >= 8 && email === be && password === bp) {
      user = { _id: email, password: hashPassword(password), createdAt: new Date(), createdBy: "setup" };
      await users.insertOne(user);
    }
  }
  if (!user || !checkPassword(password, user.password)) {
    const count = ((f && f.count) || 0) + 1;
    await fails.updateOne({ _id: email }, { $set: { count, until: count >= MAX_FAILS ? Date.now() + LOCK_MIN * 60000 : null } }, { upsert: true });
    throw Object.assign(new Error("That email and password don't match."), { status: 401 });
  }
  await fails.deleteOne({ _id: email });
  await users.updateOne({ _id: email }, { $set: { lastLogin: new Date() } });
  return { token: sign(email, user.sv || 0), email };
}
