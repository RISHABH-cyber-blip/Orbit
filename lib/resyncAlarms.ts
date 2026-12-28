import { supabase } from "./supabaseClient";
import { scheduleClassAlarm, scheduleTaskAlarm, cancelAllAlarms } from "./notifications";
import { todayStr } from "./scheduling";

export async function resyncAlarms() {
  // Read first. If offline, stop here and keep the old alarms.
  const { data: classes, error: e1 } = await supabase
    .from("timetable_events").select("*").eq("alarm_enabled", true);
  if (e1) throw e1;
  const { data: tasks, error: e2 } = await supabase
    .from("tasks").select("*")
    .eq("alarm_enabled", true).eq("status", "pending")
    .gte("task_date", todayStr()).not("start_time", "is", null);
  if (e2) throw e2;

  await cancelAllAlarms();

  for (const c of classes ?? []) {
    try {
      const id = await scheduleClassAlarm(c.day_of_week, c.start_time, c.subject);
      await supabase.from("timetable_events").update({ notif_id: id }).eq("id", c.id);
    } catch (e) {
      console.error("Class alarm failed:", c.subject, e);
    }
  }
  for (const t of tasks ?? []) {
    try {
      const id = await scheduleTaskAlarm(t.task_date, t.start_time, t.title);
      await supabase.from("tasks").update({ notif_id: id }).eq("id", t.id);
    } catch (e) {
      console.error("Task alarm failed:", t.title, e);
    }
  }
}