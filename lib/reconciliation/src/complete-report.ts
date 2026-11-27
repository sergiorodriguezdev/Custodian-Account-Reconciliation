import type { ReconciliationReport, StatusDefinition } from "@workspace/api-zod";
import { safeSum } from "./inputs";

export type BaseReport = Omit<ReconciliationReport,
  "sourceKind" | "batchId" | "valuation" | "custodians" | "statusDefinitions" | "statusCounts" | "sourceAccountStatuses">;

export const statusDefinitions: StatusDefinition[] = [
  { status: "matched", label: "Matched", description: "One exact normalized account-number and custodian match in Salesforce, with no detected exceptions. This is not independent legal-ownership verification." },
  { status: "matched_with_exceptions", label: "Matched with exceptions", description: "The account identity links exactly, but freshness, data quality, an unmapped rep code, or untrusted source text needs review. An identity match does not certify its balance or metadata." },
  { status: "custodian_only", label: "Only at custodian", description: "No exact Salesforce counterpart. Similar names, near account numbers, and a same-number/different-custodian candidate are suggestions only; no automatic relinking." },
  { status: "salesforce_only", label: "Only in Salesforce", description: "No exact custodian counterpart in these files. A missing position is not proof of closure; an absent balance is unknown, not zero. Closed historical records are informational." },
  { status: "conflicting", label: "Conflicting", description: "Exact-key records disagree on advisor, legal registration, lifecycle or owner/household name, or duplicate keys/snapshots are ambiguous. A name disagreement is a review signal, not proof the exact identity link is wrong. No contradiction is silently repaired." },
];

const conflictCodes = new Set([
  "advisor_mismatch", "registration_mismatch", "status_mismatch", "owner_mismatch", "ambiguous_crm", "conflicting_duplicate",
]);

export function completeReport(base: BaseReport): ReconciliationReport {
  const exceptionsByAccount = new Map(base.accounts.map(a => [a.id, base.exceptions.filter(e => e.accountId === a.id)]));
  for (const account of base.accounts) {
    const issues = exceptionsByAccount.get(account.id)!;
    account.reconciliationStatus = issues.some(issue => conflictCodes.has(issue.code)) ? "conflicting"
      : account.matchStatus === "crm_only" ? "salesforce_only"
        : account.matchStatus === "unmatched" ? "custodian_only"
          : issues.length ? "matched_with_exceptions" : "matched";
    account.statusReason = [
      account.matchReason,
      ...issues.map(issue => `${issue.title}: ${issue.detail}`),
    ].join(" ");
  }
  const included = base.accounts.filter(account => account.aumIncluded);
  const allDates = [...new Set(included.map(account => account.asOf!))].sort();
  const custodians = ["Fidelity", "Schwab"].map(name => {
    const accounts = base.accounts.filter(account => account.custodian === name && account.matchStatus !== "crm_only");
    const valued = accounts.filter(account => account.aumIncluded);
    return {
      name, accountCount: accounts.length, includedAccounts: valued.length, excludedAccounts: accounts.length - valued.length,
      aumCents: safeSum(valued.map(account => account.balanceCents!)),
      assignedAumCents: safeSum(valued.filter(a => a.advisor !== "Unassigned").map(a => a.balanceCents!)),
      unassignedAumCents: safeSum(valued.filter(a => a.advisor === "Unassigned").map(a => a.balanceCents!)),
      asOfDates: [...new Set(valued.map(account => account.asOf!))].sort(),
    };
  });
  const sourceAccountStatuses: ReconciliationReport["sourceAccountStatuses"] = [];
  for (const source of base.sources.filter(s => ["fidelity", "schwab", "financialAccounts"].includes(s.role))) {
    for (let row = 2; row <= source.rowCount + 1; row++) {
      const owners = base.accounts.filter(account => account.sourceRows.some(ref => ref.role === source.role && ref.row === row));
      // Coverage is a required invariant, never a silent fallback or an omitted row.
      if (owners.length !== 1) throw new Error(`Source-account coverage invariant failed for ${source.role} record ${row}.`);
      const account = owners[0]!;
      sourceAccountStatuses.push({
        source: source.role === "fidelity" ? "Fidelity" : source.role === "schwab" ? "Schwab" : "Salesforce",
        file: source.name, row, sourceRecordId: null, logicalAccountId: account.id,
        accountNumber: account.accountNumber, status: account.reconciliationStatus, reason: account.statusReason,
      });
    }
  }
  if (safeSum(custodians.map(c => c.aumCents)) !== base.summary.totalAumCents ||
    safeSum(base.advisors.map(a => a.aumCents)) !== base.summary.totalAumCents) {
    throw new Error("AUM cross-foot invariant failed.");
  }
  return {
    ...base, sourceKind: "upload", batchId: null,
    custodians, statusDefinitions, sourceAccountStatuses,
    statusCounts: statusDefinitions.map(definition => ({
      status: definition.status, count: base.accounts.filter(account => account.reconciliationStatus === definition.status).length,
    })),
    valuation: {
      asOf: allDates.length === 1 ? allDates[0]! : null,
      earliestDate: allDates[0] ?? null, latestDate: allDates.at(-1) ?? null, mixedDates: allDates.length > 1,
      explanation: allDates.length > 1
        ? `No single truthful combined as-of date: included balances span ${allDates[0]} to ${allDates.at(-1)}. The reference date ${base.referenceDate} is used for freshness checks, not to re-date older balances.`
        : allDates.length ? `All included balances are valued as of ${allDates[0]}.`
          : "No valid balances are included; an as-of date and complete total cannot be certified.",
    },
  };
}
