import {copyFailure} from "@/lib/copy-text";
import { useEffect, useRef, useState } from "react";
import type { GuidePrompt } from "@/lib/guide";
import { promptForCopy } from "@/lib/guide-format";
import { useGuide } from "./GuideContext";

const COPIED_MS = 4000;

/**
 * Copies the text shown in `target`. If the browser refuses, that text is
 * selected so that it can be copied by hand.
 */
export function CopyAction({
  text,
  label,
  target,
  onDark = false,
  onRefused,
}: {
  text: string;
  label: string;
  target: React.RefObject<HTMLElement | null>;
  onDark?: boolean;
  /** Runs before the text is selected, for example to show it. */
  onRefused?: () => void;
}) {
  const [result, setResult] = useState<{ text: string; message: string } | null>(null);
  // The message belongs to the text that was copied, and "Copied" only to the
  // last few seconds.
  useEffect(() => setResult(null), [text]);
  useEffect(() => {
    if (result?.message !== "Copied") return undefined;
    const timer = setTimeout(() => setResult(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [result]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult({ text, message: "Copied" });
    } catch {
      onRefused?.();
      requestAnimationFrame(()=>{if (target.current) window.getSelection()?.selectAllChildren(target.current)});
      setResult({ text, message: copyFailure() });
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-4">
      <button
        type="button"
        onClick={() => void copy()}
        className={`min-h-[48px] rounded-lg px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${
          onDark
            ? "bg-accent text-primary hover:bg-accent/90 focus-visible:outline-white"
            : "bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:outline-primary"
        }`}
        data-testid="guide-copy-button"
      >
        {label}
      </button>
      <span role="status" className="font-medium" data-testid="guide-copy-status">
        {result?.text === text ? result.message : ""}
      </span>
    </div>
  );
}

export function GuideCopyBox({ prompt }: { prompt: GuidePrompt }) {
  const { guide, labels, answers } = useGuide();
  const textRef = useRef<HTMLParagraphElement>(null);
  const result = promptForCopy(guide, labels, prompt, answers);
  const label = prompt.blank
    ? "Copy my answer"
    : guide.options.instructionDestinations.includes(prompt.destination)
      ? "Copy instructions"
      : "Copy prompt";
  return (
    <div className="rounded-lg bg-primary p-5 text-white" data-testid="guide-copy-box">
      <h3 className="font-semibold text-accent">{prompt.label}</h3>
      <p className="mb-4 text-sm text-white/80">{prompt.destination}</p>
      {"helper" in result ? (
        <p data-testid="guide-copy-helper">{result.helper}</p>
      ) : (
        <>
          <p ref={textRef} className="mb-5 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]" data-testid="guide-copy-text">{result.text}</p>
          <CopyAction text={result.text} label={label} target={textRef} onDark />
        </>
      )}
    </div>
  );
}
