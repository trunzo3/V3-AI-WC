import { attachments } from "./section-package";
import { createHash } from "node:crypto";
import { z } from "zod/v4";
import {
  db,
  cohortsTable,
  cohortGroupsTable,
  cohortSectionsTable,
  genericSectionsTable,
  libraryTopicsTable,
  type GenericContentBlock as Block,
} from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { getBuiltinConversion } from "./builtin-conversions";
import { baseSectionId, getHardcodedSection } from "./sections";
import {
  contentBlockSchema,
  genericCreateSchema,
  validateFieldKeys,
  SECTION_PLACEHOLDER_RE,
  answerLinkTexts,
} from "./section-content";
import { UploadProblem, type Asset } from "./upload-package";
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const name = z.string().trim().min(1).max(80);
const input = genericCreateSchema
  .pick({
    title: true,
    goalText: true,
    sectionType: true,
    badgeLabel: true,
    showNotesField: true,
    includeInWorkbook: true,
  })
  .extend({
    key: z
      .string()
      .regex(
        /^[a-z][a-z0-9-]{0,63}$/,
        "Use a short key beginning with a lowercase letter, then lowercase letters, numbers or hyphens.",
      ),
    id: z.number().int().positive().optional(),
    revision: z.string().optional(),
    layoutRevision: z.string().optional(),
    files: z.array(z.string()).optional(),
    displayName: z.string().nullish(),
    code: z.string().nullish(),
    codeActive: z.boolean().optional(),
    visible: z.boolean().optional(),
    defaultLevel: z.number().int().optional(),
    archived: z.boolean().optional(),
    topic: name.nullable().default("Uploads"),
    group: name.default("Uploaded sections"),
    order: z.number().int().positive().max(2147483647).optional(),
    blocks: z.array(z.record(z.string(), z.unknown())).max(200),
  })
  .strict();
