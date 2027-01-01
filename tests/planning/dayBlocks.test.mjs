import test from "node:test";
import assert from "node:assert/strict";
import { buildBlocks, ringAfterPostpone } from "../../lib/planning/dayBlocks.ts";

const ev = (id, extra = {}) => ({ id, subject: id, start_time: "19:00:00", end_time: "20:00:00", ...extra });
const task = (status, extra = {}) => ({ id: status, title: status, start_time: "21:00", end_time: "21:30", status, ...extra });
const at = (d, h) => new Date(2026, 11, d, h, 0).getTime();

test("a subject without AI advice is locked", () => {
    assert.equal(buildBlocks([ev("cloud")], [])[0].locked, true);
});

test("AI advice is applied to the right subject", () => {
    const out = buildBlocks([ev("cloud")], [], [{ id: "cloud", locked: false, rank: 2, cuttable: 30 }]);
    assert.deepEqual([out[0].locked, out[0].rank, out[0].cuttable], [false, 2, 30]);
});

test("a postponed subject frees its time", () => {
    assert.equal(buildBlocks([ev("apt", { postponed: true })], []).length, 0);
});

test("only pending and done tasks take time", () => {
    const out = buildBlocks([], ["pending", "done", "rejected", "later"].map((s) => task(s)));
    assert.deepEqual(out.map((b) => b.title), ["pending", "done"]);
});

test("a split task takes each part, not the time between", () => {
    const parts = [{ start: "07:45", end: "08:00" }, { start: "22:45", end: "23:00" }];
    const out = buildBlocks([], [task("pending", { parts })]);
    assert.deepEqual(out.map((b) => b.start), ["07:45", "22:45"]);
});

test("postponed before its time: first ring is next week", () => {
    assert.equal(ringAfterPostpone("2026-12-29", "22:00", at(29, 18)), new Date(2027, 0, 5, 22, 0).getTime());
});

test("after its time, the normal weekly alarm is already right", () => {
    assert.equal(ringAfterPostpone("2026-12-29", "22:00", at(29, 23)), undefined);
});