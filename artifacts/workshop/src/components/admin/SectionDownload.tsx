import { useState } from "react";
import { zipSync, strToU8 } from "fflate";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
const base = `${import.meta.env.BASE_URL}api/admin/`;
type Media = { id: number; size: number; digest: string; path: string };
export async function buildPackage(cohortId: number) {
  const r = await fetch(`${base}section-uploads/download/${cohortId}`);
  if (!r.ok) throw Error("Could not download sections.");
  const {
    sections,
    excluded,
    files,
  }: { sections: unknown[]; excluded: string[]; files: Media[] } =
    await r.json();
  const entries: Record<string, Uint8Array> = {
    "sections.json": strToU8(
      JSON.stringify({ format: "sections-v2", sections }, null, 2),
    ),
  };
  const limit = 6 * 1024 * 1024;
  for (const f of files) {
    if (Object.hasOwn(entries, f.path))
      throw Error("Duplicate attachment path.");
    const bytes = new Uint8Array(f.size);
    for (let pos = 0; pos < f.size; pos += limit) {
      const part = await fetch(
        `${base}export/files/${f.id}/${pos / limit + 1}`,
      );
      if (!part.ok) throw Error("Could not retrieve an attachment.");
      const data = new Uint8Array(await part.arrayBuffer());
      if (data.length !== Math.min(limit, f.size - pos))
        throw Error("Incomplete attachment. Try downloading again.");
      bytes.set(data, pos);
    }
    const digest = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    if (digest !== f.digest)
      throw Error("Attachment changed. Try downloading again.");
    entries[f.path] = bytes;
  }
  return {
    blob: new Blob([new Uint8Array(zipSync(entries, { level: 0 }))], {
      type: "application/zip",
    }),
    excluded,
  };
}
export function SectionDownload({
  cohortId,
  dirty,
}: {
  cohortId: number;
  dirty: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState<string[]>([]);
  async function download() {
    setBusy(true);
    try {
      const { blob, excluded } = await buildPackage(cohortId);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `sections-${cohortId}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      setNotice(excluded.length ? ["Left out of the ZIP", ...excluded] : []);
    } catch (e) {
      setNotice(["Download failed", String(e)]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outline" disabled={dirty || busy} onClick={download}>
        <Download className="w-4 h-4 mr-2" />
        {busy ? "Downloading…" : "Download sections"}
      </Button>
      <Dialog open={!!notice.length} onOpenChange={() => setNotice([])}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{notice[0]}</DialogTitle>
            <DialogDescription className="whitespace-pre-line max-h-[65vh] overflow-auto">
              {notice.slice(1).join("\n")}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}
