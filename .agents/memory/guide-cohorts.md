---
name: Guide cohorts
description: Rules for cohorts built from an imported guide package (guide block, settings.guide, import script)
---
- Rule: guide content lives only in the ignored package folder under `.local/` and in the database. Never put learner text, people's or company names, or the cohort code in tracked files.
  **Why:** the GitHub repo is public and the user asked for this.
  **How to apply:** put workshop-specific step ids and placements in the package's config; app code reads them from the block or `settings.guide`.
- Rule: `settings.guide` is JSON text, not an object.
  **Why:** jsonb reorders keys and the prep-context order matters.
- Images are stored once per cohort, so a guide block may use a file attached to another section. Copying one section or deleting a module's section can affect other modules' screenshots.
- Decisions for later phases are in the package's NOTES.md.
- Rule: a field with per-choice drafts stores each draft under `<key>.<choice>`; the plain key only holds text typed before a choice. Read both when reporting on answers.
- The package folder holds the comparison with the authored format module and the browser checks; rerun them after changing guide copy, card or route code.
