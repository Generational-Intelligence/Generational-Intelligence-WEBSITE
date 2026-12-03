import type { RequestHandler } from "express";
import { clientAddress, enquiryConfig, keyedHash, parseEnquiry, type Enquiry } from "./enquiry";
import { deliverOne } from "./enquiryDelivery";
import { EnquiryError, storeEnquiry, type SqlPool } from "./enquiryStore";

interface Dependencies {
  config: typeof enquiryConfig;
  store: (pool: SqlPool, value: Enquiry, clientKey: string, secret: string) => ReturnType<typeof storeEnquiry>;
  deliver: typeof deliverOne;
}
export function createEnquiryHandler(pool: SqlPool, overrides: Partial<Dependencies> = {}): RequestHandler {
  const deps = { config: enquiryConfig, store: storeEnquiry, deliver: deliverOne, ...overrides };
  return async (req, res) => {
    const origin = req.get("origin");
    const developmentOrigin = process.env.NODE_ENV !== "production" && origin &&
      (() => { try { return new URL(origin).host === req.get("host"); } catch { return false; } })();
    if (origin && origin !== "https://www.generational-intelligence.com" && !developmentOrigin) {
      res.status(403).json({ error: "This origin is not permitted." }); return;
    }
    const value = parseEnquiry(req.body);
    if (!value) { res.status(400).json({ error: "Please check the form and try again" }); return; }
    try {
      const { secret, hops, destination } = deps.config();
      const address = clientAddress(req.socket.remoteAddress, req.get("x-forwarded-for"), hops);
      const receipt = await deps.store(pool, value, keyedHash(secret, "client", address), secret);
      // Persistence defines acceptance. Notification failure must never imply the saved enquiry was lost.
      if (receipt.created) {
        try {
          const state = await deps.deliver(pool, destination, undefined, receipt.id);
          req.log.info({ event: "enquiry_notification", state }, "Enquiry notification attempt finished");
        } catch {
          req.log.warn({ event: "enquiry_notification_deferred" }, "Saved enquiry awaits notification reconciliation");
        }
      }
      res.status(receipt.created ? 201 : 200).json({ accepted: true });
    } catch (error) {
      if (error instanceof EnquiryError) {
        if (error.retryAfter) res.setHeader("Retry-After", error.retryAfter);
        res.status(error.status).json({ error: error.message }); return;
      }
      req.log.error({ event: "enquiry_unavailable" }, "Enquiry acceptance unavailable");
      res.status(503).json({ error: "Enquiries are temporarily unavailable. Your message has not been confirmed; please retry with the same form." });
    }
  };
}
