import { eq, sql } from "drizzle-orm";
import {
  db,
  genericSectionsTable as sections,
  sectionVersionsTable as versions,
  type GenericContentBlock as Block,
} from "@workspace/db";
import { parseGenericSectionId } from "./sections";
import { isSectionUnlockedForParticipant } from "./section-access";
import { hash } from "./section-package";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Kind = "form" | "poll";
type Target = { sectionId: string; blockIndex: number; submissionKey?: string };
type Result = { status: number; body: unknown };
const changed = {
  status: 412,
  body: {
    error: "This section just changed. Check your answers and submit again.",
  },
};

// Both reads come from jsonb. A unique unchanged block keeps its identity
// when reordered. Indistinguishable duplicates require the exact same layout.
export function submissionKeys(sectionId: string, blocks: Block[]) {
  const keys = blocks.map((b) =>
    b.type === "form" || b.type === "poll" ? hash([sectionId, b]) : "",
  );
  const seen = new Set<string>(),
    duplicates = new Set<string>();
  for (const key of keys) {
    if (key && seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  const layout = duplicates.size ? hash(blocks) : "";
  return keys.map((key, i) =>
    duplicates.has(key) ? hash([layout, key, i]) : key,
  );
}

async function resolve(
  tx: Tx,
  id: number,
  blocks: Block[],
  kind: Kind,
  target: Target,
) {
  const keys = submissionKeys(target.sectionId, blocks);
  let key = target.submissionKey;
  if (key === undefined) {
    // Pre-release clients supplied only a position. Never prefer today's
    // occupant if another version could have sent the same request.
    const history = await tx
      .select({ snapshot: versions.snapshot })
      .from(versions)
      .where(eq(versions.sectionId, id));
    if (history.length >= 20) return -1; // earlier history may have been pruned
    const possible = new Set<string>();
    for (const layout of [
      blocks,
      ...history.map((v) => v.snapshot.contentBlocks),
    ]) {
      const b = layout[target.blockIndex];
      if (b?.type === kind && (b.type !== "form" || b.collectResponses))
        possible.add(
          submissionKeys(target.sectionId, layout)[target.blockIndex],
        );
    }
    if (possible.size !== 1) return -1;
    key = [...possible][0];
  }
  const index = keys.indexOf(key);
  return blocks[index]?.type === kind ? index : -1;
}

export function submitToBlock<K extends Kind>(
  kind: K,
  target: Target,
  participantId: number,
  cohortId: number,
  save: (
    tx: Tx,
    block: Extract<Block, { type: K }>,
    index: number,
  ) => Promise<Result>,
): Promise<Result> {
  return db.transaction(async (tx) => {
    const id = parseGenericSectionId(target.sectionId);
    if (id === null) return changed;
    // Take the table intent lock before the row: upload/undo take SHARE ROW
    // EXCLUSIVE here first. Editor saves and restores lock this same row.
    await tx.execute(sql`lock table generic_sections in row exclusive mode`);
    const [row] = await tx
      .select({ blocks: sections.contentBlocks })
      .from(sections)
      .where(eq(sections.id, id))
      .for("update");
    if (!row) return changed;
    if (
      !(await isSectionUnlockedForParticipant(
        participantId,
        cohortId,
        target.sectionId,
        tx,
      ))
    )
      return { status: 404, body: { error: "Section not found." } };
    const index = await resolve(tx, id, row.blocks, kind, target);
    if (index < 0) return changed;
    return save(tx, row.blocks[index] as Extract<Block, { type: K }>, index);
  });
}
