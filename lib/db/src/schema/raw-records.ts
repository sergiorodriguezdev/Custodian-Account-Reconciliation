import { check, foreignKey, index, integer, jsonb, text, unique, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { rawSchema } from "./raw-batches";
import { sourceFiles } from "./raw-files";

export const rawRecords = rawSchema.table("records", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id").notNull(),
  fileId: uuid("file_id").notNull(),
  recordNumber: integer("record_number").notNull(),
  // All source cell values remain strings; empty strings and whitespace survive.
  data: jsonb("data").$type<Record<string, string>>().notNull(),
  rawRecord: text("raw_record").notNull(),
}, t => [
  foreignKey({ columns: [t.batchId, t.fileId], foreignColumns: [sourceFiles.batchId, sourceFiles.id] }),
  unique("raw_records_file_number_unique").on(t.fileId, t.recordNumber),
  unique("raw_records_batch_id_unique").on(t.batchId, t.id),
  index("raw_records_batch_idx").on(t.batchId),
  check("raw_records_number_check", sql`${t.recordNumber} >= 2`),
  check("raw_records_object_check", sql`jsonb_typeof(${t.data}) = 'object'`),
]);
