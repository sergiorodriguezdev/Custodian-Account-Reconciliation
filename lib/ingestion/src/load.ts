import { randomUUID } from "node:crypto";
import { count, eq } from "drizzle-orm";
import {
  db, advisors, custodianAccounts, custodianAccountSources, financialAccounts, households,
  importBatches, ingestionIssues, rawRecords, repCodes, sourceFiles,
  type SourceRole,
} from "@workspace/db";
import {
  accountIdentifier, batchFingerprint, calendarDate, custodianName, nullableText,
  prepareFiles, registration, transformAccount, TRANSFORM_VERSION,
  type FileInput, type PreparedFile, type QualityIssue, type SourceRecord,
} from "./transform";

interface StoredRow extends SourceRecord { id: string; file: PreparedFile }
export interface BatchSummary {
  batchId: string;
  reused: boolean;
  sourceFiles: number;
  rawRecords: number;
  custodianAccounts: number;
  accountSourceLinks: number;
  households: number;
  financialAccounts: number;
  repCodes: number;
  qualityIssues: number;
}

export async function summarizeBatch(batchId: string, reused: boolean): Promise<BatchSummary> {
  const rows = async (table: typeof sourceFiles | typeof rawRecords | typeof custodianAccounts |
    typeof custodianAccountSources | typeof households | typeof financialAccounts | typeof repCodes | typeof ingestionIssues) => {
    const result = await db.select({ value: count() }).from(table).where(eq(table.batchId, batchId));
    return result[0]!.value;
  };
  return {
    batchId, reused,
    sourceFiles: await rows(sourceFiles), rawRecords: await rows(rawRecords),
    custodianAccounts: await rows(custodianAccounts), accountSourceLinks: await rows(custodianAccountSources),
    households: await rows(households), financialAccounts: await rows(financialAccounts),
    repCodes: await rows(repCodes), qualityIssues: await rows(ingestionIssues),
  };
}

