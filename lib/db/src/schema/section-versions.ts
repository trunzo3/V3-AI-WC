import {
  pgTable,
  serial,
  integer,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { genericSectionsTable, type GenericSection } from "./generic-sections";
export type SectionSnapshot = Omit<GenericSection, "updatedAt" | "createdAt">;
export const sectionVersionsTable = pgTable(
  "section_versions",
  {
    id: serial("id").primaryKey(),
    sectionId: integer("section_id")
      .notNull()
      .references(() => genericSectionsTable.id, { onDelete: "cascade" }),
    savedAt: timestamp("saved_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    snapshot: jsonb("snapshot").$type<SectionSnapshot>().notNull(),
  },
  (t) => [index("section_versions_lookup").on(t.sectionId, t.id)],
);
export const insertSectionVersionSchema = createInsertSchema(
  sectionVersionsTable,
).omit({ id: true, savedAt: true });
export type SectionVersion = typeof sectionVersionsTable.$inferSelect;
