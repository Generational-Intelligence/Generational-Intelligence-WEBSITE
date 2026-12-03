-- Safe application rollback: FIRST stop the new worker and restore the baseline application.
-- Deliberately retain additive columns, rate events, and delivery audit state.
-- Old code omits the new fields; legacy defaults prevent historical submissions being re-notified.
-- No DROP statements: removing columns would lose delivery/idempotency evidence.
-- Investigate pending/retry/sending/uncertain/dead rows before any separately approved cleanup.
BEGIN;
SELECT delivery_status, count(*) FROM gi_query_submissions GROUP BY delivery_status;
COMMIT;
