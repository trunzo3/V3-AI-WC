import {
  genericSectionsTable as library,
  cohortSectionsTable as seats,
  cohortGroupsTable as groups,
  libraryTopicsTable as topics,
  sectionUploadsTable as uploads,
  sectionFilesTable as files,
  type UploadReceipt,
  type CohortSection,
  type SectionSnapshot,
} from "@workspace/db";
import { eq, inArray, sql, or } from "drizzle-orm";
import { attachments, hash } from "./section-package";
import { type UpdatePlan, norm, ordered } from "./update-review";
import { moveResponses, replaceSection, type Move } from "./section-editor";
import { remapBlockSectionLinks } from "./section-content";
import { UploadProblem, type Asset } from "./upload-package";
import type { Review, Tx } from "./upload-review";
type Receipt = UploadReceipt & {
  prior: SectionSnapshot[];
  placements: CohortSection[];
  moves: Move[];
  addedFiles: number[];
  cohortId: number | null;
};
async function stamp(tx: Tx, r: Receipt) {
  const ids = [...r.sections, ...r.prior.map((s) => s.id)],
    refs = ids.map((id) => `generic_${id}`);
  const pattern = `^generic_(${ids.join("|")})(__copy[0-9]+)?$`;
  const involved = await tx
    .select()
    .from(library)
    .where(inArray(library.id, ids))
    .orderBy(library.id);
  const layout = await tx
    .select()
    .from(seats)
    .where(
      or(
        sql`${seats.sectionId} ~ ${pattern}`,
        eq(seats.cohortId, r.cohortId ?? -1),
        inArray(seats.groupId, r.groups),
      ),
    )
    .orderBy(seats.id);
  const related = await tx
    .select()
    .from(groups)
    .where(eq(groups.cohortId, r.cohortId ?? -1))
    .orderBy(groups.id);
  const topicsUsed = await tx
    .select()
    .from(topics)
    .where(
      inArray(topics.id, [
        ...r.topics,
        ...r.prior.map((p) => p.topicId ?? -1),
        ...involved.map((p) => p.topicId ?? -1),
      ]),
    )
    .orderBy(topics.id);
  const work =
    await tx.execute(sql`select md5(string_agg(d,',' order by d)) digest from (
 select md5(n::text) d from notes n where section_id ~ ${pattern} union all select md5(f::text) from form_responses f where section_id ~ ${pattern} union all select md5(p::text) from poll_responses p where section_id ~ ${pattern}) w`);
  return hash([
    involved,
    layout,
    related,
    topicsUsed,
    await attachments(tx, refs),
    work.rows,
  ]);
}
export async function applyUpdate(
  tx: Tx,
  id: string,
  cohortId: number | null,
  plan: Review,
  update: UpdatePlan,
  assets: Map<string, Asset>,
) {
  const r: Receipt = {
    sections: [],
    groups: [],
    topics: [],
    checksum: "",
    prior: [],
    placements: [],
    moves: [],
    addedFiles: [],
    cohortId,
  };
  const chosen = update.items.filter(
    (it) => !it.skip && it.view.status !== "No changes",
  );
  if (!chosen.length) throw new UploadProblem("No changes selected.");
  const mapping = new Map<string, string>();
  for (const { s, old } of update.items)
    if (old) mapping.set(s.key, `generic_${old.id}`);
  const media = new Map([...assets.values()].map((a) => [a.id, a]));
  const next = (rows: { sortOrder: number }[]) =>
    1 + Math.max(0, ...rows.map((r) => r.sortOrder));
  const newRows = new Map<string, number>();
  for (const { s, old, origin } of chosen) {
    if (!old) {
      const [row] = await tx
        .insert(library)
        .values({ title: s.title, copyOf: origin })
        .returning();
      r.sections.push(row.id);
      mapping.set(s.key, `generic_${row.id}`);
      newRows.set(s.key, row.id);
    }
  }
  const moving = new Set(chosen.map((c) => c.seat?.id));
  const lists = new Map(
    plan.groups.map((g) => [
      g.id,
      plan.current
        .filter((p) => p.groupId === g.id && !moving.has(p.id))
        .sort(ordered),
    ]),
  );
  const touched = new Set<number>();
  const offsets = new Map<string, number>();
  for (const { s, old, seat, patch, layout, moves } of chosen.sort(
    (a, b) => a.s.order - b.s.order,
  )) {
    const ref = mapping.get(s.key)!;
    let topic = plan.topics.find((t) => norm(t.name) === norm(s.topic));
    if (!topic && !s.noTopic) {
      [topic] = await tx
        .insert(topics)
        .values({ name: s.topic, sortOrder: next(plan.topics) })
        .returning();
      r.topics.push(topic.id);
      plan.topics.push(topic);
    }
    const added = new Map<number, number>();
    for (const n of Object.values(s.media))
      if (n < 0 && !added.has(n)) {
        const a = media.get(-n)!;
        const [file] = await tx
          .insert(files)
          .values({
            sectionId: ref,
            filename: a.filename,
            mimeType: a.mimeType,
            sizeBytes: a.bytes.length,
            storagePath: a.bytes.toString("base64"),
          })
          .returning({ id: files.id });
        added.set(n, file.id);
        r.addedFiles.push(file.id);
      }
    const contentBlocks = patch.contentBlocks.map((raw) => {
      const b = remapBlockSectionLinks(raw, mapping);
      return b.type === "image" || b.type === "download"
        ? { ...b, fileId: added.get(b.fileId) ?? b.fileId }
        : b;
    });
    const fields = {
      ...patch,
      topicId: s.noTopic ? null : topic!.id,
      contentBlocks,
    };
    if (old) {
      const { updatedAt, createdAt, ...prior } = old;
      r.prior.push(prior);
      await replaceSection(tx, old, fields);
      await moveResponses(tx, moves);
      r.moves.push(...moves);
    } else
      await tx
        .update(library)
        .set(fields)
        .where(eq(library.id, newRows.get(s.key)!));
    if (!cohortId) continue;
    let group = plan.groups.find((g) => norm(g.name) === norm(s.group));
    if (!group) {
      [group] = await tx
        .insert(groups)
        .values({
          name: s.group,
          sortOrder: next(plan.groups),
          cohortId,
          isOpen: false,
        })
        .returning();
      plan.groups.push(group);
      r.groups.push(group.id);
      lists.set(group.id, []);
    }
    const values = {
      ...layout,
      groupId: group.id,
      level: group.legacyLevel ?? 1,
    };
    const row = seat
      ? { ...seat, ...values }
      : (
          await tx
            .insert(seats)
            .values({ ...values, sectionId: ref, cohortId, sortOrder: s.order })
            .returning()
        )[0];
    const key = group.id + ":" + s.order;
    const delta = offsets.get(key) ?? 0;
    offsets.set(key, delta + 1);
    lists.get(group.id)!.splice(s.order - 1 + delta, 0, row);
    touched.add(group.id);
    if (seat?.groupId) touched.add(seat.groupId);
  }
  for (const group of touched)
    for (const [index, p] of lists.get(group)!.entries()) {
      const before = plan.current.find((x) => x.id === p.id);
      if (before && !moving.has(p.id) && before.sortOrder === index + 1)
        continue;
      if (before) r.placements.push(before);
      await tx
        .update(seats)
        .set({ ...p, sortOrder: index + 1 })
        .where(eq(seats.id, p.id));
    }
  r.checksum = await stamp(tx, r);
  await tx.insert(uploads).values({ id, receipt: r });
  return {
    id,
    titles: chosen.map((c) => c.s.title),
    files: r.addedFiles.length,
    groups: plan.groups
      .filter((g) => r.groups.includes(g.id))
      .map((g) => g.name),
    topics: plan.topics
      .filter((t) => r.topics.includes(t.id))
      .map((t) => t.name),
  };
}
export async function reverseUpdate(tx: Tx, id: string, r: Receipt) {
  const refuse = () => {
    throw new UploadProblem(
      "Cannot undo: these sections changed, are in use elsewhere or have new participant work. Nothing was removed.",
    );
  };
  if ((await stamp(tx, r)) !== r.checksum) refuse();
  const own = new Set([...r.sections, ...r.prior.map((s) => s.id)]);
  const linked = new RegExp(`generic_(${r.sections.join("|")})([^0-9]|$)`);
  for (const s of await tx.select().from(library))
    if (
      !own.has(s.id) &&
      (r.topics.includes(s.topicId ?? -1) ||
        (r.sections.length &&
          (linked.test(JSON.stringify(s.contentBlocks)) ||
            r.sections.includes(s.copyOf ?? -1))))
    )
      refuse();
  await moveResponses(tx, r.moves, true);
  for (const prior of r.prior) {
    const [now] = await tx
      .select()
      .from(library)
      .where(eq(library.id, prior.id));
    await replaceSection(tx, now, prior);
  }
  for (const row of r.placements)
    await tx.update(seats).set(row).where(eq(seats.id, row.id));
  await tx.delete(seats).where(
    inArray(
      seats.sectionId,
      r.sections.map((n) => `generic_${n}`),
    ),
  );
  await tx.delete(files).where(inArray(files.id, r.addedFiles));
  await tx.delete(library).where(inArray(library.id, r.sections));
  await tx.delete(groups).where(inArray(groups.id, r.groups));
  await tx.delete(topics).where(inArray(topics.id, r.topics));
  await tx.delete(uploads).where(eq(uploads.id, id));
}
