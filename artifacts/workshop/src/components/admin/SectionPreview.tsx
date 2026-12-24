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
import { answerName, shortQuestion } from "./answer-names";
import {
  answerPattern,
  richAnswers,
} from "../../../../../lib/answer-links.mjs";
export function SectionPreview({
  draft,
  library,
  fileIds,
  images,
}: {
  draft: Draft;
  library: Pick<Section, "id" | "slug" | "title" | "contentBlocks">[];
  images?: Record<number, string>;
  fileIds?: number[];
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { enabled: false, retry: false } },
      }),
  );
  const [blank, setBlank] = useState(false);
  const lookup = (ref: string, key: string) =>
    blank ? "" : `[${answerName(library, ref, key)}]`;
  const named = (text?: string) =>
    text?.replace(answerPattern, (_, ref, key) => {
      const title = library.find(
        (s) => s.slug === ref || `generic_${s.id}` === ref,
      )?.title;
      return (
        lookup(ref, key) ||
        (title
          ? `[your answer from "${title}"]`
          : "[your answer from an earlier section]")
      );
    });
  const field = <T extends { label?: string; helpText?: string }>(f: T) => ({
    ...f,
    label: named(f.label) ?? "",
    helpText: richAnswers(f.helpText ?? "", lookup),
  });
  const blocks = draft.contentBlocks.map((b) => {
    if (b.type === "text")
      return { ...b, content: richAnswers(b.content ?? "", lookup) };
    if (b.type === "prompt") return { ...b, content: named(b.content) };
    if (b.type === "field")
      return { ...field(b), prefill: blank ? "" : named(b.prefill) };
    if (b.type === "form")
      return {
        ...b,
        fields: b.fields?.map(field),
        template: named(b.template)?.replace(/\{([^{}]+)\}/g, (_, key) =>
          blank
            ? ""
            : `[${shortQuestion(b.fields?.find((f) => f.fieldKey === key)?.label || key)}]`,
        ),
      };
    return b;
  });
  const missing = blocks.filter(
    (b) => b.fileId && fileIds && !fileIds.includes(b.fileId),
  );
  return (
    <QueryClientProvider client={client}>
      {JSON.stringify(draft.contentBlocks).includes("{{") && (
        <div className="flex gap-2 mb-4 text-xs">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={blank === v}
              className="border rounded px-3 py-2 aria-pressed:bg-secondary"
              onClick={() => setBlank(v)}
            >
              {v ? "Blank answers" : "Filled answers"}
            </button>
          ))}
        </div>
      )}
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
        <SectionRenderer
          previewImages={images}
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
