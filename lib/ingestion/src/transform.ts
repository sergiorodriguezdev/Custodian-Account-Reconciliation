import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import type { SourceRole } from "@workspace/db/schema";

export const TRANSFORM_VERSION = "shared-custodian-v1";
export interface FileInput { role: SourceRole; fileName: string; content: string }
export interface SourceRecord { recordNumber: number; data: Record<string, string>; rawRecord: string }
export interface PreparedFile extends FileInput {
  headers: string[];
  sha256: string;
  byteLength: number;
  records: SourceRecord[];
}
export interface QualityIssue {
  field: string;
  code: string;
  severity: "error" | "warning" | "info";
  message: string;
}
export interface CleanAccount {
  custodian: "Fidelity" | "Schwab";
  accountId: string | null;
  accountName: string | null;
  accountType: string | null;
  totalValue: string | null;
  asOf: string | null;
  repCode: string | null;
  taxIdLast4: string | null;
}
export const columnMappings = {
  fidelity: {
    account_id: "Acct Number", account_name: "Primary Owner", account_type: "Registration",
    total_value: "Market Value", as_of: "As Of", rep_code: "Rep Code", tax_id_last4: "Tax ID",
  },
  schwab: {
    account_id: "account_id", account_name: "account_title", account_type: "account_type",
    total_value: "total_value", as_of: "value_date", rep_code: "advisor_code", tax_id_last4: "ssn_last4",
  },
} as const;
const requiredHeaders: Record<SourceRole, readonly string[]> = {
  fidelity: Object.values(columnMappings.fidelity),
  schwab: Object.values(columnMappings.schwab),
  financialAccounts: ["Id", "Household__c", "Account_Number__c", "Custodian__c", "Registration_Type__c", "Status__c", "Notes__c"],
  households: ["Id", "Name", "Primary_Advisor__c", "Primary_Email__c", "CreatedDate"],
  repCodes: ["rep_code", "custodian", "advisor_name"],
};
export const hashText = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

