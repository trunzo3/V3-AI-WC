import assert from "node:assert/strict";
import { test } from "node:test";
import type { GuideEntry, GuideSetting } from "./guide.ts";
import {
  cardPath,
  CONTENTS_PATH,
  moduleNeighbors,
  modulePath,
  parseProgress,
  resumePath,
  routeNeighbors,
  routePages,
  routePath,
  safeFrom,
  withAt,
} from "./guide-routes.ts";

const guide = {
  routes: { full: ["a", "b", "c"], quick: ["a1", "b1", "b2"], optional: ["x", "y"] },
} as unknown as GuideSetting;
const entries = Object.entries({ a: ["a1", "a2"], b: ["b1", "b2", "b3"], c: ["c1"], x: ["x1"], y: ["y1"] }).map(
  ([id, steps]) => ({ block: { module: { id, steps: steps.map((s) => ({ id: s })) } } }),
) as unknown as GuideEntry[];

test("a route of steps becomes one page per module and ends without Next", () => {
  const pages = routePages(guide, entries, "quick");
  assert.deepEqual(pages, [{ module: "a", steps: ["a1"] }, { module: "b", steps: ["b1", "b2"] }]);
  assert.deepEqual(routeNeighbors(pages, "quick", "a"), { back: "/home", next: routePath("quick", "b") });
  assert.deepEqual(routeNeighbors(pages, "quick", "b"), { back: routePath("quick", "a"), next: null });
});

test("the full route ends at Contents", () => {
  assert.equal(routeNeighbors(routePages(guide, entries, "full"), "full", "c").next, CONTENTS_PATH);
});

test("Back from a module opened by itself returns to where it was opened", () => {
  assert.equal(moduleNeighbors(guide, "b", CONTENTS_PATH, null).back, CONTENTS_PATH);
  const next = new URLSearchParams(moduleNeighbors(guide, "b", CONTENTS_PATH, null).next.split("?")[1]);
  assert.equal(next.get("module"), "c");
  // After Next, Back returns to the module he came from, then to the opener.
  const back = moduleNeighbors(guide, "c", next.get("from"), next.get("via")).back;
  assert.equal(back, modulePath("b", CONTENTS_PATH));
  assert.equal(moduleNeighbors(guide, "x", null, null).back, CONTENTS_PATH);
  assert.equal(moduleNeighbors(guide, "a", null, null).back, "/home");
});

test("Resume opens the last step, and Back from there leads to the route", () => {
  assert.equal(resumePath({}), null);
  assert.equal(resumePath({ route: "full", place: "b" }), routePath("full", "b"));
  assert.equal(resumePath({ route: "full", place: "b", last: { kind: "route", module: "b", step: "b2" } }), routePath("full", "b", "b2"));
  const main = routePath("full", "b");
  assert.equal(resumePath({ route: "full", place: "b", last: { kind: "module", module: "x", step: "x1" } }), modulePath("x", main, "x1"));
  assert.equal(resumePath({ last: { kind: "card" } }), cardPath("/home"));
  assert.deepEqual(parseProgress("not json"), {});
});

test("addresses", () => {
  assert.equal(safeFrom("https://example.com"), null);
  assert.equal(safeFrom("//example.com/home"), null);
  assert.equal(safeFrom("/home"), "/home");
  assert.equal(withAt(withAt(routePath("full", "a"), "a1"), null), routePath("full", "a"));
});
