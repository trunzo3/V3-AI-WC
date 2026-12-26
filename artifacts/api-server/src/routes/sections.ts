import {submissionKeys} from "../lib/submission";
import { getBuiltinConversion } from "../lib/builtin-conversions";
import { baseSectionId } from "../lib/sections";
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  cohortSectionsTable,
  unlockedSectionsTable,
  genericSectionsTable,
  cohortsTable,
  notesTable,
} from "@workspace/db";
import {
  ALL_SECTIONS,
  getHardcodedSection,
  isGenericSectionId,
  parseGenericSectionId,
} from "../lib/sections";
import { requireParticipant, getParticipantContext } from "../middlewares/auth";
import { isSectionUnlocked } from "../lib/section-access";
import {
  getCohortGroups,
  groupIdForRow,
  groupOrderIndex,
} from "../lib/cohort-groups";

const router: IRouter = Router();

// Mirrors the full admin-authored block union (text, prompt, callout, cards,
// steps, link, field, form). Kept loose — blocks are stored as JSON and passed
// through to the client verbatim; narrowing this type here would silently
// strip newer block types from the participant payload.
interface GenericContentBlockResponse {
  type: string;
  [key: string]: unknown;
}

interface SectionResponse {
  id: string;
  title: string;
  description: string;
  /** Legacy level (frozen); kept for older clients. */
  level: number;
  groupId: number;
  sortOrder: number;
  type: string;
  unlocked: boolean;
  hasCode: boolean;
  hasNotes: boolean;
  questionLabels?: Record<string, string>;
  isGeneric: boolean;
  generic: {
    submissionKeys: string[];
    contentBlocks: GenericContentBlockResponse[];
    goalText: string | null;
    showNotesField: boolean;
    badgeLabel: string | null;
    slug: string | null;
  } | null;
}

router.get("/sections", requireParticipant, async (req, res) => {
  const { participantId, cohortId } = getParticipantContext(req);

  const [cohort] = await db
    .select()
    .from(cohortsTable)
    .where(eq(cohortsTable.id, cohortId))
    .limit(1);
  if (!cohort) {
    res.status(404).json({ error: "Program not found." });
    return;
  }

  const cohortSections = await db
    .select()
    .from(cohortSectionsTable)
    .where(
      and(
        eq(cohortSectionsTable.cohortId, cohortId),
        eq(cohortSectionsTable.visible, true),
      ),
    );

  const genericIds = cohortSections
    .map((cs) => parseGenericSectionId(cs.sectionId))
    .filter((n): n is number => n !== null);

  const genericRows = genericIds.length
    ? await db
        .select()
        .from(genericSectionsTable)
        .where(inArray(genericSectionsTable.id, genericIds))
    : [];
  const genericById = new Map(genericRows.map((g) => [g.id, g] as const));

  const unlockedRows = await db
    .select({ sectionId: unlockedSectionsTable.sectionId })
    .from(unlockedSectionsTable)
    .where(eq(unlockedSectionsTable.participantId, participantId));
  const unlockedIds = new Set(unlockedRows.map((u) => u.sectionId));

  // Section ids where the participant has saved at least one non-empty note.
  const noteRows = await db
    .select({ sectionId: notesTable.sectionId })
    .from(notesTable)
    .where(
      and(
        eq(notesTable.participantId, participantId),
        sql`length(trim(${notesTable.content})) > 0`,
      ),
    );
  const sectionsWithNotes = new Set(noteRows.map((n) => n.sectionId));

  const groups = await getCohortGroups(cohort);
  const groupById = new Map(groups.map((g) => [g.id, g] as const));
  const orderIdx = groupOrderIndex(groups);

  const sections: SectionResponse[] = [];
  for (const cs of cohortSections) {
    let title = cs.displayName ?? "";
    let description = "";
    let type = "exercise";
    let isGeneric = false;
    let generic: SectionResponse["generic"] = null;

    if (isGenericSectionId(cs.sectionId)) {
      const numericId = parseGenericSectionId(cs.sectionId);
      const g = numericId !== null ? genericById.get(numericId) : null;
      if (!g) continue; // dangling reference — skip silently
      if (!title) title = g.title;
      type = g.sectionType;
      isGeneric = true;
      generic = {
        submissionKeys: submissionKeys(cs.sectionId,g.contentBlocks),
        contentBlocks: Array.isArray(g.contentBlocks)
          ? (g.contentBlocks as GenericContentBlockResponse[])
          : [],
        goalText: g.goalText,
        showNotesField: g.showNotesField,
        badgeLabel: g.badgeLabel,
        slug: g.slug,
      };
    } else {
      const hard = getHardcodedSection(cs.sectionId);
      if (!hard) continue;
      if (!title) title = hard.title;
      description = hard.description;
      type = hard.type;
    }

    const gid = groupIdForRow(cohort, cs);
    const group = gid == null ? undefined : groupById.get(gid);
    if (!group) continue; // row without a group — never shown

    // Single unlock rule shared with the participant file routes.
    const unlocked = isSectionUnlocked({
      groupOpen: group.isOpen,
      codeActive: cs.codeActive,
      explicitlyUnlocked: unlockedIds.has(cs.sectionId),
    });

    const builtin =
      !isGeneric && getBuiltinConversion(baseSectionId(cs.sectionId));
    const questionLabels =
      builtin && builtin.kind === "convertible"
        ? Object.fromEntries(
            builtin
              .blocks({ llmTools: [], variants: new Map() })
              .flatMap((b) =>
                b.type === "field"
                  ? [[b.fieldKey, b.label]]
                  : b.type === "form"
                    ? b.fields.map((f) => [f.fieldKey, f.label])
                    : [],
              ),
          )
        : undefined;
    sections.push({
      questionLabels,
      id: cs.sectionId,
      title,
      description,
      level: cs.level,
      groupId: group.id,
      sortOrder: cs.sortOrder,
      type,
      unlocked,
      hasCode: Boolean(cs.code) && cs.codeActive,
      hasNotes: sectionsWithNotes.has(cs.sectionId),
      isGeneric,
      generic,
    });
  }

  sections.sort((a, b) =>
    a.groupId === b.groupId
      ? a.sortOrder - b.sortOrder
      : (orderIdx.get(a.groupId) ?? 0) - (orderIdx.get(b.groupId) ?? 0),
  );

  res.set("Cache-Control", "no-store");
  res.json({
    sections,
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      sortOrder: g.sortOrder,
      isOpen: g.isOpen,
    })),
  });
});

