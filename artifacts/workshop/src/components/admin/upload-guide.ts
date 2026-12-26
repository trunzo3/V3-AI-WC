import { blockCatalog } from "./BlockCatalog";

const callout = (variant: string) =>
  `type: "callout", variant: "${variant}", content (rich text), title?`;
const settings: Record<(typeof blockCatalog)[number][1], string> = {
  text: 'type: "text", content (rich text)',
  steps:
    'type: "steps", ordered (true for numbers, false for bullets), items: [{"title":"Action","body":"Rich text"}]',
  cards:
    'type: "cards", columns (1, 2 or 3), cards: [{"title":"Idea","body":"Rich text"}]',
  insight: callout("insight"),
  rule: callout("rule"),
  stop: callout("stop"),
  quote: callout("quote"),
  image:
    'type: "image", file (ZIP image path), alignment ("left", "center" or "right"), width? (positive integer pixels), caption?, altText? (describe the image)',
  prompt:
    'type: "prompt", content (plain text with optional answer links), label? (pill), buttonLabel? (copy action)',
  field:
    'type: "field", fieldKey, label, multiline (boolean), placeholder?, helpText? (rich text), prefill? (initial plain text with optional answer links)',
  form: `type: "form", fields (at least one), buttonLabel (copy action), copyStyle ("labeled" includes labels and line breaks or "joined" joins answers with spaces).
  Each field: fieldKey, label, multiline (boolean), placeholder?, helpText? (rich text), heading? (card heading), identifier? (true sends separately and excludes from copied text).
  template? overrides copyStyle: use {field-key} for local non-identifier fields and double braces for linked answers. cardLayout? puts each field on a card. formName? labels submissions. collectResponses? enables submitting. responsesOpen? defaults true. oneSubmissionOnly? prevents changes after submitting. showPromptBox? defaults true. showCopyButton? defaults to showPromptBox. boxLabel? sets the copy box heading (empty string hides it, max 200). Flags are booleans. Preserve preview? (legacy boolean) if present.`,
  poll: `type: "poll", questions (at least one). Each question: questionKey (unique in poll, max 200), text (max 2000), choiceType ("single" or "multiple"), choices (at least two distinct nonblank strings, max 500 characters each), details? (rich text, max 10000), allowComment? (boolean), commentLabel? (max 200).
  pollName? (max 200), buttonLabel? (submit, max 100), responsesOpen? (boolean, default true), showResults? (boolean, show totals), oneSubmissionOnly? (boolean, lock after submitting).`,
  link: 'type: "link", label, url (full https:// or http:// URL), style ("button" or "text")',
  download:
    'type: "download", file (ZIP PDF or image path), label? (defaults to filename)',
};
const example = {
  sections: [
    {
      key: "plan",
      title: "Choose a goal",
      sectionType: "exercise",
      topic: "Planning",
      goalText: "Identify one useful change.",
      badgeLabel: "Practice",
      showNotesField: false,
      includeInWorkbook: true,
      group: "Getting started",
      order: 1,
      blocks: [
        {
          type: "text",
          content: "<p>Choose one change you can make this week.</p>",
        },
        {
          type: "field",
          fieldKey: "goal",
          label: "What will you change?",
          multiline: true,
        },
      ],
    },
    {
      key: "action",
      title: "Plan your next step",
      sectionType: "reference",
      topic: "Planning",
      group: "Getting started",
      order: 2,
      blocks: [
        {
          type: "text",
          content: "<p>Choose one action.</p><p>Your goal: {{plan:goal}}</p>",
        },
        {
          type: "field",
          fieldKey: "step",
          label: "What comes first for {{plan:goal}}?",
          multiline: true,
          helpText: "<p>Keep it small.</p><p>Start from {{plan:goal}}.</p>",
        },
        {
          type: "form",
          buttonLabel: "Copy",
          copyStyle: "labeled",
          fields: [
            {
              fieldKey: "when",
              label: "When will you do {{action:step}}?",
              helpText: "<p>Remember {{plan:goal}}.</p>",
              multiline: false,
            },
          ],
        },
        {
          type: "prompt",
          content: "Suggest three steps toward this goal: {{plan:goal}}",
          buttonLabel: "Copy plan",
        },
      ],
    },
  ],
};
export function formatGuide() {
  return `WORKSHOP COMPANION — SECTION UPLOAD FORMAT
Return just one UTF-8 JSON object. No Markdown fences, comments or trailing commas. Use double quotes. Use real booleans, not strings. Names are case sensitive. A ? below marks an optional property; omit the ? in JSON.

PACKAGE
Use .json alone, or .zip containing exactly one .json and only the referenced PNG, JPG/JPEG, WebP or PDF files. Maximum upload 20 MB; ZIP expands to at most 24 MB (20 MB per file, up to 256 entries). A shared asset is copied once per section, up to 24 MB total. Use exact relative paths from the ZIP root, forward slashes only. No absolute paths, .., encrypted files, symlinks, duplicates or unrelated files. One enclosing folder is OK. Mac metadata (__MACOSX, .DS_Store and ._ files) is ignored. Never use fileId. Examples:
{"type":"image","file":"images/diagram.png","alignment":"center","altText":"Process diagram"}
{"type":"download","file":"handout.pdf","label":"Download handout"}

SECTIONS
Top level: {"sections":[...]} with 1–100 sections. Each needs a unique key (lowercase letter followed by lowercase letters, digits or hyphens, 64 characters maximum), title and blocks (array, up to 200). Optional:
- sectionType: "exercise" (default) or "reference"; topic: library heading, default "Uploads".
- goalText: goal, badgeLabel: badge, showNotesField: Your Notes box (default true), includeInWorkbook: boolean (default true).
- group: cohort group name, default "Uploaded sections". Topic and group names are 1–80 characters. Existing names are matched ignoring case; new groups start locked. order: positive integer, defaults to position in file. Files with neither IDs nor a format marker append new sections in ascending order; ties follow file order. Library only ignores placement.

DOWNLOADING AND UPDATING
In Sections, choose Download sections to save a ZIP of the selected cohort’s editable sections. Built-ins and guide modules are listed separately and left out. Participant data is never included. Keep the ZIP private: it can contain section unlock codes.
Keep the downloaded top-level "format": "sections-v2", section id (positive integer), key, revision and layoutRevision. An id matching a section in the destination cohort updates it; an unmatched id or no id creates a new section. Library only creates new sections. Never invent IDs. For a new section, use a unique key and omit id, revision and layoutRevision.
Edit the full section, not just the changed blocks. Keep fieldKey and questionKey values stable to preserve answers. Keep group and order (one-based position within that group), displayName (cohort title or null), visible, code, codeActive, archived and defaultLevel unless changing them. Existing groups keep their settings. Sections left out of the file are not deleted.
Keep the files list and block file paths. When updating the same section, you can omit unchanged images and PDFs from the ZIP, or upload just sections.json if none changed. Include all files for new sections. To replace an attachment, include its new bytes at the same path. Keep uploads within the limits above, even for larger downloads.
Choose Upload sections, select the destination and review Update, New and No changes. Skip any unwanted sections. Check shared sections, changes since download and answer warnings before Apply these changes. Undo this upload is available before closing if nobody has changed or worked in the affected sections. Earlier versions keeps previous section content.

ANSWERS
Use a unique fieldKey per section across fields and forms. Prefer lowercase hyphenated keys; “notes” is reserved. Use {{section-key:field-key}} in prompt content, field prefill, form templates, paragraph content, and the label (question) or helpText of a field or form question. Links can point to the same section or another section, including a later one. For an existing library section use its actual ID, for example {{generic_123:goal}}, or seeded slug. Use the exact saved field key, not the question label. Do not invent IDs. Ensure the linked section is available to your cohort. Poll answers are not fields. A missing section or field is an error.

In paragraphs, questions and help text, links display the participant’s answer as plain text with line breaks. They never fill in or change another answer. If the answer is blank, only the paragraph or bullet containing the link is hidden. In a question the link instead shows [your answer from "Section title"]. Keep each link together, outside HTML tags and attributes.

BLOCKS
Use strings unless otherwise noted. Rich text accepts simple HTML such as p, strong, em, ul, li, a and br. Prompt text is literal. Use only the listed settings.
${blockCatalog.map(([, key, label, why]) => `\n${label} — ${why}\n  ${settings[key]}`).join("\n")}

Recap (additional supported block) — display earlier answers: type: "recap", title, source (section key or existing generic ID), recapFields: [{"fieldKey":"goal","label":"Goal"}]. Guide modules are separate and not uploadable.

COMPLETE EXAMPLE — save everything below as sections.json
${JSON.stringify(example, null, 2)}\n`;
}
