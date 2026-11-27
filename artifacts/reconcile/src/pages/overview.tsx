import { Link } from "wouter";
import { ArrowRight, AlertTriangle } from "lucide-react";
import type { ReconciliationReport } from "@workspace/api-client-react";
import { WithReport } from "@/components/with-report";
import { PageHeader, Stat, Section, SeverityPill, th, td } from "@/components/bits";
import { CATEGORY_LABEL, fmtDate, fmtInt, fmtPct, fmtUsd, fmtUsdShort, SEVERITY_RANK } from "@/lib/report";

function Body({ r }: { r: ReconciliationReport }) {
  const s = r.summary;
  const acc = new Map(r.accounts.map((a) => [a.id, a]));
  const top = [...r.exceptions].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]).slice(0, 7);
  const custodianAccounts = r.accounts.filter((a) => a.matchStatus !== "crm_only").length || 1;
  const comp = [
    { k: "Clean", n: s.cleanAccounts, c: "bg-[hsl(150_35%_38%)]" },
    { k: "Matched, with exceptions", n: Math.max(0, s.matchedAccounts - s.cleanAccounts), c: "bg-[hsl(38_82%_52%)]" },
    { k: "Unmatched / ambiguous", n: s.unmatchedCustodian, c: "bg-destructive" },
  ];
  const compTotal = comp.reduce((t, x) => t + x.n, 0) || custodianAccounts;
  const byCat = Object.entries(r.exceptions.reduce<Record<string, number>>((m, e) => ((m[e.category] = (m[e.category] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...byCat.map((x) => x[1]));
  const assignedPct = s.totalAumCents ? (s.assignedAumCents / s.totalAumCents) * 100 : 0;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={`Week ending ${fmtDate(r.referenceDate)}`} title="Weekly reconciliation">
        Custodian positions from Fidelity and Schwab, matched against the CRM by exact normalized account number and custodian. Every figure below links back to a source row.
      </PageHeader>
      <Section title="Every account has a status" note={`${r.sourceAccountStatuses.length} source account rows · ${r.accounts.length} logical accounts`}>
        <div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-5">
          {r.statusDefinitions.map(definition => (
            <Link key={definition.status} href={`/accounts?status=${definition.status}`} title={definition.description} className="bg-card p-4 hover:bg-secondary/50">
              <p className="text-xs text-muted-foreground">{definition.label}</p>
              <p className="num mt-1 text-2xl">{r.statusCounts.find(count => count.status === definition.status)?.count ?? 0}</p>
            </Link>
          ))}
        </div>
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">Identity matches can still have conflicting fields or other exceptions. Status definitions and judgment calls are explained in Methodology.</p>
      </Section>

      {r.warnings.length > 0 && (
        <div role="alert" className="rise space-y-1.5 rounded-md border border-[hsl(38_82%_52%/0.45)] bg-accent px-4 py-3 text-sm text-accent-foreground">
          {r.warnings.map((w, i) => (
            <p key={i} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{w}</span></p>
          ))}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <div className="rise rounded-md border border-card-border bg-card p-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Provisional AUM · custodian-reported net</p>
          <p className="num mt-2 text-4xl font-medium md:text-5xl" data-testid="text-total-aum">{fmtUsd(s.totalAumCents)}</p>
          <div className="mt-5 flex h-2.5 overflow-hidden rounded-sm bg-muted" aria-hidden>
            <div className="grow bg-primary" style={{ width: `${assignedPct}%` }} />
            <div className="grow bg-[hsl(38_82%_52%)]" style={{ width: `${100 - assignedPct}%`, animationDelay: "120ms" }} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="h-2 w-2 rounded-sm bg-primary" />Attributed to advisor</dt><dd className="num mt-0.5">{fmtUsd(s.assignedAumCents)}</dd></div>
            <div><dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="h-2 w-2 rounded-sm bg-[hsl(38_82%_52%)]" />Unassigned rep code</dt><dd className="num mt-0.5">{fmtUsd(s.unassignedAumCents)}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">{fmtInt(s.excludedAccounts)} accounts excluded from AUM; {fmtInt(s.duplicateRows)} duplicate source rows counted once. {s.mixedDates && "Custodian balances carry different as-of dates."}</p>
        </div>
        <div className="rise rounded-md border border-card-border bg-card p-6" style={{ animationDelay: "60ms" }}>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Match rate</p>
          <p className="num mt-2 text-4xl font-medium md:text-5xl">{fmtPct(s.matchRate)}</p>
          <p className="mt-1 text-xs text-muted-foreground">{fmtInt(s.matchedAccounts)} of {fmtInt(s.uniqueAccounts)} unique custodian accounts</p>
          <div className="mt-5 flex h-2.5 overflow-hidden rounded-sm bg-muted" aria-hidden>
            {comp.map((c, i) => <div key={c.k} className={`grow ${c.c}`} style={{ width: `${(c.n / compTotal) * 100}%`, animationDelay: `${i * 80}ms` }} />)}
          </div>
          <ul className="mt-3 space-y-1 text-sm">
            {comp.map((c) => (
              <li key={c.k} className="flex items-center justify-between"><span className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`h-2 w-2 rounded-sm ${c.c}`} />{c.k}</span><span className="num">{fmtInt(c.n)}</span></li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-4">
        <Stat label="Custodian rows" value={fmtInt(s.custodianRows)} sub={`${fmtInt(s.uniqueAccounts)} unique accounts`} />
        <Stat label="CRM accounts" value={fmtInt(s.crmAccounts)} sub={`${fmtInt(s.crmOnly)} with no custodian row`} delay={40} />
        <Stat label="Open exceptions" value={fmtInt(s.exceptionCount)} sub={`${fmtInt(s.highPriority)} high priority`} tone={s.highPriority ? "bad" : undefined} delay={80} />
        <Stat label="Clean accounts" value={fmtInt(s.cleanAccounts)} sub="Matched with no exceptions" tone="good" delay={120} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Section title="Review first" note={<Link href="/exceptions" className="inline-flex items-center gap-1 text-primary hover:underline" data-testid="link-all-exceptions">Full queue <ArrowRight className="h-3 w-3" /></Link>}>
          <ul className="divide-y divide-border">
            {top.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted-foreground">No exceptions this week. Every matched account reconciles.</li>}
            {top.map((e) => {
              const a = acc.get(e.accountId);
              return (
                <li key={e.id}>
                  <Link href={`/accounts?account=${encodeURIComponent(e.accountId)}`} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-secondary/60" data-testid={`link-exception-${e.id}`}>
                    <SeverityPill s={e.severity} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{e.title}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{e.recommendation}</p>
                    </div>
                    <span className="num hidden text-xs text-muted-foreground sm:block">{a?.accountNumber}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
        <div className="space-y-6">
          <Section title="Exceptions by category">
            <ul className="space-y-2.5 px-4 py-4">
              {byCat.map(([k, n], i) => (
                <li key={k} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-3 text-sm">
                  <span className="text-xs text-muted-foreground">{CATEGORY_LABEL[k] ?? k}</span>
                  <span className="h-2 rounded-sm bg-muted"><span className="grow block h-full rounded-sm bg-primary" style={{ width: `${(n / maxCat) * 100}%`, animationDelay: `${i * 50}ms` }} /></span>
                  <span className="num text-right">{n}</span>
                </li>
              ))}
              {byCat.length === 0 && <li className="text-sm text-muted-foreground">None.</li>}
            </ul>
          </Section>
          <Section title="Sources" note={<Link href="/sources" className="text-primary hover:underline" data-testid="link-sources">Provenance</Link>}>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                {r.sources.map((f) => (
                  <tr key={f.role}>
                    <td className={td}><span className="block max-w-[12rem] truncate">{f.name}</span></td>
                    <td className={`${td} num text-xs text-muted-foreground`}>{f.asOf ? fmtDate(f.asOf) : "reference"}</td>
                    <td className={`${td} text-right`}><span className={`num text-[11px] uppercase ${f.status === "stale" || f.status === "invalid" ? "text-destructive" : "text-muted-foreground"}`}>{f.status}{f.ageDays != null && f.ageDays > 0 ? ` · ${f.ageDays}d` : ""}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
      </div>

      <Section title="Top advisors by provisional AUM" note={<Link href="/advisors" className="text-primary hover:underline" data-testid="link-advisors">All advisors</Link>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border"><tr><th className={th}>Advisor</th><th className={`${th} text-right`}>Accounts</th><th className={`${th} text-right`}>AUM</th></tr></thead>
            <tbody className="divide-y divide-border">
              {[...r.advisors].sort((a, b) => b.aumCents - a.aumCents).slice(0, 5).map((a) => (
                <tr key={a.name}><td className={td}>{a.name}</td><td className={`${td} num text-right`}>{a.accountCount}</td><td className={`${td} num text-right`} title={fmtUsd(a.aumCents)}>{fmtUsdShort(a.aumCents)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

export default function Overview() {
  return <WithReport>{(r) => <Body r={r} />}</WithReport>;
}
