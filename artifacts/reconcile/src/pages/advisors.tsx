import type { ReconciliationReport } from "@workspace/api-client-react";
import { WithReport } from "@/components/with-report";
import { EmptyRow, PageHeader, Stat, td, th } from "@/components/bits";
import { cn } from "@/lib/utils";
import { fmtDate, fmtInt, fmtPct, fmtUsd } from "@/lib/report";

function Body({ r }: { r: ReconciliationReport }) {
  const list = [...r.advisors].sort((a, b) => b.aumCents - a.aumCents);
  const total = r.summary.totalAumCents || 1;
  const max = Math.max(1, ...list.map((a) => Math.abs(a.aumCents)));
  const fid = list.reduce((t, a) => t + a.fidelityCents, 0);
  const sch = list.reduce((t, a) => t + a.schwabCents, 0);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Attribution by custodian rep code" title="Advisor AUM">
        Provisional, custodian-reported net balances. Accounts whose rep code has no mapping roll up to Unassigned rather than being guessed.
      </PageHeader>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-4">
        <Stat label="Advisors" value={fmtInt(list.filter(a => a.name !== "Unassigned").length)} sub="Plus a separate Unassigned bucket" />
        <Stat label="Total AUM" value={fmtUsd(r.summary.totalAumCents)} delay={40} />
        <Stat label="Fidelity" value={fmtUsd(fid)} sub={fmtPct((fid / total) * 100)} delay={80} />
        <Stat label="Schwab" value={fmtUsd(sch)} sub={fmtPct((sch / total) * 100)} delay={120} />
      </div>
      <div className="rounded-md border border-border bg-card p-4 text-sm">
        <p className="font-medium">Valuation dates, not the report generation date</p>
        <p className="mt-1 text-muted-foreground">{r.valuation.explanation}</p>
      </div>
      <div className="overflow-x-auto rounded-md border border-card-border bg-card">
        <table className="w-full min-w-[650px] text-sm" aria-label="AUM by custodian">
          <caption className="px-3 py-3 text-left font-medium">AUM by custodian · USD</caption>
          <thead className="border-b border-border"><tr>
            <th className={th}>Custodian</th><th className={th}>Actual as of</th><th className={`${th} text-right`}>Net AUM</th>
            <th className={`${th} text-right`}>Included accounts</th><th className={`${th} text-right`}>Excluded accounts</th>
          </tr></thead>
          <tbody className="divide-y divide-border">{r.custodians.map(custodian => <tr key={custodian.name}>
            <td className={td}>{custodian.name}</td><td className={`${td} num text-xs`}>{custodian.asOfDates.map(date => fmtDate(date)).join("; ") || "Unknown"}</td>
            <td className={`${td} num text-right`}>{fmtUsd(custodian.aumCents)}</td><td className={`${td} num text-right`}>{custodian.includedAccounts}</td>
            <td className={`${td} num text-right`}>{custodian.excludedAccounts}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="rise overflow-x-auto rounded-md border border-card-border bg-card">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-border"><tr>
            <th className={th}>Advisor</th><th className={`${th} w-[30%]`}>Composition</th><th className={`${th} text-right`}>Fidelity</th><th className={`${th} text-right`}>Schwab</th><th className={`${th} text-right`}>AUM</th><th className={`${th} text-right`}>Share</th><th className={`${th} text-right`}>Accounts</th><th className={`${th} text-right`}>With exc.</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {list.length === 0 && <EmptyRow cols={8}>No advisor attribution in this report.</EmptyRow>}
            {list.map((a, i) => {
              const w = (Math.abs(a.aumCents) / max) * 100;
              const fw = a.aumCents ? (a.fidelityCents / a.aumCents) * 100 : 0;
              const unassigned = /unassigned/i.test(a.name);
              return (
                <tr key={a.name} className={cn(unassigned && "bg-accent/40")} data-testid={`row-advisor-${i}`}>
                  <td className={`${td} font-medium`}>{a.name}<p className="num mt-1 text-[10px] font-normal text-muted-foreground">{a.asOfDates.join("; ") || "No included valuations"}{a.excludedAccounts ? ` · ${a.excludedAccounts} excluded` : ""}</p></td>
                  <td className={td}>
                    <div className="mt-1.5 h-2 rounded-sm bg-muted" aria-hidden>
                      <div className="grow flex h-full overflow-hidden rounded-sm" style={{ width: `${w}%`, animationDelay: `${i * 40}ms` }}>
                        <span className={unassigned ? "bg-[hsl(38_82%_52%)]" : "bg-primary"} style={{ width: `${fw}%` }} />
                        <span className={unassigned ? "bg-[hsl(38_82%_70%)]" : "bg-[hsl(192_45%_55%)]"} style={{ width: `${100 - fw}%` }} />
                      </div>
                    </div>
                  </td>
                  <td className={`${td} num text-right`}>{fmtUsd(a.fidelityCents)}</td>
                  <td className={`${td} num text-right`}>{fmtUsd(a.schwabCents)}</td>
                  <td className={`${td} num text-right font-medium`}>{fmtUsd(a.aumCents)}</td>
                  <td className={`${td} num text-right text-muted-foreground`}>{fmtPct((a.aumCents / total) * 100)}</td>
                  <td className={`${td} num text-right`}>{a.accountCount}</td>
                  <td className={cn(td, "num text-right", a.exceptionAccounts > 0 && "text-destructive")}>{a.exceptionAccounts}</td>
                </tr>
              );
            })}
          </tbody>
          {list.length > 0 && (
            <tfoot className="border-t-2 border-foreground/20"><tr>
              <td className={`${td} font-semibold`}>Total</td><td />
              <td className={`${td} num text-right`}>{fmtUsd(fid)}</td><td className={`${td} num text-right`}>{fmtUsd(sch)}</td>
              <td className={`${td} num text-right font-semibold`}>{fmtUsd(list.reduce((t, a) => t + a.aumCents, 0))}</td><td />
              <td className={`${td} num text-right`}>{list.reduce((t, a) => t + a.accountCount, 0)}</td><td />
            </tr></tfoot>
          )}
        </table>
      </div>
      <p className="flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-primary" />Fidelity</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[hsl(192_45%_55%)]" />Schwab</span></p>
    </div>
  );
}

export default function Advisors() {
  return <WithReport>{(r) => <Body r={r} />}</WithReport>;
}
