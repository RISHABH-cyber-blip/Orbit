// Checks what comes in from the app and what comes back from AI. No imports, so Node can test it.
export interface Subject { id: string; title: string; start: string; end: string }
export interface Advice {
    minutes: number | null; // null = AI could not tell, so ask the user
    sameSubjectId: string | null;
    blocks: { id: string; locked: boolean; rank: number; cuttable?: number }[];
}

const TIME = /^([01]?\d|2[0-3]):[0-5]\d(:\d\d)?$/;
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const whole = (v: unknown, min: number, max: number): v is number =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

export function readRequest(body: any): { title: string; subjects: Subject[] } | null {
    if (!body || !text(body.title, 200) || !Array.isArray(body.subjects) || body.subjects.length > 40) return null;
    const subjects: Subject[] = [];
    for (const s of body.subjects) {
        if (!s || !text(s.id, 64) || !text(s.title, 100) || !TIME.test(s.start) || !TIME.test(s.end)) return null;
        subjects.push({ id: s.id, title: s.title, start: s.start, end: s.end }); // nothing else is passed on
    }
    return { title: body.title.trim(), subjects };
}

export function cleanAdvice(reply: string, subjects: Subject[]): Advice {
    let data: any = null;
    try {
        data = JSON.parse(reply.replace(/```json|```/g, "").trim());
    } catch { /* handled below: every subject stays locked */ }

    const found = Array.isArray(data?.blocks) ? data.blocks : [];
    const blocks = subjects.map((s) => {
        const b = found.find((x: any) => x?.id === s.id);
        // anything missing or odd means "do not touch this subject"
        const locked = b?.locked !== false;
        const rank = whole(b?.rank, 1, 100) ? b.rank : 50;
        return whole(b?.cuttable, 0, 1440) ? { id: s.id, locked, rank, cuttable: b.cuttable as number } : { id: s.id, locked, rank };
    });
    const same = blocks.find((b) => b.id === data?.sameSubjectId && !b.locked);
    return { minutes: whole(data?.minutes, 1, 1440) ? data.minutes : null, sameSubjectId: same?.id ?? null, blocks };
}