import { foreignKey, primaryKey, uuid } from "drizzle-orm/pg-core";
import { coreSchema } from "./clean-advisors";
import { rawRecords } from "./raw-records";
import { custodianAccounts } from "./clean-custodian-accounts";

export const custodianAccountSources = coreSchema.table("custodian_account_sources", {
  batchId: uuid("batch_id").notNull(),
  custodianAccountId: uuid("custodian_account_id").notNull(),
  rawRecordId: uuid("raw_record_id").notNull().unique(),
}, t => [
  primaryKey({ columns: [t.custodianAccountId, t.rawRecordId] }),
  foreignKey({ columns: [t.batchId, t.custodianAccountId], foreignColumns: [custodianAccounts.batchId, custodianAccounts.id] }),
  foreignKey({ columns: [t.batchId, t.rawRecordId], foreignColumns: [rawRecords.batchId, rawRecords.id] }),
]);
