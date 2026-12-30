import AlarmScheduler from "react-native-alarm-scheduler";
import { getAlarmSound } from "./alarmSound";
import { Alert, Linking, PermissionsAndroid, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export async function requestNotificationPermission(): Promise<boolean> {
  // Android 13+ must ask, or no notification and no alarm screen
  if (Platform.OS === "android" && Number(Platform.Version) >= 33) {
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (res !== PermissionsAndroid.RESULTS.GRANTED) {
      Alert.alert("Notifications are off", "Without them you cannot see or stop the alarm.", [
        { text: "Cancel" },
        { text: "Open settings", onPress: () => Linking.openSettings() },
      ]);
      return false;
    }
  }
  const p = await AlarmScheduler.requestPermissionsAsync();
  if (!p.canScheduleExactAlarms) return false; // settings page is already open
  if (!p.canUseFullScreenIntent) await AlarmScheduler.openFullScreenIntentSettingsAsync();
  return true;
}

const PAUSED = "alarmsPaused";

export async function areAlarmsPaused() {
  return (await AsyncStorage.getItem(PAUSED)) === "yes";
}

export async function setAlarmsPaused(paused: boolean) {
  if (paused) await AsyncStorage.setItem(PAUSED, "yes");
  else await AsyncStorage.removeItem(PAUSED);
}

// firstRing: a later first ring (used to silence one day); it repeats weekly after that
export async function scheduleClassAlarm(dayOfWeek: number, startTime: string, subject: string, firstRing?: number): Promise<string | null> {
  if (await areAlarmsPaused()) return null;
  const [hour, minute] = startTime.split(":").map(Number);
  const { uri } = await getAlarmSound();
  const alarm = await AlarmScheduler.scheduleAlarmAsync({
    hour, minute, title: subject, soundUri: uri,
    weekdays: [(dayOfWeek === 0 ? 7 : dayOfWeek) as any], // 1=Mon ... 7=Sun
    ...(firstRing && { timestamp: firstRing }),
  });
  return alarm.id;
}

export async function scheduleTaskAlarm(taskDate: string, startTime: string, title: string): Promise<string | null> {
  if (await areAlarmsPaused()) return null;
  const [y, mo, d] = taskDate.split("-").map(Number);
  const [hour, minute] = startTime.split(":").map(Number);
  const timestamp = new Date(y, mo - 1, d, hour, minute).getTime();
  if (timestamp <= Date.now()) return null;
  const { uri } = await getAlarmSound();
  const alarm = await AlarmScheduler.scheduleAlarmAsync({ hour, minute, timestamp, title, soundUri: uri });
  return alarm.id;
}

// A split task has one alarm per part. Their ids are saved together, separated by commas.
export async function scheduleTaskAlarms(taskDate: string, parts: { start: string }[], title: string): Promise<string | null> {
  const ids: string[] = [];
  for (const p of parts) {
    const id = await scheduleTaskAlarm(taskDate, p.start, title);
    if (id) ids.push(id);
  }
  return ids.join(",") || null;
}

export async function cancelAlarm(notifId: string | null) {
  if (!notifId) return;
  for (const id of notifId.split(",")) {
    try { await AlarmScheduler.cancelAlarmAsync(id); } catch { }
  }
}

export async function cancelAllAlarms() {
  for (const a of await AlarmScheduler.getScheduledAlarmsAsync()) await cancelAlarm(a.id);
}

export async function getScheduledAlarms(): Promise<any[]> {
  const list: any[] = await AlarmScheduler.getScheduledAlarmsAsync();
  return list.map((a) => ({ identifier: a.id, content: { body: a.title } }));
}