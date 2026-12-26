import { answerLinkTexts, SECTION_PLACEHOLDER_RE } from "./section-content";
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
// Never attach a displaced submission to a different block at the old index.
// Negative positions park disconnected records without losing their contents.
export type Move = {
  kind: "form" | "poll";
  id: number;
  from: number;
  to: number;
};
export async function moveResponses(tx: Tx, moves: Move[], reverse = false) {
  for (const kind of ["form", "poll"] as const) {
    const table = kind === "form" ? sql`form_responses` : sql`poll_responses`;
    const rows = moves.filter((m) => m.kind === kind);
    if (!rows.length) continue;
    const ids = sql.join(
      rows.map((m) => sql`${m.id}`),
      sql`, `,
    );
    await tx.execute(
      sql`update ${table} set block_index=-id where id in (${ids})`,
    );
    const cases = sql.join(
      rows.map((m) => sql`when ${m.id} then ${reverse ? m.from : m.to}::int`),
      sql` `,
    );
    await tx.execute(
      sql`update ${table} set block_index=case id ${cases} end where id in (${ids})`,
    );
  }
}
export async function impact(
  tx: Tx,
  current: GenericSection,
  blocks: Block[],
  positions?: number[],
  showNotes = current.showNotesField,
) {
  const warnings: string[] = [],
    moves: Move[] = [];
  const after = questions(blocks);
  const affected = new Set(
    [...questions(current.contentBlocks).keys()].filter((k) => !after.has(k)),
  );
  if (current.showNotesField && !showNotes) affected.add("notes");
  const ref = `^generic_${current.id}(__copy[0-9]+)?$`;
  const work = await tx.execute<{
    kind: "field" | "form" | "poll";
    person: number;
    id: number;
    pos: number;
    key: string;
  }>(sql`
 select 'field' kind, participant_id person,id,null::int pos,field_key as key from notes where section_id ~ ${ref} and btrim(content)<>''
 union all select 'form',participant_id,id,block_index,null from form_responses where section_id ~ ${ref} and block_index>=0
 union all select 'poll',participant_id,id,block_index,null from poll_responses where section_id ~ ${ref} and block_index>=0`);
  const missing = new Set<number>();
  const targets = new Map<number, number>();
  const sameBlocks = equal(current.contentBlocks, blocks);
  current.contentBlocks.forEach((old, i) => {
    if (old.type !== "form" && old.type !== "poll") return;
    if (sameBlocks) {
      targets.set(i, i);
      return;
    }
    const choices = blocks
      .map((b, j) => ({ b, j }))
      .filter(
        ({ b }) =>
          b.type === old.type &&
          keys(old).every((k) => keys(b).includes(k)) &&
          (b.type !== "form" || b.collectResponses),
      );
    const exact = choices.filter(({ b }) => equal(old, b));
    const candidates = exact.length ? exact : choices;
    const selected =
      candidates.length === 1
        ? candidates[0]
        : candidates.find(({ j }) => positions?.[j] === i);
    if (selected) targets.set(i, selected.j);
  });
  for (const row of work.rows) {
    if (row.kind === "field") {
      if (affected.has(row.key)) missing.add(row.person);
      continue;
    }
    let to = targets.get(row.pos);
    if (
      current.contentBlocks[row.pos]?.type !== row.kind ||
      [...targets.values()].filter((t) => t === to).length !== 1
    )
      to = undefined;
    if (to === undefined) {
      missing.add(row.person);
      to = -row.id;
    }
    if (to !== row.pos)
      moves.push({ kind: row.kind, id: row.id, from: row.pos, to });
  }
  if (missing.size)
    warnings.push(
      `${missing.size === 1 ? "1 person has" : missing.size + " people have"} answered questions that will be disconnected. Saving will disconnect their answers.`,
    );
  if (affected.size) {
    const refs = [`generic_${current.id}`, current.slug];
    const links = (b: Block) => {
      if (b.type === "recap")
        return (
          refs.includes(b.source) &&
          b.recapFields.some((f) => affected.has(f.fieldKey))
        );
      return answerLinkTexts(b).some((text) =>
        [...text.matchAll(SECTION_PLACEHOLDER_RE)].some(
          (m) => refs.includes(m[1]) && affected.has(m[2]),
        ),
      );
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
      if ((row.id === current.id ? blocks : row.blocks).some(links))
        warnings.push(
          `“${row.title}” links to a question you changed or removed.`,
        );
  }
  return { warnings, moves };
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
    await tx.execute(sql`lock table generic_sections in row exclusive mode`);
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
    if (patch.contentBlocks || patch.showNotesField !== undefined) {
      await tx.execute(
        sql`lock table notes,form_responses,poll_responses in share row exclusive mode`,
      );
      const { warnings, moves } = await impact(
        tx,
        current,
        patch.contentBlocks ?? current.contentBlocks,
        review.restoreVersion ? undefined : review.originalPositions,
        patch.showNotesField,
      );
      if (warnings.length && !equal(warnings, review.confirmedWarnings))
        return {
          status: 409,
          error: "Review these changes before saving.",
          warnings,
        };
      await moveResponses(tx, moves);
    }
    return { status: 200, section: await replaceSection(tx, current, patch) };
  });
}
