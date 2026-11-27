import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pool } from "@workspace/db";
import { reconcileDatabase } from "@workspace/reconciliation";
import { accountsCsv, aumCsv, exceptionsCsv, sourceCoverageCsv } from "@workspace/reconciliation/exports";

try {
  // Optional batch UUID and ISO reference date; neither is used as a file path.
  const report = await reconcileDatabase(process.argv[2], process.argv[3]);
  const output = resolve(import.meta.dirname, "../../generated-artifacts/reconciliation");
  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(resolve(output, "accounts.csv"), accountsCsv(report)),
    writeFile(resolve(output, "exceptions.csv"), exceptionsCsv(report)),
    writeFile(resolve(output, "aum.csv"), aumCsv(report)),
    writeFile(resolve(output, "source-coverage.csv"), sourceCoverageCsv(report)),
    writeFile(resolve(output, "report.json"), `${JSON.stringify(report, null, 2)}\n`),
    writeFile(resolve(output, "methodology.md"), [
      "# Reconciliation policy and source batch", "",
      `Database batch: ${report.batchId}`, `Report: ${report.id}`, `Reference date: ${report.referenceDate}`,
      "", report.valuation.explanation, "",
      "Amounts are USD. Each group type in aum.csv is an alternative rollup: do not add advisor, custodian, and total rows together.",
      "accounts.csv has one row per logical account. source-coverage.csv has one row per original source account row, including duplicates.",
      "Empty balances are unknown, never zero. All account identifiers are masked. Exceptions are issues, not distinct accounts.",
      "", "## Status definitions", "",
      ...report.statusDefinitions.map(definition => `- **${definition.label}**: ${definition.description}`),
      "", "## Judgment calls and reasons", "",
      ...report.rules.map(rule => `### ${rule.title}\n\n${rule.description}\n`),
    ].join("\n")),
  ]);
  console.log(JSON.stringify({
    batchId: report.batchId, referenceDate: report.referenceDate, valuation: report.valuation,
    sourceAccountRows: report.sourceAccountStatuses.length, logicalAccounts: report.accounts.length,
    statusCounts: report.statusCounts, totalAumCents: report.summary.totalAumCents,
    exceptions: report.exceptions.length, highPriority: report.summary.highPriority,
    output: "generated-artifacts/reconciliation",
  }, null, 2));
} catch {
  // A driver/parser exception can contain source values or connection details.
  console.error("Reconciliation failed. Check the database batch and optional batch/reference-date arguments. No database records were changed.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
