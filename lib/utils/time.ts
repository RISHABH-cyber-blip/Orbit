export function toMinutes(t: string): number {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
}

export function toHHMM(d: Date): string {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function toDate(t: string): Date {
    const [h, m] = t.split(":").map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
}

// "00:05" -> "12:05 AM", "12:00" -> "12:00 PM", "14:30" -> "2:30 PM"
export function format12h(t: string): string {
    const [h, m] = t.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// [{start: "19:00", end: "20:00"}] -> "7:00 PM – 8:00 PM"
export function formatParts(parts: { start: string; end: string }[]): string {
    return parts.map((p) => `${format12h(p.start)} – ${format12h(p.end)}`).join(", ");
}