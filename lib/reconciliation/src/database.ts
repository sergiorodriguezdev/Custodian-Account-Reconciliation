import { desc, eq } from "drizzle-orm";
import {
  db, importBatches, sourceFiles, rawRecords, custodianAccounts, custodianAccountSources,
  financialAccounts, households, repCodes, advisors,
} from "@workspace/db";
import type { CsvInput, ReconciliationReport } from "@workspace/api-zod";
import { adaptCustodianFile, reconcileNormalized } from "./engine";
import { InputError, parseMoney, type ParsedFile, type Row } from "./inputs";
import { primaryName } from "./matching";

export class MissingBatchError extends Error {}

/** Read one consistent warehouse snapshot. No stored rows are updated or repaired. */
export async function reconcileDatabase(batchId?: string, referenceDate?: string): Promise<ReconciliationReport> {
  if (batchId && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(batchId)) {
    throw new InputError("Batch ID must be a UUID.");
  }
  return db.transaction(async tx => {
    const batchQuery = tx.select().from(importBatches);
    const [batch] = batchId
      ? await batchQuery.where(eq(importBatches.id, batchId)).limit(1)
      : await batchQuery.orderBy(desc(importBatches.importedAt), desc(importBatches.id)).limit(1);
    if (!batch) throw new MissingBatchError("No matching imported database batch. Load the five data files first.");
    const files = await tx.select({
      id: sourceFiles.id, role: sourceFiles.role, fileName: sourceFiles.fileName,
      sha256: sourceFiles.sha256, rowCount: sourceFiles.rowCount,
    }).from(sourceFiles).where(eq(sourceFiles.batchId, batch.id));
    const raw = await tx.select().from(rawRecords).where(eq(rawRecords.batchId, batch.id));
    const cleanAccounts = await tx.select().from(custodianAccounts).where(eq(custodianAccounts.batchId, batch.id));
    const links = await tx.select().from(custodianAccountSources).where(eq(custodianAccountSources.batchId, batch.id));
    const cleanCrm = await tx.select().from(financialAccounts).where(eq(financialAccounts.batchId, batch.id));
    const cleanHouseholds = await tx.select().from(households).where(eq(households.batchId, batch.id));
    const cleanReps = await tx.select().from(repCodes).where(eq(repCodes.batchId, batch.id));
    const advisorRows = await tx.select().from(advisors);
    const advisorNames = new Map(advisorRows.map(row => [row.id, row.advisorName]));
    const crmByRaw = new Map(cleanCrm.map(row => [row.rawRecordId, row]));
    const householdByRaw = new Map(cleanHouseholds.map(row => [row.rawRecordId, row]));
    const repByRaw = new Map(cleanReps.map(row => [row.rawRecordId, row]));
    const coreById = new Map(cleanAccounts.map(row => [row.id, row]));
    const coreByRaw = new Map(links.map(link => [link.rawRecordId, coreById.get(link.custodianAccountId)!]));
    const provenance = new Map<string, string>();
    const parsed = new Map<CsvInput["role"], ParsedFile>();
    for (const file of files) {
      const records = raw.filter(row => row.fileId === file.id).sort((a, b) => a.recordNumber - b.recordNumber);
      if (records.length !== file.rowCount) throw new Error("Database source row count does not match its manifest.");
      const rows: Row[] = records.map(record => {
        provenance.set(`${file.role}:${record.recordNumber}`, record.id);
        const original = record.data;
        const crm = crmByRaw.get(record.id);
        if (crm) return {
          ...original, Id: crm.financialAccountId, Household__c: crm.householdId ?? original.Household__c!,
          Account_Number__c: crm.accountId ?? original.Account_Number__c!,
          Custodian__c: crm.custodian ?? original.Custodian__c!,
          Registration_Type__c: crm.accountType ?? original.Registration_Type__c!,
          Status__c: crm.status ?? "", Notes__c: crm.notes,
        };
        const household = householdByRaw.get(record.id);
        if (household) return {
          ...original, Id: household.householdId, Name: household.householdName ?? "",
          Primary_Advisor__c: household.primaryAdvisorId ? advisorNames.get(household.primaryAdvisorId) ?? "" : "",
          CreatedDate: household.createdDate ?? "",
        };
        const rep = repByRaw.get(record.id);
        if (rep) return {
          ...original, rep_code: rep.repCode, custodian: rep.custodian,
          advisor_name: advisorNames.get(rep.advisorId) ?? "",
        };
        // Quarantined/missing clean records remain in the account coverage universe.
        // They are checked using the unchanged raw values instead of silently disappearing.
        return { ...original };
      });
      parsed.set(file.role, { role: file.role, name: file.fileName, hash: file.sha256, rows });
    }
    for (const role of ["fidelity", "schwab", "financialAccounts", "households", "repCodes"] as const) {
      if (!parsed.has(role)) throw new MissingBatchError("The database batch does not contain all five required source roles.");
    }
    const custodianRows = (["fidelity", "schwab"] as const).flatMap(role => {
      const file = parsed.get(role)!;
      return adaptCustodianFile(file, role === "fidelity" ? "Fidelity" : "Schwab").map(row => {
        const rawId = provenance.get(`${role}:${row.row}`)!;
        const core = coreByRaw.get(rawId);
        if (!core) return row;
        const balance = core.totalValue === null ? null : parseMoney(core.totalValue);
        if (core.totalValue !== null && balance === null) throw new InputError("A warehouse balance exceeds the report's supported exact-cent range.");
        return {
          ...row, number: core.accountId, owner: role === "fidelity" ? primaryName(core.accountName ?? "") : core.accountName ?? "",
          registration: core.accountType ?? row.registration, rep: core.repCode ?? "", date: core.asOf, balance,
        };
      });
    });
    const report = reconcileNormalized(parsed, custodianRows, referenceDate, "PostgreSQL assessment batch");
    report.sourceKind = "database";
    report.batchId = batch.id;
    for (const row of report.sourceAccountStatuses) {
      const role = row.source === "Fidelity" ? "fidelity" : row.source === "Schwab" ? "schwab" : "financialAccounts";
      row.sourceRecordId = provenance.get(`${role}:${row.row}`) ?? null;
      if (!row.sourceRecordId) throw new Error("A source account status lost its raw database lineage.");
    }
    return report;
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
