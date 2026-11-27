import { foreignKey, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { advisors, coreSchema } from "./clean-advisors";
import { importBatches } from "./raw-batches";
import { rawRecords } from "./raw-records";

export const repCodes = coreSchema.table("rep_codes", {
  batchId: uuid("batch_id").notNull().references(() => importBatches.id),
  custodian: text("custodian").notNull(),
  repCode: text("rep_code").notNull(),
  advisorId: uuid("advisor_id").notNull().references(() => advisors.id),
  rawRecordId: uuid("raw_record_id").notNull().unique(),
}, t => [
  primaryKey({ columns: [t.batchId, t.custodian, t.repCode] }),
  foreignKey({ name: "rep_codes_raw_lineage_fk", columns: [t.batchId, t.rawRecordId], foreignColumns: [rawRecords.batchId, rawRecords.id] }),
]);
