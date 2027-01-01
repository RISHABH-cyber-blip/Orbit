import test from "node:test";
import assert from "node:assert/strict";
import { describePlan } from "../../lib/planning/describePlan.ts";

const part = { start: "22:45", end: "23:00" };
const change = (newEnd, minutesTaken) => ({ id: "a", title: "Aptitude", start: "22:00", newEnd, minutesTaken });

test("shows the time and which subject got shorter", () => {
    const text = describePlan({ kind: "shorten", parts: [part], changes: [change("22:45", 15)] }, "Read JS", 15);
    assert.match(text, /22:45 - 23:00/);
    assert.match(text, /Aptitude: 15 min less, ends 22:45/);
});

test("says when a subject is postponed", () => {
    const text = describePlan({ kind: "postpone", parts: [part], changes: [change(null, 60)] }, "Cloud", 60);
    assert.match(text, /Aptitude: postponed/);
});

test("shows both parts of a split task and warns about sleep", () => {
    const text = describePlan({ kind: "sleep", parts: [part, { start: "23:00", end: "23:10" }], changes: [] }, "x", 25);
    assert.match(text, /22:45 - 23:00 and 23:00 - 23:10/);
    assert.match(text, /sleep time/);
});