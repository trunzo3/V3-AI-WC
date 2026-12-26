import { layoutHash } from "./section-package";
import { asc, eq, inArray } from "drizzle-orm";
import {
  cohortSectionsTable as seats,
  cohortsTable as cohorts,
  genericSectionsTable as library,
  type GenericSection,
  type CohortSection,
} from "@workspace/db";
import { isDeepStrictEqual as same } from "node:util";
import {
  remapBlockSectionLinks,
  answerLinkTexts,
  SECTION_PLACEHOLDER_RE,
} from "./section-content";
import { getHardcodedSection } from "./sections";
import { impact } from "./section-editor";
import { UploadProblem } from "./upload-package";
import type { Review, Tx } from "./upload-review";
export const norm = (v: string) => v.trim().toLowerCase();
export const ordered = (a: CohortSection, b: CohortSection) =>
  a.sortOrder - b.sortOrder || a.id - b.id;
export async function updateReview(tx: Tx, plan: Review, skip: number[]) {
  const { sections, current, groups, topics } = plan;
  const rows = await tx
    .select()
    .from(library)
    .where(
      inArray(library.id, [
        ...current
          .map((r) => Number(r.sectionId.slice(8)))
          .filter((n) => Number.isSafeInteger(n) && n > 0),
        ...sections.map((s) => s.id ?? 0),
      ]),
    );
  const usage = await tx
    .select({ ref: seats.sectionId, name: cohorts.name, cid: cohorts.id })
    .from(seats)
    .innerJoin(cohorts, eq(cohorts.id, seats.cohortId))
    .orderBy(asc(seats.id));
  const mapping = new Map<string, string>();
  const skipped = new Set<string>();
  sections.forEach((s, i) => {
    if (skip.includes(i) && !s.matchedId) skipped.add(s.key);
    if (s.matchedId) mapping.set(s.key, `generic_${s.matchedId}`);
  });
  const items = [];
  for (const [i, s] of sections.entries()) {
    const old = rows.find((r) => r.id === s.matchedId);
    const ref = `generic_${s.matchedId}`;
    const seat = current.find((r) => r.sectionId === ref);
    const group = groups.find((g) => g.id === seat?.groupId)?.name;
    const position =
      current
        .filter((r) => r.groupId === seat?.groupId)
        .sort(ordered)
        .findIndex((r) => r.id === seat?.id) + 1;
    const topic = topics.find((t) => t.id === old?.topicId)?.name ?? null;
    const contentBlocks = s.contentBlocks.map((b) =>
      remapBlockSectionLinks(b, mapping),
    );
    if (
      !skip.includes(i) &&
      s.contentBlocks.some((b) =>
        b.type === "recap"
          ? skipped.has(b.source)
          : answerLinkTexts(b).some((t) =>
              [...t.matchAll(SECTION_PLACEHOLDER_RE)].some((m) =>
                skipped.has(m[1]),
              ),
            ),
      )
    )
      plan.errors.push(`${s.title}: refers to a skipped new section.`);
    const patch = {
      title: s.title,
      goalText: s.goalText ?? null,
      badgeLabel: s.badgeLabel ?? null,
      sectionType: s.sectionType,
      showNotesField: s.showNotesField,
      includeInWorkbook: s.includeInWorkbook,
      archived: s.archived ?? old?.archived ?? false,
      defaultLevel: s.defaultLevel ?? old?.defaultLevel ?? 3,
      contentBlocks,
    };
    const layout = {
      displayName:
        s.displayName === undefined
          ? (seat?.displayName ?? null)
          : s.displayName,
      visible: s.visible ?? seat?.visible ?? true,
      code: s.code === undefined ? (seat?.code ?? null) : s.code,
      codeActive: s.codeActive ?? seat?.codeActive ?? true,
    };
    const changes: string[] = [],
      warnings: string[] = [];
    if (old && seat) {
      if ((group && norm(group) !== norm(s.group)) || position !== s.order)
        changes.push(
          `Move from ${group} · ${position} to ${s.group} · ${s.order}`,
        );
      if ((topic ? norm(topic) : null) !== (s.noTopic ? null : norm(s.topic)))
        changes.push(
          `Topic: ${topic ?? "None"} → ${s.noTopic ? "None" : s.topic}`,
        );
      const labels: Record<string, string> = {
        title: "Title",
        displayName: "Cohort title",
        visible: "Visible",
        code: "Section code",
        codeActive: "Require code",
        archived: "Archived",
        defaultLevel: "Default level",
        goalText: "Goal",
        badgeLabel: "Badge",
        sectionType: "Type",
        includeInWorkbook: "In workbook",
        showNotesField: "Your Notes",
      };
      const before: Record<string, unknown> = { ...old, ...seat };
      for (const [k, v] of Object.entries({ ...patch, ...layout }))
        if (labels[k] && before[k] !== v)
          changes.push(`${labels[k]}: ${before[k] ?? "None"} → ${v ?? "None"}`);
      const labelsByType: Record<string, string> = {
        text: "paragraph",
        field: "answer box",
        prompt: "copy box",
      };
      const unmatched = new Set(old.contentBlocks.map((_, j) => j));
      const name = (t: string) => labelsByType[t] ?? t;
      const edits = contentBlocks.map((b, j) => {
        const prior = old.contentBlocks.findIndex(
          (a, k) => unmatched.has(k) && same(a, b),
        );
        if (prior >= 0) {
          unmatched.delete(prior);
          if (prior !== j)
            changes.push(
              `Move ${name(b.type)} from block ${prior + 1} to ${j + 1}`,
            );
        }
        return prior;
      });
      edits.forEach((prior, j) => {
        if (prior >= 0) return;
        const b = contentBlocks[j],
          a = old.contentBlocks[j];
        if (unmatched.has(j) && a.type === b.type) {
          unmatched.delete(j);
          const wording =
            b.type === "field" && a.type === "field" && a.label !== b.label
              ? ` · “${a.label}” → “${b.label}”`
              : "";
          changes.push(
            `Edit ${name(b.type)} at block ${j + 1}${wording.replace(/\{\{[^{}]*\}\}/g, "[linked answer]")}`,
          );
        } else changes.push(`Add ${name(b.type)} at block ${j + 1}`);
      });
      for (const j of unmatched)
        changes.push(
          `Remove ${name(old.contentBlocks[j].type)} at block ${j + 1}`,
        );
      for (const [path, n] of Object.entries(s.media))
        if (n < 0) changes.push(`Attach ${path.split("/").pop()}`);
      if (
        changes.length &&
        ((s.revision && old.updatedAt?.toISOString() !== s.revision) ||
          (s.layoutRevision &&
            s.layoutRevision !== layoutHash(seat, group, position)))
      )
        warnings.push(
          "Edited in the app since download. Applying this file will replace that edit.",
        );
      const names = usage.filter((u) => u.ref === ref).map((u) => u.name);
      if (names.length > 1)
        warnings.push(
          `Used in ${names.length} cohorts: ${names.join(", ")}. Your changes will appear in all of them.`,
        );
    }
    const effect =
      old && changes.length
        ? await impact(tx, old, contentBlocks, undefined, patch.showNotesField)
        : { moves: [], warnings: [] };
    items.push({
      s,
      old,
      seat,
      patch,
      layout,
      moves: effect.moves,
      skip: skip.includes(i),
      origin: rows.find((r) => r.id === s.id)?.id,
      view: {
        ...s,
        changes,
        warnings: [...warnings, ...effect.warnings],
        disconnect: !!effect.warnings.length,
        before: old
          ? { ...old, title: seat?.displayName || old.title }
          : undefined,
        beforeGroup: group,
        beforePosition: position,
        status: !old ? "New" : changes.length ? "Update" : "No changes",
      },
    });
  }
  const omitted = current
    .filter(
      (r) => !sections.some((s) => "generic_" + s.matchedId === r.sectionId),
    )
    .map(
      (r) =>
        r.displayName ||
        rows.find((s) => "generic_" + s.id === r.sectionId)?.title ||
        getHardcodedSection(r.sectionId)?.title ||
        r.sectionId,
    );
  return { items, omitted };
}
export type UpdatePlan = Awaited<ReturnType<typeof updateReview>>;
