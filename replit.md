# Workspace

## Overview

pnpm workspace monorepo for the **IQmeetEQ Workshop Companion App** (v2.1 backend).

The app uses a **cohort system**: each workshop runs as its own virtual app
instance. Participants join a cohort via a short cohort code and unlock
sections individually as the facilitator shares per-section codes.

Currently this repo contains only the backend (Express API + PostgreSQL). A
front-end will be added later and will consume the generated API client.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **Sessions**: `cookie-session` (signed cookie `iqmeq_session`)
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Layout

```
artifacts/
  api-server/          Express 5 API server (the v2.1 backend)
  workshop/            React + Vite participant + admin frontend
  mockup-sandbox/      Vite component preview (used for canvas mockups)
lib/
  api-spec/            OpenAPI 3.1 source-of-truth (openapi.yaml + orval config)
  api-client-react/    Generated React Query hooks (do not edit directly)
  api-zod/             Generated Zod schemas (do not edit directly)
  db/                  Drizzle schema, migrations, db client (composite lib)
```

## Frontend (`artifacts/workshop`)

Two surface areas:

- **Participant app** (`/`): login → cohort code entry → workshop sections.
  - Email-first returning flow: a debounced onChange check (400ms) calls
    `POST /api/auth/check-email` while the user types. If the email exists,
    the workshop-code field hides, the name pre-fills, and the button text
    changes to "Continue". On blur the check fires immediately (cancels
    debounce). On successful login the stale `/auth/me` query cache is
    removed before SPA navigation to prevent redirect loops.
  - Driven by `POST /api/auth/check-email` (unauthenticated, returns
    `{ exists, name }`).
  - The gear icon (bottom-left) is a wouter `<Link to="/admin/login">`, no
    inline admin form on `/`.
- **Admin panel** (`/admin/login`, `/admin`): two-tier layout.
  - **Global tabs**: Cohorts, Tool Safari, Links to LLMs, Feedback, Settings.
  - LLM tools have per-tool `showInSidebar` and `showInVerification` flags
    (default `true`). The participant Sidebar and the Day1 verification-test
    section both filter by their respective flag.
  - **Per-cohort tabs**: Sections, Participants, Responses.
  - Tab headers are grouped under visible **GLOBAL** / **COHORT** labels.
  - The header has a cohort switcher (selection persisted in
    `localStorage["workshop-admin-cohort-id"]`) plus stats cards scoped to the
    selected cohort.
  - Generic sections use the shared `BlockCatalog` and an inert participant preview. Admin saves and restores review answer counts and linked questions on the server. Route edits of existing sections through the versioned update path; `section_versions` retains the last 20 replaced snapshots per section without file bodies. New clones are assembled before their first committed version.
  - Generic-section bodies use a block editor (reorderable);
    cohort facilitator + home-screen messages use a Tiptap WYSIWYG
    (`components/admin/RichTextEditor.tsx`, with bold/italic/underline).
  - The "Section library" card on the Sections tab is grouped by **topic**
    (admin-managed via "Manage topics": add/rename/reorder/delete-if-empty)
    and exposes per-row **View** (read-only preview dialog) and **Add to
    group…** (menu of the selected cohort's groups → appends a new
    cohort_section row); rows already present in the cohort show an "In this
    cohort" badge. Only uploaded sections outside the current cohort have an inline library pencil (other editing
    happens in the dedicated create/edit dialog, which has a Topic select and,
    on create, an optional "Also add to group").
  - **Groups replace the fixed levels 1–4** (see "Groups and topics" below).
    Sections → Manage groups is the only Groups editor (rename, reorder, open/locked,
    add — new groups start locked —, delete only when empty); the Sections
    tab lists sections under group headings with a per-row Group select.
    The nullable group setting `startsExpanded` controls only the initial sidebar display. Null keeps automatic expansion for groups with unlocked sections. It does not grant access.
    The New cohort dialog has "Start with: Starting
    sections / Empty".
  - Cohorts have a `home_message` HTML field rendered above the action cards
    on the participant home page (`data-testid="home-message"`).
  - Legacy: `settings.levelNames` / `tier_access` / `cohort_sections.level`
    are frozen (still written for compatibility, never read for display or
    access once a cohort is converted to groups).
  - Cohorts can be duplicated (Cohorts → copy icon → new name + code;
    `POST /api/admin/cohorts/:id/duplicate`). Copies settings, groups (names,
    order, open/locked), messages, and every section row. Admin-created generic
    sections are cloned into new library rows (independent content); built-in
    sections and seeded (slugged) modules are referenced. Seeded-module
    tombstones are copied; files attached to cloned sections are cloned and
    their download/image `fileId`s remapped. Cross-section links are rewritten
    in a second pass after every clone exists: `{{generic_<old>:<field>}}` in
    prompt content and field prefill, and recap `source`, become the cloned
    section's id whenever that section was cloned in the same duplicate
    (forward links and self-links included); links to built-ins, slugged
    modules and sections outside the source cohort are left alone. No
    participants/notes/unlocks/responses. A source row pointing at a missing
    library section aborts (409).
  - **Make editable** (Cohorts → Sections → pen icon on a built-in row;
    `POST /api/admin/cohorts/:cohortId/sections/:sectionId/make-editable`).
    Converts one cohort's built-in row into a brand-new generic library
    section using the hand-transcribed block catalog in
    `artifacts/api-server/src/lib/builtin-conversions.ts` (one entry per
    built-in id: `fixed([...blocks])`, a `(ctx) => blocks` function when the
    built-in reads LLM tools / content variants at runtime, or
    `blocked("element")`). Same title/goal/type/notes setting, badge null,
    `defaultLevel` = the row's level; RICECO / 6 Ways field sets become one
    `form` block with `cardLayout` and the original field keys. The cohort's
    row is repointed keeping level/sortOrder/displayName/visible/code/
    codeActive; other cohorts are unaffected; participant notes for this
    cohort are *copied* to matching field keys (+ `notes`); attached files
    stay on the built-in. Blocked built-ins (Tool Safari, Map Your
    Workflows, Red / Yellow / Green) return 422 `{error, blockedBy}` — no
    partial conversions. The button is disabled while the section list has
    unsaved edits. When a built-in component's content changes, update its
    catalog entry too.
  - The participant home header shows the cohort name (from `/api/auth/me`)
    in place of the legacy "VESTIBULE" / "Cohort: CODE" label.
  - Tool Safari upload uses a styled "Upload PDF Guide" button that triggers
    a hidden native file input.
  - Tool Safari tab → Cohort lineup has an "Include Tool Safari in this
    cohort" switch (`ToolSafariIncludeSwitch.tsx`, `GET/PUT
    /api/admin/cohorts/:cohortId/tool-safari` `{included}`). Only the row with
    section_id exactly `tool-safari` counts (alias `__copyN` rows untouched).
    ON: un-hide the existing row (nothing else changes) or create one at the
    bottom of the first group (level 1, code SAFARI, active); no groups → 409
    "Add a group in the Sections tab first." OFF: visible=false, never
    deleted. Admin-only; nothing in the seed calls it. This is the only way to
    add Tool Safari to a cohort (it's blocked from Make editable).
  - Every section row on the Sections tab has a paperclip button that opens
    `components/admin/SectionFilesDialog.tsx` (generalized from
    SafariFilesDialog; keyed by `sectionId` only) to upload/list/delete files
    for that section. The generic-section block editor's "Download button"
    block picks from files attached to `generic_<id>` and defaults the button
    label to the chosen filename.

Admin UI consumes the generated client from `@workspace/api-client-react`. Only
the bulk endpoints `PUT /admin/cohorts/:id/sections` and
`PUT /admin/cohorts/:id/safari-tabs` accept **raw arrays** (no wrapper
object). All others use the documented OpenAPI shapes.

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and
  Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run seed` — idempotent seed
  (base cohorts only on an empty database, LLM tools, safari library,
  feedback categories, settings)
