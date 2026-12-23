import { useEffect } from "react";
import { useLocation } from "wouter";
import {
  useListSections,
  useGetAppSettings,
  useParticipantLogout,
  useGetCurrentParticipant,
} from "@workspace/api-client-react";
import { getSession, clearSession, markSessionGuide } from "@/lib/auth";
import { CohortLogos } from "@/components/workshop/CohortLogos";
import { talkCards } from "@/lib/cohort-branding";
import { GuideGate, GuidePending } from "@/components/guide/GuideGate";
import { GuideHome } from "@/components/guide/GuideHome";
import { parseGuide } from "@/lib/guide";
import { guideStore } from "@/lib/guide-store";

export default function Home() {
  const [, setLocation] = useLocation();
  const session = getSession();

  const { data: sectionsResp } = useListSections();
  const sections = sectionsResp?.sections ?? [];
  const { data: settings } = useGetAppSettings();
  const { data: meResp } = useGetCurrentParticipant();
  const cohortName = meResp?.cohort?.name?.trim() || "";
  const homeMessage = (meResp?.cohort?.homeMessage ?? "").trim();
  const facilitatorMessage = (meResp?.cohort?.facilitatorMessage ?? "").trim();
  const showSelfAssessment = meResp?.cohort?.showSelfAssessment ?? false;
  const showContactCards = meResp?.cohort?.showContactCards ?? false;
  const logoutMutation = useParticipantLogout();

  useEffect(() => {
    if (!session) setLocation("/");
  }, [session, setLocation]);

  const guide = parseGuide(meResp?.cohort?.settings);
  const loaded = meResp !== undefined;
  useEffect(() => {
    if (loaded) markSessionGuide(guide !== null);
  }, [loaded, guide]);

  if (!session) return null;

  const talkUrl = (settings as Record<string, string> | undefined)?.["talk_with_anthony_url"] || "https://talkwithanthony.com";
  const cards = talkCards(meResp?.cohort?.settings, talkUrl);


  const handleLogout = () => {
    // Match the sidebar behaviour: hard-reload to "/" after the API call so
    // the React Query cache (esp. the cached `useGetCurrentParticipant`
    // payload) is fully discarded. SPA navigation kept the cached `me` data
    // alive, which the login page then used to auto-redirect back to /home,
    // forcing the user to click "Log out" twice.
    logoutMutation.mutate(undefined as any, {
      onSettled: () => {
        clearSession();
        window.location.href = import.meta.env.BASE_URL || "/";
      },
    });
  };

  if (meResp && guide) {
    return (
      <GuideGate guide={guide} me={meResp}>
        <GuideHome
          settings={meResp.cohort?.settings}
          onLogout={() => void guideStore(meResp.participant.id).flushAll().then(handleLogout)}
        />
      </GuideGate>
    );
  }
  // Only a session already known to use the guide waits for its cohort.
  if (!meResp && session.guide) return <GuidePending />;

  const greeting = session.name ? `Welcome back, ${session.name}.` : "Welcome back.";

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="bg-primary text-white px-6 py-3 flex items-center justify-between border-b border-primary/20">
        <div className="min-w-0 flex-1 max-w-lg mr-3 cursor-pointer" onClick={() => setLocation("/home")}>
          <CohortLogos settings={meResp?.cohort?.settings} dark />
        </div>
        <div
          className="text-xs uppercase tracking-widest text-white/60"
          data-testid="home-cohort-name"
        >
          {cohortName}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-12 space-y-10">
        <div className="text-center pb-2">
          <h1 className="text-4xl font-serif font-bold text-primary mb-2">{greeting}</h1>
          {homeMessage === "<p>This is your home base between sessions. Begin by getting your bearings, then enter the workshop when you're ready.</p>" ? (
            <p className="text-muted-foreground text-base max-w-xl mx-auto" data-testid="home-message">
              This is your home base between sessions. Begin by getting your bearings, then enter the workshop when you're ready.
            </p>
          ) : homeMessage ? (
            <div
              className="prose prose-slate max-w-xl mx-auto text-muted-foreground text-base"
              data-testid="home-message"
              // Cohort home message is admin-authored via the Tiptap editor
              // (StarterKit + Link + Underline nodes only — no script/iframe
              // vectors).
              dangerouslySetInnerHTML={{ __html: homeMessage }}
            />
          ) : null}
        </div>

        {facilitatorMessage && (
          <div
            className="bg-white border border-border rounded-xl shadow-sm"
            style={{
              borderLeft: "4px solid #C8963E",
              padding: "28px",
              borderRadius: "12px",
            }}
            data-testid="facilitator-message-card"
          >
            {meResp?.cohort?.settings?.facilitatorMessageHeading?.trim() && <div
              className="text-accent uppercase mb-3"
              style={{
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "1.5px",
              }}
            >
              {meResp.cohort.settings.facilitatorMessageHeading.trim()}
            </div>}
            <div
              className="prose prose-slate max-w-none text-foreground"
              data-testid="facilitator-message-content"
              // Server-side sanitized via sanitizeRichHtml on admin write
              // (StarterKit + Link + Underline allowlist).
              dangerouslySetInnerHTML={{ __html: facilitatorMessage }}
            />
          </div>
        )}

        {(showSelfAssessment || (showContactCards && cards.length > 0)) && (
        <div className={`grid grid-cols-1 ${(Number(showSelfAssessment) + (showContactCards ? cards.length : 0)) === 3 ? "md:grid-cols-3" : "md:grid-cols-2"} gap-4`}>
          {showSelfAssessment && <button
            onClick={() => setLocation("/levels")}
            className="bg-card border border-border rounded-xl p-6 text-left hover:border-accent hover:shadow-md transition-all group"
            data-testid="button-levels"
          >
            <div className="text-xs font-bold tracking-widest uppercase text-accent mb-2">Self-Assessment</div>
            <h3 className="font-serif font-bold text-primary text-xl mb-1">Where Are You on the Path?</h3>
            <p className="text-sm text-muted-foreground">Find your level on the journey from Question Asker to Architect.</p>
          </button>}

          {showContactCards && cards.map((card, index) => <a
            key={index}
            href={card.link}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-card border border-border rounded-xl p-6 text-left hover:border-accent hover:shadow-md transition-all"
            data-testid={index === 0 ? "link-talk-anthony" : "link-talk-second"}
          >
            {card.label && <div className="text-xs font-bold tracking-widest uppercase text-accent mb-2">{card.label}</div>}
            <h3 className="font-serif font-bold text-primary text-xl mb-1">{card.title}</h3>
            {card.description && <p className="text-sm text-muted-foreground">{card.description}</p>}
          </a>)}
        </div>
        )}

        <div className="flex justify-center pt-4">
          <button
            onClick={() => setLocation("/workshop")}
            className="px-10 py-4 bg-primary text-white font-bold rounded-lg hover:bg-primary/90 transition-colors shadow-md text-lg"
            data-testid="button-enter-workshop"
          >
            Enter the Workshop →
          </button>
        </div>


        <div className="flex justify-center pt-2">
          <button
            onClick={handleLogout}
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/50 rounded-md transition-colors"
            data-testid="button-logout"
          >
            Log out
          </button>
        </div>
      </main>
    </div>
  );
}
