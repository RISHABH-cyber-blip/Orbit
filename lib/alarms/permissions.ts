import { Linking, PermissionsAndroid, Platform } from "react-native";
import * as IntentLauncher from "expo-intent-launcher";
import AlarmScheduler from "react-native-alarm-scheduler";

const PACKAGE = "com.orbit.student";

function openPage(action: string) {
    return IntentLauncher.startActivityAsync(action, { data: `package:${PACKAGE}` });
}

export function openAppInfo() {
    return openPage("android.settings.APPLICATION_DETAILS_SETTINGS");
}

export async function getPermissionSteps() {
    if (Platform.OS !== "android") return [];
    const p: any = await AlarmScheduler.getPermissionsAsync();
    return [
        {
            title: "Notifications",
            why: "To see and stop your alarm",
            done: p.canPostNotifications === true,
            open: async () => {
                if (Number(Platform.Version) >= 33) {
                    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
                    if (r === PermissionsAndroid.RESULTS.GRANTED) return;
                }
                await Linking.openSettings();
            },
        },
        {
            title: "Alarms and reminders",
            why: "To ring at the exact time",
            done: p.canScheduleExactAlarms === true,
            open: async () => { await AlarmScheduler.openAlarmSettingsAsync(); },
        },
        {
            title: "Full screen notifications",
            why: "To show the alarm on the lock screen",
            done: p.canUseFullScreenIntent === true,
            open: async () => { await AlarmScheduler.openFullScreenIntentSettingsAsync(); },
        },
        {
            title: "Display over other apps",
            why: "To show the alarm while you use the phone",
            done: p.canDrawOverlays === true,
            open: async () => { await openPage("android.settings.action.MANAGE_OVERLAY_PERMISSION"); },
        },
    ];
}

export async function allPermissionsGranted() {
    return (await getPermissionSteps()).every((s) => s.done);
}
