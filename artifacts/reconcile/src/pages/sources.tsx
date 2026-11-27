import { useRef, useState } from "react";
import { useLocation } from "wouter";
import { Upload, FileCheck2, ShieldAlert, X, RotateCcw } from "lucide-react";
import { CsvInputRole, type ReconciliationReport, type CsvInput } from "@workspace/api-client-react";
import { WithReport } from "@/components/with-report";
import { PageHeader, Section, btn, btnPrimary, field, td, th } from "@/components/bits";
import { useToast } from "@/hooks/use-toast";
import { errorMessage, useResetReport, useSessionUpload, useUploadReport } from "@/hooks/use-report";
import { cn } from "@/lib/utils";
import { fmtDate, ROLE_LABEL } from "@/lib/report";

const ROLES = Object.values(CsvInputRole);
const MAX = 1_500_000;
const STATUS: Record<string, string> = {
  current: "text-[hsl(150_40%_28%)] dark:text-[hsl(150_40%_60%)]",
  stale: "text-destructive",
  invalid: "text-destructive",
  reference: "text-muted-foreground",
};

function UploadPanel() {
  const [files, setFiles] = useState<Partial<Record<string, CsvInput>>>({});
  const [refDate, setRefDate] = useState("");
  const [localErr, setLocalErr] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const upload = useUploadReport();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const ready = ROLES.every((r) => files[r]);

  async function pick(role: CsvInputRole, f: File | undefined) {
    setLocalErr(null);
    if (!f) return;
    if (f.size > MAX) { setLocalErr(`${f.name} exceeds the 1.5 MB limit.`); return; }
    const content = await f.text();
    if (!content.trim()) { setLocalErr(`${f.name} is empty.`); return; }
    setFiles((p) => ({ ...p, [role]: { role, name: f.name.slice(0, 200), content } }));
  }
  function submit() {
    if (!ready) return;
    upload.mutate(
      { data: { files: ROLES.map((r) => files[r]!), ...(refDate ? { referenceDate: refDate } : {}) } },
      {
        onSuccess: (rep) => {
          toast({ title: "Reconciliation complete", description: `${rep.summary.uniqueAccounts} accounts, ${rep.summary.exceptionCount} exceptions. Session only.` });
          setFiles({});
          navigate("/");
        },
      },
    );
  }

  return (
    <Section title="Analyze a new week" note="All five files required">
      <div className="space-y-4 p-4">
        <div role="note" className="flex gap-3 rounded-md border border-[hsl(38_82%_52%/0.45)] bg-accent px-3 py-2.5 text-sm text-accent-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p><strong>Session-only processing.</strong> Files are read as text in your browser and sent for analysis. Nothing is saved on the server; the result disappears when you reload the page.</p>
        </div>
        <ul className="divide-y divide-border rounded-md border border-border">
          {ROLES.map((role) => {
            const f = files[role];
            return (
              <li key={role} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                {f ? <FileCheck2 className="h-4 w-4 text-primary" /> : <span className="h-4 w-4 rounded-full border border-dashed border-muted-foreground/50" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{ROLE_LABEL[role]}</p>
                  <p className="num truncate text-xs text-muted-foreground">{f ? `${f.name} · ${(f.content.length / 1024).toFixed(1)} KB` : "No file selected"}</p>
                </div>
                <input ref={(el) => { inputs.current[role] = el; }} type="file" accept=".csv,text/csv" className="sr-only" id={`file-${role}`}
                  onChange={(e) => { pick(role, e.target.files?.[0]); e.target.value = ""; }} data-testid={`input-file-${role}`} />
                {f && <button className={cn(btn, "px-2")} onClick={() => setFiles((p) => ({ ...p, [role]: undefined }))} aria-label={`Remove ${ROLE_LABEL[role]}`} data-testid={`button-remove-${role}`}><X className="h-3.5 w-3.5" /></button>}
                <label htmlFor={`file-${role}`} className={cn(btn, "cursor-pointer")}>{f ? "Replace" : "Choose CSV"}</label>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Reference date (optional, defaults to latest balance date)</span>
            <input type="date" value={refDate} onChange={(e) => setRefDate(e.target.value)} className={field} data-testid="input-reference-date" />
          </label>
          <button className={cn(btnPrimary, "ml-auto")} disabled={!ready || upload.isPending} onClick={submit} data-testid="button-analyze">
            <Upload className={cn("h-4 w-4", upload.isPending && "animate-pulse")} />
            {upload.isPending ? "Reconciling" : `Reconcile ${ROLES.filter((r) => files[r]).length}/5 files`}
          </button>
        </div>
        {(localErr || upload.isError) && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="text-upload-error">
            {localErr ?? errorMessage(upload.error)}
          </p>
        )}
      </div>
    </Section>
  );
}

function Body({ r }: { r: ReconciliationReport }) {
  const session = useSessionUpload();
  const { reset, isResetting } = useResetReport();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`Reference ${fmtDate(r.referenceDate)}`} title="Sources"
        actions={session ? <button className={btn} onClick={() => reset()} disabled={isResetting} data-testid="button-reset-sources"><RotateCcw className="h-3.5 w-3.5" /> Reset to database batch</button> : undefined}>
        Each input file with its row count, balance date, age against the reference date, and SHA-256 fingerprint, so any figure can be traced to the exact file that produced it.
      </PageHeader>
      {r.batchId && <p className="break-all text-xs text-muted-foreground">Read-only PostgreSQL batch: <span className="num">{r.batchId}</span>. All account calculations use this batch only; raw records are unchanged.</p>}
      <Section title="Provenance" note={r.datasetLabel}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border"><tr>
              <th className={th}>Role</th><th className={th}>File</th><th className={`${th} text-right`}>Rows</th><th className={th}>As of</th><th className={`${th} text-right`}>Age</th><th className={th}>Status</th><th className={th}>SHA-256</th>
            </tr></thead>
            <tbody className="divide-y divide-border">
              {r.sources.map((s) => (
                <tr key={s.role} data-testid={`row-source-${s.role}`}>
                  <td className={td}>{ROLE_LABEL[s.role] ?? s.role}{s.custodian && <p className="text-xs text-muted-foreground">{s.custodian}</p>}</td>
                  <td className={`${td} num text-xs`}>{s.name}</td>
                  <td className={`${td} num text-right`}>{s.rowCount}</td>
                  <td className={`${td} num text-xs`}>{fmtDate(s.asOf)}</td>
                  <td className={`${td} num text-right`}>{s.ageDays == null ? "—" : `${s.ageDays}d`}</td>
                  <td className={td}><span className={cn("num text-[11px] font-semibold uppercase tracking-wider", STATUS[s.status])}>{s.status}</span></td>
                  <td className={`${td} num text-[11px] text-muted-foreground`} title={s.sha256}>{s.sha256.slice(0, 16)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <UploadPanel />
    </div>
  );
}

export default function Sources() {
  return <WithReport>{(r) => <Body r={r} />}</WithReport>;
}
