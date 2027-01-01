import test from "node:test";
import assert from "node:assert/strict";
import { validateTimetable } from "../../lib/timetable/validateTimetable.ts";

const good = { day_of_week: 1, start_time: "9:00", end_time: "09:55", subject: " Maths " };
const run = (change, existing) => validateTimetable([{ ...good, ...change }], existing);

test("keeps a good class and cleans it", () => {
  assert.deepEqual(run({}).valid, [{ day_of_week: 1, start_time: "09:00", end_time: "09:55", subject: "Maths" }]);
});

test("skips bad data", () => {
  for (const bad of [{ day_of_week: 7 }, { day_of_week: "1" }, { start_time: "25:00" },
    { start_time: "9 AM" }, { end_time: "08:00" }, { subject: "  " }, { subject: null }]) {
    assert.equal(run(bad).valid.length, 0, JSON.stringify(bad));
  }
});

test("skips a clash with a saved class", () => {
  const saved = [{ day_of_week: 1, start_time: "09:30:00", end_time: "10:30:00", subject: "DBMS" }];
  assert.equal(run({}, saved).skipped, 1);
});

test("skips the same class twice", () => {
  assert.equal(validateTimetable([good, good]).valid.length, 1);
});

test("allows back to back classes", () => {
  assert.equal(validateTimetable([good, { ...good, start_time: "09:55", end_time: "10:50" }]).valid.length, 2);
});

test("handles a broken AI reply", () => {
  for (const raw of [undefined, null, "hello", {}, [null]]) {
    assert.equal(validateTimetable(raw).valid.length, 0);
  }
});
