// One quiet reminder each night to tick what you finished.
import * as Notifications from "expo-notifications";

const HOUR = 23; // 11 PM

// show it even when the app is open
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }),
});

// the same identifier replaces the old one, so this is safe to call on every start
export async function scheduleNightReview() {
    await Notifications.setNotificationChannelAsync("review", {
        name: "Night review",
        importance: Notifications.AndroidImportance.DEFAULT,
    });
    await Notifications.scheduleNotificationAsync({
        identifier: "night-review",
        content: { title: "Check your day", body: "Tick what you finished today.", data: { screen: "review" } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: HOUR, minute: 0, channelId: "review" },
    });
}