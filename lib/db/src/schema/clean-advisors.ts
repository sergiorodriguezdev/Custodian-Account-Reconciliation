import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

export const coreSchema = pgSchema("core");
export const advisors = coreSchema.table("advisors", {
  id: uuid("id").primaryKey().defaultRandom(),
  advisorName: text("advisor_name").notNull().unique(),
});
