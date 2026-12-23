import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "wouter";
import { Textarea } from "@/components/ui/textarea";
import { meetingCard, type CardLine } from "@/lib/guide-format";
import { modulePath, stepPath } from "@/lib/guide-routes";
import { useGuide } from "./GuideContext";
import { CopyAction } from "./GuideCopy";
import { GuideFieldInput, guideFocusRing, guideTextarea, SaveStatusText } from "./GuideFields";

function CardLineInput({ line }: { line: CardLine }) {
  const { setCardEdit, flushCardEdit, cardStatus } = useGuide();
  const id = useId();
  return (
    <div className="space-y-2 px-4 py-4 sm:px-5" data-testid={`guide-card-line-${line.id}`}>
      <label htmlFor={id} className="block font-semibold text-primary">{line.label}</label>
      <Textarea
        id={id}
        rows={1}
        value={line.value}
        onChange={(e) => setCardEdit(line.id, e.target.value)}
        onBlur={() => flushCardEdit(line.id)}
        aria-describedby={line.repeated ? `${id}-repeat` : undefined}
        className={`${guideTextarea} min-h-[48px]`}
      />
      {line.repeated && <p id={`${id}-repeat`} className="text-sm">Same as the question above. It won’t be copied.</p>}
      <div className="flex flex-wrap items-center gap-x-4">
        {line.edited && (
          <button
            type="button"
            onClick={() => {
              setCardEdit(line.id, null);
              flushCardEdit(line.id);
            }}
            className={`min-h-[44px] rounded-md text-sm font-medium text-primary underline underline-offset-4 ${guideFocusRing}`}
          >
            Use my saved answer
          </button>
        )}
        <SaveStatusText status={cardStatus(line.id)} />
      </div>
    </div>
  );
}

/** `here` is the address that brings him back to this card. */
export function GuideCard({ here }: { here: string }) {
  const { guide, answers, cardEdits } = useGuide();
  const { card, options } = guide;
  const { lines, text } = meetingCard(guide, answers, cardEdits);
  const [notesOpen, setNotesOpen] = useState(text === "");
  const notesId = useId();
  const [copyLabel, notesLabel] = card.buttons;
  return (
    <div className="space-y-6" data-testid="guide-card">
      <div className="divide-y rounded-lg border-2 border-primary bg-card">
        {lines.map((line) => <CardLineInput key={line.id} line={line} />)}
      </div>
      {text ? (
        <CopyCard text={text} label={copyLabel} />
      ) : (
        <p data-testid="guide-card-empty">{card.copyEmpty}</p>
      )}
      <div className="space-y-5">
        <button
          type="button"
          aria-expanded={notesOpen}
          aria-controls={notesId}
          onClick={() => setNotesOpen((v) => !v)}
          className={`min-h-[48px] rounded-lg border border-primary bg-card px-5 font-semibold text-primary hover:bg-secondary ${guideFocusRing}`}
          data-testid="guide-card-notes-button"
        >
          {notesLabel}
        </button>
        <div id={notesId} hidden={!notesOpen} className="space-y-6 rounded-lg border bg-secondary/40 p-4 sm:p-5" data-testid="guide-card-notes">
          {notesOpen && options.cardNotes.map((key) => <GuideFieldInput key={key} fieldKey={key} />)}
        </div>
      </div>
      <ul className="grid gap-3">
        {options.cardLinks.map((link, i) => (
          <li key={card.after[i]}>
            <Link
              href={link.module ? modulePath(link.module, here) : stepPath(link.step!, here)}
              className={`flex min-h-[48px] items-center justify-center rounded-lg border bg-card px-5 py-3 text-center font-medium text-primary hover:bg-secondary ${guideFocusRing}`}
              data-testid={`guide-card-link-${link.module ?? link.step}`}
            >
              {card.after[i]}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The lines are separate inputs, so a refused copy shows the card as one text to select. */
function CopyCard({ text, label }: { text: string; label: string }) {
  const target = useRef<HTMLDivElement>(null);
  const [refused, setRefused] = useState(false);
  return (
    <div className="space-y-4">
      <CopyAction text={text} label={label} target={target} onRefused={() => flushSync(() => setRefused(true))} />
      <div ref={target} hidden={!refused} className="whitespace-pre-wrap rounded-lg border bg-card p-4 [overflow-wrap:anywhere]" data-testid="guide-card-text">{text}</div>
    </div>
  );
}
