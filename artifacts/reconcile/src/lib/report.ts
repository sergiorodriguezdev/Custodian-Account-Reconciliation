import type { ReconciliationReport } from "@workspace/api-client-react";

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

/** Neutralize spreadsheet formula injection in untrusted string cells. */
export function safeCell(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  let s = String(v);
  if (/^[\u0000-\u0020]*[=+\-@]|^[\t\r\n]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}
function toCsv(rows: unknown[][]) {
  return rows.map((r) => r.map(safeCell).join(",")).join("\r\n");
}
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
  const exById = new Map(r.exceptions.map((e) => [e.id, e]));
  const rows: unknown[][] = [[
    "Account (masked)", "Custodian", "Owner", "Registration", "Balance USD", "As of", "Advisor", "Rep code",
    "CRM ID", "Household", "CRM status", "Match status", "Match reason", "AUM included", "Exclusion reason", "Exceptions", "Source rows",
  ]];
  for (const a of r.accounts) {
    rows.push([
      a.accountNumber, a.custodian, a.owner, a.registration,
      a.balanceCents == null ? "" : (a.balanceCents / 100).toFixed(2),
      a.asOf ?? "", a.advisor, a.repCode, a.crmId ?? "", a.household ?? "", a.crmStatus ?? "",
      a.matchStatus, a.matchReason, a.aumIncluded ? "yes" : "no", a.exclusionReason ?? "",
      a.exceptionIds.map((id) => exById.get(id)?.code ?? id).join("; "),
      a.sourceRows.map((s) => `${s.file}:${s.row}`).join("; "),
    ]);
  }
  download(`${stamp(r)}-accounts.csv`, toCsv(rows), "text/csv;charset=utf-8");
}
export function exportExceptionsCsv(r: ReconciliationReport) {
  const acc = new Map(r.accounts.map((a) => [a.id, a]));
  const rows: unknown[][] = [["Severity", "Code", "Category", "Account (masked)", "Custodian", "Title", "Detail", "Recommendation"]];
  for (const e of [...r.exceptions].sort((x, y) => SEVERITY_RANK[x.severity] - SEVERITY_RANK[y.severity])) {
    const a = acc.get(e.accountId);
    rows.push([e.severity, e.code, e.category, a?.accountNumber ?? "", a?.custodian ?? "", e.title, e.detail, e.recommendation]);
  }
  download(`${stamp(r)}-exceptions.csv`, toCsv(rows), "text/csv;charset=utf-8");
}
export function exportJson(r: ReconciliationReport) {
  download(`${stamp(r)}-report.json`, JSON.stringify(r, null, 2), "application/json");
}
