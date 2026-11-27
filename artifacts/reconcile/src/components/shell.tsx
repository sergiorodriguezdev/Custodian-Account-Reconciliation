import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutGrid, Table2, ListChecks, Users, FileStack, BookOpen, Download, RotateCcw, Menu, X, ShieldAlert } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useReport, useResetReport, useSessionUpload } from "@/hooks/use-report";
import { exportAccountsCsv, exportExceptionsCsv, exportAumCsv, exportSourceCoverageCsv, exportJson, exportReadableExceptions, fmtDate, fmtDateTime } from "@/lib/report";
import { btn } from "@/components/bits";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/exceptions", label: "Exceptions", icon: ListChecks },
  { href: "/accounts", label: "Accounts", icon: Table2 },
  { href: "/advisors", label: "Advisors", icon: Users },
  { href: "/sources", label: "Sources", icon: FileStack },
  { href: "/methodology", label: "Methodology", icon: BookOpen },
];

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="5" className="fill-[hsl(var(--sidebar-primary))]" />
      <path d="M8 11h16M8 16h16M8 21h9" stroke="hsl(200 42% 12%)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19 21.5l2 2 4-4.5" stroke="hsl(200 42% 12%)" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const { data } = useReport();
  const session = useSessionUpload();
  const { reset, isResetting } = useResetReport();
  const highCount = data?.summary.highPriority ?? 0;

  const nav = (
    <nav aria-label="Primary" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? location === "/" : location.startsWith(href);
        return (
          <Link key={href} href={href} onClick={() => setOpen(false)} data-testid={`link-nav-${label.toLowerCase()}`}
            aria-current={active ? "page" : undefined}
            className={cn("group relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground")}>
            {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-sidebar-primary" />}
            <Icon className="h-4 w-4" />
            <span className="flex-1">{label}</span>
            {label === "Exceptions" && highCount > 0 && (
              <span className="num rounded-sm bg-sidebar-primary px-1.5 text-[10px] font-semibold text-sidebar-primary-foreground" aria-label={`${highCount} high priority`}>{highCount}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const side = (
    <div className="flex h-full flex-col gap-8 px-4 py-6">
      <Link href="/" className="flex items-center gap-2.5 px-2" data-testid="link-home">
        <Mark />
        <span className="display text-2xl text-sidebar-accent-foreground">Accord</span>
      </Link>
      {nav}
      <div className="mt-auto space-y-3 rounded-md border border-sidebar-border px-3 py-3 text-xs text-sidebar-foreground/70">
        <p className="text-[10px] uppercase tracking-[0.16em] text-sidebar-primary">Read-only workbench</p>
        <p>Accord explains matches; it never writes back to the CRM or custodians.</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 bg-sidebar lg:block">{side}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-[hsl(200_40%_8%/0.5)]" onClick={() => setOpen(false)} />
          <aside className="rise absolute inset-y-0 left-0 w-64 bg-sidebar">{side}</aside>
        </div>
      )}
      <div className="lg:pl-60">
        <div className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-2.5 md:px-8">
            <button className="lg:hidden rounded p-1.5 hover:bg-secondary" onClick={() => setOpen(!open)} aria-label="Toggle navigation" data-testid="button-menu">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" data-testid="text-dataset">{data?.datasetLabel ?? "Loading dataset"}</p>
              {data && (
                <p className="num truncate text-[11px] text-muted-foreground">
                  ref {fmtDate(data.referenceDate)} · generated {fmtDateTime(data.generatedAt)} · {data.id.slice(0, 12)}
                </p>
              )}
            </div>
            {session && (
              <button onClick={() => reset()} disabled={isResetting} className={cn(btn, "hidden sm:inline-flex")} data-testid="button-reset">
                <RotateCcw className={cn("h-3.5 w-3.5", isResetting && "animate-spin")} /> Reset to database batch
              </button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={btn} disabled={!data} data-testid="button-export"><Download className="h-3.5 w-3.5" /> Export</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Generated in your browser. Text cells are formula-protected.</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => data && exportAccountsCsv(data)} data-testid="menu-export-accounts">Accounts (CSV)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => data && exportExceptionsCsv(data)} data-testid="menu-export-exceptions">Exceptions (CSV)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => data && exportReadableExceptions(data)}>Readable exceptions (HTML)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => data && exportAumCsv(data)} data-testid="menu-export-aum">Advisor &amp; custodian AUM (CSV)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => data && exportSourceCoverageCsv(data)} data-testid="menu-export-coverage">All source account statuses (CSV)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => data && exportJson(data)} data-testid="menu-export-json">Full report (JSON)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {session && (
            <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[hsl(38_82%_52%/0.4)] bg-accent px-4 py-1.5 text-xs text-accent-foreground md:px-8">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span><strong>Session-only upload</strong> processed {fmtDateTime(session.at)}. Files were not stored; reloading the page returns to the latest imported database batch.</span>
              <button onClick={() => reset()} className="underline underline-offset-2 sm:hidden" data-testid="button-reset-mobile">Reset</button>
            </div>
          )}
        </div>
        <main id="main" className="mx-auto max-w-[1400px] px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
