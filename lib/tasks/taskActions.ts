// Done, Shift, Later, Reject and Delete. (Skip and Restore use addTaskFlow.)
import { supabase } from "../core/supabaseClient";
import { cancelAlarm, scheduleTaskAlarms } from "../alarms/notifications";
import { resyncAlarms } from "../alarms/resyncAlarms";
import { todayStr } from "../utils/scheduling";
import { toHHMM } from "../utils/time";
import type { Task } from "../core/types";
import { loadDay } from "./addTask";
import { buildBlocks, minutesOf } from "../planning/dayBlocks";
import { findShift } from "../planning/planner";

async function update(id: string, values: Record<string, unknown>) {
    const { error } = await supabase.from("tasks").update(values).eq("id", id);
    if (error) throw error;
}

// gives a shortened or postponed subject its time and alarm back
const restoreAlarms = () => resyncAlarms().catch(console.error);

export async function markDone(t: Task) {
    await update(t.id, { status: "done" });
    await cancelAlarm(t.notif_id);
}

// the database removes the task's day changes by itself for Later and Reject
export async function dropTask(t: Task, status: "later" | "rejected") {
    await update(t.id, { status, notif_id: null });
    await cancelAlarm(t.notif_id);
    await restoreAlarms();
}

export async function removeTask(t: Task) {
    const { error } = await supabase.from("tasks").delete().eq("id", t.id);
    if (error) throw error;
    await cancelAlarm(t.notif_id);
    await restoreAlarms();
}

// returns the new start time, or null when there is no free time left today
export async function shiftTask(userId: string, t: Task): Promise<string | null> {
    const { day, tasks, wake, sleep } = await loadDay(userId, todayStr(), t);
    const lastEnd = t.parts?.[t.parts.length - 1]?.end ?? t.end_time;
    const now = toHHMM(new Date(Date.now() + 120000));
    const slot = findShift({
        blocks: buildBlocks(day, tasks),
        minutes: minutesOf(t), now, taskEnd: lastEnd ?? now, wake, sleep,
    });
    if (!slot) return null;

    await update(t.id, { start_time: slot.start, end_time: slot.end, parts: null });
    // same date, so the database keeps the old cuts: remove them here
    const { error } = await supabase.from("day_changes").delete().eq("task_id", t.id);
    if (error) throw error;
    await cancelAlarm(t.notif_id);
    const notifId = t.alarm_enabled ? await scheduleTaskAlarms(todayStr(), [slot], t.title) : null;
    await update(t.id, { notif_id: notifId });
    await restoreAlarms();
    return slot.start;
}

export async function countSkip(t: Task) {
    await update(t.id, { skip_count: (t.skip_count ?? 0) + 1 });
}