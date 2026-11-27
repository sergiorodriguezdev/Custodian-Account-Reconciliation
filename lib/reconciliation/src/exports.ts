import type { ReconciliationReport } from "@workspace/api-zod";

type NumericCell = { numeric: string };
type Cell = string | number | boolean | null | NumericCell;
const usd = (cents: number | null): NumericCell | null => {
  if (cents === null) return null;
  if (!Number.isSafeInteger(cents)) throw new Error("CSV amounts require exact integer cents.");
  const signed = BigInt(cents);
  const absolute = signed < 0n ? -signed : signed;
  return { numeric: `${signed < 0n ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}` };
};

/** Only explicitly typed numeric literals bypass formula protection. */
function cell(value: Cell): string {
  if (value === null) return "";
  if (typeof value === "object") {
    if (!/^-?\d+(?:\.\d+)?$/.test(value.numeric)) throw new Error("Invalid numeric CSV literal.");
    return value.numeric;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const protectedText = /^[\u0000-\u0020]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(protectedText) ? `"${protectedText.replace(/"/g, '""')}"` : protectedText;
}
const csv = (rows: Cell[][]) => `${rows.map(row => row.map(cell).join(",")).join("\r\n")}\r\n`;
const trace = (report: ReconciliationReport): Cell[] => [report.id, report.batchId, report.referenceDate];
const traceHeaders = ["Report ID", "Database batch ID", "Reference date (not a combined valuation date)"];

export function accountsCsv(report: ReconciliationReport): string {
  return csv([[
    ...traceHeaders, "Logical account ID", "Account (masked)", "Custodian", "Owner", "Status", "Status reason",
    "Identity match", "Advisor", "CRM advisor", "CRM ID", "CRM status", "Balance USD", "Balance cents", "Valuation date",
    "AUM included", "Exclusion reason", "Exception codes", "Source rows",
  ], ...report.accounts.map((account): Cell[] => [
    ...trace(report), account.id, account.accountNumber, account.custodian, account.owner, account.reconciliationStatus,
    account.statusReason, account.matchStatus, account.advisor, account.crmAdvisor, account.crmId, account.crmStatus,
    usd(account.balanceCents), account.balanceCents, account.asOf, account.aumIncluded, account.exclusionReason,
    report.exceptions.filter(e => e.accountId === account.id).map(e => e.code).join("; "),
    account.sourceRows.map(ref => `${ref.role}:${ref.file}:record ${ref.row}`).join("; "),
  ])]);
}

export function exceptionsCsv(report: ReconciliationReport): string {
  const accounts = new Map(report.accounts.map(account => [account.id, account]));
  return csv([[
    ...traceHeaders, "Exception ID", "Logical account ID", "Account (masked)", "Custodian", "Reconciliation status",
    "Severity", "Code", "Category", "Title", "Reason", "Recommended action", "Valuation date", "AUM included", "Source rows",
  ], ...report.exceptions.map((exception): Cell[] => {
    const account = accounts.get(exception.accountId)!;
    return [
      ...trace(report), exception.id, exception.accountId, account.accountNumber, account.custodian, account.reconciliationStatus,
      exception.severity, exception.code, exception.category, exception.title, exception.detail, exception.recommendation,
      account.asOf, account.aumIncluded, account.sourceRows.map(ref => `${ref.role}:${ref.file}:record ${ref.row}`).join("; "),
    ];
  })]);
}

export function aumCsv(report: ReconciliationReport): string {
  return csv([[
    ...traceHeaders, "Group type", "Name", "AUM USD", "AUM cents", "Fidelity USD", "Schwab USD", "Assigned USD", "Unassigned USD",
    "Unique custodian accounts", "Included accounts", "Excluded accounts", "Actual valuation dates", "Combined valuation note",
  ], ...report.advisors.map((advisor): Cell[] => [
    ...trace(report), "Advisor", advisor.name, usd(advisor.aumCents), advisor.aumCents, usd(advisor.fidelityCents), usd(advisor.schwabCents),
    advisor.name === "Unassigned" ? usd(0) : usd(advisor.aumCents), advisor.name === "Unassigned" ? usd(advisor.aumCents) : usd(0),
    advisor.accountCount, advisor.accountCount - advisor.excludedAccounts, advisor.excludedAccounts,
    advisor.asOfDates.join("; "), report.valuation.explanation,
  ]), ...report.custodians.map((custodian): Cell[] => [
    ...trace(report), "Custodian", custodian.name, usd(custodian.aumCents), custodian.aumCents,
    custodian.name === "Fidelity" ? usd(custodian.aumCents) : usd(0), custodian.name === "Schwab" ? usd(custodian.aumCents) : usd(0),
    usd(custodian.assignedAumCents), usd(custodian.unassignedAumCents), custodian.accountCount,
    custodian.includedAccounts, custodian.excludedAccounts, custodian.asOfDates.join("; "), report.valuation.explanation,
  ]), [
    ...trace(report), "Total (do not sum group types)", "All unique custodian accounts", usd(report.summary.totalAumCents),
    report.summary.totalAumCents, usd(report.custodians.find(c => c.name === "Fidelity")!.aumCents),
    usd(report.custodians.find(c => c.name === "Schwab")!.aumCents), usd(report.summary.assignedAumCents), usd(report.summary.unassignedAumCents),
    report.summary.uniqueAccounts, report.summary.uniqueAccounts - report.summary.excludedAccounts,
    report.summary.excludedAccounts, report.valuation.asOf ?? "Mixed dates — see custodian rows", report.valuation.explanation,
  ]]);
}

export function sourceCoverageCsv(report: ReconciliationReport): string {
  return csv([[
    ...traceHeaders, "Source", "File", "CSV record position (header = 1)", "Raw record ID", "Logical account ID",
    "Account (masked)", "Status", "Reason",
  ], ...report.sourceAccountStatuses.map((row): Cell[] => [
    ...trace(report), row.source, row.file, row.row, row.sourceRecordId, row.logicalAccountId, row.accountNumber, row.status, row.reason,
  ])]);
}
