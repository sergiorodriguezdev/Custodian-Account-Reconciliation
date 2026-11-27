import { Router, type IRouter } from "express";
import { AnalyzeReconciliationBody, GetReconciliationResponse } from "@workspace/api-zod";
import { reconcile } from "../reconciliation/engine";
import { sampleFiles } from "../reconciliation/sample";
import { InputError } from "../reconciliation/inputs";

const router: IRouter = Router();

router.use("/reconciliation", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});
router.get("/reconciliation", (_req, res) => {
  res.json(GetReconciliationResponse.parse(reconcile(sampleFiles, undefined, "Assessment dataset")));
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
