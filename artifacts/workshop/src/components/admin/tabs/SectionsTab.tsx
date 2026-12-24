import {duplicateLinks} from "../answer-names";
import { SectionUpload } from "../SectionUpload";
import {Fragment,useRef} from 'react';
import {AnswerText,VersionDialog,AnswerWarning} from '../EditorDialogs';
import {BlockPicker,blockName,summary} from '../BlockCatalog';
import {autoKey,editedKey} from '../answer-keys';
import {SectionPreview} from '../SectionPreview';
import { useEffect, useMemo, useState } from "react";
import { isAdminAuthError } from "@/lib/auth";
import {
  useAdminListCohortSections,
  useAdminBulkUpdateCohortSections,
  useAdminListGenericSections,
  useAdminCreateGenericSection,
  useAdminUpdateGenericSection,
  useAdminDeleteGenericSection,
  useAdminUnlockAllForCohort,
  useAdminListGenericSectionUsage,
  useGetSectionEditor,
  getGetSectionEditorQueryKey,
  useAdminMakeSectionEditable,
  useAdminListTopics,
  getAdminListTopicsQueryKey,
  getAdminListCohortSectionsQueryKey,
  getAdminListGenericSectionsQueryKey,
  getAdminListGenericSectionUsageQueryKey,
  type AdminCohortSection,
  type AdminCohortGroup,
  type AdminGenericSection,
  type GenericContentBlock,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "@/components/admin/RichTextEditor";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, ArrowUp, ArrowDown, Save, Trash2, Pencil, Unlock, X, Eye, Paperclip, ChevronRight, ChevronDown, Copy, RotateCcw, MapPin, PenLine } from "lucide-react";
import {
  SectionFilesDialog,
  type SectionFile,
} from "@/components/admin/SectionFilesDialog";
import { CohortGroupsEditor } from "@/components/admin/CohortGroupsEditor";
import { LibraryTopicsEditor } from "@/components/admin/LibraryTopicsEditor";
import { GuideBlockSummary } from "@/components/admin/GuideBlockSummary";
import { PollBlockEditor, newPollQuestion } from "@/components/admin/PollBlockEditor";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Props {
  cohortId: number;
}

type Row = AdminCohortSection & { __title?: string };

// Per-browser key for remembering which groups are collapsed in the admin
// Sections tab (keyed by group id). Admin app is not a sandboxed artifact,
// so localStorage is appropriate here.
const LEVEL_COLLAPSE_KEY = "admin-sections-collapsed-groups";
// Same idea for the Section library's topics (keyed by topic id) and the
// Archived Sections area.
const LIBRARY_COLLAPSE_KEY = "admin-library-collapsed-topics";
// Library sections whose topic no longer resolves are listed under this key.
const NO_TOPIC_KEY = -1;
const ARCHIVED_COLLAPSE_KEY = "admin-archived-collapsed";

function titleFor(row: AdminCohortSection): string {
  if (row.displayName) return row.displayName;
  if (row.title) return row.title;
  return row.sectionId;
}

