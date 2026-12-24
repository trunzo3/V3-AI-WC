import { Router, type IRouter } from "express";
import { isDeepStrictEqual } from "node:util";
import { asc, inArray, sql } from "drizzle-orm";
import { ApplyGuideRevisionBody } from "@workspace/api-zod";
import { db, genericSectionsTable as sections } from "@workspace/db";
import { requireAdmin } from "../middlewares/auth";
import { guideBlockSchema } from "../lib/guide";
import { replaceSection } from "../lib/section-editor";

const router: IRouter = Router();
// Only the reviewed set of modules and placements may change, in either
// direction. Content stays private. File mappings differ by environment.
const original =
  "58ff267498a6d83ff5147f985fd6aa8f750122e0d084e65f3f9ced9b1aa653ea";
const revised =
  "f03d10dce5e047152345d5342bf2092d7e73adea34dc47abb1086aed27eb7434";
const digest = (blocks: unknown[]) => sql`(
  select encode(sha256(convert_to(string_agg(v::text, ',' order by v::text collate "C"), 'UTF8')), 'hex')
  from jsonb_array_elements(${JSON.stringify(blocks)}::jsonb) as t(v))`;

router.post("/admin/guide-revision", requireAdmin, async (req, res) => {
  const parsed = ApplyGuideRevisionBody.safeParse(req.body);
  if (!parsed.success) {
    res.sendStatus(400);
    return;
  }
  const { cohortId, changes } = parsed.data;
  const ids = changes.map((c) => c.id);
  if (![cohortId, ...ids].every(Number.isSafeInteger)) {
    res.sendStatus(400);
    return;
  }
  const proposed = new Map<number, ReturnType<typeof guideBlockSchema.parse>>();
  try {
    for (const c of changes)
      proposed.set(c.id, guideBlockSchema.parse(JSON.parse(c.blockJson)));
  } catch {
    res.sendStatus(400);
    return;
  }

  const applied = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(sections)
      .where(inArray(sections.id, ids))
      .orderBy(asc(sections.id))
      .for("update");
    if (rows.length !== changes.length) return false;
    const before = [],
      after = [];
    for (const row of rows) {
      const old = row.contentBlocks[0];
      const next = proposed.get(row.id)!;
      if (
        row.contentBlocks.length !== 1 ||
        old?.type !== "guide" ||
        old.module.id !== next.module.id
      )
        return false;
      const { module, placements, ...rest } = old;
      const { module: updated, placements: positions, ...other } = next;
      if (!isDeepStrictEqual(rest, other)) return false;
      before.push({ module, placements });
      after.push({ module: updated, placements: positions });
    }
    const hashes = await tx.execute<{ prior: string; target: string }>(
      sql`select ${digest(before)} as prior, ${digest(after)} as target`,
    );
    const { prior, target } = hashes.rows[0]!;
    if (
      !(
        (prior === original && target === revised) ||
        (prior === revised && target === original)
      )
    )
      return false;
    // Prevent concurrent attachment to another cohort during the ownership check.
    await tx.execute(sql`lock table cohort_sections in share mode`);
    for (const id of ids) {
      const links = await tx.execute<{ cohort_id: number }>(
        sql`select cohort_id from cohort_sections where section_id ~ ${`^generic_${id}(__copy[0-9]+)?$`}`,
      );
      if (links.rows.length !== 1 || links.rows[0]?.cohort_id !== cohortId)
        return false;
    }
    for (const row of rows)
      await replaceSection(tx, row, { contentBlocks: [proposed.get(row.id)!] });
    return true;
  });
  res.sendStatus(applied ? 204 : 409);
});
export default router;
