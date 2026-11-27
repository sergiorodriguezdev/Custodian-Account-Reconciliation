import type { BatchSummary } from "@workspace/ingestion";
import type { ReconciliationReport } from "@workspace/api-zod";

export type WorkflowStage = "import" | "reconciliation" | "report publication";
export class DataWorkflowError extends Error {
  constructor(readonly stage: WorkflowStage, readonly batchId: string | null) {
    super(stage === "import"
      ? "Import did not finish successfully; no new report was published. Repeating the import is safe."
      : `Data is saved in batch ${batchId}, but ${stage} failed. The previous latest report was not replaced. Retry the reconcile command with this batch ID.`);
  }
}
interface WorkflowDependencies {
  load: () => Promise<BatchSummary>;
  reconcile: (batchId: string) => Promise<ReconciliationReport>;
  publish: (report: ReconciliationReport) => Promise<{ runDirectory: string; latestDirectory: string }>;
}

/** Explicit batch handoff prevents a concurrent import from changing this run's input. */
export async function runDataWorkflow(dependencies: WorkflowDependencies) {
  let stage: WorkflowStage = "import";
  let batchId: string | null = null;
  try {
    const imported = await dependencies.load();
    batchId = imported.batchId;
    stage = "reconciliation";
    const report = await dependencies.reconcile(batchId);
    if (report.batchId !== batchId || report.sourceKind !== "database") throw new Error("Report batch did not match the committed import.");
    stage = "report publication";
    const outputs = await dependencies.publish(report);
    return { imported, report, outputs };
  } catch {
    // Do not retain or print driver/parser exceptions containing private source values.
    throw new DataWorkflowError(stage, batchId);
  }
}
