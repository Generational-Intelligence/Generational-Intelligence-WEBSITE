import { ReplitConnectors } from "@replit/connectors-sdk";
import { buildEnquiryEmail } from "./enquiry";
import { claimDelivery, connection, type SqlPool } from "./enquiryStore";

export type SendMail = (raw: string) => Promise<{ status: number }>;
export const sendMail: SendMail = async raw => {
  const result = await new ReplitConnectors().proxy("google-mail", "/gmail/v1/users/me/messages/send", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
  });
  return { status: result.status };
};

export async function deliverOne(pool: SqlPool, destination: string, send: SendMail = sendMail, id?: string) {
  const c = await connection(pool);
  try {
    await c.query("SET statement_timeout = '3s'");
    const value = await claimDelivery(c, id);
    if (!value) return "empty";
    let state = "uncertain", error: string | null = "transport_uncertain";
    try {
      // Time-bound even a custom connector implementation that ignores AbortSignal.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = await Promise.race([
        send(buildEnquiryEmail(destination, value)),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("notification_timeout")), 16000); }),
      ]).finally(() => clearTimeout(timer));
      if (result.status >= 200 && result.status < 300) { state = "sent"; error = null; }
      else if (result.status === 429) {
        state = value.delivery_attempts < 5 ? "retry" : "dead";
        error = "provider_rate_limited";
      } else if ([400, 401, 403, 404].includes(result.status)) { state = "dead"; error = `provider_${result.status}`; }
      else { error = "provider_uncertain"; }
    } catch { /* Timeout/network outcome may have delivered: retain for human reconciliation. */ }
    await c.query(`UPDATE gi_query_submissions SET delivery_status=$1,delivery_error=$2,
      delivered_at=CASE WHEN $1='sent' THEN now() ELSE delivered_at END,
      next_delivery_at=now() + ($3::int * interval '1 minute'),claim_token=NULL
      WHERE id=$4 AND claim_token=$5 AND delivery_status='sending'`,
      [state, error, Math.min(60, 2 ** value.delivery_attempts), value.id, value.claim_token]);
    return state;
  } finally { await c.query("RESET statement_timeout").catch(() => {}); c.release(); }
}
