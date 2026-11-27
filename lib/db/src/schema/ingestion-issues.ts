import { check, foreignKey, index, text, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { importBatches } from "./raw-batches";
import { rawRecords } from "./raw-records";
import { coreSchema } from "./clean-advisors";

export const ingestionIssues = coreSchema.table("ingestion_issues", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id").notNull().references(() => importBatches.id),
  rawRecordId: uuid("raw_record_id").notNull(),
  field: text("field").notNull(),
  code: text("code").notNull(),
  severity: text("severity", { enum: ["error", "warning", "info"] }).notNull(),
  message: text("message").notNull(),
}, t => [
  foreignKey({ columns: [t.batchId, t.rawRecordId], foreignColumns: [rawRecords.batchId, rawRecords.id] }),
  index("ingestion_issues_batch_code_idx").on(t.batchId, t.code),
  check("ingestion_issues_severity_check", sql`${t.severity} IN ('error','warning','info')`),
]);
