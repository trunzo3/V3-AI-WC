import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Lock, ChevronDown, ChevronRight, LogOut, ExternalLink } from "lucide-react";
import type { Section } from "@workspace/api-client-react";
import { useParticipantLogout, useListLlmTools, useGetCurrentParticipant } from "@workspace/api-client-react";
import { clearSession } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

export interface SidebarProps {
  mobile?:boolean;
  revealId?:string;
  sections: Section[];
  activeSectionId: string | null;
  onSelectSection: (id: string) => void;
  onNavigateHome?: () => void;
}

export function Sidebar({
  mobile,revealId,
  sections,
  activeSectionId,
  onSelectSection,
  onNavigateHome,
}: SidebarProps) {
  const logoutMutation = useParticipantLogout();
  const llmToolsQuery = useListLlmTools();
  const llmTools = (llmToolsQuery.data?.tools ?? []).filter(
    (t) => t.showInSidebar,
  );
  const { data: meResp } = useGetCurrentParticipant();
  const workbookEnabled = (meResp?.cohort as any)?.workbookEnabled ?? false;
  const { toast } = useToast();
  const [downloading, setDownloading] = useState(false);

  // The cohort's ordered groups (admin-managed, Cohorts → edit → Groups).
  // Only groups that contain at least one visible section are shown.
  const cohortGroups = meResp?.cohort?.groups ?? [];
  const groups = cohortGroups.filter((g) => sections.some((s) => s.groupId === g.id));

  // By default, groups containing at least one unlocked section start expanded;
  // groups with no unlocks start collapsed. Recomputed on every page load —
  // intentionally not persisted, so manual toggles from a previous session
  // are forgotten. Initialized once when section data first arrives (sections
  // load async), then left alone so it never fights manual toggles.
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const expandedInitialized = useRef(false);
  useEffect(() => {
    if (expandedInitialized.current || sections.length === 0 || !cohortGroups.length) return;
    expandedInitialized.current = true;
    const initial: Record<number, boolean> = {};
    for (const s of sections) {
      if (s.unlocked) initial[s.groupId] = true;
    }
    for (const group of cohortGroups) {
      if (group.startsExpanded != null) initial[group.id] = group.startsExpanded;
    }
    setExpanded(initial);
  }, [sections, cohortGroups]);

  const revealGroup=sections.find(s=>s.id===revealId)?.groupId;
  useEffect(()=>{if(revealGroup!=null && expandedInitialized.current)setExpanded(prev=>({...prev,[revealGroup]:true}))},[revealGroup,revealId,cohortGroups.length]);

  const toggleGroup = (groupId: number) =>
    setExpanded((prev) => ({ ...prev, [groupId]: !prev[groupId] }));

  const handleLogout = () => {
    logoutMutation.mutate(undefined as any, {
      onSettled: () => {
        clearSession();
        window.location.href = import.meta.env.BASE_URL || "/";
      },
    });
  };

  const handleDownloadWorkbook = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await fetch("/api/workbook/download", {
        credentials: "include",
      });
      if (!res.ok) {
        let message = "Could not generate your workbook.";
        try {
          const body = await res.json();
          if (body?.error) message = body.error;
        } catch {}
        throw new Error(message);
      }

      const disposition = res.headers.get("Content-Disposition") ?? "";
      let filename = "iqmeeteq-workbook.pdf";
      const match = /filename\*?=(?:UTF-\d+''|"?)([^";]+)"?/i.exec(disposition);
      if (match && match[1]) {
        try {
          filename = decodeURIComponent(match[1]);
        } catch {
          filename = match[1];
        }
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Defer revoke so the browser can finish the download.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast({
        title: "Download failed",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={mobile ? "flex flex-col bg-card" : "w-72 border-r bg-card h-full overflow-y-auto hidden md:flex flex-col flex-shrink-0"}>
      <div className="flex-1">
        <div className="px-2 pt-3 pb-2">
          <button
            onClick={onNavigateHome}
            className="w-full text-left px-3 py-2 rounded-md text-primary hover:bg-secondary transition-colors"
            style={{ fontSize: "14px", fontWeight: 500 }}
            data-testid="sidebar-home"
          >
            ← Home
          </button>
        </div>

        {llmTools.length > 0 && (
          <div className="px-3 pb-3 border-b border-border">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 mb-2 px-1">
              LLM Links
            </div>
            <div className="flex flex-wrap gap-1.5">
              {llmTools.map((tool) => (
                <a
                  key={tool.id}
                  href={tool.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-secondary hover:bg-accent/20 hover:text-primary text-xs text-foreground transition-colors"
                  data-testid={`sidebar-llm-tool-${tool.id}`}
                  title={tool.url}
                >
                  <span>{tool.displayLabel}</span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2">
          {groups.map((group) => {
            const items = sections
              .filter((s) => s.groupId === group.id)
              .sort((a, b) => a.sortOrder - b.sortOrder);
            const unlockedInLevel = items.filter((s) => s.unlocked).length;
            const isOpen = !!expanded[group.id];

            return (
              <div key={group.id} className="mb-2">
                <button
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-4 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-primary transition-colors"
                  data-testid={`sidebar-group-toggle-${group.id}`}
                >
                  <span className="flex items-center gap-2">
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    {group.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground/70">
                    {unlockedInLevel}/{items.length}
                  </span>
                </button>

                {isOpen && (
                  <div className="space-y-0.5 mt-1 mb-2">
                    {items.map((section) => {
                      const isActive = activeSectionId === section.id;
                      return (
                        <button
                          key={section.id}
                          onClick={() => onSelectSection(section.id)}
                          data-testid={`sidebar-item-${section.id}`}
                          className={cn(
                            "w-full flex items-start gap-2 pl-9 pr-3 py-2 text-sm transition-colors text-left",
                            isActive
                              ? "bg-primary/10 text-primary font-medium border-r-2 border-primary"
                              : "text-foreground hover:bg-secondary",
                            !section.unlocked && "opacity-60",
                          )}
                        >
                          {!section.unlocked ? (
                            <Lock className="mt-1 w-3 h-3 flex-shrink-0 text-muted-foreground" />
                          ) : section.hasNotes ? (
                            <span
                              className="mt-1.5 w-2 h-2 rounded-full bg-accent flex-shrink-0"
                              aria-label="Has notes"
                              data-testid={`sidebar-status-notes-${section.id}`}
                            />
                          ) : (
                            // Unlocked but no notes yet: thin gold outline
                            // circle so participants always see *something*
                            // next to an accessible section.
                            <span
                              className="mt-1.5 w-2 h-2 rounded-full border border-accent flex-shrink-0"
                              aria-label="Unlocked, no notes yet"
                              data-testid={`sidebar-status-unlocked-${section.id}`}
                            />
                          )}
                          <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{section.title}</span>
                        </button>
                      );
                    })}
                    {items.length === 0 && (
                      <div className="pl-9 pr-3 py-2 text-xs text-muted-foreground italic">
                        No sections yet.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {workbookEnabled && (
        <div className="border-t border-border px-2 pt-3 pb-2">
          <button
            type="button"
            onClick={handleDownloadWorkbook}
            disabled={downloading}
            data-testid="sidebar-download-workbook"
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 12px",
              borderRadius: "8px",
              backgroundColor: "rgba(200, 150, 62, 0.08)",
              border: "1px solid rgba(200, 150, 62, 0.2)",
              cursor: downloading ? "wait" : "pointer",
              opacity: downloading ? 0.7 : 1,
              fontSize: "13px",
              fontWeight: 500,
              color: "#1A2744",
              textAlign: "left",
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              style={{ flexShrink: 0 }}
            >
              <path
                d="M8 1v9M8 10L5 7M8 10l3-3"
                stroke="#C8963E"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M2 12v1.5a1 1 0 001 1h10a1 1 0 001-1V12"
                stroke="#C8963E"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{downloading ? "Preparing PDF…" : "Download Workbook"}</span>
          </button>
        </div>
      )}
      <div className="border-t border-border px-2 pt-3 pb-2">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          data-testid="sidebar-logout"
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );
}
