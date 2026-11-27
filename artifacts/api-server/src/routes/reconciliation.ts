import { Router, type IRouter } from "express";
import { AnalyzeReconciliationBody, GetReconciliationResponse } from "@workspace/api-zod";
import { reconcile } from "../reconciliation/engine";
import { InputError } from "../reconciliation/inputs";
import { reconcileDatabase, MissingBatchError } from "@workspace/reconciliation";

const router: IRouter = Router();

router.use("/reconciliation", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});
router.get("/reconciliation", async (req, res): Promise<void> => {
  try {
    res.json(GetReconciliationResponse.parse(await reconcileDatabase()));
  } catch (error) {
    if (error instanceof MissingBatchError) {
      res.status(503).json({ error: error.message });
      return;
    }
    req.log.error("Database reconciliation failed; no source values were logged");
    res.status(500).json({ error: "Unable to reconcile the imported database batch. No stored records were changed." });
  }
});
router.post("/reconciliation", (req, res) => {
  const body = AnalyzeReconciliationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Provide all five CSV files with a valid role, name and content (maximum 1.5 MB each)." });
    return;
  }
  try {
    const report = reconcile(body.data.files, body.data.referenceDate);
    res.json(GetReconciliationResponse.parse(report));
  } catch (error) {
    if (error instanceof InputError) {
      res.status(400).json({ error: error.message });
      return;
    }
    // Do not serialize CSV data or parser exceptions into logs or responses.
    req.log.error("Reconciliation failed unexpectedly");
    res.status(500).json({ error: "Unable to produce a validated report. No source data was changed." });
  }
});

export default router;
