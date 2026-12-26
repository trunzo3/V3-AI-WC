import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Section,
  GenericContentBlock,
  GenericFormField,
} from "@workspace/api-client-react";
import {
  getNotes,
  getGetNotesQueryKey,
  useSubmitFormResponse,
  useListSections,
  useListMyFormSubmissions,
  getListMyFormSubmissionsQueryKey,
  type MyFormSubmissionsResponse,
} from "@workspace/api-client-react";
import { Lock, ExternalLink, Download, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  SectionHeader,
  GoalBox,
  InsightBox,
  RuleBox,
  DepthQuote,
} from "./SectionHeader";
import { NotesField } from "./NotesField";
import { SectionAttachedFiles } from "./SectionAttachedFiles";
import {
  useAnswerDisplay,
  useResolveTemplate,
  useResolveTemplateParts,
} from "@/hooks/use-resolve-template";
import { LiveValuesProvider,useLiveValues } from "@/hooks/use-live-values";
import { CopyButton } from "./CopyButton";
import { PollBlock } from "./PollBlock";
import { RichBody } from "./RichBody";
import {
  VerificationTest,
  ToolSafari,
  RicecoFramework,
  DraftWithRiceco,
  LlmPeerReview,
  Distill,
  Prepare,
  Synthesize,
  PowerFollowUps,
  WhatAiIs,
  PersistentContext,
  RedYellowGreen,
  Capstone,
  OvernightAssignment,
  SixWaysWorksheet,
} from "./sections/Day1";
import {
  OvernightHarvest,
  StatusQuoBias,
  CountyChangeFramework,
  CountyChangeMessage,
  Closing,
} from "./sections/Day2";
import { WorkflowConfigurator } from "./sections/WorkflowConfigurator";

// True when the string contains at least one HTML element tag — used to
// pick between dangerouslySetInnerHTML (Tiptap output) and pre-wrap text
// (legacy plaintext bodies authored before the WYSIWYG was introduced).
function looksLikeHtml(s: string): boolean {
  return /<\/?[a-z][\s\S]*?>/i.test(s);
}

function TextBlock({ html }: { html: string }) {
  html=useAnswerDisplay(html).rich(html);
  if (!html.trim()) return null;
  if (looksLikeHtml(html)) {
    return (
      <div
        className="prose prose-slate max-w-none mb-6 text-foreground"
        // Content is admin-authored via the Tiptap editor, which only
        // emits StarterKit + Link + Underline nodes. No script/style/iframe
        // vectors.
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return (
    <div className="prose prose-slate max-w-none mb-6 whitespace-pre-wrap text-foreground">
      {html}
    </div>
  );
}

function PromptBlock({
  text,
  pill,
  buttonLabel,
}: {
  text: string;
  pill: string;
  buttonLabel?: string;
}) {
  // {{sectionId:fieldKey}} placeholders resolve to the participant's own
  // saved answers before the prompt is shown or copied. A link whose answer
  // is still empty shows a visible placeholder naming the linked section, and
  // Copy copies the box exactly as shown.
  const parts = useResolveTemplateParts(text);
  const { data: sectionsResp } = useListSections();
  const titleByRef = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of sectionsResp?.sections ?? []) {
      m.set(s.id, s.title);
      if (s.generic?.slug) m.set(s.generic.slug, s.title);
    }
    return m;
  }, [sectionsResp]);
  const placeholderFor = (ref: string) => {
    const title = titleByRef.get(ref);
    return title
      ? `[your answer from "${title}"]`
      : "[your answer from an earlier section]";
  };
  const current=useLiveValues();
  const reminders=new Map<string,string>();
  for(const part of parts){
    if(part.kind!=='empty')continue;
    const source=sectionsResp?.sections.find(s=>s.id===part.sectionRef||s.generic?.slug===part.sectionRef);
    const local=source?.id===current?.sectionId&&!!source;
    const label=source?.questionLabels?.[part.fieldKey]??source?.generic?.contentBlocks.flatMap<{fieldKey?:string;label?:string}>(b=>b.type==='field'?[b]:b.fields??[]).find(f=>f.fieldKey===part.fieldKey)?.label;
    const wording=label?.replace(/\{\{[^{}]+\}\}/g,'…')||(part.fieldKey==='notes'?'Your Notes':'Question unavailable');
    reminders.set(`${source?.id??part.sectionRef}:${part.fieldKey}`,`Not answered yet: "${wording}" in ${local?'this section':`"${source?.title??'an earlier section'}"`}`);
  }
  const copyText = parts
    .map((p) => (p.kind === "empty" ? placeholderFor(p.sectionRef) : p.text))
    .join("");
  return (
    <div
      className="bg-primary rounded-lg p-6 text-white mb-6"
      data-testid="generic-prompt-block"
    >
      <span className="inline-block bg-accent text-primary text-xs font-bold tracking-widest uppercase px-2.5 py-1 rounded mb-4">
        {pill}
      </span>
      <pre className="text-white/90 text-sm leading-relaxed whitespace-pre-wrap font-mono">
        {parts.map((p, i) =>
          p.kind === "empty" ? (
            <span
              key={i}
              className="text-accent italic border-b border-dashed border-accent/70"
              data-testid="prompt-missing-answer"
            >
              {placeholderFor(p.sectionRef)}
            </span>
          ) : (
            <span key={i}>{p.text}</span>
          ),
        )}
      </pre>
      <CopyButton text={copyText} label={buttonLabel || "Copy Prompt"} />
      {reminders.size>0 && (
        <p
          className="text-xs text-accent mt-2"
          data-testid="prompt-missing-answer-note"
        >
          {[...reminders].map(([key,line])=><span className="block" key={key}>{line}</span>)}
        </p>
      )}
    </div>
  );
}

