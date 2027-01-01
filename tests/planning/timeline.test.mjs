import test from "node:test";
import assert from "node:assert/strict";
import { buildTimeline } from "../../lib/planning/timeline.ts";

const ev = (id, start_time, end_time, extra = {}) => ({ id, subject: id, start_time, end_time, color: "#fff", ...extra });
const task = (extra) => ({ id: "t", title: "Read", start_time: "22:45", end_time: "23:00", status: "pending", ...extra });
const weekly = [ev("apt", "22:00:00", "23:00:00")];
const day = (extra) => [{ ...weekly[0], postponed: false, ...extra }];

test("mixes subjects and tasks in time order", () => {
    const out = buildTimeline(day({ end_time: "22:45:00" }), weekly, [task()], "10:00");
    assert.deepEqual(out.map((i) => [i.start, i.end, i.note]), [["22:00", "22:45", "shorter"], ["22:45", "23:00", "task"]]);
});

test("marks a postponed subject", () => {
    const out = buildTimeline(day({ postponed: true }), weekly, [], "22:30");
    assert.equal(out[0].note, "postponed");
    assert.equal(out[0].now, false);
});

test("marks what is happening now", () => {
    assert.equal(buildTimeline(day(), weekly, [], "22:30")[0].now, true);
    assert.equal(buildTimeline(day(), weekly, [], "23:00")[0].now, false);
});

test("hides rejected, later and untimed tasks", () => {
    const tasks = [task({ status: "rejected" }), task({ status: "later" }), task({ start_time: null })];
    assert.equal(buildTimeline([], [], tasks, "10:00").length, 0);
});

test("shows both parts of a split task, after midnight last", () => {
    const parts = [{ start: "00:00", end: "00:10" }, { start: "22:45", end: "23:00" }];
    assert.deepEqual(buildTimeline([], [], [task({ parts })], "10:00").map((i) => i.start), ["22:45", "00:00"]);
});