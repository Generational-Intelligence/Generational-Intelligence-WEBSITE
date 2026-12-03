import { pool } from "@workspace/db";
import { enquiryConfig } from "./lib/enquiry";
import { deliverOne } from "./lib/enquiryDelivery";
import { connection } from "./lib/enquiryStore";
import { logger } from "./lib/logger";

// Explicit one-shot entry point for an independently scheduled job, never traffic-triggered retries.
async function run() {
  const { destination } = enquiryConfig();
  const deadline = Date.now() + 60000;
  let processed = 0;
  while (processed < 10 && Date.now() < deadline) {
    const state = await deliverOne(pool, destination);
    if (state === "empty") break;
    processed++;
    logger.info({ event: "enquiry_notification", state }, "Enquiry notification attempt finished");
  }
  const c = await connection(pool);
  try {
    await c.query("DELETE FROM gi_enquiry_rate_events WHERE created_at < now() - interval '48 hours'");
    const { rows } = await c.query("SELECT count(*)::int AS count FROM gi_query_submissions WHERE delivery_status IN ('dead','uncertain')");
    if (rows[0]?.count) logger.warn({ event: "enquiry_attention_required", count: rows[0].count }, "Enquiry notifications require review");
  } finally { c.release(); }
  logger.info({ event: "enquiry_worker_completed", processed }, "Bounded enquiry worker finished");
}

run().catch(() => {
  logger.error({ event: "enquiry_worker_failed" }, "Enquiry worker failed; inspect configuration and database availability");
  process.exitCode = 1;
}).finally(() => pool.end());
