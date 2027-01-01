import { supabase } from "../core/supabaseClient";
import { scheduleClassAlarm, scheduleTaskAlarms, cancelAllAlarms } from "./notifications";
import { ringAfterPostpone } from "../planning/dayBlocks";
import { todayStr } from "../utils/scheduling";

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
  const { data: postponed, error: e3 } = await supabase
    .from("day_changes").select("event_id, change_date")
    .is("new_end", null).gte("change_date", todayStr()).order("change_date");
  if (e3) throw e3;

  await cancelAllAlarms();

  for (const c of classes ?? []) {
    try {
      // stay silent on a postponed date, even after the app is opened again
      const firstRing = (postponed ?? [])
        .filter((p) => p.event_id === c.id)
        .map((p) => ringAfterPostpone(p.change_date, c.start_time))
        .find(Boolean);
      const id = await scheduleClassAlarm(c.day_of_week, c.start_time, c.subject, firstRing);
      await supabase.from("timetable_events").update({ notif_id: id }).eq("id", c.id);
    } catch (e) {
      console.error("Class alarm failed:", c.subject, e);
    }
  }
  for (const t of tasks ?? []) {
    try {
      const id = await scheduleTaskAlarms(t.task_date, t.parts ?? [{ start: t.start_time }], t.title);
      await supabase.from("tasks").update({ notif_id: id }).eq("id", t.id);
    } catch (e) {
      console.error("Task alarm failed:", t.title, e);
    }
  }
}