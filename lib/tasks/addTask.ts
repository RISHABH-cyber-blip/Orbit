// Reads one date, asks AI for advice, and saves the plan the user accepted.
import { supabase } from "../core/supabaseClient";
import { cancelAlarm, scheduleClassAlarm, scheduleTaskAlarms } from "../alarms/notifications";
import { addDays, dayOfWeekFromDate, todayStr } from "../utils/scheduling";
import { toHHMM } from "../utils/time";
import type { TimetableEvent, Task } from "../core/types";
import { applyDayChanges } from "../planning/dayPlan";
import { buildBlocks, ringAfterPostpone, type BlockAdvice } from "../planning/dayBlocks";
import { planTask, type Plan } from "../planning/planner";

const DEFAULT_MINUTES = 30;

export type Answers = { mustDoToday?: boolean; allowSleep?: boolean };

// `moving` is a task being placed again: its own slot and cuts are ignored
export async function loadDay(userId: string, date: string, moving?: Task) {
    const [events, changes, tasks, profile] = await Promise.all([
        supabase.from("timetable_events").select("*").eq("day_of_week", dayOfWeekFromDate(date)),
        supabase.from("day_changes").select("event_id, new_end, task_id").eq("change_date", date),
        supabase.from("tasks").select("*").eq("task_date", date),
        supabase.from("profiles").select("wake_time, sleep_time").eq("id", userId).maybeSingle(),
    ]);
    // a failed read must stop here: an empty list would look like free time
    const failed = events.error || changes.error || tasks.error || profile.error;
    if (failed) throw failed;

    const rows = (events.data ?? []) as TimetableEvent[];
    return {
        rows,
        day: applyDayChanges(rows, (changes.data ?? []).filter((c) => c.task_id !== moving?.id)),
        tasks: ((tasks.data ?? []) as Task[]).filter((t) => t.id !== moving?.id),
        wake: (profile.data?.wake_time as string) ?? "07:00",
        sleep: (profile.data?.sleep_time as string) ?? "23:00",
    };
}

// returns null when AI cannot be reached
export async function askAI(title: string, events: { id: string; subject: string; start_time: string; end_time: string }[]) {
    const subjects = events.slice(0, 40)
        .map((e) => ({ id: e.id, title: e.subject.slice(0, 100), start: e.start_time, end: e.end_time }));
    try {
        const res = await supabase.functions.invoke("plan-task", { body: { title: title.slice(0, 200), subjects } });
        if (!res.error) return res.data as { minutes: number | null; sameSubjectId: string | null; blocks: BlockAdvice[] };
    } catch (e) {
        console.error("plan-task failed", e);
    }
    return null;
}

export async function prepareTask(userId: string, title: string, date: string, typedMinutes?: number, moving?: Task) {
    const { rows, day, tasks, wake, sleep } = await loadDay(userId, date, moving);

    const advice = await askAI(title, day.filter((e) => !e.postponed));

    return {
        title,
        date,
        rows,
        moving,
        minutes: typedMinutes ?? advice?.minutes ?? DEFAULT_MINUTES,
        aiWorked: advice !== null,
        sameSubjectId: advice?.sameSubjectId ?? undefined,
        // without advice every subject stays locked
        blocks: buildBlocks(day, tasks, advice?.blocks),
        wake,
        sleep,
    };
}

export type Prepared = Awaited<ReturnType<typeof prepareTask>>;

// `keep` = subjects the user does not want to change
export function planFor(ctx: Prepared, answers: Answers, keep: string[]): Plan {
    return planTask({
        blocks: ctx.blocks.map((b) => (keep.includes(b.id) ? { ...b, locked: true } : b)),
        minutes: ctx.minutes,
        // 2 minutes ahead, so the alarm is not already in the past
        now: ctx.date === todayStr() ? toHHMM(new Date(Date.now() + 120000)) : null,
        wake: ctx.wake,
        sleep: ctx.sleep,
        sameSubjectId: ctx.sameSubjectId && !keep.includes(ctx.sameSubjectId) ? ctx.sameSubjectId : undefined,
        ...answers,
    });
}

export async function saveLater(userId: string, title: string, minutes: number, moving?: Task) {
    const values = { status: "later", duration_minutes: minutes, notif_id: null };
    const { error } = moving
        ? await supabase.from("tasks").update(values).eq("id", moving.id)
        : await supabase.from("tasks").insert({
            ...values, user_id: userId, title, task_date: todayStr(), original_date: todayStr(), alarm_enabled: true,
        });
    if (error) throw error;
    if (moving) await cancelAlarm(moving.notif_id);
}

export async function saveTask(userId: string, ctx: Prepared, plan: Extract<Plan, { parts: unknown }>) {
    const old = ctx.moving;
    const values = {
        task_date: ctx.date,
        start_time: plan.parts[0].start,
        end_time: plan.parts[0].end,
        parts: plan.parts.length > 1 ? plan.parts : null,
        duration_minutes: ctx.minutes,
        status: "pending",
    };
    const query = old
        ? supabase.from("tasks").update(values).eq("id", old.id)
        : supabase.from("tasks").insert({ ...values, user_id: userId, title: ctx.title, original_date: ctx.date, alarm_enabled: true });
    const { data: task, error } = await query.select("id").single();
    if (error) throw error;

    if (plan.changes.length) {
        const { error: changeError } = await supabase.from("day_changes").insert(
            plan.changes.map((c) => ({ change_date: ctx.date, event_id: c.id, task_id: task.id, new_end: c.newEnd })),
        );
        if (changeError) {
            // no half-saved task: remove a new one, park an old one
            if (old) await supabase.from("tasks").update({ status: "later" }).eq("id", task.id);
            else await supabase.from("tasks").delete().eq("id", task.id);
            throw changeError;
        }
    }

    // The task is saved now. An alarm problem must not look like a failed save.
    try {
        for (const c of plan.changes.filter((x) => x.newEnd === null)) {
            const event = ctx.rows.find((e) => e.id === c.id);
            const firstRing = event && ringAfterPostpone(ctx.date, event.start_time);
            if (!event?.alarm_enabled || !firstRing) continue;
            await cancelAlarm(event.notif_id);
            const id = await scheduleClassAlarm(event.day_of_week, event.start_time, event.subject, firstRing);
            await supabase.from("timetable_events").update({ notif_id: id }).eq("id", event.id);
        }
        const wanted = old?.alarm_enabled ?? true;
        await cancelAlarm(old?.notif_id ?? null);
        const notifId = wanted ? await scheduleTaskAlarms(ctx.date, plan.parts, ctx.title) : null;
        await supabase.from("tasks").update({ notif_id: notifId }).eq("id", task.id);
        return { alarmSet: !wanted || notifId !== null };
    } catch (e) {
        console.error("Alarm failed", e);
        return { alarmSet: false };
    }
}

export const tomorrowStr = () => addDays(todayStr(), 1);