import { date, foreignKey, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { importBatches } from "./raw-batches";
import { rawRecords } from "./raw-records";
import { advisors, coreSchema } from "./clean-advisors";

export const households = coreSchema.table("households", {
  batchId: uuid("batch_id").notNull().references(() => importBatches.id),
  householdId: text("household_id").notNull(),
  householdName: text("household_name"),
  primaryAdvisorId: uuid("primary_advisor_id").references(() => advisors.id),
  primaryEmail: text("primary_email"),
  createdDate: date("created_date", { mode: "string" }),
  rawRecordId: uuid("raw_record_id").notNull().unique(),
}, t => [
  primaryKey({ columns: [t.batchId, t.householdId] }),
  foreignKey({ name: "households_raw_lineage_fk", columns: [t.batchId, t.rawRecordId], foreignColumns: [rawRecords.batchId, rawRecords.id] }),
]);
