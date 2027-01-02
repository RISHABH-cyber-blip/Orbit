import { useCallback, useEffect, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { isOver, partsOf } from "@/lib/planning/review";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Switch, Alert } from "react-native";
import { supabase } from "@/lib/core/supabaseClient";
import { todayStr } from "@/lib/utils/scheduling";
import { scheduleTaskAlarms, cancelAlarm, getScheduledAlarms } from "@/lib/alarms/notifications";
import { syncChecks } from "@/lib/alarms/checkAlerts";
import { saveAnswers } from "@/lib/alarms/questions";
import { minutesOf } from "@/lib/planning/dayBlocks";
import { dropTask, markDone, removeTask, shiftTask } from "@/lib/tasks/taskActions";
import { addTaskFlow, ask } from "@/flows/addTaskFlow";
import { skipFlow } from "@/flows/skipFlow";
import type { Task } from "@/lib/core/types";
import { formatParts } from "@/lib/utils/time";

type Tab = "today" | "upcoming" | "pending" | "later";

// "2026-12-31" -> "Thu, 31 Dec"
const dayLabel = (date: string) =>
  new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

export default function Tasks() {
  const [tab, setTab] = useState<Tab>("today");
  const [todayTasks, setTodayTasks] = useState<Task[]>([]);
  const [upcomingTasks, setUpcomingTasks] = useState<Task[]>([]);
  const [pendingTasks, setPendingTasks] = useState<Task[]>([]);
  const [laterTasks, setLaterTasks] = useState<Task[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newMinutes, setNewMinutes] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  useFocusEffect(useCallback(() => { loadAll(); }, []));

  async function debugCheckAlarms() {
    const scheduled = await getScheduledAlarms();
    Alert.alert(
      "Scheduled alarms",
      `${scheduled.length} pending:\n` + scheduled.map((s) => s.content?.body || s.identifier).join("\n")
    );
  }

  async function loadAll() {
    await saveAnswers().catch(console.error);
    const tasks = () => supabase.from("tasks").select("*");
    const [today, upcoming, pending, later] = await Promise.all([
      tasks().eq("task_date", todayStr()).neq("status", "later").order("start_time"),
      tasks().eq("status", "pending").gt("task_date", todayStr()).order("task_date").order("start_time"),
      tasks().eq("status", "pending").lt("task_date", todayStr()).order("task_date"),
      tasks().eq("status", "later").order("original_date", { ascending: false }),
    ]);
    setTodayTasks((today.data as Task[]) || []);
    setUpcomingTasks((upcoming.data as Task[]) || []);
    setPendingTasks((pending.data as Task[]) || []);
    setLaterTasks((later.data as Task[]) || []);
  }

  // one action at a time, errors are shown, the list is reloaded
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (err: any) {
      Alert.alert("That did not work", err?.message || String(err));
    } finally {
      setBusy(false);
      await loadAll();
      if (userId) syncChecks(userId).catch(console.error);
    }
  }

  function addTask() {
    if (!newTitle.trim() || !userId) return;
    const typed = newMinutes.trim() ? Number(newMinutes) : undefined;
    if (typed !== undefined && (!Number.isInteger(typed) || typed < 1 || typed > 1440)) {
      Alert.alert("Check the minutes", "Type a whole number, or leave it empty.");
      return;
    }
    run(async () => {
      if (await addTaskFlow(userId, newTitle.trim(), typed)) {
        setNewTitle("");
        setNewMinutes("");
      }
    });
  }

  function shift(t: Task) {
    if (!userId) return;
    run(async () => {
      const start = await shiftTask(userId, t);
      if (!start) Alert.alert("No free time left today", "Use Skip to move it to another day, or Later.");
    });
  }

  function skip(t: Task) {
    if (!userId) return;
    run(async () => {
      if ((t.skip_count ?? 0) >= 3) {
        const a = await ask("Skipped many times", `"${t.title}" was skipped ${t.skip_count} times.`,
          [["Reject", "rejected"], ["Later", "later"], ["Skip again", "skip"]]);
        if (a === null) return;
        if (a !== "skip") return dropTask(t, a);
      }
      await skipFlow(userId, t);
    });
  }

  // "Retry today" and "Restore": place the task again today
  function retry(t: Task) {
    if (!userId) return;
    run(() => addTaskFlow(userId, t.title, minutesOf(t), { task: t, date: todayStr() }));
  }

  function confirmDelete(t: Task) {
    Alert.alert("Delete this task?", t.title, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => run(() => removeTask(t)) },
    ]);
  }

  function toggleAlarm(t: Task) {
    run(async () => {
      await cancelAlarm(t.notif_id);
      const on = !t.alarm_enabled;
      const notifId = on && t.start_time
        ? await scheduleTaskAlarms(t.task_date, t.parts ?? [{ start: t.start_time }], t.title)
        : null;
      const { error } = await supabase.from("tasks").update({ alarm_enabled: on, notif_id: notifId }).eq("id", t.id);
      if (error) throw error;
    });
  }

  // today's unfinished tasks whose time is over are already pending
  const open = todayTasks.filter((t) => t.status === "pending");
  const missedToday = open.filter((t) => isOver(t.task_date, partsOf(t), Date.now()));
  const activeTodayTasks = open.filter((t) => !missedToday.includes(t));
  const allPending = [...pendingTasks, ...missedToday];
  const completedToday = todayTasks.filter((t) => t.status === "done" || t.status === "rejected");
  const list = { today: activeTodayTasks, upcoming: upcomingTasks, pending: allPending, later: laterTasks }[tab];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
      <View style={styles.tabRow}>
        {(["today", "upcoming", "pending", "later"] as Tab[]).map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => setTab(t)}
            style={[styles.tabChip, tab === t && styles.tabChipActive]}
          >
            <Text style={[styles.tabChipText, tab === t && styles.tabChipTextActive]}>
              {t}{t === "pending" && allPending.length > 0 ? ` (${allPending.length})` : ""}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "today" && (
        <View style={[styles.card, { flexDirection: "row", gap: 8 }]}>
          <TextInput
            value={newTitle}
            onChangeText={setNewTitle}
            onSubmitEditing={addTask}
            placeholder="Add a task…"
            placeholderTextColor="#8B8FA3"
            style={[styles.input, { flex: 1, marginBottom: 0 }]}
          />
          <TextInput
            value={newMinutes}
            onChangeText={setNewMinutes}
            placeholder="min"
            placeholderTextColor="#8B8FA3"
            keyboardType="number-pad"
            maxLength={4}
            style={[styles.input, { width: 56, marginBottom: 0 }]}
          />
          <TouchableOpacity onPress={addTask} disabled={busy} style={[styles.addBtn, busy && { opacity: 0.5 }]}>
            <Text style={styles.addBtnText}>{busy ? "…" : "Add"}</Text>
          </TouchableOpacity>
        </View>
      )}

      {tab === "pending" && (
        <TouchableOpacity onPress={() => router.push("/review")} style={styles.actionBtn}>
          <Text style={styles.actionBtnText}>Day check: tick classes and tasks</Text>
        </TouchableOpacity>
      )}

      {list.length === 0 && (
        <Text style={styles.emptyText}>
          {tab === "today" && "Nothing scheduled yet."}
          {tab === "upcoming" && "Nothing planned for later days."}
          {tab === "pending" && "Nothing overdue. Clean slate."}
          {tab === "later" && "No parked tasks."}
        </Text>
      )}

      {list.map((t) => (
        <View key={t.id} style={styles.taskCard}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {(tab === "today" || tab === "pending") && (
              <TouchableOpacity
                onPress={() => run(() => markDone(t))}
                style={[styles.checkbox, t.status === "done" && styles.checkboxDone]}
              >
                {t.status === "done" && <Text style={{ color: "#14171F", fontSize: 11 }}>✓</Text>}
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.taskTitle, t.status === "done" && styles.taskTitleDone]}>{t.title}</Text>
              {t.start_time && (
                <Text style={styles.taskTime}>
                  {formatParts(t.parts ?? [{ start: t.start_time, end: t.end_time! }])}
                </Text>
              )}
              {tab === "upcoming" && <Text style={styles.parkedText}>planned for {dayLabel(t.task_date)}</Text>}
              {tab === "pending" && <Text style={styles.overdueText}>missed on {dayLabel(t.task_date)}</Text>}
              {tab === "later" && <Text style={styles.parkedText}>parked since {t.original_date}</Text>}
            </View>
            {tab !== "later" && t.start_time && (
              <Switch
                value={t.alarm_enabled}
                onValueChange={() => toggleAlarm(t)}
                trackColor={{ true: "#6FCF97", false: "#2A2F42" }}
              />
            )}
          </View>
          <View style={styles.actionRow}>
            {tab === "today" && t.status === "pending" && (
              <>
                <TouchableOpacity onPress={() => shift(t)} style={styles.actionBtn}>
                  <Text style={styles.actionBtnText}>Shift</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => skip(t)} style={styles.actionBtn}>
                  <Text style={styles.actionBtnText}>Skip</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => run(() => dropTask(t, "later"))} style={styles.actionBtn}>
                  <Text style={styles.actionBtnText}>Later</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => run(() => dropTask(t, "rejected"))} style={styles.actionBtn}>
                  <Text style={[styles.actionBtnText, { color: "#E8735A" }]}>Reject</Text>
                </TouchableOpacity>
              </>
            )}
            {tab === "upcoming" && (
              <TouchableOpacity onPress={() => run(() => dropTask(t, "later"))} style={styles.actionBtn}>
                <Text style={styles.actionBtnText}>Later</Text>
              </TouchableOpacity>
            )}
            {tab === "pending" && (
              <>
                <TouchableOpacity onPress={() => retry(t)} style={styles.actionBtn}>
                  <Text style={styles.actionBtnText}>Retry today</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => run(() => dropTask(t, "later"))} style={styles.actionBtn}>
                  <Text style={styles.actionBtnText}>Later</Text>
                </TouchableOpacity>
              </>
            )}
            {tab === "later" && (
              <TouchableOpacity onPress={() => retry(t)} style={styles.restoreBtn}>
                <Text style={styles.restoreBtnText}>Restore</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => confirmDelete(t)}>
              <Text style={styles.deleteX}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      {tab === "today" && completedToday.length > 0 && (
        <View style={{ marginTop: 16 }}>
          <Text style={styles.emptyText}>Completed today ({completedToday.length})</Text>
          {completedToday.map((t) => (
            <View key={t.id} style={[styles.taskCard, { opacity: 0.5 }]}>
              <Text style={[styles.taskTitle, { textDecorationLine: "line-through" }]}>
                {t.title} {t.status === "rejected" ? "(✕ rejected)" : ""}
              </Text>
            </View>
          ))}
        </View>
      )}

      <TouchableOpacity onPress={debugCheckAlarms} style={{ marginTop: 12, marginBottom: 12 }}>
        <Text style={{ color: "#8B8FA3", fontSize: 11 }}>Debug: check scheduled alarms</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#14171F" },
  tabRow: { flexDirection: "row", gap: 6, marginBottom: 16 },
  tabChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: "#1E2230" },
  tabChipActive: { backgroundColor: "#F2A65A" },
  tabChipText: { color: "#8B8FA3", fontSize: 12, textTransform: "capitalize" },
  tabChipTextActive: { color: "#14171F", fontWeight: "700" },
  card: { backgroundColor: "#1E2230", borderRadius: 16, padding: 12, marginBottom: 16 },
  input: {
    backgroundColor: "#181B26",
    borderColor: "#2A2F42",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    color: "#EDEBE3",
    fontSize: 13,
  },
  addBtn: { backgroundColor: "#F2A65A", borderRadius: 10, paddingHorizontal: 16, justifyContent: "center" },
  addBtnText: { color: "#14171F", fontWeight: "700", fontSize: 13 },
  emptyText: { color: "#5B5F73", fontSize: 13, fontStyle: "italic", marginBottom: 8 },
  taskCard: { backgroundColor: "#181B26", borderRadius: 12, padding: 12, marginBottom: 8 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#4A4F66",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxDone: { backgroundColor: "#6FCF97", borderColor: "#6FCF97" },
  taskTitle: { color: "#EDEBE3", fontSize: 14 },
  taskTitleDone: { textDecorationLine: "line-through", opacity: 0.5 },
  taskTime: { color: "#8B8FA3", fontSize: 11, marginTop: 2 },
  overdueText: { color: "#E8735A", fontSize: 11, marginTop: 2 },
  parkedText: { color: "#8B8FA3", fontSize: 11, marginTop: 2 },
  actionRow: { flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap", alignItems: "center" },
  actionBtn: {
    backgroundColor: "#14171F",
    borderColor: "#2A2F42",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  actionBtnText: { color: "#EDEBE3", fontSize: 11 },
  restoreBtn: { backgroundColor: "#6FCF97", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  restoreBtnText: { color: "#14171F", fontWeight: "700", fontSize: 11 },
  deleteX: { color: "#8B8FA3", fontSize: 13, marginLeft: "auto", paddingHorizontal: 4 },
});
