import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import {
  db, pool, importBatches, sourceFiles, rawRecords, custodianAccounts,
  custodianAccountSources, financialAccounts, households, repCodes,
} from "@workspace/db";
import { batchFingerprint, hashText, prepareFiles, readSourceDirectory, transformAccount } from "@workspace/ingestion";

try {
  const files = prepareFiles(await readSourceDirectory(fileURLToPath(new URL("../../data/", import.meta.url))));
  const fingerprint = batchFingerprint(files);
  const result = await db.transaction(async tx => {
    const [batch] = await tx.select().from(importBatches).where(eq(importBatches.fingerprint, fingerprint));
    assert.ok(batch, "Load the data before verifying it.");
    const storedFiles = await tx.select().from(sourceFiles).where(eq(sourceFiles.batchId, batch.id));
    const storedRows = await tx.select().from(rawRecords).where(eq(rawRecords.batchId, batch.id));
    assert.equal(storedFiles.length, files.length);
    for (const file of files) {
      const stored = storedFiles.find(row => row.role === file.role)!;
      assert.ok(stored);
      assert.equal(stored.content, file.content, "Raw file text must match exactly.");
      assert.equal(hashText(stored.content), file.sha256);
      assert.equal(stored.byteLength, Buffer.byteLength(file.content));
      assert.deepEqual(stored.headers, file.headers);
      const rows = storedRows.filter(row => row.fileId === stored.id).sort((a, b) => a.recordNumber - b.recordNumber);
      assert.equal(rows.length, file.records.length);
      for (let i = 0; i < rows.length; i++) {
        assert.equal(rows[i]!.recordNumber, file.records[i]!.recordNumber);
        assert.deepEqual(rows[i]!.data, file.records[i]!.data, "Every raw string value must match.");
        assert.equal(rows[i]!.rawRecord, file.records[i]!.rawRecord);
      }
    }
    const cleaned = await tx.select().from(custodianAccounts).where(eq(custodianAccounts.batchId, batch.id));
    const links = await tx.select().from(custodianAccountSources).where(eq(custodianAccountSources.batchId, batch.id));
    const rowIndex = new Map(storedRows.map(row => [row.id, row]));
    for (const link of links) {
      const clean = cleaned.find(row => row.id === link.custodianAccountId)!;
      const raw = rowIndex.get(link.rawRecordId)!;
      const file = storedFiles.find(file => file.id === raw.fileId)!;
      assert.ok(file.role === "fidelity" || file.role === "schwab");
      const expected = transformAccount(file.role, raw.data).account;
      for (const field of ["custodian", "accountId", "accountName", "accountType", "totalValue", "asOf", "repCode", "taxIdLast4"] as const) {
        assert.equal(clean[field], expected[field], `Clean ${field} must match the declared mapping.`);
      }
      assert.ok(clean.taxIdLast4 === null || /^\d{4}$/.test(clean.taxIdLast4));
    }
    const householdRows = await tx.select().from(households).where(eq(households.batchId, batch.id));
    const financialRows = await tx.select().from(financialAccounts).where(eq(financialAccounts.batchId, batch.id));
    const repRows = await tx.select().from(repCodes).where(eq(repCodes.batchId, batch.id));
    assert.equal(householdRows.length, files.find(file => file.role === "households")!.records.length);
    assert.equal(financialRows.length, files.find(file => file.role === "financialAccounts")!.records.length);
    assert.equal(repRows.length, files.find(file => file.role === "repCodes")!.records.length);
    const [total] = await tx.select({
      value: sql<string>`sum(${custodianAccounts.totalValue})::text`,
    }).from(custodianAccounts).where(eq(custodianAccounts.batchId, batch.id));
    assert.equal(cleaned.length, 64);
    assert.equal(links.length, 65);
    assert.equal(storedRows.length, 170);
    assert.equal(total!.value, "68985917.34");
    return {
      rawFiles: storedFiles.length, rawRows: storedRows.length, cleanCustodianAccounts: cleaned.length,
      lineageLinks: links.length, households: householdRows.length, financialAccounts: financialRows.length,
      repCodes: repRows.length, exactNetValue: total!.value,
      rawPreservedExactly: true, cleanedMappingsVerified: true,
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
  console.info(JSON.stringify(result, null, 2));
} catch {
  console.error("Database verification failed. No source values were logged and no database records were changed.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
