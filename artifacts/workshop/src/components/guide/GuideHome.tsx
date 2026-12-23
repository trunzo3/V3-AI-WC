import { Link } from "wouter";
import type { CohortSettings } from "@workspace/api-client-react";
import { resumePath, startPath } from "@/lib/guide-routes";
import { useGuide } from "./GuideContext";
import { GuideShell } from "./GuideShell";

export function GuideHome({
  settings,
  onLogout,
}: {
  settings?: CohortSettings;
  onLogout: () => void;
}) {
  const { guide, entries, progress } = useGuide();
  const { home } = guide;
  return (
    <GuideShell settings={settings} resume={resumePath(progress)}>
      <div className="space-y-8" data-testid="guide-home">
        <div className="space-y-5">
          <h1 className="font-serif text-4xl font-bold leading-tight text-primary sm:text-5xl">{home.title}</h1>
          <p className="text-lg leading-relaxed">{home.intro}</p>
          <p className="text-lg leading-relaxed">{home.directions}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {home.buttons.map((button, i) => (
            <Link
              key={button.route}
              href={startPath(guide, entries, button.route)}
              className={`flex min-h-[56px] items-center justify-center rounded-lg border border-primary px-5 py-3 text-center text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                i === 0 ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-card text-primary hover:bg-secondary"
              }`}
              data-testid={`guide-start-${button.route}`}
            >
              {button.label}
            </Link>
          ))}
        </div>
        {home.quickNote && <p>{home.quickNote}</p>}
        {home.privacyCopy && <p className="border-l-4 border-accent pl-4">{home.privacyCopy}</p>}
        <button type="button" onClick={onLogout} className="min-h-[44px] text-sm underline underline-offset-4 hover:text-primary" data-testid="button-logout">
          Log out
        </button>
      </div>
    </GuideShell>
  );
}
