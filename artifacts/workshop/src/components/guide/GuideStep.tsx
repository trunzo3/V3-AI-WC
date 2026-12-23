import { useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import {
  splitInstruction,
  type GuideBlock,
  type GuideLink,
  type GuidePlacement,
  type GuidePrompt,
  type GuideStepData,
} from "@/lib/guide";
import { isVisible } from "@/lib/guide-format";
import { GuideCard } from "./GuideCard";
import { useGuide } from "./GuideContext";
import { GuideCopyBox } from "./GuideCopy";
import { GuideDisclosure } from "./GuideDisclosure";
import { GuideFieldInput, GuideRecap } from "./GuideFields";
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

export const stepElementId = (step: string) => `guide-step-${step}`;

export function GuideStep({
  step,
  block,
  here,
  startOpen = false,
  standalone = false,
  onWork,
}: {
  step: GuideStepData;
  block: GuideBlock;
  /** The address that brings him back to this step. */
  here: string;
  startOpen?: boolean;
  /** The step is the whole page: its title is the page title and nothing is collapsed. */
  standalone?: boolean;
  /** Runs when he uses anything in the step. */
  onWork: () => void;
}) {
  const { answers } = useGuide();
  const placements = block.placements.filter(
    (p) => p.step === step.id && isVisible(step.shots?.find((s) => s.id === p.shot)?.showIf, answers),
  );
  // Undefined until he opens or closes one. An answer can hide the open one.
  const [chosenShot, setChosenShot] = useState<string | null>();
  const openShot =
    chosenShot === null || placements.some((p) => p.shot === chosenShot) ? chosenShot : placements[0]?.shot;
  const several = placements.length > 1;

  const shot = (id: string) => {
    const data = step.shots?.find((s) => s.id === id);
    return data ? (
      <GuideShotView
        key={id}
        shot={data}
        block={block}
        open={openShot === id}
        onToggle={several ? () => setChosenShot(openShot === id ? null : id) : undefined}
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
      <GuideCopyBox prompt={prompt} />
      {shotsAt("below", prompt.label).map((p) => shot(p.shot))}
    </div>
  );
  const prompts = step.prompts ?? [];
  const fields = (step.fields ?? []).map((f) => <GuideFieldInput key={f.key} fieldKey={f.key} />);
  const fieldsFirst = step.timing === "before";

  const body = (
    <div className="space-y-5">
      {standalone ? (
        <h1 tabIndex={-1} className="font-serif text-3xl font-bold text-primary outline-none sm:text-4xl">{step.title}</h1>
      ) : (
        <h2 tabIndex={-1} className="font-serif text-2xl font-bold text-primary outline-none">{step.title}</h2>
      )}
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
      {step.echo && <GuideRecap keys={step.echo} />}
      {step.widget === "meeting-card" && <GuideCard here={here} />}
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
    <section
      id={stepElementId(step.id)}
      data-testid={`guide-step-${step.id}`}
      className={standalone ? undefined : "scroll-mt-16 border-t pt-8"}
      onPointerDownCapture={onWork}
      onChangeCapture={onWork}
      onClickCapture={onWork}
    >
      {step.reveal && !standalone ? (
        <GuideDisclosure label={step.reveal} startOpen={startOpen}>{body}</GuideDisclosure>
      ) : (
        body
      )}
    </section>
  );
}