function fields(blocks: Block[]) {
  return new Set(
    blocks.flatMap((b) =>
      b.type === "field"
        ? [b.fieldKey]
        : b.type === "form"
          ? b.fields.map((f) => f.fieldKey)
          : [],
    ),
  );
}
const norm = (s: string) => s.trim().toLowerCase();
export async function review(
  tx: Tx,
  cohortId: number | null,
  document: unknown,
  assets: Map<string, Asset>,
  skip: number[] = [],
) {
  const root = z
    .strictObject({
      sections: z.array(z.unknown()).max(100),
      format: z.literal("sections-v2").optional(),
    })
    .safeParse(document);
  if (!root.success)
    throw new UploadProblem(
      "Use one object containing a sections list of 1 to 100 sections.",
    );
  if (cohortId) {
    const [cohort] = await tx
      .select({ converted: cohortsTable.groupsConvertedAt })
      .from(cohortsTable)
      .where(eq(cohortsTable.id, cohortId));
    if (!cohort?.converted)
      throw new UploadProblem("Choose a cohort with editable groups.");
  }
  const library = await tx
    .select({
      id: genericSectionsTable.id,
      title: genericSectionsTable.title,
      slug: genericSectionsTable.slug,
      blocks: genericSectionsTable.contentBlocks,
      notes: genericSectionsTable.showNotesField,
    })
    .from(genericSectionsTable);
  const sources = new Map(
    library.flatMap(
      (s) =>
        [
          [`generic_${s.id}`, s],
          ...(s.slug ? [[s.slug, s] as const] : []),
        ] as const,
    ),
  );
  const current = cohortId
    ? await tx
        .select()
        .from(cohortSectionsTable)
        .where(eq(cohortSectionsTable.cohortId, cohortId))
        .orderBy(asc(cohortSectionsTable.id))
    : [];
  const updating =
    root.data.format === "sections-v2" ||
    root.data.sections.some((r) => !!r && typeof r === "object" && "id" in r);
  if (!updating && !root.data.sections.length)
    throw new UploadProblem("Include at least one section.");
  const existingFiles = updating
    ? await attachments(
        tx,
        current.map((r) => r.sectionId),
      )
    : [];
  const matched = new Set<number>();
  const titles = new Set(
    current
      .flatMap((r) => [
        r.displayName,
        sources.get(baseSectionId(r.sectionId))?.title,
        getHardcodedSection(r.sectionId)?.title,
      ])
      .filter((s): s is string => !!s)
      .map(norm),
  );
  const groups = cohortId
    ? await tx
        .select()
        .from(cohortGroupsTable)
        .where(eq(cohortGroupsTable.cohortId, cohortId))
        .orderBy(asc(cohortGroupsTable.id))
    : [];
  const topics = await tx
    .select()
    .from(libraryTopicsTable)
    .orderBy(asc(libraryTopicsTable.id));
  const errors: string[] = [],
    warnings: string[] = [];
  const keys = new Set<string>();
  const used = new Set<number>();
  let storedBytes = 0;
  const sections = root.data.sections.flatMap((raw, i) => {
    let parsed = input.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const [first, index] = issue.path;
        errors.push(
          `Section ${i + 1}${first === "blocks" && typeof index === "number" ? `, block ${index + 1}` : `: ${String(first ?? "settings")}`}: ${issue.message}`,
        );
      }
      // Keep valid blocks visible while reporting every invalid section setting.
      const partial = z.record(z.string(), z.unknown()).safeParse(raw);
      const fallback: Record<string, unknown> = {
        key: `invalid-${i + 1}`,
        title: `Section ${i + 1}`,
        blocks: [],
      };
      if (partial.success)
        for (const [key, value] of Object.entries(partial.data)) {
          if (
            Object.hasOwn(input.shape, key) &&
            input.shape[key as keyof typeof input.shape].safeParse(value)
              .success
          )
            fallback[key] = value;
        }
      parsed = input.safeParse(fallback);
      if (!parsed.success) return [];
    }
    const { blocks, ...meta } = parsed.data;
    const label = `Section ${i + 1} (${meta.title})`;
    if (keys.has(meta.key))
      errors.push(`${label}: the key “${meta.key}” is already used.`);
    keys.add(meta.key);
    if (!updating && cohortId && titles.has(norm(meta.title)))
      warnings.push(
        `${label}: this title already exists in the cohort or upload. A separate section will be added.`,
      );
    titles.add(norm(meta.title));
    if (meta.id && matched.has(meta.id))
      errors.push(`${label}: duplicate section ID.`);
    if (meta.id) matched.add(meta.id);
    const ref = `generic_${meta.id}`;
    const old =
      meta.id && current.some((r) => r.sectionId === ref)
        ? sources.get(ref)
        : undefined;
    if (old?.blocks.some((b) => b.type === "guide"))
      errors.push(`${label}: guide modules cannot be replaced.`);
    const media: Record<string, number> = {};
    if (!updating && meta.files)
      errors.push(
        `${label}: include the downloaded format marker for an attachment list.`,
      );
    const paths = new Set([
      ...(meta.files ?? []),
      ...blocks
        .filter((b) => b.type === "image" || b.type === "download")
        .map((b) => b.file)
        .filter((p): p is string => typeof p === "string"),
    ]);
    for (const path of paths) {
      const asset = assets.get(path);
      const prior =
        old && existingFiles.find((f) => f.ref === ref && f.path === path);
      if (asset) used.add(asset.id);
      if (
        prior &&
        (!asset ||
          prior.digest ===
            createHash("sha256").update(asset.bytes).digest("hex"))
      )
        media[path] = prior.id;
      else if (asset) {
        media[path] = -asset.id;
        storedBytes += asset.bytes.length;
      } else errors.push(`${label}: missing file ${path}.`);
    }
    const contentBlocks: Block[] = [];
    const positions: number[] = [];

    for (const [j, block] of blocks.entries()) {
      const problem = (message: string) =>
        errors.push(`${label}, block ${j + 1}: ${message}`);
      if (block.type === "guide") {
        problem("Guide modules cannot be uploaded here.");
        continue;
      }
      let candidate = block;
      if (block.type === "image" || block.type === "download") {
        const { file, ...rest } = block;
        const asset = typeof file === "string" ? assets.get(file) : null;
        const prior =
          old && existingFiles.find((f) => f.ref === ref && f.path === file);
        if (
          typeof file !== "string" ||
          !Object.hasOwn(media, file) ||
          "fileId" in block ||
          (block.type === "image" &&
            !(asset?.mimeType ?? prior?.mime)?.startsWith("image/"))
        ) {
          problem("Use the exact path of a matching image or file.");
          continue;
        }
        candidate = {
          ...rest,
          fileId: Math.abs(media[file]),
          ...(!updating && block.type === "download" && !rest.label
            ? { label: asset?.filename }
            : {}),
        };
      }
      const check = contentBlockSchema.safeParse(candidate);
      if (!check.success) {
        for (const e of check.error.issues)
          problem(
            `${e.path.join(".") || "type"}: ${e.code === "invalid_union" ? "Choose a supported block type or setting from the format guide." : e.message}`,
          );
        continue;
      }
      const b = check.data;
      for (const key of Object.keys(candidate))
        if (!Object.hasOwn(b, key)) problem(`Unknown setting “${key}”.`);
      if (
        (b.type === "link" && !/^https?:\/\//i.test(b.url.trim())) ||
        (b.type === "link" && !URL.canParse(b.url))
      )
        problem("Use a complete http or https web address.");
      for (const prop of [
        "items",
        "cards",
        "questions",
        "fields",
        "recapFields",
      ]) {
        const children = candidate[prop];
        if (!Array.isArray(children)) continue;
        const allowed: Record<string, string[]> = {
          items: ["title", "body"],
          cards: ["title", "body"],
          fields: [
            "label",
            "fieldKey",
            "helpText",
            "heading",
            "placeholder",
            "multiline",
            "identifier",
          ],
          questions: [
            "questionKey",
            "text",
            "details",
            "choices",
            "choiceType",
            "allowComment",
            "commentLabel",
          ],
          recapFields: ["fieldKey", "label"],
        };
        children.forEach((child, index) => {
          for (const k of Object.keys(child ?? {}))
            if (!allowed[prop].includes(k))
              problem(`Unknown ${prop} setting “${k}” in item ${index + 1}.`);
        });
      }
      const keyError = validateFieldKeys([...contentBlocks, b]);
      if (keyError) {
        problem(keyError);
        continue;
      }
      if (b.type === "form" && b.template) {
        const local = b.template.replace(SECTION_PLACEHOLDER_RE, "");
        for (const m of local.matchAll(/\{([^{}]+)\}/g))
          if (
            !b.fields.some((f) => !f.identifier && f.fieldKey === m[1].trim())
          )
            problem(`No copyable form field called “${m[1]}”.`);
      }
      positions.push(j + 1);
      if (updating && (b.type === "image" || b.type === "download"))
        b.fileId = media[String(block.file)];
      contentBlocks.push(b);
    }
    return [
      {
        ...meta,
        topic: meta.topic ?? "Uploads",
        noTopic: meta.topic === null,
        media,
        matchedId: old?.id,
        contentBlocks,
        positions,
        label,
        order: meta.order ?? i + 1,
        newGroup:
          !!cohortId && !groups.some((g) => norm(g.name) === norm(meta.group)),
      },
    ];
  });
  if (storedBytes > 24 * 1024 * 1024)
    errors.push(
      "Files copied across sections would exceed 24 MB. Reduce repeated images or PDFs.",
    );
  for (const [path, a] of assets)
    if (!used.has(a.id))
      errors.push(`${path}: this file is not referenced by any block.`);
  for (const [index, s] of sections.entries()) {
    if (updating && skip.includes(index)) continue;
    const line = (j: number, m: string) =>
      errors.push(`${s.label}, block ${s.positions[j]}: ${m}`);
    s.contentBlocks.forEach((b, j) => {
      const texts = answerLinkTexts(b);
      const links = texts.flatMap((text) =>
        [...text.matchAll(SECTION_PLACEHOLDER_RE)].map((m) => [m[1], m[2]]),
      );
      if (b.type === "recap")
        for (const f of b.recapFields) links.push([b.source, f.fieldKey]);
      if (
        texts.some((text) =>
          /\{\{|\}\}/.test(text.replace(SECTION_PLACEHOLDER_RE, "")),
        )
      )
        line(j, "Use {{section-key:field-key}} for each answer link.");
      for (const [ref, key] of links) {
        const local = sections.find((x) => x.key === ref),
          existing = sources.get(ref);
        const skipped = local && skip.includes(sections.indexOf(local));
        const blocks = skipped
          ? sources.get(`generic_${local.matchedId}`)?.blocks
          : (local?.contentBlocks ?? existing?.blocks);
        if (!blocks) {
          const builtin = getBuiltinConversion(baseSectionId(ref));
          const valid =
            builtin?.kind === "convertible"
              ? (key === "notes" && builtin.showNotesField) ||
                fields(
                  builtin.blocks({ llmTools: [], variants: new Map() }),
                ).has(key)
              : key === "notes";
          if (!getHardcodedSection(ref) || !valid)
            line(j, `No section or answer found for “${ref}:${key}”.`);
        } else if (
          !fields(blocks).has(key) &&
          !(key === "notes" && (local?.showNotesField ?? existing?.notes))
        )
          line(j, `No answer called “${key}” in “${ref}”.`);
      }
    });
  }
  return {
    updating,
    existingFiles,
    groups,
    topics,
    current,
    sections,
    errors,
    warnings,
  };
}
export type Review = Awaited<ReturnType<typeof review>>;
