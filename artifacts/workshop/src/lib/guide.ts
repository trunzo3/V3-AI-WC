import type { CohortSettings, Section } from "@workspace/api-client-react";

/** Contents of `settings.guide`. All wording comes from the cohort. */
export interface GuideSetting {
  title: string;
  home: {
    title: string;
    intro: string;
    directions: string;
    buttons: Array<{ label: string; route: string }>;
    quickNote?: string;
    privacyCopy?: string;
  };
  /** Each route is a list of module ids, or of step ids for a shorter route. */
  routes: Record<string, string[]>;
  references: Array<{ name: string; fileId: number }>;
}

export interface GuidePrompt {
  label: string;
  text: string;
  destination: string;
  afterFields?: boolean;
}

export interface GuideField {
  key: string;
  label: string;
  hint?: string;
  type?: string;
  options?: string[];
}

export interface GuideShot {
  id: string;
  wide: string;
  detail: string;
  alt: string;
  note?: string | null;
}

export interface GuideLink {
  label: string;
  url: string;
}

export interface GuideStepData {
  id: string;
  title: string;
  where?: string | null;
  copy: string;
  prompts?: GuidePrompt[];
  fields?: GuideField[];
  shots?: GuideShot[];
  links?: GuideLink[];
  check?: string | null;
  checkReveal?: string | null;
  fallback?: string | null;
  reveal?: string | null;
  timing?: string;
}

export interface GuideModuleData {
  id: string;
  title: string;
  track: string;
  intro: string;
  finish: string;
  pages: string;
  steps: GuideStepData[];
}

export interface GuidePlacement {
  step: string;
  shot: string;
  spot: "after" | "above" | "below" | "link" | "fallback";
  text?: string;
  panel?: string;
}

export interface GuideBlock {
  type: "guide";
  module: GuideModuleData;
  files: Record<string, number>;
  placements: GuidePlacement[];
  shotTitles: Record<string, string>;
  options: { standaloneSteps?: string[]; fallbackAfterCopy?: string[] };
}

export interface GuideEntry {
  section: Section;
  block: GuideBlock;
}

/** Null when the cohort has no guide. The server only stores valid JSON. */
export function parseGuide(settings: CohortSettings | undefined): GuideSetting | null {
  return settings?.guide ? (JSON.parse(settings.guide) as GuideSetting) : null;
}

export function guideEntries(sections: Section[]): GuideEntry[] {
  return sections.flatMap((section) => {
    const block = section.generic?.contentBlocks?.find((b) => b.type === "guide");
    return block ? [{ section, block: block as unknown as GuideBlock }] : [];
  });
}

export function fileUrl(fileId: number): string {
  return `${import.meta.env.BASE_URL}api/files/${fileId}/download`;
}

export const CONTENTS_PATH = "/workshop?view=contents";
export const REFERENCE_PATH = "/workshop?view=reference";

export function modulePath(id: string): string {
  return `/workshop?module=${encodeURIComponent(id)}`;
}

/** Contents, scrolled to the group that holds this module. */
export function contentsAtPath(id: string): string {
  return `${CONTENTS_PATH}&at=${encodeURIComponent(id)}`;
}

/** Where a home button leads. */
export function routeStartPath(guide: GuideSetting, route: string): string {
  const first = guide.routes[route]?.[0];
  if (route === "optional" && first) return contentsAtPath(first);
  const moduleIds = new Set([...(guide.routes.full ?? []), ...(guide.routes.optional ?? [])]);
  if (first && moduleIds.has(first)) return modulePath(first);
  return guide.routes.full?.[0] ? modulePath(guide.routes.full[0]) : CONTENTS_PATH;
}

/** Back and Next follow the module's own route and end at Home or Contents. */
export function neighborPaths(guide: GuideSetting, moduleId: string): { back: string; next: string } {
  const full = guide.routes.full ?? [];
  const inFull = full.includes(moduleId);
  const route = inFull ? full : (guide.routes.optional ?? []);
  const index = route.indexOf(moduleId);
  const back = route[index - 1];
  const next = index >= 0 ? route[index + 1] : undefined;
  return {
    back: back ? modulePath(back) : inFull ? "/home" : CONTENTS_PATH,
    next: next ? modulePath(next) : CONTENTS_PATH,
  };
}

export type CopySegment = { text: string; shots: string[] };

/**
 * Splits a step's instruction after each sentence that has a screenshot. The
 * import guarantees that each ending occurs exactly once.
 */
export function splitInstruction(copy: string, placements: GuidePlacement[]): CopySegment[] {
  const byEnd = new Map<number, string[]>();
  for (const p of placements) {
    if (p.spot !== "after" || p.panel || !p.text) continue;
    const at = copy.indexOf(p.text);
    const end = at < 0 ? copy.length : at + p.text.length;
    byEnd.set(end, [...(byEnd.get(end) ?? []), p.shot]);
  }
  const segments: CopySegment[] = [];
  let start = 0;
  for (const end of [...byEnd.keys()].sort((a, b) => a - b)) {
    segments.push({ text: copy.slice(start, end).trim(), shots: byEnd.get(end)! });
    start = end;
  }
  const rest = copy.slice(start).trim();
  if (rest) segments.push({ text: rest, shots: [] });
  return segments;
}
