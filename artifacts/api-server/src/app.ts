import express, { type Express } from "express";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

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
// Same-origin assessment app. Do not expose uploaded financial data via permissive CORS.
app.disable("x-powered-by");
app.use(express.json({ limit: "8mb" }));

app.use("/api", router);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = typeof error === "object" && error !== null && "status" in error ? error.status : 500;
  if (status === 413 || status === 400) {
    res.status(status).json({ error: status === 413 ? "Upload exceeds the 8 MB request limit." : "Malformed JSON request." });
    return;
  }
  res.status(500).json({ error: "Unexpected server error. No source data was changed." });
});

export default app;
