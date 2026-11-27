import { Link } from "wouter";
import type { ReconciliationReport } from "@workspace/api-client-react";
import { plainExceptions } from "@workspace/reconciliation/plain-language";

export function PlainExceptions({ report }: { report: ReconciliationReport }) {
  const summary = plainExceptions(report);
  return <section className="space-y-5" aria-label="Plain-language exception report">
    <div className="rounded-md border border-border bg-card p-5">
      <h2 className="display text-2xl">What needs attention?</h2>
      <p className="mt-2 text-sm"><strong>{summary.issueCount} issues</strong> across <strong>{summary.affectedAccounts} accounts</strong>. <strong>{summary.reviewFirst} issues</strong> should be reviewed first.</p>
      <p className="mt-2 text-sm text-muted-foreground">One account can have several issues. Nothing has been automatically corrected, approved or resolved. Repeated issues are grouped below; expand a group to see every affected account.</p>
      <p className="mt-3 border-l-2 border-primary pl-3 text-sm">{report.valuation.explanation}</p>
      <p className="mt-2 text-xs text-muted-foreground">The comparison date is {report.referenceDate}, not today's date. The report does not establish when Salesforce was last updated.</p>
    </div>
    {summary.issueCount === 0 && <p className="rounded-md border border-border p-5">No exceptions were detected by these checks. This is not an independent audit or guarantee of correctness.</p>}
    {summary.groups.map((group, index) => <details key={group.key} open={index === 0} className="rounded-md border border-border bg-card p-5">
      <summary className="cursor-pointer text-sm font-semibold">
        <span className="mr-2 text-primary">{group.priority}</span>{group.title} · {group.items.length} issue(s)
      </summary>
      <p className="mt-3 text-sm"><strong>Why it matters:</strong> {group.why}</p>
      <p className="mt-2 text-sm"><strong>Next step:</strong> {group.action}</p>
      <ul className="mt-4 divide-y divide-border">{group.items.map(issue => <li key={issue.id} className="space-y-2 py-4 text-sm">
        <h3 className="font-semibold">{issue.owner} · {issue.custodian} · {issue.account}</h3>
        <p><strong>What we found:</strong> {issue.observation}</p>
        <p className="text-muted-foreground"><strong>Effect on the total:</strong> {issue.totalEffect}</p>
        <p className="text-xs text-muted-foreground">Advisor: {issue.advisor} · Balance date: {issue.asOf || "Not provided"}</p>
        <Link href={`/accounts?account=${encodeURIComponent(issue.accountId)}`} className="inline-block text-primary underline underline-offset-2">View the account and original source references</Link>
      </li>)}</ul>
    </details>)}
  </section>;
}
