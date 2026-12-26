import assert from "node:assert/strict";
import { test } from "node:test";
import { families } from "./library-groups.ts";
const row = (id: number, extra = {}) => ({
  id,
  title: "Practice",
  topicId: 1,
  comparison: "a",
  ...extra,
});
function groups(rows: ReturnType<typeof row>[]) {
  const { roots, children } = families(rows);
  const list = rows
    .filter((s) => !roots.has(s.id))
    .map((s) => [s.id, ...(children.get(s.id) ?? []).map((c) => c.id)]);
  assert.deepEqual(list.flat().sort(), rows.map((r) => r.id).sort());
  return list;
}
for (const size of [2, 3])
  test(`group ${size} identical sections`, () => {
    const rows = Array.from({ length: size }, (_, i) => row(i + 1));
    assert.deepEqual(groups(rows), [rows.map((s) => s.id)]);
  });
test("same topic and title regardless of content, case or guide block", () => {
  assert.deepEqual(
    groups([
      row(1),
      row(2, {
        title: "PRACTICE",
        comparison: "b",
        contentBlocks: [{ type: "guide" }],
      }),
      row(3, { topicId: 2 }),
    ]),
    [[1, 2], [3]],
  );
});
test("renamed copy joins recorded family and same-name peers exactly once", () => {
  assert.deepEqual(
    groups([
      row(2, { title: "Other", copyOf: 1 }),
      row(1),
      row(3, { title: "Other" }),
      row(4, { copyOf: 2, title: "New", topicId: 2 }),
    ]),
    [[1, 3, 2, 4]],
  );
});
test("missing source never swallows a copy", () =>
  assert.deepEqual(
    groups([row(2, { copyOf: 1 }), row(3, { title: "Other", copyOf: 1 })]),
    [[2], [3]],
  ));
