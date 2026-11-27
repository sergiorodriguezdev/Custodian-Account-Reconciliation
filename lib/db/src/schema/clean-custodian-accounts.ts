import { check, date, index, numeric, text, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { advisors, coreSchema } from "./clean-advisors";
import { importBatches } from "./raw-batches";

/** Grain: one custodian account snapshot per import batch, not one table per file. */
export const custodianAccounts = coreSchema.table("custodian_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id").notNull().references(() => importBatches.id),
  custodian: text("custodian", { enum: ["Fidelity", "Schwab"] }).notNull(),
  accountId: text("account_id").notNull(),
  accountName: text("account_name"),
  accountType: text("account_type"),
  totalValue: numeric("total_value", { precision: 20, scale: 2 }),
  asOf: date("as_of", { mode: "string" }),
  repCode: text("rep_code"),
  taxIdLast4: varchar("tax_id_last4", { length: 4 }),
  advisorId: uuid("advisor_id").references(() => advisors.id),
  qualityStatus: text("quality_status", { enum: ["valid", "needs_review"] }).notNull(),
}, t => [
  unique("custodian_accounts_snapshot_unique").on(t.batchId, t.custodian, t.accountId),
  unique("custodian_accounts_batch_id_unique").on(t.batchId, t.id),
  index("custodian_accounts_history_idx").on(t.custodian, t.accountId, t.asOf),
  check("custodian_accounts_tax_suffix_check", sql`${t.taxIdLast4} IS NULL OR ${t.taxIdLast4} ~ '^[0-9]{4}$'`),
  check("custodian_accounts_custodian_check", sql`${t.custodian} IN ('Fidelity','Schwab')`),
  check("custodian_accounts_quality_check", sql`${t.qualityStatus} IN ('valid','needs_review')`),
  check("custodian_accounts_key_check", sql`${t.accountId} ~ '^[A-Z0-9]{4,40}$'`),
]);
