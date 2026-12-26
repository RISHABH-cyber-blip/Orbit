import { Platform } from "react-native";
import Constants from "expo-constants";

// expo-notifications throws in Expo Go on Android, so we only load it outside Expo Go
const isExpoGo = Constants.appOwnership === "expo";
const shouldSkipNotifications = isExpoGo && Platform.OS === "android";

const CHANNEL_ID = "orbit-alarms-v2";

let Notifications: any = null;

if (!shouldSkipNotifications) {
  Notifications = require("expo-notifications");

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (shouldSkipNotifications) {
    console.warn("Notifications are disabled in Expo Go on Android. Use a development build.");
    return false;
  }
  // Create the channel first: Android 13+ needs it before asking permission
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Orbit alarms",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      showBadge: true,
      enableVibrate: true,
    });
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== "granted") {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  return status === "granted";
}

// Weekly repeating reminder for a class
export async function scheduleClassAlarm(
  dayOfWeek: number, // 0=Sunday ... 6=Saturday
  startTime: string, // "HH:MM"
  subject: string
): Promise<string> {
  if (shouldSkipNotifications) return "disabled-in-expo-go";
  const [hour, minute] = startTime.split(":").map(Number);

  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Class starting",
      body: subject,
      data: { kind: "class", subject },
      ...Platform.select({ ios: { sound: true } }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: dayOfWeek + 1, // Expo uses 1=Sunday ... 7=Saturday
      hour,
      minute,
      channelId: CHANNEL_ID,
    },
  });
}

// One-time reminder for a task
export async function scheduleTaskAlarm(
  taskDate: string, // "YYYY-MM-DD"
  startTime: string, // "HH:MM"
  title: string
): Promise<string | null> {
  if (shouldSkipNotifications) return null;
  const [hour, minute] = startTime.split(":").map(Number);
  const [year, month, day] = taskDate.split("-").map(Number);
  const fireDate = new Date(year, month - 1, day, hour, minute, 0);

  if (fireDate.getTime() <= Date.now()) return null; // don't schedule in the past

  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Task time",
      body: title,
      data: { kind: "task", title },
      ...Platform.select({ ios: { sound: true } }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireDate,
      channelId: CHANNEL_ID,
    },
  });
}

export async function cancelAlarm(notifId: string | null) {
  if (!notifId || shouldSkipNotifications) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notifId);
  } catch {
    // already fired or cancelled
  }
}

export async function cancelAllAlarms() {
  if (shouldSkipNotifications) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function getScheduledAlarms(): Promise<any[]> {
  if (shouldSkipNotifications) return [];
  return Notifications.getAllScheduledNotificationsAsync();
}