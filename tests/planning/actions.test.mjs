import test from "node:test";
import assert from "node:assert/strict";
import { findShift } from "../../lib/planning/planner.ts";
import { minutesOf } from "../../lib/planning/dayBlocks.ts";

const b = (start, end) => ({ id: start, title: start, start, end });
const shift = (extra) => findShift({ blocks: [], minutes: 30, now: "11:00", taskEnd: "12:00", wake: "07:00", sleep: "23:00", ...extra });

test("shift goes after the present slot", () => {
    assert.deepEqual(shift({}), { start: "12:00", end: "12:30" });
});

test("shift never goes before the current time", () => {
    assert.deepEqual(shift({ now: "15:00" }), { start: "15:00", end: "15:30" });
});

test("shift skips busy blocks", () => {
    assert.deepEqual(shift({ blocks: [b("12:00", "17:00")] }), { start: "17:00", end: "17:30" });
});

test("shift gives nothing when the day is full", () => {
    assert.equal(shift({ blocks: [b("12:00", "23:00")] }), null);
});

test("task length: saved value, split parts, old row, unknown", () => {
    const t = { id: "t", title: "t", status: "pending", start_time: "10:00:00", end_time: "10:45:00" };
    assert.equal(minutesOf({ ...t, duration_minutes: 20 }), 20);
    assert.equal(minutesOf({ ...t, parts: [{ start: "07:50", end: "08:00" }, { start: "23:50", end: "00:05" }] }), 25);
    assert.equal(minutesOf(t), 45);
    assert.equal(minutesOf({ ...t, start_time: null }), 30);
});