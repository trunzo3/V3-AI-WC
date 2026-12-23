import {editorInfo,editSection} from "../lib/section-editor";
import {GetSectionEditorParams,GetSectionEditorResponse} from "@workspace/api-zod";
import { getCohortLevelNames } from "../lib/cohort-level-names";
import { cohortSettingsSchema } from "../lib/cohort-branding";
import { guideBlockSchema, remapGuideBlockFiles, remapGuideSettingFiles } from "../lib/guide";
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  cohortsTable,
  cohortSectionsTable,
  contentVariantsTable,
  genericSectionsTable,
  seededSectionRemovalsTable,
  llmToolsTable,
  safariLibraryTable,
  cohortSafariTabsTable,
  feedbackCategoriesTable,
  feedbackTable,
  appSettingsTable,
  participantsTable,
  notesTable,
  unlockedSectionsTable,
  workflowMapsTable,
  formResponsesTable,
  sectionFilesTable,
  DEFAULT_FACILITATOR_MESSAGE,
  DEFAULT_TIER_ACCESS,
} from "@workspace/db";
import { requireAdmin } from "../middlewares/auth";
import { seedCohortSections } from "../lib/cohort-sections";
import {
  getCohortGroups,
  isCohortConverted,
  createStartingGroups,
  LEGACY_TIER_ACCESS_ALL_LOCKED,
  topicIdForLegacyLevel,
} from "../lib/cohort-groups";

/** Topic for library sections created without one: the "AI Builder" topic. */
async function defaultTopicId(): Promise<number | null> {
  return topicIdForLegacyLevel(3);
}
import { cohortGroupsTable, libraryTopicsTable, pollResponsesTable } from "@workspace/db";
import type { GenericContentBlock } from "@workspace/db";
import { findPollBlock, tallyPoll } from "./poll-responses";
import { attachSeededGenericSectionsToCohort } from "../lib/seeded-generic-sections";
import { baseSectionId, getHardcodedSection, parseGenericSectionId } from "../lib/sections";
import { getBuiltinConversion, getBuiltinGoal } from "../lib/builtin-conversions";
import { sanitizeRichHtml, sanitizeRichHtmlNullable } from "../lib/sanitize";

const router: IRouter = Router();

// ----- Admin auth ---------------------------------------------------------

const loginSchema = z.object({ password: z.string() });

router.post("/admin/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Password required." });
    return;
  }
  const expected = process.env["ADMIN_PASSWORD"];
  if (!expected) {
    req.log?.error("ADMIN_PASSWORD not configured");
    res.status(500).json({ error: "Admin auth not configured." });
    return;
  }
  if (parsed.data.password !== expected) {
    res.status(401).json({ error: "Invalid password." });
    return;
  }
  req.session = req.session ?? {};
  req.session.isAdmin = true;
  res.set("Cache-Control", "no-store");
  res.json({ success: true });
});

router.post("/admin/logout", (req, res) => {
  if (req.session) {
    req.session.isAdmin = false;
  }
  res.json({ success: true });
});

router.get("/admin/me", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ isAdmin: Boolean(req.session?.isAdmin) });
});

import { DEFAULT_HOME_MESSAGE, newCohortSettings } from "../lib/cohort-wording";

// ----- Cohort management --------------------------------------------------

const tierAccessSchema = z.record(z.string(), z.boolean());

// Per-cohort sidebar/workbook labels for level groups, keyed "1".."4".
// Blank values are dropped so the app default label shows again.
const levelNamesSchema = z
  .record(z.string().regex(/^[1-4]$/), z.string().trim().max(80))
  .transform((m) =>
    Object.fromEntries(Object.entries(m).filter(([, v]) => v.length > 0)),
  );

function withLevelNames<T extends { settings: Record<string, unknown> | null }>(c: T) {
  return { ...c, levelNames: getCohortLevelNames(c.settings) };
}

const createCohortSchema = z.object({
  settings: cohortSettingsSchema.optional(),
  name: z.string().trim().min(1),
  audienceType: z.string().trim().default("general"),
  cohortCode: z.string().trim().min(1),
  facilitatorMessage: z
    .string()
    .optional()
    .transform((v) => (v == null ? v : sanitizeRichHtml(v))),
  homeMessage: z
    .string()
    .nullish()
    .transform((v) => sanitizeRichHtmlNullable(v ?? null)),
  tierAccess: tierAccessSchema.optional(),
  workbookEnabled: z.boolean().optional(),
  showSelfAssessment: z.boolean().optional(),
  showContactCards: z.boolean().optional(),
  levelNames: levelNamesSchema.optional(),
  // "starting" = starting groups (all locked) + starting sections;
  // "empty" = no groups and no sections.
  startWith: z.enum(["starting", "empty"]).default("starting"),
});

router.get("/admin/cohorts", requireAdmin, async (_req, res) => {
  const rows = await db
    .select()
    .from(cohortsTable)
    .orderBy(desc(cohortsTable.createdAt));
  const cohorts = [];
  for (const c of rows) {
    const groups = (await getCohortGroups(c)).map((g) => ({ id: g.id, name: g.name, sortOrder: g.sortOrder, isOpen: g.isOpen, legacyLevel: g.legacyLevel }));
    cohorts.push({ ...withLevelNames(c), groups, groupsConverted: isCohortConverted(c) });
  }
  res.set("Cache-Control", "no-store");
  res.json({ cohorts });
});

router.post("/admin/cohorts", requireAdmin, async (req, res) => {
  const parsed = createCohortSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: parsed.error.issues[0]?.message ?? "Invalid input." });
    return;
  }
  const data = parsed.data;
  try {
    const [created] = await db
      .insert(cohortsTable)
      .values({
        name: data.name,
        audienceType: data.audienceType,
        cohortCode: data.cohortCode,
        facilitatorMessage:
          data.facilitatorMessage ?? DEFAULT_FACILITATOR_MESSAGE,
        homeMessage: data.homeMessage ?? DEFAULT_HOME_MESSAGE,
        // Legacy column (frozen): new cohorts start with nothing open.
        tierAccess: data.tierAccess ?? LEGACY_TIER_ACCESS_ALL_LOCKED,
        workbookEnabled: data.workbookEnabled ?? true,
        showSelfAssessment: data.showSelfAssessment ?? false,
        showContactCards: data.showContactCards ?? true,
        settings: { ...newCohortSettings(data.settings), ...(data.levelNames ? { levelNames: data.levelNames } : {}) },
      })
      .returning();
    if (!created) throw new Error("Failed to create cohort.");
    if (data.startWith === "empty") {
      await createStartingGroups(created.id, []);
    } else {
      const groupByLevel = await seedCohortSections(created.id);
      await attachSeededGenericSectionsToCohort(created.id, groupByLevel);
    }
    res.set("Cache-Control", "no-store");
    res.status(201).json({ cohort: withLevelNames(created) });
  } catch (err) {
    if (err instanceof Error && err.message.includes("duplicate")) {
      res.status(409).json({ error: "Cohort code already in use." });
      return;
    }
    throw err;
  }
});

router.get("/admin/cohorts/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  const [cohort] = await db
    .select()
    .from(cohortsTable)
    .where(eq(cohortsTable.id, id))
    .limit(1);
  if (!cohort) {
    res.status(404).json({ error: "Cohort not found." });
    return;
  }
  res.set("Cache-Control", "no-store");
  res.json({ cohort });
});

const updateCohortSchema = z.object({
  name: z.string().trim().min(1).optional(),
  audienceType: z.string().trim().optional(),
  cohortCode: z.string().trim().min(1).optional(),
  facilitatorMessage: z
    .string()
    .optional()
    .transform((v) => (v == null ? v : sanitizeRichHtml(v))),
  homeMessage: z
    .string()
    .nullish()
    .transform((v) => sanitizeRichHtmlNullable(v ?? null)),
  tierAccess: tierAccessSchema.optional(),
  workbookEnabled: z.boolean().optional(),
  showSelfAssessment: z.boolean().optional(),
  showContactCards: z.boolean().optional(),
  settings: cohortSettingsSchema.optional(),
  levelNames: levelNamesSchema.optional(),
});

router.put("/admin/cohorts/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  const parsed = updateCohortSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input." });
    return;
  }
  const { levelNames, ...rest } = parsed.data;
  let settingsPatch: Record<string, unknown> | undefined;
  if (levelNames !== undefined || rest.settings !== undefined) {
    // Merge into the existing settings blob so other keys survive. Callers
    // that want to clear a key must send it explicitly (e.g. as "").
    const [current] = await db
      .select({ settings: cohortsTable.settings })
      .from(cohortsTable)
      .where(eq(cohortsTable.id, id))
      .limit(1);
    settingsPatch = {
      ...(current?.settings ?? {}),
      ...(rest.settings ?? {}),
      ...(levelNames !== undefined ? { levelNames } : {}),
    };
  }
  const [updated] = await db
    .update(cohortsTable)
    .set({
      ...rest,
      ...(settingsPatch !== undefined ? { settings: settingsPatch } : {}),
      updatedAt: new Date(),
    })
    .where(eq(cohortsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Cohort not found." });
    return;
  }
  res.set("Cache-Control", "no-store");
  res.json({ cohort: withLevelNames(updated) });
});

// Drizzle wraps driver errors ("Failed query: ...") with the pg error as
// `cause`, so check the cause's code/message rather than the outer message.
function isUniqueViolation(err: unknown): boolean {
  let e: unknown = err;
  for (let i = 0; i < 3 && e; i++) {
    if (typeof e === "object") {
      const o = e as { code?: unknown; message?: unknown; cause?: unknown };
      if (o.code === "23505") return true;
      if (typeof o.message === "string" && o.message.includes("duplicate key")) return true;
      e = o.cause;
    } else break;
  }
  return false;
}

class DuplicateCohortError extends Error {}

// Same placeholder shape as PLACEHOLDER_RE in the workshop's
// use-resolve-template hook: {{ sectionId : fieldKey }}.
const SECTION_PLACEHOLDER_RE = /\{\{\s*([^:{}\s]+)\s*:\s*([^{}]*?)\s*\}\}/g;

function remapPlaceholders(text: string, idMap: Map<string, string>): string {
  return text.replace(SECTION_PLACEHOLDER_RE, (all, sectionId: string, fieldKey: string) => {
    const next = idMap.get(sectionId);
    return next ? `{{${next}:${fieldKey}}}` : all;
  });
}

