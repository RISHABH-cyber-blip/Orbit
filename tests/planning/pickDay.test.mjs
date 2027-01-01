import test from "node:test";
import assert from "node:assert/strict";
import { pickDay } from "../../lib/planning/pickDay.ts";

// d1 = tomorrow
const d = (n, extra = {}) => ({ date: "d" + n, isSunday: false, taskMinutes: 0, kind: "free", ...extra });
const pick = (days, minutes = 60, skip) => pickDay(days, minutes, skip)?.date ?? null;

test("tomorrow wins when it is light", () => {
    assert.equal(pick([d(1), d(2), d(3)]), "d1");
});

test("a full or heavy day is passed over", () => {
    assert.equal(pick([d(1, { kind: "none" }), d(2, { taskMinutes: 90 }), d(3)]), "d3");
});

test("free time beats cutting a subject, unless it is much later", () => {
    assert.equal(pick([d(1, { kind: "shorten" }), d(2)]), "d2");
    assert.equal(pick([d(1, { kind: "shorten" }), d(2, { kind: "none" }), d(3, { kind: "none" }), d(4)]), "d1");
});

test("the same subject's hour wins within 2 days only", () => {
    assert.equal(pick([d(1), d(2, { kind: "inside" })]), "d2");
    assert.equal(pick([d(1), d(2), d(3, { kind: "inside" })]), "d1");
});

test("Sunday only when nothing else works", () => {
    assert.equal(pick([d(1, { isSunday: true }), d(2)]), "d2");
    assert.equal(pick([d(1, { isSunday: true }), d(2, { kind: "none" })]), "d1");
});

test("another day: refused days are not offered again", () => {
    assert.equal(pick([d(1), d(2)], 60, ["d1"]), "d2");
    assert.equal(pick([d(1)], 60, ["d1"]), null);
});

test("a very long task needs a day without other tasks", () => {
    assert.equal(pick([d(1, { taskMinutes: 10 }), d(2)], 180), "d2");
});

test("never postpones a subject or uses sleep", () => {
    assert.equal(pick([d(1, { kind: "postpone" }), d(2, { kind: "sleep" }), d(3, { kind: "ask" })]), null);
});