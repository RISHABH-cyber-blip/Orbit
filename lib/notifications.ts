import notifee, {
  AlarmType, AndroidCategory, AndroidImportance, AndroidNotificationSetting,
  RepeatFrequency, TriggerType,
} from "react-native-notify-kit";

const CHANNEL_ID = "orbit-ring";

export async function requestNotificationPermission(): Promise<boolean> {
  await notifee.createChannel({
    id: CHANNEL_ID, name: "Orbit alarms", importance: AndroidImportance.HIGH,
    sound: "default", vibration: true, vibrationPattern: [300, 500],
  });
  await notifee.requestPermission();
  const settings = await notifee.getNotificationSettings();
  if (settings.android.alarm !== AndroidNotificationSetting.ENABLED) {
    await notifee.openAlarmPermissionSettings();
  }
  return true;
}

export function ring(title: string, body: string) {
  return {
    title, body,
    android: {
      channelId: CHANNEL_ID,
      category: AndroidCategory.ALARM,
      loopSound: true, // repeats until stopped
      ongoing: true,
      autoCancel: false,
      pressAction: { id: "default" },
      fullScreenAction: { id: "default" },
      actions: [
        { title: "Snooze 5 min", pressAction: { id: "snooze" } },
        { title: "Stop", pressAction: { id: "stop" } },
      ],
    },
  };
}

export function at(timestamp: number, weekly = false) {
  return {
    type: TriggerType.TIMESTAMP as const,
    timestamp,
    ...(weekly ? { repeatFrequency: RepeatFrequency.WEEKLY } : {}),
    alarmManager: { type: AlarmType.SET_ALARM_CLOCK },
  };
}

export async function scheduleClassAlarm(dayOfWeek: number, startTime: string, subject: string): Promise<string> {
  const [h, m] = startTime.split(":").map(Number);
  const next = new Date();
  next.setHours(h, m, 0, 0);
  next.setDate(next.getDate() + ((dayOfWeek - next.getDay() + 7) % 7));
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 7);
  return notifee.createTriggerNotification(ring("Class starting", subject), at(next.getTime(), true));
}

export async function scheduleTaskAlarm(taskDate: string, startTime: string, title: string): Promise<string | null> {
  const [y, mo, d] = taskDate.split("-").map(Number);
  const [h, m] = startTime.split(":").map(Number);
  const time = new Date(y, mo - 1, d, h, m).getTime();
  if (time <= Date.now()) return null;
  return notifee.createTriggerNotification(ring("Task time", title), at(time));
}

export async function cancelAlarm(notifId: string | null) {
  if (!notifId) return;
  await notifee.cancelNotification(notifId);
  await notifee.cancelNotification(`snooze-${notifId}`);
}

// Keeps snoozed alarms and an alarm that is ringing now
export async function cancelAllAlarms() {
  const ids = (await notifee.getTriggerNotificationIds()).filter((id) => !id.startsWith("snooze-"));
  if (ids.length) await notifee.cancelTriggerNotifications(ids);
}

export async function getScheduledAlarms(): Promise<any[]> {
  const list = await notifee.getTriggerNotifications();
  return list.map((t) => ({ identifier: t.notification.id, content: { body: t.notification.body } }));
}