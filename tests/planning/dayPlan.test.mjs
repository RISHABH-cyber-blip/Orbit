import test from "node:test";
import assert from "node:assert/strict";
import { applyDayChanges } from "../../lib/planning/dayPlan.ts";

const events = [{ id: "apt", end_time: "23:00:00" }, { id: "cloud", end_time: "20:00:00" }];
const ch = (event_id, new_end) => ({ event_id, new_end });

test("no changes: timetable stays the same", () => {
    assert.deepEqual(applyDayChanges(events, []).map((e) => e.end_time), ["23:00:00", "20:00:00"]);
});

test("shortens only the changed subject and keeps the original", () => {
    const out = applyDayChanges(events, [ch("apt", "22:45:00")]);
    assert.equal(out[0].end_time, "22:45:00");
    assert.equal(out[1].end_time, "20:00:00");
    assert.equal(events[0].end_time, "23:00:00");
});

test("two cuts: the earliest end wins, in any order", () => {
    for (const list of [[ch("apt", "22:45"), ch("apt", "22:30")], [ch("apt", "22:30"), ch("apt", "22:45")]]) {
        assert.equal(applyDayChanges(events, list)[0].end_time, "22:30");
    }
});

test("empty end means postponed", () => {
    assert.equal(applyDayChanges(events, [ch("apt", null)])[0].postponed, true);
});

test("a block that ends after midnight", () => {
    const out = applyDayChanges([{ id: "n", end_time: "00:30" }], [ch("n", "23:50")]);
    assert.equal(out[0].end_time, "23:50");
});