// What has ended on a date, and whether it is done. Pure code.
export interface CheckItem {
    kind: "class" | "task";
    id: string;
    title: string;
    start: string;
    end: string;
    done: boolean;
}

type Part = { start: string; end: string };
interface DayClass { id: string; subject: string; start_time: string; end_time: string; postponed: boolean }
interface DayTask {
    id: string;
    title: string;
    status: string;
    start_time: string | null;
    end_time: string | null;
    parts?: Part[] | null;
}

// the moment a block ends, in milliseconds
function endsAt(date: string, start: string, end: string) {
    const d = new Date(`${date}T${end.slice(0, 5)}:00`);
    // times before 4 AM are the late night of that day, and a block may cross midnight
    if (start.slice(0, 5) < "04:00" || end.slice(0, 5) <= start.slice(0, 5)) d.setDate(d.getDate() + 1);
    return d.getTime();
}

// a split task is over only when its last part is over
export function isOver(date: string, parts: Part[], now: number) {
    return parts.length > 0 && parts.every((p) => endsAt(date, p.start, p.end) <= now);
}

export function partsOf(t: DayTask): Part[] {
    return t.parts ?? (t.start_time && t.end_time ? [{ start: t.start_time, end: t.end_time }] : []);
}

// `day` comes from applyDayChanges, so shorter and postponed classes are right
export function buildReview(date: string, day: DayClass[], tasks: DayTask[], doneClasses: string[], now: number): CheckItem[] {
    const classes: CheckItem[] = day
        .filter((e) => !e.postponed && isOver(date, [{ start: e.start_time, end: e.end_time }], now))
        .map((e) => ({
            kind: "class", id: e.id, title: e.subject,
            start: e.start_time.slice(0, 5), end: e.end_time.slice(0, 5), done: doneClasses.includes(e.id),
        }));

    const own: CheckItem[] = tasks
        .filter((t) => (t.status === "pending" || t.status === "done") && isOver(date, partsOf(t), now))
        .map((t) => {
            const parts = partsOf(t);
            return {
                kind: "task", id: t.id, title: t.title,
                start: parts[0].start.slice(0, 5), end: parts[parts.length - 1].end.slice(0, 5), done: t.status === "done",
            };
        });

    const order = (i: CheckItem) => (i.start < "04:00" ? "1" : "0") + i.start;
    return [...classes, ...own].sort((a, b) => order(a).localeCompare(order(b)));
}

const NEXT_GAP = 5 * 60000; // something starting this soon counts as "starts right away"

interface AlarmClass extends DayClass { alarm_enabled: boolean }
interface AlarmTask extends DayTask { alarm_enabled: boolean }

// Which items need their own "Done?" notification, and when. If the next item
// starts right away and has an alarm, that alarm is the place to ask.
export function planChecks(date: string, day: AlarmClass[], tasks: AlarmTask[], doneClasses: string[], now: number) {
    const items = [
        ...day.filter((e) => !e.postponed).map((e) => ({
            kind: "class" as const, id: e.id, title: e.subject, alarm: e.alarm_enabled,
            done: doneClasses.includes(e.id), parts: [{ start: e.start_time, end: e.end_time }],
        })),
        ...tasks.filter((t) => (t.status === "pending" || t.status === "done") && partsOf(t).length > 0).map((t) => ({
            kind: "task" as const, id: t.id, title: t.title, alarm: t.alarm_enabled,
            done: t.status === "done", parts: partsOf(t),
        })),
    ];
    const startsAt = (start: string) => {
        const d = new Date(`${date}T${start.slice(0, 5)}:00`);
        if (start.slice(0, 5) < "04:00") d.setDate(d.getDate() + 1);
        return d.getTime();
    };

    return items.flatMap((item) => {
        const at = Math.max(...item.parts.map((p) => endsAt(date, p.start, p.end)));
        const askedByNext = items.some((other) => other !== item && other.alarm &&
            other.parts.some((p) => startsAt(p.start) >= at && startsAt(p.start) <= at + NEXT_GAP));
        return item.done || at <= now || askedByNext ? [] : [{ kind: item.kind, id: item.id, title: item.title, at }];
    });
}