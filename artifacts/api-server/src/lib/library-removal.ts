import {
  db,
  genericSectionsTable as library,
  cohortSectionsTable as seats,
} from "@workspace/db";
import { inArray, sql } from "drizzle-orm";
import { answerLinkTexts, SECTION_PLACEHOLDER_RE } from "./section-content";
import { workedSectionsSql } from "./participant-work";
import { hash } from "./section-package";
import { baseSectionId } from "./sections";
import { UploadProblem } from "./upload-package";
export function removal(
  ids: number[],
  confirmation?: string,
  token?: string,
  legacy = false,
) {
  return db.transaction(async (tx) => {
    if (legacy || confirmation !== undefined)
      await tx.execute(
        sql`lock table generic_sections,cohort_sections,notes,form_responses,poll_responses in share row exclusive mode`,
      );
    const used = new Set(
      (await tx.select({ ref: seats.sectionId }).from(seats)).map((r) =>
        baseSectionId(r.ref),
      ),
    );
    const rows = await tx.select().from(library).orderBy(library.id);
    const work = await tx.execute<{ ref: string; n: number }>(
      sql`select regexp_replace(section_id,'__copy[0-9]+$','') ref,count(distinct participant_id)::int n from ${workedSectionsSql} w group by 1`,
    );
    const items = ids.map((id) => {
      const s = rows.find((r) => r.id === id);
      const ref = `generic_${id}`;
      if (!s || used.has(ref) || (!!s.slug && used.has(s.slug)))
        throw new UploadProblem(
          "Section missing or in use by a cohort. Nothing was deleted.",
        );
      const match = (v: string) => v === s.slug || baseSectionId(v) === ref;
      const links = rows
        .filter(
          (other) =>
            other.id !== id &&
            other.contentBlocks.some((b) =>
              b.type === "recap"
                ? match(b.source)
                : answerLinkTexts(b).some((t) =>
                    [...t.matchAll(SECTION_PLACEHOLDER_RE)].some((m) =>
                      match(m[1]),
                    ),
                  ),
            ),
        )
        .map((r) => r.title);
      return {
        id,
        title: s.title,
        people: work.rows.find((r) => r.ref === ref)?.n ?? 0,
        links,
        revision: s.updatedAt,
      };
    });
    const stamp = hash(items);
    if (confirmation !== undefined || legacy) {
      if (!legacy && (confirmation !== "delete" || token !== stamp))
        throw new UploadProblem("Review these sections again before deleting.");
      await tx.delete(library).where(inArray(library.id, ids));
    }
    return { items, token: stamp };
  });
}
