import { fileURLToPath } from "node:url";
import { loadFiles, readSourceDirectory } from "@workspace/ingestion";
import { pool } from "@workspace/db";
import { resolve } from "node:path";
import { reconcileDatabase } from "@workspace/reconciliation";
import { runDataWorkflow, DataWorkflowError } from "./data-workflow";
import { publishReports } from "./report-output";

try {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const directory = resolve(root, process.argv[2] || "data");
  const result = await runDataWorkflow({
    load: async () => loadFiles(await readSourceDirectory(directory)),
    reconcile: batchId => reconcileDatabase(batchId),
    publish: report => publishReports(report),
  });
  // Counts and internal batch IDs only. Never print source rows or database credentials.
  console.info(JSON.stringify({
    status: "complete", ...result.imported, reportId: result.report.id,
    exceptions: result.report.exceptions.length, reportDirectory: result.outputs.runDirectory,
    latestReports: result.outputs.latestDirectory, readableReport: `${result.outputs.latestDirectory}/exceptions-summary.html`,
  }, null, 2));
} catch (error) {
  console.error(error instanceof DataWorkflowError ? error.message : "Data workflow failed. No success was recorded. Check the input directory and database setup.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
