import express, { type Express } from "express";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { configureApiSecurity, apiErrorHandler } from "./lib/apiSecurity";
import {
  STUDIO_API_PREFIX,
  blockStudioInProduction,
} from "./lib/studioAvailability";

const app: Express = express();
const isProduction = process.env.NODE_ENV === "production";

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
configureApiSecurity(app);
app.use(express.json({ limit: "100kb", inflate: false }));
app.use(express.urlencoded({ extended: true, limit: "100kb", parameterLimit: 1000, inflate: false }));

if (isProduction) {
  // Published deployments must never route or expose any Studio endpoint.
  app.use(STUDIO_API_PREFIX, blockStudioInProduction);
}

app.use("/api", router);

app.use(apiErrorHandler);

export default app;
