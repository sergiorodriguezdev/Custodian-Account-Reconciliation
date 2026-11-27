import { pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const rawSchema = pgSchema("raw");
export const importBatches = rawSchema.table("import_batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  fingerprint: text("fingerprint").notNull().unique(),
  transformVersion: text("transform_version").notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
});
