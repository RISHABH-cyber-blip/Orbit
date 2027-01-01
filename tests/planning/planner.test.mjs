import test from "node:test";
import assert from "node:assert/strict";
import { planTask } from "../../lib/planning/planner.ts";

const b = (id, start, end, extra = {}) => ({ id, title: id, start, end, ...extra });
const locked = { locked: true };

// the full day from our discussion
const fullDay = [
    b("ready", "06:00", "07:00", locked),
    b("leetcode", "07:00", "08:00", { rank: 4 }),
    b("travel", "08:00", "09:00", locked),
    b("college", "09:00", "17:00", locked),
    b("home", "17:00", "18:00", locked),
    b("coding", "18:00", "19:00", { rank: 5 }),
    b("cloud", "19:00", "20:00", { rank: 3 }),
    b("lunch", "20:00", "21:00", locked),
    b("automata", "21:00", "22:00", { rank: 2 }),
    b("aptitude", "22:00", "23:00", { rank: 1 }),
];
const plan = (extra) => planTask({ blocks: fullDay, minutes: 15, now: "05:00", wake: "06:00", sleep: "23:00", ...extra });

test("short task: takes from the least important subject", () => {
    const p = plan({});
    assert.equal(p.kind, "shorten");
    assert.deepEqual(p.parts, [{ start: "22:45", end: "23:00" }]);
    assert.deepEqual(p.changes, [{ id: "aptitude", title: "aptitude", start: "22:00", newEnd: "22:45", minutesTaken: 15 }]);
});

test("free time is used first", () => {
    const p = plan({ blocks: fullDay.filter((x) => x.id !== "cloud") });
    assert.equal(p.kind, "free");
    assert.deepEqual(p.parts, [{ start: "19:00", end: "19:15" }]);
});

test("free time before the current time is ignored", () => {
    const p = plan({ blocks: fullDay.filter((x) => x.id !== "cloud"), now: "20:30" });
    assert.equal(p.kind, "shorten");
});

test("long task on the same topic uses that subject's hour", () => {
    const p = plan({ minutes: 60, sameSubjectId: "cloud" });
    assert.equal(p.kind, "inside");
    assert.deepEqual(p.parts, [{ start: "19:00", end: "20:00" }]);
});

test("never places a task inside a lecture", () => {
    assert.notEqual(plan({ minutes: 60, sameSubjectId: "college" }).kind, "inside");
});

test("asks before postponing a subject, then postpones the least important", () => {
    const one = { blocks: fullDay.map((x) => ({ ...x, cuttable: 0 })), minutes: 60 };
    assert.deepEqual(plan(one), { kind: "ask", question: "mustDoToday" });
    assert.equal(plan({ ...one, mustDoToday: false }).kind, "none");
    const p = plan({ ...one, mustDoToday: true });
    assert.equal(p.kind, "postpone");
    assert.equal(p.changes[0].id, "aptitude");
    assert.deepEqual(p.parts, [{ start: "22:00", end: "23:00" }]);
});

test("sleep is last and needs a yes", () => {
    const all = { blocks: fullDay.map((x) => ({ ...x, locked: true })), minutes: 60, mustDoToday: true };
    assert.deepEqual(plan(all), { kind: "ask", question: "allowSleep" });
    assert.equal(plan({ ...all, allowSleep: false }).kind, "none");
    assert.deepEqual(plan({ ...all, allowSleep: true }).parts, [{ start: "23:00", end: "00:00" }]);
});

test("a task too big for the day is refused", () => {
    assert.equal(plan({ minutes: 360 }).kind, "none");
});

test("splits when no single block has enough", () => {
    const p = plan({ minutes: 50 });
    assert.equal(p.kind, "shorten");
    assert.ok(p.parts.length > 1);
});

test("a running subject only loses the time still left", () => {
    const p = planTask({ blocks: [b("code", "16:00", "18:00")], minutes: 30, now: "17:45", wake: "06:00", sleep: "18:00", mustDoToday: true, allowSleep: false });
    assert.equal(p.kind, "none"); // 15 minutes are left, the task needs 30
});

test("sleep time after midnight works", () => {
    const p = planTask({ blocks: [b("x", "22:00", "00:00", locked)], minutes: 30, now: "22:30", wake: "10:00", sleep: "01:00" });
    assert.deepEqual(p.parts, [{ start: "00:00", end: "00:30" }]);
});

test("bad task length gives no plan", () => {
    for (const minutes of [0, -5, 12.5, NaN, Infinity, 5000, "30"]) {
        assert.equal(plan({ minutes }).kind, "none", String(minutes));
    }
});

test("a bad time is an error, never silently skipped", () => {
    for (const start of ["", "25:00", "9 AM", "10:75"]) {
        assert.throws(() => plan({ blocks: [b("x", start, "11:00")] }), /Bad time/);
    }
});

test("a wrong value from AI falls back to half the block", () => {
    const p = plan({ blocks: fullDay.map((x) => ({ ...x, cuttable: NaN })) });
    assert.equal(p.changes[0].minutesTaken, 15);
});

test("reads database times with seconds", () => {
    const p = plan({ blocks: fullDay.map((x) => ({ ...x, start: x.start + ":00", end: x.end + ":00" })) });
    assert.deepEqual(p.parts, [{ start: "22:45", end: "23:00" }]);
});

// many random days: the result must never break the rules
test("never overlaps, never uses the past, never moves or cuts locked blocks", () => {
    let seed = 7;
    const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const mins = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

    for (let run = 0; run < 5000; run++) {
        const blocks = [];
        for (let t = 360; t < 1320;) {
            t += rand(3) === 0 ? rand(6) * 5 : 0;
            const length = 15 + rand(8) * 15;
            if (t + length > 1380) break;
            blocks.push(b("b" + blocks.length, hm(t), hm(t + length), { locked: rand(3) === 0, rank: rand(5) }));
            t += length;
        }
        const now = 300 + rand(1000);
        const minutes = 5 + rand(36) * 5;
        const p = planTask({ blocks, minutes, now: hm(now), wake: "06:00", sleep: "23:00", mustDoToday: true, allowSleep: false });
        if (p.kind === "none") continue;

        const busy = [];
        for (const x of blocks) {
            const c = p.changes.find((c) => c.id === x.id);
            if (c) assert.ok(!x.locked, "locked block changed, run " + run);
            if (c && c.newEnd === null) continue;
            busy.push([mins(x.start), c ? mins(c.newEnd) : mins(x.end)]);
        }
        let total = 0;
        for (const part of p.parts) {
            const s = mins(part.start), e = mins(part.end);
            assert.ok(s >= now && s >= 360 && e <= 1380 && e > s, "outside the day, run " + run);
            assert.ok(busy.every(([bs, be]) => e <= bs || s >= be), "overlap, run " + run);
            busy.push([s, e]);
            total += e - s;
        }
        assert.equal(total, minutes, "wrong length, run " + run);
    }
});