import { useState, useEffect, useRef, useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useGetNotes, getGetNotesQueryKey } from "@workspace/api-client-react";

import { useSectionSave } from "./use-section-saves";
import { getSession } from "@/lib/auth";
const PREFIX = (import.meta as any).env?.BASE_URL?.replace(/\/$/, "") ?? "";

// Module-level cache: survives component unmount/remount during tab switches.
const pendingNotes = new Map<string, Map<string, string>>();

function setCached(sectionId: string, fieldKey: string, content: string) {
  if (!pendingNotes.has(sectionId)) pendingNotes.set(sectionId, new Map());
  pendingNotes.get(sectionId)!.set(fieldKey, content);
}

function getCached(sectionId: string, fieldKey: string): string | undefined {
  return pendingNotes.get(sectionId)?.get(fieldKey);
}

function clearCached(sectionId: string, fieldKey: string) {
  pendingNotes.get(sectionId)?.delete(fieldKey);
}

// Notes queries are keyed by the request path, which may be a numeric section
// id (/api/notes/generic_17) or a module slug (/api/notes/prompt-2) that maps
// to the same section server-side. A save can't know which aliases are in
// use, so invalidate every notes query — this keeps {{slug:fieldKey}}
// placeholder resolution (prompt blocks, prefills) live as the participant
// types in the same section.
function invalidateAllNotesQueries(queryClient: QueryClient) {
  void queryClient.invalidateQueries({
    predicate: (q) =>
      typeof q.queryKey[0] === "string" &&
      q.queryKey[0].startsWith("/api/notes/"),
  });
}

// keepalive: true ensures the request completes even if the page navigates
// away immediately. Resolves to whether the save actually succeeded so
// callers can skip cache invalidation after a failed save (invalidating then
// would refetch server state and could clobber unsaved local text).
function saveNoteDirectly(
  sectionId: string,
  fieldKey: string,
  content: string,
): Promise<boolean> {
  return fetch(`${PREFIX}/api/notes/${sectionId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    keepalive: true,
    body: JSON.stringify({ fieldKey, content }),
  })
    .then((res) => res.ok)
    .catch(() => false);
}

export function useAutoSave(
  sectionId: string,
  fieldKey: string,
  defaultValue: string = "",
) {
  const cacheKey = `${getSession()?.participantId}:${sectionId}`;
  const [value, setValue] = useState<string>(() => {
    return getCached(cacheKey, fieldKey) ?? defaultValue;
  });

  const queryClient = useQueryClient();
  const queryClientRef = useRef(queryClient);
  useEffect(() => {
    queryClientRef.current = queryClient;
  }, [queryClient]);

  const lastSavedRef = useRef<string>("");
  const currentValueRef = useRef<string>(value);
  const initialized = useRef(false);
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dirty = useRef(false);
  const sending = useRef<Promise<boolean> | null>(null);
  const { data: notesResp, isSuccess } = useGetNotes(sectionId, {
    query: {
      enabled: !!sectionId,
      queryKey: getGetNotesQueryKey(sectionId),
      refetchOnMount: true,
      staleTime: 0,
    },
  });

  useEffect(() => {
    if (!isSuccess || dirty.current || sending.current) return;
    const notes = notesResp?.notes ?? [];
    const serverNote = notes.find((n) => n.fieldKey === fieldKey);
    const serverContent = serverNote ? serverNote.content : defaultValue;

    if (!initialized.current) {
      const localContent = getCached(cacheKey, fieldKey);
      const initial = localContent ?? serverContent;
      setValue(initial);
      currentValueRef.current = initial;
      lastSavedRef.current = serverContent;
      dirty.current = initial !== serverContent;
      initialized.current = true;
      if (localContent !== undefined && localContent === serverContent) {
        clearCached(cacheKey, fieldKey);
      }
    } else {
      if (currentValueRef.current === lastSavedRef.current) {
        setValue(serverContent);
        currentValueRef.current = serverContent;
        lastSavedRef.current = serverContent;
        clearCached(cacheKey, fieldKey);
      }
    }
  }, [isSuccess, notesResp, fieldKey, sectionId, defaultValue]);

  // Blur and navigation await the same request. If typing continues during it,
  // serialize the newer value behind it rather than racing two writes.
  const flushSave = useCallback((): Promise<boolean> => {
    if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current);
    if (sending.current) return sending.current;
    if (!sectionId || !dirty.current) return Promise.resolve(true);
    const send = async () => {
      while (dirty.current) {
        const content = currentValueRef.current;
        if (!(await saveNoteDirectly(sectionId, fieldKey, content)))
          return false;
        lastSavedRef.current = content;
        dirty.current = currentValueRef.current !== content;
        if (getCached(cacheKey, fieldKey) === content)
          clearCached(cacheKey, fieldKey);
      }
      initialized.current = true;
      invalidateAllNotesQueries(queryClientRef.current);
      return true;
    };
    sending.current = send().finally(() => {
      sending.current = null;
    });
    return sending.current;
  }, [sectionId, fieldKey, cacheKey]);
  useSectionSave(flushSave);
  useEffect(
    () => () => {
      void flushSave();
    },
    [flushSave],
  );
  const change = useCallback(
    (text: string) => {
      currentValueRef.current = text;
      dirty.current = true;
      setValue(text);
      setCached(cacheKey, fieldKey, text);
      if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = setTimeout(flushSave, 1500);
    },
    [cacheKey, fieldKey, flushSave],
  );
  return [sectionId ? value : defaultValue, change, flushSave] as const;
}
