import { SectionSaves, type Save } from "@/hooks/use-section-saves";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { useRef, useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  useListSections,
  getListSectionsQueryKey,
  useGetCurrentParticipant,
} from "@workspace/api-client-react";
import { Sidebar } from "@/components/workshop/Sidebar";
import { TopNav } from "@/components/workshop/TopNav";
import { SectionRenderer } from "@/components/workshop/SectionRenderer";
import { GuideGate, GuidePending } from "@/components/guide/GuideGate";
import { GuideWorkshop } from "@/components/guide/GuideWorkshop";
import { getSession, markSessionGuide } from "@/lib/auth";
import { parseGuide } from "@/lib/guide";

const ACTIVE_KEY_PREFIX = "workshop-active-section-";

export default function Workshop() {
  const [, setLocation] = useLocation();
  const session = getSession();
  const activeKey = `${ACTIVE_KEY_PREFIX}${session?.participantId ?? "anon"}`;

  useEffect(() => {
    if (!session) setLocation("/");
  }, [session, setLocation]);

  const { data: meResp } = useGetCurrentParticipant();
  const guide = parseGuide(meResp?.cohort?.settings);
  const loaded = meResp !== undefined;
  // Until the cohort arrives, the session's mark decides. No mark: no guide.
  const hasGuide = loaded ? guide !== null : session?.guide === true;
  useEffect(() => {
    if (loaded) markSessionGuide(guide !== null);
  }, [loaded, guide]);

  const { data: sectionsResp, isLoading } = useListSections({
    query: {
      queryKey: getListSectionsQueryKey(),
      // A guide's sections are all open from the start, so there is nothing
      // to poll for.
      refetchInterval: hasGuide ? false : 4000,
    },
  });
  const sections = sectionsResp?.sections ?? [];

  const [activeSectionId, setActiveSectionId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(activeKey);
    } catch {
      return null;
    }
  });

  // Default to first unlocked section once sections load.
  useEffect(() => {
    if (hasGuide || sections.some((s) => s.id === activeSectionId)) return;
    if (sections.length === 0) return;
    const firstUnlocked = sections.find((s) => s.unlocked);
    const target = firstUnlocked?.id ?? sections[0]?.id ?? null;
    if (target) setActiveSectionId(target);
  }, [sections, activeSectionId, hasGuide]);

  // Persist active section per participant.
  useEffect(() => {
    if (!activeSectionId) return;
    try {
      localStorage.setItem(activeKey, activeSectionId);
    } catch {}
  }, [activeSectionId, activeKey]);

  const activeSection = sections.find((s) => s.id === activeSectionId) ?? null;

  const [saves] = useState(() => new Set<Save>());
  const [moving, setMoving] = useState(false);
  const [revealId, setRevealId] = useState<string>();
  const main = useRef<HTMLElement>(null);
  const { toast } = useToast();
  const paced = meResp?.cohort?.settings?.showBackNext === true;
  const accessible = (meResp?.cohort?.groups ?? []).flatMap((group) =>
    sections
      .filter((s) => s.groupId === group.id && s.unlocked)
      .sort((a, b) => a.sortOrder - b.sortOrder),
  );
  const index = accessible.findIndex((s) => s.id === activeSectionId);
  const go = async (id: string) => {
    if (moving) return;
    if (paced) {
      setMoving(true);
      const ok = (
        await Promise.all([...saves].map((save) => save().catch(() => false)))
      ).every(Boolean);
      setMoving(false);
      if (!ok) {
        toast({ title: "Save failed", variant: "destructive" });
        return;
      }
      setRevealId(id);
    }
    setActiveSectionId(id);
    if (paced || window.matchMedia("(max-width:767px)").matches)
      main.current?.scrollTo(0, 0);
  };
  const sidebar = {
    sections,
    activeSectionId,
    revealId,
    onSelectSection: go,
    onNavigateHome: () => setLocation("/home"),
  };
  if (!session) return null;
  if (meResp && guide) {
    return (
      <GuideGate guide={guide} me={meResp}>
        <GuideWorkshop settings={meResp.cohort?.settings} />
      </GuideGate>
    );
  }
  if (hasGuide) return <GuidePending />;

  return (
    <div className="flex flex-col h-[100dvh] bg-background">
      <TopNav sidebar={sidebar} />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar {...sidebar} />
        <main ref={main} className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {isLoading && !activeSection && (
              <div className="text-center text-muted-foreground py-20">
                Loading workshop...
              </div>
            )}
            {!isLoading && sections.length === 0 && (
              <div className="text-center text-muted-foreground py-20">
                No sections available yet. Please check back when the
                facilitator publishes content.
              </div>
            )}
            <SectionSaves.Provider value={saves}>
              <div inert={moving} className="contents">
                {activeSection && (
                  <SectionRenderer
                    key={activeSection.id}
                    section={activeSection}
                  />
                )}
              </div>
            </SectionSaves.Provider>
            {paced && index >= 0 && accessible.length > 1 && (
              <nav aria-label="Section navigation" className="flex gap-3 mt-8">
                {index > 0 && (
                  <Button
                    variant="outline"
                    disabled={moving}
                    onClick={() => go(accessible[index - 1].id)}
                  >
                    Back
                  </Button>
                )}
                {index < accessible.length - 1 && (
                  <Button
                    className="ml-auto"
                    disabled={moving}
                    onClick={() => go(accessible[index + 1].id)}
                  >
                    Next
                  </Button>
                )}
              </nav>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
