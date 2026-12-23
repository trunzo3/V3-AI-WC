import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SectionRenderer } from "@/components/workshop/SectionRenderer";
import type {
  AdminGenericSection as Section,
  GenericContentBlock as Block,
} from "@workspace/api-client-react";
import { GuideBlockSummary } from "./GuideBlockSummary";
export type Draft = Pick<
  Section,
  | "title"
  | "goalText"
  | "badgeLabel"
  | "sectionType"
  | "showNotesField"
  | "contentBlocks"
>;
export function answerFields(blocks: Block[]) {
  return blocks
    .flatMap<
      Pick<Block, "fieldKey" | "label">
    >((b) => (b.type === "field" ? [b] : (b.fields ?? [])))
    .filter((f) => f.fieldKey);
}
export function SectionPreview({
  draft,
  library,
  fileIds,
  images,
}: {
  draft: Draft;
  library: Pick<Section,"id"|"slug"|"title"|"contentBlocks">[];
  images?:Record<number,string>;
  fileIds?: number[];
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { enabled: false, retry: false } },
      }),
  );
  const named = (text?: string) =>
    text?.replace(
      /\{\{\s*([^:{}\s]+)\s*:\s*([^{}]*?)\s*\}\}/g,
      (_, ref, key) => {
        const section = library.find(
          (s) => `generic_${s.id}` === ref || s.slug === ref,
        );
        const field = answerFields(section?.contentBlocks ?? []).find(
          (f) => f.fieldKey === key,
        );
        return `[${section?.title || ref}: ${field?.label || key}]`;
      },
    );
  const blocks = draft.contentBlocks.map((b) => {
    if (b.type === "prompt") return { ...b, content: named(b.content) };
    if (b.type === "field") return { ...b, prefill: named(b.prefill) };
    if (b.type === "form")
      return {
        ...b,
        template: named(b.template)?.replace(
          /\{([^{}]+)\}/g,
          (_, key) =>
            `[${b.fields?.find((f) => f.fieldKey === key)?.label || key}]`,
        ),
      };
    return b;
  });
  const missing = blocks.filter(
    (b) => b.fileId && fileIds && !fileIds.includes(b.fileId),
  );
  return (
    <QueryClientProvider client={client}>
      {missing.map((b, i) => (
        <p key={i} className="bg-amber-50 text-amber-900 p-3 mb-3 rounded">
          {b.type === "image" ? "Image" : "File"} #{b.fileId} was deleted and is
          no longer available.
        </p>
      ))}
      <div
        inert
        className="pointer-events-none min-w-0 [overflow-wrap:anywhere]"
      >
        {blocks.map((b, i) =>
          b.type === "guide" ? <GuideBlockSummary key={i} block={b} /> : null,
        )}
        <SectionRenderer previewImages={images}
          section={{
            id: "",
            title: draft.title,
            description: "",
            groupId: 0,
            level: 0,
            sortOrder: 0,
            type: draft.sectionType === "reference" ? "reference" : "exercise",
            unlocked: true,
            hasCode: false,
            hasNotes: false,
            isGeneric: true,
            generic: {
              goalText: draft.goalText || null,
              badgeLabel: draft.badgeLabel || null,
              showNotesField: draft.showNotesField ?? true,
              contentBlocks: blocks.filter((b) => !missing.includes(b)),
            },
          }}
        />
      </div>
    </QueryClientProvider>
  );
}