// A field block whose starting text (prefill) may reference the
// participant's answers from other sections. The resolved value only seeds
// the field; the participant edits and saves to this field normally.
function FieldBlock({
  sectionId,
  fieldKey,
  label,
  placeholder,
  helpText,
  prefill,
  multiline,
}: {
  sectionId: string;
  fieldKey: string;
  label: string;
  placeholder?: string;
  helpText?: string;
  prefill?: string;
  multiline: boolean;
}) {
  const display=useAnswerDisplay([label,helpText].join("\n"));
  const resolvedPrefill = useResolveTemplate(prefill ?? "");
  return (
    <div className="mb-6">
      <NotesField
        sectionId={sectionId}
        fieldKey={fieldKey}
        linkedLabel={label.includes("{{")} label={display.question(label)}
        placeholder={placeholder}
        helpText={display.rich(helpText??"")}
        initialValue={resolvedPrefill}
        multiline={multiline}
      />
    </div>
  );
}

// A read-only recap of the participant's own saved answers in another
// section (referenced by slug or generic_N id). Empty answers are omitted;
// if nothing is saved, the whole block renders nothing. Not editable and
// does not pre-fill anything downstream.
function RecapBlock({
  title,
  source,
  recapFields,
}: {
  title: string;
  source: string;
  recapFields: Array<{ fieldKey: string; label: string }>;
}) {
  const { data } = useQuery({
    queryKey: getGetNotesQueryKey(source),
    queryFn: () => getNotes(source),
    staleTime: 0,
  });
  const byKey = new Map(
    (data?.notes ?? []).map((n) => [n.fieldKey, (n.content ?? "").trim()]),
  );
  const rows = recapFields
    .map((f) => ({ label: f.label, value: byKey.get(f.fieldKey) ?? "" }))
    .filter((r) => r.value !== "");
  if (rows.length === 0) return null;
  return (
    <div
      className="bg-muted/40 border rounded-lg p-6 mb-6"
      data-testid="generic-recap-block"
    >
      <h4 className="font-bold text-accent uppercase text-xs tracking-wider mb-4">
        {title}
      </h4>
      <dl className="space-y-4">
        {rows.map((r, i) => (
          <div key={i}>
            <dt className="text-xs font-medium text-muted-foreground mb-1">
              {r.label}
            </dt>
            <dd className="text-foreground whitespace-pre-wrap">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function CalloutBlock({
  variant,
  title,
  content,
}: {
  variant: "stop" | "insight" | "rule" | "quote";
  title?: string;
  content: string;
}) {
  switch (variant) {
    case "stop":
      return (
        <div
          className="bg-red-600 text-white text-center py-5 px-4 rounded-lg mb-6"
          data-testid="generic-callout-stop"
        >
          {title && <div className="text-2xl font-bold mb-1">{title}</div>}
          <div className="text-sm opacity-90">
            <RichBody html={content} />
          </div>
        </div>
      );
    case "insight":
      return (
        <InsightBox>
          {title && <h4 className="font-bold text-accent uppercase text-xs tracking-wider mb-2">{title}</h4>}
          <RichBody html={content} />
        </InsightBox>
      );
    case "rule":
      return (
        <RuleBox title={title}>
          <RichBody html={content} />
        </RuleBox>
      );
    case "quote":
      return (
        <DepthQuote>
          <RichBody html={content} />
        </DepthQuote>
      );
    default:
      return null;
  }
}

function CardsBlock({
  columns,
  cards,
}: {
  columns: 1 | 2 | 3;
  cards: Array<{ title: string; body: string }>;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 mb-6",
        columns === 3
          ? "md:grid-cols-2 lg:grid-cols-3"
          : columns === 2
            ? "md:grid-cols-2"
            : "",
      )}
      data-testid="generic-cards-block"
    >
      {cards.map((c, i) => (
        <div
          key={i}
          className="bg-card border border-border rounded-lg p-5 hover:border-accent transition-colors shadow-sm"
        >
          <h4 className="font-bold text-primary mb-2 uppercase text-sm tracking-wider">
            {c.title}
          </h4>
          <div className="text-foreground">
            <RichBody html={c.body} />
          </div>
        </div>
      ))}
    </div>
  );
}

function StepsBlock({
  ordered,
  items,
}: {
  ordered: boolean;
  items: Array<{ title: string; body: string }>;
}) {
  return (
    <div
      className="bg-card p-6 rounded-lg border space-y-4 mb-6"
      data-testid="generic-steps-block"
    >
      {items.map((s, i) => (
        <div key={i} className="flex gap-3 items-start">
          <div className="w-7 h-7 rounded-full bg-primary text-white font-bold text-sm flex items-center justify-center flex-shrink-0 mt-0.5">
            {ordered ? i + 1 : "•"}
          </div>
          <div>
            <div className="font-bold text-primary">{s.title}</div>
            <div className="text-sm text-muted-foreground">
              <RichBody html={s.body} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function LinkBlock({
  url,
  label,
  style,
}: {
  url: string;
  label: string;
  style: "button" | "text";
}) {
  if (style === "button") {
    return (
      <div className="mb-6">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 bg-primary text-white font-semibold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
          data-testid="generic-link-button"
        >
          {label}
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    );
  }
  return (
    <div className="mb-6">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-primary underline underline-offset-2 hover:text-accent transition-colors"
        data-testid="generic-link-text"
      >
        {label}
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}

// One file, one button. The file must be attached to the same section; the
// server enforces that the section is unlocked for this participant before
// serving the download.
// Note: root-relative /api/* is correct here — the shared proxy routes it
// directly to the api-server (see SafariFilesDialog for the same pattern).
function DownloadBlock({ fileId, label }: { fileId: number; label: string }) {
  return (
    <div className="mb-6">
      <a
        href={`/api/files/${fileId}/download`}
        className="inline-flex items-center gap-2 bg-primary text-white font-semibold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
        data-testid={`download-block-${fileId}`}
      >
        <Download className="w-4 h-4" />
        {label || "Download"}
      </a>
    </div>
  );
}

// One attached image, rendered at a chosen max-width that shrinks responsively
// with the content column and never exceeds it. Alignment is handled with auto
// margins on the figure. The image is served through the same gated
// /api/files/:id/download path the download block uses (the server enforces the
// section is unlocked for this participant). A missing/blocked image renders
// cleanly — its alt text if present, otherwise nothing — never a broken icon.
function ImageBlock({
  preview,
  previewImage,
  fileId,
  width,
  alignment,
  caption,
  altText,
}: {
  preview?: boolean;
  previewImage?: string;
  fileId: number;
  width?: number;
  alignment: "left" | "center" | "right";
  caption?: string;
  altText?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!fileId) return null;
  const alignClass =
    alignment === "left"
      ? "mr-auto"
      : alignment === "right"
        ? "ml-auto"
        : "mx-auto";
  const maxWidth = width && width > 0 ? `${width}px` : undefined;
  if (failed) {
    if (!altText) return null;
    return (
      <div className="mb-6">
        <figure className={cn("m-0", alignClass)} style={{ maxWidth }}>
          <figcaption className="text-sm text-muted-foreground italic">
            {altText}
          </figcaption>
        </figure>
      </div>
    );
  }
  return (
    <div className="mb-6">
      <figure className={cn("m-0", alignClass)} style={{ maxWidth }}>
        <img
          src={previewImage ?? `/api/${preview ? "admin/" : ""}files/${fileId}/download`}
          alt={altText ?? ""}
          onError={() => setFailed(true)}
          className="block w-full h-auto rounded-lg border border-border"
          data-testid={`image-block-${fileId}`}
        />
        {caption && (
          <figcaption className="mt-2 text-sm text-muted-foreground text-center">
            {caption}
          </figcaption>
        )}
      </figure>
    </div>
  );
}

// A group of auto-saving input fields whose current answers are assembled into
// one copyable prompt, always shown in a live preview box (with the copy button
// attached) that fills in as the participant types. Each child field reports
// its live value upward into React state, so the assembled text reflects
// what's currently typed, not what was last saved. Assembly: if the admin set
// a `template`, single-brace {fieldKey} placeholders are replaced live with
// that field's current value (empty fields resolve to nothing, so raw braces
// never show); with a blank template, answers assemble via `copyStyle`
// (labeled lines or joined text) exactly as before.
function FormBlock({
  sectionId,
  blockIndex,
  submissionKey,
  fields,
  buttonLabel,
  copyStyle,
  template,
  cardLayout = false,
  collectResponses = false,
  responsesOpen = true,
  showPromptBox = true,
  showCopyButton,
  boxLabel,
  oneSubmissionOnly = false,
}: {
  sectionId: string;
  blockIndex: number;
  submissionKey?: string;
  fields: GenericFormField[];
  buttonLabel: string;
  copyStyle: "labeled" | "joined";
  template?: string;
  cardLayout?: boolean;
  collectResponses?: boolean;
  responsesOpen?: boolean;
  showPromptBox?: boolean;
  // Missing = follows showPromptBox.
  showCopyButton?: boolean;
  // undefined = "Your prompt"; "" = no label.
  boxLabel?: string;
  // When true, fields go read-only once the participant has submitted.
  oneSubmissionOnly?: boolean;
}) {
  // One-submission-only: once this participant has a submission for this
  // block, every field is read-only and the Submit button is gone.
  const { data: mineForLock } = useListMyFormSubmissions({
    query: { queryKey: getListMyFormSubmissionsQueryKey(), staleTime: 60_000, enabled: !!sectionId && collectResponses && oneSubmissionOnly },
  });
  // serverLocked: the server answered 409 "Already submitted." — lock even
  // if the client-side flag or submission list is stale.
  const [serverLocked, setServerLocked] = useState(false);
  const locked =
    serverLocked ||
    (collectResponses &&
      oneSubmissionOnly &&
      Boolean(mineForLock?.submissions.some((r) => r.sectionId === sectionId && (submissionKey ? r.submissionKey === submissionKey : r.blockIndex === blockIndex))));
  // Live values, keyed by fieldKey. State (not a ref) so the assembled
  // preview re-renders as the participant types.
  const [values, setValues] = useState<Record<string, string>>({});

  const handleValueChange = useMemo(
    () => (key: string, value: string) => {
      setValues((prev) =>
        prev[key] === value ? prev : { ...prev, [key]: value },
      );
    },
    [],
  );

  const display=useAnswerDisplay(fields.flatMap(f=>[f.label,f.helpText]).join("\n"));
  const fieldsWithLinks=new Set(fields.filter(f=>f.label?.includes("{{")).map(f=>f.fieldKey));
  fields=fields.map(f=>({...f,label:display.question(f.label),helpText:display.rich(f.helpText??"")}));
  // Resolve linked answers separately so braces in someone's answer remain literal.
  const linked = useResolveTemplateParts((template ?? "").trim());
  const assembled = useMemo(() => {
    const tpl = (template ?? "").trim();
    if (tpl.length > 0) {
      // Replace every {token} placeholder with that field's current value.
      // Unknown or empty fields resolve to "" so raw braces never reach the
      // participant.
      const identifierKeys = new Set(
        fields.filter((f) => f.identifier).map((f) => f.fieldKey),
      );
      return linked.map(part => part.kind === 'empty' ? '' : part.kind === 'answer' ? part.text : part.text.replace(/\{([^{}]+)\}/g, (_match, key: string) => {
        const k = key.trim();
        return identifierKeys.has(k) ? "" : (values[k] ?? "").trim();
      })).join("");
    }
    // Default assembly, same as the copy output has always been: skip empty
    // fields, label each answer for "labeled", join with newlines (labeled)
    // or spaces (joined).
    const parts: string[] = [];
    for (const f of fields) {
      if (!f.fieldKey || f.identifier) continue;
      const v = (values[f.fieldKey] ?? "").trim();
      if (v.length === 0) continue;
      parts.push(copyStyle === "labeled" ? `${f.label}: ${v}` : v);
    }
    return copyStyle === "labeled" ? parts.join("\n") : parts.join(" ");
  }, [linked, template, fields, values, copyStyle]);

  // Identifier fields (e.g. table number) travel alongside the submission,
  // label -> value, instead of inside the copied/submitted text.
  const identifiers = useMemo(() => {
    const out: Record<string, string> = {};
    for (const f of fields) {
      if (!f.identifier || !f.fieldKey) continue;
      const v = (values[f.fieldKey] ?? "").trim();
      if (v.length > 0) out[f.label] = v;
    }
    return out;
  }, [fields, values]);

  const copyOn = showCopyButton ?? showPromptBox;

  // With the prompt box hidden, the action row (Copy and/or Submit) lives
  // with the fields: inside the last field's card (card layout) or directly
  // under the last field (stacked layout). Nothing when neither applies.
  const renderedFields = fields.filter((f) => Boolean(f.fieldKey));
  const lastFieldKey = renderedFields[renderedFields.length - 1]?.fieldKey;
  const inlineSubmit =
    !showPromptBox && (collectResponses || copyOn) ? (
      <div
        className="flex flex-wrap items-center justify-end gap-3"
        data-testid={`form-submit-row-${sectionId}-${blockIndex}`}
      >
        {renderedFields.length > 1 && (
          <span className="text-xs text-muted-foreground mr-auto">
            {collectResponses
              ? "Sends all your answers above."
              : "Copies all your answers above."}
          </span>
        )}
        {copyOn && <CopyButton text={assembled} label={buttonLabel || "Copy"} />}
        {collectResponses && (
          <SubmitResponseButton
            sectionId={sectionId}
            blockIndex={blockIndex} submissionKey={submissionKey}
            text={assembled}
            identifiers={identifiers}
            open={responsesOpen}
            locked={locked}
            onAlreadySubmitted={() => setServerLocked(true)}
            standalone
          />
        )}
      </div>
    ) : null;

  return (
    <div className={cn("mb-6", cardLayout ? "space-y-4" : "space-y-5")}>
      {fields.map((f) => {
        if (!f.fieldKey) return null;
        const isLast = f.fieldKey === lastFieldKey;
        if (!cardLayout) {
          return (
            <div key={f.fieldKey} className={isLast && inlineSubmit ? "space-y-3" : undefined}>
              <NotesField
                sectionId={sectionId}
                fieldKey={f.fieldKey}
                linkedLabel={fieldsWithLinks.has(f.fieldKey)} label={f.label ?? ""}
                placeholder={f.placeholder}
                helpText={f.helpText}
                multiline={f.multiline ?? true}
                onValueChange={handleValueChange}
                readOnly={locked}
              />
              {isLast && inlineSubmit}
            </div>
          );
        }
        // Card layout: one bordered card per field, matching the hardcoded
        // 6 Ways Worksheet (gold pill, bold heading, muted italic help text).
        const help = (f.helpText ?? "").trim();
        return (
          <div
            key={f.fieldKey}
            className="bg-card p-6 border rounded-lg shadow-sm space-y-2"
            data-testid={`form-card-${sectionId}-${f.fieldKey}`}
          >
            {f.label?.trim() && (
              <span className={cn("inline-block bg-accent text-primary font-bold px-3 py-1 rounded text-sm tracking-wider", fieldsWithLinks.has(f.fieldKey)?"whitespace-pre-wrap break-words":"uppercase")}>
                {f.label}
              </span>
            )}
            {f.heading?.trim() && (
              <div className="text-foreground font-semibold text-sm">
                {f.heading}
              </div>
            )}
            {help && (
              <div
                className="prose prose-sm prose-slate max-w-none text-muted-foreground text-xs italic [&_p]:my-0 [&>:first-child]:mt-0 [&>:last-child]:mb-0"
                dangerouslySetInnerHTML={{ __html: help }}
                data-testid={`help-${sectionId}-${f.fieldKey}`}
              />
            )}
            <NotesField
              sectionId={sectionId}
              fieldKey={f.fieldKey}
              label=""
              placeholder={f.placeholder}
              multiline={f.multiline ?? true}
              onValueChange={handleValueChange}
              readOnly={locked}
            />
            {isLast && inlineSubmit && (
              <div className="border-t pt-3 mt-3">{inlineSubmit}</div>
            )}
          </div>
        );
      })}
      {showPromptBox && (
        <div
          className="bg-primary rounded-lg p-6 text-white"
          data-testid="generic-prompt-block"
        >
          {(boxLabel === undefined || boxLabel.length > 0) && (
            <span
              className="inline-block bg-accent text-primary text-xs font-bold tracking-widest uppercase px-2.5 py-1 rounded mb-4"
              data-testid={`form-box-label-${sectionId}-${blockIndex}`}
            >
              {boxLabel ?? "Your prompt"}
            </span>
          )}
          <pre className="text-white/90 text-sm leading-relaxed whitespace-pre-wrap font-mono min-h-[1.5rem]">
            {assembled ||
              (boxLabel === undefined
                ? "Fill in the fields above and your prompt will assemble here."
                : "Fill in the fields above and your answers will appear here.")}
          </pre>
          <div className="flex flex-wrap items-center gap-3">
            {copyOn && <CopyButton text={assembled} label={buttonLabel || "Copy"} />}
            {collectResponses && (
              <SubmitResponseButton
                sectionId={sectionId}
                blockIndex={blockIndex} submissionKey={submissionKey}
                text={assembled}
                identifiers={identifiers}
                open={responsesOpen}
                locked={locked}
                onAlreadySubmitted={() => setServerLocked(true)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Sends the assembled text to the facilitator. Before the first submission
// the button reads "Submit"; afterwards a green "✓ Submitted <time>" status
// sits beside it and the button reads "Update submission" (same request,
// refreshes the time). The participant's existing submissions come from
// GET /responses/mine so the state survives a reload. Disabled with
// "Submissions closed" when the admin has closed the form.
const formatSubmittedAt = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};

function SubmitResponseButton({
  sectionId,
  blockIndex,
  submissionKey,
  text,
  identifiers,
  open,
  locked = false,
  onAlreadySubmitted,
  standalone = false,
}: {
  sectionId: string;
  blockIndex: number;
  submissionKey?: string;
  text: string;
  identifiers: Record<string, string>;
  open: boolean;
  // One-submission-only and already submitted: status only, no button.
  locked?: boolean;
  // Server returned 409 "Already submitted." for this block.
  onAlreadySubmitted?: () => void;
  // true when rendered on the page surface (prompt box hidden) rather than
  // inside the navy prompt box.
  standalone?: boolean;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const submit = useSubmitFormResponse();
  const mineKey = getListMyFormSubmissionsQueryKey();
  const { data: mine } = useListMyFormSubmissions({
    query: { queryKey: mineKey, staleTime: 60_000 },
  });
  const existing = mine?.submissions.find(
    (r) => r.sectionId === sectionId && (submissionKey ? r.submissionKey === submissionKey : r.blockIndex === blockIndex),
  );
  const submittedAt = existing?.updatedAt ?? null;
  const hasSubmitted = Boolean(existing);

  const handleSubmit = () => {
    if (!open || submit.isPending || locked) return;
    submit.mutate(
      {
        data: {
          sectionId,
          blockIndex, submissionKey,
          responseText: text,
          ...(Object.keys(identifiers).length > 0 ? { identifiers } : {}),
        },
      },
      {
        onSuccess: (res) => {
          const saved = res.response;
          // Update the cached list in place so the status flips immediately.
          queryClient.setQueryData(mineKey, (prev: MyFormSubmissionsResponse | undefined) => {
            const rest = (prev?.submissions ?? []).filter(
              (r) => !(r.sectionId === sectionId && (submissionKey ? r.submissionKey === submissionKey : r.blockIndex === blockIndex)),
            );
            return { submissions: [...rest, { sectionId, submissionKey, blockIndex: saved.blockIndex, updatedAt: saved.updatedAt }] };
          });
        },
        onError: (err) => {
          const e = err as { status?: number; data?: { error?: string } };
          if (e?.status === 409) {
            onAlreadySubmitted?.();
            void queryClient.invalidateQueries({ queryKey: mineKey });
            return;
          }
          const msg = e?.data?.error ?? "Could not submit. Please try again.";
          toast({ title: "Submit failed", description: msg, variant: "destructive" });
        },
      },
    );
  };

  const label = !open
    ? "Submissions closed"
    : submit.isPending
      ? "Submitting…"
      : hasSubmitted
        ? "Update submission"
        : "Submit";
  const time = formatSubmittedAt(submittedAt);

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-3", !standalone && "mt-4")}>
      {hasSubmitted && (
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs font-semibold",
            standalone ? "text-green-700" : "text-green-300",
          )}
          data-testid={`submitted-status-${sectionId}-${blockIndex}`}
        >
          <Check className="w-3.5 h-3.5" />
          Submitted{time ? ` ${time}` : ""}
        </span>
      )}
      {locked ? (
        <span
          className={cn("text-xs", standalone ? "text-muted-foreground" : "text-white/70")}
          data-testid={`submit-locked-${sectionId}-${blockIndex}`}
        >
          Your answer is submitted and can't be changed.
        </span>
      ) : (
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!open || submit.isPending}
          className={cn(
            "inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
            standalone
              ? "bg-primary text-white hover:bg-primary/90"
              : "bg-white/10 text-white border border-white/30 hover:bg-white/20",
          )}
          data-testid={`submit-response-${sectionId}-${blockIndex}`}
        >
          {label}
        </button>
      )}
    </span>
  );
}

function LockedSection({
  title,
  description,
  hasCode,
}: {
  title: string;
  description: string;
  hasCode: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
      <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-6 text-muted-foreground">
        <Lock className="w-8 h-8" />
      </div>
      <h2 className="text-2xl font-serif font-bold text-foreground mb-4">{title}</h2>
      <p className="text-muted-foreground max-w-md">
        {description}
        {hasCode ? (
          <>
            <br />
            <br />
            Enter the access code in the top bar when instructed by the facilitator.
          </>
        ) : (
          <>
            <br />
            <br />
            This content will be unlocked by your facilitator.
          </>
        )}
      </p>
    </div>
  );
}

function GenericSectionView({
  section,
  title,
  previewImages,
}: {
  previewImages?: Record<number,string>;
  section: Section;
  title: string;
}) {
  // A background refresh must not replace an in-progress response with the
  // new occupant of its slot. Navigation remounts the view with fresh data.
  const [draftLayout, setDraftLayout] = useState<Section["generic"]>();
  const currentKeys = section.generic?.submissionKeys;
  const wouldLoseDraft = draftLayout?.submissionKeys?.some(key => key && !currentKeys?.includes(key));
  const generic = wouldLoseDraft ? draftLayout : section.generic;
  const protectDraft = () => {
    if (generic?.submissionKeys?.some(Boolean)) setDraftLayout(generic);
  };
  const goal = generic?.goalText?.trim();
  const blocks = (generic?.contentBlocks ?? []) as GenericContentBlock[];
  const showNotesField = generic?.showNotesField ?? true;

  // Prompt blocks are numbered sequentially among themselves so authors who
  // mix multiple text/prompt blocks see "Prompt 1", "Prompt 2", … rather
  // than the absolute index of every block in the section. A prompt block
  // with a custom label renders the label and does not consume a number.
  let promptCounter = 0;

  return (
    <LiveValuesProvider sectionId={section.id} slug={generic?.slug}>
      <div className="animate-in fade-in slide-in-from-bottom-4 duration-500"
        onChangeCapture={protectDraft}
        onClickCapture={e => {if ((e.target as HTMLElement).closest('[data-testid^="poll-"], [data-testid^="submit-response-"]')) protectDraft();}}>
      <SectionHeader
        title={title}
        type={section.type}
        badgeLabel={generic?.badgeLabel}
      />
      {goal && <GoalBox text={goal} />}

      {blocks.map((block, i) => {
        switch (block.type) {
          case "prompt": {
            let pill = block.label;
            if (!pill) {
              promptCounter += 1;
              pill = `Prompt ${promptCounter}`;
            }
            return (
              <PromptBlock
                key={i}
                text={block.content ?? ""}
                pill={pill}
                buttonLabel={block.buttonLabel}
              />
            );
          }
          case "text":
            return <TextBlock key={i} html={block.content ?? ""} />;
          case "callout":
            if (!block.variant) return null;
            return (
              <CalloutBlock
                key={i}
                variant={block.variant as "stop" | "insight" | "rule" | "quote"}
                title={block.title}
                content={block.content ?? ""}
              />
            );
          case "cards":
            return (
              <CardsBlock
                key={i}
                columns={block.columns === 1 ? 1 : block.columns === 3 ? 3 : 2}
                cards={block.cards ?? []}
              />
            );
          case "steps":
            return (
              <StepsBlock
                key={i}
                ordered={block.ordered ?? true}
                items={block.items ?? []}
              />
            );
          case "link":
            if (!block.url) return null;
            return (
              <LinkBlock
                key={i}
                url={block.url}
                label={block.label ?? block.url}
                style={block.style === "text" ? "text" : "button"}
              />
            );
          case "field":
            if (!block.fieldKey) return null;
            return (
              <FieldBlock
                key={i}
                sectionId={section.id}
                fieldKey={block.fieldKey}
                label={block.label ?? ""}
                placeholder={block.placeholder}
                helpText={block.helpText}
                prefill={block.prefill}
                multiline={block.multiline ?? true}
              />
            );
          case "form":
            if (!block.fields || block.fields.length === 0) return null;
            return (
              <FormBlock
                key={generic?.submissionKeys?.[i] || i}
                sectionId={section.id}
                submissionKey={generic?.submissionKeys?.[i]}
                blockIndex={i}
                fields={block.fields}
                buttonLabel={block.buttonLabel ?? ""}
                copyStyle={block.copyStyle === "joined" ? "joined" : "labeled"}
                template={block.template}
                cardLayout={block.cardLayout ?? false}
                collectResponses={block.collectResponses ?? false}
                responsesOpen={block.responsesOpen ?? true}
                showPromptBox={block.showPromptBox ?? true}
                showCopyButton={block.showCopyButton}
                boxLabel={block.boxLabel}
                oneSubmissionOnly={block.oneSubmissionOnly ?? false}
              />
            );
          case "poll":
            if (!block.questions || block.questions.length === 0) return null;
            return (
              <PollBlock
                key={generic?.submissionKeys?.[i] || i}
                sectionId={section.id}
                submissionKey={generic?.submissionKeys?.[i]}
                blockIndex={i}
                pollName={block.pollName}
                questions={block.questions}
                buttonLabel={block.buttonLabel ?? ""}
                responsesOpen={block.responsesOpen ?? true}
                showResults={block.showResults ?? false}
                oneSubmissionOnly={block.oneSubmissionOnly ?? false}
              />
            );
          case "download":
            if (!block.fileId) return null;
            return (
              <DownloadBlock
                key={i}
                fileId={block.fileId}
                label={block.label ?? ""}
              />
            );
          case "image":
            if (!block.fileId) return null;
            return (
              <ImageBlock
                preview={!section.id}
                previewImage={!section.id ? previewImages?.[block.fileId] : undefined}
                key={`${i}-${block.fileId}`}
                fileId={block.fileId}
                width={block.width}
                alignment={
                  block.alignment === "left"
                    ? "left"
                    : block.alignment === "right"
                      ? "right"
                      : "center"
                }
                caption={block.caption}
                altText={block.altText}
              />
            );
          case "guide":
            // Drawn by the guide screens, which hold its answers and pages.
            return null;
          case "recap":
            if (!block.source || !block.recapFields?.length) return null;
            return (
              <RecapBlock
                key={i}
                title={block.title ?? ""}
                source={block.source}
                recapFields={block.recapFields}
              />
            );
          default:
            // Unknown block type from a newer schema version: render nothing.
            return null;
        }
      })}

      {showNotesField && (
        <div className="border-t pt-6 mt-6">
          <NotesField sectionId={section.id} fieldKey="notes" label="Your Notes" />
        </div>
      )}
      </div>
    </LiveValuesProvider>
  );
}

export function SectionRenderer({ section, previewImages }: { section: Section; previewImages?: Record<number,string> }) {
  if (!section.unlocked) {
    return (
      <LockedSection
        title={section.title}
        description={section.description || "This section is locked."}
        hasCode={section.hasCode}
      />
    );
  }

  if (section.isGeneric) {
    return <GenericSectionView previewImages={previewImages} section={section} title={section.title} />;
  }

  // Hardcoded sections render their own component, then any files attached
  // to the section (via the admin Sections tab) as download buttons at the
  // very bottom, below the section's notes field.
  return (
    <>
      <HardcodedSectionBody section={section} />
      {/* Keyed by section id so switching sections remounts the component,
          preventing a brief flash of the previous section's files. */}
      <SectionAttachedFiles key={section.id} sectionId={section.id} />
    </>
  );
}

function HardcodedSectionBody({ section }: { section: Section }) {
  // Duplicated built-in sections use alias ids like "tool-safari__copy1".
  // They render the same hardcoded content as the base section, but notes
  // and unlocks stay keyed to the full alias id (section.id) so each copy
  // keeps its own participant answers.
  const baseId = section.id.replace(/__copy\d+$/, "");
  switch (baseId) {
    case "verification-test":
      return <VerificationTest sectionId={section.id} title={section.title} />;
    case "tool-safari":
      return <ToolSafari sectionId={section.id} title={section.title} />;
    case "riceco-framework":
      return <RicecoFramework sectionId={section.id} title={section.title} />;
    case "draft-with-riceco":
      return <DraftWithRiceco sectionId={section.id} title={section.title} />;
    case "llm-peer-review":
      return <LlmPeerReview sectionId={section.id} title={section.title} />;
    case "distill":
      return <Distill sectionId={section.id} title={section.title} />;
    case "prepare":
      return <Prepare sectionId={section.id} title={section.title} />;
    case "synthesize":
      return <Synthesize sectionId={section.id} title={section.title} />;
    case "power-follow-ups":
      return <PowerFollowUps sectionId={section.id} title={section.title} />;
    case "what-ai-is":
      return <WhatAiIs sectionId={section.id} title={section.title} />;
    case "persistent-context":
      return <PersistentContext sectionId={section.id} title={section.title} />;
    case "red-yellow-green":
      return <RedYellowGreen sectionId={section.id} title={section.title} />;
    case "capstone":
      return <Capstone sectionId={section.id} title={section.title} />;
    case "overnight-assignment":
      return <OvernightAssignment sectionId={section.id} title={section.title} />;
    case "six-ways-worksheet":
      return <SixWaysWorksheet sectionId={section.id} title={section.title} />;

    case "overnight-harvest":
      return <OvernightHarvest sectionId={section.id} title={section.title} />;
    case "workflow-configurator":
      return <WorkflowConfigurator sectionId={section.id} title={section.title} />;
    case "status-quo-bias":
      return <StatusQuoBias sectionId={section.id} title={section.title} />;
    case "county-change-framework":
      return <CountyChangeFramework sectionId={section.id} title={section.title} />;
    case "county-change-message":
      return <CountyChangeMessage sectionId={section.id} title={section.title} />;
    case "closing":
      return <Closing sectionId={section.id} title={section.title} />;

    default:
      // Unknown hardcoded id — fall back to a basic notes view.
      return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          <SectionHeader title={section.title} type={section.type} />
          {section.description && (
            <p className="text-muted-foreground mb-6">{section.description}</p>
          )}
          <NotesField sectionId={section.id} fieldKey="notes" label="Your Notes" />
        </div>
      );
  }
}
