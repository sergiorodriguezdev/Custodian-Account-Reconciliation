import type { AccountException, ReconciliationReport } from "@workspace/api-zod";

interface Explanation { title: string; why: string; action: string }
const explanations: Record<string, Explanation> = {
  advisor_mismatch: { title: "Two sources name different advisors", why: "The account may be assigned to the wrong person in one system.", action: "Ask Operations and the advisors to confirm who manages the account before updating either source." },
  unknown_rep: { title: "An account has no confirmed advisor assignment", why: "Its value counts toward the firm's total, but is not assigned to an advisor.", action: "Confirm who owns the custodian's advisor code and add the approved mapping." },
  custodian_only: { title: "An account is at a custodian but not matched in Salesforce", why: "It may be missing from Salesforce, have an incorrect account number or custodian, or fall outside the export.", action: "Compare the original records. Confirm any suggested match before changing Salesforce." },
  crm_only: { title: "An account is in Salesforce but not in the custodian files", why: "This may be a missing position, a transfer, a record error, or a closed historical account. Absence alone does not prove closure.", action: "Check whether the account should be present in this week's files. Keep closed historical records unless normal policy says otherwise." },
  invalid_balance: { title: "An account's value is missing or cannot be read", why: "The total does not include this account's unknown value, so it is incomplete by an unknown amount.", action: "Request a corrected balance from the custodian. Do not substitute zero." },
  negative_balance: { title: "An account has a negative value", why: "A loan, margin debit, or other adjustment may explain it. The negative value reduces the total.", action: "Confirm the debit with the custodian. Do not turn it into a positive balance." },
  exact_duplicate: { title: "The same account row was supplied more than once", why: "Counting both copies would overstate assets. The report counts the value only once.", action: "Confirm the repeated row is accidental and correct the source export. Both original rows remain traceable." },
  conflicting_duplicate: { title: "Repeated account records disagree", why: "There is no reliable single balance to use, so the account's value is not included.", action: "Ask the custodian for the correct record before using its value." },
  ambiguous_crm: { title: "More than one Salesforce record could be the exact match", why: "Choosing one automatically could attach the account to the wrong household.", action: "Review the duplicate Salesforce records and confirm the correct one." },
  owner_mismatch: { title: "The owner name and Salesforce household name differ", why: "This can be a legitimate family relationship or a record error. A name difference alone does not disprove the account match.", action: "Check the legal owner and household membership before changing anything." },
  status_mismatch: { title: "The account's status needs confirmation", why: "Salesforce does not mark the account Open, but the custodian still reports it. A transfer may still be processing.", action: "Confirm whether a transfer or closure has settled. Do not remove a reported balance based only on a note or status." },
  stale_balance: { title: "Some balances are older than the report's comparison date", why: "They are at least seven days old under the weekly-file rule. They are still included, but the combined total is not a same-day valuation.", action: "Obtain a current export before relying on a common-date total." },
  untrusted_instruction: { title: "A source note contains instructions aimed at software", why: "The note is not a business approval and was ignored. No issue was approved or resolved because of it.", action: "Have an authorized person inspect the original note. Continue the normal review process." },
  invalid_date: { title: "A balance has no usable valuation date", why: "An undated balance cannot be placed in the reporting period and is not included.", action: "Request the date the balance was valued." },
  future_date: { title: "A balance is dated after the report's comparison date", why: "It falls outside the selected reporting period and is not included.", action: "Confirm the date and selected reporting period before using the value." },
  invalid_identifier: { title: "An account number needs correction", why: "The account cannot be reliably matched or included in the total.", action: "Confirm the complete identifier against the custodian's original record." },
  invalid_crm_identifier: { title: "A Salesforce account number needs correction", why: "The record cannot be reliably matched to a custodian account.", action: "Confirm the full account identifier in Salesforce against authoritative records." },
  missing_household: { title: "A Salesforce account's household is missing", why: "The account's household and advisor relationship cannot be confirmed from these files.", action: "Check the household reference and whether the household export is complete." },
  missing_owner: { title: "An account owner name is missing", why: "The account's ownership information is incomplete.", action: "Ask the custodian to confirm the legal owner." },
  registration_mismatch: { title: "The account types do not agree", why: "The custodian and Salesforce describe different legal account types.", action: "Confirm the legal registration, such as individual, joint, retirement or trust, before correcting a source." },
  unknown_registration: { title: "An account type is not recognized", why: "The account's legal registration cannot be confidently categorized.", action: "Confirm the registration and add an approved label mapping rather than guessing." },
};
export const priorityLabel = (severity: AccountException["severity"]) =>
  severity === "high" ? "Review first" : severity === "medium" ? "Check next" : "For information";

