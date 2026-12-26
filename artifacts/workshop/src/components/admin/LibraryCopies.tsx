import { useState } from "react";
import type { AdminGenericSection as Section } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { ChevronRight, ChevronDown } from "lucide-react";

type Row = Section & { comparison?: string };
export function families(all: Row[]) {
  const roots = new Map<number, number>(),
    children = new Map<number, Section[]>();
  const index = new Map(all.map((s) => [s.id, s]));
  const name = (s: Row) =>
    s.title
      .trim()
      .replace(/\s*\(copy\)$/i, "")
      .trim()
      .toLowerCase();
  for (const s of [...all].sort((a, b) => a.id - b.id)) {
    let parent =
      s.copyOf && index.has(s.copyOf) && s.copyOf < s.id ? s.copyOf : null;
    if (!parent && !s.copyOf && s.comparison) {
      const possible = all.filter(
        (x) =>
          !x.copyOf &&
          name(x) === name(s) &&
          x.comparison === s.comparison &&
          !/\(copy\)$/i.test(x.title),
      );
      if (possible.length === 1 && possible[0].id < s.id)
        parent = possible[0].id;
      else if (
        possible.length === 2 &&
        possible.every((x) => x.title === s.title) &&
        s.id === Math.max(...possible.map((x) => x.id))
      )
        parent = Math.min(...possible.map((x) => x.id));
    }
    if (parent) {
      const id = roots.get(parent) ?? parent;
      roots.set(s.id, id);
      children.set(id, [...(children.get(id) ?? []), s]);
    }
  }
  return { roots, children, index };
}
type Removal = {
  items: { id: number; title: string; people: number; links: string[] }[];
  token: string;
};
export function useLibraryTools(
  all: Row[],
  labels: Map<number, string[]>,
  ready: boolean,
  refresh: () => void,
) {
  const { toast } = useToast();
  const [unused, setUnused] = useState(false),
    [checked, setChecked] = useState<number[]>([]),
    [open, setOpen] = useState<number[]>([]),
    [review, setReview] = useState<Removal>(),
    [word, setWord] = useState(""),
    [busy, setBusy] = useState(false);
  const { roots, children, index } = families(all);
  const available = (id: number) => ready && !labels.has(id);
  const ids = checked.filter((id) => available(id) && index.has(id));
  async function remove(ids: number[], commit = false) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch(
        `${import.meta.env.BASE_URL}api/admin/library-removal`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ids,
            ...(commit ? { confirmation: word, token: review?.token } : {}),
          }),
        },
      );
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Review failed");
      setWord("");
      if (commit) {
        setChecked([]);
        setReview(undefined);
        refresh();
        toast({ title: "Sections deleted" });
      } else setReview(data);
    } catch (e) {
      setReview(undefined);
      toast({
        title: "Nothing deleted",
        description: String(e),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }
  const controls = (
    <div className="flex items-center gap-4 mb-3 text-sm">
      <label className="inline-flex items-center gap-2">
        <input
          type="checkbox"
          checked={unused}
          disabled={!ready}
          onChange={(e) => {
            setUnused(e.target.checked);
            setChecked([]);
          }}
        />
        Not used
      </label>
      {ids.length > 0 && (
        <Button
          size="sm"
          variant="destructive"
          disabled={busy}
          onClick={() => remove(ids)}
        >
          Delete selected ({ids.length})
        </Button>
      )}
      <Dialog
        open={!!review}
        onOpenChange={(v) => {
          if (!v && !busy) setReview(undefined);
        }}
      >
        <DialogContent>
          <DialogTitle>
            Permanently delete {review?.items.length} section
            {review?.items.length === 1 ? "" : "s"}?
          </DialogTitle>
          <DialogDescription>
            These sections are not used in any cohort. This cannot be undone.
          </DialogDescription>
          <div className="max-h-[48vh] overflow-auto divide-y">
            {review?.items.map((item) => (
              <div className="py-3 text-sm" key={item.id}>
                <strong>{item.title}</strong>
                <p>
                  {item.people} {item.people === 1 ? "person" : "people"}{" "}
                  answered
                </p>
                <p className="text-muted-foreground">
                  Linked from: {item.links.join(", ") || "None"}
                </p>
              </div>
            ))}
          </div>
          <label className="text-sm">
            Type <strong>delete</strong> to confirm
            <Input
              className="mt-2"
              data-testid="input-confirm-delete"
              value={word}
              onChange={(e) => setWord(e.target.value)}
            />
          </label>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReview(undefined)}>
              Cancel
            </Button>
            <Button
              disabled={busy || word !== "delete"}
              variant="destructive"
              data-testid="button-confirm-delete"
              onClick={() =>
                remove(
                  review!.items.map((i) => i.id),
                  true,
                )
              }
            >
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
  const badge = (s: Row) => {
    const parent = roots.get(s.id),
      count = children.get(s.id)?.length;
    const expanded = open.includes(s.id);
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {available(s.id) && (
          <input
            aria-label={`Select ${s.title}`}
            type="checkbox"
            checked={checked.includes(s.id)}
            onChange={(e) =>
              setChecked(
                e.target.checked
                  ? [...ids, s.id]
                  : ids.filter((id) => id !== s.id),
              )
            }
          />
        )}
        {parent && (
          <span>
            Copy ·{" "}
            {index.get(parent)?.comparison === s.comparison
              ? "Same content"
              : "Different content"}
          </span>
        )}
        {!!count && !unused && (
          <button
            type="button"
            className="inline-flex gap-1 items-center font-medium text-primary"
            aria-expanded={expanded}
            onClick={() =>
              setOpen(
                expanded ? open.filter((id) => id !== s.id) : [...open, s.id],
              )
            }
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {count} {count === 1 ? "copy" : "copies"}
          </button>
        )}
      </div>
    );
  };
  return {
    controls,
    unused,
    available,
    badge,
    remove,
    roots,
    expand: (s: Section) =>
      unused || !open.includes(s.id) ? [s] : [s, ...(children.get(s.id) ?? [])],
  };
}
