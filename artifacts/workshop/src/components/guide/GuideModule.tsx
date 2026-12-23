import type { GuideBlock } from "@/lib/guide";
import { isVisible } from "@/lib/guide-format";
import { withAt } from "@/lib/guide-routes";
import { useGuide } from "./GuideContext";
import { GuideStep } from "./GuideStep";

/** One module, or the steps of it that a route lists. */
export function GuideModule({
  block,
  title,
  only,
  showFinish,
  here,
  at,
  onWork,
}: {
  block: GuideBlock;
  title: string;
  only: string[] | null;
  showFinish: boolean;
  /** This page's address. */
  here: string;
  /** The step to have open on arrival. */
  at: string | null;
  onWork: (step: string) => void;
}) {
  const { answers } = useGuide();
  const { module, options } = block;
  const steps = module.steps.filter(
    (s) =>
      (only ? only.includes(s.id) : !options.standaloneSteps?.includes(s.id)) && isVisible(s.showIf, answers),
  );
  return (
    <article className="space-y-8" data-testid={`guide-module-${module.id}`}>
      <header className="space-y-4">
        <h1 tabIndex={-1} className="font-serif text-3xl font-bold text-primary outline-none sm:text-4xl">{title}</h1>
        <p className="text-lg leading-relaxed">{module.intro}</p>
      </header>
      {steps.map((step) => (
        <GuideStep
          key={step.id}
          step={step}
          block={block}
          here={withAt(here, step.id)}
          startOpen={at === step.id}
          onWork={() => onWork(step.id)}
        />
      ))}
      {showFinish && (
        <p className="border-t pt-8 text-lg font-medium text-primary" data-testid="guide-finish">{module.finish}</p>
      )}
    </article>
  );
}
