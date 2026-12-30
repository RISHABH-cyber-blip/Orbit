// Puts one date's changes on top of the weekly timetable. The input is not edited.
export interface DayChange {
    event_id: string;
    new_end: string | null; // null = postponed
}

export function applyDayChanges<T extends { id: string; end_time: string }>(events: T[], changes: DayChange[]) {
    return events.map((event) => {
        const mine = changes.filter((c) => c.event_id === event.id);
        const postponed = mine.some((c) => c.new_end === null);
        // two tasks may shorten one subject: the latest cut is the earliest end.
        // Compared as minutes after the old end, so blocks over midnight work.
        let end = event.end_time;
        for (const c of mine) {
            if (c.new_end !== null && cutBy(event.end_time, c.new_end) > cutBy(event.end_time, end)) end = c.new_end;
        }
        return { ...event, end_time: end, postponed };
    });
}

function cutBy(oldEnd: string, newEnd: string) {
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    return (mins(oldEnd) - mins(newEnd) + 1440) % 1440;
}