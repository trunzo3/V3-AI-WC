import {
  getDownloadAdminDataUrl,
  getDownloadExportPartUrl,
  getListExportFilesUrl,
  type ExportFile,
} from "@workspace/api-client-react";

async function request(url: string, type: string) {
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  const content = res.headers.get("content-type") ?? "";
  if (res.status === 401 || res.status === 403)
    throw Error("Sign in as an administrator again.");
  if (!res.ok) {
    const body = content.includes("application/json")
      ? await res.json().catch(() => null)
      : null;
    const reason: Record<number, string> = {
      413: "The download exceeds the server size limit.",
      502: "The gateway could not deliver the download.",
      503: "The server is unavailable.",
      504: "The download timed out.",
    };
    throw Error(
      body?.error ||
        reason[res.status] ||
        `The server rejected the export (HTTP ${res.status}).`,
    );
  }
  if (!content.includes(type))
    throw Error(
      "The server returned an unexpected page instead of the export. Sign in again and retry.",
    );
  return res;
}

// Paths must not escape the archive. The index retains the exact original names.
function safePath(value: string) {
  return (
    value.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/[. ]+$/, "") ||
    "unnamed"
  );
}

async function filesZip() {
  const { zipSync, strToU8 } = await import("fflate");
  const files: ExportFile[] = await (
    await request(getListExportFilesUrl(), "application/json")
  ).json();
  if (!files.length) throw Error("There are no uploaded files to export.");
  const entries: Record<string, Uint8Array> = {};
  const index = files.map((file) => ({
    ...file,
    path: `section-${safePath(file.sectionId)}/${file.id}/${safePath(file.filename)}`,
  }));
  const queue = index.slice();
  async function worker() {
    while (queue.length) {
      const file = queue.shift()!;
      const chunks: Blob[] = [];
      for (let part = 1; part <= file.parts; part++) {
        const response = await request(
          getDownloadExportPartUrl(file.id, part),
          "application/octet-stream",
        );
        chunks.push(await response.blob());
      }
      const blob = new Blob(chunks);
      if (file.sizeBytes !== null && blob.size !== file.sizeBytes)
        throw Error(
          `File ${file.id} did not match its recorded size. No ZIP was saved.`,
        );
      entries[file.path] = new Uint8Array(await blob.arrayBuffer());
    }
  }
  try {
    await Promise.all(Array.from({ length: 4 }, worker));
  } finally {
    queue.length = 0;
  }
  entries["files.json"] = strToU8(JSON.stringify(index, null, 2));
  const zip = zipSync(entries, { level: 0 });
  return new Blob([zip as Uint8Array<ArrayBuffer>], {
    type: "application/zip",
  });
}

export async function prepareExport(kind: "data" | "files") {
  try {
    if (kind === "files") return await filesZip();
    const blob = await (
      await request(getDownloadAdminDataUrl(), "application/json")
    ).blob();
    const data = JSON.parse(await blob.text());
    if (!data.tables || !data.rowCounts || !Array.isArray(data.genericSections))
      throw Error(
        "The server returned an incompatible export. Refresh and try again.",
      );
    return blob;
  } catch (err) {
    if (err instanceof SyntaxError)
      throw Error("The JSON download was incomplete or invalid. Try again.");
    if (err instanceof RangeError)
      throw Error("The browser ran out of space while preparing the download.");
    if (err instanceof TypeError)
      throw Error(
        "The connection failed while downloading the export. Check your network and try again.",
      );
    throw err;
  }
}
