import { isDeepStrictEqual as equal } from "node:util";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  sectionVersionsTable as history,
  genericSectionsTable as sections,
  sectionFilesTable,
  libraryTopicsTable,
  type GenericContentBlock as Block,
  type GenericSection,
  type SectionSnapshot,
} from "@workspace/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// A version belongs to an existing library section, not to an intermediate
// state while constructing a clone. Lock the section before snapshotting it.
export async function replaceSection(
  tx: Tx,
  current: GenericSection,
  patch: Partial<SectionSnapshot>,
) {
  const { createdAt, updatedAt, ...snapshot } = current;
  const next = { ...snapshot, ...patch };
  if (equal(snapshot, next)) return current;
  await tx.insert(history).values({ sectionId: current.id, snapshot });
  const expired = await tx
    .select({ id: history.id })
    .from(history)
    .where(eq(history.sectionId, current.id))
    .orderBy(desc(history.id))
    .offset(20);
  if (expired.length)
    await tx.delete(history).where(
      inArray(
        history.id,
        expired.map((v) => v.id),
      ),
    );
  const [saved] = await tx
    .update(sections)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(sections.id, current.id))
    .returning();
  return saved;
}

function keys(b?: Block): string[] {
  if (b?.type === "field") return [b.fieldKey];
  if (b?.type === "form") return b.fields.map((f) => f.fieldKey);
  if (b?.type === "poll") return b.questions.map((q) => q.questionKey);
  return [];
}

async function counts(tx: Tx, current: GenericSection) {
  const ref = `^generic_${current.id}(__copy[0-9]+)?$`;
  const result = await tx.execute<{
    kind: string;
    position: number;
    person: number;
    key: string;
  }>(sql`
    select 'field' kind, null::integer position, participant_id person, field_key as key from notes where section_id ~ ${ref} and btrim(content) <> ''
    union all select 'form',block_index,participant_id,null from form_responses where section_id ~ ${ref}
    union all select 'poll',block_index,participant_id,null from poll_responses where section_id ~ ${ref}`);
  return current.contentBlocks.map((block, index) => {
    const fields = block.type === "poll" ? [] : keys(block);
    return new Set(
      result.rows
        .filter((a) =>
          a.kind === "field"
            ? fields.includes(a.key)
            : a.kind === block.type && a.position === index,
        )
        .map((a) => a.person),
    ).size;
  });
}

export async function editorInfo(id: number) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(sections)
      .where(eq(sections.id, id));
    if (!current) return null;
    const versions = await tx
      .select()
      .from(history)
      .where(eq(history.sectionId, id))
      .orderBy(desc(history.id))
      .limit(20);
    const files = await tx
      .select({ id: sectionFilesTable.id })
      .from(sectionFilesTable);
    return {
      counts: await counts(tx, current),
      versions: versions.map((v) => ({
        ...v,
        savedAt: v.savedAt.toISOString(),
      })),
      fileIds: files.map((f) => f.id),
    };
  });
}

function questions(blocks: Block[]) {
  return new Map(
    blocks
      .flatMap((b) =>
        b.type === "field" ? [b] : b.type === "form" ? b.fields : [],
      )
      .map((f) => [f.fieldKey, f.label]),
  );
}
async function impact(
  tx: Tx,
  current: GenericSection,
  blocks: Block[],
  positions?: number[],
) {
  const warnings: string[] = [];
  const answers = await counts(tx, current);
  current.contentBlocks.forEach((b, i) => {
    const count = answers[i];
    if (!count) return;
    const target =
      b.type === "field"
        ? blocks.find((n) => n.type === "field" && n.fieldKey === b.fieldKey)
        : blocks[i];
    const moved = b.type !== "field" && positions && positions[i] !== i;
    if (
      moved ||
      target?.type !== b.type ||
      keys(b).some((k) => !keys(target).includes(k)) ||
      (b.type === "form" &&
        b.collectResponses &&
        target?.type === "form" &&
        !target.collectResponses)
    ) {
      const name = b.type === "field" ? "answer box" : b.type;
      warnings.push(
        `${count === 1 ? "1 person has" : `${count} people have`} answered this ${name} (block ${i + 1}). Saving will disconnect their answers.`,
      );
    }
  });
  const after = questions(blocks);
  const affected = new Set(
    [...questions(current.contentBlocks)]
      .filter(([k, label]) => after.get(k) !== label)
      .map(([k]) => k),
  );
  if (affected.size) {
    const refs = [`generic_${current.id}`, current.slug];
    const links = (b: Block) => {
      if (b.type === "recap")
        return (
          refs.includes(b.source) &&
          b.recapFields.some((f) => affected.has(f.fieldKey))
        );
      const text =
        b.type === "prompt"
          ? b.content
          : b.type === "field"
            ? b.prefill
            : b.type === "form"
              ? b.template
              : "";
      return [
        ...(text ?? "").matchAll(/\{\{\s*([^:{}\s]+)\s*:\s*([^{}]*?)\s*\}\}/g),
      ].some((m) => refs.includes(m[1]) && affected.has(m[2]));
    };
    const others = await tx
      .select({
        id: sections.id,
        title: sections.title,
        blocks: sections.contentBlocks,
      })
      .from(sections)
      .orderBy(sections.id);
    for (const row of others)
      if (row.id !== current.id && row.blocks.some(links))
        warnings.push(
          `“${row.title}” links to a question you changed or removed.`,
        );
  }
  return warnings;
}

type Review = {
  reviewChanges?: boolean;
  expectedUpdate?: string;
  originalPositions?: number[];
  confirmedWarnings?: string[];
  restoreVersion?: number;
};
export async function editSection(
  id: number,
  patch: Partial<SectionSnapshot>,
  review: Review,
  rawBlocks: unknown,
) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(sections)
      .where(eq(sections.id, id))
      .for("update");
    if (!current) return { status: 404, error: "Section not found." };
    if (
      review.expectedUpdate &&
      current.updatedAt?.toISOString() !== review.expectedUpdate
    )
      return {
        status: 409,
        error:
          "This section changed since you opened it. Reopen it before saving.",
      };
    if (review.restoreVersion) {
      const [version] = await tx
        .select()
        .from(history)
        .where(
          and(eq(history.id, review.restoreVersion), eq(history.sectionId, id)),
        );
      if (!version)
        return { status: 404, error: "This version is no longer available." };
      const { id: oldId, slug, ...rest } = version.snapshot;
      patch = rest;
      if (
        rest.topicId !== null &&
        !(
          await tx
            .select()
            .from(libraryTopicsTable)
            .where(eq(libraryTopicsTable.id, rest.topicId))
        ).length
      )
        return { status: 409, error: "The earlier topic no longer exists." };
    } else if (equal(rawBlocks, current.contentBlocks))
      delete patch.contentBlocks;
    if (
      (review.reviewChanges || review.restoreVersion) &&
      patch.contentBlocks &&
      !equal(patch.contentBlocks, current.contentBlocks)
    ) {
      const warnings = await impact(
        tx,
        current,
        patch.contentBlocks,
        review.restoreVersion ? undefined : review.originalPositions,
      );
      if (warnings.length && !equal(warnings, review.confirmedWarnings))
        return {
          status: 409,
          error: "Review these changes before saving.",
          warnings,
        };
    }
    return { status: 200, section: await replaceSection(tx, current, patch) };
  });
}
