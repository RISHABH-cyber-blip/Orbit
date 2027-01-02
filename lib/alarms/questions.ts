// Talks to the alarm screen: sends it questions and collects the "Yes" answers.
import { requireOptionalNativeModule } from "expo";
import { setDone } from "../tasks/reviewData";

export interface Question { at: number; kind: "class" | "task"; id: string; date: string; title: string }

// an older app build does not have these functions, so each call is optional
const native = requireOptionalNativeModule<{
    setQuestionsAsync?: (json: string) => Promise<void>;
    getAnswersAsync?: () => Promise<string>;
    removeAnswersAsync?: (count: number) => Promise<void>;
}>("AlarmScheduler");

export async function setQuestions(list: Question[]) {
    await native?.setQuestionsAsync?.(JSON.stringify(list));
}

async function drain() {
    const answers: Question[] = JSON.parse((await native?.getAnswersAsync?.()) ?? "[]");
    let handled = 0;
    for (const a of answers) {
        try {
            await setDone(a, a.date, true);
        } catch (e: any) {
            // 23503 = class was deleted, 42501 = another account: drop it. Anything else: retry later.
            if (e?.code !== "23503" && e?.code !== "42501") break;
        }
        handled++;
    }
    if (handled) await native?.removeAnswersAsync?.(handled);
}

// one at a time, so an answer is never removed twice
let queue: Promise<void> = Promise.resolve();
export function saveAnswers() {
    queue = queue.catch(() => { }).then(drain);
    return queue;
}
