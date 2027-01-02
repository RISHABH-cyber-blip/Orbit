// Reads one date for the day check, and saves a tick.
import { supabase } from "../core/supabaseClient";
import { buildReview, type CheckItem } from "../planning/review";
import { loadDay } from "./addTask";

export async function loadReview(userId: string, date: string): Promise<CheckItem[]> {
    const [{ day, tasks }, log] = await Promise.all([
        loadDay(userId, date),
        supabase.from("class_log").select("event_id").eq("log_date", date),
    ]);
    if (log.error) throw log.error;
    return buildReview(date, day, tasks, (log.data ?? []).map((r) => r.event_id as string), Date.now());
}

export async function setDone(item: Pick<CheckItem, "kind" | "id">, date: string, done: boolean) {
    const { error } = item.kind === "task"
        ? await supabase.from("tasks").update({ status: done ? "done" : "pending" }).eq("id", item.id)
        : done
            ? await supabase.from("class_log").upsert(
                { log_date: date, event_id: item.id },
                { onConflict: "user_id,log_date,event_id", ignoreDuplicates: true },
            )
            : await supabase.from("class_log").delete().eq("log_date", date).eq("event_id", item.id);
    if (error) throw error;
}