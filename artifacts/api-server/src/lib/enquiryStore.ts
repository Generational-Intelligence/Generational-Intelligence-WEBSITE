import { randomUUID } from "node:crypto";
import { keyedHash, type Enquiry } from "./enquiry";

// Structural SQL interface permits real PostgreSQL integration tests without using application data.
export interface Connection {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, any>[]; rowCount: number | null }>;
  release(): void;
}
export interface SqlPool { connect(): Promise<Connection> }
export type Receipt = { accepted: true; id: string; created: boolean };
export class EnquiryError extends Error {
  constructor(public status: number, message: string, public retryAfter?: number) { super(message); }
}
export const LIMITS = { short: 5, daily: 20, site: 300 };

export async function connection(pool: SqlPool): Promise<Connection> {
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      pool.connect().then(c => { if (expired) { c.release(); throw new Error("connection_expired"); } return c; }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => { expired = true; reject(new Error("connection_timeout")); }, 3000); }),
    ]);
  } finally { clearTimeout(timer); }
}

export async function storeEnquiry(pool: SqlPool, value: Enquiry, clientKey: string, secret: string): Promise<Receipt> {
  const c = await connection(pool);
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL statement_timeout = '3s'");
    await c.query("SET LOCAL lock_timeout = '2s'");
    // A single low-volume site lock makes the count/check/insert atomic across replicas.
    await c.query("SELECT pg_advisory_xact_lock(797252, 1)");
    const fingerprint = keyedHash(secret, "payload", JSON.stringify([value.name, value.email, value.company, value.message]));
    const existing = await c.query("SELECT id, payload_hash FROM gi_query_submissions WHERE idempotency_key = $1", [value.idempotencyKey]);
    if (existing.rows[0]) {
      if (existing.rows[0].payload_hash !== fingerprint) throw new EnquiryError(409, "This submission key was already used. Reload before sending a different enquiry.");
      await c.query("COMMIT");
      return { accepted: true, id: existing.rows[0].id, created: false };
    }
    const { rows } = await c.query(`SELECT
      count(*) FILTER (WHERE client_key = $1 AND created_at > now() - interval '15 minutes')::int AS short,
      count(*) FILTER (WHERE client_key = $1)::int AS daily,
      count(*)::int AS site
      FROM gi_enquiry_rate_events WHERE created_at > now() - interval '24 hours'`, [clientKey]);
    const counts = rows[0]!;
    if (counts.short >= LIMITS.short || counts.daily >= LIMITS.daily || counts.site >= LIMITS.site) {
      throw new EnquiryError(429, "Too many enquiries. Please try again later.", counts.short >= LIMITS.short ? 900 : 86400);
    }
    await c.query("INSERT INTO gi_enquiry_rate_events (client_key) VALUES ($1)", [clientKey]);
    const inserted = await c.query(`INSERT INTO gi_query_submissions
      (name,email,company,message,idempotency_key,payload_hash,delivery_status,next_delivery_at)
      VALUES ($1,$2,$3,$4,$5,$6,'pending',now()) RETURNING id`,
      [value.name, value.email, value.company, value.message, value.idempotencyKey, fingerprint]);
    await c.query("COMMIT");
    return { accepted: true, id: inserted.rows[0]!.id, created: true };
  } catch (error) { await c.query("ROLLBACK").catch(() => {}); throw error; }
  finally { c.release(); }
}

export interface ClaimedEnquiry extends Enquiry { id: string; delivery_attempts: number; claim_token: string }
export async function claimDelivery(c: Connection, id?: string): Promise<ClaimedEnquiry | null> {
  // An expired sending lease is ambiguous: do not resend something Gmail may have accepted.
  await c.query(`UPDATE gi_query_submissions SET delivery_status='uncertain', delivery_error='lease_expired',
    claim_token=NULL WHERE delivery_status='sending' AND last_delivery_attempt_at < now() - interval '2 minutes'`);
  const token = randomUUID();
  const { rows } = await c.query(`WITH candidate AS (
    SELECT id FROM gi_query_submissions WHERE delivery_status IN ('pending','retry')
      AND delivery_attempts < 5 AND next_delivery_at <= now() AND ($1::uuid IS NULL OR id=$1::uuid)
    ORDER BY next_delivery_at LIMIT 1 FOR UPDATE SKIP LOCKED)
    UPDATE gi_query_submissions q SET delivery_status='sending',delivery_attempts=q.delivery_attempts+1,
      last_delivery_attempt_at=now(),claim_token=$2 FROM candidate WHERE q.id=candidate.id
    RETURNING q.*`, [id ?? null, token]);
  const row = rows[0];
  return row ? { ...row, idempotencyKey: row.idempotency_key } as ClaimedEnquiry : null;
}
