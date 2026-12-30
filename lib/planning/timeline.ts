// Builds today's list for the dashboard. Pure code.
export interface TimelineItem {
    id: string;
    start: string;
    end: string;
    title: string;
    color: string;
    note: string; // "", "task", "done", "shorter" or "postponed"
    now: boolean;
}

interface Event { id: string; subject: string; start_time: string; end_time: string; color: string }
interface DayEvent extends Event { postponed: boolean } // from applyDayChanges
interface Task {
    id: string;
    title: string;
    start_time: string | null;
    end_time: string | null;
    status: string;
    parts?: { start: string; end: string }[] | null;
}

const hm = (t: string) => t.slice(0, 5);
// the first hours after midnight are the end of the day, not its start
const order = (t: string) => (t < "04:00" ? "1" : "0") + t;

export function buildTimeline(day: DayEvent[], weekly: Event[], tasks: Task[], now: string): TimelineItem[] {
    const running = (start: string, end: string) =>
        end > start ? now >= start && now < end : now >= start || now < end;

    const classes = day.map((e) => {
        const start = hm(e.start_time);
        const end = hm(e.end_time);
        const usual = weekly.find((w) => w.id === e.id);
        const note = e.postponed ? "postponed" : usual && hm(usual.end_time) !== end ? "shorter" : "";
        return { id: e.id, start, end, title: e.subject, color: e.color, note, now: !e.postponed && running(start, end) };
    });

    const own = tasks
        .filter((t) => (t.status === "pending" || t.status === "done") && t.start_time && t.end_time)
        .flatMap((t) =>
            (t.parts ?? [{ start: t.start_time!, end: t.end_time! }]).map((p, i) => {
                const start = hm(p.start);
                const end = hm(p.end);
                const done = t.status === "done";
                return { id: `${t.id}:${i}`, start, end, title: t.title, color: "#F2A65A", note: done ? "done" : "task", now: !done && running(start, end) };
            }),
        );

    return [...classes, ...own].sort((a, b) => order(a.start).localeCompare(order(b.start)));
}