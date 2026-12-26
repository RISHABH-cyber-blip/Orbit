import notifee, { Event, EventType } from "react-native-notify-kit";
import { ring, at } from "./notifications";

async function handle({ type, detail }: Event) {
    if (type !== EventType.ACTION_PRESS) return;
    const n = detail.notification;
    const action = detail.pressAction?.id;
    if (!n?.id || (action !== "stop" && action !== "snooze")) return;

    await notifee.cancelDisplayedNotification(n.id); // keeps next week's alarm

    if (action === "snooze") {
        const id = n.id.startsWith("snooze-") ? n.id : `snooze-${n.id}`;
        await notifee.createTriggerNotification(
            { id, ...ring(n.title ?? "Alarm", n.body ?? "") },
            at(Date.now() + 5 * 60 * 1000)
        );
    }
}

notifee.onBackgroundEvent(handle);
notifee.onForegroundEvent(handle);