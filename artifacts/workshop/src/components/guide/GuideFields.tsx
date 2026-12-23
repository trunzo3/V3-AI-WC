import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { clean, questionFor } from "@/lib/guide-format";
import type { SaveStatus } from "@/lib/guide-store";
import { useGuide } from "./GuideContext";

export const guideFocusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const guideTextarea = "min-h-[84px] bg-card text-base [field-sizing:content] md:text-base";

/** Always present, so that a screen reader announces each change. */
export function SaveStatusText({ status }: { status: SaveStatus }) {
  return (
    <p role="status" className="min-h-5 text-sm" data-testid="guide-save-status">
      {status === "saved" ? "Saved" : status === "failed" ? "Not saved yet. Trying again." : ""}
    </p>
  );
}

/** One question. Every copy of it on screen shares the same answer. */
export function GuideFieldInput({ fieldKey }: { fieldKey: string }) {
  const { field: find, answers, setAnswer, flushAnswer, answerStatus } = useGuide();
  const id = useId();
  const field = find(fieldKey);
  if (!field) return null;

  const label = questionFor(field, answers);
  const value = answers[fieldKey] ?? "";
  const hintId = field.hint ? `${id}-hint` : undefined;
  const hint = field.hint && <p id={hintId} className="text-sm">{field.hint}</p>;
  const status = <SaveStatusText status={answerStatus(fieldKey)} />;
  const testId = `guide-field-${fieldKey}`;

  if (field.type === "choice") {
    return (
      <fieldset className="space-y-2" aria-describedby={hintId} onBlur={() => flushAnswer(fieldKey)} data-testid={testId}>
        <legend className="font-semibold text-primary">{label}</legend>
        {hint}
        {(field.options ?? []).map((option) => (
          <label key={option} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-md border bg-card px-4 py-2 hover:bg-secondary/60 has-[:checked]:border-primary has-[:checked]:bg-secondary">
            <input
              type="radio"
              name={id}
              value={option}
              checked={value === option}
              onChange={() => setAnswer(fieldKey, option)}
              className={`h-4 w-4 shrink-0 accent-primary ${guideFocusRing}`}
            />
            {option}
          </label>
        ))}
        {status}
      </fieldset>
    );
  }
  const shared = {
    id,
    value,
    "aria-describedby": hintId,
    onBlur: () => flushAnswer(fieldKey),
  };
  return (
    <div className="space-y-2" data-testid={testId}>
      <label htmlFor={id} className="block font-semibold text-primary">{label}</label>
      {hint}
      {field.type === "url" ? (
        <Input {...shared} type="url" onChange={(e) => setAnswer(fieldKey, e.target.value)} className="h-12 bg-card text-base md:text-base" />
      ) : (
        <Textarea {...shared} rows={3} onChange={(e) => setAnswer(fieldKey, e.target.value)} className={guideTextarea} />
      )}
      {status}
    </div>
  );
}

function RecapLine({ fieldKey }: { fieldKey: string }) {
  const { field: find, answers } = useGuide();
  const [editing, setEditing] = useState(false);
  const field = find(fieldKey);
  const value = clean(answers[fieldKey]);
  // While he edits, the line stays even if he empties it.
  if (!field || (!value && !editing)) return null;
  return (
    <div className="space-y-3 border-b pb-4 last:border-b-0 last:pb-0" data-testid={`guide-recap-${fieldKey}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary">{questionFor(field, answers)}</p>
          {!editing && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</p>}
        </div>
        <button
          type="button"
          aria-expanded={editing}
          aria-label={`Edit: ${questionFor(field, answers)}`}
          onClick={() => setEditing((v) => !v)}
          className={`min-h-[44px] shrink-0 rounded-md px-3 text-sm font-medium text-primary underline underline-offset-4 ${guideFocusRing}`}
        >
          Edit
        </button>
      </div>
      {editing && <GuideFieldInput fieldKey={fieldKey} />}
    </div>
  );
}

/** Earlier answers, repeated where they are used. Blank ones are left out. */
export function GuideRecap({ keys }: { keys: string[] }) {
  return (
    <div className="space-y-4 rounded-lg border bg-secondary/40 p-4 empty:hidden" data-testid="guide-recap">
      {keys.map((key) => <RecapLine key={key} fieldKey={key} />)}
    </div>
  );
}
