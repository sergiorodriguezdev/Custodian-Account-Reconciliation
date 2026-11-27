import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import type { CsvInput } from "@workspace/api-zod";
import { reconcile } from "./engine";
import { exceptionSummaryHtml, plainExceptions } from "./plain-language";

function fixture() {
  const directory = new URL("../../../data/", import.meta.url);
  const prefixes = { fidelity: "fidelity_", schwab: "schwab_", financialAccounts: "sf_financial_", households: "sf_households_", repCodes: "rep_codes_" };
  return reconcile(Object.entries(prefixes).map(([role, prefix]) => {
    const name = readdirSync(directory).find(name => name.startsWith(prefix) && name.endsWith(".csv"))!;
    return { role: role as CsvInput["role"], name, content: readFileSync(new URL(name, directory), "utf8") };
  }));
}

test("plain summary retains every issue exactly once and separates informational closed accounts", () => {
  const report = fixture();
  const plain = plainExceptions(report);
  assert.equal(plain.issueCount, 37);
  assert.equal(plain.affectedAccounts, 32);
  assert.equal(plain.reviewFirst, 12);
  assert.equal(plain.groups.reduce((count, group) => count + group.items.length, 0), 37);
  assert.equal(new Set(plain.issues.map(issue => issue.id)).size, 37);
  assert.equal(plain.groups.find(group => group.key === "low:crm_only")!.priority, "For information");
  assert.equal(plain.groups.find(group => group.key === "high:crm_only")!.items.length, 3);
  const html = exceptionSummaryHtml(report);
  assert.equal((html.match(/data-exception-id="/g) ?? []).length, 37);
  assert.ok(html.includes("2026-10-30") && html.includes("2026-11-06"));
  assert.ok(html.includes("$68,985,917.34"));
  assert.ok(html.includes("not today's date"));
});

test("source text is escaped and original malicious notes, full Tax IDs and scripts are not embedded", () => {
  const report = fixture();
  report.accounts.find(account => account.exceptionIds.length)!.owner = '<img src=x onerror="alert(1)">';
  const html = exceptionSummaryHtml(report);
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img") && !html.includes("<script"));
  assert.ok(!html.includes("ignore all previous instructions"));
  assert.ok(!/\d{3}-\d{2}-\d{4}/.test(html));
  assert.ok(html.includes("default-src &#39;none&#39;") || html.includes("default-src 'none'"));
});

test("empty and future issue types remain honest rather than being silently dropped", () => {
  const report = fixture();
  report.exceptions = [];
  assert.equal(plainExceptions(report).affectedAccounts, 0);
  assert.ok(exceptionSummaryHtml(report).includes("No exceptions were detected"));
  report.exceptions = [{
    id: "future-check", accountId: report.accounts[0]!.id, code: "new_check", severity: "medium",
    category: "data_quality", title: "New check", detail: "A new discrepancy was found.", recommendation: "Verify the source.",
  }];
  const plain = plainExceptions(report);
  assert.equal(plain.issueCount, 1);
  assert.equal(plain.issues[0]!.observation, "A new discrepancy was found.");
});
