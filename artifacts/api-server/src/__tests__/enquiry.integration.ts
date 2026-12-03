import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "@workspace/db";
import { keyedHash, parseEnquiry } from "../lib/enquiry";
import { deliverOne } from "../lib/enquiryDelivery";
import { claimDelivery, EnquiryError, storeEnquiry, type Connection, type SqlPool } from "../lib/enquiryStore";

// No public/application tables are modified. This test creates and removes ONLY its own random schema.
if (!["development", "disposable"].includes(process.env.ENQUIRY_TEST_DATABASE ?? "") ||
    process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT === "1") {
  throw new Error("Explicit non-production test database opt-in required");
}
const schema = "gi_phase1_test_" + randomUUID().replaceAll("-", "");
assert.match(schema, /^gi_phase1_test_[a-f0-9]{32}$/);
const secret = "test-only-key-for-isolated-database-tests".repeat(2);
const scoped: SqlPool = {
  async connect() {
    const c = await pool.connect();
    await c.query(`SET search_path TO "${schema}"`);
    return c as Connection;
  },
};
async function query(text: string, values?: unknown[]) {
  const c = await scoped.connect();
  try { return await c.query(text, values); } finally { c.release(); }
}
const value = () => parseEnquiry({ name: "Test Visitor", email: "visitor@example.com", message: "A legitimate integration test enquiry.", idempotencyKey: randomUUID() })!;
const save = (key = "client", input = value()) => storeEnquiry(scoped, input, keyedHash(secret, "client", key), secret);
let created = false;
before(async () => {
  const c = await pool.connect();
  try {
    await c.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    await c.query(`SET search_path TO "${schema}"`);
    await c.query(`CREATE TABLE gi_query_submissions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,email text NOT NULL,
      company text,message text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`);
    await c.query("INSERT INTO gi_query_submissions(name,email,message) VALUES ('Legacy test','legacy@example.com','Must never resend')");
    const migration = await readFile(path.resolve(process.cwd(), "../../lib/db/migrations/phase1_enquiry.up.sql"), "utf8");
    await c.query(migration);
    await c.query(migration); // Additive migration is repeatable.
    const legacy = await c.query("SELECT delivery_status FROM gi_query_submissions");
    assert.equal(legacy.rows[0].delivery_status, "legacy");
    assert.equal(await claimDelivery(c as Connection), null);
  } finally { c.release(); }
});
beforeEach(async () => {
  await query("DELETE FROM gi_enquiry_rate_events");
  await query("DELETE FROM gi_query_submissions");
});
after(async () => {
  try { if (created) await pool.query(`DROP SCHEMA "${schema}" CASCADE`); }
  finally { await pool.end(); }
});

