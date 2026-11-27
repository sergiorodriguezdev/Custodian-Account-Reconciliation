import { createHash, randomUUID } from "node:crypto";
import { mkdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import type { ReconciliationReport } from "@workspace/api-zod";
import { accountsCsv, aumCsv, exceptionsCsv, sourceCoverageCsv } from "@workspace/reconciliation/exports";
import { exceptionSummaryHtml } from "@workspace/reconciliation/plain-language";

export function reportFiles(report: ReconciliationReport): Record<string, string> {
  return {
    "accounts.csv": accountsCsv(report),
    "exceptions.csv": exceptionsCsv(report),
    "aum.csv": aumCsv(report),
    "source-coverage.csv": sourceCoverageCsv(report),
    "report.json": `${JSON.stringify(report, null, 2)}\n`,
    "exceptions-summary.html": exceptionSummaryHtml(report),
    "methodology.md": [
      "# Reconciliation policy and source batch", "",
      `Database batch: ${report.batchId}`, `Report: ${report.id}`, `Comparison date: ${report.referenceDate}`,
      "", report.valuation.explanation, "",
      "Start with exceptions-summary.html for a plain-language checklist. Every issue is included; nothing is automatically approved.",
      "Amounts are USD. Advisor, custodian and total rows in aum.csv are alternative rollups: do not add the group types together.",
      "accounts.csv has one row per logical account. source-coverage.csv has one row per original source account row, including duplicates.",
      "Empty balances are unknown, never zero. Account numbers are masked. Exceptions are issues, not distinct accounts.",
      "", "## Status definitions", "",
      ...report.statusDefinitions.map(definition => `- **${definition.label}**: ${definition.description}`),
      "", "## Judgment calls and reasons", "",
      ...report.rules.map(rule => `### ${rule.title}\n\n${rule.description}\n`),
    ].join("\n"),
  };
}

/**
 * Publish a complete immutable run, then switch one symlink atomically.
 * No partial run replaces latest. Failed publication never deletes prior runs.
 */
export async function publishReports(
  report: ReconciliationReport,
  output = resolve(import.meta.dirname, "../../generated-artifacts/reconciliation"),
) {
  if (!report.batchId || !/^[a-f0-9-]{36}$/i.test(report.batchId) || !/^[a-f0-9]{16}$/i.test(report.id)) {
    throw new Error("Only identified database reports can be published by this workflow.");
  }
  const contents = reportFiles(report); // Build/validate everything before touching latest.
  const runId = randomUUID();
  const staging = resolve(output, `.pending-${runId}`);
  const runDirectory = resolve(output, "runs", report.batchId, report.id, runId);
  const temporaryLink = resolve(output, `.latest-${runId}`);
  const latestDirectory = resolve(output, "latest");
  try {
    await mkdir(staging, { recursive: true });
    await Promise.all(Object.entries(contents).map(([name, content]) =>
      writeFile(resolve(staging, name), content, { encoding: "utf8", flag: "wx" })));
    const manifest = {
      status: "complete", runId, batchId: report.batchId, reportId: report.id,
      generatedAt: report.generatedAt, referenceDate: report.referenceDate,
      counts: { sourceAccountRows: report.sourceAccountStatuses.length, logicalAccounts: report.accounts.length, exceptions: report.exceptions.length },
      files: Object.entries(contents).map(([name, content]) => ({
        name, bytes: Buffer.byteLength(content), sha256: createHash("sha256").update(content).digest("hex"),
      })),
    };
    await writeFile(resolve(staging, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    await mkdir(resolve(output, "runs", report.batchId, report.id), { recursive: true });
    await rename(staging, runDirectory);
    await symlink(relative(output, runDirectory), temporaryLink, "dir");
    await rename(temporaryLink, latestDirectory);
    return { runDirectory, latestDirectory };
  } finally {
    // These two unpredictable, private staging paths belong only to this attempt.
    await rm(staging, { recursive: true, force: true });
    await rm(temporaryLink, { force: true });
  }
}
