// Turns one date's subjects and tasks into planner blocks. Pure code.
import type { Block } from "./planner";

export interface DayEvent { id: string; subject: string; start_time: string; end_time: string; postponed?: boolean }
export interface DayTask {
    id: string;
    title: string;
    start_time: string | null;
    end_time: string | null;
    status: string;
    parts?: { start: string; end: string }[] | null;
}
export interface BlockAdvice { id: string; locked: boolean; rank: number; cuttable?: number }

// `events` must already have today's changes applied (see dayPlan.ts)
export function buildBlocks(events: DayEvent[], tasks: DayTask[], advice: BlockAdvice[] = []): Block[] {
    const classes = events
        .filter((e) => !e.postponed)
        .map((e) => {
            const a = advice.find((x) => x.id === e.id);
            // no advice means "do not touch"
            return { id: e.id, title: e.subject, start: e.start_time, end: e.end_time, locked: a?.locked ?? true, rank: a?.rank, cuttable: a?.cuttable };
        });
    const busy = tasks
        .filter((t) => (t.status === "pending" || t.status === "done") && t.start_time && t.end_time)
        .flatMap((t) =>
            (t.parts ?? [{ start: t.start_time!, end: t.end_time! }]).map((p, i) => ({
                id: `task:${t.id}:${i}`, title: t.title, start: p.start, end: p.end, locked: true,
            })),
        );
    return [...classes, ...busy];
}

// When a subject is postponed on `date`, its weekly alarm must first ring a week later.
// Returns that time, or undefined when this date's alarm time has already passed.
export function ringAfterPostpone(date: string, start: string, now = Date.now()): number | undefined {
    const [y, mo, d] = date.split("-").map(Number);
    const [h, m] = start.split(":").map(Number);
    if (new Date(y, mo - 1, d, h, m).getTime() <= now) return undefined;
    return new Date(y, mo - 1, d + 7, h, m).getTime();
}

// How long a task takes, also for old tasks saved without a length.
export function minutesOf(task: DayTask & { duration_minutes?: number | null }): number {
    if (task.duration_minutes) return task.duration_minutes;
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const parts = task.parts ?? (task.start_time && task.end_time ? [{ start: task.start_time, end: task.end_time }] : []);
    const total = parts.reduce((sum, p) => sum + ((mins(p.end) - mins(p.start) + 1440) % 1440), 0);
    return total || 30;
}