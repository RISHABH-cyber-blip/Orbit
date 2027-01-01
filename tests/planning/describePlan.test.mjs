import test from "node:test";
import assert from "node:assert/strict";
import { describePlan } from "../../lib/planning/describePlan.ts";
import { format12h, formatParts } from "../../lib/utils/time.ts";

const part = { start: "22:45", end: "23:00" };
const change = (newEnd, minutesTaken) => ({ id: "a", title: "Aptitude", start: "22:00", newEnd, minutesTaken });
const show = (plan, title, minutes) => describePlan(plan, title, minutes, format12h);

test("shows the time and which subject got shorter", () => {
    const text = show({ kind: "shorten", parts: [part], changes: [change("22:45", 15)] }, "Read JS", 15);
    assert.match(text, /10:45 PM - 11:00 PM/);
    assert.match(text, /Aptitude: 15 min less, ends 10:45 PM/);
});

test("says when a subject is postponed", () => {
    const text = show({ kind: "postpone", parts: [part], changes: [change(null, 60)] }, "Cloud", 60);
    assert.match(text, /Aptitude: postponed/);
});

test("shows both parts of a split task and warns about sleep", () => {
    const text = show({ kind: "sleep", parts: [part, { start: "23:00", end: "23:10" }], changes: [] }, "x", 25);
    assert.match(text, /10:45 PM - 11:00 PM and 11:00 PM - 11:10 PM/);
    assert.match(text, /sleep time/);
});

test("7 in the evening is never shown as 7 in the morning", () => {
    assert.equal(formatParts([{ start: "19:00", end: "20:00" }]), "7:00 PM – 8:00 PM");
    assert.equal(formatParts([{ start: "07:00", end: "08:00" }]), "7:00 AM – 8:00 AM");
});

test("midnight, noon, database seconds and split tasks", () => {
    assert.equal(format12h("00:00"), "12:00 AM");
    assert.equal(format12h("12:00"), "12:00 PM");
    assert.equal(format12h("19:30:00"), "7:30 PM");
    assert.equal(
        formatParts([{ start: "11:30", end: "12:00" }, { start: "23:50", end: "00:10" }]),
        "11:30 AM – 12:00 PM, 11:50 PM – 12:10 AM",
    );
});