// Rewrite the cross-section references in one content block (prompt
// content, field prefill, recap source). Returns the same object when
// nothing changed so callers can skip the write.
function remapBlockSectionLinks(block: GenericContentBlock, idMap: Map<string, string>): GenericContentBlock {
  if (block.type === "prompt" && typeof block.content === "string") {
    const content = remapPlaceholders(block.content, idMap);
    return content === block.content ? block : { ...block, content };
  }
  if(block.type==='form' && block.template){
    const template=remapPlaceholders(block.template,idMap);
    return template===block.template?block:{...block,template};
  }
  if (block.type === "field" && typeof block.prefill === "string") {
    const prefill = remapPlaceholders(block.prefill, idMap);
    return prefill === block.prefill ? block : { ...block, prefill };
  }
  if (block.type === "recap") {
    const source = idMap.get(block.source);
    return source ? { ...block, source } : block;
  }
  return block;
}

const duplicateCohortSchema = z.object({
  name: z.string().trim().min(1),
  cohortCode: z.string().trim().min(1),
});

class MakeEditableBlockedError extends Error {
  constructor(public readonly blockedBy: string) {
    super(`This section can't be made editable: its "${blockedBy}" can't be expressed with the standard content blocks.`);
  }
}

// "Make editable": convert one cohort's built-in section row into a brand-new
// generic library section built from the catalogued block transcription of
// that built-in. Only this cohort's row is repointed; other cohorts keep the
// hardcoded section. Notes are copied (not moved) for this cohort's
// participants where the field key exists in the new section. Files attached
// to the built-in are left where they are.
router.post(
  "/admin/cohorts/:cohortId/sections/:sectionId/make-editable",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    const sectionId = String(req.params.sectionId);
    if (!Number.isInteger(cohortId) || !sectionId) {
      res.status(400).json({ error: "Invalid cohort or section id." });
      return;
    }
    if (parseGenericSectionId(sectionId) !== null) {
      res.status(400).json({ error: "Only built-in sections can be made editable." });
      return;
    }
    const hard = getHardcodedSection(sectionId);
    if (!hard) {
      res.status(404).json({ error: "Built-in section not found." });
      return;
    }
    const conversion = getBuiltinConversion(baseSectionId(sectionId));
    if (!conversion) {
      res.status(422).json({
        error: `This section can't be made editable: no conversion is defined for "${hard.title}".`,
        blockedBy: hard.title,
      });
      return;
    }
    if (conversion.kind === "blocked") {
      const err = new MakeEditableBlockedError(conversion.blockedBy);
      res.status(422).json({ error: err.message, blockedBy: conversion.blockedBy });
      return;
    }

    try {
      const result = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(cohortSectionsTable)
          .where(
            and(
              eq(cohortSectionsTable.cohortId, cohortId),
              eq(cohortSectionsTable.sectionId, sectionId),
            ),
          )
          .limit(1);
        if (!row) return null;

        // Snapshot runtime inputs the built-in reads live (LLM tool links,
        // cohort content overrides) so the copy matches what participants
        // in this cohort see today.
        const tools = await tx
          .select({ displayLabel: llmToolsTable.displayLabel, url: llmToolsTable.url })
          .from(llmToolsTable)
          .where(and(eq(llmToolsTable.active, true), eq(llmToolsTable.showInVerification, true)))
          .orderBy(asc(llmToolsTable.sortOrder), asc(llmToolsTable.id));
        // Variants are keyed by the exact row id participants request
        // (aliases like foo__copy1 have their own), not the base id.
        const variantRows = await tx
          .select({ blockKey: contentVariantsTable.blockKey, content: contentVariantsTable.content })
          .from(contentVariantsTable)
          .where(
            and(
              eq(contentVariantsTable.cohortId, cohortId),
              eq(contentVariantsTable.sectionId, sectionId),
            ),
          );
        // Run the generated blocks through the same validation + HTML
        // sanitization as admin-authored sections so the copy is exactly what
        // an admin could have saved by hand.
        const blocks = z.array(contentBlockSchema).parse(
          conversion.blocks({
            llmTools: tools,
            variants: new Map(variantRows.map((v) => [v.blockKey, v.content] as const)),
          }),
        );
        const fieldKeyError = validateFieldKeys(blocks);
        if (fieldKeyError) throw new Error(fieldKeyError);

        const [created] = await tx
          .insert(genericSectionsTable)
          .values({
            title: hard.title,
            goalText: getBuiltinGoal(baseSectionId(sectionId), hard.description),
            sectionType: hard.type === "locked" ? "exercise" : hard.type,
            showNotesField: conversion.showNotesField,
            includeInWorkbook: conversion.includeInWorkbook ?? true,
            badgeLabel: null,
            defaultLevel: row.level,
            topicId: await topicIdForLegacyLevel(row.level),
            contentBlocks: blocks,
          })
          .returning({ id: genericSectionsTable.id });
        if (!created) throw new Error("Failed to create library section.");
        const newSectionId = `generic_${created.id}`;

        await tx
          .update(cohortSectionsTable)
          .set({ sectionId: newSectionId })
          .where(eq(cohortSectionsTable.id, row.id));

        // Carry participant notes across for field keys the new section has
        // (plus the automatic "notes" field). Copies, so the built-in's notes
        // remain intact for any other cohort still using it.
        const keys = new Set<string>();
        if (conversion.showNotesField) keys.add("notes");
        for (const b of blocks) {
          if (b.type === "field") keys.add(b.fieldKey);
          if (b.type === "form") for (const f of b.fields) keys.add(f.fieldKey);
        }
        let notesCarried = 0;
        if (keys.size > 0) {
          const participantIds = (
            await tx
              .select({ id: participantsTable.id })
              .from(participantsTable)
              .where(eq(participantsTable.cohortId, cohortId))
          ).map((p) => p.id);
          if (participantIds.length > 0) {
            const existing = await tx
              .select()
              .from(notesTable)
              .where(
                and(
                  inArray(notesTable.participantId, participantIds),
                  eq(notesTable.sectionId, sectionId),
                  inArray(notesTable.fieldKey, [...keys]),
                ),
              );
            if (existing.length > 0) {
              await tx.insert(notesTable).values(
                existing.map((n) => ({
                  participantId: n.participantId,
                  sectionId: newSectionId,
                  fieldKey: n.fieldKey,
                  content: n.content,
                })),
              );
              notesCarried = existing.length;
            }
          }
        }

        // Participants who already unlocked the built-in (entered its code)
        // must not be locked out of the copy: mirror their unlock rows.
        const cohortParticipantIds = (
          await tx
            .select({ id: participantsTable.id })
            .from(participantsTable)
            .where(eq(participantsTable.cohortId, cohortId))
        ).map((p) => p.id);
        if (cohortParticipantIds.length > 0) {
          const unlocks = await tx
            .select({ participantId: unlockedSectionsTable.participantId })
            .from(unlockedSectionsTable)
            .where(
              and(
                inArray(unlockedSectionsTable.participantId, cohortParticipantIds),
                eq(unlockedSectionsTable.sectionId, sectionId),
              ),
            );
          if (unlocks.length > 0) {
            await tx.insert(unlockedSectionsTable).values(
              unlocks.map((u) => ({ participantId: u.participantId, sectionId: newSectionId })),
            );
          }
        }

        return { sectionId: newSectionId, genericSectionId: created.id, notesCarried };
      }, { isolationLevel: "repeatable read" });

      if (!result) {
        res.status(404).json({ error: "This cohort has no row for that section." });
        return;
      }
      res.set("Cache-Control", "no-store");
      res.status(201).json(result);
    } catch (err) {
      console.error("make-editable failed", err);
      res.status(500).json({ error: "Failed to make the section editable." });
    }
  },
);

