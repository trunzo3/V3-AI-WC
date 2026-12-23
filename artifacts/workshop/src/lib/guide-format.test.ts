import assert from "node:assert/strict";
import { test } from "node:test";
import type { GuideSetting } from "./guide.ts";
import { isVisible, meetingCard, prepContext, promptForCopy, questionFor } from "./guide-format.ts";

// Made-up content: a guide to preparing for a garden tour.
const guide: GuideSetting = {
  title: "Garden tour",
  home: { title: "", intro: "", directions: "", buttons: [] },
  routes: {},
  references: [],
  card: {
    title: "Tour card",
    lines: [
      { id: "learned", label: "I learned", from: ["finding"] },
      { id: "page", label: "Page", from: ["link"] },
      { id: "one", label: "Question", firstOf: ["soil", "water"] },
      { id: "two", label: "Another question", nextDifferentFrom: ["water", "soil"] },
    ],
    buttons: ["Copy", "Edit"],
    copyEmpty: "Empty",
    after: [],
  },
  prepContext: {
    fields: { finding: "Finding", link: "Link", soil: "Soil question", water: "Water question" },
    empty: "Nothing yet.",
  },
  options: {
    drafts: { opening: "path" },
    blankHelpers: [{ field: "opening", on: "path", full: ["Seeds"], otherwise: "Short." }],
    instructionDestinations: [],
    questionKeys: ["soil", "water"],
    unsourcedFact: { fact: "finding", source: "link", label: "To check" },
    unsourcedLine: { line: "learned", sourceLine: "page", label: "Check this" },
    cardNotes: [],
    cardLinks: [],
    hideFinish: {},
  },
};
const labels = new Map([["plant", "Which plant?"], ["place", "Which bed?"]]);
const prompt = { label: "Ask", destination: "", text: "Plant: {{plant}}. Bed: {{place}}.", missingText: "Ask me first." };
const copy = (p: Parameters<typeof promptForCopy>[2], answers: Record<string, string>) =>
  promptForCopy(guide, labels, p, answers);

test("answers stay plain text", () => {
  assert.deepEqual(copy(prompt, { plant: "{{place}} $& $1 \"x\"\nfern", place: "{{plant}}" }), {
    text: "Plant: {{place}} $& $1 \"x\"\nfern. Bed: {{plant}}.",
  });
});

test("a template period is dropped after end punctuation only", () => {
  assert.deepEqual(copy(prompt, { plant: "Which fern?", place: "Bed 2." }), { text: "Plant: Which fern? Bed: Bed 2." });
});

test("a missing answer uses the other text with the answers given", () => {
  assert.deepEqual(copy(prompt, { place: "Bed 2", plant: "  " }), {
    text: "Ask me first.\n\nAnswers I already gave; use these and ask only for what’s missing:\nWhich bed?\nBed 2",
  });
  assert.deepEqual(copy(prompt, {}), { text: "Ask me first." });
});

test("the helper depends on the choice", () => {
  const own = { label: "Own", destination: "", text: "{{opening}}", blank: "Long helper." };
  assert.deepEqual(copy(own, { path: "Seeds" }), { helper: "Long helper." });
  assert.deepEqual(copy(own, {}), { helper: "Short." });
  assert.deepEqual(copy(own, { opening: "Hi {{path}}" }), { text: "Hi {{path}}" });
});

test("notes list a repeated question once and mark an unsourced finding", () => {
  assert.equal(prepContext(guide, {}), "Nothing yet.");
  assert.equal(prepContext(guide, { finding: "Ferns", soil: "How deep?", water: " how deep " }), "To check: Ferns\nSoil question: How deep?");
});

test("conditions and changing questions", () => {
  assert.equal(isVisible({ path: "Seeds" }, {}), false);
  assert.equal(isVisible({ path: ["Seeds", "Bulbs"] }, { path: "Bulbs" }), true);
  const field = { key: "x", label: "Default?", labelWhen: { on: "path", cases: { Seeds: "Which seeds?" } } };
  assert.equal(questionFor(field, {}), "Default?");
  assert.equal(questionFor(field, { path: "Seeds" }), "Which seeds?");
});

test("the card follows answers, keeps edits and skips a repeated question", () => {
  const answers = { finding: "Ferns", link: "page 3", soil: "How deep?", water: "How often?" };
  assert.equal(meetingCard(guide, answers, {}).text, "I learned: Ferns\nPage: page 3\nQuestion: How deep?\nAnother question: How often?");
  const edited = meetingCard(guide, answers, { page: "", two: "how deep" });
  assert.equal(edited.text, "Check this: Ferns\nQuestion: How deep?");
  assert.deepEqual(edited.lines.at(-1), { id: "two", label: "Another question", value: "how deep", edited: true, repeated: true });
  assert.equal(meetingCard(guide, {}, {}).text, "");
});
