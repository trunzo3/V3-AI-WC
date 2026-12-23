---
name: Live template-preview updates (workshop)
description: How generic prompt/preview blocks update per-keystroke, and the fieldKey-overlay tradeoff
---

Generic sections resolve `{{sectionId:fieldKey}}` placeholders via `useResolveTemplate`
(used by PromptBlock and FieldBlock prefill in SectionRenderer). Saved values come
from the notes query; that only refreshes after the debounced autosave + invalidate,
so previews used to lag a full keystroke-stop cycle.

Fix: a per-section `LiveValuesProvider` (use-live-values.tsx) wraps GenericSectionView.
NotesField reports its current text via `reportValue` on every change; `useResolveTemplate`
overlays these live values on top of saved notes. Build Your PRD's FormBlock already had
its own local live assembly, so it was never affected — this brings template-based blocks
to parity.

**Decision:** Only overlay typed values for the active section, by ID or slug.
**Why:** Automatic keys from question wording often repeat across sections. A local answer must not replace an answer linked from another section with the same wording.
**How to apply:** Check both same-section live typing and cross-section saved answers when changing template resolution.