/** Append-only and atomic. Repeating the same role/content/version set returns the existing batch. */
export async function loadFiles(inputs: FileInput[]): Promise<BatchSummary> {
  const files = prepareFiles(inputs);
  const fingerprint = batchFingerprint(files);
  const outcome = await db.transaction(async tx => {
    // Unique fingerprint also serializes concurrent identical imports.
    const [inserted] = await tx.insert(importBatches).values({
      fingerprint, transformVersion: TRANSFORM_VERSION,
    }).onConflictDoNothing({ target: importBatches.fingerprint }).returning({ id: importBatches.id });
    if (!inserted) {
      const [existing] = await tx.select({ id: importBatches.id }).from(importBatches).where(eq(importBatches.fingerprint, fingerprint));
      if (!existing) throw new Error("Unable to identify the existing import batch.");
      return { batchId: existing.id, reused: true };
    }
    const batchId = inserted.id;
    const byRole = new Map<SourceRole, StoredRow[]>();
    for (const file of files) {
      const fileId = randomUUID();
      await tx.insert(sourceFiles).values({
        id: fileId, batchId, role: file.role, fileName: file.fileName,
        sha256: file.sha256, content: file.content, byteLength: file.byteLength,
        rowCount: file.records.length, headers: file.headers,
      });
      const rows = file.records.map(row => ({ ...row, id: randomUUID(), file }));
      await tx.insert(rawRecords).values(rows.map(row => ({
        id: row.id, batchId, fileId, recordNumber: row.recordNumber, data: row.data, rawRecord: row.rawRecord,
      })));
      byRole.set(file.role, rows);
    }
    const issues: typeof ingestionIssues.$inferInsert[] = [];
    const issue = (row: StoredRow, details: QualityIssue) => issues.push({
      batchId, rawRecordId: row.id, ...details,
    });
    const invalid = (row: StoredRow, field: string, code = `invalid_${field}`) => issue(row, {
      field, code, severity: "error", message: `Missing, invalid or unresolved ${field}; original value retained in raw records.`,
    });
    const uniqueRows = (role: SourceRole, keyOf: (row: StoredRow) => string | null): StoredRow[] => {
      const groups = new Map<string, StoredRow[]>();
      for (const row of byRole.get(role)!) {
        const key = keyOf(row);
        if (key === null) { invalid(row, "identifier"); continue; }
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      const result: StoredRow[] = [];
      for (const group of groups.values()) {
        const conflicting = new Set(group.map(r => JSON.stringify(r.data))).size > 1;
        if (conflicting) {
          for (const row of group) issue(row, {
            field: "identifier", code: "conflicting_reference_key", severity: "error",
            message: "Conflicting rows share a reference key. All are retained in raw and quarantined from the cleaned reference table.",
          });
        } else {
          result.push(group[0]!);
          for (const row of group.slice(1)) issue(row, {
            field: "identifier", code: "duplicate_reference_row", severity: "info",
            message: "Repeated identical reference row retained in raw; represented once in the cleaned model.",
          });
        }
      }
      return result;
    };
    const householdRows = uniqueRows("households", row => nullableText(row.data.Id));
    const financialRows = uniqueRows("financialAccounts", row => nullableText(row.data.Id));
    const repRows = uniqueRows("repCodes", row => {
      const custodian = custodianName(row.data.custodian);
      const code = nullableText(row.data.rep_code)?.toUpperCase();
      return custodian && code ? `${custodian}:${code}` : null;
    });
    const names = [...new Set([
      ...householdRows.map(row => nullableText(row.data.Primary_Advisor__c)),
      ...repRows.map(row => nullableText(row.data.advisor_name)),
    ].filter((name): name is string => name !== null))];
    if (names.length) await tx.insert(advisors).values(names.map(advisorName => ({ advisorName }))).onConflictDoNothing();
    const advisorIndex = new Map((await tx.select().from(advisors)).map(row => [row.advisorName, row.id]));
    const householdIds = new Set<string>();
    for (const row of householdRows) {
      const householdId = row.data.Id!.trim();
      const createdDate = calendarDate(row.data.CreatedDate);
      if (!createdDate) invalid(row, "created_date");
      const householdName = nullableText(row.data.Name);
      if (!householdName) invalid(row, "household_name");
      const advisor = nullableText(row.data.Primary_Advisor__c);
      if (!advisor) invalid(row, "primary_advisor");
      await tx.insert(households).values({
        batchId, householdId, householdName,
        primaryAdvisorId: advisor ? advisorIndex.get(advisor) ?? null : null,
        primaryEmail: nullableText(row.data.Primary_Email__c), createdDate, rawRecordId: row.id,
      });
      householdIds.add(householdId);
    }
    for (const row of financialRows) {
      const accountId = accountIdentifier(row.data.Account_Number__c);
      const custodian = custodianName(row.data.Custodian__c);
      const household = nullableText(row.data.Household__c);
      const householdId = household && householdIds.has(household) ? household : null;
      const accountType = registration(row.data.Registration_Type__c);
      if (!accountId) invalid(row, "account_id");
      if (!custodian) invalid(row, "custodian");
      if (!householdId) invalid(row, "household_id", "unresolved_household");
      if (!accountType) invalid(row, "account_type");
      await tx.insert(financialAccounts).values({
        batchId, financialAccountId: row.data.Id!.trim(), householdId,
        custodian, accountId, accountType, status: nullableText(row.data.Status__c),
        notes: row.data.Notes__c!, rawRecordId: row.id,
      });
    }
    const repAdvisors = new Map<string, string>();
    for (const row of repRows) {
      const name = nullableText(row.data.advisor_name);
      const advisorId = name ? advisorIndex.get(name) : undefined;
      if (!advisorId) { invalid(row, "advisor_name"); continue; }
      const custodian = custodianName(row.data.custodian)!;
      const repCode = row.data.rep_code!.trim().toUpperCase();
      await tx.insert(repCodes).values({ batchId, custodian, repCode, advisorId, rawRecordId: row.id });
      repAdvisors.set(`${custodian}:${repCode}`, advisorId);
    }
    for (const role of ["fidelity", "schwab"] as const) {
      const groups = new Map<string, { row: StoredRow; clean: ReturnType<typeof transformAccount> }[]>();
      for (const row of byRole.get(role)!) {
        const clean = transformAccount(role, row.data);
        for (const details of clean.issues) issue(row, details);
        if (!clean.account.accountId) continue; // Raw + issue retained, not a fabricated clean identity.
        groups.set(clean.account.accountId, [...(groups.get(clean.account.accountId) ?? []), { row, clean }]);
      }
      for (const group of groups.values()) {
        const conflicting = new Set(group.map(item => JSON.stringify(item.row.data))).size > 1;
        if (conflicting) {
          for (const item of group) issue(item.row, {
            field: "account_id", code: "conflicting_custodian_snapshot", severity: "error",
            message: "Different source rows share the same account and custodian within this batch. No arbitrary snapshot was selected.",
          });
          continue;
        }
        const first = group[0]!;
        const { account } = first.clean;
        const advisorId = account.repCode ? repAdvisors.get(`${account.custodian}:${account.repCode}`) ?? null : null;
        if (!advisorId) for (const item of group) invalid(item.row, "rep_code", "unmapped_rep_code");
        for (const item of group.slice(1)) issue(item.row, {
          field: "account_id", code: "duplicate_custodian_row", severity: "info",
          message: "Exact duplicate retained in raw and linked to the same cleaned account; not counted twice.",
        });
        const id = randomUUID();
        await tx.insert(custodianAccounts).values({
          ...account, accountId: account.accountId!, id, batchId, advisorId,
          qualityStatus: first.clean.issues.length || !advisorId ? "needs_review" : "valid",
        });
        await tx.insert(custodianAccountSources).values(group.map(({ row }) => ({
          batchId, custodianAccountId: id, rawRecordId: row.id,
        })));
      }
    }
    // Bound parameter counts even when many fields in every input row are invalid.
    for (let i = 0; i < issues.length; i += 500) await tx.insert(ingestionIssues).values(issues.slice(i, i + 500));
    return { batchId, reused: false };
  });
  return summarizeBatch(outcome.batchId, outcome.reused);
}
