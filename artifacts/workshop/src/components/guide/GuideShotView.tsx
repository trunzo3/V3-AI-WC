import { useId, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fileUrl, type GuideBlock, type GuideShot } from "@/lib/guide";

type View = "wide" | "detail";
const VIEWS: Array<{ view: View; label: string }> = [
  { view: "wide", label: "Overview" },
  { view: "detail", label: "Close-up" },
];

function ShotFigure({ shot, block }: { shot: GuideShot; block: GuideBlock }) {
  const [view, setView] = useState<View>(() =>
    window.matchMedia("(max-width: 767px)").matches ? "detail" : "wide",
  );
  const [enlarged, setEnlarged] = useState(false);
  const src = fileUrl(block.files[shot[view]]!);
  const note = shot.note?.trim();
  return (
    <figure className="space-y-3">
      <div className="flex gap-2" role="group" aria-label="Screenshot view">
        {VIEWS.map((v) => (
          <button
            key={v.view}
            type="button"
            aria-pressed={view === v.view}
            onClick={() => setView(v.view)}
            className={cn(
              "min-h-[44px] rounded-md border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              view === v.view ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary hover:bg-secondary",
            )}
          >
            {v.label}
          </button>
        ))}
      </div>
      <DialogPrimitive.Root open={enlarged} onOpenChange={setEnlarged}>
        <DialogPrimitive.Trigger asChild>
          <button
            type="button"
            className="block max-w-full cursor-zoom-in rounded-md border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            data-testid={`guide-shot-enlarge-${shot.id}`}
          >
            <span className="sr-only">Enlarge: </span>
            <img key={src} src={src} alt={shot.alt} className="block h-auto w-auto max-w-full rounded-md" data-testid={`guide-shot-image-${shot.id}`} />
          </button>
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            // Anywhere but the image itself closes it.
            onClick={() => setEnlarged(false)}
            className="fixed inset-0 z-50 flex flex-col p-3 outline-none sm:p-6"
            data-testid="guide-shot-dialog"
          >
            <DialogPrimitive.Title className="sr-only">{block.shotTitles[shot.id]}</DialogPrimitive.Title>
            <div className="flex shrink-0 justify-end pb-3">
              <DialogPrimitive.Close
                aria-label="Close"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <X className="h-5 w-5" aria-hidden />
              </DialogPrimitive.Close>
            </div>
            {/* Focusable so that the arrow keys scroll it. */}
            <div
              className="flex min-h-0 flex-1 overflow-auto focus-visible:outline-2 focus-visible:outline-white"
              tabIndex={0}
              role="region"
              aria-label="Enlarged screenshot"
            >
              <img src={src} alt={shot.alt} className="m-auto block h-auto w-auto max-w-none shrink-0 rounded-md bg-white" onClick={(e) => e.stopPropagation()} />
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      {note && <figcaption className="text-sm">{note}</figcaption>}
    </figure>
  );
}

/**
 * One screenshot pair. With `onToggle` the pair has a titled row, because its
 * step has several pairs and only one is open at a time.
 */
export function GuideShotView({
  shot,
  block,
  open,
  onToggle,
}: {
  shot: GuideShot;
  block: GuideBlock;
  open: boolean;
  onToggle?: () => void;
}) {
  const panelId = useId();
  if (!onToggle) {
    return (
      <div data-testid={`guide-shot-${shot.id}`}>
        <ShotFigure shot={shot} block={block} />
      </div>
    );
  }
  return (
    <div className="rounded-lg border bg-secondary/40" data-testid={`guide-shot-${shot.id}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {block.shotTitles[shot.id]}
        <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={panelId} hidden={!open} className="px-4 pb-4">
        {open && <ShotFigure shot={shot} block={block} />}
      </div>
    </div>
  );
}
