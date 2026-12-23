import {
  db,
  cohortSectionsTable as sections,
  cohortGroupsTable as groups,
  genericSectionsTable as library,
  workflowMapsTable as maps,
  participantsTable as people,
} from "@workspace/db";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  baseSectionId,
  getHardcodedSection,
  parseGenericSectionId,
} from "./sections";

// Use the same presence rules for the participant list and checks on section use.
// A submission is work even if the participant has since cleared the source boxes.
export const workedSectionsSql = sql`(
  select participant_id, section_id from notes where content ~ '[^[:space:]]'
  union all select participant_id, section_id from form_responses
  union all select participant_id, section_id from poll_responses where answers <> '{}'::jsonb
)`;

function hasWorkflow(value: unknown): boolean {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return false;
    }
  }
  if (!value || typeof value !== "object" || !("workflows" in value))
    return false;
  return (
    Array.isArray(value.workflows) &&
    value.workflows.some(
      (w) =>
        w &&
        typeof w === "object" &&
        Object.entries(w).some(([key, field]) => {
          if (key === "id" || (key === "name" && field === "New Workflow"))
            return false;
          return [field].flat().some((v) => typeof v === "string" && v.trim());
        }),
    )
  );
}

export async function participantWork(cohortId: number) {
  const [rows, entries, workflows] = await Promise.all([
    db
      .select({
        sectionId: sections.sectionId,
        displayName: sections.displayName,
        groupId: groups.id,
        groupName: groups.name,
        level: sections.level,
      })
      .from(sections)
      .leftJoin(
        groups,
        and(eq(groups.id, sections.groupId), eq(groups.cohortId, cohortId)),
      )
      .where(eq(sections.cohortId, cohortId))
      .orderBy(
        asc(groups.sortOrder),
        asc(groups.id),
        asc(sections.sortOrder),
        asc(sections.id),
      ),
    db.execute<{ person: number; section: string }>(sql`
      select distinct p.id as person, w.section_id as section from ${workedSectionsSql} w
      join participants p on p.id=w.participant_id where p.cohort_id=${cohortId} and w.section_id <> 'guide'`),
    db
      .select({ person: maps.participantId, data: maps.data })
      .from(maps)
      .innerJoin(people, eq(people.id, maps.participantId))
      .where(eq(people.cohortId, cohortId)),
  ]);
  const byPerson = new Map<number, Set<string>>();
  const current = new Set(rows.map((r) => r.sectionId));
  const removed = new Set<string>();
  function record(person: number, section: string) {
    if (!byPerson.has(person)) byPerson.set(person, new Set());
    byPerson.get(person)!.add(section);
    if (!current.has(section)) removed.add(section);
  }
  for (const entry of entries.rows) record(entry.person, entry.section);
  // Maps belong to a participant, not a section instance. Count the shared map once.
  const mapId = "workflow-configurator";
  const mapSection = current.has(mapId)
    ? mapId
    : (rows.find((r) => baseSectionId(r.sectionId) === mapId)?.sectionId ??
      mapId);
  for (const map of workflows)
    if (hasWorkflow(map.data)) record(map.person, mapSection);
  const ids = [...current, ...removed]
    .map((id) => parseGenericSectionId(baseSectionId(id)))
    .filter((id) => id !== null);
  const titles = new Map(
    (ids.length
      ? await db
          .select({ id: library.id, title: library.title })
          .from(library)
          .where(inArray(library.id, ids))
      : []
    ).map((s) => [s.id, s.title]),
  );
  function title(id: string) {
    const n = parseGenericSectionId(baseSectionId(id));
    return (n === null ? getHardcodedSection(id)?.title : titles.get(n)) ?? id;
  }
  return {
    byPerson,
    sections: [
      ...rows.map((r) => ({
        sectionId: r.sectionId,
        title: r.displayName?.trim() || title(r.sectionId),
        groupId: r.groupId ?? -r.level,
        groupName: r.groupName ?? `Level ${r.level}`,
        removed: false,
      })),
      ...[...removed]
        .sort()
        .map((sectionId) => ({
          sectionId,
          title: title(sectionId),
          groupId: 0,
          groupName: "No longer in this cohort",
          removed: true,
        })),
    ],
  };
}
