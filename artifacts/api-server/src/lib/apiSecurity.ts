import express, { type ErrorRequestHandler, type Express } from "express";

export function configureApiSecurity(app: Express) {
  // Same-origin browser clients require no CORS response headers.
  app.disable("x-powered-by");
  app.use("/api", (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use("/api/queries", express.json({ limit: "16kb", inflate: false }));
}

export const apiErrorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const status = error?.type === "entity.too.large" ? 413 : error?.type === "encoding.unsupported" ? 415 : error?.type === "entity.parse.failed" ? 400 : 500;
  req.log.warn({ event: "request_rejected", status }, "Request could not be processed");
  res.status(status).json({ error: status === 413 ? "Request is too large" : status === 415 ? "Compressed request bodies are not supported" : status === 400 ? "Invalid JSON" : "Request could not be processed" });
};
