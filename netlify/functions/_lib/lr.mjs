/* LR (consignment) records that staff enter in the admin, and the public tracking lookup reads.
 * Same ten fields the old rajeshrpl.in tracking page showed, plus a branch code, a status history and an update time.
 */
export const LR_FIELDS = ["branch", "lrNumber", "lrDate", "lrType", "partyInvoiceNumber", "fromStation", "toStation", "packages", "weightKg", "branchAddress", "status"];
export const STATUSES = ["Booked", "Loaded", "Dispatched", "In transit", "At delivery branch", "Out for delivery", "Delivered", "On hold", "Returned"];
export const LR_TYPES = ["Paid", "To pay", "TBB"];

export const lrId = (branch, lr) => `${String(branch || "").trim().toUpperCase()}/${String(lr || "").trim().toUpperCase()}`;

/* IST date and time as shown to customers, e.g. "2 Dec 2026, 3:40 pm". */
export function istStamp(d = new Date()) {
  const x = new Date(d.getTime() + 330 * 60_000);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][x.getUTCMonth()];
  let h = x.getUTCHours(); const ap = h >= 12 ? "pm" : "am"; h = h % 12 || 12;
  return `${x.getUTCDate()} ${m} ${x.getUTCFullYear()}, ${h}:${String(x.getUTCMinutes()).padStart(2, "0")} ${ap}`;
}

/* Cleans one record from the admin. Returns {rec} or {error}. */
export function cleanLr(input) {
  const r = {};
  for (const k of LR_FIELDS) {
    const v = input[k];
    if (v == null || v === "") continue;
    if (typeof v !== "string" && typeof v !== "number") return { error: `${k} is not valid` };
    r[k] = String(v).trim().slice(0, k === "branchAddress" ? 300 : 120);
  }
  r.branch = (r.branch || "").toUpperCase();
  r.lrNumber = (r.lrNumber || "").toUpperCase();
  if (!/^[0-9A-Z]{1,10}$/.test(r.branch)) return { error: "Branch code: letters and numbers only, up to 10" };
  if (!/^[0-9A-Z/-]{3,15}$/.test(r.lrNumber)) return { error: "LR number: 3 to 15 letters, numbers, / or -" };
  if (!r.status) r.status = "Booked";
  if (r.packages && !/^\d+$/.test(r.packages)) return { error: "Packages must be a whole number" };
  if (r.weightKg && !/^\d+(\.\d+)?$/.test(r.weightKg)) return { error: "Weight must be a number (kg)" };
  const hist = Array.isArray(input.history) ? input.history : [];
  r.history = hist.slice(0, 50).map((h) => ({ at: String(h.at || "").slice(0, 40), label: String(h.label || "").slice(0, 60), place: String(h.place || "").slice(0, 80) })).filter((h) => h.label);
  return { rec: r };
}

/* What the public sees: the record without internal fields. */
export function publicLr(doc) {
  const out = {};
  for (const k of LR_FIELDS) if (doc[k] != null && doc[k] !== "") out[k] = k === "packages" || k === "weightKg" ? Number(doc[k]) : doc[k];
  delete out.branch;
  out.events = (doc.history || []).map((h) => ({ at: h.at, label: h.label, place: h.place }));
  out.updatedAt = doc.updatedAt ? istStamp(new Date(doc.updatedAt)) : undefined;
  return out;
}
