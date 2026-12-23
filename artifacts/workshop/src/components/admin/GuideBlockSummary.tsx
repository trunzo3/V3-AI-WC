import type { GenericContentBlock } from "@workspace/api-client-react";
import type { GuideBlock } from "@/lib/guide";

/** Guide modules come from an import and are shown read-only here. */
export function GuideBlockSummary({ block }: { block: GenericContentBlock }) {
  const { module, placements } = block as unknown as GuideBlock;
  return (
    <div className="space-y-2 text-sm" data-testid="guide-block-summary">
      <p className="text-muted-foreground">
        Imported guide module. Read-only here, and kept unchanged when you save this section.
      </p>
      <p className="font-medium">{module.title}</p>
      <ol className="list-decimal space-y-1 pl-5">
        {module.steps.map((step) => (
          <li key={step.id}>
            {step.title}{" "}
            <span className="text-muted-foreground">
              ({step.prompts?.length ?? 0} copy boxes, {step.fields?.length ?? 0} fields,{" "}
              {placements.filter((p) => p.step === step.id).length} screenshots)
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
