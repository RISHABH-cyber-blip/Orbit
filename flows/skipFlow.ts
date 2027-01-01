// Skip: find a good day in the coming week and ask before moving.
import { Alert } from "react-native";
import { saveTask } from "@/lib/tasks/addTask";
import { minutesOf } from "@/lib/planning/dayBlocks";
import { describePlan } from "@/lib/planning/describePlan";
import { pickDay } from "@/lib/planning/pickDay";
import { countSkip, dropTask } from "@/lib/tasks/taskActions";
import { prepareWeek } from "@/lib/tasks/weekPlan";
import { resyncAlarms } from "@/lib/alarms/resyncAlarms";
import type { Task } from "@/lib/core/types";
import { ask } from "./addTaskFlow";
import { format12h } from "@/lib/utils/time";

const dayName = (date: string) =>
    new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });

export async function skipFlow(userId: string, task: Task): Promise<void> {
    const by = await ask("Needed by when?", task.title, [["In 2 days", "2"], ["Within 7 days", "7"]]);
    if (by === null) return;

    const week = await prepareWeek(userId, task, Number(by));
    const refused: string[] = [];

    while (true) {
        const choice = pickDay(week, minutesOf(task), refused);
        if (!choice || !("parts" in choice.plan)) {
            const a = await ask("No good day", "Those days are full or heavy.", [["Cancel", "cancel"], ["Move to Later", "later"]]);
            if (a === "later") await dropTask(task, "later");
            return;
        }

        const notes = [
            choice.date !== week[0].date ? "Earlier days are full, heavy or not chosen." : "",
            choice.isSunday ? "This uses your Sunday rest." : "",
        ].filter(Boolean).join("\n");

        const a = await ask(`Move to ${dayName(choice.date)}?`,
            `${describePlan(choice.plan, task.title, choice.ctx.minutes, format12h)}\n${notes}`,
            [["Cancel", "cancel"], ["Another day", "other"], ["OK", "ok"]]);

        if (a === "other") refused.push(choice.date);
        else if (a !== "ok") return;
        else {
            const { alarmSet } = await saveTask(userId, choice.ctx, choice.plan);
            await countSkip(task);
            await resyncAlarms().catch(console.error); // today's subject gets its alarm back
            if (!alarmSet) Alert.alert("Moved without alarm", "Check alarm permission, or whether alarms are paused.");
            return;
        }
    }
}