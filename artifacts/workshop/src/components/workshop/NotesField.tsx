import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useAutoSave } from "@/hooks/use-auto-save";
import { useLiveValues } from "@/hooks/use-live-values";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

/** Auto-grow stops here (about 25 lines); past it the box scrolls. Participants can still drag it taller. */
const MAX_AUTO_HEIGHT_PX = 520;

interface NotesFieldProps {
  sectionId: string;
  fieldKey: string;
  label: string;
  linkedLabel?:boolean;
  placeholder?: string;
  /** Optional admin-authored rich HTML (sanitized server-side) rendered between the label and the input. */
  helpText?: string;
  initialValue?: string;
  className?: string;
  minHeight?: string;
  multiline?: boolean;
  /** Reports the current value upward on every change (used by form blocks to assemble copy text). */
  onValueChange?: (fieldKey: string, value: string) => void;
  /** Show the saved value without allowing edits (one-submission-only forms). */
  readOnly?: boolean;
}

export function NotesField({ linkedLabel,sectionId, fieldKey, label, placeholder, helpText, initialValue = "", className = "", minHeight = "min-h-[100px]", multiline = true, onValueChange, readOnly = false }: NotesFieldProps) {
  const [value, setValue, flushSave] = useAutoSave(sectionId, fieldKey, initialValue);
  const reportValue = useLiveValues()?.reportValue;

  useEffect(() => {
    onValueChange?.(fieldKey, value);
    reportValue?.(fieldKey, value);
  }, [value, fieldKey, onValueChange, reportValue]);

  // Auto-height for the multi-line box. The height is set from code (not a CSS
  // max-height) so the drag handle can still go past MAX_AUTO_HEIGHT_PX. Once
  // the participant drags the box, we stop resizing it for the rest of the visit.
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autoHeight = useRef<number | null>(null); // last height we set
  const autoWidth = useRef(0); // width at that time (rewrapping needs a re-fit)
  const userSized = useRef(false);

  const fitToContent = useCallback(() => {
    const el = textareaRef.current;
    // Skip while hidden (e.g. a collapsed section): there's nothing to measure.
    if (!el || userSized.current || el.clientWidth === 0) return;
    // Shrinking to "auto" for a moment can shorten the page, so keep the scroll position.
    const scrollY = window.scrollY;
    el.style.height = "auto";
    const border = el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.min(el.scrollHeight + border, MAX_AUTO_HEIGHT_PX)}px`;
    autoHeight.current = el.offsetHeight; // includes any CSS min-height
    autoWidth.current = el.offsetWidth;
    if (window.scrollY !== scrollY) window.scrollTo({ top: scrollY });
  }, []);

  // When the page loads, when a saved value arrives, and on every keystroke.
  useLayoutEffect(() => {
    if (multiline) fitToContent();
  }, [value, multiline, fitToContent]);

  // Size changes we didn't make: a width change (window resize, or the box
  // becoming visible) means fit again; a height change means the participant dragged it.
  useEffect(() => {
    const el = textareaRef.current;
    if (!multiline || !el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (userSized.current || el.clientWidth === 0) return;
      if (autoHeight.current === null || el.offsetWidth !== autoWidth.current) {
        fitToContent();
      } else if (Math.abs(el.offsetHeight - autoHeight.current) > 1) {
        userSized.current = true;
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [multiline, fitToContent]);

  return (
    <div className={`space-y-2 ${className}`}>
      {label && (
        <Label htmlFor={fieldKey} className={`text-sm font-semibold text-primary tracking-wider ${linkedLabel?"whitespace-pre-wrap break-words":"uppercase"}`}>{label}</Label>
      )}
      {helpText && helpText.trim() && (
        <div
          // Tiptap wraps content in <p> tags that carry prose margins; strip
          // them (and flush the first/last child) so the help text sits tight
          // between the label and the input without opening a gap.
          className="prose prose-sm prose-slate max-w-none text-sm text-muted-foreground [&_p]:my-0 [&>:first-child]:mt-0 [&>:last-child]:mb-0"
          dangerouslySetInnerHTML={{ __html: helpText }}
          data-testid={`help-${sectionId}-${fieldKey}`}
        />
      )}
      {multiline ? (
        <Textarea
          ref={textareaRef}
          id={fieldKey}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={flushSave}
          placeholder={placeholder || "Add your notes here..."}
          readOnly={readOnly}
          className={`${minHeight} resize-y border-border focus:border-ring ${readOnly ? "bg-muted/40 text-muted-foreground" : "bg-white"}`}
          data-testid={`notes-${sectionId}-${fieldKey}`}
        />
      ) : (
        <Input
          id={fieldKey}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={flushSave}
          placeholder={placeholder || "Add your notes here..."}
          readOnly={readOnly}
          className={`border-border focus:border-ring ${readOnly ? "bg-muted/40 text-muted-foreground" : "bg-white"}`}
          data-testid={`notes-${sectionId}-${fieldKey}`}
        />
      )}
    </div>
  );
}
