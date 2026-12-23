import { listMyNotes, upsertNote } from "@workspace/api-client-react";
import { getSession, handleParticipantAuthError } from "@/lib/auth";

const SAVE_DELAY_MS = 800;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RETRY_MS = 30_000;

export type SaveStatus = "saved" | "failed" | undefined;

interface Note {
  value: string;
  /** What the server last confirmed. */
  confirmed: string;
  status: SaveStatus;
  saving: boolean;
  failures: number;
  timer?: ReturnType<typeof setTimeout>;
}

const idOf = (sectionId: string, fieldKey: string) => JSON.stringify([sectionId, fieldKey]);

/**
 * One participant's notes, shared by every guide screen. A change shows
 * everywhere at once and is sent to the server after a short pause. Unsent
 * text also stays in this browser until the server confirms it.
 */
class GuideStore {
  state: "loading" | "ready" | "error" = "loading";
  private notes = new Map<string, Note>();
  private listeners = new Set<() => void>();
  private version = 0;
  private readonly backupKey: string;

  constructor(readonly participantId: number) {
    this.backupKey = `guide-unsent-${participantId}`;
    void this.load();
    window.addEventListener("pagehide", () => this.sendAll(true));
    window.addEventListener("online", () => this.sendAll(false));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.sendAll(false);
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getVersion = () => this.version;

  private changed() {
    this.version++;
    this.listeners.forEach((listener) => listener());
  }

  load = async () => {
    this.state = "loading";
    this.changed();
    try {
      const { notes } = await listMyNotes({ signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      for (const n of notes) {
        this.notes.set(idOf(n.sectionId, n.fieldKey), this.newNote(n.content));
      }
      this.restoreUnsent();
      this.state = "ready";
    } catch (error) {
      handleParticipantAuthError(error);
      this.state = "error";
    }
    this.changed();
  };

  private newNote(content: string): Note {
    return { value: content, confirmed: content, status: undefined, saving: false, failures: 0 };
  }

  get(sectionId: string, fieldKey: string): string {
    return this.notes.get(idOf(sectionId, fieldKey))?.value ?? "";
  }

  status(sectionId: string, fieldKey: string): SaveStatus {
    return this.notes.get(idOf(sectionId, fieldKey))?.status;
  }

  set(sectionId: string, fieldKey: string, value: string) {
    const id = idOf(sectionId, fieldKey);
    const note = this.notes.get(id) ?? this.newNote("");
    if (note.value === value) return;
    this.notes.set(id, note);
    note.value = value;
    // A failed save stays marked until one succeeds.
    if (note.status === "saved") note.status = undefined;
    this.schedule(id, note, SAVE_DELAY_MS);
    this.backUp();
    this.changed();
  }

  /** Save now, for example when a field loses focus. */
  flush(sectionId: string, fieldKey: string) {
    const id = idOf(sectionId, fieldKey);
    const note = this.notes.get(id);
    if (note) void this.send(id, note);
  }

  /** Waits for one attempt at everything unsent, such as before logging out. */
  flushAll = () => this.sendAll(false);

  private schedule(id: string, note: Note, delay: number) {
    clearTimeout(note.timer);
    note.timer = setTimeout(() => void this.send(id, note), delay);
  }

  private sendAll(closing: boolean): Promise<unknown> {
    return Promise.all([...this.notes].map(([id, note]) => this.send(id, note, closing)));
  }

  /** While the page closes, a save already on its way is sent again: it may be cut off. */
  private async send(id: string, note: Note, closing = false): Promise<void> {
    if (note.value === note.confirmed || (note.saving && !closing)) return;
    // The browser may now be signed in as someone else, for example in another
    // tab. The text stays in this participant's backup until he is back.
    if (getSession()?.participantId !== this.participantId) {
      note.status = "failed";
      this.schedule(id, note, MAX_RETRY_MS);
      this.changed();
      return;
    }
    clearTimeout(note.timer);
    const [sectionId, fieldKey] = JSON.parse(id) as [string, string];
    const content = note.value;
    note.saving = true;
    try {
      await upsertNote(
        sectionId,
        { fieldKey, content },
        closing ? { keepalive: true } : { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
      );
      note.confirmed = content;
      note.failures = 0;
      note.status = note.value === content ? "saved" : undefined;
      if (note.value !== content) this.schedule(id, note, 0);
    } catch (error) {
      handleParticipantAuthError(error);
      note.status = "failed";
      this.schedule(id, note, Math.min(MAX_RETRY_MS, 2000 * 2 ** note.failures++));
    } finally {
      note.saving = false;
    }
    this.backUp();
    this.changed();
  }

  private backUp() {
    const unsent = [...this.notes].filter(([, n]) => n.value !== n.confirmed);
    try {
      if (unsent.length === 0) localStorage.removeItem(this.backupKey);
      else localStorage.setItem(this.backupKey, JSON.stringify(unsent.map(([id, n]) => [id, n.value, n.confirmed])));
    } catch {
      // Storage can be full or blocked. The text is still on screen and retried.
    }
  }

  /** Text left unsent by an earlier visit, unless the answer has changed since. */
  private restoreUnsent() {
    let unsent: Array<[string, string, string]> = [];
    try {
      unsent = JSON.parse(localStorage.getItem(this.backupKey) ?? "[]");
    } catch {
      // Unreadable: keep the saved answers.
    }
    for (const [id, value, confirmed] of unsent) {
      const note = this.notes.get(id) ?? this.newNote("");
      if (note.confirmed !== confirmed) continue;
      note.value = value;
      this.notes.set(id, note);
      this.schedule(id, note, 0);
    }
    this.backUp();
  }
}

export type { GuideStore };

let current: GuideStore | null = null;

/** The same store for as long as this participant is signed in on this page. */
export function guideStore(participantId: number): GuideStore {
  if (current?.participantId !== participantId) current = new GuideStore(participantId);
  return current;
}
