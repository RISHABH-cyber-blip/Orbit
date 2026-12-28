export type ClassInput = { day_of_week: number; start_time: string; end_time: string; subject: string };

// "9:00" or "09:00:00" -> minutes. Anything else -> null.
function minutes(t: unknown): number | null {
    const m = /^(\d{1,2}):(\d{2})(:\d{2})?$/.exec(typeof t === "string" ? t.trim() : "");
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
    return Number(m[1]) * 60 + Number(m[2]);
}

const hhmm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

// Checks AI output. Keeps good classes, counts bad or clashing ones.
export function validateTimetable(raw: unknown, existing: ClassInput[] = []) {
    const list: any[] = Array.isArray(raw) ? raw.slice(0, 60) : [];
    const valid: ClassInput[] = [];
    let skipped = Array.isArray(raw) ? raw.length - list.length : 0;

    for (const e of list) {
        const day = e?.day_of_week;
        const start = minutes(e?.start_time);
        const end = minutes(e?.end_time);
        const subject = typeof e?.subject === "string" ? e.subject.trim().slice(0, 60) : "";

        const ok = Number.isInteger(day) && day >= 0 && day <= 6 &&
            start !== null && end !== null && end > start && subject !== "";
        const clash = ok && [...existing, ...valid].some((o) =>
            o.day_of_week === day && start! < minutes(o.end_time)! && end! > minutes(o.start_time)!);

        if (!ok || clash) skipped++;
        else valid.push({ day_of_week: day, start_time: hhmm(start!), end_time: hhmm(end!), subject });
    }
    return { valid, skipped };
}