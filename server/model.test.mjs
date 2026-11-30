import test from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  rows,
  record,
  day,
  due,
  fallbackActions,
  saveDrafts,
  draft,
} from "../src/model.js";
import { api } from "./api.mjs";
const date = "2026-11-30",
  now = due(date, "13:00");
test("confirmation decrements exactly once; skip, expiry and snooze preserve stock", () => {
  const db = seed(now),
    r = rows(db, date)[1];
  const snooze = record(db, r, "snoozed", now);
  assert.equal(snooze.events[r.id].until, now + 600000);
  for (const status of ["missed", "unknown", "snoozed"])
    assert.equal(record(db, r, status, now).medicines[1].stock, 12);
  const taken = record(snooze, r, "taken", now);
  assert.equal(taken.medicines[1].stock, 11);
  assert.deepEqual(record(taken, r, "taken", now), taken);
});
test("three separate proposals, absolute stock and no automatic writes", () => {
  const db = seed(now),
    copy = structuredClone(db);
  const a = fallbackActions(
    "subah ki goli le li, chaar bachi hain, thodi kamzori hai",
    db,
    date,
  );
  assert.deepEqual(
    a.map((x) => x.type),
    ["taken", "stock", "note"],
  );
  assert.equal(a[1].value, "4");
  assert.equal(a[1].medicineId, "m1");
  assert.deepEqual(db, copy);
});
test("time correction, duration and new schedule", () => {
  const db = seed(now),
    m = draft({
      name: "Sample",
      dose: "as recorded",
      times: ["morning"],
      days: 2,
    });
  const changed = draft({ times: ["night"] }, m);
  assert.equal(changed.dose, m.dose);
  const saved = saveDrafts(db, [{ ...changed, start: date }], date);
  assert.equal(rows(saved, date).find((r) => r.m.id === m.id).time, "21:00");
  assert.ok(!rows(saved, "2026-12-02").some((r) => r.m.id === m.id));
});
test("unconfigured Gemini returns actionable availability status", async () => {
  const r = await api(
    new Request("http://localhost/api/gemini", { method: "POST" }),
    {},
  );
  assert.equal(r.status, 503);
});