// Duplicate a cohort: copies cohort settings and every cohort_sections row.
// Admin-created (unslugged) generic sections are cloned into new library rows
// so the two cohorts never share editable content; built-in sections and
// seeded (slugged) modules are referenced as-is. Seeded-module tombstones are
// copied so startup seeding doesn't re-add modules removed from the source.
// Participants, notes, unlocks, and form responses are not copied.
router.post("/admin/cohorts/:id/duplicate", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  const parsed = duplicateCohortSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: parsed.error.issues[0]?.message ?? "Invalid input." });
    return;
  }
  const { name, cohortCode } = parsed.data;

  try {
    // Read everything inside one REPEATABLE READ snapshot so settings,
    // section rows, library rows, files and tombstones are all consistent.
    const created = await db.transaction(async (tx) => {
      const [source] = await tx
        .select()
        .from(cohortsTable)
        .where(eq(cohortsTable.id, id))
        .limit(1);
      if (!source) return null;

      const [cohort] = await tx
        .insert(cohortsTable)
        .values({
          name,
          cohortCode,
          audienceType: source.audienceType,
          facilitatorMessage: source.facilitatorMessage,
          homeMessage: source.homeMessage,
          tierAccess: source.tierAccess,
          workbookEnabled: source.workbookEnabled,
          showCoachingLinks: source.showCoachingLinks,
          showSelfAssessment: source.showSelfAssessment,
          showContactCards: source.showContactCards,
          settings: source.settings,
        })
        .returning();
      if (!cohort) throw new Error("Failed to create cohort.");

      // Groups: copy every group row (name, order, open state) and remember
      // the id mapping for the section rows below. An unconverted source
      // (conversion failed on it) cannot be duplicated safely.
      if (!isCohortConverted(source)) {
        throw new Error("Source cohort has not been converted to groups yet.");
      }
      const sourceGroups = await tx
        .select()
        .from(cohortGroupsTable)
        .where(eq(cohortGroupsTable.cohortId, source.id))
        .orderBy(asc(cohortGroupsTable.sortOrder), asc(cohortGroupsTable.id));
      const groupRemap = new Map<number, number>();
      for (const g of sourceGroups) {
        const [ng] = await tx
          .insert(cohortGroupsTable)
          .values({ cohortId: cohort.id, name: g.name, sortOrder: g.sortOrder, isOpen: g.isOpen, legacyLevel: g.legacyLevel })
          .returning({ id: cohortGroupsTable.id });
        if (!ng) throw new Error("Failed to copy group.");
        groupRemap.set(g.id, ng.id);
      }
      await tx
        .update(cohortsTable)
        .set({ groupsConvertedAt: new Date() })
        .where(eq(cohortsTable.id, cohort.id));

      const rows = await tx
        .select()
        .from(cohortSectionsTable)
        .where(eq(cohortSectionsTable.cohortId, source.id))
        .orderBy(asc(cohortSectionsTable.level), asc(cohortSectionsTable.sortOrder));

      const genericIds = rows
        .map((r) => parseGenericSectionId(r.sectionId))
        .filter((n): n is number => n !== null);
      const generics = genericIds.length
        ? await tx
            .select()
            .from(genericSectionsTable)
            .where(inArray(genericSectionsTable.id, genericIds))
        : [];

      const genericById = new Map(generics.map((g) => [g.id, g] as const));
      const dangling = rows.filter((r) => {
        const gid = parseGenericSectionId(r.sectionId);
        return gid !== null && !genericById.has(gid);
      });
      if (dangling.length > 0) {
        throw new DuplicateCohortError(
          `Source cohort references missing library sections: ${dangling
            .map((r) => r.sectionId)
            .join(", ")}. Remove them from the source before duplicating.`,
        );
      }

      // Map source generic id -> section id to use in the copy. Unslugged
      // (admin-created) sections are cloned along with their attached files
      // (section_files is keyed by section id, and files are stored inline),
      // and download/image blocks are rewritten to the cloned file ids.
      const remap = new Map<number, string>();
      // Every file cloned by this duplicate, across all sections: guide blocks
      // may use a file attached to another section.
      const allFileIds = new Map<number, number>();
      let genericSectionsCopied = 0;
      for (const g of generics) {
        if (g.slug) {
          remap.set(g.id, `generic_${g.id}`);
          continue;
        }
        const [copy] = await tx
          .insert(genericSectionsTable)
          .values({
            title: g.title,
            contentBlocks: g.contentBlocks,
            goalText: g.goalText,
            sectionType: g.sectionType,
            showNotesField: g.showNotesField,
            includeInWorkbook: g.includeInWorkbook,
            badgeLabel: g.badgeLabel,
            defaultLevel: g.defaultLevel,
            topicId: g.topicId,
            archived: g.archived,
          })
          .returning({ id: genericSectionsTable.id });
        if (!copy) throw new Error("Failed to copy generic section.");
        genericSectionsCopied++;
        const newSectionId = `generic_${copy.id}`;
        remap.set(g.id, newSectionId);

        const files = await tx
          .select()
          .from(sectionFilesTable)
          .where(eq(sectionFilesTable.sectionId, `generic_${g.id}`))
          .orderBy(asc(sectionFilesTable.id));
        if (files.length > 0) {
          const fileIdMap = new Map<number, number>();
          for (const f of files) {
            const [nf] = await tx
              .insert(sectionFilesTable)
              .values({
                sectionId: newSectionId,
                safariLibraryId: f.safariLibraryId,
                filename: f.filename,
                storagePath: f.storagePath,
                mimeType: f.mimeType,
                sizeBytes: f.sizeBytes,
              })
              .returning({ id: sectionFilesTable.id });
            if (!nf) throw new Error("Failed to copy section file.");
            fileIdMap.set(f.id, nf.id);
            allFileIds.set(f.id, nf.id);
          }
          const blocks = (Array.isArray(g.contentBlocks) ? g.contentBlocks : []).map(
            (b) => {
              const anyB = b as { fileId?: unknown };
              if (typeof anyB.fileId === "number" && fileIdMap.has(anyB.fileId)) {
                return { ...b, fileId: fileIdMap.get(anyB.fileId)! } as typeof b;
              }
              return b;
            },
          );
          await tx
            .update(genericSectionsTable)
            .set({ contentBlocks: blocks })
            .where(eq(genericSectionsTable.id, copy.id));
        }
      }

      // Second pass: cross-section links. Copy boxes, field prefills and
      // recap blocks reference other sections by id ({{generic_N:field}} /
      // recap.source). Inside the copy, participants' answers live in the
      // CLONED sections, so links to any section cloned in this duplicate
      // are rewritten to the new id. Links to slugged modules, built-in
      // sections and sections outside the source cohort stay as they are.
      // Done after every clone exists because a section may link forward,
      // or to its own fields.
      const clonedIdMap = new Map<string, string>();
      for (const [oldId, newSectionId] of remap) {
        if (newSectionId !== `generic_${oldId}`) clonedIdMap.set(`generic_${oldId}`, newSectionId);
      }
      if (clonedIdMap.size > 0) {
        const clonedRows = await tx
          .select({ id: genericSectionsTable.id, contentBlocks: genericSectionsTable.contentBlocks })
          .from(genericSectionsTable)
          .where(inArray(genericSectionsTable.id, [...clonedIdMap.values()].map((sid) => parseGenericSectionId(sid)!)));
        for (const row of clonedRows) {
          const blocks = Array.isArray(row.contentBlocks) ? row.contentBlocks : [];
          let changed = false;
          const rewritten = blocks.map((b) => {
            const out = remapGuideBlockFiles(remapBlockSectionLinks(b, clonedIdMap), allFileIds);
            if (out !== b) changed = true;
            return out;
          });
          if (changed) {
            await tx
              .update(genericSectionsTable)
              .set({ contentBlocks: rewritten })
              .where(eq(genericSectionsTable.id, row.id));
          }
        }
      }

      let copiedCohort = cohort;
      const guide = source.settings?.["guide"];
      if (typeof guide === "string") {
        const [updated] = await tx
          .update(cohortsTable)
          .set({ settings: { ...source.settings, guide: remapGuideSettingFiles(guide, allFileIds) } })
          .where(eq(cohortsTable.id, cohort.id))
          .returning();
        if (!updated) throw new Error("Failed to copy the guide setting.");
        copiedCohort = updated;
      }

      const newRows = rows.map((r) => {
        const gid = parseGenericSectionId(r.sectionId);
        const sectionId = gid !== null ? remap.get(gid)! : r.sectionId;
        return {
          cohortId: cohort.id,
          sectionId,
          level: r.level,
          groupId: r.groupId == null ? null : (groupRemap.get(r.groupId) ?? null),
          sortOrder: r.sortOrder,
          displayName: r.displayName,
          visible: r.visible,
          code: r.code,
          codeActive: r.codeActive,
        };
      });
      if (newRows.length > 0) {
        await tx.insert(cohortSectionsTable).values(newRows);
      }

      const tombstones = await tx
        .select({ slug: seededSectionRemovalsTable.slug })
        .from(seededSectionRemovalsTable)
        .where(eq(seededSectionRemovalsTable.cohortId, source.id));
      if (tombstones.length > 0) {
        await tx
          .insert(seededSectionRemovalsTable)
          .values(tombstones.map((t) => ({ cohortId: cohort.id, slug: t.slug })))
          .onConflictDoNothing();
      }

      return { cohort: copiedCohort, sectionCount: newRows.length, genericSectionsCopied };
    }, { isolationLevel: "repeatable read" });
    if (!created) {
      res.status(404).json({ error: "Cohort not found." });
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(201).json({
      cohort: withLevelNames(created.cohort),
      sectionCount: created.sectionCount,
      genericSectionsCopied: created.genericSectionsCopied,
    });
  } catch (err) {
    if (err instanceof DuplicateCohortError) {
      res.status(409).json({ error: err.message });
      return;
    }
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "Cohort code already in use." });
      return;
    }
    throw err;
  }
});

router.delete("/admin/cohorts/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  // Schema rule: participants.cohort_id is NOT NULL with ON DELETE CASCADE,
  // so deleting a cohort that still has participants would cascade-delete
  // participant rows (and their notes / workflow maps / feedback). Spec says
  // participant data must survive, so block the delete in that case and ask
  // the admin to clear participants first.
  const [{ participantCount } = { participantCount: 0 }] = await db
    .select({ participantCount: sql<number>`count(*)::int` })
    .from(participantsTable)
    .where(eq(participantsTable.cohortId, id));
  if (participantCount > 0) {
    res.status(409).json({
      error:
        "Cohort has participants. Remove or reassign participants before deleting.",
      participantCount,
    });
    return;
  }
  // No participants — safe to drop. Per-cohort tables (cohort_sections,
  // cohort_safari_tabs, content_variants) cascade automatically via FK.
  const [deleted] = await db
    .delete(cohortsTable)
    .where(eq(cohortsTable.id, id))
    .returning({ id: cohortsTable.id });
  if (!deleted) {
    res.status(404).json({ error: "Cohort not found." });
    return;
  }
  res.json({ success: true });
});

// ----- Per-cohort sections ------------------------------------------------

router.get(
  "/admin/cohorts/:cohortId/sections",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const [cohort] = await db
      .select()
      .from(cohortsTable)
      .where(eq(cohortsTable.id, cohortId))
      .limit(1);
    if (!cohort) {
      res.status(404).json({ error: "Cohort not found." });
      return;
    }
    const groups = await getCohortGroups(cohort);
    const orderIdx = new Map(groups.map((g, i) => [g.id, i]));
    const converted = isCohortConverted(cohort);
    const rawRows = await db
      .select()
      .from(cohortSectionsTable)
      .where(eq(cohortSectionsTable.cohortId, cohortId));
    const rows = rawRows
      .map((r) => ({ ...r, groupId: converted ? r.groupId : -r.level }))
      .sort(
        (a, b) =>
          (orderIdx.get(a.groupId ?? 0) ?? 999) - (orderIdx.get(b.groupId ?? 0) ?? 999) ||
          a.sortOrder - b.sortOrder ||
          a.id - b.id,
      );

    const genericIds = rows
      .map((r) => {
        const m = /^generic_(\d+)$/.exec(r.sectionId);
        return m && m[1] ? Number(m[1]) : null;
      })
      .filter((n): n is number => n !== null);
    const genericRows = genericIds.length
      ? await db
          .select()
          .from(genericSectionsTable)
          .where(inArray(genericSectionsTable.id, genericIds))
      : [];
    const byId = new Map(genericRows.map((g) => [g.id, g] as const));

    const sections = rows.map((r) => {
      let title = r.displayName ?? "";
      let type = "exercise";
      if (r.sectionId.startsWith("generic_")) {
        const numericId = Number(r.sectionId.slice("generic_".length));
        const g = byId.get(numericId);
        if (g) {
          if (!title) title = g.title;
          type = g.sectionType;
        }
      } else {
        const hs = getHardcodedSection(r.sectionId);
        if (hs) {
          if (!title) title = hs.title;
          type = hs.type;
        }
      }
      return { ...r, title, type };
    });

    res.set("Cache-Control", "no-store");
    res.json({
      sections,
      groups: groups.map((g) => ({ id: g.id, name: g.name, sortOrder: g.sortOrder, isOpen: g.isOpen, legacyLevel: g.legacyLevel })),
      groupsConverted: converted,
    });
  },
);

