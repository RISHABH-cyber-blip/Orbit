// Decides where a new task goes in ONE day. Pure code: no database, no AI, no alarms.
// Order: free time -> same-subject hour -> shorten subjects -> postpone a subject -> sleep.
// The weekly timetable is never changed, and a block's start time never moves.

export interface Block {
    id: string;
    title: string;
    start: string; // "HH:MM" or "HH:MM:SS"
    end: string;
    locked?: boolean; // lecture, travel, meal, or an earlier task
    rank?: number; // AI's importance: lowest is shortened or postponed first
    cuttable?: number; // minutes AI says can come off this block today
}

export interface PlanInput {
    blocks: Block[];
    minutes: number; // how long the new task needs
    now: string | null; // null when planning a future day
    wake: string;
    sleep: string;
    sameSubjectId?: string; // block that already covers the task's topic
    mustDoToday?: boolean; // the user's answer to "do you have to do this today?"
    allowSleep?: boolean; // the user's answer to "sleep later?"
}

export interface Part {
    start: string;
    end: string;
}

export interface Change {
    id: string;
    title: string;
    start: string;
    newEnd: string | null; // null = postponed today
    minutesTaken: number;
}

export type Plan =
    | { kind: "free" | "shorten" | "postpone" | "sleep"; parts: Part[]; changes: Change[] }
    | { kind: "inside"; parts: Part[]; changes: Change[]; blockId: string }
    | { kind: "ask"; question: "mustDoToday" | "allowSleep" }
    | { kind: "none" };

const SHORT_TASK = 30; // a task longer than this may use its own subject's hour
const MIN_PART = 10; // do not split a task into pieces smaller than this
const MAX_LATE = 120; // most minutes of sleep that can be used

interface Slot {
    block: Block;
    start: number;
    end: number;
}

export function planTask(input: PlanInput): Plan {
    const wake = clock(input.wake);
    let sleep = clock(input.sleep);
    if (sleep <= wake) sleep += 1440; // e.g. sleep at 01:00
    // only the first hours after midnight belong to the night after; 05:00 is early morning
    const nightEnd = Math.min(wake, sleep + MAX_LATE - 1440);
    const day = (t: string) => (clock(t) < nightEnd ? clock(t) + 1440 : clock(t));
    const from = input.now === null ? wake : Math.max(wake, day(input.now));
    const need = input.minutes;
    // the AI's estimate is not trusted: only whole minutes within one day
    if (!Number.isInteger(need) || need <= 0 || need > 1440) return { kind: "none" };

    const slots: Slot[] = input.blocks
        .map((block) => {
            const start = day(block.start);
            let end = day(block.end);
            if (end <= start) end += 1440;
            return { block, start, end };
        })
        .sort((a, b) => a.start - b.start);

    const gaps = freeGaps(slots, from, sleep);
    const whole = gaps.find((g) => g[1] - g[0] >= need);
    if (whole) return { kind: "free", parts: [part(whole[0], whole[0] + need)], changes: [] };

    const same = slots.find((s) => s.block.id === input.sameSubjectId);
    if (same && !same.block.locked && need > SHORT_TASK) {
        const start = Math.max(same.start, from);
        if (same.end - start >= need) {
            return { kind: "inside", blockId: same.block.id, parts: [part(start, start + need)], changes: [] };
        }
    }

    // least important first; for equal rank, the later one
    const open = slots
        .filter((s) => !s.block.locked && s.end > from)
        .sort((a, b) => (a.block.rank ?? 0) - (b.block.rank ?? 0) || b.start - a.start);

    const shortened = shorten(open, slots, gaps, need, from, sleep);
    if (shortened) return shortened;

    // a whole subject can only be postponed if it has not started
    const victim = open.find((s) => s.start >= from && nextStart(slots, s, sleep) - s.start >= need);
    const lateStart = Math.max(from, sleep, ...slots.map((s) => s.end));
    const sleepFits = lateStart + need <= sleep + MAX_LATE;

    if (victim || sleepFits) {
        if (input.mustDoToday === undefined) return { kind: "ask", question: "mustDoToday" };
        if (input.mustDoToday === false) return { kind: "none" };
    }
    if (victim) {
        return {
            kind: "postpone",
            parts: [part(victim.start, victim.start + need)],
            changes: [{ ...change(victim), newEnd: null, minutesTaken: victim.end - victim.start }],
        };
    }
    if (sleepFits) {
        if (input.allowSleep === undefined) return { kind: "ask", question: "allowSleep" };
        if (input.allowSleep) return { kind: "sleep", parts: [part(lateStart, lateStart + need)], changes: [] };
    }
    return { kind: "none" };
}

