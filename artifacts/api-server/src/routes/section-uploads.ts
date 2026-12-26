import { updateReview } from "../lib/update-review";
import { applyUpdate } from "../lib/update-save";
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
  res.status(409).json({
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
            sql`lock table generic_sections, cohort_sections, cohort_groups, library_topics, section_files, notes, poll_responses, form_responses in share row exclusive mode`,
          );
        const skip = String(req.query.skip ?? "")
          .split(",")
          .filter(Boolean)
          .map(Number);
        const plan = await review(tx, cohortId, document, assets, skip);
        const update = plan.updating
          ? await updateReview(tx, plan, skip)
          : null;
        const token = createHash("sha256")
          .update(req.body)
          .update(
            JSON.stringify([
              cohortId,
              plan.groups,
              plan.topics,
              plan.current,
              plan.warnings,
              update,
              plan.existingFiles,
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
          if (update) {
            if (
              update.items.some((it) => !it.skip && it.view.disconnect) &&
              req.query.confirm !== "yes"
            )
              throw new UploadProblem(
                "Review disconnected answers before applying.",
              );
            return applyUpdate(
              tx,
              String(req.query.id),
              cohortId,
              plan,
              update,
              assets,
            );
          }
          return save(tx, String(req.query.id), cohortId, plan, assets);
        }
        const images = Object.fromEntries(
          [...assets.values()]
            .filter((a) => a.mimeType.startsWith("image/"))
            .map((a) => [
              update ? -a.id : a.id,
              `data:${a.mimeType};base64,${a.bytes.toString("base64")}`,
            ]),
        );
        const response = {
          token,
          updating: !!update,
          omitted: update?.omitted,
          sections: update ? update.items.map((it) => it.view) : plan.sections,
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
import { sectionPackage } from "../lib/section-package";
import { removal } from "../lib/library-removal";
import {
  ReviewLibraryRemovalBody,
  SectionPackageParams,
} from "@workspace/api-zod";
router.get(
  "/admin/section-uploads/download/:cohortId",
  requireAdmin,
  async (req, res) => {
    const input = SectionPackageParams.safeParse(req.params);
    if (!input.success) {
      res.sendStatus(400);
      return;
    }
    res
      .set("Cache-Control", "no-store")
      .json(
        await db.transaction((tx) => sectionPackage(tx, input.data.cohortId), {
          isolationLevel: "repeatable read",
        }),
      );
  },
);
router.post("/admin/library-removal", requireAdmin, async (req, res) => {
  const input = ReviewLibraryRemovalBody.safeParse(req.body);
  if (!input.success) {
    res.sendStatus(400);
    return;
  }
  try {
    const { ids, confirmation, token } = input.data;
    res.json(await removal([...new Set(ids)], confirmation, token));
  } catch (e) {
    fail(res, e);
  }
});
export default router;
