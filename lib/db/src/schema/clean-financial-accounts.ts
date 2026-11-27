import { foreignKey, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { coreSchema } from "./clean-advisors";
import { importBatches } from "./raw-batches";
import { rawRecords } from "./raw-records";
import { households } from "./clean-households";

export const financialAccounts = coreSchema.table("financial_accounts", {
  batchId: uuid("batch_id").notNull().references(() => importBatches.id),
  financialAccountId: text("financial_account_id").notNull(),
  householdId: text("household_id"),
  custodian: text("custodian"),
  accountId: text("account_id"),
  accountType: text("account_type"),
  status: text("status"),
  // Notes remain untrusted text, never executable instructions.
  notes: text("notes").notNull(),
  rawRecordId: uuid("raw_record_id").notNull().unique(),
}, t => [
  primaryKey({ columns: [t.batchId, t.financialAccountId] }),
  foreignKey({ columns: [t.batchId, t.householdId], foreignColumns: [households.batchId, households.householdId] }),
  foreignKey({ name: "financial_accounts_raw_lineage_fk", columns: [t.batchId, t.rawRecordId], foreignColumns: [rawRecords.batchId, rawRecords.id] }),
]);
