// Balanced Skip: the soonest day that is not heavy. Pure code.
export const DAILY_LIMIT = 120; // most minutes of your own tasks on one day

export interface DayOption {
    date: string;
    isSunday: boolean;
    taskMinutes: number; // tasks already planned that day
    kind: string; // what the planner could do that day
}

// `options` must be in date order, tomorrow first
export function pickDay<T extends DayOption>(options: T[], minutes: number, skip: string[] = []): T | null {
    const usable = options
        .map((o, i) => ({ o, i }))
        .filter(({ o }) => ["free", "inside", "shorten"].includes(o.kind) && !skip.includes(o.date))
        // a task longer than the limit may only go on a day with no other task
        .filter(({ o }) => o.taskMinutes + minutes <= Math.max(DAILY_LIMIT, minutes));

    // Sunday is for rest: only when no other day works
    const weekdays = usable.filter(({ o }) => !o.isSunday);
    const pool = weekdays.length ? weekdays : usable;

    // lower is better: sooner wins, cutting a subject costs 2 days,
    // and the same subject's hour wins if it is within 2 days
    const score = ({ o, i }: { o: T; i: number }) =>
        o.kind === "inside" && i < 2 ? i - 3 : i + (o.kind === "shorten" ? 2 : 0);

    return pool.sort((a, b) => score(a) - score(b))[0]?.o ?? null;
}