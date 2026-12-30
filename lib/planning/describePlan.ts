// The message shown before a task is saved. Pure code.
import type { Plan } from "./planner";

type Ready = Extract<Plan, { parts: unknown }>;

export function describePlan(plan: Ready, title: string, minutes: number): string {
    const when = plan.parts.map((p) => `${p.start} - ${p.end}`).join(" and ");
    const lines = [`"${title}" (${minutes} min)`, `Time: ${when}`];
    for (const c of plan.changes) {
        lines.push(c.newEnd ? `${c.title}: ${c.minutesTaken} min less, ends ${c.newEnd}` : `${c.title}: postponed for this day`);
    }
    if (plan.kind === "free") lines.push("Uses free time.");
    if (plan.kind === "inside") lines.push("Done inside the same subject's time.");
    if (plan.kind === "sleep") lines.push("This uses your sleep time.");
    return lines.join("\n");
}