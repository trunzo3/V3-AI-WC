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
  card: {
    title: string;
    lines: GuideCardLine[];
    /** Copy the card, then edit the notes behind it. */
    buttons: [string, string];
    copyEmpty: string;
    /** Labels for `options.cardLinks`, in the same order. */
    after: string[];
  };
  prepContext: { fields: Record<string, string>; empty: string };
  options: GuideOptions;
}

export interface GuideCardLine {
  id: string;
  label: string;
  /** One of these three names the fields that can fill the line. */
  from?: string[];
  firstOf?: string[];
  nextDifferentFrom?: string[];
}

/** How the guide's own field names take part in the shared rules. */
export interface GuideOptions {
  /** Field -> choice field. The field keeps a separate draft per choice. */
  drafts: Record<string, string>;
  /** Shows a prompt's authored `blank` text only for the `full` choices. */
  blankHelpers: Array<{ field: string; on: string; full: string[]; otherwise: string }>;
  /** Destinations whose copy button says "Copy instructions". */
  instructionDestinations: string[];
  /** Notes that are questions. A repeated question is used once. */
  questionKeys: string[];
  unsourcedFact: { fact: string; source: string; label: string };
  unsourcedLine: { line: string; sourceLine: string; label: string };
  cardNotes: string[];
  cardLinks: Array<{ module?: string; step?: string }>;
  /** Route -> modules whose finish text is left out on that route. */
  hideFinish: Record<string, string[]>;
}

/** Answer key -> value. A missing key and a blank value mean the same. */
export type GuideAnswers = Record<string, string>;
/** The current choice must equal the value, or one of the values. */
export type GuideCondition = Record<string, string | string[]>;

export interface GuidePrompt {
  label: string;
  text: string;
  destination: string;
  afterFields?: boolean;
  /** Copied instead, with the answers already given, when one is missing. */
  missingText?: string;
  /** Shown instead of the copy box while its answer is blank. */
  blank?: string;
}

export interface GuideField {
  draftOn?: string;
  key: string;
  label: string;
  hint?: string;
  type?: string;
  options?: string[];
  labelWhen?: { on: string; cases: Record<string, string> };
}

export interface GuideShot {
  id: string;
  wide: string;
  detail: string;
  alt: string;
  note?: string | null;
  showIf?: GuideCondition;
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
  /** Answers to repeat above the first copy box or field. */
  echo?: string[];
  showIf?: GuideCondition;
  widget?: string;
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

let parsed: { text: string; guide: GuideSetting } | null = null;

/** Null when the cohort has no guide. The server only stores valid JSON. */
export function parseGuide(settings: CohortSettings | undefined): GuideSetting | null {
  const text = settings?.guide;
  if (!text) return null;
  if (parsed?.text !== text) parsed = { text, guide: JSON.parse(text) as GuideSetting };
  return parsed.guide;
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
