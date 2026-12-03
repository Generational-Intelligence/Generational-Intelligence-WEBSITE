-- REVIEW ONLY: not wired to startup/build. Apply only to an explicitly selected database.
BEGIN;
ALTER TABLE gi_query_submissions
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS payload_hash text,
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS delivery_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_delivery_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_delivery_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_error text,
  ADD COLUMN IF NOT EXISTS claim_token uuid;
CREATE UNIQUE INDEX IF NOT EXISTS gi_query_submissions_idempotency_key_unique ON gi_query_submissions(idempotency_key);
CREATE INDEX IF NOT EXISTS gi_query_delivery_due_idx ON gi_query_submissions(delivery_status,next_delivery_at);
CREATE TABLE IF NOT EXISTS gi_enquiry_rate_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gi_enquiry_rate_client_created_idx ON gi_enquiry_rate_events(client_key,created_at);
CREATE INDEX IF NOT EXISTS gi_enquiry_rate_created_idx ON gi_enquiry_rate_events(created_at);
COMMIT;
