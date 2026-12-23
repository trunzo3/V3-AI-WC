import { pgTable, uuid, timestamp, jsonb } from "drizzle-orm/pg-core";

// Only record IDs and a checksum of the added rows, never another copy of the files.
export interface UploadReceipt {
  sections: number[];
  groups: number[];
  topics: number[];
  checksum: string;
}
export const sectionUploadsTable = pgTable("section_uploads", {
  id: uuid("id").primaryKey(),
  receipt: jsonb("receipt").$type<UploadReceipt>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
