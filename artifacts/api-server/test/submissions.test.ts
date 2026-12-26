import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import type { Server } from "node:http";
import { pool } from "@workspace/db";

// Run in development only. Copy empty table definitions, never rows or public
// sequences. Each connection in this test process sees only the isolated schema.
assert.equal(process.env.NODE_ENV, "test");
assert.notEqual(process.env.REPLIT_DEPLOYMENT, "1");
const schema = "submit_test_" + crypto.randomUUID().replaceAll("-", "");
const gate = Math.floor(Math.random() * 2_000_000_000);
let server: Server,
  url: string,
  created = false;
pool.on("connect", (c) => {
  void c.query(`set search_path to ${schema}`);
});
function client() {
  let cookie = "";
  return async (
    path: string,
    body?: unknown,
    method = body ? "POST" : "GET",
    statuses = [200, 201, 204],
  ) => {
    const raw = Buffer.isBuffer(body);
    const res = await fetch(url + path, {
      method,
      headers: {
        cookie,
        "content-type": raw ? "application/octet-stream" : "application/json",
      },
      body: raw ? body : JSON.stringify(body),
    });
    const cookies = res.headers.getSetCookie();
    if (cookies.length) cookie = cookies.map((c) => c.split(";")[0]).join("; ");
    const result = res.status === 204 ? {} : await res.json();
    assert(
      statuses.includes(res.status),
      `${path.split("?")[0]}: ${res.status} ${result.error ?? ""}`,
    );
    return result;
  };
}
const admin = client();
const user = client();
let cohort: number, group: number;
before(async () => {
  await pool.query(`create schema ${schema}`);
  created = true;
  const tables = await pool.query(
    `select tablename from pg_tables where schemaname='public'`,
  );
  for (const { tablename: t } of tables.rows) {
    assert.match(t, /^[a-z_]+$/);
    await pool.query(
      `create table ${schema}.${t} (like public.${t} including defaults including identity including indexes)`,
    );
  }
  const cols = await pool.query(
    `select table_name,column_name from information_schema.columns where table_schema=$1 and column_default like 'nextval(%'`,
    [schema],
  );
  for (const { table_name: t, column_name: c } of cols.rows) {
    assert.match(c, /^[a-z_]+$/);
    await pool.query(
      `create sequence ${t}_${c}_test;alter table ${t} alter column ${c} set default nextval('${t}_${c}_test')`,
    );
  }
  await pool.query(`create function hold_insert() returns trigger language plpgsql as $$begin perform pg_advisory_xact_lock(${gate});return new;end$$;
 create trigger pause_form before insert on form_responses for each row execute function hold_insert();
 create trigger pause_poll before insert on poll_responses for each row execute function hold_insert()`);
  const app = (await import("../src/app")).default;
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/`;
  await admin("admin/login", { password: process.env.ADMIN_PASSWORD });
  cohort = (
    await admin("admin/cohorts", {
      name: "Test studio",
      cohortCode: "STUDIO",
      startWith: "empty",
    })
  ).cohort.id;
  await user("auth/login", {
    email: "studio@example.invalid",
    name: "Artist",
    cohortCode: "STUDIO",
  });
});
after(async () => {
  server?.close();
  try {
    if (created) await pool.query(`drop schema ${schema} cascade`);
  } finally {
    await pool.end();
  }
});
const form = (k: string) => ({
  type: "form",
  buttonLabel: "Copy",
  copyStyle: "labeled",
  collectResponses: true,
  formName: k,
  fields: [{ fieldKey: k, label: k, multiline: true }],
});
const poll = (k: string) => ({
  type: "poll",
  questions: [
    { questionKey: k, text: k, choices: ["Red", "Blue"], choiceType: "single" },
  ],
});
const initial = [
  form("drawing"),
  poll("color"),
  form("painting"),
  poll("shade"),
];
const swap = (blocks: any[]) => [...blocks.slice(2), ...blocks.slice(0, 2)];
async function prepare(doc: unknown) {
  const body = Buffer.from(JSON.stringify(doc));
  const path = `admin/section-uploads?format=json&cohort=${cohort}`;
  const plan = await admin(path, body);
  assert.deepEqual(plan.errors, []);
  return (statuses?: number[]) =>
    admin(
      `${path}&action=add&review=${plan.token}&id=${crypto.randomUUID()}`,
      body,
      "POST",
      statuses,
    );
}
let serial = 0;
async function fixture() {
  const key = `trial-${++serial}`;
  await (
    await prepare({
      sections: [{ key, title: key, group: "Studio", blocks: initial }],
    })
  )();
  if (!group) {
    group = (await admin(`admin/cohorts/${cohort}/groups`)).groups[0].id;
    await admin(
      `admin/cohorts/${cohort}/groups/${group}`,
      { isOpen: true },
      "PUT",
    );
  }
  const download = async () =>
    (await admin("admin/section-uploads/download/" + cohort)).sections.find(
      (s: any) => s.title === key,
    );
  const original = await download();
  const sectionId = "generic_" + original.id;
  const path = `admin/generic-sections/${original.id}`;
  const page = async () =>
    (await user("sections")).sections.find((s: any) => s.id === sectionId)
      .generic;
  const edit = (contentBlocks: any[]) =>
    admin(path, { contentBlocks, reviewChanges: true }, "PUT");
  const move = async () => {
    const s = await download();
    return prepare({
      format: "sections-v2",
      sections: [{ ...s, blocks: swap(s.blocks) }],
    });
  };
  const submit = (
    view: any,
    kind: string,
    index: number,
    allowed = [200],
    legacy = false,
  ) =>
    user(
      kind === "form" ? "responses" : "poll-responses",
      {
        sectionId,
        blockIndex: index,
        submissionKey: legacy ? undefined : view.submissionKeys[index],
        ...(kind === "form"
          ? { responseText: "Study a leaf" }
          : { answers: { color: { choices: ["Red"] } } }),
      },
      "POST",
      allowed,
    );
  const check = async (kind: string, expected: number) => {
    const table = kind === "form" ? "form_responses" : "poll_responses";
    const { rows } = await pool.query(
      `select * from ${table} where section_id=$1`,
      [sectionId],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].block_index, expected);
    const current = await page();
    const block = current.contentBlocks[expected];
    const mine = await user(
      kind === "form" ? "responses/mine" : "poll-responses/mine",
    );
    const status = mine.submissions.find((r: any) => r.sectionId === sectionId);
    assert.equal(status.submissionKey, current.submissionKeys[expected]);
    assert(!("blocks" in status));
    if (kind === "form") {
      assert.equal(block.formName, "drawing");
      assert.equal(rows[0].response_text, "Study a leaf");
    } else {
      assert.equal(block.questions[0].questionKey, "color");
      assert.deepEqual(rows[0].answers.color.choices, ["Red"]);
    }
  };
  return { sectionId, page, edit, move, submit, check, path };
}
// Wait for actual server-side lock contention, not a timer that assumes a
// request already reached its critical section.
async function blockedBy(pid: number) {
  for (let n = 0; n < 250; n++) {
    const { rows } = await pool.query(
      "select pid from pg_stat_activity where $1=any(pg_blocking_pids(pid))",
      [pid],
    );
    if (rows.length) return rows[0].pid;
    await delay(10);
  }
  throw Error("Expected database lock was not observed");
}
for (const kind of ["form", "poll"]) {
  const start = kind === "form" ? 0 : 1;
  for (const op of ["update", "undo", "editor", "restore"])
    test(`${kind} validation and save exclude ${op}`, async () => {
      const f = await fixture();
      const blocks = (await f.page()).contentBlocks;
      let change: () => Promise<any>,
        index = start;
      if (op === "editor") change = () => f.edit(swap(blocks));
      else if (op === "restore") {
        await f.edit(swap(blocks));
        index += 2;
        const version = (await admin(f.path + "/editor")).versions[0].id;
        change = () =>
          admin(
            f.path,
            { restoreVersion: version, reviewChanges: true },
            "PUT",
          );
      } else if (op === "undo") {
        const receipt = await (await f.move())();
        index += 2;
        change = () =>
          admin(
            "admin/section-uploads/" + receipt.id,
            undefined,
            "DELETE",
            [400],
          );
      } else {
        const apply = await f.move();
        change = () => apply([400]);
      }
      const view = await f.page();
      const lock = await pool.connect();
      let submit, update;
      try {
        const { rows } = await lock.query(
          "select pg_backend_pid() pid, pg_advisory_lock($1)",
          [gate],
        );
        submit = f.submit(view, kind, index);
        const writer = await blockedBy(rows[0].pid);
        update = change();
        await blockedBy(writer);
      } finally {
        await lock.query("select pg_advisory_unlock($1)", [gate]);
        lock.release();
      }
      const [saved, result] = await Promise.all([submit, update]);
      assert.equal(saved.response.blockIndex, index);
      if (op === "update") {
        assert.match(result.error, /review|changed/i);
        await (
          await f.move()
        )();
      }
      if (op === "undo") assert.match(result.error, /cannot undo/i);
      await f.check(kind, op === "restore" ? start : start + 2);
    });
  test(`${kind} stale page follows a move, refuses removal and ambiguous legacy slots`, async () => {
    const f = await fixture(),
      view = await f.page();
    assert(view.submissionKeys[start]);
    await f.edit(swap(view.contentBlocks));
    const saved = await f.submit(view, kind, start);
    assert.equal(saved.response.blockIndex, start + 2);
    await f.check(kind, start + 2);
    const message =
      "This section just changed. Check your answers and submit again.";
    assert.equal(
      (await f.submit(view, kind, start, [412], true)).error,
      message,
    );
    const removed = await fixture();
    const old = await removed.page();
    await removed.edit(old.contentBlocks.slice(2));
    for (const legacy of [false, true])
      assert.equal(
        (await removed.submit(old, kind, start, [412], legacy)).error,
        message,
      );
    assert.equal(
      (
        await pool.query(
          "select 1 from form_responses where section_id=$1 union all select 1 from poll_responses where section_id=$1",
          [removed.sectionId],
        )
      ).rowCount,
      0,
    );
  });
  test(`${kind} old client without identity follows an unambiguous move`, async () => {
    const f = await fixture(),
      view = await f.page();
    await f.edit([
      { type: "text", content: "<p>Heading</p>" },
      ...view.contentBlocks,
    ]);
    await f.submit(view, kind, start, [200], true);
    await f.check(kind, start + 1);
  });
}
