import { copyText } from "@/lib/copy-text";
import { useCallback, useState } from "react";

interface CopyButtonProps {
  text: string;
  label?: string;
}

export function CopyButton({ text, label = "Copy" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const [failure, setFailure] = useState("");
  const handleCopy = useCallback(
    async (e: React.MouseEvent<HTMLButtonElement>) => {
      setFailure("");
      setCopied(false);
      const box = e.currentTarget.parentElement
        ?.closest(".bg-primary")
        ?.querySelector("pre");
      if (await copyText(text, box, setFailure)) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    },
    [text],
  );
  return (
    <>
      <button
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 bg-accent text-primary px-4 py-2 rounded text-xs font-bold hover:bg-accent/90 transition-colors mt-4"
        data-testid="copy-button"
      >
        {copied ? "✓ Copied!" : `📋 ${label}`}
      </button>
      {failure && (
        <span className="block mt-2 text-sm" role="status">
          {failure}
        </span>
      )}
    </>
  );
}
