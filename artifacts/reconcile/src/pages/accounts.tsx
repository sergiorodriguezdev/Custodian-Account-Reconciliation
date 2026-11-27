import { useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { FileText, Check, Minus } from "lucide-react";
import type { ReconciledAccount, ReconciliationReport } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { WithReport } from "@/components/with-report";
import { EmptyRow, MatchPill, PageHeader, SeverityPill, field, td, th } from "@/components/bits";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL, fmtDate, fmtUsd } from "@/lib/report";

function Row({ label, src, crm }: { label: string; src: string | null; crm?: string | null }) {
  const differs = crm !== undefined && crm != null && src != null && src.trim().toLowerCase() !== crm.trim().toLowerCase();
  return (
    <tr className="border-b border-border last:border-0">
      <th scope="row" className="py-2 pr-3 text-left text-xs font-normal text-muted-foreground">{label}</th>
      <td className="py-2 pr-3 text-sm">{src ?? "—"}</td>
      <td className={cn("py-2 text-sm", differs && "text-destructive font-medium")}>{crm === undefined ? "" : crm ?? "—"}{differs && <span className="sr-only"> (differs)</span>}</td>
    </tr>
  );
}

function Detail({ a, r }: { a: ReconciledAccount; r: ReconciliationReport }) {
  const exs = r.exceptions.filter((e) => a.exceptionIds.includes(e.id) || e.accountId === a.id);
  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center gap-2">
        <MatchPill s={a.reconciliationStatus} />
        <span className={cn("rounded-sm border px-1.5 py-0.5 text-[11px]", a.aumIncluded ? "border-primary/30 text-primary" : "border-border text-muted-foreground")}>
          {a.aumIncluded ? "Included in AUM" : "Excluded from AUM"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border">
        <div className="bg-card p-3"><p className="text-[11px] uppercase tracking-wider text-muted-foreground">Balance</p><p className={cn("num mt-1 text-xl", (a.balanceCents ?? 0) < 0 && "text-destructive")}>{fmtUsd(a.balanceCents)}</p></div>
        <div className="bg-card p-3"><p className="text-[11px] uppercase tracking-wider text-muted-foreground">As of</p><p className="num mt-1 text-xl">{fmtDate(a.asOf)}</p></div>
      </div>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Status reasoning</h3>
        <p className="mt-1.5 text-sm leading-relaxed">{a.statusReason}</p>
        {a.exclusionReason && <p className="mt-2 text-sm text-muted-foreground"><span className="font-medium text-foreground">Exclusion:</span> {a.exclusionReason}</p>}
      </div>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Source versus CRM</h3>
        <table className="mt-2 w-full">
          <thead><tr className="border-b border-border"><th /><th className="pb-1.5 text-left text-[11px] font-medium text-muted-foreground">Custodian</th><th className="pb-1.5 text-left text-[11px] font-medium text-muted-foreground">CRM</th></tr></thead>
          <tbody>
            <Row label="Account" src={a.accountNumber} crm={a.crmId ? a.accountNumber : null} />
            <Row label="Custodian" src={a.custodian} />
            <Row label="Registration" src={a.sourceRegistration || a.registration} crm={a.crmRegistration} />
            <Row label="Advisor" src={`${a.advisor} (${a.repCode || "no rep code"})`} crm={a.crmAdvisor} />
            <Row label="Owner" src={a.owner} />
            <Row label="Household" src={null} crm={a.household} />
            <Row label="CRM record" src={null} crm={a.crmId ? `${a.crmId}${a.crmStatus ? ` · ${a.crmStatus}` : ""}` : null} />
          </tbody>
        </table>
      </div>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Exceptions ({exs.length})</h3>
        {exs.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">None. This account reconciles cleanly.</p> : (
          <ul className="mt-2 space-y-2">
            {exs.map((e) => (
              <li key={e.id} className="rounded-md border border-border p-3" data-testid={`detail-exception-${e.id}`}>
                <div className="flex items-center gap-2"><SeverityPill s={e.severity} /><span className="num text-[11px] text-muted-foreground">{e.code} · {CATEGORY_LABEL[e.category] ?? e.category}</span></div>
                <p className="mt-1.5 text-sm font-medium">{e.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{e.detail}</p>
                <p className="mt-2 border-l-2 border-primary pl-2 text-sm">{e.recommendation}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {a.candidates.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Candidates for manual review</h3>
          <p className="mt-1 text-xs text-muted-foreground">Shown for investigation only. Accord never auto-matches on similarity.</p>
          <div className="mt-2 overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50"><tr><th className={th}>CRM ID</th><th className={th}>Account</th><th className={th}>Custodian</th><th className={th}>Household</th></tr></thead>
              <tbody className="divide-y divide-border">
                {a.candidates.map((c) => (
                  <tr key={c.crmId}>
                    <td className={`${td} num text-xs`}>{c.crmId}</td><td className={`${td} num text-xs`}>{c.accountNumber}</td><td className={td}>{c.custodian}</td>
                    <td className={td}>{c.household}<p className="text-xs text-muted-foreground">{c.reason}</p></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Provenance</h3>
        <ul className="mt-2 space-y-1">
          {a.sourceRows.map((s, i) => (
            <li key={i} className="num flex items-center gap-2 text-xs"><FileText className="h-3.5 w-3.5 text-muted-foreground" />{s.file}<span className="text-muted-foreground">row {s.row}</span></li>
          ))}
          {a.sourceRows.length === 0 && <li className="text-sm text-muted-foreground">No source rows recorded.</li>}
        </ul>
      </div>
    </div>
  );
}

function Body({ r }: { r: ReconciliationReport }) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const selectedId = params.get("account");
  const [q, setQ] = useState("");
  const [cust, setCust] = useState("all");
  const [status, setStatus] = useState(params.get("status") ?? "all");
  const [flag, setFlag] = useState("all");
  const custodians = useMemo(() => Array.from(new Set(r.accounts.map((a) => a.custodian))).sort(), [r]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return r.accounts.filter((a) =>
      (cust === "all" || a.custodian === cust) &&
      (status === "all" || a.reconciliationStatus === status) &&
      (flag === "all" || (flag === "exceptions" ? a.exceptionIds.length > 0 : flag === "clean" ? a.exceptionIds.length === 0 : !a.aumIncluded)) &&
      (!n || [a.accountNumber, a.owner, a.advisor, a.household, a.crmId, a.repCode].some((x) => x?.toLowerCase().includes(n))));
  }, [r, q, cust, status, flag]);
  const selected = selectedId ? r.accounts.find((a) => a.id === selectedId) : undefined;
  const total = list.reduce((t, a) => t + (a.aumIncluded ? a.balanceCents ?? 0 : 0), 0);
  const open = (id: string | null) => navigate(id ? `/accounts?account=${encodeURIComponent(id)}` : "/accounts");

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${r.accounts.length} records`} title="Accounts">
        Every custodian account and every CRM-only record, side by side. Select a row to see its source rows, CRM comparison and exceptions.
      </PageHeader>
      <p className="text-sm text-muted-foreground">{r.sourceAccountStatuses.length} original account rows across all three sources map to these {r.accounts.length} logical accounts. Exact duplicate rows share one account; none are dropped from the source-coverage export.</p>
      <div className="rise flex flex-wrap gap-2">
        <input type="search" aria-label="Search accounts" placeholder="Search masked account, owner, advisor, household" value={q} onChange={(e) => setQ(e.target.value)} className={cn(field, "min-w-[16rem] flex-1")} data-testid="input-search-accounts" />
        <select aria-label="Custodian" value={cust} onChange={(e) => setCust(e.target.value)} className={field} data-testid="select-custodian">
          <option value="all">All custodians</option>{custodians.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Match status" value={status} onChange={(e) => setStatus(e.target.value)} className={field} data-testid="select-status">
          <option value="all">All statuses</option>{r.statusDefinitions.map(definition => <option key={definition.status} value={definition.status}>{definition.label}</option>)}
        </select>
        <select aria-label="Flags" value={flag} onChange={(e) => setFlag(e.target.value)} className={field} data-testid="select-flag">
          <option value="all">Any flags</option><option value="exceptions">Has exceptions</option><option value="clean">No exceptions</option><option value="excluded">Excluded from AUM</option>
        </select>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite"><span className="num">{list.length}</span> shown · included balance <span className="num">{fmtUsd(total)}</span></p>
      <div className="rise overflow-x-auto rounded-md border border-card-border bg-card">
        <table className="w-full min-w-[920px] text-sm">
          <thead className="sticky top-0 border-b border-border bg-card"><tr>
            <th className={th}>Account</th><th className={th}>Custodian</th><th className={th}>Owner</th><th className={th}>Advisor</th><th className={th}>Match</th><th className={`${th} text-right`}>Balance</th><th className={th}>As of</th><th className={`${th} text-center`}>AUM</th><th className={`${th} text-right`}>Exc.</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {list.length === 0 && <EmptyRow cols={9}>No accounts match. Clear a filter to widen the view.</EmptyRow>}
            {list.map((a) => (
              <tr key={a.id} tabIndex={0} onClick={() => open(a.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open(a.id))}
                data-testid={`row-account-${a.id}`} aria-label={`Open account ${a.accountNumber}`}
                className={cn("cursor-pointer transition-colors hover:bg-secondary/60 focus-visible:bg-secondary focus-visible:outline-none", a.id === selectedId && "bg-accent/60")}>
                <td className={`${td} num text-xs`}>{a.accountNumber}</td>
                <td className={td}>{a.custodian}</td>
                <td className={`${td} max-w-[14rem] truncate`}>{a.owner}</td>
                <td className={td}>{a.advisor}</td>
                <td className={td}><MatchPill s={a.reconciliationStatus} /></td>
                <td className={cn(td, "num text-right", (a.balanceCents ?? 0) < 0 && "text-destructive")}>{fmtUsd(a.balanceCents)}</td>
                <td className={`${td} num text-xs text-muted-foreground`}>{fmtDate(a.asOf)}</td>
                <td className={`${td} text-center`}>{a.aumIncluded ? <Check className="mx-auto h-4 w-4 text-primary" aria-label="Included" /> : <Minus className="mx-auto h-4 w-4 text-muted-foreground" aria-label="Excluded" />}</td>
                <td className={`${td} num text-right`}>{a.exceptionIds.length ? <span className="text-destructive">{a.exceptionIds.length}</span> : <span className="text-muted-foreground">0</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Sheet open={!!selectedId} onOpenChange={(o) => !o && open(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {selected ? (
            <>
              <SheetHeader className="mb-5 text-left">
                <SheetDescription className="num text-xs">{selected.custodian} · {selected.registration}</SheetDescription>
                <SheetTitle className="display text-2xl font-medium">{selected.owner}</SheetTitle>
                <p className="num text-sm text-muted-foreground">{selected.accountNumber}</p>
              </SheetHeader>
              <Detail a={selected} r={r} />
            </>
          ) : (
            <SheetHeader><SheetTitle>Account not found</SheetTitle><SheetDescription>This account is not part of the current report. It may belong to a previous upload.</SheetDescription></SheetHeader>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function Accounts() {
  return <WithReport>{(r) => <Body r={r} />}</WithReport>;
}
