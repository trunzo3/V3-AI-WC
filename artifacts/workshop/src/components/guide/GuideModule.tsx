import type { GuideBlock } from "@/lib/guide";
import { GuideStep } from "./GuideStep";

/** One module: intro, every step in order, then its finish text. */
export function GuideModule({ block, title }: { block: GuideBlock; title: string }) {
  const { module, options } = block;
  const standalone = new Set(options.standaloneSteps ?? []);
  return (
    <article className="space-y-8" data-testid={`guide-module-${module.id}`}>
      <header className="space-y-4">
        <h1 tabIndex={-1} className="font-serif text-3xl font-bold text-primary outline-none sm:text-4xl">{title}</h1>
        <p className="text-lg leading-relaxed">{module.intro}</p>
      </header>
      {module.steps.filter((s) => !standalone.has(s.id)).map((step) => (
        <GuideStep key={step.id} step={step} block={block} />
      ))}
      <p className="border-t pt-8 text-lg font-medium text-primary" data-testid="guide-finish">{module.finish}</p>
    </article>
  );
}
