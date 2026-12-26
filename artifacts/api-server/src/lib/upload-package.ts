import { fromBufferPromise } from "yauzl";
import { crc32 } from "node:zlib";

export class UploadProblem extends Error {}
export type Asset = {
  filename: string;
  mimeType: string;
  bytes: Buffer;
  id: number;
};
const MB = 1024 * 1024;
function mediaType(name: string, bytes: Buffer) {
  if (
    /\.png$/i.test(name) &&
    bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) &&
    bytes.includes(Buffer.from("IEND"))
  )
    return "image/png";
  if (
    /\.jpe?g$/i.test(name) &&
    bytes.readUIntBE(0, 3) === 0xffd8ff &&
    bytes.includes(Buffer.from("ffd9", "hex"))
  )
    return "image/jpeg";
  if (
    /\.webp$/i.test(name) &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  if (
    /\.pdf$/i.test(name) &&
    bytes.toString("ascii", 0, 5) === "%PDF-" &&
    bytes.subarray(-1024).includes(Buffer.from("%%EOF"))
  )
    return "application/pdf";
  throw new UploadProblem(
    `${name}: use a valid PNG, JPG, WebP or PDF with a matching extension.`,
  );
}
async function unpack(bytes: Buffer, assets: Map<string, Asset>) {
  const zip = await fromBufferPromise(bytes, {
    lazyEntries: true,
    strictFileNames: true,
    validateEntrySizes: true,
  });
  const seen = new Set<string>();
  let json: Buffer | undefined;
  let expanded = 0;
  let folder = "";
  try {
    if (zip.entryCount > 256)
      throw new UploadProblem("Use no more than 256 ZIP entries.");
    for await (const entry of zip.eachEntry()) {
      const path = entry.fileName;
      const kind = (entry.externalFileAttributes >>> 16) & 0xf000;
      if (
        !path ||
        path.length > 255 ||
        /[\\:\x00-\x1f]/.test(path) ||
        path
          .replace(/\/$/, "")
          .split("/")
          .some((x) => !x.trim() || /^\.{1,2}$/.test(x.trim())) ||
        seen.has(path.toLowerCase()) ||
        entry.isEncrypted() ||
        (kind && kind !== (path.endsWith("/") ? 0x4000 : 0x8000))
      )
        throw new UploadProblem(
          "Remove unsafe paths, encrypted files, shortcuts and duplicate filenames from the ZIP.",
        );
      seen.add(path.toLowerCase());
      if (path.endsWith("/")) {
        if (entry.uncompressedSize)
          throw new UploadProblem("Invalid ZIP folder.");
        continue;
      }
      const hidden = path
        .split("/")
        .some(
          (n) => n === "__MACOSX" || n === ".DS_Store" || n.startsWith("._"),
        );
      if (!hidden && !/\.(json|png|jpe?g|webp|pdf)$/i.test(path))
        throw new UploadProblem(
          `${path}: unexpected file type. Use JSON, PNG, JPG, WebP or PDF.`,
        );
      if (
        entry.uncompressedSize > 20 * MB ||
        expanded + entry.uncompressedSize > 24 * MB
      )
        throw new UploadProblem(
          "The ZIP expands beyond 24 MB total or 20 MB per file.",
        );
      const parts: Buffer[] = [];
      for await (const chunk of await zip.openReadStreamPromise(entry)) {
        expanded += chunk.length;
        if (expanded > 24 * MB)
          throw new UploadProblem("The ZIP expands beyond 24 MB.");
        parts.push(chunk);
      }
      const data = Buffer.concat(parts);
      if (data.length !== entry.uncompressedSize || crc32(data) !== entry.crc32)
        throw new UploadProblem(`${path} is damaged.`);
      if (hidden) continue;
      if (/\.json$/i.test(path)) {
        folder = path.slice(0, path.lastIndexOf("/") + 1);
        if (json) throw new UploadProblem("Include only one JSON file.");
        json = data;
      } else
        assets.set(path, {
          filename: path.split("/").pop()!,
          mimeType: mediaType(path, data),
          bytes: data,
          id: assets.size + 1,
        });
    }
  } finally {
    zip.close();
  }
  if (!json) throw new UploadProblem("Include one JSON file in the ZIP.");
  if (
    folder &&
    folder.split("/").length === 2 &&
    [...assets.keys()].every((p) => p.startsWith(folder))
  ) {
    for (const [path, a] of [...assets]) {
      assets.delete(path);
      assets.set(path.slice(folder.length), a);
    }
  }
  return json;
}
export async function readPackage(bytes: Buffer, format: unknown) {
  if (
    !Buffer.isBuffer(bytes) ||
    !bytes.length ||
    bytes.length > 20 * MB ||
    (format !== "json" && format !== "zip")
  )
    throw new UploadProblem("Choose a JSON or ZIP file up to 20 MB.");
  const assets = new Map<string, Asset>();
  let json = bytes;
  if (format === "zip")
    try {
      json = await unpack(bytes, assets);
    } catch (e) {
      if (e instanceof UploadProblem) throw e;
      throw new UploadProblem(
        "Cannot read this ZIP. Check for damaged files or unsafe file paths.",
      );
    }
  try {
    return {
      assets,
      document: JSON.parse(
        new TextDecoder("utf8", { fatal: true }).decode(json),
      ) as unknown,
    };
  } catch {
    throw new UploadProblem(
      "The JSON is invalid. Check quotes, commas and brackets.",
    );
  }
}