- Run via the configured workflow `artifacts/api-server: API Server`
  (do **not** run `pnpm dev` at the workspace root)
- `[API_BASE=https://host] [APPLY=1] node scripts/caltrans-day5-v2.mjs` — builds
  the Caltrans Day 5 v2 cohort (T4DAY5V2) by duplicating T4DAY5 via the admin
  API and revising the copy only (8 section edits, 4 new library sections,
  Level 4 layout). Dry run by default; idempotent; refuses to edit a library
  section attached to any other cohort; verifies the original is unchanged.
- `[API_BASE=…] [APPLY=1] [TARGET_CODE=T4DAY5 ORIGINAL_CODE=AI-LEADER] node scripts/day5-v2-hide-prompt-boxes.mjs`
  — sets `showPromptBox: false` on nine named forms in the Day 5 v2 cohort
  (default codes T4DAY5V2 / T4DAY5; on production the v2 copy is cohort 1963
  code T4DAY5 and the original is 1370 code AI-LEADER). Dry run by default,
  same safety rules as caltrans-day5-v2.mjs.
- `node scripts/restore-generic-sections.mjs <export.json>` — restore emptied
  library sections from a full JSON export via the admin API (dry run by
  default; `APPLY=1` writes, `KEEP_LIVE_LEVEL=1` leaves defaultLevel alone,
  `API_BASE`/`ADMIN_PASSWORD` target production)

## Environment

Required env vars (managed via Replit Secrets):

- `DATABASE_URL` — PostgreSQL connection string
- `SESSION_SECRET` — secret for signing the `iqmeq_session` cookie
- `ADMIN_PASSWORD` — shared admin password (used by `POST /api/admin/login`)

## Backend architecture

### Cohort model

- Participants see the word 'Program'; admin screens, code, and the database use 'cohort'. Do not rename cohort in code or admin.
- A **cohort** owns its participants, section visibility/codes, content
  variants, safari tab assignments, facilitator message, a
  `workbook_enabled` boolean (default `true`) that controls whether the
  sidebar "Download Workbook" button appears for participants (the home
  page no longer has a workbook link), plus independent `show_self_assessment`
  (new cohorts default false) and `show_contact_cards` (default true) booleans.
  Both are copied on duplication and exposed on `/api/auth/me` as
  `showSelfAssessment` and `showContactCards`. The former controls the Home
  self-assessment card and `/levels` access; the latter controls Home contact
  cards and their top-bar links. The old `show_coaching_links` value is frozen
  for audit. Participant-facing wording uses "Program"/"Workshop code" (workbook
  cover label, login and workbook/sections error messages).
