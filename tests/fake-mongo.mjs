/* A tiny in-memory stand-in for the MongoDB driver: just the calls the functions use. For tests and local preview. */
const clone = (v) => (v === undefined ? v : structuredClone(v));
function matches(doc, filter = {}) {
  return Object.entries(filter).every(([k, cond]) => {
    const v = doc[k];
    if (cond && typeof cond === "object" && !(cond instanceof Date) && "$in" in cond) return cond.$in.includes(v);
    return v === cond;
  });
}
function project(doc, projection) {
  if (!projection) return clone(doc);
  const out = clone(doc);
  for (const [k, on] of Object.entries(projection)) if (!on) delete out[k];
  return out;
}
class Cursor {
  constructor(docs) { this.docs = docs; }
  sort(spec) { const keys = Object.entries(spec); this.docs.sort((a, b) => { for (const [k, d] of keys) { if (a[k] < b[k]) return -d; if (a[k] > b[k]) return d; } return 0; }); return this; }
  limit(n) { this.docs = this.docs.slice(0, n); return this; }
  async toArray() { return this.docs; }
}
class Collection {
  constructor() { this.docs = []; }
  find(filter, opts = {}) { return new Cursor(this.docs.filter((d) => matches(d, filter)).map((d) => project(d, opts.projection))); }
  async findOne(filter) { const d = this.docs.find((x) => matches(x, filter)); return d ? clone(d) : null; }
  async countDocuments(filter) { return this.docs.filter((d) => matches(d, filter)).length; }
  async insertOne(doc) { const d = clone(doc); if (d._id === undefined) d._id = Math.random().toString(36).slice(2); if (this.docs.some((x) => x._id === d._id)) throw new Error("duplicate key"); this.docs.push(d); return { insertedId: d._id }; }
  async updateOne(filter, update, opts = {}) {
    let d = this.docs.find((x) => matches(x, filter));
    if (!d) { if (!opts.upsert) return { matchedCount: 0 }; d = { ...filter }; this.docs.push(d); Object.assign(d, clone(update.$setOnInsert || {})); }
    Object.assign(d, clone(update.$set || {}));
    for (const [k, n] of Object.entries(update.$inc || {})) d[k] = (d[k] || 0) + n;
    return { matchedCount: 1 };
  }
  async deleteOne(filter) { const i = this.docs.findIndex((x) => matches(x, filter)); if (i >= 0) this.docs.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; }
}
export function fakeDb() {
  const cols = {};
  return { collection: (name) => (cols[name] ||= new Collection()), _cols: cols };
}
