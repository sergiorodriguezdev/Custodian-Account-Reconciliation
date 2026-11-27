import type { ReconciliationReport } from "@workspace/api-client-react";
import { accountsCsv, exceptionsCsv, aumCsv, sourceCoverageCsv } from "@workspace/reconciliation/exports";
import { exceptionSummaryHtml } from "@workspace/reconciliation/plain-language";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdCompact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });

export const fmtUsd = (cents: number | null | undefined) => (cents == null ? "—" : usd.format(cents / 100));
export const fmtUsdShort = (cents: number) => usdCompact.format(cents / 100);
export const fmtPct = (n: number) => `${n.toFixed(1)}%`;
export const fmtInt = (n: number) => n.toLocaleString("en-US");

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
export function fmtDateTime(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export const MATCH_LABEL: Record<string, string> = {
  matched: "Matched",
  matched_with_exceptions: "Matched with exceptions",
  conflicting: "Conflicting",
  custodian_only: "Only at custodian",
  salesforce_only: "Only in Salesforce",
  unmatched: "No CRM match",
  ambiguous: "Ambiguous",
  crm_only: "CRM only",
};
export const CATEGORY_LABEL: Record<string, string> = {
  matching: "Matching",
  data_quality: "Data quality",
  ownership: "Ownership",
  freshness: "Freshness",
  security: "Security",
  lifecycle: "Lifecycle",
};
export const SEVERITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
export const ROLE_LABEL: Record<string, string> = {
  fidelity: "Fidelity custodian export",
  schwab: "Schwab custodian export",
  financialAccounts: "CRM financial accounts",
  households: "CRM households",
  repCodes: "Rep code mapping",
};

function download(name: string, body: string, type: string) {
  const blob = new Blob([body], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const stamp = (r: ReconciliationReport) => `accord-${r.referenceDate}`;

export function exportAccountsCsv(r: ReconciliationReport) {
  download(`${stamp(r)}-accounts.csv`, accountsCsv(r), "text/csv;charset=utf-8");
}
export function exportExceptionsCsv(r: ReconciliationReport) {
  download(`${stamp(r)}-exceptions.csv`, exceptionsCsv(r), "text/csv;charset=utf-8");
}
export function exportAumCsv(r: ReconciliationReport) {
  download(`${stamp(r)}-aum.csv`, aumCsv(r), "text/csv;charset=utf-8");
}
export function exportSourceCoverageCsv(r: ReconciliationReport) {
  download(`${stamp(r)}-source-coverage.csv`, sourceCoverageCsv(r), "text/csv;charset=utf-8");
}
export function exportJson(r: ReconciliationReport) {
  download(`${stamp(r)}-report.json`, JSON.stringify(r, null, 2), "application/json");
}
export function exportReadableExceptions(r: ReconciliationReport) {
  download(`${stamp(r)}-exceptions-summary.html`, exceptionSummaryHtml(r), "text/html;charset=utf-8");
}