export function plainExceptions(report: ReconciliationReport) {
  const accounts = new Map(report.accounts.map(account => [account.id, account]));
  const issues = report.exceptions.map(exception => {
    const account = accounts.get(exception.accountId);
    if (!account) throw new Error("An exception has no corresponding account.");
    const explanation = explanations[exception.code] ?? {
      title: "An account needs an additional check",
      why: exception.detail,
      action: exception.recommendation,
    };
    let observation = exception.detail;
    if (exception.code === "advisor_mismatch") observation = `The custodian assignment is ${account.advisor}; Salesforce lists ${account.crmAdvisor || "no advisor"}. The total currently follows the custodian assignment.`;
    if (exception.code === "unknown_rep") observation = `The custodian's advisor assignment code ${account.repCode || "(not supplied)"} has no single confirmed advisor. It is listed as Unassigned.`;
    if (exception.code === "stale_balance") observation = `This balance was valued on ${account.asOf || "an unknown date"}; this report compares files against ${report.referenceDate}.`;
    if (exception.code === "status_mismatch") observation = `Salesforce lists the status as ${account.crmStatus || "not supplied"}, while the custodian reports this account.`;
    if (exception.code === "owner_mismatch") observation = `The owner shown is ${account.owner}; the Salesforce household is ${account.household || "not supplied"}.`;
    if (exception.code === "custodian_only") observation = `No exact Salesforce record was found for this custodian and account number.${account.candidates.length ? " Possible counterparts are listed in the detailed account view, but none has been linked automatically." : ""}`;
    if (exception.code === "crm_only") observation = `Salesforce lists this account as ${account.crmStatus || "status not supplied"}, but there is no exact counterpart in the supplied custodian files.`;
    return {
      id: exception.id, accountId: account.id, code: exception.code, severity: exception.severity,
      priority: priorityLabel(exception.severity), ...explanation, observation,
      account: account.accountNumber, owner: account.owner, custodian: account.custodian, advisor: account.advisor,
      asOf: account.asOf, balanceCents: account.balanceCents, sources: account.sourceRows,
      totalEffect: account.aumIncluded
        ? "Its balance remains included once in the provisional total; this issue does not automatically remove it."
        : account.matchStatus === "crm_only"
          ? "No custodian balance was supplied. Its value is unknown, not zero, and is not included."
          : "Its balance is not included in the total. A missing or disputed value is not replaced with zero.",
    };
  });
  const rank = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => rank[a.severity] - rank[b.severity] || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const groups = [...new Set(issues.map(issue => `${issue.severity}:${issue.code}`))].map(key => {
    const items = issues.filter(issue => `${issue.severity}:${issue.code}` === key);
    const first = items[0]!;
    return { key, code: first.code, title: first.title, why: first.why, action: first.action, priority: first.priority, items };
  });
  return {
    issueCount: issues.length, affectedAccounts: new Set(issues.map(issue => issue.accountId)).size,
    reviewFirst: issues.filter(issue => issue.severity === "high").length,
    groups, issues,
  };
}

const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
function money(cents: number | null): string {
  if (cents === null) return "Not provided";
  if (!Number.isSafeInteger(cents)) throw new Error("Report money requires exact integer cents.");
  const signed = BigInt(cents);
  const value = signed < 0n ? -signed : signed;
  return `${signed < 0n ? "-" : ""}$${(value / 100n).toLocaleString("en-US")}.${String(value % 100n).padStart(2, "0")}`;
}

