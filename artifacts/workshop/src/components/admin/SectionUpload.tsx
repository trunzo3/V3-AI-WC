import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminListCohorts,
  type AdminGenericSection,
  getAdminListCohortGroupsQueryKey,
  getAdminListCohortSectionsQueryKey,
  getAdminListCohortParticipantsQueryKey,
  getAdminListCohortsQueryKey,
  getAdminListGenericSectionsQueryKey,
  getAdminListGenericSectionUsageQueryKey,
  getAdminListTopicsQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Upload, FileText } from "lucide-react";
import { SectionPreview, type Draft } from "./SectionPreview";
import { formatGuide } from "./upload-guide";

import { SectionDownload } from "./SectionDownload";
type Preview = {
  updating: boolean;
  omitted?: string[];
  token: string;
  sections: (Draft & {
    key: string;
    status: "New" | "Update" | "No changes";
    changes: string[];
    warnings: string[];
    disconnect: boolean;
    before?: Draft;
    beforeGroup?: string;
    beforePosition?: number;
    displayName?: string;
    group: string;
    order: number;
    topic: string;
    newGroup: boolean;
    includeInWorkbook: boolean;
  })[];
  images: Record<number, string>;
  errors: string[];
  warnings: string[];
};
type Result = {
  id: string;
  titles: string[];
  groups: string[];
  topics: string[];
  files: number;
};
function downloadGuide() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([formatGuide()], { type: "text/plain;charset=utf-8" }),
  );
  link.download = "section-upload-guide.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