const sectionRowSchema = z.object({
  sectionId: z.string().trim().min(1),
  groupId: z.number().int(),
  sortOrder: z.number().int().min(0),
  displayName: z.string().nullish(),
  visible: z.boolean(),
  code: z.string().trim().nullish(),
  codeActive: z.boolean(),
});
const bulkSectionsSchema = z.array(sectionRowSchema);

router.put(
  "/admin/cohorts/:cohortId/sections",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const parsed = bulkSectionsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid sections payload." });
      return;
    }
    const [cohort] = await db
      .select()
      .from(cohortsTable)
      .where(eq(cohortsTable.id, cohortId))
      .limit(1);
    if (!cohort) {
      res.status(404).json({ error: "Cohort not found." });
      return;
    }
    if (!isCohortConverted(cohort)) {
      res.status(409).json({ error: "This cohort has not been converted to groups yet; sections cannot be edited until the conversion succeeds." });
      return;
    }
    const groupRows = await db
      .select({ id: cohortGroupsTable.id, legacyLevel: cohortGroupsTable.legacyLevel })
      .from(cohortGroupsTable)
      .where(eq(cohortGroupsTable.cohortId, cohortId));
    const legacyLevelByGroup = new Map(groupRows.map((g) => [g.id, g.legacyLevel] as const));
    if (parsed.data.some((row) => !legacyLevelByGroup.has(row.groupId))) {
      res.status(400).json({ error: "A section references a group that does not belong to this cohort." });
      return;
    }
    await db.transaction(async (tx) => {
      await tx
        .delete(cohortSectionsTable)
        .where(eq(cohortSectionsTable.cohortId, cohortId));
      if (parsed.data.length > 0) {
        await tx.insert(cohortSectionsTable).values(
          parsed.data.map((row) => ({
            cohortId,
            sectionId: row.sectionId,
            // Frozen legacy column, still written for older builds.
            level: legacyLevelByGroup.get(row.groupId) ?? 1,
            groupId: row.groupId,
            sortOrder: row.sortOrder,
            displayName: row.displayName ?? null,
            visible: row.visible,
            code: row.code ?? null,
            codeActive: row.codeActive,
          })),
        );
      }
      // Sync seeded-module tombstones: any seeded (slugged) generic module NOT
      // in the saved list was deliberately removed by the admin, so record it —
      // the startup seed heals missing attachments except tombstoned ones.
      // Re-adding a module clears its tombstone (full resync below).
      const seeded = await tx
        .select({
          id: genericSectionsTable.id,
          slug: genericSectionsTable.slug,
        })
        .from(genericSectionsTable)
        .where(sql`${genericSectionsTable.slug} IS NOT NULL`);
      const savedIds = new Set(parsed.data.map((row) => row.sectionId));
      const removedSlugs = seeded
        .filter((s) => s.slug && !savedIds.has(`generic_${s.id}`))
        .map((s) => s.slug!);
      await tx
        .delete(seededSectionRemovalsTable)
        .where(eq(seededSectionRemovalsTable.cohortId, cohortId));
      if (removedSlugs.length > 0) {
        await tx
          .insert(seededSectionRemovalsTable)
          .values(removedSlugs.map((slug) => ({ cohortId, slug })))
          .onConflictDoNothing();
      }
    });
    res.set("Cache-Control", "no-store");
    res.json({ success: true, count: parsed.data.length });
  },
);

router.post(
  "/admin/cohorts/:cohortId/unlock-all",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const participants = await db
      .select({ id: participantsTable.id })
      .from(participantsTable)
      .where(and(eq(participantsTable.cohortId, cohortId), eq(participantsTable.isActive, true)));
    const sections = await db
      .select({ sectionId: cohortSectionsTable.sectionId })
      .from(cohortSectionsTable)
      .where(
        and(
          eq(cohortSectionsTable.cohortId, cohortId),
          eq(cohortSectionsTable.visible, true),
        ),
      );
    if (participants.length === 0 || sections.length === 0) {
      res.json({ success: true, inserted: 0 });
      return;
    }
    const rows = participants.flatMap((p) =>
      sections.map((s) => ({
        participantId: p.id,
        sectionId: s.sectionId,
      })),
    );
    const inserted = await db
      .insert(unlockedSectionsTable)
      .values(rows)
      .onConflictDoNothing()
      .returning({ id: unlockedSectionsTable.id });
    res.json({ success: true, inserted: inserted.length });
  },
);

// ----- Cohort groups ------------------------------------------------------
// Groups replace the fixed levels. Editing is refused (409) while a cohort is
// still unconverted; participants keep seeing the legacy-derived view.

async function loadConvertedCohort(cohortId: number) {
  const [cohort] = await db
    .select()
    .from(cohortsTable)
    .where(eq(cohortsTable.id, cohortId))
    .limit(1);
  return cohort ?? null;
}

function groupOut(g: typeof cohortGroupsTable.$inferSelect, sectionCount: number) {
  return { id: g.id, name: g.name, sortOrder: g.sortOrder, isOpen: g.isOpen, legacyLevel: g.legacyLevel, sectionCount };
}

async function listGroupsWithCounts(cohortId: number) {
  const groups = await db
    .select()
    .from(cohortGroupsTable)
    .where(eq(cohortGroupsTable.cohortId, cohortId))
    .orderBy(asc(cohortGroupsTable.sortOrder), asc(cohortGroupsTable.id));
  const counts = await db
    .select({ groupId: cohortSectionsTable.groupId, n: sql<number>`count(*)::int` })
    .from(cohortSectionsTable)
    .where(eq(cohortSectionsTable.cohortId, cohortId))
    .groupBy(cohortSectionsTable.groupId);
  const countBy = new Map(counts.map((c) => [c.groupId, c.n] as const));
  return groups.map((g) => groupOut(g, countBy.get(g.id) ?? 0));
}

router.get("/admin/cohorts/:cohortId/groups", requireAdmin, async (req, res) => {
  const cohortId = Number(req.params.cohortId);
  if (!Number.isInteger(cohortId)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  const cohort = await loadConvertedCohort(cohortId);
  if (!cohort) {
    res.status(404).json({ error: "Cohort not found." });
    return;
  }
  res.set("Cache-Control", "no-store");
  if (!isCohortConverted(cohort)) {
    // Read-only view of the legacy-derived groups (section counts included).
    const virtual = await getCohortGroups(cohort);
    const rows = await db
      .select({ level: cohortSectionsTable.level, n: sql<number>`count(*)::int` })
      .from(cohortSectionsTable)
      .where(eq(cohortSectionsTable.cohortId, cohortId))
      .groupBy(cohortSectionsTable.level);
    const countBy = new Map(rows.map((r) => [r.level, r.n] as const));
    res.json({
      groups: virtual.map((g) => ({ ...g, sectionCount: countBy.get(g.legacyLevel ?? 0) ?? 0 })),
      groupsConverted: false,
    });
    return;
  }
  res.json({ groups: await listGroupsWithCounts(cohortId), groupsConverted: true });
});

const groupCreateSchema = z.object({ name: z.string().trim().min(1).max(80) });
const groupUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  isOpen: z.boolean().optional(),
});
const groupReorderSchema = z.object({ groupIds: z.array(z.number().int()) });

router.post("/admin/cohorts/:cohortId/groups", requireAdmin, async (req, res) => {
  const cohortId = Number(req.params.cohortId);
  if (!Number.isInteger(cohortId)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  const parsed = groupCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Group name required." });
    return;
  }
  const cohort = await loadConvertedCohort(cohortId);
  if (!cohort) {
    res.status(404).json({ error: "Cohort not found." });
    return;
  }
  if (!isCohortConverted(cohort)) {
    res.status(409).json({ error: "This cohort has not been converted to groups yet." });
    return;
  }
  const [{ maxSort }] = await db
    .select({ maxSort: sql<number>`coalesce(max(${cohortGroupsTable.sortOrder}), 0)::int` })
    .from(cohortGroupsTable)
    .where(eq(cohortGroupsTable.cohortId, cohortId));
  // Admin-created groups always start LOCKED.
  const [created] = await db
    .insert(cohortGroupsTable)
    .values({ cohortId, name: parsed.data.name, sortOrder: maxSort + 1, isOpen: false, legacyLevel: null })
    .returning();
  if (!created) throw new Error("Failed to create group.");
  res.set("Cache-Control", "no-store");
  res.status(201).json({ group: groupOut(created, 0) });
});

router.put("/admin/cohorts/:cohortId/groups/reorder", requireAdmin, async (req, res) => {
  const cohortId = Number(req.params.cohortId);
  if (!Number.isInteger(cohortId)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  const parsed = groupReorderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload." });
    return;
  }
  const existing = await db
    .select({ id: cohortGroupsTable.id })
    .from(cohortGroupsTable)
    .where(eq(cohortGroupsTable.cohortId, cohortId));
  const ids = new Set(existing.map((g) => g.id));
  const given = parsed.data.groupIds;
  if (given.length !== ids.size || given.some((id) => !ids.has(id)) || new Set(given).size !== given.length) {
    res.status(400).json({ error: "groupIds must list every group of this cohort exactly once." });
    return;
  }
  await db.transaction(async (tx) => {
    for (let i = 0; i < given.length; i++) {
      await tx
        .update(cohortGroupsTable)
        .set({ sortOrder: i + 1 })
        .where(and(eq(cohortGroupsTable.id, given[i]!), eq(cohortGroupsTable.cohortId, cohortId)));
    }
  });
  res.set("Cache-Control", "no-store");
  res.json({ groups: await listGroupsWithCounts(cohortId) });
});

