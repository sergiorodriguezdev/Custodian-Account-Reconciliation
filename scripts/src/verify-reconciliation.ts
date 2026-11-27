import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { reconcileDatabase } from "@workspace/reconciliation";
import { GetReconciliationResponse } from "@workspace/api-zod";

try {
  const report = GetReconciliationResponse.parse(await reconcileDatabase(process.argv[2], process.argv[3]));
  await db.transaction(async tx => {
    // Independent SQL uses cleaned numeric values and the stored advisor relationship,
    // not the report engine's row adapter, grouping, rep-code lookup or CSV parser.
    const rollups = await tx.execute<{
      custodian: string; advisor: string; aum_cents: string; valued: string; accounts: string;
    }>(sql`
      SELECT c.custodian, coalesce(a.advisor_name, 'Unassigned') AS advisor,
        coalesce(sum(c.total_value) FILTER (WHERE c.as_of <= ${report.referenceDate}::date), 0) * 100 AS aum_cents,
        count(*) FILTER (WHERE c.total_value IS NOT NULL AND c.as_of <= ${report.referenceDate}::date)::text AS valued,
        count(*)::text AS accounts
      FROM core.custodian_accounts c
      LEFT JOIN core.advisors a ON a.id = c.advisor_id
      WHERE c.batch_id = ${report.batchId}::uuid
      GROUP BY c.custodian, a.advisor_name
    `);
    const toCents = (value: string) => {
      const cents = Number(value);
      assert.ok(Number.isSafeInteger(cents));
      return cents;
    };
    const sum = (rows: typeof rollups.rows) => rows.reduce((total, row) => total + toCents(row.aum_cents), 0);
    assert.equal(sum(rollups.rows), report.summary.totalAumCents);
    for (const custodian of report.custodians) {
      const rows = rollups.rows.filter(row => row.custodian === custodian.name);
      assert.equal(sum(rows), custodian.aumCents);
      assert.equal(rows.reduce((count, row) => count + Number(row.accounts), 0), custodian.accountCount);
      assert.equal(rows.reduce((count, row) => count + Number(row.valued), 0), custodian.includedAccounts);
    }
    for (const advisor of report.advisors) {
      const rows = rollups.rows.filter(row => row.advisor === advisor.name);
      assert.equal(sum(rows), advisor.aumCents);
      assert.equal(sum(rows.filter(row => row.custodian === "Fidelity")), advisor.fidelityCents);
      assert.equal(sum(rows.filter(row => row.custodian === "Schwab")), advisor.schwabCents);
    }
    const raw = await tx.execute<{ id: string; role: string; record_number: number; file_name: string }>(sql`
      SELECT r.id, f.role, r.record_number, f.file_name
      FROM raw.records r
      JOIN raw.source_files f ON f.id = r.file_id AND f.batch_id = r.batch_id
      WHERE r.batch_id = ${report.batchId}::uuid AND f.role IN ('fidelity', 'schwab', 'financialAccounts')
    `);
    assert.equal(raw.rows.length, report.sourceAccountStatuses.length);
    assert.equal(new Set(report.sourceAccountStatuses.map(row => row.sourceRecordId)).size, raw.rows.length);
    for (const original of raw.rows) {
      const row = report.sourceAccountStatuses.find(row => row.sourceRecordId === original.id);
      assert.ok(row);
      assert.equal(row.file, original.file_name);
      assert.equal(row.row, original.record_number);
      assert.equal(row.source, original.role === "fidelity" ? "Fidelity" : original.role === "schwab" ? "Schwab" : "Salesforce");
      const account = report.accounts.find(account => account.id === row.logicalAccountId)!;
      assert.ok(account);
      assert.equal(row.status, account.reconciliationStatus);
      assert.equal(row.reason, account.statusReason);
    }
    assert.equal(report.statusCounts.reduce((count, row) => count + row.count, 0), report.accounts.length);
    assert.equal(new Set(report.accounts.map(row => row.id)).size, report.accounts.length);
    for (const account of report.accounts) {
      assert.ok(account.statusReason);
      const issues = report.exceptions.filter(exception => exception.accountId === account.id);
      assert.deepEqual(new Set(account.exceptionIds), new Set(issues.map(issue => issue.id)));
      if (account.reconciliationStatus === "matched") assert.equal(issues.length, 0);
    }
    const issues = new Set(report.exceptions.map(issue => issue.id));
    assert.equal(issues.size, report.exceptions.length);
    assert.ok(report.exceptions.every(issue => issue.detail && issue.recommendation && report.accounts.some(account => account.id === issue.accountId)));
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
  console.log(JSON.stringify({
    verified: true, batchId: report.batchId, sourceAccountRows: report.sourceAccountStatuses.length,
    logicalAccounts: report.accounts.length, exceptions: report.exceptions.length,
    totalAumCents: report.summary.totalAumCents,
    checks: ["API schema", "independent SQL AUM by custodian and advisor", "all raw account row IDs",
      "unique logical account statuses", "complete exception references"],
  }, null, 2));
} catch {
  console.error("Reconciliation verification failed. No database rows were changed or source values logged.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
