import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { MATCH_LABEL } from "@/lib/report";

export function PageHeader({ eyebrow, title, children, actions }: { eyebrow: string; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="rise flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <p className="num text-[11px] uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
        <h1 className="display mt-1 text-3xl font-medium md:text-[2.5rem] md:leading-[1.1]">{title}</h1>
        {children && <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

const SEV: Record<string, string> = {
  high: "bg-destructive/10 text-destructive border-destructive/30",
  medium: "bg-[hsl(38_82%_52%/0.14)] text-[hsl(28_75%_30%)] border-[hsl(38_82%_52%/0.4)] dark:text-[hsl(38_80%_70%)]",
  low: "bg-muted text-muted-foreground border-border",
};
export function SeverityPill({ s }: { s: string }) {
  return (
    <span className={cn("num inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider", SEV[s])}>
      <span className={cn("h-1.5 w-1.5 rounded-full", s === "high" ? "bg-destructive" : s === "medium" ? "bg-[hsl(38_82%_52%)]" : "bg-muted-foreground/60")} />
      {s}
    </span>
  );
}

const MATCH: Record<string, string> = {
  conflicting: "text-destructive bg-destructive/10 border-destructive/30",
  matched_with_exceptions: "text-[hsl(28_75%_30%)] bg-[hsl(38_82%_52%/0.14)] border-[hsl(38_82%_52%/0.4)]",
  custodian_only: "text-destructive bg-destructive/10 border-destructive/30",
  salesforce_only: "text-primary bg-primary/10 border-primary/25",
  matched: "text-[hsl(150_40%_28%)] bg-[hsl(150_35%_40%/0.1)] border-[hsl(150_35%_40%/0.3)] dark:text-[hsl(150_40%_65%)]",
  unmatched: "text-destructive bg-destructive/10 border-destructive/30",
  ambiguous: "text-[hsl(28_75%_30%)] bg-[hsl(38_82%_52%/0.14)] border-[hsl(38_82%_52%/0.4)] dark:text-[hsl(38_80%_70%)]",
  crm_only: "text-primary bg-primary/10 border-primary/25",
};
export function MatchPill({ s }: { s: string }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-[11px] font-medium", MATCH[s])}>{MATCH_LABEL[s] ?? s}</span>;
}

export function Stat({ label, value, sub, tone, delay = 0 }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "warn" | "bad" | "good"; delay?: number }) {
  return (
    <div className="rise bg-card px-4 py-4" style={{ animationDelay: `${delay}ms` }}>
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className={cn("num mt-1.5 text-2xl font-medium", tone === "bad" && "text-destructive", tone === "warn" && "text-[hsl(28_75%_36%)] dark:text-[hsl(38_80%_65%)]", tone === "good" && "text-[hsl(150_40%_28%)] dark:text-[hsl(150_40%_60%)]")}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function Section({ title, note, children, className }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rise rounded-md border border-card-border bg-card", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      {children}
    </section>
  );
}

export function LoadingState() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading reconciliation">
      <div className="h-24 w-2/3 animate-pulse rounded-md bg-muted" />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse bg-card" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-md bg-muted" />
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mx-auto mt-16 max-w-lg rounded-md border border-destructive/30 bg-card p-8 text-center">
      <AlertTriangle className="mx-auto h-6 w-6 text-destructive" />
      <h2 className="display mt-3 text-2xl">The reconciliation could not be loaded</h2>
      <p className="num mt-2 break-words text-xs text-muted-foreground">{message}</p>
      <button data-testid="button-retry" onClick={onRetry} className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <RotateCw className="h-4 w-4" /> Try again
      </button>
    </div>
  );
}

export function EmptyRow({ cols, children }: { cols: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-12 text-center text-sm text-muted-foreground">{children}</td>
    </tr>
  );
}

export const th = "px-3 py-2 text-left text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground whitespace-nowrap";
export const td = "px-3 py-2 align-top";
export const btn = "inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
export const btnPrimary = "inline-flex items-center gap-2 rounded-md bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50";
export const field = "rounded-md border border-input bg-card px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