- Workbook cover/footer text lives in `cohorts.settings` (no columns):
  Participant branding also lives in `settings`: `logos` (up to three ordered
  built-in or uploaded-image entries), `talkCards` (two cards), and
  `facilitatorMessageHeading`. Missing logos use the existing IQmeetEQ logo;
  blank wording and headings show nothing; defaults are stored when created. Card 2 requires
  both title and link. Show contact cards hides both cards and both nav
  links independently of self-assessment. Logos affect signed-in home/workshop/self-assessment headers only,
  not login or PDF. Cohort creation accepts settings; updates merge them;
  duplication copies all branding settings and references immutable logo assets.
  Logo uploads use existing database-backed `section_files` storage with the
  reserved `cohort-logo` section id (PNG/JPG/SVG, 2 MB maximum). Only admins
  upload; image reads require admin access or a participant whose cohort uses
  that asset. Removing a logo from a cohort does not delete a shared asset.

  Workbook-specific keys:
  `workbookTitle` (default: cohort name), `workbookSubtitle`
  (default: open groups' names joined with " · "; none → no subtitle),
  `workbookBrand` (new-cohort value: "IQmeetEQ Workshop Companion"). Values are
  trimmed; blank title/subtitle = automatic, blank brand = no brand; exactly `-` = show nothing. The admin form always
  sends all three (empty string clears) because the update endpoint merges
  `settings` rather than replacing it. The PDF is two Puppeteer renders
  merged with pdf-lib: a zero-margin, footer-less full-bleed cover, then the
  body with the footer ("brand — name" / "Page X of Y", cover excluded).
- **The app never creates cohorts on startup except on an empty database.**
  `ensureSeedCohorts()` in `seed.ts` checks `count(*) from cohorts` first;
  only when it is zero (brand-new database) does it create the base cohorts
  `WORKSHOP` ("Default Workshop") and `LIVE2026` ("Live Event"). Once any
  cohort exists, a deleted base cohort stays deleted across restarts. The
  seeded-module attachment step iterates whatever cohorts exist and simply
  does nothing for cohorts that are gone. Cohort code lookups are
  case-insensitive (`lower(cohort_code) = lower(input)`).
- `[API_BASE=https://host] [APPLY=1] ADMIN_PASSWORD=… node scripts/agent-workshop-setup.mjs` (dry run by default) —
  builds the Agent Workshop cohort (code AGENT, empty start, six locked groups,
  37 library sections in topic "AI Agents") from the V20261112B content spec.
  Idempotent: matches sections by title and never rewrites existing content,
  except resolving `{{key:field}}` copy-box links to `{{generic_N:field}}`.
  AGENT is on the keep list of `delete-cohorts.mjs` (which refuses to run
  while any keep code is missing from the target).
- `[API_BASE=https://host] [APPLY=1] node scripts/guide-import.mjs <package-folder> <cohort-code>`
  (dry run by default, safe to rerun) — imports an authored guide into its own
  cohort: one `guide` block per section plus `settings.guide` (JSON text). When
  `settings.guide` is present, Home and Workshop show the guide screens
  (`components/guide/`) with no polling, unlock box or Feedback button.
  Login returns `guide` and the browser session keeps it, so only guide sessions
  wait for their cohort; every other cohort draws at once. Answers are ordinary
  notes under the module's section; card edits and Resume are notes under the
  section id `guide`. Copy text and card rules are pure functions in
  `lib/guide-format.ts`, addresses and routes in `lib/guide-routes.ts`
  (`pnpm --filter @workspace/workshop run test`, made-up content only). Guide
  content stays in the package folder and database, never in tracked files.
- `[API_BASE=https://host] [APPLY=1] [KEEP_CODES=A,B] node scripts/delete-cohorts.mjs`
  — deletes every cohort not in the keep list (default: TEST-NG, SCZ,
  T4DAY5, DAVIS, AI301SVP) via the admin API: participants first (cascades
  notes, unlocks, workflow maps, feedback, form and poll responses), then
  the cohort (cascades groups, section rows, variants, safari tabs,
  tombstones). Library sections and uploaded files are never touched. Dry
  run prints KEEP/DELETE with participant and response counts; stops with
  exit 2 if any keep code is missing.
- Creating a new cohort auto-seeds `cohort_sections` from the **starting
  set** (`STARTING_SET_SECTIONS` in `lib/cohort-sections.ts` = `ALL_SECTIONS`
  minus every Level 4 built-in, + `SECTION_CODE_CONFIG`). **Level 4 holds
  library (`generic_`) sections only**: the Level 4 built-ins
  (advocating-adoption, addressing-resistance, navigating-risk,
  cognitive-erosion, team-prompt-libraries, reporting-ai-failures,
  status-quo-bias, county-change-framework, county-change-message) keep
  their component code, workbook content and catalog entries but are never
  inserted into a cohort again. **The app never adds sections to an
  existing cohort on its own** — the startup seed no longer syncs
  `cohort_sections` (only seeded Level 3 modules, see below).
  `scripts/level4-cleanup.mjs` (admin API, dry run / `APPLY=1`, `API_BASE`)
  is the one-time cleanup that converted RICECO rows and removed built-in /
  hidden rows from Level 4 in every cohort.

### Workbook PDF export

- `GET /api/workbook/download` (`artifacts/api-server/src/routes/workbook.ts`)
  renders a branded multi-page PDF of the participant's unlocked sections
  with their notes, generic content blocks, hardcoded reference content,
  and workflow map. **All unlocked, non-skipped sections are included** —
  empty sections render with a "No notes recorded" muted-italic state in
  the gold "Your Notes" block. Per-section template order: badge → title →
  goal box → reference content (or closing quote block for `closing`) →
  generic blocks → structured fields (RICECO/RYG/6Ways) → workflow map →
  gold "Your Notes" block. Pages: cover, table of contents, section pages
  grouped by level, and a footer with page numbers and the participant's
  name.
- Hardcoded reference content per section lives in `SECTION_REFERENCE_CONTENT`
  (verification-test, tool-safari, riceco-framework, draft-with-riceco,
  llm-peer-review, distill, prepare, synthesize, power-follow-ups,
  what-ai-is, persistent-context, red-yellow-green, capstone,
  overnight-assignment, overnight-harvest, workflow-configurator,
  status-quo-bias, county-change-framework, county-change-message). The
  `closing` section pulls quote/subtext from `content_variants` rows
  (sectionId='closing', blockKey IN ('closing_quote','closing_subtext'))
  with `FALLBACK_CLOSING_QUOTE` / `FALLBACK_CLOSING_SUBTEXT` constants
  used when the cohort has no overrides.
- Brand: navy `#1A2744`, gold `#C8963E`, cream `#FDFBF7`; DM Serif Display
  for headings + DM Sans for body, loaded from Google Fonts.
- Renderer: `puppeteer-core` driving the system Chromium. The executable
  path is resolved once via `PUPPETEER_EXECUTABLE_PATH` or `which chromium`
  and cached. `puppeteer-core` is externalized in `build.mjs`.
- Returns `403` when the cohort has `workbook_enabled = false`. Filename
  is `iqmeeteq-workbook-<name-slug>-YYYY-MM-DD.pdf`.
- Triggered from the sidebar "Download Workbook" button
  (`artifacts/workshop/src/components/workshop/Sidebar.tsx`) and the muted
  "Download your workbook" link on the home screen
  (`artifacts/workshop/src/pages/home.tsx`); both gated on
  `cohort.workbookEnabled`.

### Sections

Sections come from two sources:

1. **Hardcoded sections** — defined in `artifacts/api-server/src/lib/sections.ts`
   (`ALL_SECTIONS`). Add a new entry here to ship a new section to all cohorts.
   Default per-cohort unlock codes live in
   `artifacts/api-server/src/section-codes-config.ts` as
   `SECTION_CODE_CONFIG: SectionCodeEntry[]`, where one code can map to many
   section ids (entering the code unlocks all listed sections at once).
2. **Generic sections** — created by admins, stored in `generic_sections`,
   referenced by id `generic_<id>` from `cohort_sections`. Bodies are stored
   as a `content_blocks` jsonb array; block `type` is one of
   `text | prompt | callout | cards | steps | link | field | form | download | image | recap`
   (union in `lib/db/src/schema/generic-sections.ts`, zod validation in
   `admin.ts`). Text blocks render as HTML (Tiptap WYSIWYG); prompt blocks
   render as a navy box with a gold "Prompt N" pill and a CopyButton.
   `download` blocks reference a file attached to the same section
   (`{type:"download", fileId, label?}`) and render one download button.
   Prompt `content`, form `template` and field `prefill` (the field's optional starting text)
   may contain `{{sectionId:fieldKey}}` placeholders that resolve to the
   participant's own saved answer from another section (empty string if
   unsaved, never raw `{{...}}` on screen). The left side accepts a section
   id (`generic_7`, hardcoded id) or a seeded module slug
   (`{{prompt-2:org-website}}`). Resolution happens client-side via
   `hooks/use-resolve-template.ts` (the GET /notes/:ref route maps a slug to
   its generic_N id server-side) and server-side in `workbook.ts` for the
   PDF (slug→id map built from `generic_sections.slug`). A field's prefill
   only seeds the input; edits save to that field normally and never write
   back to the referenced source field.
   Seeded generic modules: `generic_sections.slug` is a stable,
   author-defined key (unique, null for admin-created sections). The module
   list lives in `api-server/src/lib/seeded-generic-sections.ts`
   (`SEEDED_GENERIC_MODULES`: slug, title, badgeLabel, showNotesField,
   level, sortOrder, code, contentBlocks). `pnpm --filter
   @workspace/api-server run seed` upserts each module by slug (reseeding
   restores seeded content in place — never duplicates, never renumbers)
   and ensures a cohort_sections row in the default WORKSHOP cohort at the
   module's level, locked (`code_active=true`) behind the module's code;
   existing cohort_sections rows are never modified, so admin placement
   changes survive reseeds. Reseeding never deletes modules — removing a
   module from `SEEDED_GENERIC_MODULES` stops it being recreated, but its
   existing `generic_sections`/`cohort_sections` rows must be deleted by
   hand and the remaining cohort_sections `sort_order` gap closed by SQL.
   Current seeded modules: the fourteen "AI Builder" Level 3 modules
   (sortOrder 1–14, each behind its own code):
   `what-vibe-coding-is` (PATH), `the-idea` (IDEA), `prompt-1` "Start
   Your App Build" (ONE), `app-anatomy` (ANATOMY), `prompt-2` "Make It
   Yours" (TWO), `when-it-doesnt-work` (FIX), `product-requirements`
   (REQ), `build-your-prd` (PRD), `overnight`
   (OVERNIGHT), `showcase` (SHOW), `iteration-mechanics` (MECH),
   `build-sprint` (SPRINT), `github-save-point` (SAVE), `closing` (SHIP).
   `build-your-prd` uses a `form` block with `preview: true`: its four
   fields assemble into a live preview box (labeled `${label}: ${value}`,
   empty fields skipped) that updates as the participant types, with the
   copy button attached to that box.
   **Form block options (all optional, all default to legacy behavior):**
   `cardLayout` renders each field in its own bordered card (gold uppercase
   label pill, optional bold per-field `heading`, muted italic helpText,
   then the input — same look as the hardcoded 6 Ways Worksheet); Copy and
   the assembled text are unchanged. `collectResponses` (default false)
   adds a Submit button next to Copy that POSTs the assembled text to
   `POST /api/responses` (`{sectionId, blockIndex, responseText}`;
   `blockIndex` = position in `contentBlocks`) — stored in `form_responses`
   (unique per participant+section+block; resubmit updates the row). The
   button reads "Submit" → "Submitting…" (disabled) → after success a green
   "✓ Submitted h:mm" status (`submitted-status-<section>-<block>`,
   participant's local time from the row's `updatedAt`) sits beside the
   button, which now reads "Update submission" (same request, refreshes the
   time). Prior submissions are loaded from `GET /api/responses/mine`
   (`listMyFormSubmissions`: sectionId, blockIndex, updatedAt) so the state
   survives a reload. `responsesOpen` (default true) false → disabled
   "Submissions closed" (the ✓ Submitted status still shows if they had
   submitted) and the API returns 403. The route rejects non-form / non-collecting blocks (400) and locked
   sections (404, via `lib/section-access.ts`). `formName` labels the form
   in the admin **Responses** tab (COHORT group, `tabs/ResponsesTab.tsx`):
   `GET /api/admin/cohorts/:cohortId/responses?sectionId=&blockIndex=`,
   newest first, polled every 2s, "New" badge for arrivals since the tab
   opened, filter dropdown of collecting forms and polls attached to the
   cohort in **course order** (cohort groups in sort order → sections by
   sortOrder → block index; the tab re-sorts the cohort-sections rows
   itself and renders one `SelectGroup`/`SelectLabel` heading per group,
   `responses-filter-group-<groupId>`, with "All forms" first),
   per-card Copy and "Copy all" (participant name line + text per entry).
   With a single form or poll selected, a **response-rate panel**
   (`response-rate-panel`) tops the card content: "<answered> of <total>
   answered" (`response-rate-text`) and "<percent>%"
   (`response-rate-percent`, rounded) over an accent progress bar, with the
   note "Counted against the <total> people who have signed in to this
   cohort. Updates as people submit."; total 0 → "No one has signed in to
   this cohort yet." answered/total come from the non-responders endpoint
   (below) so the Board and this panel always agree. Below it, a **"Hasn't answered (N)"** panel
   (`non-responders-panel`, heading `non-responders-heading`, rows
   `non-responder-<participantId>`) sits above the responses: every cohort
   participant without a submission for that exact section+block, sorted
   by name, name + email, note "Only lists people who have signed in to the
   Companion.", Copy button (`button-non-responders-copy`, one
   `Name <email>` per line). Backed by
   `GET /api/admin/cohorts/:cohortId/non-responders?sectionId=&blockIndex=`
   (`adminListCohortNonResponders`: `{kind: "form"|"poll", answered,
   total, participants}` — answered = distinct cohort participants with a
   submission for that block, total = participants in the cohort; uses
   `poll_responses` when the block is a poll, else `form_responses`),
   polled every 2s like the responses list. Both panels are hidden on "All
   forms". **Download CSV** (`button-responses-download-csv`, polls only,
   next to Copy all): client-side CSV of the loaded poll results, one row
   per answered participant sorted by name — Name, Email, Submitted ("Nov
   12, 2026 5:41 PM", admin's local time), one column per question (choices
   joined with "; "), plus a comment column right after any question with
   `allowComment` (headed by its `commentLabel` or "Comment"). UTF-8 with
   BOM, RFC 4180 quoting; file name `<cohort name> - <poll name> -
   <YYYY-MM-DD>.csv` with `\ / : * ? " < > |` stripped. The admin
   poll-results response includes `participantEmail` for this.
   The OpenAPI operationId is `adminListCohortFormResponses` — an id ending
   in "Responses" collides with orval's generated names.
   **Identifier fields:** a form field with `identifier: true` (editor
   checkbox "Identifier — show on the response card, exclude from copied
   text", `checkbox-form-field-identifier-<block>-<field>`) is left out of
   the assembled preview/Copy/submitted text (a `{key}` template token for
   it resolves to ""). Its value is sent as `identifiers` (label → value,
   in field order) with the submission and stored in
   `form_responses.identifiers` (plain `json`, not `jsonb`, to keep field
   order; null for older rows). The Responses card shows the values joined
   with " · " as a bold line (`response-identifiers-<id>`) under the
   form · section · time line; card Copy and Copy all never include it.
   The workbook still prints identifier fields with the rest of the form.
   **`showPromptBox`** (default true; missing = true, distinct from the
   legacy `preview` flag) controls only the navy "Your prompt" box with the
   assembled text. **`showCopyButton`** (missing = follows the effective
   `showPromptBox`, so older forms look unchanged) controls the Copy button.
   **`boxLabel`** (string) sets the gold label on the box: missing =
   "Your prompt" (and the original "…your prompt will assemble here."
   placeholder); any text = shown as typed in the uppercase pill
   (`form-box-label-<section>-<block>`); empty string = no pill at all.
   When set (including empty) the empty-box placeholder reads "Fill in the
   fields above and your answers will appear here." The workbook never
   prints the box or its label. Editor input "Box label (leave blank for no
   label)" (`input-form-box-label-<blockIndex>`, shows the effective value,
   hidden while "Show prompt box" is unchecked, saves exactly as typed).
   Box shown: Copy (if on) and Submit (if collecting) sit inside the box.
   Box hidden: one action row (`form-submit-row-<section>-<block>`) renders
   with the fields — card layout → inside the LAST field's card under its
   text box behind a thin divider; stacked layout → directly under the last
   field — holding Copy (if on; same assembled text, `buttonLabel` or
   "Copy") then Submit + status (if collecting). With more than one field
   the row shows muted text on the left: "Sends all your answers above." if
   collecting, else "Copies all your answers above." Box hidden, Copy off,
   not collecting → nothing below the fields. Identifier fields are excluded
   from copied and submitted text in every case. Fields still auto-save as
   notes; the workbook prints unchanged. Editor checkboxes "Show prompt box"
   (`checkbox-form-show-prompt-box-<blockIndex>`) and "Show Copy button"
   (`checkbox-form-show-copy-button-<blockIndex>`, displays the effective
   value and writes an explicit `showCopyButton` when toggled).
   **`oneSubmissionOnly`** (form and poll blocks, optional, missing =
   false): editor checkbox "One submission only — participants can't change
   their answer after submitting" (`checkbox-one-submission-<blockIndex>`;
   on forms only shown while Collect responses is on). Participant view
   once they have submitted: green "✓ Submitted h:mm" with no button plus
   the muted line "Your answer is submitted and can't be changed."
   (`submit-locked-<section>-<block>` / `poll-locked-…`); poll choices and
   comment boxes are disabled/read-only showing the submitted answers, form
   fields (`NotesField readOnly`) are read-only (they show the auto-saved
   notes). `POST /api/responses` and `POST /api/poll-responses` return 409
   `{error: "Already submitted."}` when the flag is on and a row already
   exists for that participant+section+block. If the client ever gets a
   409 anyway (stale bundle / stale section data), it switches to the locked
   view and refetches `…/mine` instead of showing an error toast. Copy still
   works.
   **Board view** (`pages/admin/board.tsx`, wouter route
   `/admin/board/:cohortId/:sectionId/:blockIndex`): projector-style
   full-screen wall of one form's submissions, opened in a new tab via the
   Responses tab "Open board" button (`button-open-board`, enabled only
   when a specific form is selected). Read-only; polls the same admin
   responses endpoint (+ cohort, participants, sections, generic library
   for names/totals) every 2s; admin-session gated like the dashboard.
   Header (`board-header`): navy, cohort + form name, pulsing gold dot
   (static under reduced motion) with "N of T submitted" or, when any card
   has a table number, "N tables submitted" (distinct). Cards
   (`board-card-<id>`): title "Table N" (+ Table name subline) or
   participant name — table fields are read from `identifiers` first, then
   from "Table number:"/"Table name:" lines in the text; body = "The goal:"
   value, else first labeled value, at 24px, else full text; footer
   relative time + NEW tag (baseline = first load). The header count reads
   "<answered> of <total> answered · <percent>%" for forms and polls alike,
   from the non-responders endpoint (same numbers as the Responses tab; the
   old "N tables submitted" variant is gone). Click expands to full
   width with a `Label: value` definition list (split on first ": ",
   case-insensitive labels; unparseable → full text). Uses the app's
   Lora/Poppins fonts and tokens; no extra font loads.
   **Poll block** (`type: "poll"`, separate from form blocks; editor item
   "Poll (multiple choice)", `components/admin/PollBlockEditor.tsx`):
   `{pollName?, questions:[{questionKey, text, choiceType:"single"|"multiple",
   choices (≥2), allowComment?, commentLabel?}] (≥1), buttonLabel? ("Submit"),
   responsesOpen? (true), showResults? (false)}`. Server zod requires unique
   question keys and unique non-blank choices. Participant view
   (`components/workshop/PollBlock.tsx`): radios/checkboxes per question,
   optional comment textarea, one Submit with the same states as form
   submits (`poll-submit-<section>-<block>`, `poll-submitted-status-…`);
   submit requires every question answered (the missing question is
   outlined with "Please answer this question.", `poll-missing-…-<q>`).
   Answers are stored in `poll_responses` (`answers` jsonb
   `{[questionKey]: {choices: string[], comment?}}`, unique
   participant+section+block, resubmit updates). Routes
   (`routes/poll-responses.ts`): `POST /api/poll-responses` validates
   against the block's current questions/choices (400 on unknown key or
   choice / missing answer / wrong count for single, 403 when
   `responsesOpen` is false, 404 locked via `section-access.ts`);
   `GET /api/poll-responses/mine` returns the participant's own answers
   (pre-selected after reload); `GET /api/poll-responses/results?sectionId=
   &blockIndex=` returns counts only (403 unless `showResults` is on AND
   the participant has submitted) — the block then shows a count + bar per
   choice (`poll-count-…`), polled every 5s. Admin:
   `GET /api/admin/cohorts/:cohortId/poll-results?sectionId=&blockIndex=`
   (`adminGetCohortPollResults`: pollName, total, per-question counts, and
   each response with participantName/answers/comments, newest first) and
   `GET /api/admin/generic-sections/:id/poll-response-counts` (submissions
   per block index across all cohorts — drives the editor warning
   `poll-responses-warning-<block>`: "Changing choices after people answer
   can make counts misleading."; editing stays allowed). The Responses tab
   lists polls in the same filter dropdown as collecting forms ("Form or
   poll"); for a poll it shows counts + bars per question on top
   (`PollCounts` in `components/admin/PollResultsView.tsx`,
   `poll-counts-count-<q>-<c>`, `poll-results-total`) then one card per
   person (`poll-response-card-<id>`) with answers and comments; "Copy all"
   copies name + `Question: choices` lines + indented comments. The Board
   detects a poll block and renders the large `PollCounts` (bars only, no
   names; header "N of T answered"). Duplicate cohort copies poll blocks
   with their sections; `poll_responses` are never copied. The workbook PDF
   prints each poll question with the participant's own choices and
   comment, or "No answer". Production gets the `poll_responses` table via
   the Publish schema diff.
   `scripts/t4day5-setup.mjs` flags Table number / Table name on the
   Mini-PRD form and, on re-run, patches only that flag onto the live
   section (it otherwise never rewrites existing content).
   `prompt-2` is self-contained: its prompt references its own fields
   (`{{prompt-2:org-website}}` and `{{prompt-2:make-it-yours-details}}`),
   both saved in the same module. Every note save (debounced mutation,
   blur, and unmount keepalive paths in `hooks/use-auto-save.ts`)
   invalidates ALL `/api/notes/*` react-query entries, because the same
   section's notes may be cached under both its numeric id and its slug —
   this keeps placeholder resolution live while the participant types
   without navigating away.
   The legacy `content` and `prompt_block` columns have been dropped.
   Hardcoded sections don't use download blocks: `SectionRenderer` appends
   `components/workshop/SectionAttachedFiles.tsx` below every hardcoded
   section, which lists the section's attached files (excluding Tool Safari
   library files) as one download button each and renders nothing when the
   section has no files.

Running the seed (`pnpm --filter @workspace/api-server run seed`, also on
every server start) **never adds built-in sections to an existing cohort**.
Only a cohort the seed itself creates (the base cohorts, first boot) or an
admin-created cohort gets the starting set via `seedCohortSections`; the
former additive sync (`addMissingSectionsAllCohorts`) was removed. The
destructive `resetCohortSectionsToDefaults` function still exists but is not
called by the seed; like the starting set it skips Level 4 built-ins.

### Groups and topics

- `cohort_groups` (per cohort, ordered, `is_open`, `legacy_level` for
  converted rows) and `library_topics` (global library headings, `legacy_level`) with
  `cohort_sections.group_id` / `generic_sections.topic_id`. All additive; the
  old level columns stay but are frozen.
- `convertLevelsToGroups` runs inside `runSeed` at startup: for every cohort
  without groups it creates one group per legacy level using today's heading
  (per-cohort `levelNames` override or the title-case default, e.g.
  "Level 1 — Core Workshop") and `is_open = tier_access[level]`, then stamps
  `group_id` on each section row. Idempotent; a cohort still unconverted is
  served from virtual negative-id groups and its admin section list is
  read-only (409 on bulk PUT) until conversion succeeds.
- Participants see groups as collapsible sidebar headings in order; empty
  groups are hidden; the workbook pages by groups.
- New cohorts ("Starting sections") get groups Core Workshop / Applied
  Mastery / AI Builder, all LOCKED, holding the starting sections and the
  seeded AI Builder modules; "Empty" creates no groups and no sections.
- Verification: `node scripts/groups-verify.mjs snapshot|compare --before
  <file>` renders what every participant sees (headings, order, sections,
  codes, unlocked) so a conversion can be proven to change nothing. Snapshots
  go in `generated-artifacts/` (git-ignored). `queries` prints the SQL for a
  production read-only snapshot (`--rows`).

A participant sees a section when ANY of these are true:
- The section's group is open (`section_groups.is_open`), or
- The section has `code_active = false` (admin marked it as not requiring a
  code), or
- The participant has unlocked it via a code (`unlocked_sections` row).

`POST /api/sections/unlock` looks up the code across all cohort sections (case
insensitive) and unlocks every matching section in one call.

### Sessions / auth

- **Participants**: `iqmeq_session` cookie carries `participantId` and
  `cohortId`. `requireParticipant` middleware enforces this.
- **Admins**: same cookie carries `isAdmin: true`. `requireAdmin` middleware
  enforces this. Admin login validates the request password against
  `ADMIN_PASSWORD`.
- All authenticated GET responses set `Cache-Control: no-store`.

### API surface (high level)

Participant endpoints (require session unless noted):

- `POST /api/auth/check-email` — unauthenticated; returns
  `{ exists, name }` for the email-first returning flow.
- `POST /api/auth/login` — `cohortCode` is **optional**. With a code, resolves
  by `(email, cohortId)`. Without a code, resolves by email alone (most recent
  cohort by `lastLoginAt DESC`); returns 404 if the email is unknown.
- `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/files/by-section/:sectionId` — list files for a section. Returns
  `{ files: [{ id, safariLibraryId, filename, mimeType, sizeBytes }] }`.
  Gated by the shared section-unlock rule
  (`artifacts/api-server/src/lib/section-access.ts`): the section must be
  assigned to the participant's cohort, visible, and unlocked for them.
  Missing and forbidden both return the same 404 (no existence leak).
- `GET /api/files/:id/download` — streams the file with the stored mime type
  and a `Content-Disposition: attachment` header. Gated by the same unlock
  rule via the file's `sectionId`.
- `GET /api/sections`, `POST /api/sections/unlock`
- `GET|PUT /api/notes/:sectionId`
- `GET|PUT /api/workflow-map`
- `GET|PUT /api/feedback`, `GET /api/feedback/categories`
- `GET /api/content-variants/:sectionId`
- `GET /api/llm-tools`, `GET /api/safari-tabs`, `GET /api/app-settings`

Admin endpoints (require admin session, prefix `/api/admin`):

- `POST /admin/login`, `POST /admin/logout`
- `GET|POST|PUT|DELETE /admin/cohorts[/:id]`
- `GET|PUT /admin/cohorts/:cohortId/sections` (bulk upsert)
- `GET|POST|PUT|DELETE /admin/cohorts/:cohortId/content-variants[/:id]`
- `GET|POST|PUT|DELETE /admin/generic-sections[/:id]`
- `GET|POST|PUT|DELETE /admin/safari-library[/:id]`
- `GET|PUT /admin/cohorts/:cohortId/safari-tabs` (bulk upsert)
- `GET|POST|PUT|DELETE /admin/llm-tools[/:id]`
- `GET|POST|PUT|DELETE /admin/feedback-categories[/:id]`
- `GET|PUT /admin/settings`
- `GET /admin/cohorts/:cohortId/participants`
- `GET /admin/feedback`
- `GET /admin/files/by-section/:sectionId?safariLibraryId=N` — list files
- `POST /admin/files` — body `{ sectionId, safariLibraryId?, filename, mimeType, dataBase64 }`. Max 20 MB raw bytes. Files are stored as base64 in the existing `section_files.storage_path` column (no object storage required).
- `DELETE /admin/files/:id`

The OpenAPI spec at `lib/api-spec/openapi.yaml` documents all participant
endpoints in full and is used to generate React Query hooks + Zod schemas for
the future frontend. Admin endpoints are not currently included in the
generated client (they're typically called from custom admin UIs).

## Conventions

Poll questions support optional `details` (sanitized rich-text HTML, maximum
10,000 characters). Empty markup is omitted on save. The poll editor exposes
Add/Remove details using the step-body rich-text editor. Details appear only
under the participant question, with links opening in a new tab; Responses,
Board, CSV, Copy all and workbook output continue to use question text only.
Cohort duplication preserves details as part of the poll content.

- **Never use `console.log`** in server code. Use `req.log` in route handlers
  and the singleton `logger` for non-request code.
- All routes use Zod (`zod/v4`) `.safeParse()` for input validation; failures
  return `400` with `{ error: string }`.
- Drizzle schemas live in `lib/db/src/schema/`; re-exported via
  `lib/db/src/schema/index.ts`. After schema changes:
  1. `pnpm --filter @workspace/db run push` to migrate dev DB
  2. `pnpm run typecheck:libs` to rebuild the composite lib
- See the `pnpm-workspace` skill for workspace structure, TypeScript project
  references, and package management rules.

## Security

- All admin-authored rich-text inputs (cohort `homeMessage`,
  `facilitatorMessage`, generic-section text-block `content`) pass through
  `artifacts/api-server/src/lib/sanitize.ts` (`sanitizeRichHtml`) on write.
  Allowlist matches what Tiptap (StarterKit + Link + Underline) emits:
  `<p>`, `<br>`, `<strong>`, `<em>`, `<u>`, `<s>`, `<code>`, `<pre>`,
  `<blockquote>`, `<h1>`–`<h4>`, `<ul>`, `<ol>`, `<li>`, `<a>`. `<a>` is
  forced to `target="_blank" rel="noopener noreferrer"` and only `http`,
  `https`, `mailto` schemes are allowed. Prompt-block content is left raw
  (rendered inside a `<pre>` mono block, not as HTML).

## Where things live

Participant pages: Home is `/home`, the workshop and its sidebar are `/workshop`, and self-assessment is `/levels`.

- Cohorts: create, select, edit, duplicate or delete a workshop and its setup.
- Cohorts / Name: names the workshop in the home header and the default workbook title.
- Cohorts / Cohort code: lets a participant join that workshop on the login page.
- Cohorts / Form layout: Basics, Home page, Branding and Workbook; the stored audience value is retained but has no editor.
- Cohorts / Start with: creates an empty workshop or the starting groups and sections.
- Cohorts / Home screen message: supplies the introduction under the greeting on Home; empty shows nothing.
- Cohorts / Facilitator message: supplies the message card on Home; a blank message hides the card.
- Cohorts / Facilitator message heading: supplies the heading above that message; empty shows no heading.
- Cohorts / Logos: selects up to three built-in or uploaded logos for Home, workshop and self-assessment headers.
- Cohorts / Logo order and remove: changes the header logo sequence without deleting shared image files.
- Cohorts / Contact card small label: sets the small heading above a Home contact-card title; empty hides the label.
- Cohorts / Contact card title: labels the Home contact card and top-bar link; empty hides both.
- Cohorts / Contact card description: supplies the text inside the Home contact card; empty hides the description.
- Cohorts / Contact card link: sets the destination of the Home contact card and top-bar link.
- Cohorts / Contact card defaults: new workshops start with card 1 wording filled in; only its link falls back to Settings, and card 2 needs a title and link.
- Cohorts / Show self-assessment: shows or hides the Home self-assessment card and access to /levels; new workshops start off.
- Cohorts / Show contact cards: above Contact cards, shows or hides both Home contact cards and their top-bar links; new workshops start on.
- Cohorts / Workbook title: overrides the PDF cover title; blank uses the workshop name.
- Cohorts / Workbook subtitle: overrides the PDF subtitle; blank uses the open group names.
- Cohorts / Workbook brand text: sets the PDF cover and footer brand; empty prints no brand.
- Cohorts / Workbook enabled: controls the sidebar download button and permission to download the PDF.
- Sections / Manage groups / Group name: labels a workshop sidebar group.
- Sections / Manage groups / Group order: orders sidebar groups and workbook sections.
- Sections / Manage groups / Group open: opens every section in that group; closing it does not revoke individual unlocks.
- Sections / Manage groups / Add or delete group: manages workshop groups; deletion requires an empty group.
- Tool Safari: combines an app-wide tool library with the selected workshop’s lineup.
- Tool Safari / Library name: labels a tab inside the built-in Tool Safari section.
- Tool Safari / Library sort order: orders the admin library, not a workshop’s saved lineup.
- Tool Safari / Library active: includes or excludes that tool from participant Safari tabs.
- Tool Safari / Guide files: uploads or deletes shared guides; the participant tab offers its first file for download.
- Tool Safari / Lineup add, remove and order: selects and orders Safari tabs for one workshop.
- Links to LLMs: maintains app-wide external AI-tool links, separately from Tool Safari.
- Links to LLMs / Internal name: identifies a tool in administration and rendered test identifiers.
- Links to LLMs / Display label: supplies the participant link text.
- Links to LLMs / URL: supplies the external destination.
- Links to LLMs / Sort order: orders the participant tool links.
- Links to LLMs / Active: excludes inactive tools from participant link lists.
- Links to LLMs / Show in sidebar: puts the tool in the workshop sidebar.
- Links to LLMs / Verification Test: uses the retained stored selection; there is no admin switch for changing it.
- Feedback: manages global feedback categories and reviews participant feedback across workshops.
- Feedback / Feedback dialog intro text: edits the shared introduction for the feedback dialog and self-assessment page, above the category editor.
- Feedback / Category name: labels an option in workshop-header and self-assessment feedback forms.
- Feedback / Category sort order: orders those dropdown options.
- Feedback / Category active: hides an option without removing historical feedback.
- Feedback / Cohort, category and sort filters: change the admin review list only.
- Settings: holds the default Talk card 1 link and the complete data download.
- Settings / Default link for Talk card 1: supplies the destination when a workshop leaves card 1's link empty.
- Settings / Export data: downloads one JSON with all public tables, counts and file metadata, excluding `section_files.storage_path`. The top-level `genericSections` array supports the existing restore script. Export files fetches at most 6 MiB per file request and assembles a ZIP in the browser with section and file ID folders plus `files.json` for exact names. Both downloads are private admin data.
- Sections: arranges one workshop’s sections and also exposes the shared section library.
- Sections / Display name: overrides a section title for this workshop only.
- Sections / Row order: orders sections within a workshop group.
- Sections / Group: moves a section to another workshop group.
- Sections / Unlock code: sets the code a participant enters to unlock that section.
- Sections / Requires code: turning it off opens the section even when its group is closed.
- Sections / Unlock all sections: creates individual unlocks for current active participants, not inactive participants or future joiners.
- Sections / Remove: detaches the section from this workshop, rather than deleting its library content.
- Sections / Duplicate: makes a separate section copy for this workshop.
- Sections / Make editable: converts a supported built-in section to a workshop-owned library copy.
- Sections / Files: uploads shared section attachments used by image and download blocks.
- Sections / Library preview and Add to group: previews reusable content and attaches it to the selected workshop.
- Sections / Library archive: hides a reusable item from the library while leaving existing workshop attachments intact.
- Sections / Library restore, Where used and permanent delete: restores availability, lists attachments or deletes the shared section.
- Sections / Topic name and order: organizes the admin library, not participant sidebar groups.
- Sections / Section title: supplies the shared section’s default sidebar and page heading.
- Sections / Section type: chooses exercise or reference presentation.
- Sections / Section topic: places the shared section in an admin library topic.
- Sections / Also add to group: attaches a newly created section to the selected workshop.
- Sections / Goal text: supplies the goal box beneath the section heading.
- Sections / Badge label: overrides the exercise/reference badge.
- Sections / Show notes: adds the saved personal-notes field at the end of the section.
- Sections / Content block type, order, add and remove: builds the participant section body in reading order.
- Sections / Text content: supplies formatted body text.
- Sections / Prompt content: supplies copyable text and may include references to saved participant answers.
- Sections / Prompt pill label: labels the copy box.
- Sections / Prompt copy-button label: labels the copy action.
- Sections / Callout variant: chooses stop, insight, rule or quote styling.
- Sections / Callout title and body: supplies the highlighted message.
- Sections / Card-grid columns: chooses the grid layout.
- Sections / Card title, body and order: supplies and arranges the grid’s items.
- Sections / Numbered steps: switches between numbered steps and the unnumbered presentation.
- Sections / Step title, body and order: supplies and arranges the instructions.
- Sections / Link URL: sets a block’s external destination.
- Sections / Link label and style: chooses its text and button-or-text appearance.
- Sections / Field key: identifies a saved answer and any template references to it.
- Sections / Field label: labels a standalone input or form input.
- Sections / Field placeholder: supplies the hint inside an empty input.
- Sections / Field help text: explains the input above its entry area.
- Sections / Field multiline: chooses a single-line or multiline input.
- Sections / Standalone field prefill: supplies initial text, optionally from other saved answers.
- Sections / Form field heading: adds a bold heading in card-layout forms.
- Sections / Form field identifier: separates identifying information from copied/submitted answer text.
- Sections / Form fields and order: defines and arranges the form’s inputs.
- Sections / Form copy-button label: labels Copy, not the separately generated Submit button.
- Sections / Form copy style: assembles answers as labeled lines or joined text.
- Sections / Form template: overrides assembly using single-brace field references.
- Sections / Form card layout: puts each input in a bordered card.
- Sections / Form name: labels the form in admin Responses and the Board.
- Sections / Form show prompt box: shows or hides the assembled-text preview.
- Sections / Form box label: labels that preview, with blank meaning no label.
- Sections / Form show Copy button: shows or hides the copy action.
- Sections / Form collect responses: adds Submit and sends an answer to admin Responses.
- Sections / Form submissions open: permits or closes submissions without removing the form.
- Sections / Form one submission only: prevents changing a submitted answer.
- Sections / Poll name: identifies the poll in Responses and on the Board.
- Sections / Poll question text: asks the question above its choices.
- Sections / Poll question details: adds formatted guidance between the question and choices.
- Sections / Poll question key: identifies the question in stored answers.
- Sections / Poll answers mode: chooses pick-one or pick-many.
- Sections / Poll choices and order: defines and orders the available answers.
- Sections / Poll comment box: adds optional free-text feedback to a question.
- Sections / Poll comment label: explains that comment input.
- Sections / Poll question order, add and remove: arranges the poll’s questions.
- Sections / Poll button label: labels its submit action.
- Sections / Poll submissions open: permits or closes poll submissions.
- Sections / Poll show results: shows anonymous choice counts after a participant submits.
- Sections / Poll one submission only: prevents editing a submitted poll.
- Sections / Download file and label: selects an attachment and labels its download button.
- Sections / Image file: selects the attached image to display.
- Sections / Image max width and alignment: sizes and positions the image.
- Sections / Image caption and alt text: supplies visible caption and accessible description.
- Variants: the tab and admin editing routes were removed; the table and participant read path remain, with built-in text when no override exists.
- Participants: lists people in the selected workshop and their login, note and unlock counts.
- Participants / Active: blocks inactive sign-ins and ends existing sessions on the next request, without hiding stored data from admins.
- Participants / Delete: removes the participant and their saved notes, unlocks, feedback and submissions.
- Responses: reviews submitted forms and polls for the selected workshop, not all autosaved personal notes.
- Responses / Form or poll filter: selects which submissions and response rate to show.
- Responses / Board: opens a read-only projector view of the selected form or poll.
- Responses / Download CSV: exports the displayed submissions.
- Responses / Copy all or individual response: copies submitted answer text.
- Responses / Non-responders and Copy list: lists and copies active joined participants who have not submitted; response rates also exclude inactive participants.

Startup wording update: before serving requests, `admin-cleanup-stored-wording` runs atomically once, fills only empty legacy wording with its old display defaults, preserves card 2, and removes Applied Mastery only if unused. `app_data_migrations` records per-cohort before/after values, hashes and changed fields; startup never recreates the retired topic. Migration failure prevents serving. New cohorts store defaults at creation; cleared wording stays cleared on later restarts.

Startup visibility update: `split-cohort-visibility` runs once in a transaction before serving, copying each existing cohort's frozen `show_coaching_links` value to both new switches. Its `app_data_migrations` report records each cohort's ID, name, old value and both copied values for post-publish verification. Later restarts preserve independently edited switches. Publish applies the two new columns; this data update contains no schema changes.

Audit caveat: recap blocks render but have no dedicated editor in Sections.

- Admin Participants shows distinct worked sections, computed from nonblank notes, submissions and workflow maps. Only status and section metadata reach the activity list.
- Sections uploads post the original JSON/ZIP as binary to `/api/admin/section-uploads` for read-only preview and again with the review token for atomic addition. The format guide uses the block catalog. `section_uploads` keeps IDs and a checksum, not file bodies. Undo is available in the completion dialog and rejects subsequent work, dependencies and edits. New placement order is relative within the appended batch; groups start locked.
