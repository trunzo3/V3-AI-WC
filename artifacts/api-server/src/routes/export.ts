import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { pool } from "@workspace/db";
import {
  DownloadAdminDataResponse,
  DownloadExportPartParams,
  ListExportFilesResponse,
} from "@workspace/api-zod";
import { requireAdmin } from "../middlewares/auth";

const router: IRouter = Router();
router.use("/admin/export", requireAdmin, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/admin/export", async (_req, res): Promise<void> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const names = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    const tables: Record<string, Record<string, unknown>[]> =
      Object.create(null);
    const rowCounts: Record<string, number> = Object.create(null);
    for (const { tablename } of names.rows) {
      const quoted = `"${tablename.replaceAll('"', '""')}"`;
      // Never transfer the encoded file bodies, even from Postgres to Node.
      const columns =
        tablename === "section_files"
          ? "id, section_id, safari_library_id, filename, mime_type, size_bytes, uploaded_at"
          : "*";
      const result = await client.query(
        `SELECT ${columns} FROM public.${quoted}`,
      );
      tables[tablename] = result.rows;
      rowCounts[tablename] = result.rows.length;
    }
    await client.query("COMMIT");
    const exportedAt = new Date().toISOString();
    // Legacy restore-generic-sections.mjs reads camelCase at the top level.
    const genericSections = tables.generic_sections.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([key, value]) => [
          key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()),
          value,
        ]),
      ),
    );
    res.set(
      "Content-Disposition",
      `attachment; filename="iqmeeteq-data-${exportedAt.slice(0, 10)}.json"`,
    );
    res.json(
      DownloadAdminDataResponse.parse({
        exportedAt,
        formatVersion: 3,
        rowCounts,
        tables,
        genericSections,
      }),
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// A multiple of four so every part decodes independently to at most 6 MiB.
const partLength = 8 * 1024 * 1024;
router.get("/admin/export/files", async (_req, res): Promise<void> => {
  const { rows } = await pool.query(
    `SELECT id, section_id AS "sectionId", filename,
    size_bytes AS "sizeBytes", greatest(1,ceil(octet_length(storage_path)::numeric / $1)::int) AS parts
    FROM section_files ORDER BY id`,
    [partLength],
  );
  res.json(ListExportFilesResponse.parse(rows));
});

router.get("/admin/export/files/:id/:part", async (req, res): Promise<void> => {
  const parsed = DownloadExportPartParams.safeParse(req.params);
  if (
    !parsed.success ||
    !Number.isSafeInteger(parsed.data.id) ||
    parsed.data.id > 2147483647 ||
    !Number.isInteger(parsed.data.part) ||
    parsed.data.part > 128
  ) {
    res.status(400).json({ error: "Invalid file or part number." });
    return;
  }
  const { id, part } = parsed.data;
  const { rows } = await pool.query(
    `SELECT substring(storage_path FROM $2::int FOR $3::int) AS body
    FROM section_files WHERE id=$1`,
    [id, 1 + (part - 1) * partLength, partLength],
  );
  if (!rows.length || (!rows[0].body && part > 1)) {
    res
      .status(404)
      .json({
        error: "A file or part is no longer available. Restart Export files.",
      });
    return;
  }
  res
    .type("application/octet-stream")
    .send(Buffer.from(rows[0].body, "base64"));
});

const exportError: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  req.log.error({ err }, "Export failed");
  const message =
    err.code === "57014"
      ? "The database query timed out."
      : err.code === "ECONNREFUSED" || err.code === "ETIMEDOUT"
        ? "The server could not connect to the database."
        : err.code === "42501"
          ? "The database denied read access."
          : err.code === "ERR_STRING_TOO_LONG"
            ? "The export is too large to generate."
            : err.code?.startsWith?.("42")
              ? "The database could not read the expected tables or columns."
              : "The server could not prepare the export. Check the server logs for request " +
                req.id +
                ".";
  res.status(500).json({ error: message });
};
router.use("/admin/export", exportError);
export default router;
