import AlarmScheduler from "react-native-alarm-scheduler";
import { getAlarmSound } from "./alarmSound";

export async function requestNotificationPermission(): Promise<boolean> {
  const p = await AlarmScheduler.requestPermissionsAsync();
  if (!p.canScheduleExactAlarms) await AlarmScheduler.openAlarmSettingsAsync();
  return p.canScheduleExactAlarms;
}

export async function scheduleClassAlarm(dayOfWeek: number, startTime: string, subject: string): Promise<string> {
  const [hour, minute] = startTime.split(":").map(Number);
  const { uri } = await getAlarmSound();
  const alarm = await AlarmScheduler.scheduleAlarmAsync({
    hour, minute, title: subject, soundUri: uri,
    weekdays: [(dayOfWeek === 0 ? 7 : dayOfWeek) as any], // 1=Mon ... 7=Sun
  });
  return alarm.id;
}

export async function scheduleTaskAlarm(taskDate: string, startTime: string, title: string): Promise<string | null> {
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