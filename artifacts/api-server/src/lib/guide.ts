import { z } from "zod/v4";
import type { GenericContentBlock } from "@workspace/db";

/**
 * Guide blocks carry one module of an authored, multi-step guide. The module
 * is stored exactly as authored, so every object here is loose: unknown keys
 * must survive a save.
 */
export const guideBlockSchema = z.looseObject({
  type: z.literal("guide"),
  module: z.looseObject({
    id: z.string().min(1),
    title: z.string().min(1),
    steps: z.array(
      z.looseObject({
        id: z.string().min(1),
        title: z.string(),
        fields: z.array(z.looseObject({ key: z.string().min(1) })).optional(),
      }),
    ),
  }),
  // Image path as authored -> section_files id. The file may be attached to
  // another section of the same cohort.
  files: z.record(z.string(), z.number().int().positive()),
  placements: z.array(
    z.object({
      step: z.string(),
      shot: z.string(),
      spot: z.enum(["after", "above", "below", "link", "fallback"]),
      text: z.string().optional(),
      panel: z.string().optional(),
    }),
  ),
  shotTitles: z.record(z.string(), z.string()),
  options: z.looseObject({
    standaloneSteps: z.array(z.string()).optional(),
    fallbackAfterCopy: z.array(z.string()).optional(),
  }),
});

/**
 * settings.guide is JSON text rather than an object because jsonb reorders
 * object keys and the authored order matters.
 */
export const guideSettingSchema = z.string().max(200_000).refine((value) => {
  try {
    const guide = JSON.parse(value);
    return !!guide && typeof guide === "object" && !!guide.home && !!guide.routes && Array.isArray(guide.references);
  } catch {
    return false;
  }
}, "Invalid guide setting.");

/** Points a guide block at the copies of its files made by a duplicate. */
export function remapGuideBlockFiles(
  block: GenericContentBlock,
  fileIds: Map<number, number>,
): GenericContentBlock {
  if (block.type !== "guide") return block;
  const files = Object.fromEntries(
    Object.entries(block.files).map(([path, id]) => [path, fileIds.get(id) ?? id]),
  );
  return { ...block, files };
}

/** Same as above for the reference files named in settings.guide. */
export function remapGuideSettingFiles(value: string, fileIds: Map<number, number>): string {
  const guide = JSON.parse(value) as { references: Array<{ fileId: number }> };
  guide.references = guide.references.map((r) => ({ ...r, fileId: fileIds.get(r.fileId) ?? r.fileId }));
  return JSON.stringify(guide);
}
