import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { buildEnquiryEmail, clientAddress, ENQUIRY_SUBJECT, keyedHash, parseEnquiry, safeAddress } from "../lib/enquiry";
import { configureApiSecurity, apiErrorHandler } from "../lib/apiSecurity";
import { createEnquiryHandler } from "../lib/enquiryHandler";
import { EnquiryError, type SqlPool } from "../lib/enquiryStore";
import { checkEnquiryReadiness } from "../lib/enquiryReadiness";

const valid = () => ({ name: "Siobhán O’Neill", email: "visitor@example.com", company: "", message: "A useful project enquiry.\nThank you.", idempotencyKey: randomUUID(), website: "" });
test("international names and multiline messages are retained", () => {
  for (const name of ["Siobhán O’Neill", "李小龍", "Nguyễn Văn A", "José O'Neill-Smith"]) {
    assert.equal(parseEnquiry({ ...valid(), name })?.name, name);
  }
});
for (const key of ["name", "email", "company"]) {
  for (const suffix of ["\r\nBcc: victim@example.com", "\n", "\u0000", "\u0085", "\u2028", "\u202e"]) {
    test(`rejects ${key} header controls ${JSON.stringify(suffix)}`, () => {
      const input = valid();
      assert.equal(parseEnquiry({ ...input, [key]: input[key as keyof typeof input] + suffix }), null);
    });
  }
}
test("bounds every untrusted field and rejects malformed objects", () => {
  for (const input of [null, [], 2, {}, { ...valid(), name: "x".repeat(121) },
    { ...valid(), email: "x".repeat(255) }, { ...valid(), company: "x".repeat(161) },
    { ...valid(), message: "x".repeat(5001) }, { ...valid(), website: "bot" },
    { ...valid(), website: 1 }, { ...valid(), idempotencyKey: "not-a-key" }]) assert.equal(parseEnquiry(input), null);
  assert.ok(parseEnquiry({ ...valid(), name: "x".repeat(120), company: "x".repeat(160), message: "x".repeat(5000) }));
});
test("honeypot rejection never masquerades as accepted", () => assert.equal(parseEnquiry({ ...valid(), website: "https://spam.invalid" }), null));
test("readiness fails closed without configuration, checks schema without visitor data or mail", async () => {
  let connections = 0;
  const queries: string[] = [];
  const pool = { connect: async () => {
    connections++;
    return { query: async (sql: string) => { queries.push(sql); return { rows: [], rowCount: 0 }; }, release() {} };
  } };
  const config = () => ({secret:"x".repeat(32),hops:0,destination:"team@example.com"});
  assert.equal((await checkEnquiryReadiness(pool, () => { throw Error("not configured"); })).ready, false);
  assert.equal(connections, 0);
  assert.deepEqual(await checkEnquiryReadiness(pool, config), {ready:true,configuration:true,schema:true});
  assert.ok(queries.filter(q=>q.startsWith("SELECT")).every(q=>q.includes("LIMIT 0")));
  assert.deepEqual(await checkEnquiryReadiness({connect:async()=>{throw Error("missing schema")}}, config),
    {ready:false,configuration:true,schema:false});
});
test("MIME subject is fixed and visitor header-like text stays encoded in body", () => {
  const value = parseEnquiry({ ...valid(), message: "Bcc: x@example.com\nSubject: spoof" })!;
  const raw = Buffer.from(buildEnquiryEmail("team@example.com", value), "base64url").toString();
  const [headers, body] = raw.split("\r\n\r\n");
  assert.ok(headers!.includes(`Subject: =?UTF-8?B?${Buffer.from(ENQUIRY_SUBJECT).toString("base64")}?=`));
  assert.ok(!headers!.includes("Bcc:"));
  assert.ok(Buffer.from(body!.replace(/\r\n/g, ""), "base64").toString().includes("Subject: spoof"));
  for (const address of ["a@example.com\r\nBcc: b@example.com", "A <a@example.com>", "a@example.com,b@example.com"]) {
    assert.throws(() => safeAddress(address));
  }
});
test("proxy chain is explicit; insufficient chains never use untrusted leftmost addresses", () => {
  assert.equal(clientAddress("127.0.0.1", "1.1.1.1, 203.0.113.7, 34.1.1.1", 2), "203.0.113.7");
  assert.equal(clientAddress("127.0.0.1", "1.1.1.1", 2), "127.0.0.1");
  assert.equal(clientAddress("127.0.0.1", "1.1.1.1", 0), "127.0.0.1");
  assert.equal(clientAddress("127.0.0.1", "invalid, 1.1.1.1", 2), "127.0.0.1");
  assert.throws(() => keyedHash("", "client", "1.1.1.1"));
  assert.match(keyedHash("x".repeat(32), "client", "1.1.1.1"), /^[a-f0-9]{64}$/);
});

test("HTTP integration: validation, CORS, security headers, body cap and persisted semantics", async () => {
  let stores = 0, deliveries = 0;
  let mode: "saved" | "duplicate" | "quota" | "unavailable" | "mailFailure" = "saved";
  const app = express();
  app.use((req, _res, next) => { req.log = { info() {}, warn() {}, error() {} } as any; next(); });
  configureApiSecurity(app);
  app.post("/api/queries", createEnquiryHandler({} as SqlPool, {
    config: () => ({ secret: "test-only-secret-not-a-real-credential".repeat(2), hops: 0, destination: "team@example.com" }),
    store: async () => {
      stores++;
      if (mode === "quota") throw new EnquiryError(429, "Too many enquiries", 900);
      if (mode === "unavailable") throw new Error("database detail must not leak");
      return { accepted: true, id: randomUUID(), created: mode !== "duplicate" };
    },
    deliver: async () => { deliveries++; if (mode === "mailFailure") throw new Error("mail error"); return "sent"; },
  }));
  app.use(apiErrorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = (data: unknown, origin = "https://www.generational-intelligence.com") => fetch(base + "/api/queries", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(data),
  });
  try {
    assert.equal((await post({})).status, 400);
    assert.equal((await post({ ...valid(), website: "bot" })).status, 400);
    assert.equal((await post(valid(), "https://evil.invalid")).status, 403);
    assert.equal(stores, 0);
    let r = await post(valid());
    assert.equal(r.status, 201);
    assert.equal(r.headers.get("access-control-allow-origin"), null);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.match(r.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.deepEqual(await r.json(), { accepted: true });
    mode = "duplicate"; assert.equal((await post(valid())).status, 200); assert.equal(deliveries, 1);
    mode = "mailFailure"; r = await post(valid()); assert.equal(r.status, 201); assert.deepEqual(await r.json(), { accepted: true });
    mode = "quota"; r = await post(valid()); assert.equal(r.status, 429); assert.equal(r.headers.get("retry-after"), "900");
    mode = "unavailable"; r = await post(valid()); assert.equal(r.status, 503); assert.ok(!(await r.text()).includes("database detail"));
    assert.equal((await post({ ...valid(), message: "x".repeat(20000) })).status, 413);
    const malformed = await fetch(base + "/api/queries", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
    assert.equal(malformed.status, 400);
    const compressed = await fetch(base + "/api/queries", {method:"POST",headers:{"Content-Type":"application/json","Content-Encoding":"gzip"},body:"not a compressed frame"});
    assert.equal(compressed.status,415);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