const unlockSchema = z.object({ code: z.string().trim().min(1) });

router.post("/sections/unlock", requireParticipant, async (req, res) => {
  const parsed = unlockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Code is required." });
    return;
  }
  const code = parsed.data.code;
  const { participantId, cohortId } = getParticipantContext(req);

  const matches = await db
    .select()
    .from(cohortSectionsTable)
    .where(
      and(
        eq(cohortSectionsTable.cohortId, cohortId),
        eq(cohortSectionsTable.codeActive, true),
        sql`lower(${cohortSectionsTable.code}) = ${code.toLowerCase()}`,
      ),
    );

  if (matches.length === 0) {
    res.status(404).json({ error: "Code not recognized." });
    return;
  }

  await db
    .insert(unlockedSectionsTable)
    .values(
      matches.map((m) => ({
        participantId,
        sectionId: m.sectionId,
      })),
    )
    .onConflictDoNothing();

  const first = matches[0]!;

  let title = first.displayName ?? "";
  let type = "exercise";
  if (isGenericSectionId(first.sectionId)) {
    const numericId = parseGenericSectionId(first.sectionId);
    if (numericId !== null) {
      const [g] = await db
        .select()
        .from(genericSectionsTable)
        .where(eq(genericSectionsTable.id, numericId))
        .limit(1);
      if (g) {
        if (!title) title = g.title;
        type = g.sectionType;
      }
    }
  } else {
    const hard = getHardcodedSection(first.sectionId);
    if (hard) {
      if (!title) title = hard.title;
      type = hard.type;
    }
  }

  res.set("Cache-Control", "no-store");
  res.json({
    section: {
      id: first.sectionId,
      title,
      level: first.level,
      type,
    },
    unlockedCount: matches.length,
  });
});

export default router;
// Suppress "unused" warning for ALL_SECTIONS in some bundlers — re-export keeps
// it tree-shake friendly while still allowing import-side use elsewhere.
export { ALL_SECTIONS };
