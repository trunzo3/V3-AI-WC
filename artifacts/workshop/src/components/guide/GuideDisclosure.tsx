import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Children mount only while open, so hidden screenshots are not downloaded. */
export function GuideDisclosure({
  label,
  detail,
  children,
  testId,
}: {
  label: string;
  /** Shown under the label while closed. */
  detail?: string;
  children: ReactNode;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="rounded-lg border bg-card" data-testid={testId}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span>
          <span className="block font-semibold text-primary">{label}</span>
          {detail && !open && <span className="block text-sm">{detail}</span>}
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={panelId} hidden={!open} className="space-y-5 px-4 pb-5 pt-2">
        {open && children}
      </div>
    </div>
  );
}
