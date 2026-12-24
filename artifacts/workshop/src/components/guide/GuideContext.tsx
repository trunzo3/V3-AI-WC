import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { GuideAnswers, GuideEntry, GuideField, GuideSetting } from "@/lib/guide";
import { parseProgress, type GuideProgress } from "@/lib/guide-routes";
import type { GuideStore, SaveStatus } from "@/lib/guide-store";

/** Notes that belong to the guide as a whole rather than to one module. */
const SHARED_SECTION = "guide";
const PROGRESS_KEY = "progress";
const cardKey = (line: string) => `card.${line}`;
const draftKey = (key: string, choice: string) => `${key}.${choice}`;

interface GuideContextValue {
  guide: GuideSetting;
  entries: GuideEntry[];
  answers: GuideAnswers;
  /** Authored question for each answer key. */
  labels: ReadonlyMap<string, string>;
  field: (key: string) => GuideField | undefined;
  setAnswer: (key: string, value: string) => void;
  flushAnswer: (key: string) => void;
  answerStatus: (key: string) => SaveStatus;
  /** Edited card lines only. An empty string is a line he cleared. */
  cardEdits: GuideAnswers;
  /** Null returns the line to the saved answers. */
  setCardEdit: (line: string, value: string | null) => void;
  flushCardEdit: (line: string) => void;
  cardStatus: (line: string) => SaveStatus;
  progress: GuideProgress;
  setProgress: (progress: GuideProgress) => void;
}

const GuideContext = createContext<GuideContextValue | null>(null);

export function useGuide(): GuideContextValue {
  const value = useContext(GuideContext);
  if (!value) throw new Error("useGuide needs a GuideProvider.");
  return value;
}

export function GuideProvider({
  guide,
  entries,
  store,
  children,
}: {
  guide: GuideSetting;
  entries: GuideEntry[];
  store: GuideStore;
  children: ReactNode;
}) {
  const version = useSyncExternalStore(store.subscribe, store.getVersion);

  const value = useMemo((): GuideContextValue => {
    const fields = new Map(
      entries.flatMap(({ section, block }) =>
        block.module.steps.flatMap((step) =>
          (step.fields ?? []).map((field) => [field.key, { field, sectionId: section.id }] as const),
        ),
      ),
    );
    const drafts = { ...guide.options.drafts };
    for (const [key, { field }] of fields) {
      if (field.draftOn) drafts[key] = field.draftOn;
    }
    const read = (key: string) => {
      const found = fields.get(key);
      return found ? store.get(found.sectionId, key) : "";
    };
    /** Where an answer is stored now. A field with drafts has one place per choice. */
    const place = (key: string): [string, string] | null => {
      const found = fields.get(key);
      if (!found) return null;
      const choice = drafts[key] ? read(drafts[key]) : "";
      return [found.sectionId, choice ? draftKey(key, choice) : key];
    };

    const answers: GuideAnswers = {};
    for (const key of fields.keys()) answers[key] = store.get(...place(key)!);

    const cardEdits: GuideAnswers = {};
    for (const { id } of guide.card.lines) {
      const saved = store.get(SHARED_SECTION, cardKey(id));
      if (saved) cardEdits[id] = (JSON.parse(saved) as { text: string }).text;
    }

    return {
      guide,
      entries,
      answers,
      labels: new Map([...fields].map(([key, { field }]) => [key, field.label])),
      field: (key) => fields.get(key)?.field,
      setAnswer: (key, next) => {
        const target = place(key);
        if (!target) return;
        // Text typed before the first choice becomes that choice's draft.
        if (next && !read(key)) {
          for (const [draft, on] of Object.entries(drafts)) {
            const typed = on === key ? read(draft) : "";
            const section = fields.get(draft)?.sectionId;
            if (!typed || !section || store.get(section, draftKey(draft, next))) continue;
            store.set(section, draftKey(draft, next), typed);
            store.set(section, draft, "");
          }
        }
        store.set(...target, next);
      },
      flushAnswer: (key) => {
        const target = place(key);
        if (target) store.flush(...target);
      },
      answerStatus: (key) => {
        const target = place(key);
        return target ? store.status(...target) : undefined;
      },
      cardEdits,
      setCardEdit: (line, text) =>
        store.set(SHARED_SECTION, cardKey(line), text === null ? "" : JSON.stringify({ text })),
      flushCardEdit: (line) => store.flush(SHARED_SECTION, cardKey(line)),
      cardStatus: (line) => store.status(SHARED_SECTION, cardKey(line)),
      progress: parseProgress(store.get(SHARED_SECTION, PROGRESS_KEY)),
      setProgress: (progress) => store.set(SHARED_SECTION, PROGRESS_KEY, JSON.stringify(progress)),
    };
    // The store's contents change with its version.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide, entries, store, version]);

  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}
