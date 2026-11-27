import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import type { ReconciliationReport } from "@workspace/api-client-react";
import { WithReport } from "@/components/with-report";
import { PageHeader, SeverityPill, field, btn } from "@/components/bits";
import { PlainExceptions } from "@/components/plain-exceptions";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL, fmtUsd, SEVERITY_RANK, exportReadableExceptions } from "@/lib/report";

function Body({ r }: { r: ReconciliationReport }) {
  const [simple, setSimple] = useState(true);
  const [sev, setSev] = useState("all");
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const acc = useMemo(() => new Map(r.accounts.map((a) => [a.id, a])), [r]);
  const counts = useMemo(() => r.exceptions.reduce<Record<string, number>>((m, e) => ((m[e.severity] = (m[e.severity] ?? 0) + 1), m), {}), [r]);
  const cats = useMemo(() => Array.from(new Set(r.exceptions.map((e) => e.category))), [r]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return r.exceptions
      .filter((e) => (sev === "all" || e.severity === sev) && (cat === "all" || e.category === cat))
      .filter((e) => {
        if (!needle) return true;
        const a = acc.get(e.accountId);
        return [e.title, e.code, e.detail, a?.accountNumber, a?.owner, a?.advisor].some((x) => x?.toLowerCase().includes(needle));
      })
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || Math.abs(acc.get(b.accountId)?.balanceCents ?? 0) - Math.abs(acc.get(a.accountId)?.balanceCents ?? 0));
  }, [r, sev, cat, q, acc]);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${r.exceptions.length} items`} title="Exception report"
        actions={<button className={btn} onClick={() => exportReadableExceptions(r)}>Download readable report</button>}>
        Start with the plain-language summary, or switch to the detailed queue to investigate individual checks.
      </PageHeader>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Exception report view">
        <button className={cn(btn, simple && "border-primary text-primary")} aria-pressed={simple} onClick={() => setSimple(true)}>Plain-language summary</button>
        <button className={cn(btn, !simple && "border-primary text-primary")} aria-pressed={!simple} onClick={() => setSimple(false)}>Detailed exception queue</button>
      </div>
      {simple ? <PlainExceptions report={r} /> : <>
      <div className="rise flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Severity" className="flex overflow-hidden rounded-md border border-border bg-card">
          {["all", "high", "medium", "low"].map((s) => (
            <button key={s} role="tab" aria-selected={sev === s} onClick={() => setSev(s)} data-testid={`tab-severity-${s}`}
              className={cn("px-3 py-1.5 text-sm capitalize transition-colors", sev === s ? "bg-primary text-primary-foreground" : "hover:bg-secondary")}>
              {s} <span className="num ml-1 text-xs opacity-70">{s === "all" ? r.exceptions.length : counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className={field} data-testid="select-category">
          <option value="all">All categories</option>
          {cats.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c] ?? c}</option>)}
        </select>
        <input type="search" placeholder="Search title, code, account, owner" aria-label="Search exceptions" value={q} onChange={(e) => setQ(e.target.value)} className={cn(field, "min-w-[16rem] flex-1")} data-testid="input-search-exceptions" />
      </div>
      <ol className="space-y-3">
        {list.length === 0 && <li className="rounded-md border border-dashed border-border px-4 py-16 text-center text-sm text-muted-foreground">No exceptions match these filters.</li>}
        {list.map((e, i) => {
          const a = acc.get(e.accountId);
          return (
            <li key={e.id} className="rise" style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}>
              <Link href={`/accounts?account=${encodeURIComponent(e.accountId)}`} data-testid={`card-exception-${e.id}`}
                className={cn("group grid gap-4 rounded-md border border-card-border bg-card p-4 transition-colors hover:border-primary/40 md:grid-cols-[1fr_15rem]",
                  e.severity === "high" && "border-l-[3px] border-l-destructive", e.severity === "medium" && "border-l-[3px] border-l-[hsl(38_82%_52%)]")}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityPill s={e.severity} />
                    <span className="num text-[11px] text-muted-foreground">{e.code}</span>
                    <span className="text-[11px] text-muted-foreground">· {CATEGORY_LABEL[e.category] ?? e.category}</span>
                  </div>
                  <h3 className="mt-2 font-semibold">{e.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{e.detail}</p>
                  <p className="mt-3 rounded-sm border-l-2 border-primary bg-primary/5 px-3 py-2 text-sm"><span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">Recommended</span><br />{e.recommendation}</p>
                </div>
                <dl className="grid grid-cols-2 content-start gap-x-3 gap-y-2 border-t border-border pt-3 text-xs md:border-l md:border-t-0 md:pl-4 md:pt-0">
                  <dt className="text-muted-foreground">Account</dt><dd className="num text-right">{a?.accountNumber ?? "—"}</dd>
                  <dt className="text-muted-foreground">Custodian</dt><dd className="text-right">{a?.custodian ?? "—"}</dd>
                  <dt className="text-muted-foreground">Owner</dt><dd className="truncate text-right">{a?.owner ?? "—"}</dd>
                  <dt className="text-muted-foreground">Balance</dt><dd className="num text-right">{fmtUsd(a?.balanceCents)}</dd>
                  <dd className="col-span-2 mt-1 inline-flex items-center justify-end gap-1 text-primary group-hover:underline">Open account <ArrowUpRight className="h-3 w-3" /></dd>
                </dl>
              </Link>
            </li>
          );
        })}
      </ol>
      </>}
    </div>
  );
}

export default function Exceptions() {
  return <WithReport>{(r) => <Body r={r} />}</WithReport>;
}
