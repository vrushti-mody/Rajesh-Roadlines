/* MongoDB connection, reused between calls while the function stays warm.
 * Set MONGODB_URI (and optionally MONGODB_DB, default "rrpl") in Netlify: Site settings → Environment variables.
 */
let clientPromise = null;

export class NotConfigured extends Error {}

export async function getDb() {
  if (globalThis.__RRPL_TEST_DB__) return globalThis.__RRPL_TEST_DB__;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new NotConfigured("MONGODB_URI is not set");
  if (!clientPromise) {
    const { MongoClient } = await import("mongodb");
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
    clientPromise = client.connect().catch((e) => { clientPromise = null; throw e; });
  }
  const client = await clientPromise;
  return client.db(process.env.MONGODB_DB || "rrpl");
}
