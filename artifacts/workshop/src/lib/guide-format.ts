import type {
  GuideAnswers,
  GuideCondition,
  GuideField,
  GuidePrompt,
  GuideSetting,
} from "./guide";

// Every answer is plain text. Templates are filled in one pass, so braces or
// dollar signs typed by the learner are never read as part of a template.

export const clean = (value: string | undefined): string => (value ?? "").trim();

/** Two questions are the same if they differ only in case, spacing or end punctuation. */
const identity = (text: string) => clean(text).toLowerCase().replace(/[\s?.!]+$/u, "");

export function isVisible(condition: GuideCondition | undefined, answers: GuideAnswers): boolean {
  return Object.entries(condition ?? {}).every(([key, wanted]) =>
    ([] as string[]).concat(wanted).includes(answers[key] ?? ""),
  );
}

/** The question in its current wording. */
export function questionFor(field: GuideField, answers: GuideAnswers): string {
  const { labelWhen } = field;
  return (labelWhen && labelWhen.cases[answers[labelWhen.on] ?? ""]) || field.label;
}

/** The learner's notes as labeled lines. */
export function prepContext(guide: GuideSetting, answers: GuideAnswers): string {
  const { questionKeys, unsourcedFact } = guide.options;
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const [key, label] of Object.entries(guide.prepContext.fields)) {
    const value = clean(answers[key]);
    if (!value) continue;
    if (questionKeys.includes(key)) {
      if (seen.has(identity(value))) continue;
      seen.add(identity(value));
    }
    const unsourced = key === unsourcedFact.fact && !clean(answers[unsourcedFact.source]);
    lines.push(`${unsourced ? unsourcedFact.label : label}: ${value}`);
  }
  return lines.join("\n") || guide.prepContext.empty;
}

/**
 * What a copy box shows and copies. With `helper` there is nothing to copy
 * yet. `labels` gives the authored question for each answer key.
 */
export function promptForCopy(
  guide: GuideSetting,
  labels: ReadonlyMap<string, string>,
  prompt: GuidePrompt,
  answers: GuideAnswers,
): { text: string } | { helper: string } {
  const token = /\{\{([a-zA-Z][a-zA-Z0-9]*)\}\}(\.?)/g;
  const keys = [...new Set(Array.from(prompt.text.matchAll(token), (m) => m[1]!))];
  const value = (key: string) => (key === "prepContext" ? prepContext(guide, answers) : clean(answers[key]));

  if (keys.every((key) => value(key))) {
    return {
      text: prompt.text.replace(token, (_, key: string, period: string) => {
        const answer = value(key);
        return answer + (/[.?!]$/.test(answer) ? "" : period);
      }),
    };
  }
  if (prompt.blank) {
    const rule = guide.options.blankHelpers.find((r) => keys.includes(r.field));
    return { helper: !rule || rule.full.includes(answers[rule.on] ?? "") ? prompt.blank : rule.otherwise };
  }
  if (!prompt.missingText) throw new Error(`"${prompt.label}" has no text for a missing answer.`);
  const given = keys.filter((key) => value(key)).map((key) => `${labels.get(key) ?? key}\n${value(key)}`);
  return {
    text:
      prompt.missingText +
      (given.length > 0
        ? `\n\nAnswers I already gave; use these and ask only for what’s missing:\n${given.join("\n\n")}`
        : ""),
  };
}

export interface CardLine {
  id: string;
  label: string;
  /** As typed. */
  value: string;
  edited: boolean;
  /** The same question as an earlier line: shown, but not copied. */
  repeated: boolean;
}

/** The card as shown, and its copied text. `edits` holds only edited lines. */
export function meetingCard(
  guide: GuideSetting,
  answers: GuideAnswers,
  edits: GuideAnswers,
): { lines: CardLine[]; text: string } {
  const asked = new Set<string>();
  const lines = guide.card.lines.map((def): CardLine => {
    const keys = def.from ?? def.firstOf ?? def.nextDifferentFrom ?? [];
    const saved = keys
      .map((key) => clean(answers[key]))
      .find((text) => text && !(def.nextDifferentFrom && asked.has(identity(text))));
    const edited = Object.hasOwn(edits, def.id);
    const value = edited ? edits[def.id]! : (saved ?? "");
    let repeated = false;
    if (!def.from && clean(value)) {
      repeated = asked.has(identity(value));
      asked.add(identity(value));
    }
    return { id: def.id, label: def.label, value, edited, repeated };
  });
  const { line, sourceLine, label } = guide.options.unsourcedLine;
  if (!clean(lines.find((l) => l.id === sourceLine)?.value)) {
    for (const l of lines) if (l.id === line) l.label = label;
  }
  return {
    lines,
    text: lines
      .filter((l) => clean(l.value) && !l.repeated)
      .map((l) => `${l.label}: ${clean(l.value)}`)
      .join("\n"),
  };
}
