import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { SubmitQueryBody } from "@workspace/api-zod";

// Adapted from the reviewed C1/Phase 2 branches; visitor values never enter Subject.
export const ENQUIRY_SUBJECT = "New Generational Intelligence website enquiry";
const singleLineForbidden = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const messageForbidden = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const addressForbidden = /[\s,;:<>"()[\]\\]/u;

export interface Enquiry {
  name: string;
  email: string;
  company: string | null;
  message: string;
  idempotencyKey: string;
}

export function parseEnquiry(body: unknown): Enquiry | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const input = body as Record<string, unknown>;
  // Check before trimming, so trailing CR/LF cannot be normalised away.
  for (const key of ["name", "email", "company"]) {
    if (typeof input[key] === "string" && singleLineForbidden.test(input[key])) return null;
  }
  if (typeof input.message !== "string" || messageForbidden.test(input.message)) return null;
  if (input.website !== undefined && (typeof input.website !== "string" || input.website !== "")) return null;
  const trim = (v: unknown) => typeof v === "string" ? v.trim().normalize("NFC") : v;
  const parsed = SubmitQueryBody.safeParse({
    ...input,
    name: trim(input.name), email: trim(input.email),
    company: input.company === undefined ? undefined : trim(input.company),
    message: trim(input.message.replace(/\r\n?/g, "\n")),
  });
  if (!parsed.success || addressForbidden.test(parsed.data.email)) return null;
  try { safeAddress(parsed.data.email); } catch { return null; }
  return { ...parsed.data, company: parsed.data.company || null, idempotencyKey: parsed.data.idempotencyKey.toLowerCase() };
}

export function safeAddress(value: string): string {
  // A bare, bounded ASCII mailbox only; no display names, lists or control characters.
  if (value.length > 254 || singleLineForbidden.test(value) || addressForbidden.test(value) ||
      !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value)) {
    throw new Error("unsafe_mailbox");
  }
  return value;
}

export function buildEnquiryEmail(destination: string, value: Enquiry): string {
  const body = [`Name: ${value.name}`, `Email: ${value.email}`, `Company: ${value.company || "Not provided"}`, "", value.message].join("\n");
  const encoded = Buffer.from(body).toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
  return Buffer.from([
    `To: ${safeAddress(destination)}`,
    `Reply-To: ${safeAddress(value.email)}`,
    `Subject: =?UTF-8?B?${Buffer.from(ENQUIRY_SUBJECT).toString("base64")}?=`,
    "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64", "", encoded, "",
  ].join("\r\n")).toString("base64url");
}

export function keyedHash(secret: string, purpose: string, value: string): string {
  if (secret.length < 32) throw new Error("enquiry_secret_not_configured");
  return createHmac("sha256", secret).update(`${purpose}:${value}`).digest("hex");
}

export function clientAddress(socket: string | undefined, forwarded: string | undefined, hops: number): string {
  const fallback = socket && isIP(socket) ? socket : "unknown";
  if (hops === 0) return fallback;
  const entries = (forwarded ?? "").split(",").map(v => v.trim());
  // Never fall back to an attacker-controlled leftmost value on a short chain.
  if (entries.length < hops || entries.some(v => !isIP(v))) return fallback;
  return entries[entries.length - hops]!;
}

export function enquiryConfig() {
  const secret = process.env.ENQUIRY_ABUSE_SECRET ?? "";
  const hops = Number(process.env.ENQUIRY_TRUSTED_PROXY_HOPS);
  const destination = safeAddress(process.env.QUERY_DESTINATION_EMAIL ?? "");
  if (secret.length < 32 || process.env.ENQUIRY_TRUSTED_PROXY_HOPS === undefined ||
      !Number.isInteger(hops) || hops < 0 || hops > 5) throw new Error("enquiry_configuration_required");
  return { secret, hops, destination };
}
