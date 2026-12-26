import {z} from 'zod/v4';
import {guideBlockSchema} from './guide';
import {sanitizeRichHtml} from './sanitize';
import type {GenericContentBlock} from '@workspace/db';
// Same placeholder shape as PLACEHOLDER_RE in the workshop's
// use-resolve-template hook: {{ sectionId : fieldKey }}.
export const SECTION_PLACEHOLDER_RE = /\{\{\s*([^:{}\s]+)\s*:\s*([^{}]*?)\s*\}\}/g;

function remapPlaceholders(text: string, idMap: Map<string, string>): string {
  return text.replace(SECTION_PLACEHOLDER_RE, (all, sectionId: string, fieldKey: string) => {
    const next = idMap.get(sectionId);
    return next ? `{{${next}:${fieldKey}}}` : all;
  });
}

// One traversal for copying, validation and dependency warnings.
export function mapAnswerLinks(block:GenericContentBlock, map:(text:string)=>string):GenericContentBlock {
  function question<T extends {label:string;helpText?:string}>(field:T):T {
    return {...field,label:map(field.label),...(field.helpText?{helpText:map(field.helpText)}:{})};
  }
  switch(block.type){
    case 'prompt': case 'text':return {...block,content:map(block.content)};
    case 'field':return {...question(block),...(block.prefill?{prefill:map(block.prefill)}:{})};
    case 'form':return {...block,fields:block.fields.map(question),...(block.template?{template:map(block.template)}:{})};
    default:return block;
  }
}
export function answerLinkTexts(block:GenericContentBlock){
  const texts:string[]=[];
  mapAnswerLinks(block,text=>{texts.push(text);return text});
  return texts;
}
export function remapBlockSectionLinks(block: GenericContentBlock, idMap: Map<string, string>): GenericContentBlock {
  if (block.type === "recap") {
    const source = idMap.get(block.source);
    return source ? { ...block, source } : block;
  }
  let changed=false;
  const result=mapAnswerLinks(block,text=>{const out=remapPlaceholders(text,idMap);if(out!==text)changed=true;return out});
  return changed?result:block;
}

const blockItemSchema = z.object({
  title: z.string(),
  body: z.string(),
});

export const contentBlockSchema = z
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
      preview:z.boolean().optional(),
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
export function validateFieldKeys(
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

export const genericCreateSchema = z.object({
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