const base = `${import.meta.env.BASE_URL}api/admin/section-uploads`;
export function SectionUpload({
  cohortId,
  library,
  dirty,
}: {
  library: AdminGenericSection[];
  dirty: boolean;
  cohortId: number;
}) {
  const [skip, setSkip] = useState<number[]>([]);
  const [confirm, setConfirm] = useState(false);
  const qc = useQueryClient();
  const { data } = useAdminListCohorts();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [result, setResult] = useState<Result>();
  const [undone, setUndone] = useState(false);
  const id = useRef("");
  function refresh() {
    const keys: (readonly string[])[] = [
      getAdminListCohortsQueryKey(),
      getAdminListGenericSectionsQueryKey(),
      getAdminListGenericSectionUsageQueryKey(),
      getAdminListTopicsQueryKey(),
    ];
    if (target !== "library")
      keys.push(
        getAdminListCohortGroupsQueryKey(+target),
        getAdminListCohortSectionsQueryKey(+target),
        getAdminListCohortParticipantsQueryKey(+target),
      );
    for (const queryKey of keys) void qc.invalidateQueries({ queryKey });
  }
  function choose(f: File) {
    setSkip([]);
    setConfirm(false);
    setFile(f);
    setTarget("");
    setPreview(undefined);
    setResult(undefined);
    setUndone(false);
    id.current = crypto.randomUUID();
    setError(
      !/\.(zip|json)$/i.test(f.name) || !f.size || f.size > 20 * 1024 * 1024
        ? "Choose a nonempty JSON or ZIP file up to 20 MB."
        : "",
    );
  }
  async function run(
    action: "preview" | "add" | "undo",
    destination = target,
    skipped = skip,
    confirmed = false,
  ) {
    if (!file || busy) return;
    setBusy(true);
    setConfirm(false);
    setError("");
    try {
      const params = new URLSearchParams({
        action,
        skip: skipped.join(","),
        confirm: confirmed ? "yes" : "no",
        format: file.name.split(".").pop()!.toLowerCase(),
        cohort: destination,
        id: id.current,
        review: preview?.token ?? "",
      });
      const response =
        action === "undo"
          ? await fetch(`${base}/${result!.id}`, { method: "DELETE" })
          : await fetch(`${base}?${params}`, {
              method: "POST",
              headers: { "Content-Type": "application/octet-stream" },
              body: file,
            });
      const output = await response.json();
      if (!response.ok) throw new Error(output.error ?? "The request failed.");
      if (action === "preview") {
        const review: Preview = output;
        for (const [imageId, src] of Object.entries(review.images)) {
          const image = new Image();
          image.src = src;
          try {
            await image.decode();
          } catch {
            review.sections.forEach((section, i) =>
              section.contentBlocks.forEach((block, j) => {
                if (block.fileId === Number(imageId))
                  review.errors.push(
                    `Section ${i + 1}, block ${j + 1}: the image cannot be displayed. Replace it and try again.`,
                  );
              }),
            );
          }
        }
        setPreview(review);
      } else {
        if (action === "add") setResult(output);
        else setUndone(true);
        refresh();
      }
    } catch (e) {
      if (action === "preview") setPreview(undefined);
      setError(
        e instanceof Error ? e.message : "Unable to complete the request.",
      );
    } finally {
      setBusy(false);
    }
  }
  const sources = [
    ...(preview?.sections ?? []).map((s, i) => ({
      ...s,
      id: -i - 1,
      slug: s.key,
    })),
    ...library,
  ];
  const destination =
    target === "library"
      ? "Library only"
      : data?.cohorts.find((c) => String(c.id) === target)?.name;
  return (
    <>
      <input
        type="file"
        ref={input}
        hidden
        accept=".json,.zip"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) choose(f);
        }}
      />
      <Button
        variant="outline"
        disabled={dirty}
        title={dirty ? "Save section changes first" : undefined}
        onClick={() => input.current?.click()}
      >
        <Upload className="w-4 h-4 mr-2" />
        Upload sections
      </Button>
      <SectionDownload cohortId={cohortId} dirty={dirty} />
      <Button variant="outline" onClick={downloadGuide}>
        <FileText className="w-4 h-4 mr-2" />
        Get the format guide
      </Button>
      <Dialog
        open={!!file}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setFile(undefined);
            setPreview(undefined);
          }
        }}
      >
        <DialogContent className="max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>
              {undone
                ? "Upload undone"
                : result
                  ? preview?.updating
                    ? "Changes applied"
                    : "Sections added"
                  : "Upload sections"}
            </DialogTitle>
            <DialogDescription className="break-all">
              {file?.name} {result && `· ${destination}`}
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto space-y-4 pr-2 text-sm min-h-0">
            {undone ? (
              <p>
                {preview?.updating
                  ? "Restored the previous sections and positions and removed new items."
                  : "Removed only the items added by this upload."}
              </p>
            ) : result ? (
              <>
                <ul className="list-disc pl-5">
                  {result.titles.map((title, i) => (
                    <li key={i}>{title}</li>
                  ))}
                </ul>
                {!!result.groups.length && (
                  <p>New locked groups: {result.groups.join(", ")}</p>
                )}
                {!!result.topics.length && (
                  <p>New topics: {result.topics.join(", ")}</p>
                )}
                <p>{result.files} attached files</p>
                <p className="text-muted-foreground">
                  You can undo here before closing, provided nobody has worked
                  in or changed these sections.
                </p>
              </>
            ) : confirm ? (
              <div className="p-4 bg-amber-50 text-amber-950 rounded-md">
                <strong>Review disconnected answers</strong>
                {preview?.sections.map(
                  (s, i) =>
                    !skip.includes(i) &&
                    s.disconnect && (
                      <div key={i} className="mt-3">
                        <strong>{s.title}</strong>
                        {s.warnings.map((w, j) => (
                          <p key={j}>{w}</p>
                        ))}
                      </div>
                    ),
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-3 items-center">
                  <label className="font-medium" htmlFor="upload-destination">
                    Add to
                  </label>
                  <select
                    id="upload-destination"
                    className="bg-background border rounded-md p-2 max-w-full"
                    value={target}
                    disabled={busy || (!!error && !target)}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      setPreview(undefined);
                      setSkip([]);
                      void run("preview", e.target.value, []);
                    }}
                  >
                    <option value="" disabled>
                      Choose a destination
                    </option>
                    <option value="library">Library only</option>
                    {data?.cohorts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.cohortCode}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => input.current?.click()}
                  >
                    Choose another file
                  </Button>
                </div>
                {busy && !preview && <p role="status">Checking sections…</p>}
                {preview && (
                  <>
                    {!!preview.errors.length && (
                      <div
                        role="alert"
                        className="bg-red-50 text-red-900 rounded-md p-4 space-y-1"
                      >
                        <strong>Fix these problems before adding</strong>
                        {preview.errors.map((e, i) => (
                          <p key={i}>{e}</p>
                        ))}
                      </div>
                    )}
                    {preview.warnings.map((w, i) => (
                      <p
                        key={i}
                        className="rounded-md bg-amber-50 text-amber-900 p-3"
                      >
                        {w}
                      </p>
                    ))}
                    {preview.updating ? (
                      <>
                        {preview.sections.map((s, i) => (
                          <article
                            key={i}
                            className="rounded-lg border overflow-hidden"
                          >
                            <div className="flex items-start gap-3 p-4 bg-muted/50">
                              <span
                                className={`rounded px-2 py-1 font-semibold text-xs ${s.status === "New" ? "bg-green-100 text-green-900" : s.status === "Update" ? "bg-blue-100 text-blue-950" : "bg-muted text-muted-foreground"}`}
                              >
                                {s.status}
                              </span>
                              <div className="flex-1 min-w-0">
                                <strong>{s.displayName || s.title}</strong>
                                <p className="text-muted-foreground text-xs mt-1">
                                  {s.group} · Position {s.order}
                                  {s.newGroup ? " · New locked group" : ""}
                                </p>
                              </div>
                              <label className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  disabled={busy}
                                  checked={skip.includes(i)}
                                  onChange={() => {
                                    const next = skip.includes(i)
                                      ? skip.filter((n) => n !== i)
                                      : [...skip, i];
                                    setSkip(next);
                                    void run("preview", target, next);
                                  }}
                                />{" "}
                                Skip
                              </label>
                            </div>
                            {!skip.includes(i) && (
                              <div className="px-4 pb-3 break-words">
                                {s.changes.length > 0 && (
                                  <ul className="list-disc pl-5 my-3 text-sm">
                                    {s.changes.map((v, k) => (
                                      <li key={k}>{v}</li>
                                    ))}
                                  </ul>
                                )}
                                {s.warnings.map((w, k) => (
                                  <p
                                    key={k}
                                    className="p-2 my-2 bg-amber-50 text-amber-950 rounded"
                                  >
                                    {w}
                                  </p>
                                ))}
                                <details>
                                  <summary className="font-medium cursor-pointer pt-2 text-primary">
                                    {s.before ? "Before and after" : "Preview"}
                                  </summary>
                                  <div
                                    className={
                                      s.before
                                        ? "grid gap-4 sm:grid-cols-2 mt-4"
                                        : "mt-4"
                                    }
                                  >
                                    {s.before && (
                                      <div className="min-w-0">
                                        <strong>
                                          Before · {s.beforeGroup} ·{" "}
                                          {s.beforePosition}
                                        </strong>
                                        <SectionPreview
                                          draft={s.before}
                                          library={library}
                                        />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <strong>
                                        After · {s.group} · {s.order}
                                      </strong>
                                      <SectionPreview
                                        draft={{
                                          ...s,
                                          title: s.displayName || s.title,
                                        }}
                                        library={sources}
                                        images={preview.images}
                                      />
                                    </div>
                                  </div>
                                </details>
                              </div>
                            )}
                          </article>
                        ))}
                        {!!preview.omitted?.length && (
                          <p className="text-muted-foreground">
                            <strong>Not in the file · unchanged:</strong>{" "}
                            {preview.omitted.join(" · ")}
                          </p>
                        )}
                      </>
                    ) : (
                      preview.sections
                        .slice()
                        .sort((a, b) => a.order - b.order)
                        .map((s, i) => (
                          <article
                            key={i}
                            className="border rounded-lg overflow-hidden"
                          >
                            <div className="px-5 py-3 bg-muted text-xs flex gap-2 flex-wrap items-center">
                              <strong>
                                {i + 1} · {s.topic}
                              </strong>
                              {target !== "library" && (
                                <>
                                  <span> / {s.group}</span>
                                  {s.newGroup && (
                                    <span className="bg-amber-100 text-amber-950 px-2 py-1 rounded">
                                      New · locked
                                    </span>
                                  )}
                                </>
                              )}
                              <span className="ml-auto">
                                {s.includeInWorkbook
                                  ? "In workbook"
                                  : "Not in workbook"}
                              </span>
                            </div>
                            <div className="p-5">
                              <SectionPreview
                                draft={s}
                                images={preview.images}
                                library={sources}
                              />
                            </div>
                          </article>
                        ))
                    )}
                  </>
                )}
              </>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (confirm) {
                  setConfirm(false);
                  return;
                }
                setFile(undefined);
                setPreview(undefined);
              }}
            >
              {result ? "Close" : confirm ? "Go back" : "Cancel"}
            </Button>
            {!undone &&
              (result ? (
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => run("undo")}
                >
                  {busy ? "Undoing…" : "Undo this upload"}
                </Button>
              ) : (
                <Button
                  disabled={
                    !preview ||
                    !!preview.errors.length ||
                    busy ||
                    dirty ||
                    (preview.updating &&
                      !preview.sections.some(
                        (s, i) =>
                          !skip.includes(i) && s.status !== "No changes",
                      ))
                  }
                  onClick={() =>
                    !confirm &&
                    preview?.sections.some(
                      (s, i) => s.disconnect && !skip.includes(i),
                    )
                      ? setConfirm(true)
                      : run("add", target, skip, confirm)
                  }
                >
                  {busy && preview
                    ? "Saving…"
                    : preview?.updating
                      ? "Apply these changes"
                      : "Add these sections"}
                </Button>
              ))}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
