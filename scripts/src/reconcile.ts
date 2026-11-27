import { pool } from "@workspace/db";
import { reconcileDatabase } from "@workspace/reconciliation";
import { publishReports } from "./report-output";

try {
  const report = await reconcileDatabase(process.argv[2], process.argv[3]);
  const outputs = await publishReports(report);
  console.info(JSON.stringify({
    status: "complete", batchId: report.batchId, reportId: report.id,
    referenceDate: report.referenceDate, valuation: report.valuation,
    sourceAccountRows: report.sourceAccountStatuses.length, logicalAccounts: report.accounts.length,
    statusCounts: report.statusCounts, totalAumCents: report.summary.totalAumCents,
    exceptions: report.exceptions.length, highPriority: report.summary.highPriority, ...outputs,
  }, null, 2));
} catch {
  console.error("Report generation failed. Existing database records and the previous latest report were not changed. Check the batch/reference date, then retry.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
