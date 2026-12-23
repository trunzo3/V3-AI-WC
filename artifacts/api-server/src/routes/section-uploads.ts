import express, { Router, type IRouter, type Response } from "express";
import { createHash } from "node:crypto";
import { z } from "zod/v4";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAdmin } from "../middlewares/auth";
import { readPackage, UploadProblem } from "../lib/upload-package";
import { review } from "../lib/upload-review";
import { save, undo } from "../lib/upload-save";
const router: IRouter = Router();
function fail(res: Response, error: unknown) {
  if (error instanceof UploadProblem) {
    res.status(400).json({ error: error.message });
    return;
  }
  res
    .status(409)
    .json({
      error:
        "The upload could not be completed. Nothing was changed. Review the file and try again.",
    });
}
router.post(
  "/admin/section-uploads",
  requireAdmin,
  express.raw({
    type: "application/octet-stream",
    limit: "20mb",
    inflate: false,
  }),
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const cohortId =
        req.query.cohort === "library" ? null : Number(req.query.cohort);
      if (
        cohortId !== null &&
        (!Number.isSafeInteger(cohortId) || cohortId <= 0)
      )
        throw new UploadProblem("Choose a destination.");
      const { assets, document } = await readPackage(
        req.body,
        req.query.format,
      );
      const commit = req.query.action === "add";
      const result = await db.transaction(async (tx) => {
        if (commit)
          await tx.execute(
            sql`lock table generic_sections, cohort_sections, cohort_groups, library_topics in share row exclusive mode`,
          );
        const plan = await review(tx, cohortId, document, assets);
        const token = createHash("sha256")
          .update(req.body)
          .update(
            JSON.stringify([
              cohortId,
              plan.groups,
              plan.topics,
              plan.current,
              plan.warnings,
            ]),
          )
          .digest("hex");
        if (commit) {
          if (
            plan.errors.length ||
            token !== req.query.review ||
            !z.uuid().safeParse(req.query.id).success
          )
            throw new UploadProblem(
              "The file or destination changed. Preview it again before adding.",
            );
          return save(tx, String(req.query.id), cohortId, plan, assets);
        }
        const images = Object.fromEntries(
          [...assets.values()]
            .filter((a) => a.mimeType.startsWith("image/"))
            .map((a) => [
              a.id,
              `data:${a.mimeType};base64,${a.bytes.toString("base64")}`,
            ]),
        );
        const response = {
          token,
          sections: plan.sections,
          errors: plan.errors,
          warnings: plan.warnings,
          images,
        };
        if (Buffer.byteLength(JSON.stringify(response)) > 31 * 1024 * 1024)
          throw new UploadProblem(
            "This preview is too large. Split it into two uploads.",
          );
        return response;
      });
      res.json(result);
    } catch (error) {
      fail(res, error);
    }
  },
);
router.delete("/admin/section-uploads/:id", requireAdmin, async (req, res) => {
  try {
    await db.transaction((tx) => undo(tx, String(req.params.id)));
    res.json({ success: true });
  } catch (error) {
    fail(res, error);
  }
});
export default router;
