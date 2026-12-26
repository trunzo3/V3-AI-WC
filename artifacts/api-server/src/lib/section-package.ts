import { createHash } from "node:crypto";
import { asc, eq, inArray, sql } from "drizzle-orm";
import {
  genericSectionsTable as library,
  cohortSectionsTable as seats,
  cohortGroupsTable as groups,
  libraryTopicsTable as topics,
  sectionFilesTable as files,
} from "@workspace/db";
import { getHardcodedSection } from "./sections";
import { remapBlockSectionLinks } from "./section-content";
import type { Tx } from "./upload-review";
export const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export const layoutHash = (
  p: {
    displayName: string | null;
    code: string | null;
    visible: boolean;
    codeActive: boolean;
  },
  group: string | undefined,
  order: number,
) => hash([p.displayName, p.code, p.visible, p.codeActive, group, order]);
export async function attachments(tx: Tx, refs: string[]) {
  return (
    await tx
      .select({
        id: files.id,
        ref: files.sectionId,
        name: files.filename,
        mime: files.mimeType,
        size: sql<number>`octet_length(decode(${files.storagePath},'base64'))`,
        digest: sql<string>`encode(sha256(decode(${files.storagePath},'base64')),'hex')`,
      })
      .from(files)
      .where(inArray(files.sectionId, refs))
      .orderBy(asc(files.id))
  ).map((f) => ({
    ...f,
    path: `files/${f.id}/${f.name.replace(/[\\/:\x00-\x1f]/g, "-").slice(-200)}`,
  }));
}
export async function sectionPackage(tx: Tx, cohortId: number) {
  const rows = await tx
    .select({ s: library, p: seats, g: groups, t: topics })
    .from(seats)
    .innerJoin(groups, eq(groups.id, seats.groupId))
    .leftJoin(library, sql`${seats.sectionId}='generic_'||${library.id}`)
    .leftJoin(topics, eq(topics.id, library.topicId))
    .where(eq(seats.cohortId, cohortId))
    .orderBy(asc(groups.sortOrder), asc(seats.sortOrder), asc(seats.id));
  const media = await attachments(
    tx,
    rows
      .filter((r) => r.s && !r.s.contentBlocks.some((b) => b.type === "guide"))
      .map((r) => r.p.sectionId),
  );
  const excluded: string[] = [],
    map = new Map<string, string>();
  const orders = new Map<number, number>();
  const supported = rows.flatMap(({ s, p, g, t }) => {
    const order = (orders.get(g.id) ?? 0) + 1;
    orders.set(g.id, order);
    const attached = media.filter((f) => f.ref === p.sectionId);
    const reason = !s
      ? "built-in section"
      : s.contentBlocks.some((b) => b.type === "guide")
        ? "guide module"
        : s.contentBlocks.some(
              (b) =>
                (b.type === "image" || b.type === "download") &&
                !attached.some((f) => f.id === b.fileId),
            )
          ? "missing attachment"
          : attached.some((f) => !/\.(pdf|png|jpe?g|webp)$/i.test(f.path))
            ? "unsupported attachment"
            : "";
    if (!s || reason) {
      excluded.push(
        `${p.displayName || s?.title || getHardcodedSection(p.sectionId)?.title || p.sectionId} — ${reason}`,
      );
      return [];
    }
    const key = `section-${s.id}`;
    map.set(p.sectionId, key);
    return [{ s, p, g, t, attached, key, order }];
  });
  const sections = supported.map(({ s, p, g, t, attached, key, order }) => ({
    key,
    id: s.id,
    revision: s.updatedAt?.toISOString(),
    layoutRevision: layoutHash(p, g.name, order),
    title: s.title,
    displayName: p.displayName,
    visible: p.visible,
    code: p.code,
    codeActive: p.codeActive,
    archived: s.archived,
    defaultLevel: s.defaultLevel,
    topic: t?.name ?? null,
    group: g.name,
    order,
    goalText: s.goalText,
    badgeLabel: s.badgeLabel,
    sectionType: s.sectionType,
    includeInWorkbook: s.includeInWorkbook,
    showNotesField: s.showNotesField,
    files: attached.map((f) => f.path),
    blocks: s.contentBlocks.map((raw) => {
      const b = remapBlockSectionLinks(raw, map);
      if (b.type !== "image" && b.type !== "download") return b;
      const { fileId, ...rest } = b;
      return { ...rest, file: attached.find((f) => f.id === fileId)!.path };
    }),
  }));
  return { sections, excluded, files: supported.flatMap((r) => r.attached) };
}