router.put("/admin/cohorts/:cohortId/groups/:groupId", requireAdmin, async (req, res) => {
  const cohortId = Number(req.params.cohortId);
  const groupId = Number(req.params.groupId);
  if (!Number.isInteger(cohortId) || !Number.isInteger(groupId)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  const parsed = groupUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload." });
    return;
  }
  const [updated] = await db
    .update(cohortGroupsTable)
    .set({
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.isOpen !== undefined ? { isOpen: parsed.data.isOpen } : {}),
    })
    .where(and(eq(cohortGroupsTable.id, groupId), eq(cohortGroupsTable.cohortId, cohortId)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Group not found." });
    return;
  }
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(cohortSectionsTable)
    .where(eq(cohortSectionsTable.groupId, groupId));
  res.set("Cache-Control", "no-store");
  res.json({ group: groupOut(updated, n) });
});

router.delete("/admin/cohorts/:cohortId/groups/:groupId", requireAdmin, async (req, res) => {
  const cohortId = Number(req.params.cohortId);
  const groupId = Number(req.params.groupId);
  if (!Number.isInteger(cohortId) || !Number.isInteger(groupId)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  // Hidden rows count too: the group must be truly empty.
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(cohortSectionsTable)
    .where(eq(cohortSectionsTable.groupId, groupId));
  if (n > 0) {
    res.status(409).json({ error: `This group still has ${n} section(s) (including hidden ones). Remove them first.` });
    return;
  }
  const deleted = await db
    .delete(cohortGroupsTable)
    .where(and(eq(cohortGroupsTable.id, groupId), eq(cohortGroupsTable.cohortId, cohortId)))
    .returning({ id: cohortGroupsTable.id });
  if (deleted.length === 0) {
    res.status(404).json({ error: "Group not found." });
    return;
  }
  res.set("Cache-Control", "no-store");
  res.json({ success: true });
});

// ----- Per-cohort Tool Safari switch --------------------------------------
// Tool Safari is a built-in (can't go through the Section library), so this is
// the one way to add it to a cohort. Only the row whose section_id is exactly
// "tool-safari" counts; alias rows ("tool-safari__copy1") are never touched.
// Turning it off only hides the row, so notes, unlocks, position and code
// survive and turning it back on restores it exactly. Admin-only: nothing in
// the seed or any sync calls this.

const TOOL_SAFARI_ID = "tool-safari";
const toolSafariUpdateSchema = z.object({ included: z.boolean() });

async function findToolSafariRow(cohortId: number) {
  const [row] = await db
    .select()
    .from(cohortSectionsTable)
    .where(and(eq(cohortSectionsTable.cohortId, cohortId), eq(cohortSectionsTable.sectionId, TOOL_SAFARI_ID)))
    .limit(1);
  return row ?? null;
}

function toolSafariOut(row: typeof cohortSectionsTable.$inferSelect | null) {
  return {
    included: row?.visible === true,
    row: row
      ? {
          id: row.id,
          groupId: row.groupId,
          sortOrder: row.sortOrder,
          visible: row.visible,
          code: row.code,
          codeActive: row.codeActive,
        }
      : null,
  };
}

router.get("/admin/cohorts/:cohortId/tool-safari", requireAdmin, async (req, res) => {
  const cohortId = Number(req.params.cohortId);
  if (!Number.isInteger(cohortId)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  if (!(await loadConvertedCohort(cohortId))) {
    res.status(404).json({ error: "Cohort not found." });
    return;
  }
  res.set("Cache-Control", "no-store");
  res.json(toolSafariOut(await findToolSafariRow(cohortId)));
});

router.put("/admin/cohorts/:cohortId/tool-safari", requireAdmin, async (req, res) => {
  const cohortId = Number(req.params.cohortId);
  if (!Number.isInteger(cohortId)) {
    res.status(400).json({ error: "Invalid cohort id." });
    return;
  }
  const parsed = toolSafariUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "included (true or false) is required." });
    return;
  }
  const cohort = await loadConvertedCohort(cohortId);
  if (!cohort) {
    res.status(404).json({ error: "Cohort not found." });
    return;
  }
  res.set("Cache-Control", "no-store");
  const existing = await findToolSafariRow(cohortId);

  if (existing) {
    // Only the visible flag changes; position, group, level, code stay.
    if (existing.visible !== parsed.data.included) {
      const [updated] = await db
        .update(cohortSectionsTable)
        .set({ visible: parsed.data.included })
        .where(eq(cohortSectionsTable.id, existing.id))
        .returning();
      res.json(toolSafariOut(updated ?? null));
      return;
    }
    res.json(toolSafariOut(existing));
    return;
  }

  // No row yet: turning off is a no-op; turning on creates one.
  if (!parsed.data.included) {
    res.json(toolSafariOut(null));
    return;
  }
  if (!isCohortConverted(cohort)) {
    res.status(409).json({ error: "This cohort has not been converted to groups yet." });
    return;
  }
  const [firstGroup] = await db
    .select()
    .from(cohortGroupsTable)
    .where(eq(cohortGroupsTable.cohortId, cohortId))
    .orderBy(asc(cohortGroupsTable.sortOrder), asc(cohortGroupsTable.id))
    .limit(1);
  if (!firstGroup) {
    res.status(409).json({ error: "Add a group in the Sections tab first." });
    return;
  }
  const [{ maxSort }] = await db
    .select({ maxSort: sql<number>`coalesce(max(${cohortSectionsTable.sortOrder}), 0)::int` })
    .from(cohortSectionsTable)
    .where(and(eq(cohortSectionsTable.cohortId, cohortId), eq(cohortSectionsTable.groupId, firstGroup.id)));
  const [created] = await db
    .insert(cohortSectionsTable)
    .values({
      cohortId,
      sectionId: TOOL_SAFARI_ID,
      level: 1,
      groupId: firstGroup.id,
      sortOrder: maxSort + 1,
      displayName: null,
      visible: true,
      code: "SAFARI",
      codeActive: true,
    })
    // A concurrent click may have inserted it already (unique cohort+section).
    .onConflictDoNothing()
    .returning();
  res.json(toolSafariOut(created ?? (await findToolSafariRow(cohortId))));
});

// ----- Library topics -----------------------------------------------------

async function listTopicsWithCounts() {
  const topics = await db
    .select()
    .from(libraryTopicsTable)
    .orderBy(asc(libraryTopicsTable.sortOrder), asc(libraryTopicsTable.id));
  const counts = await db
    .select({ topicId: genericSectionsTable.topicId, n: sql<number>`count(*)::int` })
    .from(genericSectionsTable)
    .groupBy(genericSectionsTable.topicId);
  const countBy = new Map(counts.map((c) => [c.topicId, c.n] as const));
  return topics.map((t) => ({ id: t.id, name: t.name, sortOrder: t.sortOrder, legacyLevel: t.legacyLevel, sectionCount: countBy.get(t.id) ?? 0 }));
}

router.get("/admin/topics", requireAdmin, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ topics: await listTopicsWithCounts() });
});

const topicCreateSchema = z.object({ name: z.string().trim().min(1).max(80) });
const topicUpdateSchema = z.object({ name: z.string().trim().min(1).max(80).optional() });
const topicReorderSchema = z.object({ topicIds: z.array(z.number().int()) });

router.post("/admin/topics", requireAdmin, async (req, res) => {
  const parsed = topicCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Topic name required." });
    return;
  }
  const [{ maxSort }] = await db
    .select({ maxSort: sql<number>`coalesce(max(${libraryTopicsTable.sortOrder}), 0)::int` })
    .from(libraryTopicsTable);
  const [created] = await db
    .insert(libraryTopicsTable)
    .values({ name: parsed.data.name, sortOrder: maxSort + 1 })
    .returning();
  if (!created) throw new Error("Failed to create topic.");
  res.set("Cache-Control", "no-store");
  res.status(201).json({ topic: { id: created.id, name: created.name, sortOrder: created.sortOrder, legacyLevel: created.legacyLevel, sectionCount: 0 } });
});

router.put("/admin/topics/reorder", requireAdmin, async (req, res) => {
  const parsed = topicReorderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload." });
    return;
  }
  const existing = await db.select({ id: libraryTopicsTable.id }).from(libraryTopicsTable);
  const ids = new Set(existing.map((t) => t.id));
  const given = parsed.data.topicIds;
  if (given.length !== ids.size || given.some((id) => !ids.has(id)) || new Set(given).size !== given.length) {
    res.status(400).json({ error: "topicIds must list every topic exactly once." });
    return;
  }
  await db.transaction(async (tx) => {
    for (let i = 0; i < given.length; i++) {
      await tx.update(libraryTopicsTable).set({ sortOrder: i + 1 }).where(eq(libraryTopicsTable.id, given[i]!));
    }
  });
  res.set("Cache-Control", "no-store");
  res.json({ topics: await listTopicsWithCounts() });
});

router.put("/admin/topics/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  const parsed = topicUpdateSchema.safeParse(req.body);
  if (!parsed.success || parsed.data.name === undefined) {
    res.status(400).json({ error: "Topic name required." });
    return;
  }
  const [updated] = await db
    .update(libraryTopicsTable)
    .set({ name: parsed.data.name })
    .where(eq(libraryTopicsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Topic not found." });
    return;
  }
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(genericSectionsTable)
    .where(eq(genericSectionsTable.topicId, id));
  res.set("Cache-Control", "no-store");
  res.json({ topic: { id: updated.id, name: updated.name, sortOrder: updated.sortOrder, legacyLevel: updated.legacyLevel, sectionCount: n } });
});

router.delete("/admin/topics/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(genericSectionsTable)
    .where(eq(genericSectionsTable.topicId, id));
  if (n > 0) {
    res.status(409).json({ error: `This topic still has ${n} library section(s). Move them to another topic first.` });
    return;
  }
  const deleted = await db.delete(libraryTopicsTable).where(eq(libraryTopicsTable.id, id)).returning({ id: libraryTopicsTable.id });
  if (deleted.length === 0) {
    res.status(404).json({ error: "Topic not found." });
    return;
  }
  res.set("Cache-Control", "no-store");
  res.json({ success: true });
});

// ----- Generic sections ---------------------------------------------------

