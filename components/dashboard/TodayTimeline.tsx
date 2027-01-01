// Today's subjects and tasks, with today's changes applied.
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { supabase } from "@/lib/core/supabaseClient";
import { applyDayChanges } from "@/lib/planning/dayPlan";
import { buildTimeline, type TimelineItem } from "@/lib/planning/timeline";
import { dayOfWeekFromDate, todayStr } from "@/lib/utils/scheduling";
import { format12h, toHHMM } from "@/lib/utils/time";
import type { Task, TimetableEvent } from "@/lib/core/types";

export default function TodayTimeline() {
    const [items, setItems] = useState<TimelineItem[] | null>(null);
    const [failed, setFailed] = useState(false);

    const load = useCallback(async () => {
        const date = todayStr();
        const [events, changes, tasks] = await Promise.all([
            supabase.from("timetable_events").select("*").eq("day_of_week", dayOfWeekFromDate(date)),
            supabase.from("day_changes").select("event_id, new_end").eq("change_date", date),
            supabase.from("tasks").select("*").eq("task_date", date),
        ]);
        if (events.error || changes.error || tasks.error) {
            setFailed(true);
            return;
        }
        const weekly = (events.data ?? []) as TimetableEvent[];
        const day = applyDayChanges(weekly, changes.data ?? []);
        setItems(buildTimeline(day, weekly, (tasks.data ?? []) as Task[], toHHMM(new Date())));
        setFailed(false);
    }, []);

    // reload every time the Dashboard is opened
    useFocusEffect(useCallback(() => { load().catch(() => setFailed(true)); }, [load]));

    return (
        <View style={styles.card}>
            <Text style={styles.label}>Today's schedule</Text>
            {failed && <Text style={styles.error}>Could not load. Check your internet.</Text>}
            {!failed && items === null && <Text style={styles.muted}>Loading…</Text>}
            {items?.length === 0 && <Text style={styles.muted}>Nothing scheduled today.</Text>}
            {items?.map((i) => (
                <View key={i.id} style={[styles.row, { borderLeftColor: i.color }, i.now && styles.rowNow]}>
                    <Text style={styles.time}>{format12h(i.start)}{"\n"}{format12h(i.end)}</Text>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.title, (i.note === "postponed" || i.note === "done") && styles.struck]}>{i.title}</Text>
                        {(i.note !== "" || i.now) && (
                            <Text style={styles.note}>{[i.now ? "now" : "", i.note].filter(Boolean).join(" · ")}</Text>
                        )}
                    </View>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    card: { backgroundColor: "#1E2230", borderRadius: 16, padding: 16, marginBottom: 16 },
    label: { color: "#8B8FA3", fontSize: 12, fontWeight: "600", marginBottom: 8 },
    muted: { color: "#5B5F73", fontSize: 13, fontStyle: "italic" },
    error: { color: "#E8735A", fontSize: 13, marginBottom: 8 },
    row: { flexDirection: "row", gap: 10, backgroundColor: "#181B26", padding: 10, borderRadius: 8, marginBottom: 6, borderLeftWidth: 3 },
    rowNow: { backgroundColor: "#2A2F42" },
    time: { color: "#8B8FA3", fontSize: 11, width: 62, fontVariant: ["tabular-nums"] },
    title: { color: "#EDEBE3", fontSize: 13 },
    struck: { textDecorationLine: "line-through", opacity: 0.5 },
    note: { color: "#F2A65A", fontSize: 11, marginTop: 2 },
});