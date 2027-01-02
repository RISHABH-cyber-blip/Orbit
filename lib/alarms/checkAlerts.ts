// Silent "Done?" notifications, and the questions for the alarm screen.
import * as Notifications from "expo-notifications";
import { supabase } from "../core/supabaseClient";
import { planChecks, planQuestions } from "../planning/review";
import { loadDay } from "../tasks/addTask";
import { addDays, todayStr } from "../utils/scheduling";
import { areAlarmsPaused } from "./notifications";
import { saveAnswers, setQuestions, type Question } from "./questions";

const PREFIX = "check:";
const DAYS = 3; // today and the next 2 days

export async function clearChecks() {
    await setQuestions([]);
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(all
        .filter((n) => n.identifier.startsWith(PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

async function rebuild(userId: string) {
    await saveAnswers(); // answers from the alarm screen go in before planning

    // read everything first: if a read fails, the old notifications stay
    const dates = Array.from({ length: DAYS }, (_, i) => addDays(todayStr(), i));
    const [days, log] = await Promise.all([
        Promise.all(dates.map((date) => loadDay(userId, date))),
        supabase.from("class_log").select("event_id, log_date").in("log_date", dates),
    ]);
    if (log.error) throw log.error;

    await clearChecks();
    if (await areAlarmsPaused()) return;

    await Notifications.setNotificationChannelAsync("checks", {
        name: "Done checks",
        importance: Notifications.AndroidImportance.LOW, // no sound, no popup
    });
    await Notifications.setNotificationCategoryAsync("check", [
        { identifier: "done", buttonTitle: "Done ✓", options: { opensAppToForeground: true } },
    ]);

    const questions: Question[] = [];
    for (const [i, date] of dates.entries()) {
        const done = (log.data ?? []).filter((r) => r.log_date === date).map((r) => r.event_id as string);
        questions.push(...planQuestions(date, days[i].day, days[i].tasks, done, Date.now()));
        for (const c of planChecks(date, days[i].day, days[i].tasks, done, Date.now())) {
            await Notifications.scheduleNotificationAsync({
                identifier: `${PREFIX}${date}:${c.kind}:${c.id}`,
                content: {
                    title: `Finished "${c.title}"?`,
                    body: "Tap Done. If not, just ignore this.",
                    categoryIdentifier: "check",
                    data: { screen: "review", kind: c.kind, id: c.id, date },
                },
                trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: c.at, channelId: "checks" },
            });
        }
    }
    await setQuestions(questions);
}

// one rebuild at a time, so two calls cannot mix
let queue: Promise<void> = Promise.resolve();
export function syncChecks(userId: string) {
    queue = queue.catch(() => { }).then(() => rebuild(userId));
    return queue;
}