const blockItemSchema = z.object({
  title: z.string(),
  body: z.string(),
});

const contentBlockSchema = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("text"),
      content: z.string(),
    }),
    z.object({
      type: z.literal("prompt"),
      content: z.string(),
      label: z.string().optional(),
      buttonLabel: z.string().optional(),
    }),
    z.object({
      type: z.literal("callout"),
      variant: z.enum(["stop", "insight", "rule", "quote"]),
      title: z.string().optional(),
      content: z.string(),
    }),
    z.object({
      type: z.literal("cards"),
      columns: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      cards: z.array(blockItemSchema),
    }),
    z.object({
      type: z.literal("steps"),
      ordered: z.boolean(),
      items: z.array(blockItemSchema),
    }),
    z.object({
      type: z.literal("link"),
      url: z.string(),
      label: z.string(),
      style: z.enum(["button", "text"]),
    }),
    z.object({
      type: z.literal("field"),
      fieldKey: z.string().trim().min(1),
      label: z.string(),
      placeholder: z.string().optional(),
      helpText: z.string().optional(),
      prefill: z.string().optional(),
      multiline: z.boolean(),
    }),
    z.object({
      type: z.literal("form"),
      fields: z
        .array(
          z.object({
            fieldKey: z.string().trim().min(1),
            label: z.string(),
            placeholder: z.string().optional(),
            helpText: z.string().optional(),
            heading: z.string().optional(),
            multiline: z.boolean(),
            identifier: z.boolean().optional(),
          }),
        )
        .min(1, "A form block must have at least one field."),
      buttonLabel: z.string(),
      copyStyle: z.enum(["labeled", "joined"]),
      template: z.string().optional(),
      cardLayout: z.boolean().optional(),
      formName: z.string().optional(),
      collectResponses: z.boolean().optional(),
      responsesOpen: z.boolean().optional(),
      oneSubmissionOnly: z.boolean().optional(),
      showPromptBox: z.boolean().optional(),
      showCopyButton: z.boolean().optional(),
      boxLabel: z.string().max(200).optional(),
    }),
    z.object({
      type: z.literal("download"),
      fileId: z.number().int().positive(),
      label: z.string().optional(),
    }),
    z.object({
      type: z.literal("image"),
      fileId: z.number().int().positive(),
      width: z.number().int().positive().optional(),
      alignment: z.enum(["left", "center", "right"]),
      caption: z.string().optional(),
      altText: z.string().optional(),
    }),
    z.object({
      type: z.literal("poll"),
      pollName: z.string().max(200).optional(),
      questions: z
        .array(
          z.object({
            questionKey: z.string().trim().min(1).max(200),
            text: z.string().max(2000),
            details: z.string().max(10000).optional(),
            choiceType: z.enum(["single", "multiple"]),
            choices: z
              .array(z.string().trim().min(1, "Choices cannot be blank.").max(500))
              .min(2, "A poll question needs at least two choices."),
            allowComment: z.boolean().optional(),
            commentLabel: z.string().max(200).optional(),
          }),
        )
        .min(1, "A poll block must have at least one question.")
        .refine(
          (qs) => new Set(qs.map((q) => q.questionKey)).size === qs.length,
          "Poll question keys must be unique within the block.",
        )
        .refine(
          (qs) => qs.every((q) => new Set(q.choices).size === q.choices.length),
          "Poll choices must be unique within a question.",
        ),
      buttonLabel: z.string().max(100).optional(),
      responsesOpen: z.boolean().optional(),
      showResults: z.boolean().optional(),
      oneSubmissionOnly: z.boolean().optional(),
    }),
    z.object({
      type: z.literal("recap"),
      title: z.string(),
      source: z.string().trim().min(1),
      recapFields: z.array(
        z.object({
          fieldKey: z.string().trim().min(1),
          label: z.string(),
        }),
      ),
    }),
    guideBlockSchema,
  ])
  .transform((b) => {
    // Sanitize admin-authored rich HTML. Prompt content stays literal — it
    // renders inside <pre>.
    switch (b.type) {
      case "poll":
        return {
          ...b,
          questions: b.questions.map(({ details, ...q }) => {
            const cleaned = sanitizeRichHtml(details);
            const visible = cleaned.replace(/<[^>]*>/g, "")
              .replace(/&(?:nbsp|#160|#x0*a0);/gi, " ").trim();
            return visible ? { ...q, details: cleaned } : q;
          }),
        };
      case "text":
        return { ...b, content: sanitizeRichHtml(b.content) };
      case "callout":
        return { ...b, content: sanitizeRichHtml(b.content) };
      case "cards":
        return {
          ...b,
          cards: b.cards.map((c) => ({ ...c, body: sanitizeRichHtml(c.body) })),
        };
      case "steps":
        return {
          ...b,
          items: b.items.map((i) => ({ ...i, body: sanitizeRichHtml(i.body) })),
        };
      case "field":
        return b.helpText == null
          ? b
          : { ...b, helpText: sanitizeRichHtml(b.helpText) };
      case "form":
        return {
          ...b,
          fields: b.fields.map((f) =>
            f.helpText == null
              ? f
              : { ...f, helpText: sanitizeRichHtml(f.helpText) },
          ),
        };
      default:
        return b;
    }
  });

// Within one section, all fieldKeys must be unique — counted across `field`
// blocks and `form` block fields together — and none may be "notes"
// (reserved for the automatic bottom notes field).
function validateFieldKeys(
  blocks: Array<z.infer<typeof contentBlockSchema>>,
): string | null {
  const seen = new Set<string>();
  const check = (key: string): string | null => {
    if (key === "notes") {
      return 'Field key "notes" is reserved for the automatic notes field.';
    }
    if (seen.has(key)) {
      return `Duplicate field key "${key}" — field keys must be unique within a section.`;
    }
    seen.add(key);
    return null;
  };
  for (const b of blocks) {
    if (b.type === "field") {
      const err = check(b.fieldKey);
      if (err) return err;
    } else if (b.type === "form") {
      for (const f of b.fields) {
        const err = check(f.fieldKey);
        if (err) return err;
      }
    } else if (b.type === "guide") {
      for (const f of b.module.steps.flatMap((s) => s.fields ?? [])) {
        const err = check(f.key);
        if (err) return err;
      }
    }
  }
  return null;
}

const genericCreateSchema = z.object({
  title: z.string().trim().min(1),
  contentBlocks: z.array(contentBlockSchema).default([]),
  goalText: z.string().nullish(),
  sectionType: z.enum(["exercise", "reference"]).default("exercise"),
  showNotesField: z.boolean().default(true),
  includeInWorkbook: z.boolean().default(true),
  badgeLabel: z.string().trim().nullish(),
  defaultLevel: z.number().int().nullish(),
  topicId: z.number().int().nullish(),
  archived: z.boolean().nullish(),
});

router.get("/admin/generic-sections", requireAdmin, async (_req, res) => {
  const rows = await db
    .select()
    .from(genericSectionsTable)
    .orderBy(desc(genericSectionsTable.createdAt));
  res.set("Cache-Control", "no-store");
  res.json({ sections: rows });
});

router.post("/admin/generic-sections", requireAdmin, async (req, res) => {
  const parsed = genericCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid section payload." });
    return;
  }
  const fieldKeyError = validateFieldKeys(parsed.data.contentBlocks);
  if (fieldKeyError) {
    res.status(400).json({ error: fieldKeyError });
    return;
  }
  const [created] = await db
    .insert(genericSectionsTable)
    .values({
      title: parsed.data.title,
      contentBlocks: parsed.data.contentBlocks,
      goalText: parsed.data.goalText ?? null,
      sectionType: parsed.data.sectionType,
      showNotesField: parsed.data.showNotesField,
      includeInWorkbook: parsed.data.includeInWorkbook,
      badgeLabel: parsed.data.badgeLabel ?? null,
      defaultLevel: parsed.data.defaultLevel ?? 3,
      topicId: parsed.data.topicId ?? (await defaultTopicId()),
      archived: parsed.data.archived ?? false,
    })
    .returning();
  res.status(201).json({ section: created });
});

// All cohort attachments for every generic section (drives the library's
// "in use" checks and the "Where it's used" panel).
router.get(
  "/admin/generic-sections/usage",
  requireAdmin,
  async (_req, res) => {
    const rows = await db
      .select({
        sectionId: cohortSectionsTable.sectionId,
        cohortId: cohortSectionsTable.cohortId,
        level: cohortSectionsTable.level,
        groupId: cohortSectionsTable.groupId,
        cohortName: cohortsTable.name,
        groupName: cohortGroupsTable.name,
      })
      .from(cohortSectionsTable)
      .innerJoin(
        cohortsTable,
        eq(cohortSectionsTable.cohortId, cohortsTable.id),
      )
      .leftJoin(cohortGroupsTable, eq(cohortSectionsTable.groupId, cohortGroupsTable.id));
    const usage = rows.flatMap((r) => {
      const m = /^generic_(\d+)$/.exec(r.sectionId);
      if (!m) return [];
      return [
        {
          genericId: Number(m[1]),
          cohortId: r.cohortId,
          cohortName: r.cohortName,
          level: r.level,
          groupId: r.groupId,
          groupName: r.groupName ?? `Level ${r.level}`,
        },
      ];
    });
    res.set("Cache-Control", "no-store");
    res.json({ usage });
  },
);

// NOT genericCreateSchema.partial(): with zod v4, .partial() keeps the
// .default() values, so a partial PUT like { defaultLevel: 4 } would silently
// reset contentBlocks to [], sectionType to "exercise" and showNotesField to
// true. Spell out the update shape with no defaults so absent = unchanged.
const genericUpdateSchema = z
  .object({
    reviewChanges:z.boolean(),
    expectedUpdate:z.string(),
    originalPositions:z.array(z.number().int()),
    confirmedWarnings:z.array(z.string()),
    restoreVersion:z.number().int().positive(),
    title: z.string().trim().min(1),
    contentBlocks: z.array(contentBlockSchema),
    goalText: z.string().nullish(),
    sectionType: z.enum(["exercise", "reference"]),
    showNotesField: z.boolean(),
    includeInWorkbook: z.boolean(),
    badgeLabel: z.string().trim().nullish(),
    defaultLevel: z.number().int().nullish(),
    topicId: z.number().int().nullish(),
    archived: z.boolean().nullish(),
  })
  .partial();

router.get('/admin/generic-sections/:id/editor',requireAdmin,async(req,res)=>{
  const params=GetSectionEditorParams.safeParse(req.params);
  if(!params.success || !Number.isInteger(params.data.id)){res.status(400).json({error:'Invalid section.'});return;}
  const info=await editorInfo(params.data.id);
  if(!info){res.status(404).json({error:'Section not found.'});return;}
  GetSectionEditorResponse.parse(info);
  res.set('Cache-Control','no-store').json(info);
});

router.put("/admin/generic-sections/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  const parsed = genericUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid section payload." });
    return;
  }
  if (parsed.data.contentBlocks) {
    const fieldKeyError = validateFieldKeys(parsed.data.contentBlocks);
    if (fieldKeyError) {
      res.status(400).json({ error: fieldKeyError });
      return;
    }
  }
  // defaultLevel / archived are NOT NULL columns; strip explicit nulls so a
  // partial payload can't blank them.
  const { defaultLevel, topicId, archived, reviewChanges,expectedUpdate,originalPositions,confirmedWarnings,restoreVersion,...rest } = parsed.data;
  if (topicId != null) {
    const [t] = await db.select({ id: libraryTopicsTable.id }).from(libraryTopicsTable).where(eq(libraryTopicsTable.id, topicId)).limit(1);
    if (!t) {
      res.status(400).json({ error: "Unknown topic." });
      return;
    }
  }
  const result=await editSection(id,{
    ...rest,...(defaultLevel!=null?{defaultLevel}:{}),...(topicId!=null?{topicId}:{}),...(archived!=null?{archived}:{})
  },{reviewChanges,expectedUpdate,originalPositions,confirmedWarnings,restoreVersion},req.body.contentBlocks);
  const {status,...body}=result;
  res.status(status).json(body);
});

