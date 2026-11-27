import type { ReconciliationReport } from "@workspace/api-client-react";
import { WithReport } from "@/components/with-report";
import { PageHeader } from "@/components/bits";

function Body({ r }: { r: ReconciliationReport }) {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={`${r.rules.length} rules in force`} title="Methodology">
        The rules below are returned by the reconciliation engine with this report, so what you read is what was applied.
      </PageHeader>
      <section className="rounded-md border border-card-border bg-card p-5" aria-labelledby="status-definitions">
        <h2 id="status-definitions" className="display text-xl">What each account status means</h2>
        <dl className="mt-4 space-y-4">
          {r.statusDefinitions.map(definition => <div key={definition.status}>
            <dt className="text-sm font-semibold">{definition.label} · {r.statusCounts.find(count => count.status === definition.status)?.count ?? 0}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{definition.description}</dd>
          </div>)}
        </dl>
      </section>
      <ol className="ledger-rule rise divide-y divide-border rounded-md border border-card-border bg-card">
        {r.rules.map((rule, i) => (
          <li key={i} className="grid gap-2 px-5 py-5 md:grid-cols-[4rem_16rem_1fr] md:gap-6">
            <span className="num text-sm text-primary">{String(i + 1).padStart(2, "0")}</span>
            <h2 className="display text-lg leading-snug">{rule.title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{rule.description}</p>
          </li>
        ))}
      </ol>
      <section className="rise grid gap-4 rounded-md border border-card-border bg-card p-5 text-sm md:grid-cols-3">
        <div><h3 className="font-semibold">Read-only</h3><p className="mt-1 text-muted-foreground">No write-back to CRM or custodians. Exports are generated in your browser.</p></div>
        <div><h3 className="font-semibold">Sensitive fields</h3><p className="mt-1 text-muted-foreground">Account numbers arrive masked. Tax IDs and email addresses are never displayed.</p></div>
        <div><h3 className="font-semibold">Untrusted input</h3><p className="mt-1 text-muted-foreground">File contents, including notes, render as plain text only. Exported text cells are protected against spreadsheet formulas.</p></div>
      </section>
    </div>
  );
}

export default function Methodology() {
  return <WithReport>{(r) => <Body r={r} />}</WithReport>;
}
