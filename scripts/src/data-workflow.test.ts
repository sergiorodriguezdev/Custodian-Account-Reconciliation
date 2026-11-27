import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CsvInput } from "@workspace/api-zod";
import { reconcile } from "@workspace/reconciliation/engine";
import { runDataWorkflow, DataWorkflowError } from "./data-workflow";
import { publishReports } from "./report-output";

const batchId = "11111111-1111-4111-8111-111111111111";
function fixture() {
  const directory = new URL("../../data/", import.meta.url);
  const prefixes = { fidelity: "fidelity_", schwab: "schwab_", financialAccounts: "sf_financial_", households: "sf_households_", repCodes: "rep_codes_" };
  const report = reconcile(Object.entries(prefixes).map(([role, prefix]) => {
    const name = readdirSync(directory).find(name => name.startsWith(prefix) && name.endsWith(".csv"))!;
    return { role: role as CsvInput["role"], name, content: readFileSync(new URL(name, directory), "utf8") };
  }));
  report.sourceKind = "database";
  report.batchId = batchId;
  return report;
}
const imported = {
  batchId, reused: false, sourceFiles: 5, rawRecords: 170, custodianAccounts: 64,
  accountSourceLinks: 65, households: 34, financialAccounts: 63, repCodes: 8, qualityIssues: 4,
};
for (const reused of [false, true]) test(`load workflow reconciles the exact returned batch and publishes after completion (reused=${reused})`, async () => {
  const events: string[] = [];
  const report = fixture();
  await runDataWorkflow({
    load: async () => { events.push("load"); return { ...imported, reused }; },
    reconcile: async id => { assert.equal(id, batchId); events.push("reconcile"); return report; },
    publish: async value => { assert.equal(value, report); events.push("publish"); return { runDirectory: "run", latestDirectory: "latest" }; },
  });
  assert.deepEqual(events, ["load", "reconcile", "publish"]);
});

test("failures stop later stages, retain the committed batch ID and do not leak source errors", async () => {
  for (const failure of ["import", "reconciliation", "report publication"] as const) {
    const events: string[] = [];
    await assert.rejects(runDataWorkflow({
      load: async () => { events.push("import"); if (failure === "import") throw new Error("private source row"); return imported; },
      reconcile: async () => { events.push("reconciliation"); if (failure === "reconciliation") throw new Error("private source row"); return fixture(); },
      publish: async () => { events.push("report publication"); throw new Error("private source row"); },
    }), (error: unknown) => {
      assert.ok(error instanceof DataWorkflowError);
      assert.equal(error.stage, failure);
      assert.equal(error.batchId, failure === "import" ? null : batchId);
      assert.ok(!error.message.includes("private source row"));
      return true;
    });
    assert.equal(events.at(-1), failure);
  }
});

test("a mismatched report batch is rejected before publication", async () => {
  const report = fixture();
  report.batchId = "22222222-2222-4222-8222-222222222222";
  let published = false;
  await assert.rejects(runDataWorkflow({
    load: async () => imported, reconcile: async () => report,
    publish: async () => { published = true; return { runDirectory: "", latestDirectory: "" }; },
  }), DataWorkflowError);
  assert.equal(published, false);
});

test("report publication is complete, hashed, versioned, retry-safe, and preserves latest on a real write failure", async () => {
  const directory = await mkdtemp(join(tmpdir(), "accord-workflow-"));
  try {
    const report = fixture();
    const first = await publishReports(report, directory);
    const originalLatest = await realpath(first.latestDirectory);
    const manifest = JSON.parse(await readFile(join(originalLatest, "manifest.json"), "utf8"));
    assert.equal(manifest.status, "complete");
    assert.equal(manifest.batchId, batchId);
    assert.equal(manifest.files.length, 7);
    for (const file of manifest.files) {
      const content = await readFile(join(originalLatest, file.name));
      assert.equal(createHash("sha256").update(content).digest("hex"), file.sha256);
      assert.equal(content.length, file.bytes);
    }
    const blockedBatch = "22222222-2222-4222-8222-222222222222";
    await writeFile(join(directory, "runs", blockedBatch), "This path intentionally blocks a directory in this test.");
    await assert.rejects(publishReports({ ...report, batchId: blockedBatch }, directory));
    assert.equal(await realpath(first.latestDirectory), originalLatest);
    const second = await publishReports(report, directory);
    assert.notEqual(second.runDirectory, first.runDirectory);
    assert.equal(await realpath(second.latestDirectory), second.runDirectory);
    assert.equal(await readFile(join(originalLatest, "manifest.json"), "utf8"), `${JSON.stringify(manifest, null, 2)}\n`);
    assert.ok((await readdir(directory)).every(name => !name.startsWith(".pending-") && !name.startsWith(".latest-")));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
