// The questions the user sees while a task is added.
import { Alert } from "react-native";
import { describePlan } from "@/lib/planning/describePlan";
import { planFor, prepareTask, saveLater, saveTask, tomorrowStr, type Answers } from "@/lib/tasks/addTask";
import { todayStr } from "@/lib/utils/scheduling";
import type { Task } from "@/lib/core/types";
import { format12h } from "@/lib/utils/time";

// Android shows at most 3 buttons. Closing the box returns null.
export function ask<T extends string>(title: string, message: string, options: [string, T][]) {
    return new Promise<T | null>((resolve) => {
        Alert.alert(title, message, options.map(([text, value]) => ({ text, onPress: () => resolve(value) })),
            { cancelable: true, onDismiss: () => resolve(null) });
    });
}

// returns true when something was saved
export async function addTaskFlow(
    userId: string,
    title: string,
    typedMinutes?: number,
    opts?: { task?: Task; date?: string },
): Promise<boolean> {
    let ctx = await prepareTask(userId, title, opts?.date ?? todayStr(), typedMinutes, opts?.task);
    let answers: Answers = {};
    let keep: string[] = [];

    const moveToTomorrow = async () => {
        ctx = await prepareTask(userId, title, tomorrowStr(), ctx.minutes, opts?.task);
        answers = { mustDoToday: true }; // the user already chose that day
        keep = [];
    };
    const park = async () => {
        await saveLater(userId, title, ctx.minutes, opts?.task);
        Alert.alert("Saved for later", "Find it in the Later tab.");
        return true;
    };

    while (true) {
        const plan = planFor(ctx, answers, keep);

        if (plan.kind === "ask" && plan.question === "mustDoToday") {
            const a = await ask("Do you have to do this today?", `"${title}" needs ${ctx.minutes} min and your day is full.`,
                [["Later", "later"], ["Tomorrow", "tomorrow"], ["Yes, today", "yes"]]);
            if (a === "yes") answers.mustDoToday = true;
            else if (a === "tomorrow") await moveToTomorrow();
            else return a === "later" ? park() : false;
        } else if (plan.kind === "ask") {
            const a = await ask("Sleep later?", "This is the only way left to fit it.", [["No", "no"], ["Yes", "yes"]]);
            if (a === null) return false;
            answers.allowSleep = a === "yes";
        } else if (plan.kind === "none") {
            const options: [string, "later" | "tomorrow" | "cancel"][] = [["Cancel", "cancel"], ["Later", "later"]];
            if (ctx.date === todayStr()) options.push(["Tomorrow", "tomorrow"]);
            const a = await ask("No room", `"${title}" does not fit on this day.`, options);
            if (a === "tomorrow") await moveToTomorrow();
            else return a === "later" ? park() : false;
        } else {
            const options: [string, "cancel" | "other" | "ok"][] = [["Cancel", "cancel"]];
            if (plan.changes.length) options.push(["Other subject", "other"]);
            options.push(["OK", "ok"]);
            const note = ctx.aiWorked ? "" : "\n\nAI is unavailable, so no subject is changed.";
            const a = await ask(ctx.date === todayStr() ? "Add for today?" : "Add for tomorrow?",
                describePlan(plan, title, ctx.minutes, format12h) + note, options);
            if (a === "other") keep.push(plan.changes[0].id);
            else if (a !== "ok") return false;
            else {
                const { alarmSet } = await saveTask(userId, ctx, plan);
                if (!alarmSet) Alert.alert("Saved without alarm", "Check alarm permission, or whether alarms are paused.");
                return true;
            }
        }
    }
}