router.delete("/admin/generic-sections/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  const sectionId = `generic_${id}`;
  await db.transaction(async (tx) => {
    await tx
      .delete(cohortSectionsTable)
      .where(eq(cohortSectionsTable.sectionId, sectionId));
    await tx
      .delete(genericSectionsTable)
      .where(eq(genericSectionsTable.id, id));
  });
  res.json({ success: true });
});

// ----- Safari library -----------------------------------------------------

router.get("/admin/safari-library", requireAdmin, async (_req, res) => {
  const rows = await db
    .select()
    .from(safariLibraryTable)
    .orderBy(asc(safariLibraryTable.sortOrder), asc(safariLibraryTable.id));
  res.set("Cache-Control", "no-store");
  res.json({ tools: rows });
});

const safariCreateSchema = z.object({ name: z.string().trim().min(1) });

router.post("/admin/safari-library", requireAdmin, async (req, res) => {
  const parsed = safariCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Name required." });
    return;
  }
  const [created] = await db
    .insert(safariLibraryTable)
    .values({ name: parsed.data.name })
    .returning();
  res.status(201).json({ tool: created });
});

const safariUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
});

router.put("/admin/safari-library/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  const parsed = safariUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload." });
    return;
  }
  const [updated] = await db
    .update(safariLibraryTable)
    .set(parsed.data)
    .where(eq(safariLibraryTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  res.json({ tool: updated });
});

router.delete("/admin/safari-library/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  await db.delete(safariLibraryTable).where(eq(safariLibraryTable.id, id));
  res.json({ success: true });
});

// ----- Cohort safari tabs -------------------------------------------------

router.get(
  "/admin/cohorts/:cohortId/safari-tabs",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const rows = await db
      .select({
        id: cohortSafariTabsTable.id,
        cohortId: cohortSafariTabsTable.cohortId,
        safariLibraryId: cohortSafariTabsTable.safariLibraryId,
        sortOrder: cohortSafariTabsTable.sortOrder,
        name: safariLibraryTable.name,
        active: safariLibraryTable.active,
      })
      .from(cohortSafariTabsTable)
      .leftJoin(
        safariLibraryTable,
        eq(cohortSafariTabsTable.safariLibraryId, safariLibraryTable.id),
      )
      .where(eq(cohortSafariTabsTable.cohortId, cohortId))
      .orderBy(asc(cohortSafariTabsTable.sortOrder));
    res.set("Cache-Control", "no-store");
    res.json({ tabs: rows });
  },
);

const safariTabsBulkSchema = z.array(
  z.object({
    safariLibraryId: z.number().int().positive(),
    sortOrder: z.number().int().min(0),
  }),
);

router.put(
  "/admin/cohorts/:cohortId/safari-tabs",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const parsed = safariTabsBulkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid payload." });
      return;
    }
    await db.transaction(async (tx) => {
      await tx
        .delete(cohortSafariTabsTable)
        .where(eq(cohortSafariTabsTable.cohortId, cohortId));
      if (parsed.data.length > 0) {
        await tx.insert(cohortSafariTabsTable).values(
          parsed.data.map((row) => ({
            cohortId,
            safariLibraryId: row.safariLibraryId,
            sortOrder: row.sortOrder,
          })),
        );
      }
    });
    res.json({ success: true, count: parsed.data.length });
  },
);

// ----- LLM tools (admin) --------------------------------------------------

router.get("/admin/llm-tools", requireAdmin, async (_req, res) => {
  const rows = await db
    .select()
    .from(llmToolsTable)
    .orderBy(asc(llmToolsTable.sortOrder), asc(llmToolsTable.id));
  res.set("Cache-Control", "no-store");
  res.json({ tools: rows });
});

const llmToolCreateSchema = z.object({
  name: z.string().trim().min(1),
  displayLabel: z.string().trim().min(1),
  url: z.string().trim().url(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
  showInSidebar: z.boolean().optional(),
  showInVerification: z.boolean().optional(),
});

router.post("/admin/llm-tools", requireAdmin, async (req, res) => {
  const parsed = llmToolCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload." });
    return;
  }
  const [created] = await db
    .insert(llmToolsTable)
    .values(parsed.data)
    .returning();
  res.status(201).json({ tool: created });
});

const llmToolUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  displayLabel: z.string().trim().min(1).optional(),
  url: z.string().trim().url().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  showInSidebar: z.boolean().optional(),
  showInVerification: z.boolean().optional(),
});

router.put("/admin/llm-tools/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  const parsed = llmToolUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload." });
    return;
  }
  const [updated] = await db
    .update(llmToolsTable)
    .set(parsed.data)
    .where(eq(llmToolsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  res.json({ tool: updated });
});

router.delete("/admin/llm-tools/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  await db.delete(llmToolsTable).where(eq(llmToolsTable.id, id));
  res.json({ success: true });
});

// ----- Feedback categories (admin) ----------------------------------------

router.get("/admin/feedback-categories", requireAdmin, async (_req, res) => {
  const rows = await db
    .select()
    .from(feedbackCategoriesTable)
    .orderBy(
      asc(feedbackCategoriesTable.sortOrder),
      asc(feedbackCategoriesTable.id),
    );
  res.set("Cache-Control", "no-store");
  res.json({ categories: rows });
});

const feedbackCategoryCreateSchema = z.object({
  name: z.string().trim().min(1),
});

router.post("/admin/feedback-categories", requireAdmin, async (req, res) => {
  const parsed = feedbackCategoryCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Name required." });
    return;
  }
  const [created] = await db
    .insert(feedbackCategoriesTable)
    .values({ name: parsed.data.name })
    .returning();
  res.status(201).json({ category: created });
});

const feedbackCategoryUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
});

router.put(
  "/admin/feedback-categories/:id",
  requireAdmin,
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id." });
      return;
    }
    const parsed = feedbackCategoryUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid payload." });
      return;
    }
    const [updated] = await db
      .update(feedbackCategoriesTable)
      .set(parsed.data)
      .where(eq(feedbackCategoriesTable.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: "Not found." });
      return;
    }
    res.json({ category: updated });
  },
);

router.delete(
  "/admin/feedback-categories/:id",
  requireAdmin,
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id." });
      return;
    }
    await db
      .delete(feedbackCategoriesTable)
      .where(eq(feedbackCategoriesTable.id, id));
    res.json({ success: true });
  },
);

// ----- App settings (admin) -----------------------------------------------

router.get("/admin/settings", requireAdmin, async (_req, res) => {
  const rows = await db.select().from(appSettingsTable);
  res.set("Cache-Control", "no-store");
  res.json({ settings: rows });
});

const settingUpsertSchema = z.object({
  key: z.string().trim().min(1),
  value: z.string(),
});

router.put("/admin/settings", requireAdmin, async (req, res) => {
  const parsed = settingUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload." });
    return;
  }
  const { key, value } = parsed.data;
  const [existing] = await db
    .select()
    .from(appSettingsTable)
    .where(eq(appSettingsTable.key, key))
    .limit(1);
  let saved;
  if (existing) {
    const [updated] = await db
      .update(appSettingsTable)
      .set({ value, updatedAt: new Date() })
      .where(eq(appSettingsTable.id, existing.id))
      .returning();
    saved = updated!;
  } else {
    const [created] = await db
      .insert(appSettingsTable)
      .values({ key, value })
      .returning();
    saved = created!;
  }
  res.json({ setting: saved });
});

// ----- Participants (admin) -----------------------------------------------

// ----- Form responses ------------------------------------------------------

const responsesQuerySchema = z.object({
  sectionId: z.string().trim().min(1).optional(),
  blockIndex: z.coerce.number().int().min(0).optional(),
});