export function prepareFiles(files: FileInput[]): PreparedFile[] {
  if (files.length !== 5 || new Set(files.map(f => f.role)).size !== 5) throw new Error("Exactly one file for each of the five source roles is required.");
  return files.map(file => {
    if (!Object.hasOwn(requiredHeaders, file.role)) throw new Error("Unsupported source role.");
    if (file.content.includes("\0") || Buffer.byteLength(file.content) > 1_500_000) throw new Error(`${file.role}: unsupported file size or NUL character.`);
    let parsed: { record: string[]; raw: string }[];
    try {
      // csv-parse's sync declaration does not reflect the raw:true response shape.
      const result: unknown = parse(file.content, { bom: true, raw: true, skip_empty_lines: true, max_record_size: 20000 });
      if (!Array.isArray(result) || !result.every((row): row is { record: string[]; raw: string } =>
        typeof row === "object" && row !== null && Array.isArray(row.record) &&
        row.record.every((cell: unknown) => typeof cell === "string") && typeof row.raw === "string")) {
        throw new Error("Unexpected CSV parser response.");
      }
      parsed = result;
    } catch {
      throw new Error(`${file.role}: malformed CSV. No input values are included in this error.`);
    }
    const header = parsed.shift();
    if (!header || new Set(header.record).size !== header.record.length) throw new Error(`${file.role}: missing or duplicate headers.`);
    const headers = header.record;
    if (requiredHeaders[file.role].some(h => !headers.includes(h))) throw new Error(`${file.role}: missing required columns.`);
    if (!parsed.length || parsed.length > 2500) throw new Error(`${file.role}: expected 1–2,500 data rows.`);
    return {
      ...file, headers, byteLength: Buffer.byteLength(file.content), sha256: hashText(file.content),
      records: parsed.map((record, i) => ({
        recordNumber: i + 2, rawRecord: record.raw,
        data: Object.fromEntries(headers.map((header, index) => [header, record.record[index]!])),
      })),
    };
  });
}
export function batchFingerprint(files: PreparedFile[]): string {
  return hashText(`${TRANSFORM_VERSION}:${files.map(f => `${f.role}:${f.sha256}`).sort().join("|")}`);
}
export function nullableText(value: string | undefined): string | null {
  return value?.trim() || null;
}
export function accountIdentifier(value: string | undefined): string | null {
  const result = value?.trim().toUpperCase().replace(/[\s-]/g, "") ?? "";
  return /^[A-Z0-9]{4,40}$/.test(result) ? result : null;
}
export function custodianName(value: string | undefined): string | null {
  const text = value?.trim().toLowerCase();
  if (text === "fidelity") return "Fidelity";
  if (text === "schwab" || text === "charles schwab") return "Schwab";
  return null;
}
export function calendarDate(value: string | undefined): string | null {
  let text = value?.trim() ?? "";
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (us) text = `${us[3]}-${us[1]!.padStart(2, "0")}-${us[2]!.padStart(2, "0")}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.startsWith("0000")) return null;
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
}
/** SQL NUMERIC(20,2) string, with no floating-point conversion or silent rounding. */
export function decimalUsd(value: string | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!/^-?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text)) return null;
  const normalized = text.replace(/[$,]/g, "");
  const [whole, fraction = ""] = normalized.replace(/^-/, "").split(".");
  const cents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (cents >= 10n ** 20n) return null;
  return `${normalized.startsWith("-") && cents !== 0n ? "-" : ""}${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}
const registrations: Record<string, string> = {
  JTWROS: "Joint", JTTENWROS: "Joint", JOINTTENANTSWROS: "Joint", JOINT: "Joint",
  SEPIRA: "SEP IRA", SEP: "SEP IRA", IRATRADITIONAL: "IRA", TRADIRA: "IRA",
  CONTRIBUTORYIRA: "IRA", IRA: "IRA", INDIVIDUAL: "Individual", INDV: "Individual",
  ROTHIRA: "Roth IRA", ROTH: "Roth IRA", ROTHCONTRIBUTORYIRA: "Roth IRA",
  TRUSTREVOCABLE: "Trust", REVTRUST: "Trust", LIVINGTRUST: "Trust", TRUST: "Trust",
};
export function registration(value: string | undefined): string | null {
  return registrations[value?.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") ?? ""] ?? null;
}
export function taxSuffix(value: string | undefined, role: "fidelity" | "schwab"): string | null {
  const digits = value?.trim().replace(/[\s-]/g, "") ?? "";
  return (role === "fidelity" ? /^\d{9}$/ : /^\d{4}$/).test(digits) ? digits.slice(-4) : null;
}
export function transformAccount(role: "fidelity" | "schwab", row: Record<string, string>): { account: CleanAccount; issues: QualityIssue[] } {
  const map = columnMappings[role];
  const account: CleanAccount = {
    custodian: role === "fidelity" ? "Fidelity" : "Schwab",
    accountId: accountIdentifier(row[map.account_id]),
    accountName: nullableText(row[map.account_name]),
    accountType: registration(row[map.account_type]),
    totalValue: decimalUsd(row[map.total_value]),
    asOf: calendarDate(row[map.as_of]),
    repCode: nullableText(row[map.rep_code])?.toUpperCase() ?? null,
    taxIdLast4: taxSuffix(row[map.tax_id_last4], role),
  };
  const issues: QualityIssue[] = [];
  for (const [field, value] of Object.entries({
    account_id: account.accountId, account_name: account.accountName, account_type: account.accountType,
    total_value: account.totalValue, as_of: account.asOf, rep_code: account.repCode, tax_id_last4: account.taxIdLast4,
  })) if (value === null) issues.push({
    field, code: `invalid_${field}`, severity: "error",
    message: `Missing or unrecognized ${field}; retained in raw data and not replaced with a guessed value.`,
  });
  if (account.totalValue?.startsWith("-")) issues.push({
    field: "total_value", code: "negative_balance", severity: "warning",
    message: "Negative balance retained as a signed decimal; verify margin or debit activity.",
  });
  return { account, issues };
}
