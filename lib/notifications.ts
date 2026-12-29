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

export async function scheduleClassAlarm(dayOfWeek: number, startTime: string, subject: string): Promise<string | null> {
  if (await areAlarmsPaused()) return null;
  const [hour, minute] = startTime.split(":").map(Number);
  const { uri } = await getAlarmSound();
  const alarm = await AlarmScheduler.scheduleAlarmAsync({
    hour, minute, title: subject, soundUri: uri,
    weekdays: [(dayOfWeek === 0 ? 7 : dayOfWeek) as any], // 1=Mon ... 7=Sun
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

export async function cancelAlarm(notifId: string | null) {
  if (!notifId) return;
  try { await AlarmScheduler.cancelAlarmAsync(notifId); } catch { }
}

export async function cancelAllAlarms() {
  for (const a of await AlarmScheduler.getScheduledAlarmsAsync()) await cancelAlarm(a.id);
}

export async function getScheduledAlarms(): Promise<any[]> {
  const list: any[] = await AlarmScheduler.getScheduledAlarmsAsync();
  return list.map((a) => ({ identifier: a.id, content: { body: a.title } }));
}