#!/usr/bin/env node
// ---------------------------------------------------------------------------
// Imports an authored guide into its own cohort through the admin API.
//
// Usage: [API_BASE=https://host] [APPLY=1] ADMIN_PASSWORD=... \
//          node scripts/guide-import.mjs <package-folder> <cohort-code>
//
// The package folder holds everything specific to the guide:
//   tour.json                 modules, home, routes, card and prep context
//   screenshot-manifest.json  screenshot titles and alt text
//   placements.txt            module | step | screenshot | spot
//   import.json               cohort name, groups, references, per-module
//                             options, guide options and expected counts
//   images/, reference/       files named by the JSON
//
// Dry run by default. APPLY=1 writes. Safe to rerun: rows, files and settings
// are compared first and only differences are written. Stops before writing if
// a count differs, a placement has no exact spot, the code belongs to a cohort
// without a guide, or a section is attached to another cohort.
// ---------------------------------------------------------------------------
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

const [folder, code] = process.argv.slice(2);
if (!folder || !code) {
  console.error("Usage: node scripts/guide-import.mjs <package-folder> <cohort-code>");
  process.exit(1);
}
const APPLY = process.env.APPLY === "1";
const B = (process.env.API_BASE ?? "http://localhost:80").replace(/\/$/, "") + "/api";
const stop = (message) => {
  throw new Error(message);
};

