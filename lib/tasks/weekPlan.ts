// Looks at the coming days for a skipped task. One AI call for the whole week.
import { addDays, dayOfWeekFromDate, todayStr } from "../utils/scheduling";
import type { Task } from "../core/types";
import { askAI, loadDay, planFor, type Prepared } from "./addTask";
import { buildBlocks, minutesOf } from "../planning/dayBlocks";
import type { DayOption } from "../planning/pickDay";

export type WeekOption = DayOption & { ctx: Prepared; plan: ReturnType<typeof planFor> };

export async function prepareWeek(userId: string, task: Task, days: number): Promise<WeekOption[]> {
    const dates = Array.from({ length: days }, (_, i) => addDays(todayStr(), i + 1));
    const loaded = await Promise.all(dates.map((date) => loadDay(userId, date, task)));

    // each subject name once, so a full week stays small
    const unique = new Map(loaded.flatMap((d) => d.day).map((e) => [e.subject, e]));
    const advice = await askAI(task.title, [...unique.values()]);
    const sameName = [...unique.values()].find((e) => e.id === advice?.sameSubjectId)?.subject;

    return loaded.map((d, i) => {
        // copy the advice for a subject name to that day's entry
        const blocks = d.day.flatMap((e) => {
            const a = advice?.blocks.find((x) => x.id === unique.get(e.subject)?.id);
            return a ? [{ ...a, id: e.id }] : [];
        });
        const ctx: Prepared = {
            title: task.title,
            date: dates[i],
            rows: d.rows,
            moving: task,
            minutes: minutesOf(task),
            aiWorked: advice !== null,
            sameSubjectId: d.day.find((e) => e.subject === sameName)?.id,
            blocks: buildBlocks(d.day, d.tasks, blocks),
            wake: d.wake,
            sleep: d.sleep,
        };
        return {
            date: dates[i],
            isSunday: dayOfWeekFromDate(dates[i]) === 0,
            taskMinutes: d.tasks
                .filter((t) => t.status === "pending" || t.status === "done")
                .reduce((sum, t) => sum + minutesOf(t), 0),
            // false = never postpone a subject or cut sleep for a skipped task
            plan: planFor(ctx, { mustDoToday: false }, []),
            kind: "",
            ctx,
        };
    }).map((o) => ({ ...o, kind: o.plan.kind }));
}