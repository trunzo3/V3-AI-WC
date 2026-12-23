import { isAdminAuthError } from "@/lib/auth";
import {
  useAdminListCohortParticipants,
  useAdminSetParticipantActive,
  useAdminDeleteParticipant,
  getAdminListCohortParticipantsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import type {
  AdminParticipantSummary as Person,
  AdminParticipantListResponseSectionsItem as Section,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Trash2, ArrowUp, ArrowDown, CircleCheck, Circle } from "lucide-react";

interface Props {
  cohortId: number;
}

function fmt(d?: string | null) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString();
  } catch {
    return d;
  }
}

const columns = [
  "Name",
  "Email",
  "Last login",
  "Sections worked in",
  "Active",
] as const;
type Column = (typeof columns)[number];
const collator = new Intl.Collator(undefined, { sensitivity: "accent" });
function compare(a: Person, b: Person, column: Column) {
  switch (column) {
    case "Name":
      return collator.compare(a.name, b.name);
    case "Email":
      return collator.compare(a.email, b.email);
    case "Last login":
      return (
        new Date(a.lastLoginAt ?? 0).getTime() -
        new Date(b.lastLoginAt ?? 0).getTime()
      );
    case "Sections worked in":
      return (
        (a.workedSectionIds?.length ?? 0) - (b.workedSectionIds?.length ?? 0)
      );
    case "Active":
      return Number(a.isActive) - Number(b.isActive);
  }
}

function SectionList({
  person,
  sections,
}: {
  person: Person;
  sections: Section[];
}) {
  const worked = new Set(person.workedSectionIds);
  const groups = new Map<number, Section[]>();
  for (const section of sections) {
    if (section.removed && !worked.has(section.sectionId)) continue;
    if (!groups.has(section.groupId)) groups.set(section.groupId, []);
    groups.get(section.groupId)!.push(section);
  }
  return (
    <DialogContent className="sm:max-w-lg max-h-[85dvh] flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Sections worked in</DialogTitle>
        <DialogDescription>
          {person.name} · {worked.size}{" "}
          {worked.size === 1 ? "section" : "sections"}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-5 overflow-y-auto pr-2">
        {!groups.size && (
          <p className="text-sm text-muted-foreground">
            No sections in this cohort.
          </p>
        )}
        {[...groups].map(([id, items]) => (
          <section key={id}>
            <h3 className="font-semibold text-sm mb-1 text-primary">
              {items[0].groupName}
            </h3>
            <ul className="divide-y">
              {items.map((item) => {
                const done = worked.has(item.sectionId);
                const Icon = done ? CircleCheck : Circle;
                return (
                  <li
                    className="flex justify-between items-center gap-3 py-2 text-sm"
                    key={item.sectionId}
                  >
                    <span className="break-words min-w-0">{item.title}</span>
                    <span
                      className={
                        "inline-flex gap-1.5 items-center shrink-0 text-xs " +
                        (done
                          ? "text-emerald-800 font-medium"
                          : "text-muted-foreground")
                      }
                    >
                      <Icon size={15} aria-hidden />
                      {done ? "Worked in" : "Not worked in"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </DialogContent>
  );
}

export function ParticipantsTab({ cohortId }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useAdminListCohortParticipants(cohortId);
  const [sort, setSort] = useState<{ column: Column; ascending: boolean }>({
    column: "Name",
    ascending: true,
  });
  const [selected, setSelected] = useState<number>();
  const Arrow = sort.ascending ? ArrowUp : ArrowDown;
  const participants = [...(data?.participants ?? [])].sort(
    (a, b) =>
      (sort.ascending ? 1 : -1) *
      (compare(a, b, sort.column) || compare(a, b, "Name") || a.id - b.id),
  );

  const setActiveMut = useAdminSetParticipantActive();
  const deleteMut = useAdminDeleteParticipant();

  const refresh = () =>
    qc.invalidateQueries({
      queryKey: getAdminListCohortParticipantsQueryKey(cohortId),
    });

  const setActive = (id: number, active: boolean) => {
    setActiveMut.mutate(
      { id, data: { isActive: active } },
      {
        onSuccess: () => refresh(),
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          toast({ title: "Update failed", variant: "destructive" });
        },
      },
    );
  };

  const remove = (id: number, name: string) => {
    deleteMut.mutate(
      { id },
      {
        onSuccess: () => {
          toast({ title: `Deleted ${name}` });
          refresh();
        },
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          toast({ title: "Delete failed", variant: "destructive" });
        },
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Participants ({participants.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : participants.length === 0 ? (
          <div className="text-sm text-muted-foreground">
            No one has joined this cohort yet.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((column) => (
                  <TableHead
                    key={column}
                    aria-sort={
                      column !== sort.column
                        ? "none"
                        : sort.ascending
                          ? "ascending"
                          : "descending"
                    }
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 whitespace-nowrap py-2 hover:text-primary"
                      onClick={() =>
                        setSort({
                          column,
                          ascending: sort.column !== column || !sort.ascending,
                        })
                      }
                    >
                      {column}
                      {column === sort.column && (
                        <Arrow aria-hidden size={15} />
                      )}
                    </button>
                  </TableHead>
                ))}
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {participants.map((p) => (
                <TableRow key={p.id} data-testid={`row-participant-${p.id}`}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {p.email}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {fmt(p.lastLoginAt)}
                  </TableCell>
                  <TableCell>
                    <Dialog
                      open={selected === p.id}
                      onOpenChange={(open) =>
                        setSelected(open ? p.id : undefined)
                      }
                    >
                      <DialogTrigger asChild>
                        <Button
                          variant="link"
                          className="h-8 min-w-8 px-2 underline underline-offset-4 tabular-nums"
                          aria-label={`${p.name}: ${p.workedSectionIds?.length ?? 0} sections worked in`}
                        >
                          {p.workedSectionIds?.length ?? 0}
                        </Button>
                      </DialogTrigger>
                      {selected === p.id && (
                        <SectionList
                          person={p}
                          sections={data?.sections ?? []}
                        />
                      )}
                    </Dialog>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={p.isActive}
                      onCheckedChange={(v) => setActive(p.id, v)}
                      data-testid={`switch-active-${p.id}`}
                    />
                  </TableCell>
                  <TableCell>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete {p.name}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This permanently removes this participant and all
                            their notes, unlocks, workflow map, and feedback.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => remove(p.id, p.name)}
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
