import test from "node:test";
import assert from "node:assert/strict";
import { buildReview, isOver } from "../../lib/planning/review.ts";

const date = "2027-01-02";
const at = (time, day = date) => new Date(`${day}T${time}:00`).getTime();
const cls = (id, start, end, postponed = false) => ({ id, subject: id, start_time: start, end_time: end, postponed });
const task = (id, start, end, status = "pending", parts = null) => ({ id, title: id, status, start_time: start, end_time: end, parts });
const ids = (list) => list.map((i) => i.id);

test("only ended things are listed, in time order", () => {
    const list = buildReview(date, [cls("college", "09:00:00", "17:00:00"), cls("cloud", "21:00", "22:00")],
        [task("read", "07:00", "07:30")], [], at("18:00"));
    assert.deepEqual(ids(list), ["read", "college"]);
});

test("ends exactly now counts as ended", () => {
    assert.equal(isOver(date, [{ start: "04:30", end: "05:00" }], at("05:00")), true);
    assert.equal(isOver(date, [{ start: "04:30", end: "05:00" }], at("04:59")), false);
});

test("done marks come from the class log and the task status", () => {
    const list = buildReview(date, [cls("a", "09:00", "10:00"), cls("b", "10:00", "11:00")],
        [task("t", "11:00", "12:00", "done")], ["b"], at("13:00"));
    assert.deepEqual(list.map((i) => i.done), [false, true, true]);
});

test("postponed classes and parked tasks are not asked about", () => {
    const list = buildReview(date, [cls("a", "09:00", "10:00", true)],
        [task("x", "09:00", "10:00", "later"), task("y", "09:00", "10:00", "rejected"), task("z", null, null)], [], at("23:00"));
    assert.deepEqual(list, []);
});

test("a split task is over only after its last part", () => {
    const parts = [{ start: "10:00", end: "10:20" }, { start: "18:00", end: "18:20" }];
    const t = task("s", "10:00", "10:20", "pending", parts);
    assert.deepEqual(buildReview(date, [], [t], [], at("12:00")), []);
    assert.equal(buildReview(date, [], [t], [], at("18:20"))[0].end, "18:20");
});

test("late night blocks end on the next calendar day", () => {
    assert.equal(isOver(date, [{ start: "23:30", end: "00:30" }], at("23:59")), false);
    assert.equal(isOver(date, [{ start: "00:10", end: "00:40" }], at("23:00")), false);
    assert.equal(isOver(date, [{ start: "00:10", end: "00:40" }], at("00:40", "2027-01-03")), true);
});