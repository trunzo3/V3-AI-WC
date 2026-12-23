import { useEffect, useRef } from "react";
import { Link, useSearch } from "wouter";
import { FileText } from "lucide-react";
import type { CohortSettings, Section } from "@workspace/api-client-react";
import { SectionRenderer } from "@/components/workshop/SectionRenderer";
import { fileUrl, guideEntries, modulePath, neighborPaths, type GuideEntry, type GuideSetting } from "@/lib/guide";
import { GuideModule } from "./GuideModule";
import { GuideShell } from "./GuideShell";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function ReferenceList({ guide }: { guide: GuideSetting }) {
  return (
    <ul className="space-y-2">
      {guide.references.map((r) => (
        <li key={r.fileId}>
          <a href={fileUrl(r.fileId)} download className={`flex min-h-[56px] items-center gap-3 rounded-lg border bg-card px-4 py-3 font-medium text-primary hover:bg-secondary ${focusRing}`} data-testid={`guide-reference-${r.fileId}`}>
            <FileText className="h-5 w-5 shrink-0" aria-hidden />
            {r.name}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Contents({ guide, entries, at }: { guide: GuideSetting; entries: GuideEntry[]; at: string | null }) {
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
                <Link href={modulePath(entry.block.module.id)} className={`flex min-h-[56px] gap-4 px-4 py-3 hover:bg-secondary ${focusRing}`} data-testid={`guide-contents-${entry.block.module.id}`}>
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

function ModulePage({ guide, entry }: { guide: GuideSetting; entry: GuideEntry }) {
  const { back, next } = neighborPaths(guide, entry.block.module.id);
  const button = `flex min-h-[48px] min-w-[112px] items-center justify-center rounded-lg border border-primary px-6 text-lg font-semibold ${focusRing}`;
  return (
    <div className="space-y-8">
      {entry.section.unlocked ? (
        <GuideModule block={entry.block} title={entry.section.title} />
      ) : (
        <SectionRenderer section={entry.section} />
      )}
      <nav className="flex justify-between gap-4" aria-label="Back and Next">
        <Link href={back} className={`${button} bg-card text-primary hover:bg-secondary`} data-testid="guide-back">Back</Link>
        <Link href={next} className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`} data-testid="guide-next">Next</Link>
      </nav>
    </div>
  );
}

/** Contents, Reference and module pages. The address holds the open page. */
export function GuideWorkshop({
  guide,
  settings,
  sections,
  isLoading,
}: {
  guide: GuideSetting;
  settings?: CohortSettings;
  sections: Section[];
  isLoading: boolean;
}) {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const moduleId = params.get("module");
  const entries = guideEntries(sections);
  const entry = entries.find((e) => e.block.module.id === moduleId);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!new URLSearchParams(search).get("at")) window.scrollTo(0, 0);
    container.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [search, isLoading]);

  return (
    <GuideShell settings={settings}>
      <div ref={container}>
        {isLoading ? (
          <p>Loading…</p>
        ) : params.get("view") === "reference" ? (
          <div className="space-y-6">
            <h1 tabIndex={-1} className="font-serif text-3xl font-bold text-primary outline-none sm:text-4xl">Reference</h1>
            <ReferenceList guide={guide} />
          </div>
        ) : entry ? (
          <ModulePage key={entry.section.id} guide={guide} entry={entry} />
        ) : (
          <Contents guide={guide} entries={entries} at={params.get("at")} />
        )}
      </div>
    </GuideShell>
  );
}
