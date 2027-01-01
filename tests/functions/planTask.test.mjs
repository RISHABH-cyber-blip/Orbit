import test from "node:test";
import assert from "node:assert/strict";
import { cleanAdvice, readRequest } from "../../supabase/functions/plan-task/clean.ts";

const apt = { id: "apt", title: "Aptitude", start: "22:00", end: "23:00" };
const reply = (o) => cleanAdvice(JSON.stringify(o), [apt]);

test("accepts a good request and drops extra fields", () => {
    const out = readRequest({ title: " Read JS ", subjects: [{ ...apt, secret: 1 }] });
    assert.deepEqual(out, { title: "Read JS", subjects: [apt] });
});

test("refuses bad requests", () => {
    for (const bad of [null, {}, { title: "", subjects: [] }, { title: "x".repeat(201), subjects: [] },
        { title: "a", subjects: "no" }, { title: "a", subjects: Array(41).fill(apt) },
        { title: "a", subjects: [{ ...apt, start: "9 PM" }] }, { title: "a", subjects: [{ ...apt, id: 5 }] }]) {
        assert.equal(readRequest(bad), null);
    }
});

test("keeps good advice", () => {
    const out = reply({ minutes: 15, sameSubjectId: "apt", blocks: [{ id: "apt", locked: false, rank: 1, cuttable: 15 }] });
    assert.deepEqual(out, { minutes: 15, sameSubjectId: "apt", blocks: [{ id: "apt", locked: false, rank: 1, cuttable: 15 }] });
});

test("a broken reply locks every subject", () => {
    assert.deepEqual(cleanAdvice("sorry, I cannot", [apt]), { minutes: null, sameSubjectId: null, blocks: [{ id: "apt", locked: true, rank: 50 }] });
});

test("refuses wrong values and invented ids", () => {
    const out = reply({ minutes: -3, sameSubjectId: "fake", blocks: [{ id: "fake", locked: false }, { id: "apt", locked: "false", rank: 999, cuttable: -1 }] });
    assert.deepEqual(out, { minutes: null, sameSubjectId: null, blocks: [{ id: "apt", locked: true, rank: 50 }] });
});

test("reads JSON inside code fences", () => {
    assert.equal(cleanAdvice('```json\n{"minutes":20}\n```', [apt]).minutes, 20);
});