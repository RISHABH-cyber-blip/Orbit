// The message shown before a task is saved. Pure code.
import type { Plan } from "./planner";

type Ready = Extract<Plan, { parts: unknown }>;

// `time` turns "19:00" into the text the user sees
export function describePlan(plan: Ready, title: string, minutes: number, time: (t: string) => string): string {
    const when = plan.parts.map((p) => `${time(p.start)} - ${time(p.end)}`).join(" and ");
    const lines = [`"${title}" (${minutes} min)`, `Time: ${when}`];
    for (const c of plan.changes) {
        lines.push(c.newEnd ? `${c.title}: ${c.minutesTaken} min less, ends ${time(c.newEnd)}` : `${c.title}: postponed for this day`);
    }
    if (plan.kind === "free") lines.push("Uses free time.");
    if (plan.kind === "inside") lines.push("Done inside the same subject's time.");
    if (plan.kind === "sleep") lines.push("This uses your sleep time.");
    return lines.join("\n");
}