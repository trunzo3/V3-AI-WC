import { useRef, useState, type ComponentProps } from "react";
import type {
  AdminGenericSection as Section,
  SectionVersion,
  GenericFormField,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { answerFields, SectionPreview } from "./SectionPreview";

export function AnswerText({
  library,
  localFields,
  insert,
  ...props
}: ComponentProps<typeof Textarea> & {
  library: Section[];
  localFields?: GenericFormField[];
  insert: (value: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [selection, setSelection] = useState<[number, number]>();
  const [id, setId] = useState(0);
  const sources = selection
    ? library
        .filter((s) => answerFields(s.contentBlocks).length)
        .map(({ id, title, contentBlocks }) => ({ id, title, contentBlocks }))
    : [];
  const local = localFields?.filter((f) => f.fieldKey && !f.identifier);
  if (local?.length)
    sources.unshift({
      id: 0,
      title: "This form",
      contentBlocks: [{ type: "form", fields: local }],
    });
  const source = sources.find((s) => s.id === id) ?? sources[0];
  const select = (key: string) => {
    if (!selection || !source || !ref.current) return;
    const [start, end] = selection;
    const value = ref.current.value;
    const code = !source.id ? `{${key}}` : `{{generic_${source.id}:${key}}}`;
    insert(value.slice(0, start) + code + value.slice(end));
    setSelection(undefined);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(start + code.length, start + code.length);
    });
  };
  return (
    <>
      <Textarea {...props} ref={ref} />
      <Button
        size="sm"
        variant="outline"
        className="mt-1"
        onClick={() => {
          const el = ref.current!;
          setSelection([el.selectionStart, el.selectionEnd]);
        }}
      >
        Insert an answer
      </Button>
      <Dialog open={!!selection} onOpenChange={() => setSelection(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Insert an answer</DialogTitle>
          </DialogHeader>
          {source ? (
            <>
              <label className="text-sm font-medium">
                Section
                <select
                  className="block mt-2 w-full rounded-md border bg-background p-2"
                  value={source.id}
                  onChange={(e) => setId(Number(e.target.value))}
                >
                  {sources.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.title}
                      {s.id ? ` · #${s.id}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <div className="space-y-2 max-h-[45dvh] overflow-auto">
                <p className="text-sm font-medium">Question</p>
                {answerFields(source.contentBlocks).map((f) => (
                  <button
                    className="block w-full rounded-lg border hover:border-accent p-3 text-left text-sm"
                    key={f.fieldKey}
                    onClick={() => select(f.fieldKey!)}
                  >
                    {f.label || f.fieldKey}
                    <span className="block text-xs font-mono text-muted-foreground">
                      {f.fieldKey}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>No saved questions available.</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function VersionDialog({
  versions,
  library,
  fileIds,
  close,
  restore,
  busy,
}: {
  versions: SectionVersion[];
  library: Section[];
  fileIds: number[];
  close: () => void;
  restore: (id: number) => void;
  busy: boolean;
}) {
  const [selected, setSelected] = useState(versions[0]?.id);
  const active = versions.find((v) => v.id === selected) ?? versions[0];
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent className="max-w-5xl max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Earlier versions</DialogTitle>
        </DialogHeader>
        {!active ? (
          <p>No earlier versions yet.</p>
        ) : (
          <>
            <div className="grid md:grid-cols-[16rem_1fr] overflow-hidden min-h-0 border rounded-lg">
              <div className="bg-muted/40 overflow-y-auto max-h-36 md:max-h-[62dvh]">
                {versions.map((v) => (
                  <button
                    key={v.id}
                    className={`block w-full text-left px-4 py-3 border-b ${active === v ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                    onClick={() => setSelected(v.id)}
                  >
                    <span className="text-xs">
                      {new Date(v.savedAt).toLocaleString()}
                    </span>
                    <strong className="block truncate text-sm">
                      {v.snapshot.title}
                    </strong>
                  </button>
                ))}
              </div>
              <div className="overflow-auto p-6">
                <SectionPreview
                  key={active.id}
                  draft={active.snapshot}
                  library={library}
                  fileIds={fileIds}
                />
              </div>
            </div>
            <DialogFooter className="items-center gap-3">
              <p className="text-xs text-muted-foreground mr-auto">
                Restore keeps the current saved version, but replaces unsaved
                edits.
              </p>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button disabled={busy} onClick={() => restore(active.id)}>
                Restore
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function AnswerWarning({
  messages,
  close,
  confirm,
  busy,
}: {
  messages: string[];
  close: () => void;
  confirm: () => void;
  busy: boolean;
}) {
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Review changes to answers</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm max-h-[55dvh] overflow-auto">
          {messages.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Go back
          </Button>
          <Button variant="destructive" disabled={busy} onClick={confirm}>
            Save anyway
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
