import { check, unique } from "drizzle-orm/pg-core";
import { integer, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { importBatches, rawSchema } from "./raw-batches";

export const sourceRoles = ["fidelity", "schwab", "financialAccounts", "households", "repCodes"] as const;
export type SourceRole = typeof sourceRoles[number];
export const sourceFiles = rawSchema.table("source_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id").notNull().references(() => importBatches.id),
  role: text("role", { enum: sourceRoles }).notNull(),
  fileName: text("file_name").notNull(),
  sha256: text("sha256").notNull(),
  byteLength: integer("byte_length").notNull(),
  rowCount: integer("row_count").notNull(),
  headers: jsonb("headers").$type<string[]>().notNull(),
  // Explicit assessment requirement: retain original CSV text in PostgreSQL.
  content: text("content").notNull(),
}, t => [
  unique("source_files_batch_role_unique").on(t.batchId, t.role),
  unique("source_files_batch_id_unique").on(t.batchId, t.id),
  check("source_files_hash_check", sql`${t.sha256} ~ '^[a-f0-9]{64}$'`),
  check("source_files_counts_check", sql`${t.rowCount} >= 0 AND ${t.byteLength} >= 0`),
  check("source_files_role_check", sql`${t.role} IN ('fidelity','schwab','financialAccounts','households','repCodes')`),
]);
