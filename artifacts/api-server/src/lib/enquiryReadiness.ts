import { enquiryConfig } from "./enquiry";
import { connection, type SqlPool } from "./enquiryStore";

// Read-only operator check, deliberately separate from the healthy startup/liveness endpoint.
// No mailbox send, visitor rows, secret values or configuration details are returned publicly.
export async function checkEnquiryReadiness(pool: SqlPool, config = enquiryConfig) {
  try { config(); } catch { return { ready: false, configuration: false, schema: null }; }
  try {
    const c = await connection(pool);
    try {
      await c.query("SET statement_timeout = '3s'");
      // Resolve every field that persistence and delivery need; do not read enquiry contents.
      await c.query(`SELECT id,idempotency_key,payload_hash,delivery_status,delivery_attempts,
        next_delivery_at,last_delivery_attempt_at,delivered_at,delivery_error,claim_token
        FROM gi_query_submissions LIMIT 0`);
      await c.query("SELECT id,client_key,created_at FROM gi_enquiry_rate_events LIMIT 0");
    } finally { await c.query("RESET statement_timeout").catch(() => {}); c.release(); }
    return { ready: true, configuration: true, schema: true };
  } catch { return { ready: false, configuration: true, schema: false }; }
}
