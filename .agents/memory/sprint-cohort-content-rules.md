---
name: Sprint cohort content-update rules
description: Standing rules (from the user) for editing the live AI Sales Agent Sprint cohort's content, plus a log of what changed
---
The original Sprint cohort was AGENT53 (2878), formerly "Agent Workshop"; the scripts/agent-workshop-*.mjs scripts still look it up by that old name and carry old copy, so never run or reuse them.

Rules the user set (2026-12-01):
- Change content via the admin API only. Always dry run first and show before/after per section. Write only after the user types APPLY.
- Never touch another cohort, or any section shared with another cohort.
- If a section to change already has form or poll responses: stop, report the section and the response count, and write nothing.
- Match sections by their current titles from the live API. Admins rename titles in the app, so script titles are stale.
- Copy boxes (prompt blocks): the spot where the participant pastes or types goes at the END of the box. Never put [brackets] mid-sentence.
- After writing: read back, confirm it matches the dry run, and add a line to the change log below.

**Why:** the user asked; admin-panel edits must survive, and participants' answers must never be put at risk.

## Live vs fallback (2026-12-10)
AGENT75 (prod cohort 2880, "AI Sales Agent Sprint (AGENT75)") is the LIVE cohort for the Sprint pilot. It was built from scratch on Dec 10, 2026: 18 new library sections in one open group, "Week 1 — Morning Brief". AGENT53 (2878) is the fallback; don't change it unless asked. The Week 2–4 and After the Sprint library sections were deleted that day.
**Why:** the user asked.

## Cohort message updates
When editing the facilitator message through the live admin API, send the current home message with it and read both back.
**Why:** On 2026-12-16 an omitted home message was cleared by the live API, not preserved. The original was restored from the snapshot.

## Change log
- 2026-12-16: AGENT75 Week 2 uses Week2_Walkthrough_Steps_V20261216A.md. Distinguish the open Client Management group from the existing locked Week 2 Readiness Check. AGENT53 was absent from production (2878 returned 404); do not assume the fallback is available.
- 2026-12-01: Get ready (CRM paragraph in the "connected" poll details), Set the daily routine (copy box moved the time to the end, new step 2, new insight callout), Homework → "Optional: the missing-detail test" (title + intro), Before Week 3 ("Your deal list." body).
- 2026-12-01: checked for leftover "Agent Workshop" text; none was found in participant-facing content. Renamed group "After the Workshop" → "After the Sprint"; Closing survey `recommend` question "this workshop" → "this Sprint" (0 responses at the time). The four agent-workshop-*.mjs scripts were left unchanged at the user's request.
- 2026-12-01: Get ready, poll question 3 (`connected`): title now "Connect your work calendar, work email and CRM."; details now = Leader Approval paragraph first, then one Connect apps paragraph (CRM + read-only access). Intro left as is; user will add a pointer to "Your context interview" after moving it into Before Week 1.
- 2026-12-01: Moved generic_19087 (layout row only, same id) to Before Week 1 after Get ready; renamed "Your context interview"; rewrote to 7 blocks (intro, Wispr Flow insight callout, 5 steps, optional ChatGPT/Claude box, Interview box linking grill-me-sales SKILL.md, Your context form, "Interview check" poll). "Update Morning Brief" box removed — the user will re-add it in Week 1 later. Get ready intro now ends with the pointer sentence. context-doc links in Set up Follow-Up / Set up Scorecard unchanged.
- 2026-12-01: "Write your Bot's job" → "Name your assistant" (generic_19078): new steps, insight callout added before the form, form renamed "Your assistant" with fields bot-name + w1-job (single-line). User approved applying with the old test form response (Anthony Trunzo, blockIndex 3) left in place; it now attaches to the form. There is NO admin endpoint to delete a single response, and the agent has no prod write access — deleting one needs a new admin feature plus a publish.
- 2026-12-01: "Set up Morning Brief" → "Give it its first job" (generic_19080): steps say "Your setup box" / "Open your assistant" + new step 3 "Add your context."; new callout text; Your setup box uses bot-name + w1-job; new "Add your context" box (context-doc) — this re-adds the box removed from Your context interview.
- 2026-12-01: Week 1 "Morning Brief" (the bot) → "your assistant" in Run your first brief, Fix one thing, Keep the working version, Set the daily routine, missing-detail test, Homework: three mornings (intro + step 1 only; its TO CONFIRM callout left — user will remove it later; its 2 test form responses kept with user approval). Run your first brief: new box + step 2; Set the daily routine: existing insight callout extended (not duplicated). Group name kept. Week 4 "Your crew", Closing survey, Day 30 still say Morning Brief.
- 2026-12-01: Homework: three mornings — TO CONFIRM (T2) callout REPLACED in place by an insight callout (not removed) so the 2 test form responses stay at the form's position. Missing-detail test: T4 TO CONFIRM removed. Fix one thing: callout now points to Your context in Before Week 1.
- 2026-12-01: "one job"/"Bot" wording → "your assistant": conf-setup question in Before we start AND Closing survey (kept matching for comparison), Set your first guardrail rule callout (its TO CONFIRM left), missing-detail form heading, Before Week 2 line.
- Responses are keyed by block POSITION (blockIndex): removing/inserting a block before a form/poll that has responses detaches them. Replace in place instead.
- The copy-box empty-answer placeholder and "Include in workbook" switch were already published on 2026-11-24 (verified in the live bundle) — don't tell the user they're unpublished.
- Layout moves use PUT /admin/cohorts/:id/sections, which replaces ALL rows (new row ids, same sectionIds) — send every row, change only the target.