/** An operational checklist: text and tables only, with no scripts, charts, network calls or AI. */
export function exceptionSummaryHtml(report: ReconciliationReport): string {
  const plain = plainExceptions(report);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Account checks — plain-language summary</title>
<style>
:root{font-family:Arial,sans-serif;color:#173137;background:#f5f3ed;line-height:1.6}body{max-width:1080px;margin:0 auto;padding:36px 22px}h1,h2,h3{line-height:1.25}h1{font-size:34px}h2{margin-top:32px}small,.muted{color:#52656b}header,section{background:#fff;border:1px solid #d4dedb;border-radius:8px;padding:24px;margin:18px 0}.banner{background:#fff4d9;padding:16px;border-left:4px solid #a16a0a}.counts{font-size:19px;font-weight:bold}.priority{font-size:13px;font-weight:bold;color:#754400}article{border-top:1px solid #d4dedb;padding:18px 0;break-inside:avoid}article:last-child{padding-bottom:0}table{border-collapse:collapse;width:100%}th,td{text-align:left;border-bottom:1px solid #d4dedb;padding:10px 8px;vertical-align:top}a{color:#14535a}summary{cursor:pointer;font-weight:bold}.trace{font-size:12px;overflow-wrap:anywhere}dt{font-weight:bold}dd{margin:0 0 12px}nav a{display:inline-block;margin:4px 16px 4px 0}@media(max-width:600px){body{padding:16px 10px}header,section{padding:16px}table{font-size:13px}th,td{padding:8px 3px}}@media print{body{background:white;padding:0}section,header{border-radius:0}nav{display:none}details{display:block}}
</style></head><body>
<header><small>ACCORD · OPERATIONS REVIEW · USD</small><h1>What needs attention this week?</h1>
<p class="counts">${plain.issueCount} issues across ${plain.affectedAccounts} accounts · ${plain.reviewFirst} issues to review first</p>
<p>${plain.issueCount ? "This is a review checklist, not a finding that every account is wrong. One account can have more than one issue." : "No exceptions were detected by the current checks. This is not an independent audit or guarantee of correctness."} Nothing has been automatically corrected, approved or resolved.</p>
<p><strong>Provisional value from included balances: ${escape(money(report.summary.totalAumCents))}.</strong> This is not a certified or billable asset total.${report.summary.excludedAccounts ? ` ${report.summary.excludedAccounts} custodian account(s) are excluded; their missing or disputed values are not treated as zero.` : ""}</p>
<div class="banner"><strong>Which dates do these numbers describe?</strong><br>${escape(report.valuation.explanation)}<br>The comparison date is ${escape(report.referenceDate)}, not today's date. Salesforce update dates are not provided.</div>
<table><caption>Reported value by custodian</caption><thead><tr><th>Custodian</th><th>Included value</th><th>Balance dates</th></tr></thead><tbody>${report.custodians.map(c => `<tr><td>${escape(c.name)}</td><td>${escape(money(c.aumCents))}</td><td>${escape(c.asOfDates.join(", ") || "Not available")}</td></tr>`).join("")}</tbody></table>
<p class="muted">No sum of “affected dollars” is shown: the same account can appear under several issues, which would count its balance more than once.</p>
<nav aria-label="Report sections">${plain.groups.map((group, index) => `<a href="#group-${index}">${escape(group.title)} (${group.items.length})</a>`).join("")}</nav>
</header>
${plain.groups.map((group, index) => `<section id="group-${index}"><span class="priority">${escape(group.priority)} · ${group.items.length} issue(s)</span>
<h2>${escape(group.title)}</h2><p><strong>Why it matters:</strong> ${escape(group.why)}</p><p><strong>Next step:</strong> ${escape(group.action)}</p>
${group.items.map(issue => `<article data-exception-id="${escape(issue.id)}"><h3>${escape(issue.owner)} · ${escape(issue.custodian)} · account ${escape(issue.account)}</h3>
<p><strong>What we found:</strong> ${escape(issue.observation)}</p><p><strong>Effect on the total:</strong> ${escape(issue.totalEffect)}</p>
<p class="muted">Advisor: ${escape(issue.advisor)} · Reported balance: ${escape(money(issue.balanceCents))} · Balance date: ${escape(issue.asOf || "Not available")}</p>
<details><summary>Where to check the original information</summary><p class="trace">${issue.sources.map(source => `${escape(source.file)} — record ${source.row}`).join("<br>")}</p><p class="trace">Account reference: ${escape(issue.accountId)} · Issue reference: ${escape(issue.id)}</p></details></article>`).join("")}</section>`).join("")}
<footer class="trace"><p>Generated ${escape(report.generatedAt)} · Comparison date ${escape(report.referenceDate)}<br>Source: ${report.sourceKind === "database" ? "loaded database batch" : "temporary uploaded files"} · Batch ${escape(report.batchId || "not stored")} · Report ${escape(report.id)}</p>
<p>All ${plain.issueCount} issues are listed above, grouped by type. Account numbers are masked. Full tax identifiers, email addresses and original source notes are not included. This summary uses fixed explanations, not AI-generated advice. Refer to the detailed CSV/JSON reports for the reconciliation evidence and policy.</p></footer>
</body></html>`;
  if (new TextEncoder().encode(html).length > 5_242_880) throw new Error("The readable report exceeds 5 MiB; no issues were truncated.");
  return html;
}
