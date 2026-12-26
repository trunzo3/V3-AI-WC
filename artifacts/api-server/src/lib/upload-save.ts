import { reverseUpdate } from "./update-save";
import { createHash } from "node:crypto";
import { eq, inArray, sql, asc, or } from "drizzle-orm";
import {
  cohortGroupsTable as groups,
  cohortSectionsTable as placements,
  genericSectionsTable as sections,
  libraryTopicsTable as topics,
  sectionFilesTable as files,
  sectionUploadsTable as uploads,
  type UploadReceipt,
} from "@workspace/db";
import { remapBlockSectionLinks } from "./section-content";
import { workedSectionsSql } from "./participant-work";
import { type Review, type Tx } from "./upload-review";
import { UploadProblem, type Asset } from "./upload-package";

// Include every attachment and placement so later additions/edits cannot be erased by undo.
async function checksum(tx: Tx, r: UploadReceipt) {
  const refs = r.sections.map((id) => `generic_${id}`);
  const rows = [
    await tx
      .select()
      .from(sections)
      .where(inArray(sections.id, r.sections))
      .orderBy(asc(sections.id)),
    await tx
      .select()
      .from(groups)
      .where(inArray(groups.id, r.groups))
      .orderBy(asc(groups.id)),
    await tx
      .select()
      .from(topics)
      .where(inArray(topics.id, r.topics))
      .orderBy(asc(topics.id)),
    await tx
      .select()
      .from(placements)
      .where(
        or(
          inArray(placements.sectionId, refs),
          inArray(placements.groupId, r.groups),
        ),
      )
      .orderBy(asc(placements.id)),
    await tx
      .select({ id: files.id, ref: files.sectionId, name: files.filename })
      .from(files)
      .where(inArray(files.sectionId, refs))
      .orderBy(asc(files.id)),
  ];
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
}
export async function save(
  tx: Tx,
  id: string,
  cohortId: number | null,
  plan: Review,
  assets: Map<string, Asset>,
) {
  const receipt: UploadReceipt = {
    sections: [],
    groups: [],
    topics: [],
    checksum: "",
  };
  const mapping = new Map<string, string>();
  const media = new Map([...assets.values()].map((a) => [a.id, a]));
  const sorted = plan.sections.slice().sort((a, b) => a.order - b.order);
  const next = (rows: { sortOrder: number }[]) =>
    rows.reduce((n, row) => Math.max(n, row.sortOrder), 0) + 1;
  const match = (a: string, b: string) =>
    a.trim().toLowerCase() === b.trim().toLowerCase();
  for (const s of sorted) {
    let topic = plan.topics.find((t) => match(t.name, s.topic));
    if (!topic) {
      [topic] = await tx
        .insert(topics)
        .values({ name: s.topic, sortOrder: next(plan.topics) })
        .returning();
      receipt.topics.push(topic.id);
      plan.topics.push(topic);
    }
    const [created] = await tx
      .insert(sections)
      .values({
        title: s.title,
        sectionType: s.sectionType,
        topicId: topic.id,
        goalText: s.goalText,
        badgeLabel: s.badgeLabel,
        includeInWorkbook: s.includeInWorkbook,
        showNotesField: s.showNotesField,
      })
      .returning({ id: sections.id });
    receipt.sections.push(created.id);
    const ref = `generic_${created.id}`;
    mapping.set(s.key, ref);
    if (!cohortId) continue;
    let group = plan.groups.find((g) => match(g.name, s.group));
    if (!group) {
      [group] = await tx
        .insert(groups)
        .values({
          name: s.group,
          cohortId,
          isOpen: false,
          sortOrder: next(plan.groups),
        })
        .returning();
      receipt.groups.push(group.id);
      plan.groups.push(group);
    }
    const [placed] = await tx
      .insert(placements)
      .values({
        cohortId,
        groupId: group.id,
        sectionId: ref,
        level: group.legacyLevel ?? 1,
        sortOrder: next(plan.current.filter((r) => r.groupId === group.id)),
        codeActive: true,
        visible: true,
      })
      .returning();
    plan.current.push(placed);
  }
  for (const [i, s] of sorted.entries()) {
    const added = new Map<number, number>();
    const contentBlocks = [];
    for (const block of s.contentBlocks) {
      const b = remapBlockSectionLinks(block, mapping);
      if (b.type === "image" || b.type === "download") {
        const a = media.get(b.fileId)!;
        if (!added.has(a.id)) {
          const [file] = await tx
            .insert(files)
            .values({
              sectionId: mapping.get(s.key)!,
              filename: a.filename,
              mimeType: a.mimeType,
              sizeBytes: a.bytes.length,
              storagePath: a.bytes.toString("base64"),
            })
            .returning({ id: files.id });
          added.set(a.id, file.id);
        }
        contentBlocks.push({ ...b, fileId: added.get(a.id)! });
      } else contentBlocks.push(b);
    }
    await tx
      .update(sections)
      .set({ contentBlocks })
      .where(eq(sections.id, receipt.sections[i]));
  }
  receipt.checksum = await checksum(tx, receipt);
  await tx.insert(uploads).values({ id, receipt });
  return {
    id,
    titles: sorted.map((s) => s.title),
    groups: plan.groups
      .filter((g) => receipt.groups.includes(g.id))
      .map((g) => g.name),
    topics: plan.topics
      .filter((t) => receipt.topics.includes(t.id))
      .map((t) => t.name),
    files: media.size,
  };
}
export async function undo(tx: Tx, id: string) {
  const [row] = await tx
    .select()
    .from(uploads)
    .where(eq(uploads.id, id))
    .for("update");
  if (!row) throw new UploadProblem("Upload not found or already undone.");
  const r = row.receipt,
    refs = r.sections.map((n) => `generic_${n}`);
  // Prevent concurrent changes between the safety checks and removal.
  await tx.execute(
    sql`lock table generic_sections, cohort_sections, cohort_groups, library_topics, section_files, notes, poll_responses, form_responses in share row exclusive mode`,
  );
  if ("prior" in r)
    return reverseUpdate(tx, id, r as Parameters<typeof reverseUpdate>[2]);
  const pattern = `^generic_(${r.sections.join("|")})(__copy[0-9]+)?$`;
  if (
    (
      await tx.execute(
        sql`select 1 from ${workedSectionsSql} w where section_id ~ ${pattern} limit 1`,
      )
    ).rows.length
  )
    throw new UploadProblem(
      "Cannot undo: a participant has already worked in an uploaded section. Nothing was removed.",
    );
  const linked = `generic_(${r.sections.join("|")})([^0-9]|$)`;
  const aliases = await tx
    .select({ id: placements.id })
    .from(placements)
    .where(
      sql`${placements.sectionId} ~ ${pattern} and ${placements.sectionId} like '%__copy%'`,
    )
    .limit(1);
  const other = await tx
    .select({ id: sections.id })
    .from(sections)
    .where(
      sql`${sections.id} not in (${sql.join(
        r.sections.map((n) => sql`${n}`),
        sql`,`,
      )}) and (${sections.contentBlocks}::text ~ ${linked} or ${inArray(sections.topicId, r.topics)})`,
    )
    .limit(1);
  if (aliases.length || other.length || (await checksum(tx, r)) !== r.checksum)
    throw new UploadProblem(
      "Cannot undo: the uploaded items have changed or are in use elsewhere. Nothing was removed.",
    );
  await tx.delete(placements).where(inArray(placements.sectionId, refs));
  await tx.delete(files).where(inArray(files.sectionId, refs));
  await tx.delete(sections).where(inArray(sections.id, r.sections));
  await tx.delete(groups).where(inArray(groups.id, r.groups));
  await tx.delete(topics).where(inArray(topics.id, r.topics));
  await tx.delete(uploads).where(eq(uploads.id, id));
}