// Takes minutes from the end of blocks. First tries to keep the task in one piece.
function shorten(open: Slot[], all: Slot[], gaps: number[][], need: number, from: number, sleep: number): Plan | null {
    const canCut = (s: Slot) => {
        const length = s.end - s.start;
        const ai = s.block.cuttable;
        const allowed = Number.isInteger(ai) ? (ai as number) : Math.floor(length / 2);
        // never remove the whole block, and never cut time that already passed
        return Math.max(0, Math.min(allowed, length - MIN_PART, s.end - from));
    };
    const freeAfter = (s: Slot) => {
        const gap = gaps.find((g) => g[0] === Math.max(s.end, from));
        return gap ? gap[1] - gap[0] : 0;
    };

    for (const s of open) {
        const cut = need - freeAfter(s);
        if (cut > 0 && cut <= canCut(s)) {
            const newEnd = s.end - cut;
            return {
                kind: "shorten",
                parts: [part(newEnd, newEnd + need)],
                changes: [{ ...change(s), newEnd: time(newEnd), minutesTaken: cut }],
            };
        }
    }

    // split: free time first, then more blocks in rank order
    let left = need;
    const pieces: number[][] = [];
    const changes: Change[] = [];
    const used = new Set<number>(); // start of each gap already taken

    for (const s of open) {
        if (left <= 0) break;
        const gap = gaps.find((g) => g[0] === Math.max(s.end, from));
        const free = gap ? gap[1] - gap[0] : 0;
        const cut = Math.min(canCut(s), Math.max(0, left - free));
        const size = Math.min(left, cut + free);
        if (cut === 0 || size < Math.min(MIN_PART, left)) continue;
        const start = s.end - cut;
        pieces.push([start, start + size]);
        changes.push({ ...change(s), newEnd: time(start), minutesTaken: cut });
        if (gap) used.add(gap[0]);
        left -= size;
    }
    for (const g of gaps) {
        if (left <= 0) break;
        const size = Math.min(left, g[1] - g[0]);
        if (used.has(g[0]) || size < Math.min(MIN_PART, left)) continue;
        pieces.push([g[0], g[0] + size]);
        left -= size;
    }
    if (left > 0 || changes.length === 0) return null;
    return {
        kind: "shorten",
        parts: pieces.sort((a, b) => a[0] - b[0]).map((p) => part(p[0], p[1])),
        changes,
    };
}

function freeGaps(slots: Slot[], from: number, to: number): number[][] {
    const gaps: number[][] = [];
    let cursor = from;
    for (const s of slots) {
        if (s.start > cursor && cursor < to) gaps.push([cursor, Math.min(s.start, to)]);
        cursor = Math.max(cursor, s.end);
    }
    if (cursor < to) gaps.push([cursor, to]);
    return gaps;
}

// where the next thing after this block begins (or sleep time)
function nextStart(all: Slot[], s: Slot, sleep: number) {
    const later = all.filter((o) => o !== s && o.start >= s.end).map((o) => o.start);
    return Math.min(sleep, ...later);
}

function change(s: Slot) {
    return { id: s.block.id, title: s.block.title, start: time(s.start) };
}

function part(start: number, end: number): Part {
    return { start: time(start), end: time(end) };
}

// A bad time stops the plan. Ignoring it could put a task on top of a class.
function clock(t: string) {
    const match = /^([01]?\d|2[0-3]):([0-5]\d)(:\d\d(\.\d+)?)?$/.exec(t);
    if (!match) throw new Error(`Bad time: ${t}`);
    return Number(match[1]) * 60 + Number(match[2]);
}

function time(mins: number) {
    const h = Math.floor(mins / 60) % 24;
    return `${String(h).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

// Shift: the next free time on the same day, after the task's present slot and after now.
export function findShift(input: { blocks: Block[]; minutes: number; now: string; taskEnd: string; wake: string; sleep: string }): Part | null {
    // times just after midnight are later than the evening
    const order = (t: string) => (t < "04:00" ? "1" : "0") + t.slice(0, 5);
    const after = order(input.taskEnd) > order(input.now) ? input.taskEnd : input.now;
    const plan = planTask({
        blocks: input.blocks.map((b) => ({ ...b, locked: true })), // free time only
        minutes: input.minutes,
        now: after,
        wake: input.wake,
        sleep: input.sleep,
        mustDoToday: false,
    });
    return plan.kind === "free" ? plan.parts[0] : null;
}