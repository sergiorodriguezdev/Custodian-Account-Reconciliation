import { parse } from "csv-parse/sync";
import { createHash } from "node:crypto";
import type { CsvInput } from "@workspace/api-zod";

export class InputError extends Error {}
export type Row = Record<string, string>;
export interface ParsedFile {
  role: CsvInput["role"];
  name: string;
  hash: string;
  rows: Row[];
}

const columns: Record<CsvInput["role"], string[]> = {
  fidelity: ["Acct Number", "Registration", "Primary Owner", "Joint Owner", "Tax ID", "Market Value", "As Of", "Rep Code"],
  schwab: ["account_id", "account_title", "account_type", "total_value", "value_date", "advisor_code", "ssn_last4"],
  financialAccounts: ["Id", "Household__c", "Account_Number__c", "Custodian__c", "Registration_Type__c", "Status__c", "Notes__c"],
  households: ["Id", "Name", "Primary_Advisor__c", "Primary_Email__c", "CreatedDate"],
  repCodes: ["rep_code", "custodian", "advisor_name"],
};

export function parseFiles(files: CsvInput[]): Map<CsvInput["role"], ParsedFile> {
  const parsed = new Map<CsvInput["role"], ParsedFile>();
  for (const file of files) {
    if (parsed.has(file.role)) throw new InputError(`Upload only one file for ${file.role}.`);
    if (Buffer.byteLength(file.content) > 1_500_000) throw new InputError(`${file.role}: file exceeds the 1.5 MB limit.`);
    let records: string[][];
    try {
      records = parse(file.content, {
        bom: true, skip_empty_lines: true, trim: true, max_record_size: 20000,
        relax_column_count: false,
      });
    } catch {
      // Parser messages can include the original row (and sensitive fields).
      throw new InputError(`${file.role}: malformed CSV. Check quoting, column counts, and record size.`);
    }
    const headers = records.shift();
    if (!headers || new Set(headers).size !== headers.length) throw new InputError(`${file.role}: missing or duplicate column headers.`);
    const missing = columns[file.role].filter(c => !headers.includes(c));
    if (missing.length) throw new InputError(`${file.role}: missing columns: ${missing.join(", ")}.`);
    if (!records.length || records.length > 2500) throw new InputError(`${file.role}: provide between 1 and 2,500 data rows.`);
    const rows = records.map(record => Object.fromEntries(headers.map((key, i) => [key, record[i] ?? ""])));
    parsed.set(file.role, {
      role: file.role,
      // Display name only, never used as a filesystem path.
      name: file.name.replace(/[\u0000-\u001f\u007f]/g, "").split(/[\\/]/).pop() || `${file.role}.csv`,
      hash: createHash("sha256").update(file.content).digest("hex"),
      rows,
    });
  }
  for (const role of Object.keys(columns) as CsvInput["role"][]) {
    if (!parsed.has(role)) throw new InputError(`Missing the ${role} file.`);
  }
  return parsed;
}

/** Remove only known formatting characters; never strip arbitrary punctuation. */
export function normalizeAccount(value: string): string | null {
  const result = value.trim().toUpperCase().replace(/[\s-]/g, "");
  return /^[A-Z0-9]{4,40}$/.test(result) ? result : null;
}

export function parseMoney(value: string): number | null {
  const text = value.trim();
  // No exponent notation, NaN, rounding, partial parses or European separators.
  if (!/^-?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text)) return null;
  const cleaned = text.replace(/[$,]/g, "");
  const negative = cleaned.startsWith("-");
  const [whole, fraction = ""] = cleaned.replace(/^-/, "").split(".");
  const cents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
  const signed = negative ? -cents : cents;
  if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) return null;
  return Number(signed);
}

export function isoDate(value: string): string | null {
  let text = value.trim();
  const us = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (us) text = `${us[3]}-${us[1]}-${us[2]}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(`${text}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}

export function normalizeCustodian(value: string): string {
  const label = value.trim().toLowerCase();
  if (label === "fidelity") return "Fidelity";
  if (label === "schwab" || label === "charles schwab") return "Schwab";
  return value.trim() || "Unknown";
}

const registrations: Record<string, string> = {
  JTWROS: "Joint", JTTENWROS: "Joint", JOINTTENANTSWROS: "Joint", JOINT: "Joint",
  SEPIRA: "SEP IRA", SEP: "SEP IRA",
  IRATRADITIONAL: "IRA", TRADIRA: "IRA", CONTRIBUTORYIRA: "IRA", IRA: "IRA",
  INDIVIDUAL: "Individual", INDV: "Individual",
  ROTHIRA: "Roth IRA", ROTH: "Roth IRA", ROTHCONTRIBUTORYIRA: "Roth IRA",
  TRUSTREVOCABLE: "Trust", REVTRUST: "Trust", LIVINGTRUST: "Trust", TRUST: "Trust",
};
export function normalizeRegistration(value: string): string | null {
  return registrations[value.toUpperCase().replace(/[^A-Z0-9]/g, "")] ?? null;
}

export function safeSum(values: number[]): number {
  const result = values.reduce((sum, value) => sum + BigInt(value), 0n);
  if (result > BigInt(Number.MAX_SAFE_INTEGER) || result < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new InputError("Combined balances exceed the supported exact-cent range.");
  }
  return Number(result);
}

/** Tokens are suggestions/validation signals, never identity proof or auto-matches. */
export function nameTokens(value: string): string[] {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z ]/g, " ").split(/\s+/)
    .filter(t => t && !["household", "trust", "family", "the", "and", "jt", "ten", "revocable", "living", "jtwros"].includes(t));
}
