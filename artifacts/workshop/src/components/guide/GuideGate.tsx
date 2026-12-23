import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  useGetCurrentParticipant,
  useListSections,
  getListSectionsQueryKey,
  type MeResponse,
} from "@workspace/api-client-react";
import { guideEntries, type GuideSetting } from "@/lib/guide";
import { guideStore } from "@/lib/guide-store";
import { GuideProvider } from "./GuideContext";
import { GuideShell } from "./GuideShell";
import { guideFocusRing } from "./GuideFields";

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="space-y-4" role="alert" data-testid="guide-load-error">
      <p className="text-lg">Couldn’t load the workshop.</p>
      <button type="button" onClick={onRetry} className={`min-h-[48px] rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90 ${guideFocusRing}`}>
        Try again
      </button>
    </div>
  );
}

/** Shown to a guide session until its cohort arrives. */
export function GuidePending() {
  const { isError, isFetching, refetch } = useGetCurrentParticipant();
  return (
    <GuideShell>
      {isError && !isFetching ? <LoadError onRetry={() => void refetch()} /> : <p>Loading…</p>}
    </GuideShell>
  );
}

/** Loads the sections and the answers, then draws the page with them. */
export function GuideGate({ guide, me, children }: { guide: GuideSetting; me: MeResponse; children: ReactNode }) {
  const settings = me.cohort?.settings;
  const store = guideStore(me.participant.id);
  useSyncExternalStore(store.subscribe, store.getVersion);
  const sections = useListSections({ query: { queryKey: getListSectionsQueryKey() } });
  const entries = useMemo(() => guideEntries(sections.data?.sections ?? []), [sections.data]);

  if (!sections.data || store.state !== "ready") {
    const failed = (sections.isError && !sections.isFetching) || store.state === "error";
    const retry = () => {
      if (sections.isError) void sections.refetch();
      if (store.state === "error") void store.load();
    };
    return (
      <GuideShell settings={settings}>
        {failed ? <LoadError onRetry={retry} /> : <p>Loading…</p>}
      </GuideShell>
    );
  }
  return (
    <GuideProvider guide={guide} entries={entries} store={store}>
      {children}
    </GuideProvider>
  );
}
