import { useEffect, useRef } from "react";
import { Link, useSearch } from "wouter";
import { FileText } from "lucide-react";
import type { CohortSettings } from "@workspace/api-client-react";
import { SectionRenderer } from "@/components/workshop/SectionRenderer";
import { fileUrl, type GuideEntry, type GuideSetting } from "@/lib/guide";
import {
  cardPath,
  modulePath,
  moduleNeighbors,
  resumePath,
  routeNeighbors,
  routePages,
  safeFrom,
  withAt,
  type GuideProgress,
  type RoutePage,
} from "@/lib/guide-routes";
import { GuideCard } from "./GuideCard";
import { useGuide } from "./GuideContext";
import { guideFocusRing } from "./GuideFields";
import { GuideModule } from "./GuideModule";
import { GuideShell } from "./GuideShell";
import { GuideStep, stepElementId } from "./GuideStep";

function ReferenceList({ guide }: { guide: GuideSetting }) {
  return (
    <ul className="space-y-2">
      {guide.references.map((r) => (
        <li key={r.fileId}>
          <a href={fileUrl(r.fileId)} download className={`flex min-h-[56px] items-center gap-3 rounded-lg border bg-card px-4 py-3 font-medium text-primary hover:bg-secondary ${guideFocusRing}`} data-testid={`guide-reference-${r.fileId}`}>
            <FileText className="h-5 w-5 shrink-0" aria-hidden />
            {r.name}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Contents({ guide, entries, at, here }: { guide: GuideSetting; entries: GuideEntry[]; at: string | null; here: string }) {
  const groups: Array<{ track: string; rows: Array<{ entry: GuideEntry; number: number }> }> = [];
  entries.forEach((entry, i) => {
    const track = entry.block.module.track;
    let group = groups.find((g) => g.track === track);
    if (!group) groups.push((group = { track, rows: [] }));
    group.rows.push({ entry, number: i + 1 });
  });
  const target = useRef<HTMLElement>(null);
  useEffect(() => {
    if (at) target.current?.scrollIntoView();
  }, [at]);
  return (
    <div className="space-y-10" data-testid="guide-contents">
      <h1 tabIndex={-1} className="font-serif text-3xl font-bold text-primary outline-none sm:text-4xl">Contents</h1>
      {groups.map((group) => (
        <section
          key={group.track}
          ref={at && group.rows.some((r) => r.entry.block.module.id === at) ? target : undefined}
          className="scroll-mt-20 space-y-3"
        >
          <h2 className="font-serif text-2xl font-bold text-primary">{group.track}</h2>
          <ol className="divide-y rounded-lg border bg-card">
            {group.rows.map(({ entry, number }) => (
              <li key={entry.section.id}>
                <Link href={modulePath(entry.block.module.id, here)} className={`flex min-h-[56px] gap-4 px-4 py-3 hover:bg-secondary ${guideFocusRing}`} data-testid={`guide-contents-${entry.block.module.id}`}>
                  <span className="w-6 shrink-0 font-serif text-lg font-bold text-primary">{number}</span>
                  <span>
                    <span className="block font-medium text-primary">{entry.section.title}</span>
                    <span className="block text-sm">
                      {entry.block.module.track} · {/\D/.test(entry.block.module.pages) ? "Guide pages" : "Guide page"} {entry.block.module.pages}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-bold text-primary">Reference</h2>
        <ReferenceList guide={guide} />
      </section>
    </div>
  );
}

const pageTitle = "font-serif text-3xl font-bold text-primary outline-none sm:text-4xl";

function BackNext({ back, next }: { back: string; next?: string | null }) {
  const button = `flex min-h-[48px] min-w-[112px] items-center justify-center rounded-lg border border-primary px-6 text-lg font-semibold ${guideFocusRing}`;
  return (
    <nav className="flex justify-between gap-4" aria-label="Back and Next">
      <Link href={back} className={`${button} bg-card text-primary hover:bg-secondary`} data-testid="guide-back">Back</Link>
      {next && <Link href={next} className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`} data-testid="guide-next">Next</Link>}
    </nav>
  );
}

/** Saves where he is, unless it is already saved. */
function useSaveProgress() {
  const { progress, setProgress } = useGuide();
  return (change: GuideProgress) => {
    const next = { ...progress, ...change };
    if (JSON.stringify(next) !== JSON.stringify(progress)) setProgress(next);
  };
}

function ModulePage({
  entry,
  route,
  page,
  here,
  from,
  via,
  at,
}: {
  entry: GuideEntry;
  /** Set when the module is open as a page of this route. */
  route: string | null;
  page: RoutePage | null;
  here: string;
  from: string | null;
  via: string | null;
  at: string | null;
}) {
  const { guide, entries, progress } = useGuide();
  const save = useSaveProgress();
  const id = entry.block.module.id;
  const kind = route ? "route" : "module";
  const saveStep = (step: string | undefined) =>
    save({ ...(route ? { route, place: id } : {}), last: { kind, module: id, ...(step ? { step } : {}) } });

  // Opening the page counts as being here. The step stays the same if this was
  // already the last page.
  useEffect(() => {
    const { last } = progress;
    const same = last?.kind === kind && last.module === id ? last.step : undefined;
    const step = at ?? same;
    const shown = page?.steps ?? entry.block.module.steps.map((s) => s.id);
    saveStep(step && shown.includes(step) ? step : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here, at]);

  const { back, next } = route
    ? routeNeighbors(routePages(guide, entries, route), route, id)
    : moduleNeighbors(guide, id, from, via);
  return (
    <div className="space-y-8">
      {entry.section.unlocked ? (
        <GuideModule
          block={entry.block}
          title={entry.section.title}
          only={page?.steps ?? null}
          showFinish={!(route && guide.options.hideFinish[route]?.includes(id))}
          here={here}
          at={at}
          onWork={saveStep}
        />
      ) : (
        <SectionRenderer section={entry.section} />
      )}
      <BackNext back={back} next={next} />
    </div>
  );
}

/** A step that is kept out of its module and opened from the card. */
function StepPage({ entry, step, here, from }: { entry: GuideEntry; step: string; here: string; from: string | null }) {
  const save = useSaveProgress();
  useEffect(() => {
    save({ last: { kind: "step", step } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  return (
    <div className="space-y-8">
      <GuideStep standalone step={entry.block.module.steps.find((s) => s.id === step)!} block={entry.block} here={here} onWork={() => {}} />
      <BackNext back={from ?? cardPath()} />
    </div>
  );
}

function CardPage({ here, from }: { here: string; from: string | null }) {
  const { guide } = useGuide();
  const save = useSaveProgress();
  const onWork = () => save({ last: { kind: "card" } });
  return (
    <div className="space-y-8">
      <h1 tabIndex={-1} className={pageTitle}>{guide.card.title}</h1>
      <div onChangeCapture={onWork} onClickCapture={onWork}><GuideCard here={here} /></div>
      {from && <BackNext back={from} />}
    </div>
  );
}

/**
 * Scrolls to a step and keeps it in place while the images above it load.
 * Any scrolling or typing of his own ends that.
 */
function holdStepInView(step: string): (() => void) | undefined {
  const element = document.getElementById(stepElementId(step));
  if (!element) return undefined;
  const place = () => element.scrollIntoView();
  place();
  element.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  const observer = new ResizeObserver(place);
  observer.observe(document.body);
  const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    events.forEach((name) => window.removeEventListener(name, stop));
  };
  const timer = setTimeout(stop, 4000);
  events.forEach((name) => window.addEventListener(name, stop, { passive: true }));
  return stop;
}

/** Every guide page except Home. The address holds the open page. */
export function GuideWorkshop({ settings }: { settings?: CohortSettings }) {
  const { guide, entries, progress } = useGuide();
  const search = useSearch();
  const container = useRef<HTMLDivElement>(null);

  const params = new URLSearchParams(search);
  const view = params.get("view");
  const at = params.get("at");
  const from = safeFrom(params.get("from"));
  const here = withAt(`/workshop?${search}`, null);

  const pages = params.has("route") ? routePages(guide, entries, params.get("route")!) : [];
  const page = pages.find((p) => p.module === params.get("module")) ?? (params.has("module") ? null : pages[0]) ?? null;
  const route = page ? params.get("route") : null;
  const moduleId = page?.module ?? params.get("module");
  const entry = entries.find((e) => e.block.module.id === moduleId);
  const step = params.get("step");
  const stepEntry = entries.find((e) => e.block.module.steps.some((s) => s.id === step));

  useEffect(() => {
    if (at && (moduleId || step)) {
      const stop = holdStepInView(at);
      if (stop) return stop;
    }
    if (!(at && view === "contents")) window.scrollTo(0, 0);
    container.current?.querySelector("h1")?.focus({ preventScroll: true });
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const resume = resumePath(progress);
  // The address does not change when Resume leads to the page he is on.
  const onResume = () => {
    const step = new URLSearchParams(resume?.split("?")[1]).get("at");
    if (resume === `/workshop?${search}` && step) holdStepInView(step);
  };

  return (
    <GuideShell settings={settings} resume={resume} onResume={onResume}>
      <div ref={container}>
        {view === "reference" ? (
          <div className="space-y-6">
            <h1 tabIndex={-1} className={pageTitle}>Reference</h1>
            <ReferenceList guide={guide} />
          </div>
        ) : view === "card" ? (
          <CardPage here={here} from={from} />
        ) : step && stepEntry ? (
          <StepPage key={step} entry={stepEntry} step={step} here={here} from={from} />
        ) : entry ? (
          <ModulePage
            key={`${route}/${moduleId}`}
            entry={entry}
            route={route}
            page={page}
            here={here}
            from={from}
            via={params.get("via")}
            at={at}
          />
        ) : (
          <Contents guide={guide} entries={entries} at={at} here={`/workshop?${search}`} />
        )}
      </div>
    </GuideShell>
  );
}