export function SectionsTab({ cohortId }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const sectionsQ = useAdminListCohortSections(cohortId);
  const genericsQ = useAdminListGenericSections();

  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);

  // Per-browser collapsed/expanded state for the group headings. Defaults to
  // all expanded on first load (no stored value). Persisted so a collapsed
  // group stays collapsed across reloads and sessions.
  const [collapsedLevels, setCollapsedLevels] = useState<Record<number, boolean>>(
    () => {
      try {
        const raw = localStorage.getItem(LEVEL_COLLAPSE_KEY);
        return raw ? (JSON.parse(raw) as Record<number, boolean>) : {};
      } catch {
        return {};
      }
    },
  );
  useEffect(() => {
    try {
      localStorage.setItem(LEVEL_COLLAPSE_KEY, JSON.stringify(collapsedLevels));
    } catch {
      // Ignore storage write failures (e.g. private mode quota).
    }
  }, [collapsedLevels]);
  const toggleLevel = (groupId: number) =>
    setCollapsedLevels((prev) => ({ ...prev, [groupId]: !prev[groupId] }));

  useEffect(() => {
    if (sectionsQ.data?.sections) {
      setRows(sectionsQ.data.sections.map((s) => ({ ...s })));
      setDirty(false);
    }
  }, [sectionsQ.data]);

  // The cohort's ordered groups (headings) and whether it has been converted
  // from legacy levels. While unconverted the list is read-only.
  const groups: AdminCohortGroup[] = sectionsQ.data?.groups ?? [];
  const groupsConverted = sectionsQ.data?.groupsConverted ?? true;
  const groupName = (id: number | null | undefined) =>
    groups.find((g) => g.id === id)?.name ?? "(no group)";
  const [groupsEditorOpen, setGroupsEditorOpen] = useState(false);

  const generics = genericsQ.data?.sections ?? [];

  // Library topics (admin-managed headings for the Section library).
  const topicsQ = useAdminListTopics();
  const topics = topicsQ.data?.topics ?? [];
  const [topicsEditorOpen, setTopicsEditorOpen] = useState(false);

  // ---- Section library state ----
  const usageQ = useAdminListGenericSectionUsage();
  // genericId -> every (cohort, group) attachment across all cohorts.
  const usageByGeneric = useMemo(() => {
    const m = new Map<
      number,
      Array<{ cohortId: number; cohortName: string; groupName: string }>
    >();
    for (const u of usageQ.data?.usage ?? []) {
      const list = m.get(u.genericId) ?? [];
      list.push({
        cohortId: u.cohortId,
        cohortName: u.cohortName,
        groupName: u.groupName,
      });
      m.set(u.genericId, list);
    }
    return m;
  }, [usageQ.data]);

  const [librarySearch, setLibrarySearch] = useState("");
  const [searchCollapsed, setSearchCollapsed] = useState<Record<number, boolean>>({});
  const searchTerm = librarySearch.trim().toLowerCase();
  const cohortLabels = useMemo(() => {
    const labels = new Map<number, string[]>();
    for (const [id, usage] of usageByGeneric) {
      const unique = new Map(usage.map(u => [u.cohortId, u.cohortName]));
      labels.set(id, [...unique.values()].sort((a, b) => a.localeCompare(b)));
    }
    return labels;
  }, [usageByGeneric]);
  const usageLabel = (id: number) => {
    if (usageQ.isError) return "Could not load cohort usage";
    if (!usageQ.data) return "Loading cohorts…";
    return cohortLabels.get(id)?.join(" · ") || "Not used in any cohort";
  };
  const matchingLibrary = useMemo(() => generics.filter(g =>
    !searchTerm || g.title.toLowerCase().includes(searchTerm) ||
    cohortLabels.get(g.id)?.some(name => name.toLowerCase().includes(searchTerm))
  ), [generics, searchTerm, cohortLabels]);
  const activeLibrary = useMemo(
    () => matchingLibrary.filter(g => !g.archived), [matchingLibrary],
  );
  const archivedLibrary = useMemo(
    () => matchingLibrary.filter(g => g.archived), [matchingLibrary],
  );
  // Library grouped by topic id (NO_TOPIC_KEY for sections whose topic is
  // missing). Topics render in their admin-defined order.
  const libraryByTopic = useMemo(() => {
    const m = new Map<number, AdminGenericSection[]>();
    const known = new Set(topics.map((t) => t.id));
    for (const g of activeLibrary) {
      const key = g.topicId != null && known.has(g.topicId) ? g.topicId : NO_TOPIC_KEY;
      const list = m.get(key) ?? [];
      list.push(g);
      m.set(key, list);
    }
    for (const list of m.values()) list.sort((a, b) => a.title.localeCompare(b.title));
    return m;
  }, [activeLibrary, topics]);
  const libraryTopicOrder: Array<{ id: number; name: string }> = [
    ...topics.map((t) => ({ id: t.id, name: t.name })),
    ...(libraryByTopic.has(NO_TOPIC_KEY) ? [{ id: NO_TOPIC_KEY, name: "No topic" }] : []),
  ];

  // Collapsed state for the library's topics (persisted).
  const [collapsedLibLevels, setCollapsedLibLevels] = useState<
    Record<number, boolean>
  >(() => {
    try {
      const raw = localStorage.getItem(LIBRARY_COLLAPSE_KEY);
      return raw ? (JSON.parse(raw) as Record<number, boolean>) : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(
        LIBRARY_COLLAPSE_KEY,
        JSON.stringify(collapsedLibLevels),
      );
    } catch {
      // Ignore storage write failures.
    }
  }, [collapsedLibLevels]);
  const toggleLibLevel = (lvl: number) =>
    setCollapsedLibLevels((prev) => ({ ...prev, [lvl]: !prev[lvl] }));

  const [archivedCollapsed, setArchivedCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ARCHIVED_COLLAPSE_KEY) === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(ARCHIVED_COLLAPSE_KEY, String(archivedCollapsed));
    } catch {
      // Ignore storage write failures.
    }
  }, [archivedCollapsed]);

  // Which archived row has its "Where it's used" panel open.
  const [whereOpenFor, setWhereOpenFor] = useState<number | null>(null);

  // Type-to-confirm permanent delete target + typed text.
  const [confirmDeleteFor, setConfirmDeleteFor] =
    useState<AdminGenericSection | null>(null);
  const [confirmDeleteText, setConfirmDeleteText] = useState("");

  // Rows by group id, each sorted by sortOrder. Rows whose group is not one
  // of the cohort's groups (shouldn't happen) are listed under "(no group)".
  const grouped = useMemo(() => {
    const m = new Map<number, Row[]>();
    for (const g of groups) m.set(g.id, []);
    for (const r of rows) {
      const key = r.groupId != null && m.has(r.groupId) ? r.groupId : NO_TOPIC_KEY;
      const list = m.get(key) ?? [];
      list.push(r);
      m.set(key, list);
    }
    for (const list of m.values()) list.sort((a, b) => a.sortOrder - b.sortOrder);
    return m;
  }, [rows, groups]);
  const groupHeadings: Array<{ id: number; name: string; isOpen: boolean }> = [
    ...groups.map((g) => ({ id: g.id, name: g.name, isOpen: g.isOpen })),
    ...((grouped.get(NO_TOPIC_KEY)?.length ?? 0) > 0 ? [{ id: NO_TOPIC_KEY, name: "No group", isOpen: false }] : []),
  ];

  const update = (idx: number, patch: Partial<Row>) => {
    setRows((prev) => {
      const next = prev.slice();
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
    setDirty(true);
  };

  const moveWithinLevel = (id: number, dir: -1 | 1) => {
    setRows((prev) => {
      const item = prev.find((r) => r.id === id);
      if (!item) return prev;
      const sameLevel = prev
        .filter((r) => r.groupId === item.groupId)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const idx = sameLevel.findIndex((r) => r.id === id);
      const swapWith = sameLevel[idx + dir];
      if (!swapWith) return prev;
      // Reorder by position, then renumber the whole group sequentially.
      // Swapping raw sortOrder values breaks when two rows share the same
      // sortOrder (which can happen after server-side re-seeding): swapping
      // equal values is a no-op, so rows get stuck. Renumbering also heals any
      // existing duplicates on the next save.
      const reordered = [...sameLevel];
      reordered[idx] = swapWith;
      reordered[idx + dir] = item;
      const orderById = new Map(reordered.map((r, i) => [r.id, i + 1]));
      return prev.map((r) =>
        orderById.has(r.id)
          ? { ...r, sortOrder: orderById.get(r.id)! }
          : r,
      );
    });
    setDirty(true);
  };

  // Move a row to another group (appended at the end of that group).
  const changeGroup = (id: number, newGroupId: number) => {
    setRows((prev) => {
      const item = prev.find((r) => r.id === id);
      if (!item || item.groupId === newGroupId) return prev;
      const inNew = prev.filter((r) => r.groupId === newGroupId);
      const nextOrder =
        inNew.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 1;
      return prev.map((r) =>
        r.id === id ? { ...r, groupId: newGroupId, sortOrder: nextOrder } : r,
      );
    });
    setDirty(true);
  };

  const removeRow = (id: number) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
    setDirty(true);
  };

  // Insert a new row directly below the original within the same group,
  // shifting later rows down by one.
  const insertRowBelow = (orig: Row, newRow: Row) => {
    setRows((prev) => {
      const bumped = prev.map((r) =>
        r.groupId === orig.groupId && r.sortOrder > orig.sortOrder
          ? { ...r, sortOrder: r.sortOrder + 1 }
          : r,
      );
      return [...bumped, { ...newRow, sortOrder: orig.sortOrder + 1 }];
    });
    setDirty(true);
  };

  // "Make editable": server converts a built-in row into a new generic
  // library section and repoints this cohort's row. Disabled while there are
  // unsaved edits so a later Save can't write the stale built-in id back.
  const makeEditableMut = useAdminMakeSectionEditable();
  const [makeEditableTarget, setMakeEditableTarget] = useState<Row | null>(null);
  const confirmMakeEditable = () => {
    const r = makeEditableTarget;
    if (!r) return;
    makeEditableMut.mutate(
      { cohortId, sectionId: r.sectionId },
      {
        onSuccess: (res) => {
          setMakeEditableTarget(null);
          qc.invalidateQueries({ queryKey: getAdminListCohortSectionsQueryKey(cohortId) });
          qc.invalidateQueries({ queryKey: getAdminListGenericSectionsQueryKey() });
          qc.invalidateQueries({ queryKey: getAdminListGenericSectionUsageQueryKey() });
          toast({
            title: "Section is now editable",
            description: `"${titleFor(r)}" was copied to the library as ${res.sectionId}. ${
              res.notesCarried > 0
                ? `${res.notesCarried} participant note${res.notesCarried === 1 ? "" : "s"} carried across.`
                : "No participant notes to carry across."
            }`,
          });
        },
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          setMakeEditableTarget(null);
          const data = (err as { data?: { error?: string; blockedBy?: string } | null })?.data;
          toast({
            title: data?.blockedBy ? "Can't make this section editable" : "Make editable failed",
            description: data?.error ?? "Unexpected error.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const bulkMut = useAdminBulkUpdateCohortSections();
  const save = () => {
    bulkMut.mutate(
      {
        cohortId,
        data: rows.map((r) => ({
          sectionId: r.sectionId,
          groupId: r.groupId ?? groups[0]?.id ?? 0,
          sortOrder: r.sortOrder,
          displayName: r.displayName ?? null,
          visible: r.visible,
          code: r.code ?? null,
          codeActive: r.codeActive,
        })),
      },
      {
        onSuccess: () => {
          toast({ title: "Section list saved" });
          // Attachments changed server-side, so refresh usage too — the
          // library trash uses it to decide archive vs permanent delete.
          qc.invalidateQueries({
            queryKey: getAdminListGenericSectionUsageQueryKey(),
          });
          qc.invalidateQueries({
            queryKey: getAdminListCohortSectionsQueryKey(cohortId),
          });
          setDirty(false);
        },
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          toast({ title: "Save failed", variant: "destructive" });
        },
      },
    );
  };

  const unlockMut = useAdminUnlockAllForCohort();
  const unlockAll = () => {
    unlockMut.mutate(
      { cohortId },
      {
        onSuccess: (res) => {
          toast({
            title: "All sections unlocked",
            description: `Created ${res?.inserted ?? 0} unlock rows.`,
          });
        },
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          toast({ title: "Unlock-all failed", variant: "destructive" });
        },
      },
    );
  };

  // ---- Generic section dialog ----
  const [genOpen, setGenOpen] = useState(false);
  const [editingGeneric, setEditingGeneric] = useState<AdminGenericSection | null>(
    null,
  );
  // Read-only preview dialog for the library list (item 3 of Prompt 7).
  const [viewingGeneric, setViewingGeneric] = useState<AdminGenericSection | null>(
    null,
  );

  // ---- Per-section file management ----
  const [filesDialogFor, setFilesDialogFor] = useState<{
    sectionId: string;
    title: string;
  } | null>(null);

  // Files attached to the generic section being edited — feeds the file picker
  // in "download" blocks. Only loadable for existing sections (new sections
  // have no sectionId yet, so no files can be attached).
  const [editorFiles, setEditorFiles] = useState<SectionFile[]>([]);
  useEffect(() => {
    if (!genOpen || !editingGeneric) {
      setEditorFiles([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          `/api/admin/files/by-section/generic_${editingGeneric.id}`,
          { credentials: "include" },
        );
        if (!res.ok) return;
        const body = (await res.json()) as { files: SectionFile[] };
        if (!cancelled) setEditorFiles(body.files);
      } catch {
        // non-fatal: picker just shows "no files"
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [genOpen, editingGeneric]);

  const [historyOpen,setHistoryOpen]=useState(false);
  const [warning,setWarning]=useState<{messages:string[],version?:number}>();
  const [previewOnly,setPreviewOnly]=useState(false);
  const [insertAt,setInsertAt]=useState<number>();
  const [collapsed,setCollapsed]=useState<number[]>([]);
  // Stable editor-only identity follows blocks across moves. Negative = new.
  const [positions,setPositions]=useState<number[]>([]);
  const newPosition=useRef(-1);
  const resetEditor=(blocks:GenericContentBlock[])=>{
    setHistoryOpen(false);setWarning(undefined);setPreviewOnly(false);setInsertAt(undefined);setCollapsed([]);setPositions(blocks.map((_,i)=>i));
  };
  const editor=useGetSectionEditor(editingGeneric?.id??0,{query:{queryKey:getGetSectionEditorQueryKey(editingGeneric?.id??0),enabled:genOpen&&!!editingGeneric,refetchOnMount:'always',refetchInterval:genOpen?15000:false}});
  const cohortNames=[...new Map((usageByGeneric.get(editingGeneric?.id??0)??[]).map(u=>[u.cohortId,u.cohortName])).values()];
  const library=useMemo(()=>{
    const ids=new Set(rows.map(r=>r.sectionId));
    return generics.slice().sort((a,b)=>Number(ids.has(`generic_${b.id}`))-Number(ids.has(`generic_${a.id}`))||a.title.localeCompare(b.title));
  },[generics,rows]);
  const addHere=(index:number)=><div className="flex items-center gap-2 my-1"><span className="flex-1 h-px bg-border"/><Button variant="ghost" size="sm" className="text-xs h-7" onClick={()=>setInsertAt(index)}><Plus size={14} className="mr-1"/>Add here</Button><span className="flex-1 h-px bg-border"/></div>;

  // Insert a generic section into the current cohort's section list at the
  // bottom of the chosen group. Used by the library "Add to group…" picker.
  const addGenericToGroup = (g: AdminGenericSection, groupId: number) => {
    const sectionId = `generic_${g.id}`;
    if (rows.some((r) => r.sectionId === sectionId)) {
      toast({
        title: "Already added",
        description: `"${g.title}" is already in this cohort.`,
        variant: "destructive",
      });
      return;
    }
    const inGroup = rows.filter((r) => r.groupId === groupId);
    const nextSort =
      inGroup.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 1;
    const newRow: Row = {
      id: -Date.now(),
      cohortId,
      sectionId,
      level: groups.find((x) => x.id === groupId)?.legacyLevel ?? 1,
      groupId,
      sortOrder: nextSort,
      displayName: null,
      visible: true,
      code: null,
      codeActive: true,
      title: g.title,
      type: g.sectionType,
    };
    setRows((prev) => [...prev, newRow]);
    setDirty(true);
    toast({
      title: "Added to group",
      description: `"${g.title}" added to ${groupName(groupId)}. Click Save to persist.`,
    });
  };
  interface GenForm {
    title: string;
    contentBlocks: GenericContentBlock[];
    goalText: string;
    sectionType: "exercise" | "reference";
    /** Library topic the section is filed under. */
    topicId: number | null;
    /** Create only: also add the new section to this cohort group (or none). */
    targetGroupId: number | null;
    showNotesField: boolean;
    includeInWorkbook: boolean;
    badgeLabel: string;
  }
  const [genForm, setGenForm] = useState<GenForm>({
    title: "",
    contentBlocks: [],
    goalText: "",
    sectionType: "exercise",
    topicId: null,
    targetGroupId: null,
    showNotesField: true,
    includeInWorkbook: true,
    badgeLabel: "",
  });

  const linkSources=[{id:editingGeneric?.id??-1,slug:editingGeneric?.slug??'@self',title:`This section — ${genForm.title||'Untitled'}`,contentBlocks:genForm.contentBlocks},...library.filter(s=>s.id!==editingGeneric?.id)];
  const updateBlock = (idx: number, patch: Partial<GenericContentBlock>) => {
    setGenForm((f) => {
      const next = f.contentBlocks.slice();
      const b=next[idx]!;
      next[idx] = { ...b, ...patch,...(b.type==='field'?editedKey(b,patch.label,patch.fieldKey,next):{}) };
      return { ...f, contentBlocks: next };
    });
  };
  const moveBlock = (idx: number, dir: -1 | 1) => {
    const next=positions.slice();[next[idx],next[idx+dir]]=[next[idx+dir],next[idx]];setPositions(next);
    setGenForm((f) => {
      const next = f.contentBlocks.slice();
      const target = idx + dir;
      if (target < 0 || target >= next.length) return f;
      [next[idx], next[target]] = [next[target]!, next[idx]!];
      return { ...f, contentBlocks: next };
    });
  };
  const removeBlock = (idx: number) => {
    setPositions(positions.filter((_,i)=>i!==idx));
    setGenForm((f) => ({
      ...f,
      contentBlocks: f.contentBlocks.filter((_, i) => i !== idx),
    }));
  };
  const BLOCK_DEFAULTS: Record<string, GenericContentBlock> = {
    text: { type: "text", content: "" },
    prompt: { type: "prompt", content: "" },
    callout: { type: "callout", variant: "insight", title: "", content: "" },
    cards: { type: "cards", columns: 2, cards: [{ title: "", body: "" }] },
    steps: { type: "steps", ordered: true, items: [{ title: "", body: "" }] },
    link: { type: "link", url: "", label: "", style: "button" },
    field: {
      type: "field",
      ...{[autoKey]:true},fieldKey: "",
      label: "",
      placeholder: "",
      helpText: "",
      prefill: "",
      multiline: true,
    },
    form: {
      type: "form",
      fields: [
        { ...{[autoKey]:true},fieldKey: "", label: "", placeholder: "", helpText: "", multiline: true },
      ],
      buttonLabel: "",
      copyStyle: "labeled",
      template: "",
      cardLayout: false,
      formName: "",
      collectResponses: false,
      responsesOpen: true,
    },
    download: { type: "download", fileId: 0, label: "" },
    poll: {
      type: "poll",
      pollName: "",
      questions: [newPollQuestion()],
      buttonLabel: "",
      responsesOpen: true,
      showResults: false,
    },
    image: {
      type: "image",
      fileId: 0,
      width: 800,
      alignment: "center",
      caption: "",
      altText: "",
    },
  };
  const addBlock = (key:string)=>{
    const idx=insertAt??genForm.contentBlocks.length;
    const block=BLOCK_DEFAULTS[key]??{...BLOCK_DEFAULTS.callout,variant:key as GenericContentBlock['variant']};
    const blocks=genForm.contentBlocks.slice();blocks.splice(idx,0,{...block});
    const next=positions.slice();next.splice(idx,0,newPosition.current--);setPositions(next);
    setGenForm({...genForm,contentBlocks:blocks});setInsertAt(undefined);
    requestAnimationFrame(()=>document.querySelector(`[data-testid="generic-block-${idx}"]`)?.scrollIntoView({block:'nearest'}));
  };

  // Add / remove / reorder for child items of cards and steps blocks.
  const updateChildItem = (
    blockIdx: number,
    listKey: "cards" | "items",
    itemIdx: number,
    patch: Partial<{ title: string; body: string }>,
  ) => {
    setGenForm((f) => {
      const next = f.contentBlocks.slice();
      const block = { ...next[blockIdx]! } as GenericContentBlock;
      const list = ((block as unknown as Record<string, unknown>)[listKey] as Array<{
        title: string;
        body: string;
      }> | undefined)?.slice() ?? [];
      list[itemIdx] = { ...list[itemIdx]!, ...patch };
      (block as unknown as Record<string, unknown>)[listKey] = list;
      next[blockIdx] = block;
      return { ...f, contentBlocks: next };
    });
  };
  const addChildItem = (blockIdx: number, listKey: "cards" | "items") => {
    setGenForm((f) => {
      const next = f.contentBlocks.slice();
      const block = { ...next[blockIdx]! } as GenericContentBlock;
      const list = ((block as unknown as Record<string, unknown>)[listKey] as Array<{
        title: string;
        body: string;
      }> | undefined)?.slice() ?? [];
      list.push({ title: "", body: "" });
      (block as unknown as Record<string, unknown>)[listKey] = list;
      next[blockIdx] = block;
      return { ...f, contentBlocks: next };
    });
  };
  const removeChildItem = (
    blockIdx: number,
    listKey: "cards" | "items",
    itemIdx: number,
  ) => {
    setGenForm((f) => {
      const next = f.contentBlocks.slice();
      const block = { ...next[blockIdx]! } as GenericContentBlock;
      const list = ((block as unknown as Record<string, unknown>)[listKey] as Array<{
        title: string;
        body: string;
      }> | undefined)?.filter((_, i) => i !== itemIdx) ?? [];
      (block as unknown as Record<string, unknown>)[listKey] = list;
      next[blockIdx] = block;
      return { ...f, contentBlocks: next };
    });
  };
  const moveChildItem = (
    blockIdx: number,
    listKey: "cards" | "items",
    itemIdx: number,
    dir: -1 | 1,
  ) => {
    setGenForm((f) => {
      const next = f.contentBlocks.slice();
      const block = { ...next[blockIdx]! } as GenericContentBlock;
      const list = ((block as unknown as Record<string, unknown>)[listKey] as Array<{
        title: string;
        body: string;
      }> | undefined)?.slice() ?? [];
      const target = itemIdx + dir;
      if (target < 0 || target >= list.length) return f;
      [list[itemIdx], list[target]] = [list[target]!, list[itemIdx]!];
      (block as unknown as Record<string, unknown>)[listKey] = list;
      next[blockIdx] = block;
      return { ...f, contentBlocks: next };
    });
  };

  // Add / remove / reorder / update for `fields` of form blocks.
  type FormFieldSpec = {
    fieldKey: string;
    label: string;
    placeholder?: string;
    helpText?: string;
    heading?: string;
    multiline: boolean;
    identifier?: boolean;
  };
  const withFormFields = (
    blockIdx: number,
    fn: (list: FormFieldSpec[]) => FormFieldSpec[] | null,
  ) => {
    setGenForm((f) => {
      const next = f.contentBlocks.slice();
      const block = { ...next[blockIdx]! } as GenericContentBlock;
      const list =
        ((block as unknown as Record<string, unknown>).fields as
          | FormFieldSpec[]
          | undefined)?.slice() ?? [];
      const updated = fn(list);
      if (updated === null) return f;
      (block as unknown as Record<string, unknown>).fields = updated;
      next[blockIdx] = block;
      return { ...f, contentBlocks: next };
    });
  };
  const updateFormField = (
    blockIdx: number,
    fieldIdx: number,
    patch: Partial<FormFieldSpec>,
  ) =>
    withFormFields(blockIdx, (list) => {
      list[fieldIdx] = { ...list[fieldIdx]!, ...patch,...editedKey(list[fieldIdx],patch.label,patch.fieldKey,genForm.contentBlocks) };
      return list;
    });
  const addFormField = (blockIdx: number) =>
    withFormFields(blockIdx, (list) => {
      list.push({
        ...{[autoKey]:true},fieldKey: "",
        label: "",
        placeholder: "",
        helpText: "",
        multiline: true,
      });
      return list;
    });
  const removeFormField = (blockIdx: number, fieldIdx: number) =>
    withFormFields(blockIdx, (list) => list.filter((_, i) => i !== fieldIdx));
  const moveFormField = (blockIdx: number, fieldIdx: number, dir: -1 | 1) =>
    withFormFields(blockIdx, (list) => {
      const target = fieldIdx + dir;
      if (target < 0 || target >= list.length) return null;
      [list[fieldIdx], list[target]] = [list[target]!, list[fieldIdx]!];
      return list;
    });

  const openCreateGeneric = () => {
    resetEditor([]);setEditingGeneric(null);
    setGenForm({
      title: "",
      contentBlocks: [],
      goalText: "",
      sectionType: "exercise",
      topicId: topics[0]?.id ?? null,
      targetGroupId: groups[0]?.id ?? null,
      showNotesField: true,
      includeInWorkbook: true,
      badgeLabel: "",
    });
    setGenOpen(true);
  };
  const openEditGeneric = (g: AdminGenericSection) => {
    resetEditor(g.contentBlocks);setEditingGeneric(g);
    void usageQ.refetch();
    setGenForm({
      title: g.title,
      contentBlocks: Array.isArray(g.contentBlocks)
        ? (g.contentBlocks as GenericContentBlock[])
        : [],
      goalText: g.goalText ?? "",
      sectionType: (g.sectionType as "exercise" | "reference") ?? "exercise",
      topicId: g.topicId ?? null,
      targetGroupId: null,
      showNotesField: g.showNotesField ?? true,
      includeInWorkbook: g.includeInWorkbook ?? true,
      badgeLabel: g.badgeLabel ?? "",
    });
    setGenOpen(true);
  };

  const createGenMut = useAdminCreateGenericSection();
  const updateGenMut = useAdminUpdateGenericSection();
  const deleteGenMut = useAdminDeleteGenericSection();

  // Duplicate a section row. Generic sections get a full content copy (a new
  // row in the generic section library); built-in sections get an alias id
  // ("<base>__copy<n>") that renders the same content but keeps its own
  // display name, group, code, and participant answers. The duplicate is
  // inserted directly below the original.
  const duplicateRow = (r: Row) => {
    if (r.sectionId.startsWith("generic_")) {
      const g = generics.find((x) => `generic_${x.id}` === r.sectionId);
      if (!g) {
        toast({
          title: "Duplicate failed",
          description: "Section content is still loading — try again.",
          variant: "destructive",
        });
        return;
      }
      createGenMut.mutate(
        {
          data: {
            title: `${g.title} (copy)`,
            contentBlocks: duplicateLinks(g.contentBlocks ?? [],r.sectionId,g.slug),
            goalText: g.goalText ?? null,
            sectionType: g.sectionType,
            showNotesField: g.showNotesField,
            includeInWorkbook: g.includeInWorkbook ?? true,
            badgeLabel: g.badgeLabel ?? null,
            topicId: g.topicId ?? null,
          },
        },
        {
          onSuccess: (res) => {
            const newGen = res?.section;
            if (!newGen) return;
            insertRowBelow(r, {
              id: -Date.now(),
              cohortId,
              sectionId: `generic_${newGen.id}`,
              level: r.level,
              groupId: r.groupId,
              sortOrder: r.sortOrder + 1,
              displayName: r.displayName ? `${r.displayName} (copy)` : null,
              visible: true,
              code: r.code ?? null,
              codeActive: r.codeActive,
              title: newGen.title,
              type: newGen.sectionType,
            });
            qc.invalidateQueries({
              queryKey: getAdminListGenericSectionsQueryKey(),
            });
            toast({
              title: "Section duplicated",
              description: "Click Save to persist its position in the cohort.",
            });
          },
          onError: (err) => {
            if (isAdminAuthError(err)) return;
            toast({ title: "Duplicate failed", variant: "destructive" });
          },
        },
      );
      return;
    }
    const base = r.sectionId.replace(/__copy\d+$/, "");
    let n = 1;
    while (rows.some((x) => x.sectionId === `${base}__copy${n}`)) n += 1;
    insertRowBelow(r, {
      ...r,
      id: -Date.now(),
      sectionId: `${base}__copy${n}`,
      sortOrder: r.sortOrder + 1,
      displayName: `${titleFor(r)} (copy)`,
      visible: true,
    });
    toast({
      title: "Section duplicated",
      description: "Click Save to persist it.",
    });
  };

  const submitGeneric = (version?:number,confirmedWarnings?:string[]) => {
    if (!version&&!genForm.title.trim()) {
      toast({ title: "Title is required", variant: "destructive" });
      return;
    }
    const payload = {
      title: genForm.title.trim(),
      contentBlocks: genForm.contentBlocks,
      goalText: genForm.goalText === editingGeneric?.goalText ? genForm.goalText : genForm.goalText || null,
      sectionType: genForm.sectionType,
      showNotesField: genForm.showNotesField,
      includeInWorkbook: genForm.includeInWorkbook,
      badgeLabel: genForm.badgeLabel === editingGeneric?.badgeLabel ? genForm.badgeLabel : genForm.badgeLabel.trim() || null,
      ...(genForm.topicId != null ? { topicId: genForm.topicId } : {}),
    };
    if (editingGeneric) {
      // Unedited legacy sections may contain older markup, optional values or
      // settings not represented in the current editor. Never reserialize them.
      if (!version && genForm.title === editingGeneric.title &&
        genForm.contentBlocks === editingGeneric.contentBlocks &&
        genForm.goalText === (editingGeneric.goalText ?? "") &&
        genForm.sectionType === editingGeneric.sectionType &&
        genForm.topicId === (editingGeneric.topicId ?? null) &&
        genForm.showNotesField === (editingGeneric.showNotesField ?? true) &&
        genForm.includeInWorkbook === (editingGeneric.includeInWorkbook ?? true) &&
        genForm.badgeLabel === (editingGeneric.badgeLabel ?? "")) {
        setGenOpen(false);
        return;
      }
      updateGenMut.mutate(
        { id: editingGeneric.id, data: { ...(version?{title:editingGeneric.title,restoreVersion:version}:{...payload,originalPositions:positions}),reviewChanges:true,expectedUpdate:editingGeneric.updatedAt??undefined,confirmedWarnings } },
        {
          onSuccess: () => {
            setWarning(undefined);setHistoryOpen(false);
            qc.invalidateQueries({queryKey:getGetSectionEditorQueryKey(editingGeneric.id)});
            toast({ title: version?"Version restored":"Generic section updated" });
            qc.invalidateQueries({
              queryKey: getAdminListGenericSectionsQueryKey(),
            });
            qc.invalidateQueries({
              queryKey: getAdminListCohortSectionsQueryKey(cohortId),
            });
            qc.invalidateQueries({ queryKey: getAdminListTopicsQueryKey() });
            setGenOpen(false);
          },
          onError: (err) => {
            if (isAdminAuthError(err)) return;
            const messages=(err as {data?:{warnings?:string[]}}).data?.warnings;
            if(messages?.length){setWarning({messages,version});return;}
            setWarning(undefined);
            toast({
              title: "Update failed",
              description: (err as { data?: { error?: string } })?.data?.error,
              variant: "destructive",
            });
          },
        },
      );
    } else {
      createGenMut.mutate(
        { data: payload },
        {
          onSuccess: (res) => {
            const newGen = res?.section;
            const targetGroupId = genForm.targetGroupId;
            if (newGen && targetGroupId != null && groups.some((g) => g.id === targetGroupId)) {
              const inGroup = rows.filter((r) => r.groupId === targetGroupId);
              const nextSort =
                inGroup.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 1;
              const newRow: Row = {
                id: -Date.now(),
                cohortId,
                sectionId: `generic_${newGen.id}`,
                level: groups.find((x) => x.id === targetGroupId)?.legacyLevel ?? 1,
                groupId: targetGroupId,
                sortOrder: nextSort,
                displayName: null,
                visible: true,
                code: null,
                codeActive: true,
                title: newGen.title,
                type: newGen.sectionType,
              };
              setRows((prev) => [...prev, newRow]);
              setDirty(true);
            }
            qc.invalidateQueries({
              queryKey: getAdminListGenericSectionsQueryKey(),
            });
            qc.invalidateQueries({ queryKey: getAdminListTopicsQueryKey() });
            toast({
              title: "Generic section added",
              description:
                targetGroupId != null
                  ? "Click Save below to persist its position in the cohort."
                  : "It is in the library; use “Add to group…” to place it in a cohort.",
            });
            setGenOpen(false);
          },
          onError: (err) => {
            if (isAdminAuthError(err)) return;
            toast({
              title: "Create failed",
              description: (err as { data?: { error?: string } })?.data?.error,
              variant: "destructive",
            });
          },
        },
      );
    }
  };

  const deleteGeneric = (g: AdminGenericSection) => {
    deleteGenMut.mutate(
      { id: g.id },
      {
        onSuccess: () => {
          toast({ title: "Section permanently deleted" });
          qc.invalidateQueries({
            queryKey: getAdminListGenericSectionsQueryKey(),
          });
          qc.invalidateQueries({
            queryKey: getAdminListCohortSectionsQueryKey(cohortId),
          });
          qc.invalidateQueries({
            queryKey: getAdminListGenericSectionUsageQueryKey(),
          });
        },
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          toast({ title: "Delete failed", variant: "destructive" });
        },
      },
    );
  };

  // Archive (hide from library, keep every cohort attachment) or restore.
  const setArchived = (g: AdminGenericSection, archived: boolean) => {
    updateGenMut.mutate(
      { id: g.id, data: { title: g.title, archived } },
      {
        onSuccess: () => {
          qc.invalidateQueries({
            queryKey: getAdminListGenericSectionsQueryKey(),
          });
          if (!archived) {
            toast({ title: "Section restored to library" });
          }
        },
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          toast({
            title: archived ? "Archive failed" : "Restore failed",
            variant: "destructive",
          });
        },
      },
    );
  };

  // The library trash: archive when the section is attached to any cohort,
  // otherwise ask for a type-to-confirm permanent delete.
  const trashGeneric = (g: AdminGenericSection) => {
    const inUse = (usageByGeneric.get(g.id)?.length ?? 0) > 0;
    if (inUse) {
      setArchived(g, true);
    } else {
      setConfirmDeleteText("");
      setConfirmDeleteFor(g);
    }
  };

  return (
    <div className="space-y-4">
      <AlertDialog
        open={makeEditableTarget !== null}
        onOpenChange={(open) => {
          if (!open && !makeEditableMut.isPending) setMakeEditableTarget(null);
        }}
      >
        <AlertDialogContent data-testid="dialog-make-editable">
          <AlertDialogHeader>
            <AlertDialogTitle>Make this section editable?</AlertDialogTitle>
            <AlertDialogDescription>
              "{makeEditableTarget ? titleFor(makeEditableTarget) : ""}" will be
              copied into the library as a new editable section with the same
              content, and this cohort will use the copy instead of the built-in
              (keeping its position, code, and visibility). Other cohorts keep
              the built-in. Participant notes in this cohort are carried across
              where field names match; attached files stay on the built-in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={makeEditableMut.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmMakeEditable();
              }}
              disabled={makeEditableMut.isPending}
              data-testid="button-confirm-make-editable"
            >
              {makeEditableMut.isPending ? "Converting…" : "Make editable"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Sections</CardTitle>
          <div className="flex flex-wrap gap-2">
            <SectionUpload library={library} dirty={dirty}/>
            <Dialog open={genOpen} onOpenChange={setGenOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" onClick={openCreateGeneric} data-testid="button-add-generic">
                  <Plus className="w-4 h-4 mr-2" />
                  Add generic section
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-[1440px] w-[96vw] h-[92dvh] flex flex-col gap-0 p-0 overflow-hidden">
                <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
                  <DialogTitle>
                    {editingGeneric ? "Edit generic section" : "New generic section"}
                  </DialogTitle>
                </DialogHeader>
                <div className="flex gap-2 px-6 pb-3 items-center flex-wrap">
                  {editingGeneric&&<Button size="sm" variant="outline" disabled={!editor.data} onClick={()=>{void editor.refetch();setHistoryOpen(true)}}>Earlier versions</Button>}
                  {editor.isError&&<span className="text-sm text-destructive">Could not load answers and versions.</span>}
                  <div className="ml-auto lg:hidden">{['Edit','Preview'].map((mode,i)=><Button key={mode} size="sm" variant={previewOnly===!!i?'default':'ghost'} onClick={()=>setPreviewOnly(!!i)}>{mode}</Button>)}</div>
                </div>
                {cohortNames.length>1&&<div className="bg-amber-50 text-amber-950 text-sm px-6 py-2 max-h-24 overflow-auto">Used in {cohortNames.length} cohorts: {cohortNames.join(', ')}. Your changes will appear in all of them.</div>}
                <div className="flex flex-1 min-h-0 border-t">
                <div className={`${previewOnly?'hidden lg:block':''} space-y-3 overflow-y-auto px-4 sm:px-6 py-4 flex-1 min-w-0`}>
                  <div>
                    <Label>Title</Label>
                    <Input
                      value={genForm.title}
                      onChange={(e) =>
                        setGenForm({ ...genForm, title: e.target.value })
                      }
                      data-testid="input-generic-title"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Type</Label>
                      <Select
                        value={genForm.sectionType}
                        onValueChange={(v) =>
                          setGenForm({
                            ...genForm,
                            sectionType: v as "exercise" | "reference",
                          })
                        }
                      >
                        <SelectTrigger data-testid="select-generic-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="exercise">Exercise</SelectItem>
                          <SelectItem value="reference">Reference</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Topic</Label>
                      <Select
                        value={genForm.topicId != null ? String(genForm.topicId) : ""}
                        onValueChange={(v) =>
                          setGenForm({ ...genForm, topicId: Number(v) })
                        }
                      >
                        <SelectTrigger data-testid="select-generic-topic">
                          <SelectValue placeholder="Choose a topic" />
                        </SelectTrigger>
                        <SelectContent>
                          {topics.map((t) => (
                            <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {!editingGeneric && (
                      <div>
                        <Label>Also add to group</Label>
                        <Select
                          value={genForm.targetGroupId != null ? String(genForm.targetGroupId) : "none"}
                          onValueChange={(v) =>
                            setGenForm({ ...genForm, targetGroupId: v === "none" ? null : Number(v) })
                          }
                        >
                          <SelectTrigger data-testid="select-generic-group">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Library only</SelectItem>
                            {groups.map((g) => (
                              <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                  <div>
                    <Label>Goal text</Label>
                    <Input
                      value={genForm.goalText}
                      onChange={(e) =>
                        setGenForm({ ...genForm, goalText: e.target.value })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div>
                      <Label>Badge label (optional)</Label>
                      <Input
                        value={genForm.badgeLabel}
                        onChange={(e) =>
                          setGenForm({ ...genForm, badgeLabel: e.target.value })
                        }
                        placeholder={`Defaults to "${genForm.sectionType}"`}
                        data-testid="input-generic-badge-label"
                      />
                    </div>
                    <div className="space-y-2 pb-2">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={genForm.showNotesField}
                        onCheckedChange={(v) =>
                          setGenForm({ ...genForm, showNotesField: v })
                        }
                        data-testid="switch-generic-show-notes"
                      />
                      <Label className="cursor-pointer" onClick={() =>
                        setGenForm({ ...genForm, showNotesField: !genForm.showNotesField })
                      }>
                        Show "Your Notes" field
                      </Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={genForm.includeInWorkbook}
                        onCheckedChange={(v) =>
                          setGenForm({ ...genForm, includeInWorkbook: v })
                        }
                        data-testid="switch-generic-include-in-workbook"
                      />
                      <Label className="cursor-pointer" onClick={() =>
                        setGenForm({ ...genForm, includeInWorkbook: !genForm.includeInWorkbook })
                      }>
                        Include in workbook
                      </Label>
                    </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-1 flex-wrap"><Label className="mr-auto">Content blocks</Label>
                    <Button variant="ghost" size="sm" onClick={()=>setCollapsed(positions)}>Collapse all</Button><Button variant="ghost" size="sm" onClick={()=>setCollapsed([])}>Expand all</Button></div>
                    {genForm.contentBlocks.length>0&&addHere(0)}
                    {genForm.contentBlocks.length === 0 && (
                      <div className="text-sm text-muted-foreground italic border rounded-md p-3">
                        No blocks yet. Choose Add here to get started.
                      </div>
                    )}
                    {genForm.contentBlocks.map((block, idx) => {
                      const last = idx === genForm.contentBlocks.length - 1;
                      const pos=positions[idx];const closed=collapsed.includes(pos);const count=editor.data?.counts[pos]??0;
                      return <Fragment key={pos}>
                        <div className="border rounded-lg p-3 space-y-2 bg-muted/30" data-testid={`generic-block-${idx}`}>
                          <div className="flex items-center justify-between gap-1 flex-wrap sm:flex-nowrap">
                            <button aria-expanded={!closed} className="flex items-center gap-2 grow w-full sm:w-auto sm:flex-1 min-w-0 text-sm text-left" onClick={()=>setCollapsed(closed?collapsed.filter(p=>p!==pos):[...collapsed,pos])}>
                              {closed?<ChevronRight size={16} className="shrink-0"/>:<ChevronDown size={16} className="shrink-0"/>}
                              <strong className="shrink-0 text-primary">{blockName(block)}</strong>
                              {closed&&<span className="truncate text-muted-foreground">{summary(block)}</span>}
                              {count>0&&<span className="text-xs font-medium text-amber-900 bg-amber-100 rounded px-2 py-1 sm:shrink-0">{closed?`${count} answered`:`${count} ${count===1?'person has':'people have'} answered this`}</span>}
                            </button>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={idx === 0 || block.type === "guide"}
                                onClick={() => moveBlock(idx, -1)}
                                data-testid={`button-block-up-${idx}`}
                                aria-label="Move block up"
                              >
                                <ArrowUp className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={last || block.type === "guide"}
                                onClick={() => moveBlock(idx, 1)}
                                data-testid={`button-block-down-${idx}`}
                                aria-label="Move block down"
                              >
                                <ArrowDown className="w-4 h-4" />
                              </Button>
                              {block.type !== "guide" && <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => removeBlock(idx)}
                                data-testid={`button-block-remove-${idx}`}
                                aria-label="Remove block"
                              >
                                <X className="w-4 h-4 text-destructive" />
                              </Button>}
                            </div>
                          </div>
                          {!closed&&<>
                          {block.type === "guide" && <GuideBlockSummary block={block} />}
                          {block.type === "text" && (
                            <RichTextEditor library={linkSources}
                              value={block.content ?? ""}
                              onChange={(html) =>
                                updateBlock(idx, { content: html })
                              }
                              placeholder="Write the body of this block…"
                              minHeight={140}
                              testId={`input-generic-block-text-${idx}`}
                            />
                          )}
                          {block.type === "prompt" && (
                            <div className="space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label className="text-xs">Pill label (optional)</Label>
                                  <Input
                                    value={block.label ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { label: e.target.value })
                                    }
                                    placeholder='Defaults to "Prompt N"'
                                    data-testid={`input-generic-block-prompt-label-${idx}`}
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs">Copy button label (optional)</Label>
                                  <Input
                                    value={block.buttonLabel ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { buttonLabel: e.target.value })
                                    }
                                    placeholder='Defaults to "Copy Prompt"'
                                    data-testid={`input-generic-block-prompt-button-${idx}`}
                                  />
                                </div>
                              </div>
                              <AnswerText library={linkSources} insert={value=>updateBlock(idx,{content:value})}
                                rows={4}
                                value={block.content ?? ""}
                                onChange={(e) =>
                                  updateBlock(idx, { content: e.target.value })
                                }
                                className="font-mono text-sm"
                                placeholder="Paste the copy box text here…"
                                data-testid={`input-generic-block-prompt-${idx}`}
                              />
                            </div>
                          )}
                          {block.type === "callout" && (
                            <div className="space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label className="text-xs">Variant</Label>
                                  <Select
                                    value={block.variant ?? "insight"}
                                    onValueChange={(v) =>
                                      updateBlock(idx, {
                                        variant: v as "stop" | "insight" | "rule" | "quote",
                                      })
                                    }
                                  >
                                    <SelectTrigger data-testid={`select-generic-block-callout-variant-${idx}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="stop">Stop banner</SelectItem>
                                      <SelectItem value="insight">Key point</SelectItem>
                                      <SelectItem value="rule">Rule</SelectItem>
                                      <SelectItem value="quote">Quote</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div>
                                  <Label className="text-xs">Title (optional)</Label>
                                  <Input
                                    value={block.title ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { title: e.target.value })
                                    }
                                    data-testid={`input-generic-block-callout-title-${idx}`}
                                  />
                                </div>
                              </div>
                              <RichTextEditor
                                value={block.content ?? ""}
                                onChange={(html) =>
                                  updateBlock(idx, { content: html })
                                }
                                placeholder={`${blockName(block)} text…`}
                                minHeight={100}
                                testId={`input-generic-block-callout-${idx}`}
                              />
                            </div>
                          )}
                          {(block.type === "cards" || block.type === "steps") && (
                            <div className="space-y-2">
                              {block.type === "cards" ? (
                                <div>
                                  <Label className="text-xs">Columns</Label>
                                  <Select
                                    value={String(block.columns ?? 2)}
                                    onValueChange={(v) =>
                                      updateBlock(idx, { columns: Number(v) as 2 | 3 })
                                    }
                                  >
                                    <SelectTrigger data-testid={`select-generic-block-cards-columns-${idx}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="2">2 columns</SelectItem>
                                      <SelectItem value="3">3 columns</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={block.ordered ?? true}
                                    onCheckedChange={(v) =>
                                      updateBlock(idx, { ordered: v })
                                    }
                                    data-testid={`switch-generic-block-steps-ordered-${idx}`}
                                  />
                                  <Label className="text-xs">Numbered steps</Label>
                                </div>
                              )}
                              {(block.type === "cards"
                                ? (block.cards ?? [])
                                : (block.items ?? [])
                              ).map((item, itemIdx, arr) => {
                                const listKey = block.type === "cards" ? "cards" as const : "items" as const;
                                return (
                                  <div
                                    key={itemIdx}
                                    className="border rounded p-2 space-y-1.5 bg-background"
                                    data-testid={`generic-block-${idx}-item-${itemIdx}`}
                                  >
                                    <div className="flex items-center gap-1">
                                      <Input
                                        value={item.title}
                                        onChange={(e) =>
                                          updateChildItem(idx, listKey, itemIdx, {
                                            title: e.target.value,
                                          })
                                        }
                                        placeholder="Item title"
                                        data-testid={`input-generic-block-${idx}-item-title-${itemIdx}`}
                                      />
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled={itemIdx === 0}
                                        onClick={() => moveChildItem(idx, listKey, itemIdx, -1)}
                                        aria-label="Move item up"
                                        data-testid={`button-generic-block-${idx}-item-up-${itemIdx}`}
                                      >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled={itemIdx === arr.length - 1}
                                        onClick={() => moveChildItem(idx, listKey, itemIdx, 1)}
                                        aria-label="Move item down"
                                        data-testid={`button-generic-block-${idx}-item-down-${itemIdx}`}
                                      >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => removeChildItem(idx, listKey, itemIdx)}
                                        aria-label="Remove item"
                                        data-testid={`button-generic-block-${idx}-item-remove-${itemIdx}`}
                                      >
                                        <X className="w-3.5 h-3.5 text-destructive" />
                                      </Button>
                                    </div>
                                    <Textarea
                                      rows={2}
                                      value={item.body}
                                      onChange={(e) =>
                                        updateChildItem(idx, listKey, itemIdx, {
                                          body: e.target.value,
                                        })
                                      }
                                      placeholder="Item body"
                                      data-testid={`input-generic-block-${idx}-item-body-${itemIdx}`}
                                    />
                                  </div>
                                );
                              })}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  addChildItem(
                                    idx,
                                    block.type === "cards" ? "cards" : "items",
                                  )
                                }
                                data-testid={`button-generic-block-${idx}-add-item`}
                              >
                                <Plus className="w-3.5 h-3.5 mr-1" />
                                Add {block.type === "cards" ? "card" : "step"}
                              </Button>
                            </div>
                          )}
                          {block.type === "link" && (
                            <div className="grid grid-cols-3 gap-2">
                              <div className="col-span-2">
                                <Label className="text-xs">URL</Label>
                                <Input
                                  value={block.url ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { url: e.target.value })
                                  }
                                  placeholder="https://…"
                                  data-testid={`input-generic-block-link-url-${idx}`}
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Style</Label>
                                <Select
                                  value={block.style ?? "button"}
                                  onValueChange={(v) =>
                                    updateBlock(idx, { style: v as "button" | "text" })
                                  }
                                >
                                  <SelectTrigger data-testid={`select-generic-block-link-style-${idx}`}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="button">Button</SelectItem>
                                    <SelectItem value="text">Text link</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="col-span-3">
                                <Label className="text-xs">Label</Label>
                                <Input
                                  value={block.label ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { label: e.target.value })
                                  }
                                  placeholder="Open the worksheet"
                                  data-testid={`input-generic-block-link-label-${idx}`}
                                />
                              </div>
                            </div>
                          )}
                          {block.type === "field" && (
                            <div className="space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label className="text-xs">Field key (unique, not "notes")</Label>
                                  <Input
                                    value={block.fieldKey ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { fieldKey: e.target.value })
                                    }
                                    placeholder="my-field-key"
                                    data-testid={`input-generic-block-field-key-${idx}`}
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs">Label</Label>
                                  <AnswerText rows={1} library={linkSources} insert={value=>updateBlock(idx,{label:value})}
                                    value={block.label ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { label: e.target.value })
                                    }
                                    data-testid={`input-generic-block-field-label-${idx}`}
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs">Placeholder (optional)</Label>
                                  <Input
                                    value={block.placeholder ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { placeholder: e.target.value })
                                    }
                                    data-testid={`input-generic-block-field-placeholder-${idx}`}
                                  />
                                </div>
                                <div className="flex items-center gap-2 pt-5">
                                  <Switch
                                    checked={block.multiline ?? true}
                                    onCheckedChange={(v) =>
                                      updateBlock(idx, { multiline: v })
                                    }
                                    data-testid={`switch-generic-block-field-multiline-${idx}`}
                                  />
                                  <Label className="text-xs">Multiline</Label>
                                </div>
                              </div>
                              <div>
                                <Label className="text-xs">Help text (optional)</Label>
                                <RichTextEditor library={linkSources}
                                  value={block.helpText ?? ""}
                                  onChange={(html) =>
                                    updateBlock(idx, { helpText: html })
                                  }
                                  placeholder="Shown between the label and the input…"
                                  minHeight={60}
                                  testId={`input-generic-block-field-help-${idx}`}
                                />
                              </div>
                              <div>
                                <Label className="text-xs">
                                  Starting text (optional)
                                </Label>
                                <AnswerText library={linkSources} insert={value=>updateBlock(idx,{prefill:value})}
                                  value={block.prefill ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { prefill: e.target.value })
                                  }
                                  placeholder="Pre-fills the field. Use {{section-id:field-key}} to insert the participant's answer from another section."
                                  rows={2}
                                  data-testid={`input-generic-block-field-prefill-${idx}`}
                                />
                                <p className="text-[11px] text-muted-foreground mt-1">
                                  {"Placeholders like {{section-id:field-key}} are replaced with that participant's saved answer (empty if they haven't answered)."}
                                </p>
                              </div>
                            </div>
                          )}
                          {block.type === "form" && (
                            <div className="space-y-3">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label className="text-xs">Copy button label</Label>
                                  <Input
                                    value={block.buttonLabel ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { buttonLabel: e.target.value })
                                    }
                                    placeholder="Copy Full Prompt"
                                    data-testid={`input-generic-block-form-button-${idx}`}
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs">Copy style</Label>
                                  <Select
                                    value={block.copyStyle ?? "labeled"}
                                    onValueChange={(v) =>
                                      updateBlock(idx, {
                                        copyStyle: v as "labeled" | "joined",
                                      })
                                    }
                                  >
                                    <SelectTrigger
                                      data-testid={`select-generic-block-form-style-${idx}`}
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="labeled">
                                        Labeled — "Label: answer" per line
                                      </SelectItem>
                                      <SelectItem value="joined">
                                        Joined — answers only, one paragraph
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                              <div>
                                <Label className="text-xs">
                                  Assembly template (optional)
                                </Label>
                                <AnswerText library={linkSources} localFields={block.fields} insert={value=>updateBlock(idx,{template:value})}
                                  value={block.template ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { template: e.target.value })
                                  }
                                  placeholder={"This is {field-1} and that is {field-2}."}
                                  rows={3}
                                  data-testid={`input-generic-block-form-template-${idx}`}
                                />
                                <p className="text-[11px] text-muted-foreground mt-1">
                                  {"Controls how answers assemble in the live preview box. Reference fields by field key in single braces, e.g. {field-1}. Empty fields resolve to nothing (no braces shown). Leave blank to assemble with the copy style above."}
                                </p>
                              </div>
                              <div className="border rounded-md p-2 space-y-2 bg-muted/30">
                                <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                                  Layout &amp; responses
                                </span>
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={block.cardLayout ?? false}
                                    onCheckedChange={(v) =>
                                      updateBlock(idx, { cardLayout: v })
                                    }
                                    data-testid={`switch-generic-block-form-cardlayout-${idx}`}
                                  />
                                  <Label className="text-xs">
                                    Card layout — each field in its own bordered card (6 Ways worksheet style)
                                  </Label>
                                </div>
                                <div>
                                  <Label className="text-xs">Form name (shown in Responses tab)</Label>
                                  <Input
                                    value={block.formName ?? ""}
                                    onChange={(e) =>
                                      updateBlock(idx, { formName: e.target.value })
                                    }
                                    placeholder="e.g. 6 Ways Worksheet"
                                    data-testid={`input-generic-block-form-name-${idx}`}
                                  />
                                </div>
                                <div className="flex items-start gap-2">
                                  <Checkbox
                                    id={`form-show-prompt-box-${idx}`}
                                    checked={block.showPromptBox ?? true}
                                    onCheckedChange={(v) =>
                                      updateBlock(idx, { showPromptBox: v === true })
                                    }
                                    data-testid={`checkbox-form-show-prompt-box-${idx}`}
                                  />
                                  <Label
                                    htmlFor={`form-show-prompt-box-${idx}`}
                                    className="text-xs font-normal leading-snug"
                                  >
                                    Show copy box — the dark 'Your prompt' box with the assembled text
                                  </Label>
                                </div>
                                {(block.showPromptBox ?? true) && (
                                  <div>
                                    <Label className="text-xs">Box label (leave blank for no label)</Label>
                                    <Input
                                      value={block.boxLabel ?? "Your prompt"}
                                      onChange={(e) =>
                                        updateBlock(idx, { boxLabel: e.target.value })
                                      }
                                      data-testid={`input-form-box-label-${idx}`}
                                    />
                                  </div>
                                )}
                                <div className="flex items-start gap-2">
                                  <Checkbox
                                    id={`form-show-copy-button-${idx}`}
                                    checked={block.showCopyButton ?? block.showPromptBox ?? true}
                                    onCheckedChange={(v) =>
                                      updateBlock(idx, { showCopyButton: v === true })
                                    }
                                    data-testid={`checkbox-form-show-copy-button-${idx}`}
                                  />
                                  <Label
                                    htmlFor={`form-show-copy-button-${idx}`}
                                    className="text-xs font-normal leading-snug"
                                  >
                                    Show Copy button
                                  </Label>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={block.collectResponses ?? false}
                                    onCheckedChange={(v) =>
                                      updateBlock(idx, { collectResponses: v })
                                    }
                                    data-testid={`switch-generic-block-form-collect-${idx}`}
                                  />
                                  <Label className="text-xs">
                                    Collect responses — adds a Submit button that sends the assembled text to you
                                  </Label>
                                </div>
                                {(block.collectResponses ?? false) && (
                                  <div className="flex items-center gap-2">
                                    <Switch
                                      checked={block.responsesOpen ?? true}
                                      onCheckedChange={(v) =>
                                        updateBlock(idx, { responsesOpen: v })
                                      }
                                      data-testid={`switch-generic-block-form-open-${idx}`}
                                    />
                                    <Label className="text-xs">
                                      Submissions open — turn off to show "Submissions closed"
                                    </Label>
                                  </div>
                                )}
                                {(block.collectResponses ?? false) && (
                                  <div className="flex items-center gap-2">
                                    <Checkbox
                                      checked={block.oneSubmissionOnly ?? false}
                                      onCheckedChange={(v) =>
                                        updateBlock(idx, { oneSubmissionOnly: v === true })
                                      }
                                      data-testid={`checkbox-one-submission-${idx}`}
                                    />
                                    <Label className="text-xs">
                                      One submission only — participants can't change their answer after submitting
                                    </Label>
                                  </div>
                                )}
                              </div>
                              <div className="space-y-2">
                                {(block.fields ?? []).map((field, fIdx) => {
                                  const fieldCount = (block.fields ?? []).length;
                                  return (
                                    <div
                                      key={fIdx}
                                      className="border rounded-md p-2 space-y-2 bg-background"
                                      data-testid={`generic-block-form-field-${idx}-${fIdx}`}
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                                          Field {fIdx + 1}
                                        </span>
                                        <div className="flex items-center gap-1">
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6"
                                            disabled={fIdx === 0}
                                            onClick={() => moveFormField(idx, fIdx, -1)}
                                            data-testid={`button-form-field-up-${idx}-${fIdx}`}
                                            aria-label="Move field up"
                                          >
                                            <ArrowUp className="w-3 h-3" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6"
                                            disabled={fIdx === fieldCount - 1}
                                            onClick={() => moveFormField(idx, fIdx, 1)}
                                            data-testid={`button-form-field-down-${idx}-${fIdx}`}
                                            aria-label="Move field down"
                                          >
                                            <ArrowDown className="w-3 h-3" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6"
                                            disabled={fieldCount <= 1}
                                            onClick={() => removeFormField(idx, fIdx)}
                                            data-testid={`button-form-field-remove-${idx}-${fIdx}`}
                                            aria-label="Remove field"
                                          >
                                            <X className="w-3 h-3 text-destructive" />
                                          </Button>
                                        </div>
                                      </div>
                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <Label className="text-xs">
                                            Field key (unique, not "notes")
                                          </Label>
                                          <Input
                                            value={field.fieldKey ?? ""}
                                            onChange={(e) =>
                                              updateFormField(idx, fIdx, {
                                                fieldKey: e.target.value,
                                              })
                                            }
                                            placeholder="my-field-key"
                                            data-testid={`input-form-field-key-${idx}-${fIdx}`}
                                          />
                                        </div>
                                        <div>
                                          <Label className="text-xs">Label</Label>
                                          <AnswerText rows={1} library={linkSources} insert={value=>updateFormField(idx,fIdx,{label:value})}
                                            value={field.label ?? ""}
                                            onChange={(e) =>
                                              updateFormField(idx, fIdx, {
                                                label: e.target.value,
                                              })
                                            }
                                            data-testid={`input-form-field-label-${idx}-${fIdx}`}
                                          />
                                        </div>
                                        <div>
                                          <Label className="text-xs">
                                            Placeholder (optional)
                                          </Label>
                                          <Input
                                            value={field.placeholder ?? ""}
                                            onChange={(e) =>
                                              updateFormField(idx, fIdx, {
                                                placeholder: e.target.value,
                                              })
                                            }
                                            data-testid={`input-form-field-placeholder-${idx}-${fIdx}`}
                                          />
                                        </div>
                                        {(block.cardLayout ?? false) && (
                                          <div>
                                            <Label className="text-xs">
                                              Heading (card layout, optional)
                                            </Label>
                                            <Input
                                              value={field.heading ?? ""}
                                              onChange={(e) =>
                                                updateFormField(idx, fIdx, {
                                                  heading: e.target.value,
                                                })
                                              }
                                              placeholder="Bold line under the label pill"
                                              data-testid={`input-form-field-heading-${idx}-${fIdx}`}
                                            />
                                          </div>
                                        )}
                                        <div className="flex items-center gap-2 pt-5">
                                          <Switch
                                            checked={field.multiline ?? true}
                                            onCheckedChange={(v) =>
                                              updateFormField(idx, fIdx, { multiline: v })
                                            }
                                            data-testid={`switch-form-field-multiline-${idx}-${fIdx}`}
                                          />
                                          <Label className="text-xs">Multiline</Label>
                                        </div>
                                      </div>
                                      <div className="flex items-start gap-2">
                                        <Checkbox
                                          id={`form-field-identifier-${idx}-${fIdx}`}
                                          checked={field.identifier ?? false}
                                          onCheckedChange={(v) =>
                                            updateFormField(idx, fIdx, { identifier: v === true })
                                          }
                                          data-testid={`checkbox-form-field-identifier-${idx}-${fIdx}`}
                                        />
                                        <Label
                                          htmlFor={`form-field-identifier-${idx}-${fIdx}`}
                                          className="text-xs font-normal leading-snug"
                                        >
                                          Identifier — show on the response card, exclude from copied text
                                        </Label>
                                      </div>
                                      <div>
                                        <Label className="text-xs">
                                          Help text (optional)
                                        </Label>
                                        <RichTextEditor library={linkSources}
                                          value={field.helpText ?? ""}
                                          onChange={(html) =>
                                            updateFormField(idx, fIdx, {
                                              helpText: html,
                                            })
                                          }
                                          placeholder="Shown between the label and the input…"
                                          minHeight={60}
                                          testId={`input-form-field-help-${idx}-${fIdx}`}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => addFormField(idx)}
                                  data-testid={`button-form-field-add-${idx}`}
                                >
                                  <Plus className="w-3.5 h-3.5 mr-1" /> Add field
                                </Button>
                              </div>
                            </div>
                          )}
                          {block.type === "poll" && (
                            <PollBlockEditor
                              idx={idx}
                              block={block}
                              hasResponses={count>0} blocks={genForm.contentBlocks}
                              onChange={(patch) => updateBlock(idx, patch)}
                            />
                          )}
                          {block.type === "download" && (
                            <div className="space-y-2">
                              {!editingGeneric ? (
                                <div className="text-xs text-muted-foreground border rounded-md p-2">
                                  Save this section first, then attach files to
                                  it (paperclip button on the section row) to
                                  pick one here.
                                </div>
                              ) : editorFiles.length === 0 ? (
                                <div className="text-xs text-muted-foreground border rounded-md p-2">
                                  No files attached to this section yet. Use the
                                  paperclip button on the section row to upload
                                  files, then reopen this editor.
                                </div>
                              ) : (
                                <div>
                                  <Label className="text-xs">File</Label>
                                  <Select
                                    value={block.fileId ? String(block.fileId) : ""}
                                    onValueChange={(v) => {
                                      const f = editorFiles.find(
                                        (x) => String(x.id) === v,
                                      );
                                      updateBlock(idx, {
                                        fileId: Number(v),
                                        // Default the button label to the
                                        // filename unless the admin already
                                        // typed one.
                                        label:
                                          (block.label ?? "").trim() !== ""
                                            ? block.label
                                            : f?.filename ?? "",
                                      });
                                    }}
                                  >
                                    <SelectTrigger
                                      data-testid={`select-download-file-${idx}`}
                                    >
                                      <SelectValue placeholder="Pick a file…" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {editorFiles.map((f) => (
                                        <SelectItem
                                          key={f.id}
                                          value={String(f.id)}
                                        >
                                          {f.filename}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              )}
                              <div>
                                <Label className="text-xs">
                                  Button label (optional)
                                </Label>
                                <Input
                                  value={block.label ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { label: e.target.value })
                                  }
                                  placeholder="Download"
                                  data-testid={`input-download-label-${idx}`}
                                />
                              </div>
                            </div>
                          )}
                          {block.type === "image" && (
                            <div className="space-y-2">
                              {!editingGeneric ? (
                                <div className="text-xs text-muted-foreground border rounded-md p-2">
                                  Save this section first, then attach images to
                                  it (paperclip button on the section row) to
                                  pick one here.
                                </div>
                              ) : editorFiles.filter((f) =>
                                  (f.mimeType ?? "").startsWith("image/"),
                                ).length === 0 ? (
                                <div className="text-xs text-muted-foreground border rounded-md p-2">
                                  No images attached to this section yet. Use the
                                  paperclip button on the section row to upload
                                  images, then reopen this editor.
                                </div>
                              ) : (
                                <div>
                                  <Label className="text-xs">Image</Label>
                                  <Select
                                    value={block.fileId ? String(block.fileId) : ""}
                                    onValueChange={(v) =>
                                      updateBlock(idx, { fileId: Number(v) })
                                    }
                                  >
                                    <SelectTrigger
                                      data-testid={`select-image-file-${idx}`}
                                    >
                                      <SelectValue placeholder="Pick an image…" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {editorFiles
                                        .filter((f) =>
                                          (f.mimeType ?? "").startsWith("image/"),
                                        )
                                        .map((f) => (
                                          <SelectItem
                                            key={f.id}
                                            value={String(f.id)}
                                          >
                                            {f.filename}
                                          </SelectItem>
                                        ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              )}
                              <div>
                                <Label className="text-xs">Max width (px)</Label>
                                <Input
                                  type="number"
                                  min={1}
                                  value={block.width ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, {
                                      width:
                                        e.target.value === ""
                                          ? undefined
                                          : Math.max(
                                              1,
                                              Math.round(Number(e.target.value)),
                                            ),
                                    })
                                  }
                                  placeholder="800"
                                  data-testid={`input-image-width-${idx}`}
                                />
                                <p className="text-[11px] text-muted-foreground mt-1">
                                  Maximum width on a wide screen. The image
                                  shrinks to fit narrower screens and never
                                  exceeds the content column.
                                </p>
                              </div>
                              <div>
                                <Label className="text-xs">Alignment</Label>
                                <Select
                                  value={block.alignment ?? "center"}
                                  onValueChange={(v) =>
                                    updateBlock(idx, {
                                      alignment: v as "left" | "center" | "right",
                                    })
                                  }
                                >
                                  <SelectTrigger
                                    data-testid={`select-image-align-${idx}`}
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="left">Left</SelectItem>
                                    <SelectItem value="center">Center</SelectItem>
                                    <SelectItem value="right">Right</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div>
                                <Label className="text-xs">Caption (optional)</Label>
                                <Input
                                  value={block.caption ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { caption: e.target.value })
                                  }
                                  placeholder="Shown beneath the image"
                                  data-testid={`input-image-caption-${idx}`}
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Alt text (optional)</Label>
                                <Input
                                  value={block.altText ?? ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { altText: e.target.value })
                                  }
                                  placeholder="Description for screen readers"
                                  data-testid={`input-image-alt-${idx}`}
                                />
                              </div>
                            </div>
                          )}
                          </>}
                        </div>
                        {addHere(idx+1)}
                      </Fragment>;
                    })}
                    {!genForm.contentBlocks.length&&addHere(0)}
                  </div>
                </div>
                <aside className={`${previewOnly?'':'hidden lg:block'} lg:w-[46%] w-full border-l overflow-auto bg-background px-6 py-5`}>
                  <h3 className="text-xs uppercase tracking-widest font-bold text-muted-foreground mb-5">Preview</h3>
                  <SectionPreview draft={genForm} library={linkSources}/>
                </aside></div>
                {insertAt!==undefined&&<BlockPicker choose={addBlock} close={()=>setInsertAt(undefined)}/>}
                {historyOpen&&editor.data&&<VersionDialog busy={updateGenMut.isPending} versions={editor.data.versions} fileIds={editor.data.fileIds} library={library} close={()=>setHistoryOpen(false)} restore={id=>submitGeneric(id)}/>}
                {warning&&<AnswerWarning messages={warning.messages} close={()=>setWarning(undefined)} busy={updateGenMut.isPending} confirm={()=>submitGeneric(warning.version,warning.messages)}/>}
                <DialogFooter className="px-6 pb-6 pt-2 shrink-0 border-t bg-background">
                  <Button variant="ghost" onClick={() => setGenOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={()=>submitGeneric()}
                    disabled={createGenMut.isPending || updateGenMut.isPending}
                    data-testid="button-save-generic"
                  >
                    {editingGeneric ? "Save changes" : "Create"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" data-testid="button-unlock-all">
                  <Unlock className="w-4 h-4 mr-2" />
                  Unlock all sections
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Unlock every section for everyone?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Every active participant in this cohort will instantly have
                    every visible section unlocked. Use this to open the room
                    near the end of a workshop.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={unlockAll}>
                    Unlock everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button
              onClick={save}
              disabled={!dirty || bulkMut.isPending}
              data-testid="button-save-sections"
            >
              <Save className="w-4 h-4 mr-2" />
              {dirty ? "Save changes" : "Saved"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {!groupsConverted && !sectionsQ.isLoading && (
            <div className="text-xs rounded-md border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2" data-testid="sections-unconverted-banner">
              This cohort has not been converted to groups yet; the list is read-only until
              the startup conversion succeeds (check the server log).
            </div>
          )}
          {sectionsQ.isLoading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : groupHeadings.length === 0 ? (
            <div className="text-sm text-muted-foreground italic" data-testid="text-no-groups">
              This cohort has no groups yet. Add a group below, then add sections to it.
            </div>
          ) : (
            groupHeadings.map((gh) => {
              const lvl = gh.id;
              const collapsed = !!collapsedLevels[lvl];
              const list = grouped.get(lvl) ?? [];
              const count = list.length;
              return (
              <div key={lvl} data-testid={`group-section-${lvl}`}>
                <button
                  type="button"
                  onClick={() => toggleLevel(lvl)}
                  className="flex items-center gap-2 w-full text-left mb-2 group"
                  data-testid={`group-toggle-${lvl}`}
                  aria-expanded={!collapsed}
                >
                  {collapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                  <span className="text-xs uppercase tracking-widest text-muted-foreground group-hover:text-foreground">
                    {gh.name} — {count}
                  </span>
                  {lvl !== NO_TOPIC_KEY && (
                    <Badge
                      variant={gh.isOpen ? "default" : "secondary"}
                      className="text-[10px] ml-1"
                      data-testid={`badge-group-open-${lvl}`}
                    >
                      {gh.isOpen ? "Open" : "Locked"}
                    </Badge>
                  )}
                </button>
                {collapsed ? null : count === 0 ? (
                  <div className="text-sm text-muted-foreground italic">
                    No sections in this group.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {list.map((r) => {
                      const idx = rows.findIndex((x) => x.id === r.id);
                      const title = titleFor(r);
                      const isGeneric = r.sectionId.startsWith("generic_");
                      return (
                        <div
                          key={r.id}
                          className="border rounded-md p-3 grid grid-cols-12 gap-2 items-center"
                          data-testid={`row-section-${r.sectionId}`}
                        >
                          <div className="col-span-1 flex flex-col gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => moveWithinLevel(r.id, -1)}
                              data-testid={`button-up-${r.sectionId}`}
                            >
                              <ArrowUp className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => moveWithinLevel(r.id, 1)}
                              data-testid={`button-down-${r.sectionId}`}
                            >
                              <ArrowDown className="w-4 h-4" />
                            </Button>
                          </div>
                          <div className="col-span-3 min-w-0">
                            <div className="font-medium truncate">{title}</div>
                            <div className="text-xs text-muted-foreground font-mono truncate">
                              {r.sectionId}
                            </div>
                            {isGeneric && (
                              <Badge variant="outline" className="text-[10px] mt-1">
                                Generic
                              </Badge>
                            )}
                          </div>
                          <div className="col-span-2">
                            <Label className="text-xs">Display name</Label>
                            <Input
                              value={r.displayName ?? ""}
                              placeholder={title}
                              onChange={(e) =>
                                update(idx, { displayName: e.target.value || null })
                              }
                              data-testid={`input-display-${r.sectionId}`}
                            />
                          </div>
                          <div className="col-span-2">
                            <Label className="text-xs">Unlock code</Label>
                            <Input
                              value={r.code ?? ""}
                              onChange={(e) =>
                                update(idx, { code: e.target.value || null })
                              }
                              data-testid={`input-code-${r.sectionId}`}
                            />
                          </div>
                          <div className="col-span-1">
                            <Label className="text-xs">Group</Label>
                            <Select
                              value={r.groupId != null ? String(r.groupId) : ""}
                              onValueChange={(v) => changeGroup(r.id, Number(v))}
                            >
                              <SelectTrigger data-testid={`select-group-${r.sectionId}`} title={groupName(r.groupId)}>
                                <SelectValue placeholder="Group" />
                              </SelectTrigger>
                              <SelectContent>
                                {groups.map((g) => (
                                  <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="col-span-2 flex items-center gap-3 justify-end pt-3">
                            <label className="flex items-center gap-1 text-xs">
                              <Switch
                                checked={r.codeActive}
                                onCheckedChange={(v) => update(idx, { codeActive: v })}
                                data-testid={`switch-codeactive-${r.sectionId}`}
                              />
                              Requires code
                            </label>
                          </div>
                          <div className="col-span-1 flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setFilesDialogFor({
                                  sectionId: r.sectionId,
                                  title,
                                })
                              }
                              title="Manage files"
                              data-testid={`button-files-${r.sectionId}`}
                            >
                              <Paperclip className="w-4 h-4" />
                            </Button>
                            {isGeneric && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  const g = generics.find(
                                    (x) =>
                                      `generic_${x.id}` === r.sectionId,
                                  );
                                  if (g) openEditGeneric(g);
                                }}
                                data-testid={`button-edit-generic-${r.sectionId}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                            )}
                            {!isGeneric && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setMakeEditableTarget(r)}
                                disabled={dirty || makeEditableMut.isPending}
                                title={
                                  dirty
                                    ? "Save your changes first"
                                    : "Make editable (copy into the library)"
                                }
                                data-testid={`button-make-editable-${r.sectionId}`}
                              >
                                <PenLine className="w-4 h-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => duplicateRow(r)}
                              title="Duplicate section"
                              data-testid={`button-duplicate-${r.sectionId}`}
                            >
                              <Copy className="w-4 h-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  data-testid={`button-remove-${r.sectionId}`}
                                >
                                  <Trash2 className="w-4 h-4 text-destructive" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Remove from this group?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    "{title}" will be removed from{" "}
                                    {groupName(r.groupId)} in this cohort only. The section
                                    itself is not deleted.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => removeRow(r.id)}
                                    data-testid={`button-confirm-remove-${r.sectionId}`}
                                  >
                                    Yes, remove
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              );
            })
          )}
          {!sectionsQ.isLoading && (
            <div className="border-t pt-4" data-testid="sections-groups-area">
              <button
                type="button"
                className="flex items-center gap-2 text-sm font-medium"
                onClick={() => setGroupsEditorOpen((v) => !v)}
                aria-expanded={groupsEditorOpen}
                data-testid="button-toggle-groups-editor"
              >
                {groupsEditorOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                Manage groups
                <span className="text-xs font-normal text-muted-foreground">
                  (add, rename, reorder, open/lock)
                </span>
              </button>
              {groupsEditorOpen && (
                <div className="mt-3">
                  <CohortGroupsEditor cohortId={cohortId} compact />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {(generics.length > 0 || topics.length > 0) && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Section library</CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTopicsEditorOpen((v) => !v)}
              aria-expanded={topicsEditorOpen}
              data-testid="button-toggle-topics-editor"
            >
              {topicsEditorOpen ? "Done with topics" : "Manage topics"}
            </Button>
          </CardHeader>
          <CardContent>
            <Input
              type="search"
              className="mb-4"
              aria-label="Search sections by title or cohort name"
              placeholder="Search by title or cohort name"
              data-testid="library-search"
              value={librarySearch}
              onChange={e => { setLibrarySearch(e.target.value); setSearchCollapsed({}); }}
            />
            {topicsEditorOpen && (
              <div className="mb-4 rounded-md border bg-muted/30 p-3">
                <div className="text-xs text-muted-foreground mb-2">
                  Topics are the headings the library is filed under. A topic can be deleted only when it has no sections.
                </div>
                <LibraryTopicsEditor />
              </div>
            )}
            <div className="space-y-3">
              {libraryTopicOrder.map((topic) => {
                const lvl = topic.id;
                const group = libraryByTopic.get(lvl) ?? [];
                if (group.length === 0) return null;
                const collapsed = Boolean((searchTerm ? searchCollapsed : collapsedLibLevels)[lvl]);
                return (
                  <div key={lvl}>
                    <button
                      type="button"
                      className="w-full flex items-center gap-2 py-1.5 text-left"
                      onClick={() => searchTerm ? setSearchCollapsed(prev => ({ ...prev, [lvl]: !collapsed })) : toggleLibLevel(lvl)}
                      aria-expanded={!collapsed}
                      data-testid={`library-topic-toggle-${lvl}`}
                    >
                      {collapsed ? (
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      )}
                      <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                        {topic.name} — {group.length}
                      </span>
                    </button>
                    {!collapsed && (
                      <div className="space-y-2 mt-1">
                        {group.map((g) => {
                          const sectionId = `generic_${g.id}`;
                          const alreadyInCohort = rows.some(
                            (r) => r.sectionId === sectionId,
                          );
                          return (
                            <div
                              key={g.id}
                              className="flex items-center justify-between p-2 border rounded-md"
                              data-testid={`generic-library-row-${g.id}`}
                            >
                              <div className="min-w-0">
                                <div className="font-medium">{g.title}</div>
                                <div className="text-sm text-muted-foreground break-words">{usageLabel(g.id)}</div>
                                <div className="text-xs text-muted-foreground font-mono">
                                  generic_{g.id}
                                  {g.slug ? ` · ${g.slug}` : ""} ·{" "}
                                  {g.sectionType}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {!alreadyInCohort && genericsQ.data?.uploadedIds?.includes(g.id) && (
                                  <Button variant="ghost" size="icon" aria-label={`Edit ${g.title}`}
                                    data-testid={`button-edit-library-${g.id}`} onClick={() => openEditGeneric(g)}>
                                    <Pencil className="w-4 h-4" />
                                  </Button>
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setViewingGeneric(g)}
                                  data-testid={`button-view-generic-${g.id}`}
                                >
                                  <Eye className="w-4 h-4 mr-1.5" />
                                  View
                                </Button>
                                {alreadyInCohort ? (
                                  <Badge
                                    className="text-xs bg-green-100 text-green-800 border border-green-300 hover:bg-green-100"
                                    data-testid={`badge-in-cohort-${g.id}`}
                                  >
                                    In this cohort
                                  </Badge>
                                ) : (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={!groupsConverted}
                                        data-testid={`button-add-to-cohort-${g.id}`}
                                      >
                                        <Plus className="w-4 h-4 mr-1.5" />
                                        Add to group…
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuLabel>Add to group</DropdownMenuLabel>
                                      <DropdownMenuSeparator />
                                      {groups.length === 0 ? (
                                        <DropdownMenuItem disabled>
                                          No groups yet — add one under “Manage groups”.
                                        </DropdownMenuItem>
                                      ) : (
                                        groups.map((gr) => (
                                          <DropdownMenuItem
                                            key={gr.id}
                                            onSelect={() => addGenericToGroup(g, gr.id)}
                                            data-testid={`menu-add-to-group-${g.id}-${gr.id}`}
                                          >
                                            {gr.name}
                                            {gr.isOpen ? "" : " (locked)"}
                                          </DropdownMenuItem>
                                        ))
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => trashGeneric(g)}
                                  title={
                                    (usageByGeneric.get(g.id)?.length ?? 0) > 0
                                      ? "Archive (in use by cohorts)"
                                      : "Delete permanently"
                                  }
                                  data-testid={`button-delete-generic-${g.id}`}
                                >
                                  <Trash2 className="w-4 h-4 text-destructive" />
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {activeLibrary.length === 0 && (
                <div className="text-sm text-muted-foreground italic">
                  {searchTerm ? "No matching active sections." : "No sections in the library."}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {archivedLibrary.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <button
              type="button"
              className="w-full flex items-center gap-2 text-left"
              onClick={() => searchTerm ? setSearchCollapsed(prev => ({ ...prev, 0: !prev[0] })) : setArchivedCollapsed(v => !v)}
              aria-expanded={searchTerm ? !searchCollapsed[0] : !archivedCollapsed}
              data-testid="archived-sections-toggle"
            >
              {(searchTerm ? searchCollapsed[0] : archivedCollapsed) ? (
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              )}
              <CardTitle className="text-base">
                Archived Sections — {archivedLibrary.length}
              </CardTitle>
            </button>
          </CardHeader>
          {(searchTerm ? !searchCollapsed[0] : !archivedCollapsed) && (
            <CardContent>
              <div className="space-y-2">
                {archivedLibrary.map((g) => {
                  const usage = usageByGeneric.get(g.id) ?? [];
                  const whereOpen = whereOpenFor === g.id;
                  return (
                    <div key={g.id}>
                      <div
                        className="flex items-center justify-between p-2 border rounded-md"
                        data-testid={`archived-row-${g.id}`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium">{g.title}</div>
                          <div className="text-sm text-muted-foreground break-words">{usageLabel(g.id)}</div>
                          <div className="text-xs text-muted-foreground font-mono">
                            generic_{g.id}
                            {g.slug ? ` · ${g.slug}` : ""} · {g.sectionType}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setWhereOpenFor(whereOpen ? null : g.id)
                            }
                            data-testid={`button-where-used-${g.id}`}
                          >
                            <MapPin className="w-4 h-4 mr-1.5" />
                            Where it's used
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setArchived(g, false)}
                            data-testid={`button-restore-generic-${g.id}`}
                          >
                            <RotateCcw className="w-4 h-4 mr-1.5" />
                            Restore
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setConfirmDeleteText("");
                              setConfirmDeleteFor(g);
                            }}
                            title="Delete permanently"
                            data-testid={`button-delete-archived-${g.id}`}
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                      {whereOpen && (
                        <div
                          className="mt-1 ml-4 border rounded-md p-3 bg-muted/30"
                          data-testid={`panel-where-used-${g.id}`}
                        >
                          <div className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">
                            Attached to {usage.length}{" "}
                            {usage.length === 1 ? "cohort" : "cohorts"}
                          </div>
                          {usage.length === 0 ? (
                            <div className="text-sm text-muted-foreground italic">
                              Not attached to any cohort.
                            </div>
                          ) : (
                            <div className="max-h-40 overflow-y-auto space-y-1">
                              {usage.map((u, i) => (
                                <div
                                  key={`${u.cohortId}-${i}`}
                                  className="text-sm flex items-center justify-between gap-2 pr-1"
                                >
                                  <span className="truncate">
                                    {u.cohortName}
                                  </span>
                                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                                    {u.groupName}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* Type-to-confirm permanent delete (only offered for sections not
          attached to any cohort, or from the Archived Sections area). */}
      <Dialog
        open={confirmDeleteFor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmDeleteFor(null);
            setConfirmDeleteText("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Permanently delete section?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Type <span className="font-mono font-bold">delete</span> to
              permanently remove "{confirmDeleteFor?.title}". This also
              removes it from any cohort that still has it and cannot be
              undone.
            </p>
            <Input
              value={confirmDeleteText}
              onChange={(e) => setConfirmDeleteText(e.target.value)}
              placeholder="delete"
              data-testid="input-confirm-delete"
            />
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setConfirmDeleteFor(null);
                setConfirmDeleteText("");
              }}
              data-testid="button-cancel-confirm-delete"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={confirmDeleteText.trim().toLowerCase() !== "delete"}
              onClick={() => {
                if (confirmDeleteFor) deleteGeneric(confirmDeleteFor);
                setConfirmDeleteFor(null);
                setConfirmDeleteText("");
              }}
              data-testid="button-confirm-delete"
            >
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Read-only preview dialog. Editing happens from the main section
          list (each level row has its own Edit pencil), so this is just a
          quick "what's in this section?" peek. */}
      <Dialog
        open={viewingGeneric !== null}
        onOpenChange={(open) => !open && setViewingGeneric(null)}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
            <DialogTitle data-testid="dialog-view-generic-title">
              {viewingGeneric?.title ?? "Generic section preview"}
            </DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto px-6 py-2 flex-1 min-h-0 space-y-4">
            {viewingGeneric&&<SectionPreview draft={viewingGeneric} library={library}/>}
          </div>
          <DialogFooter className="px-6 pb-6 pt-2 shrink-0 border-t bg-background">
            <Button
              variant="ghost"
              onClick={() => setViewingGeneric(null)}
              data-testid="button-close-view-generic"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {filesDialogFor && (
        <SectionFilesDialog
          open={true}
          onOpenChange={(o) => {
            if (!o) setFilesDialogFor(null);
          }}
          sectionId={filesDialogFor.sectionId}
          sectionTitle={filesDialogFor.title}
        />
      )}
    </div>
  );
}