// All explicit form submissions in a cohort, newest first, with the
// participant's name and the section's title (cohort display name wins).
router.get(
  "/admin/cohorts/:cohortId/responses",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const parsed = responsesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid filter." });
      return;
    }
    const filters = [eq(formResponsesTable.cohortId, cohortId)];
    if (parsed.data.sectionId) {
      filters.push(eq(formResponsesTable.sectionId, parsed.data.sectionId));
    }
    if (parsed.data.blockIndex != null) {
      filters.push(eq(formResponsesTable.blockIndex, parsed.data.blockIndex));
    }

    const rows = await db
      .select({
        response: formResponsesTable,
        participantName: participantsTable.name,
      })
      .from(formResponsesTable)
      .innerJoin(
        participantsTable,
        eq(participantsTable.id, formResponsesTable.participantId),
      )
      .where(and(...filters))
      .orderBy(desc(formResponsesTable.updatedAt), desc(formResponsesTable.id));

    // Resolve section titles: admin display name in this cohort, else the
    // generic section's title, else the hardcoded title, else the raw id.
    const sectionIds = [...new Set(rows.map((r) => r.response.sectionId))];
    const titleMap = new Map<string, string>();
    if (sectionIds.length > 0) {
      const genericIds = sectionIds
        .map((id) => [id, parseGenericSectionId(id)] as const)
        .filter((p): p is readonly [string, number] => p[1] != null);
      if (genericIds.length > 0) {
        const gens = await db
          .select({ id: genericSectionsTable.id, title: genericSectionsTable.title })
          .from(genericSectionsTable)
          .where(inArray(genericSectionsTable.id, genericIds.map((g) => g[1])));
        const byNum = new Map(gens.map((g) => [g.id, g.title]));
        for (const [sid, num] of genericIds) {
          const t = byNum.get(num);
          if (t) titleMap.set(sid, t);
        }
      }
      for (const sid of sectionIds) {
        if (!titleMap.has(sid)) {
          titleMap.set(sid, getHardcodedSection(sid)?.title ?? sid);
        }
      }
      const overrides = await db
        .select({
          sectionId: cohortSectionsTable.sectionId,
          displayName: cohortSectionsTable.displayName,
        })
        .from(cohortSectionsTable)
        .where(
          and(
            eq(cohortSectionsTable.cohortId, cohortId),
            inArray(cohortSectionsTable.sectionId, sectionIds),
          ),
        );
      for (const o of overrides) {
        if (o.displayName?.trim()) titleMap.set(o.sectionId, o.displayName.trim());
      }
    }

    res.set("Cache-Control", "no-store");
    res.json({
      responses: rows.map((r) => ({
        ...r.response,
        participantName: r.participantName,
        sectionTitle: titleMap.get(r.response.sectionId) ?? r.response.sectionId,
      })),
    });
  },
);

// ----- Poll results --------------------------------------------------------

// How many poll submissions exist per block index of a library section, over
// every cohort. Drives the "changing choices after people answer" warning.
router.get(
  "/admin/generic-sections/:id/poll-response-counts",
  requireAdmin,
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid section id." });
      return;
    }
    const rows = await db
      .select({ blockIndex: pollResponsesTable.blockIndex, n: sql<number>`count(*)::int` })
      .from(pollResponsesTable)
      .where(eq(pollResponsesTable.sectionId, `generic_${id}`))
      .groupBy(pollResponsesTable.blockIndex);
    res.set("Cache-Control", "no-store");
    res.json({ counts: Object.fromEntries(rows.map((r) => [String(r.blockIndex), r.n])) });
  },
);

const pollResultsQuerySchema = z.object({
  sectionId: z.string().trim().min(1),
  blockIndex: z.coerce.number().int().min(0),
});

// Counts per choice for one poll block plus every response (participant
// name, answers, comments, time), newest first.
router.get(
  "/admin/cohorts/:cohortId/poll-results",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const parsed = pollResultsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "sectionId and blockIndex are required." });
      return;
    }
    const { sectionId, blockIndex } = parsed.data;
    const block = await findPollBlock(sectionId, blockIndex);
    if (!block) {
      res.status(404).json({ error: "That block is not a poll." });
      return;
    }
    const rows = await db
      .select({ response: pollResponsesTable, participantName: participantsTable.name, participantEmail: participantsTable.email })
      .from(pollResponsesTable)
      .innerJoin(participantsTable, eq(participantsTable.id, pollResponsesTable.participantId))
      .where(
        and(
          eq(pollResponsesTable.cohortId, cohortId),
          eq(pollResponsesTable.sectionId, sectionId),
          eq(pollResponsesTable.blockIndex, blockIndex),
        ),
      )
      .orderBy(desc(pollResponsesTable.updatedAt), desc(pollResponsesTable.id));
    res.set("Cache-Control", "no-store");
    res.json({
      pollName: block.pollName ?? "",
      ...tallyPoll(block, rows.map((r) => r.response.answers)),
      responses: rows.map((r) => ({ ...r.response, participantName: r.participantName, participantEmail: r.participantEmail })),
    });
  },
);

// Participants in the cohort with no submission for one form or poll block.
// Only people who have signed in (i.e. have a participants row) can appear.
router.get(
  "/admin/cohorts/:cohortId/non-responders",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const parsed = pollResultsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "sectionId and blockIndex are required." });
      return;
    }
    const { sectionId, blockIndex } = parsed.data;
    const isPoll = (await findPollBlock(sectionId, blockIndex)) != null;
    const answered = isPoll
      ? await db
          .select({ participantId: pollResponsesTable.participantId })
          .from(pollResponsesTable)
          .where(
            and(
              eq(pollResponsesTable.cohortId, cohortId),
              eq(pollResponsesTable.sectionId, sectionId),
              eq(pollResponsesTable.blockIndex, blockIndex),
            ),
          )
      : await db
          .select({ participantId: formResponsesTable.participantId })
          .from(formResponsesTable)
          .where(
            and(
              eq(formResponsesTable.cohortId, cohortId),
              eq(formResponsesTable.sectionId, sectionId),
              eq(formResponsesTable.blockIndex, blockIndex),
            ),
          );
    const answeredIds = new Set(answered.map((r) => r.participantId));
    const participants = await db
      .select({ id: participantsTable.id, name: participantsTable.name, email: participantsTable.email })
      .from(participantsTable)
      .where(and(eq(participantsTable.cohortId, cohortId), eq(participantsTable.isActive, true)));
    const missing = participants
      .filter((p) => !answeredIds.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id - b.id);
    // answered counts distinct cohort participants with a submission (a
    // stale row from a deleted participant can't exist: FK cascade).
    const answeredCount = participants.length - missing.length;
    res.set("Cache-Control", "no-store");
    res.json({ kind: isPoll ? "poll" : "form", answered: answeredCount, total: participants.length, participants: missing });
  },
);

router.get(
  "/admin/cohorts/:cohortId/participants",
  requireAdmin,
  async (req, res) => {
    const cohortId = Number(req.params.cohortId);
    if (!Number.isInteger(cohortId)) {
      res.status(400).json({ error: "Invalid cohort id." });
      return;
    }
    const participants = await db
      .select()
      .from(participantsTable)
      .where(eq(participantsTable.cohortId, cohortId));

    if (participants.length === 0) {
      res.json({ participants: [] });
      return;
    }
    const ids = participants.map((p) => p.id);

    const noteCounts = await db
      .select({
        participantId: notesTable.participantId,
        count: sql<number>`count(*)::int`,
      })
      .from(notesTable)
      .where(inArray(notesTable.participantId, ids))
      .groupBy(notesTable.participantId);
    const noteCountMap = new Map(
      noteCounts.map((c) => [c.participantId, c.count] as const),
    );

    const unlockedCounts = await db
      .select({
        participantId: unlockedSectionsTable.participantId,
        count: sql<number>`count(*)::int`,
      })
      .from(unlockedSectionsTable)
      .where(inArray(unlockedSectionsTable.participantId, ids))
      .groupBy(unlockedSectionsTable.participantId);
    const unlockedCountMap = new Map(
      unlockedCounts.map((c) => [c.participantId, c.count] as const),
    );

    res.set("Cache-Control", "no-store");
    res.json({
      participants: participants.map((p) => ({
        ...p,
        noteCount: noteCountMap.get(p.id) ?? 0,
        unlockedCount: unlockedCountMap.get(p.id) ?? 0,
      })),
    });
  },
);

const setActiveSchema = z.object({ isActive: z.boolean() });

router.patch(
  "/admin/participants/:id/active",
  requireAdmin,
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id." });
      return;
    }
    const parsed = setActiveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "isActive required." });
      return;
    }
    const [updated] = await db
      .update(participantsTable)
      .set({ isActive: parsed.data.isActive })
      .where(eq(participantsTable.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: "Not found." });
      return;
    }
    res.json({ participant: updated });
  },
);

router.delete("/admin/participants/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  // Cascades handle notes / unlocked / workflow_maps / feedback via FK.
  await db.transaction(async (tx) => {
    await tx.delete(notesTable).where(eq(notesTable.participantId, id));
    await tx
      .delete(unlockedSectionsTable)
      .where(eq(unlockedSectionsTable.participantId, id));
    await tx
      .delete(workflowMapsTable)
      .where(eq(workflowMapsTable.participantId, id));
    await tx.delete(feedbackTable).where(eq(feedbackTable.participantId, id));
    await tx.delete(participantsTable).where(eq(participantsTable.id, id));
  });
  res.json({ success: true });
});

// ----- Feedback review (admin) --------------------------------------------

router.get("/admin/feedback", requireAdmin, async (req, res) => {
  const cohortIdRaw = req.query["cohort_id"];
  const categoryRaw = req.query["category"];
  const sortRaw = req.query["sort"];

  const filters = [];
  if (typeof cohortIdRaw === "string" && cohortIdRaw) {
    const n = Number(cohortIdRaw);
    if (Number.isInteger(n)) filters.push(eq(feedbackTable.cohortId, n));
  }
  if (typeof categoryRaw === "string" && categoryRaw) {
    filters.push(eq(feedbackTable.category, categoryRaw));
  }
  const where = filters.length ? and(...filters) : undefined;
  const orderBy =
    sortRaw === "date" ? desc(feedbackTable.createdAt) : desc(feedbackTable.id);

  const rows = await db
    .select({
      id: feedbackTable.id,
      participantId: feedbackTable.participantId,
      cohortId: feedbackTable.cohortId,
      category: feedbackTable.category,
      content: feedbackTable.content,
      createdAt: feedbackTable.createdAt,
      updatedAt: feedbackTable.updatedAt,
      participantEmail: participantsTable.email,
      cohortName: cohortsTable.name,
    })
    .from(feedbackTable)
    .leftJoin(
      participantsTable,
      eq(feedbackTable.participantId, participantsTable.id),
    )
    .leftJoin(cohortsTable, eq(feedbackTable.cohortId, cohortsTable.id))
    .where(where)
    .orderBy(orderBy);

  res.set("Cache-Control", "no-store");
  res.json({ feedback: rows });
});

export default router;