// ----- API ------------------------------------------------------------------
let cookie = "";
async function request(method, url, body) {
  const r = await fetch(B + url, {
    method,
    headers: { "content-type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const set = r.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
  if (!r.ok) stop(`${method} ${url} -> ${r.status} ${await r.text()}`);
  return r;
}
const api = async (method, url, body) => {
  const text = await (await request(method, url, body)).text();
  return text ? JSON.parse(text) : {};
};
const writes = [];
async function write(what, fn) {
  writes.push(what);
  console.log(`${APPLY ? "" : "would "}${what}`);
  return APPLY ? fn() : undefined;
}

// ----- Package --------------------------------------------------------------
const read = (name) => fs.readFileSync(path.join(folder, name));
const readJson = (name) => JSON.parse(read(name).toString("utf8"));
const tour = readJson("tour.json");
const manifest = readJson("screenshot-manifest.json");
const config = readJson("import.json");
const manifestShots = new Map(manifest.sections.flatMap((s) => s.steps).map((s) => [s.id, s]));

function parseSpot(spot, where) {
  let m;
  if ((m = /^after "(.+)"$/.exec(spot))) return { spot: "after", text: m[1] };
  if ((m = /^(above|below) copy box "(.+)"$/.exec(spot))) return { spot: m[1], text: m[2] };
  if ((m = /^inside collapsed "(.+?)", under the link "(.+)"$/.exec(spot))) return { spot: "link", panel: m[1], text: m[2] };
  if ((m = /^inside collapsed "(.+?)", under the "If needed" text$/.exec(spot))) return { spot: "fallback", panel: m[1] };
  return stop(`${where}: unknown spot: ${spot}`);
}

function checkPlacement(step, p, where) {
  const shot = (step.shots ?? []).find((s) => s.id === p.shot) ?? stop(`${where}: the step has no such screenshot`);
  if ((shot.reveal ?? undefined) !== p.panel) stop(`${where}: collapsed label differs from the tour`);
  if (p.spot === "after") {
    const found = step.copy.split(p.text).length - 1;
    if (found !== 1) stop(`${where}: ending found ${found} times, expected once`);
    const next = step.copy[step.copy.indexOf(p.text) + p.text.length];
    if (next !== undefined && !/\s/.test(next)) stop(`${where}: text does not end a sentence`);
  }
  if (p.spot === "above" || p.spot === "below") {
    if (step.prompts.filter((x) => x.label === p.text).length !== 1) stop(`${where}: copy box not found exactly once`);
  }
  if (p.spot === "link" && (step.links ?? []).filter((x) => x.label === p.text).length !== 1) stop(`${where}: link not found exactly once`);
  if (p.spot === "fallback" && !step.fallback) stop(`${where}: the step has no fallback text`);
}

const placements = read("placements.txt").toString("utf8").split("\n").filter((l) => l.trim()).map((line) => {
  const [module, step, shot, spot, extra] = line.split(" | ").map((s) => s.trim());
  if (!spot || extra) stop(`Bad placement line: ${line}`);
  return { module, step, shot, ...parseSpot(spot, `${module} / ${step} / ${shot}`) };
});

const modules = tour.modules.map((module) => {
  const own = placements.filter((p) => p.module === module.id).map(({ module: _, ...p }) => p);
  const stepById = new Map(module.steps.map((s) => [s.id, s]));
  for (const p of own) {
    const where = `${module.id} / ${p.step} / ${p.shot}`;
    checkPlacement(stepById.get(p.step) ?? stop(`${where}: no such step`), p, where);
  }
  const shotTitles = {};
  const images = [];
  for (const step of module.steps) {
    for (const shot of step.shots ?? []) {
      const where = `${module.id} / ${step.id} / ${shot.id}`;
      if (own.filter((p) => p.step === step.id && p.shot === shot.id).length !== 1) stop(`${where}: needs exactly one placement`);
      const entry = manifestShots.get(shot.id) ?? stop(`${where}: not in the manifest`);
      if (entry.alt !== shot.alt || entry.wide !== shot.wide || entry.detail !== shot.detail) stop(`${where}: differs from the manifest`);
      shotTitles[shot.id] = entry.title;
      images.push(shot.wide, shot.detail);
    }
  }
  const options = config.moduleOptions?.[module.id] ?? {};
  for (const id of Object.values(options).flat()) if (!stepById.has(id)) stop(`${module.id}: option names unknown step ${id}`);
  return { module, placements: own, shotTitles, images: [...new Set(images)], options };
});
for (const p of placements) if (!tour.modules.some((m) => m.id === p.module)) stop(`Placement names unknown module ${p.module}`);

// Every file is stored once, on the first module that uses it. Reference files
// go on the first module.
const files = [];
for (const m of modules) for (const image of m.images) if (!files.some((f) => f.path === image)) files.push({ path: image, owner: m.module.id });
const imageCount = files.length;
for (const r of config.references) files.push({ path: r.path, owner: modules[0].module.id });
const mimeTypes = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".pdf": "application/pdf" };
for (const f of files) {
  f.bytes = read(f.path);
  f.filename = path.basename(f.path);
  f.mimeType = mimeTypes[path.extname(f.path)] ?? stop(`Unknown file type: ${f.path}`);
}

const steps = tour.modules.flatMap((m) => m.steps);
const counts = {
  cohorts: 1,
  groups: Object.fromEntries(config.groups.map((g) => [g.name, tour.modules.filter((m) => m.track === g.track).length])),
  sections: tour.modules.length,
  steps: steps.length,
  "copy prompts": steps.flatMap((s) => s.prompts ?? []).length,
  fields: steps.flatMap((s) => s.fields ?? []).length,
  placements: placements.length,
  images: imageCount,
  PDFs: config.references.length,
};
console.log(`${APPLY ? "APPLY" : "DRY RUN"} against ${B}`);
for (const key of Object.keys(config.expected)) {
  const same = isDeepStrictEqual(counts[key], config.expected[key]);
  console.log(`${same ? "match " : "DIFFER"} ${key}: ${JSON.stringify(counts[key])} (expected ${JSON.stringify(config.expected[key])})`);
}
if (!isDeepStrictEqual(counts, config.expected)) stop("Counts differ. Nothing was written.");

const blockFor = (m, ids) => ({
  type: "guide",
  module: m.module,
  files: Object.fromEntries(m.images.map((image) => [image, ids.get(image)])),
  placements: m.placements,
  shotTitles: m.shotTitles,
  options: m.options,
});
const settingFor = (ids) =>
  JSON.stringify({
    title: tour.title,
    home: tour.home,
    routes: tour.routes,
    card: tour.card,
    prepContext: tour.prepContext,
    references: config.references.map((r) => ({ name: r.name, fileId: ids.get(r.path) })),
    options: config.guideOptions,
  });

// ----- Target ---------------------------------------------------------------
await api("POST", "/admin/login", { password: process.env.ADMIN_PASSWORD ?? stop("ADMIN_PASSWORD is not set") });

// Cohort
const findCohort = async () => (await api("GET", "/admin/cohorts")).cohorts.find((c) => c.cohortCode.toLowerCase() === code.toLowerCase());
const cohortFields = {
  name: config.cohortName,
  homeMessage: "",
  facilitatorMessage: "",
  workbookEnabled: false,
  showSelfAssessment: false,
  showContactCards: false,
};
let cohort = await findCohort();
if (cohort && typeof cohort.settings?.guide !== "string") stop(`Cohort ${code} exists and has no guide. Nothing was written.`);

const sectionById = new Map((await api("GET", "/admin/generic-sections")).sections.map((s) => [s.id, s]));
const usage = (await api("GET", "/admin/generic-sections/usage")).usage;
const attachedTo = (id) => [...new Set(usage.filter((u) => u.genericId === id).map((u) => u.cohortId))];
const guideModuleId = (s) => (s.contentBlocks ?? []).find((b) => b.type === "guide")?.module?.id;

// Sections: this cohort's own first, then leftovers attached nowhere (an
// interrupted earlier run).
const existing = new Map();
for (const m of modules) {
  const candidates = [...sectionById.values()].filter((s) => guideModuleId(s) === m.module.id);
  const own = candidates.filter((s) => cohort && attachedTo(s.id).includes(cohort.id));
  const loose = candidates.filter((s) => attachedTo(s.id).length === 0);
  const pick = own.length ? own : loose;
  if (pick.length > 1) stop(`${m.module.id}: ${pick.length} matching sections. Nothing was written.`);
  if (!pick.length) continue;
  if (attachedTo(pick[0].id).some((id) => id !== cohort?.id)) stop(`${m.module.id}: section is attached to another cohort. Nothing was written.`);
  existing.set(m.module.id, pick[0]);
}

if (!cohort) {
  // The setting starts without file ids so that an interrupted run can resume.
  cohort = (
    await write(`create cohort ${code}`, () =>
      api("POST", "/admin/cohorts", {
        ...cohortFields,
        cohortCode: code,
        startWith: "empty",
        settings: { guide: settingFor(new Map(config.references.map((r) => [r.path, 0]))) },
      }),
    )
  )?.cohort;
}

// Groups
const liveGroups = cohort ? (await api("GET", `/admin/cohorts/${cohort.id}/groups`)).groups : [];
const extraGroups = liveGroups.filter((g) => !config.groups.some((x) => x.name === g.name));
if (extraGroups.length) stop(`Cohort has unexpected groups: ${extraGroups.map((g) => g.name).join(", ")}`);
const groupIds = new Map();
for (const g of config.groups) {
  let live = liveGroups.find((x) => x.name === g.name);
  if (!live) live = (await write(`create group ${g.name}`, () => api("POST", `/admin/cohorts/${cohort.id}/groups`, { name: g.name })))?.group;
  if (!live?.isOpen) await write(`open group ${g.name}`, () => api("PUT", `/admin/cohorts/${cohort.id}/groups/${live.id}`, { isOpen: true }));
  groupIds.set(g.track, live?.id);
}

// Sections, without file ids until the files exist
const sectionFields = { sectionType: "exercise", showNotesField: false, includeInWorkbook: false };
const sectionIds = new Map([...existing].map(([id, s]) => [id, s.id]));
for (const m of modules) {
  if (existing.has(m.module.id)) continue;
  const created = await write(`create section ${m.module.id}`, () =>
    api("POST", "/admin/generic-sections", {
      ...sectionFields,
      title: m.module.title,
      contentBlocks: [{ ...blockFor(m, new Map()), files: {} }],
    }),
  );
  if (created) {
    sectionIds.set(m.module.id, created.section.id);
    sectionById.set(created.section.id, created.section);
  }
}

// Files
const fileIds = new Map();
const replaced = [];
const liveFiles = new Map();
for (const f of files) {
  const sectionId = sectionIds.get(f.owner);
  if (sectionId && !liveFiles.has(sectionId)) liveFiles.set(sectionId, (await api("GET", `/admin/files/by-section/generic_${sectionId}`)).files);
  const named = (liveFiles.get(sectionId) ?? []).filter((x) => x.filename === f.filename);
  for (const candidate of named) {
    const bytes = Buffer.from(await (await request("GET", `/admin/files/${candidate.id}/download`)).arrayBuffer());
    if (bytes.equals(f.bytes) && !fileIds.has(f.path)) fileIds.set(f.path, candidate.id);
    else replaced.push(candidate);
  }
  if (!fileIds.has(f.path)) {
    const row = await write(`upload ${f.path}`, () =>
      api("POST", "/admin/files", {
        sectionId: `generic_${sectionId}`,
        filename: f.filename,
        mimeType: f.mimeType,
        dataBase64: f.bytes.toString("base64"),
      }),
    );
    if (row) fileIds.set(f.path, row.id);
  }
}

if (APPLY || writes.length === 0) {
  for (const m of modules) {
    const live = sectionById.get(sectionIds.get(m.module.id));
    const want = { ...sectionFields, title: m.module.title, contentBlocks: [blockFor(m, fileIds)] };
    if (Object.keys(want).some((k) => !isDeepStrictEqual(live[k], want[k]))) {
      await write(`update section ${m.module.id}`, () => api("PUT", `/admin/generic-sections/${live.id}`, want));
    }
  }

  const rows = modules.map((m) => ({
    sectionId: `generic_${sectionIds.get(m.module.id)}`,
    groupId: groupIds.get(m.module.track) ?? stop(`${m.module.id}: no group for track ${m.module.track}`),
    sortOrder: tour.modules.filter((x) => x.track === m.module.track).indexOf(m.module) + 1,
    displayName: null,
    visible: true,
    code: null,
    codeActive: false,
  }));
  const liveRows = (await api("GET", `/admin/cohorts/${cohort.id}/sections`)).sections;
  const foreign = liveRows.filter((r) => !rows.some((x) => x.sectionId === r.sectionId));
  if (foreign.length) stop(`Cohort has unexpected sections: ${foreign.map((r) => r.sectionId).join(", ")}`);
  const sameRow = (want) => {
    const live = liveRows.find((r) => r.sectionId === want.sectionId);
    return live && Object.keys(want).every((k) => (live[k] ?? null) === want[k]);
  };
  if (!rows.every(sameRow)) await write("attach sections", () => api("PUT", `/admin/cohorts/${cohort.id}/sections`, rows));

  const guide = settingFor(fileIds);
  const differs = Object.keys(cohortFields).some((k) => (cohort[k] ?? "") !== cohortFields[k]) || cohort.settings.guide !== guide;
  if (differs) await write("update cohort and guide setting", () => api("PUT", `/admin/cohorts/${cohort.id}`, { ...cohortFields, settings: { guide } }));
  for (const f of replaced) await write(`delete replaced file ${f.filename}`, () => api("DELETE", `/admin/files/${f.id}`));
}

// ----- Read back ------------------------------------------------------------
if (APPLY || (cohort && writes.length === 0)) {
  const saved = await findCohort();
  const savedSections = new Map((await api("GET", "/admin/generic-sections")).sections.map((s) => [s.id, s]));
  for (const m of modules) {
    const block = savedSections.get(sectionIds.get(m.module.id)).contentBlocks[0];
    if (!isDeepStrictEqual(block, blockFor(m, fileIds))) stop(`Read back: ${m.module.id} differs from the package`);
  }
  const guide = JSON.parse(saved.settings.guide);
  for (const key of ["home", "routes", "card", "prepContext"]) {
    if (JSON.stringify(guide[key]) !== JSON.stringify(tour[key])) stop(`Read back: ${key} differs from the package`);
  }
  if (!isDeepStrictEqual(guide.options, config.guideOptions)) stop("Read back: options differ from the package");
  for (const f of files) {
    const bytes = Buffer.from(await (await request("GET", `/admin/files/${fileIds.get(f.path)}/download`)).arrayBuffer());
    if (!bytes.equals(f.bytes)) stop(`Read back: ${f.path} differs from the package`);
  }
  console.log(`Read back: ${modules.length} modules, the guide setting (key order included) and ${files.length} files equal the package.`);
}
console.log(writes.length === 0 ? "No changes needed." : `${writes.length} change(s) ${APPLY ? "made" : "planned"}.`);