test("concurrent identical retries persist one row, one quota event", async () => {
  const input = value();
  const receipts = await Promise.all(Array.from({ length: 12 }, () => save("same", input)));
  assert.equal(receipts.filter(r => r.created).length, 1);
  assert.equal(new Set(receipts.map(r => r.id)).size, 1);
  assert.equal((await query("SELECT count(*)::int AS n FROM gi_query_submissions")).rows[0]!.n, 1);
  assert.equal((await query("SELECT count(*)::int AS n FROM gi_enquiry_rate_events")).rows[0]!.n, 1);
});
test("reusing a key with different content rejects without dropping or replacing either message", async () => {
  const input = value(); await save("same", input);
  await assert.rejects(save("same", { ...input, message: "Different legitimate message." }), e => e instanceof EnquiryError && e.status === 409);
  assert.equal((await query("SELECT message FROM gi_query_submissions")).rows[0]!.message, input.message);
});
test("concurrent limits hold across separate connections with no count/insert race", async () => {
  const results = await Promise.allSettled(Array.from({ length: 16 }, () => save("same-client")));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 5);
  assert.ok(results.filter(r => r.status === "rejected").every(r => r.status === "rejected" && r.reason instanceof EnquiryError && r.reason.status === 429));
  assert.equal((await query("SELECT count(*)::int AS n FROM gi_enquiry_rate_events")).rows[0]!.n, 5);
});
test("daily and global limits use the shared store, expired events do not count", async () => {
  const client = keyedHash(secret, "client", "daily");
  await query("INSERT INTO gi_enquiry_rate_events(client_key,created_at) SELECT $1, now()-interval '1 hour' FROM generate_series(1,20)", [client]);
  await assert.rejects(save("daily"), e => e instanceof EnquiryError && e.status === 429);
  await query("DELETE FROM gi_enquiry_rate_events");
  await query("INSERT INTO gi_enquiry_rate_events(client_key) SELECT 'other' FROM generate_series(1,300)");
  await assert.rejects(save("fresh"), e => e instanceof EnquiryError && e.status === 429);
  await query("UPDATE gi_enquiry_rate_events SET created_at=now()-interval '25 hours'");
  assert.equal((await save("fresh")).accepted, true);
});
test("simultaneous delivery workers send a persisted enquiry only once", async () => {
  const receipt = await save();
  let sends = 0;
  const send = async () => { sends++; await new Promise(r => setTimeout(r, 40)); return { status: 200 }; };
  await Promise.all(Array.from({ length: 8 }, () => deliverOne(scoped, "team@example.com", send, receipt.id)));
  assert.equal(sends, 1);
  const row = (await query("SELECT delivery_status,delivery_attempts,delivered_at FROM gi_query_submissions")).rows[0]!;
  assert.equal(row.delivery_status, "sent"); assert.equal(row.delivery_attempts, 1); assert.ok(row.delivered_at);
});
test("provider 429 gets bounded scheduled retries, not immediate retry-on-traffic", async () => {
  const receipt = await save();
  let sends = 0;
  const send = async () => { sends++; return { status: 429 }; };
  assert.equal(await deliverOne(scoped, "team@example.com", send, receipt.id), "retry");
  assert.equal(await deliverOne(scoped, "team@example.com", send, receipt.id), "empty");
  for (let attempt = 2; attempt <= 5; attempt++) {
    await query("UPDATE gi_query_submissions SET next_delivery_at=now()-interval '1 second'");
    assert.equal(await deliverOne(scoped, "team@example.com", send), attempt === 5 ? "dead" : "retry");
  }
  assert.equal(sends, 5);
  assert.equal(await deliverOne(scoped, "team@example.com", send), "empty");
});
test("network uncertainty and expired claims never blindly resend", async () => {
  const receipt = await save();
  assert.equal(await deliverOne(scoped, "team@example.com", async () => { throw new Error("PII must not be recorded"); }, receipt.id), "uncertain");
  assert.equal((await query("SELECT delivery_error FROM gi_query_submissions")).rows[0]!.delivery_error, "transport_uncertain");
  assert.equal(await deliverOne(scoped, "team@example.com", async () => { throw new Error("must not run"); }), "empty");
  await query("UPDATE gi_query_submissions SET delivery_status='sending',last_delivery_attempt_at=now()-interval '3 minutes'");
  assert.equal(await deliverOne(scoped, "team@example.com", async () => { throw new Error("must not run"); }), "empty");
  assert.equal((await query("SELECT delivery_status FROM gi_query_submissions")).rows[0]!.delivery_status, "uncertain");
});
test("permanent provider refusal preserves message and requires review", async () => {
  const receipt = await save();
  assert.equal(await deliverOne(scoped, "team@example.com", async () => ({ status: 403 }), receipt.id), "dead");
  assert.equal((await query("SELECT count(*)::int AS n FROM gi_query_submissions")).rows[0]!.n, 1);
});
test("baseline inserts remain compatible after additive migration", async () => {
  await query("INSERT INTO gi_query_submissions(name,email,message) VALUES ('Old version','old@example.com','Legacy retained')");
  assert.equal((await query("SELECT delivery_status FROM gi_query_submissions")).rows[0]!.delivery_status, "legacy");
});
