import { pool } from "@workspace/db";
import { checkEnquiryReadiness } from "./lib/enquiryReadiness";

try {
  const result = await checkEnquiryReadiness(pool);
  console.log(JSON.stringify({
    event: "enquiry_prerequisite_check",
    ...result,
    warning: result.ready
      ? "Prerequisites only: Gmail authorisation, delivery, retry scheduling and legal release gates still require verification."
      : "CONTACT FORM NOT LIVE READY. Resolve missing configuration/schema before release.",
  }));
  if (!result.ready) process.exitCode = 1;
} finally { await pool.end(); }
