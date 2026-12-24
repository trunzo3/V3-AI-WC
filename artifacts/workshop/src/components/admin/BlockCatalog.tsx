import type { GenericContentBlock as Block } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Copy, Download, Image, ExternalLink, Quote } from "lucide-react";

const lines = (
  <div className="space-y-1 w-full">
    <div className="bg-current h-1 rounded opacity-70" />
    <div className="bg-current h-0.5 rounded opacity-40" />
    <div className="bg-current w-2/3 h-0.5 rounded opacity-40" />
  </div>
);
const tile = <div className="border p-1 rounded bg-white w-full">{lines}</div>;
export const blockCatalog = [
  ["They read it", "text", "Paragraph", "Plain text, bold, bullets", lines],
  [
    "They read it",
    "steps",
    "Steps",
    "Things to do in order",
    <div className="w-full text-[9px] leading-3 font-bold">
      1 ━━━━━
      <br />2 ━━━
    </div>,
  ],
  [
    "They read it",
    "cards",
    "Cards",
    "Ideas side by side",
    <>
      {tile}
      {tile}
    </>,
  ],
  [
    "They read it",
    "insight",
    "Key point",
    "The one thing to remember",
    <div className="bg-amber-50 border-l-4 border-accent p-1.5 w-full">
      {lines}
    </div>,
  ],
  [
    "They read it",
    "rule",
    "Rule",
    "A guideline to follow",
    <div className="border border-primary rounded p-1.5 w-full">{lines}</div>,
  ],
  [
    "They read it",
    "stop",
    "Stop banner",
    "Pause before going on",
    <div className="text-white bg-red-600 p-2 w-full rounded">{lines}</div>,
  ],
  [
    "They read it",
    "quote",
    "Quote",
    "Someone's words",
    <>
      <Quote className="text-accent" size={20} />
      {lines}
    </>,
  ],
  [
    "They read it",
    "image",
    "Image",
    "Screenshot or picture",
    <Image size={28} />,
  ],
  [
    "They copy it",
    "prompt",
    "Copy box",
    "Text you wrote, ready to paste",
    <div className="bg-primary text-white rounded w-full p-1.5 flex items-center gap-2">
      {lines}
      <Copy className="text-accent" size={20} />
    </div>,
  ],
  [
    "They answer it",
    "field",
    "Answer box",
    "One question, saved for them",
    <div className="rounded border bg-white w-full h-6 p-1 text-[10px]">|</div>,
  ],
  [
    "They answer it",
    "form",
    "Form",
    "Several questions, combined into text to copy or send you",
    <div className="w-full space-y-1">
      <div className="rounded border bg-white h-2" />
      <div className="rounded border bg-white h-2" />
      <div className="h-2 w-2/3 rounded bg-primary" />
    </div>,
  ],
  [
    "They answer it",
    "poll",
    "Poll",
    "Pick from choices, sent to you",
    <div className="text-[10px] leading-3">
      ◉ ━━━━━
      <br />○ ━━━━
    </div>,
  ],
  [
    "They open it",
    "link",
    "Link",
    "Opens a web page",
    <>
      <span className="underline text-xs">Link</span>
      <ExternalLink size={12} />
    </>,
  ],
  [
    "They open it",
    "download",
    "File download",
    "A file attached to the section",
    <span className="bg-primary text-white px-4 py-1 rounded">
      <Download size={14} />
    </span>,
  ],
] as const;
export function blockName(b: Block) {
  return (
    blockCatalog.find(
      (c) => c[1] === (b.type === "callout" ? b.variant : b.type),
    )?.[2] ?? (b.type === "recap" ? "Recap" : "Guide")
  );
}
export function summary(b: Block) {
  return (
    b.title ||
    b.content ||
    b.formName ||
    b.pollName ||
    b.label ||
    b.questions?.[0]?.text ||
    b.fields?.[0]?.label ||
    b.items?.[0]?.title ||
    b.cards?.[0]?.title ||
    b.caption ||
    b.url ||
    b.altText ||
    ""
  )
    .replace(/\{\{[^:{}]+:([^{}]+)\}\}/g,"[$1]")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim()
    .split(/\s+/)
    .slice(0, 10)
    .join(" ");
}
export function BlockPicker({
  close,
  choose,
}: {
  close: () => void;
  choose: (key: string) => void;
}) {
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent className="max-w-5xl max-h-[92dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Add a block</DialogTitle>
        </DialogHeader>
        {[...new Set(blockCatalog.map((c) => c[0]))].map((group) => (
          <section key={group}>
            <h3 className="mb-2 text-xs uppercase tracking-widest font-semibold text-muted-foreground">
              {group}
            </h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {blockCatalog
                .filter((c) => c[0] === group)
                .map(([, key, name, description, picture]) => (
                  <button
                    key={key}
                    data-testid={`add-${key}`}
                    className="flex gap-3 items-center rounded-lg border bg-card text-left p-2 hover:border-accent hover:bg-muted/40 focus-visible:ring-2 ring-accent"
                    onClick={() => choose(key)}
                  >
                    <span
                      aria-hidden
                      className="w-20 h-12 flex gap-1 justify-center items-center rounded-md text-primary bg-muted/60 p-2 shrink-0"
                    >
                      {picture}
                    </span>
                    <span>
                      <strong className="text-sm text-primary">{name}</strong>
                      <span className="block text-xs text-muted-foreground">
                        {description}
                      </span>
                    </span>
                  </button>
                ))}
            </div>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
