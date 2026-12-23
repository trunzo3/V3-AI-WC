import { useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  splitInstruction,
  type GuideBlock,
  type GuideField,
  type GuideLink,
  type GuidePlacement,
  type GuidePrompt,
  type GuideStepData,
} from "@/lib/guide";
import { GuideDisclosure } from "./GuideDisclosure";
import { GuideShotView } from "./GuideShotView";

function Labeled({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="border-l-4 border-accent pl-4" data-testid={testId}>
      <h3 className="mb-1 font-semibold text-primary">{label}</h3>
      <p>{children}</p>
    </div>
  );
}

function StepLink({ link }: { link: GuideLink }) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-[44px] items-center gap-2 font-medium text-primary underline underline-offset-4 hover:decoration-2"
    >
      {link.label}
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function CopyBox({ prompt }: { prompt: GuidePrompt }) {
  return (
    <div className="rounded-lg bg-primary p-5 text-white" data-testid="guide-copy-box">
      <h3 className="font-semibold text-accent">{prompt.label}</h3>
      <p className="mb-4 text-sm text-white/80">{prompt.destination}</p>
      <p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">{prompt.text}</p>
    </div>
  );
}

/** Read-only until answers can be saved. */
function ReadOnlyField({ field }: { field: GuideField }) {
  const id = `guide-field-${field.key}`;
  const hintId = field.hint ? `${id}-hint` : undefined;
  const hint = field.hint && <p id={hintId} className="text-sm">{field.hint}</p>;
  if (field.type === "choice") {
    return (
      <fieldset className="space-y-2" aria-describedby={hintId} data-testid={id}>
        <legend className="font-semibold text-primary">{field.label}</legend>
        {hint}
        {(field.options ?? []).map((option) => (
          <label key={option} className="flex min-h-[44px] items-center gap-3 rounded-md border bg-secondary/50 px-4 py-2">
            <input type="radio" name={id} value={option} disabled className="h-4 w-4 shrink-0" />
            {option}
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <div className="space-y-2" data-testid={id}>
      <label htmlFor={id} className="block font-semibold text-primary">{field.label}</label>
      {hint}
      {field.type === "url" ? (
        <Input id={id} type="url" readOnly aria-describedby={hintId} className="bg-secondary/50" />
      ) : (
        <Textarea id={id} readOnly rows={3} aria-describedby={hintId} className="bg-secondary/50" />
      )}
    </div>
  );
}

export function GuideStep({ step, block }: { step: GuideStepData; block: GuideBlock }) {
  const placements = block.placements.filter((p) => p.step === step.id);
  const [openShot, setOpenShot] = useState<string | null>(placements[0]?.shot ?? null);
  const several = placements.length > 1;

  const shot = (id: string) => {
    const data = step.shots?.find((s) => s.id === id);
    return data ? (
      <GuideShotView
        key={id}
        shot={data}
        block={block}
        open={openShot === id}
        onToggle={several ? () => setOpenShot((v) => (v === id ? null : id)) : undefined}
      />
    ) : null;
  };
  const shotsAt = (spot: GuidePlacement["spot"], text?: string) =>
    placements.filter((p) => p.spot === spot && (text === undefined || p.text === text));

  const fallback = step.fallback?.trim();
  const fallbackBox = fallback ? <Labeled label="If needed" testId="guide-fallback">{fallback}</Labeled> : null;
  const fallbackShots = shotsAt("fallback");
  const fallbackPanel = fallbackShots[0]?.panel;
  const fallbackPart = fallbackPanel ? (
    <GuideDisclosure label={fallbackPanel}>
      {fallbackBox}
      {fallbackShots.map((p) => shot(p.shot))}
    </GuideDisclosure>
  ) : (
    fallbackBox
  );
  const fallbackEarly = block.options.fallbackAfterCopy?.includes(step.id) ?? false;

  const links = step.links ?? [];
  const plainLinks = links.filter((l) => shotsAt("link", l.label).length === 0);
  const panelLinks = links.filter((l) => shotsAt("link", l.label).length > 0);

  const copyBox = (prompt: GuidePrompt) => (
    <div key={prompt.label} className="space-y-5">
      {shotsAt("above", prompt.label).map((p) => shot(p.shot))}
      <CopyBox prompt={prompt} />
      {shotsAt("below", prompt.label).map((p) => shot(p.shot))}
    </div>
  );
  const prompts = step.prompts ?? [];
  const fields = (step.fields ?? []).map((f) => <ReadOnlyField key={f.key} field={f} />);
  const fieldsFirst = step.timing === "before";

  const body = (
    <div className="space-y-5">
      <h2 className="font-serif text-2xl font-bold text-primary">{step.title}</h2>
      {step.where && (
        <p><span className="font-semibold text-primary">Where:</span> {step.where}</p>
      )}
      {splitInstruction(step.copy, placements).map((segment, i) => (
        <div key={i} className="space-y-5">
          <p className="text-lg leading-relaxed" data-testid="guide-instruction">{segment.text}</p>
          {segment.shots.map(shot)}
        </div>
      ))}
      {fallbackEarly && fallbackPart}
      {plainLinks.length > 0 && (
        <ul className="space-y-1">
          {plainLinks.map((l) => <li key={l.url}><StepLink link={l} /></li>)}
        </ul>
      )}
      {panelLinks.map((l) => {
        const placed = shotsAt("link", l.label);
        return (
          <GuideDisclosure key={l.url} label={placed[0]!.panel ?? l.label}>
            <StepLink link={l} />
            {placed.map((p) => shot(p.shot))}
          </GuideDisclosure>
        );
      })}
      {fieldsFirst && fields}
      {prompts.filter((p) => !p.afterFields).map(copyBox)}
      {!fieldsFirst && fields}
      {prompts.filter((p) => p.afterFields).map(copyBox)}
      {step.check && (step.checkReveal ? (
        <GuideDisclosure label={step.checkReveal}>
          <Labeled label="What to look for" testId="guide-check">{step.check}</Labeled>
        </GuideDisclosure>
      ) : (
        <Labeled label="What to look for" testId="guide-check">{step.check}</Labeled>
      ))}
      {!fallbackEarly && fallbackPart}
    </div>
  );

  return (
    <section data-testid={`guide-step-${step.id}`} className="border-t pt-8">
      {step.reveal ? <GuideDisclosure label={step.reveal} detail={step.title}>{body}</GuideDisclosure> : body}
    </section>
  );
}
