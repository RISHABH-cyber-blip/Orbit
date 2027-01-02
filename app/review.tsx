import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert } from "react-native";
import { supabase } from "@/lib/core/supabaseClient";
import type { CheckItem } from "@/lib/planning/review";
import { loadReview, setDone } from "@/lib/tasks/reviewData";
import { saveAnswers } from "@/lib/alarms/questions";
import { addDays, todayStr } from "@/lib/utils/scheduling";
import { formatParts } from "@/lib/utils/time";

export default function Review() {
    const [day, setDay] = useState<"today" | "yesterday">("today");
    const [items, setItems] = useState<CheckItem[] | null>(null);
    const [busy, setBusy] = useState(false);

    const date = day === "today" ? todayStr() : addDays(todayStr(), -1);

    const load = useCallback(async () => {
        await saveAnswers().catch(console.error);
        const { data } = await supabase.auth.getUser();
        if (data.user) setItems(await loadReview(data.user.id, date));
    }, [date]);

    const showError = (err: any) => Alert.alert("That did not work", err?.message || String(err));

    useFocusEffect(useCallback(() => {
        setItems(null);
        load().catch(showError);
    }, [load]));

    async function toggle(item: CheckItem) {
        if (busy) return;
        setBusy(true);
        try {
            await setDone(item, date, !item.done);
            await load();
        } catch (err) {
            showError(err);
        } finally {
            setBusy(false);
        }
    }

    const done = items?.filter((i) => i.done).length ?? 0;

    return (
        <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
            <View style={styles.row}>
                {(["today", "yesterday"] as const).map((d) => (
                    <TouchableOpacity key={d} onPress={() => setDay(d)} style={[styles.chip, day === d && styles.chipActive]}>
                        <Text style={[styles.chipText, day === d && styles.chipTextActive]}>{d}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            {items === null && <Text style={styles.muted}>Loading…</Text>}
            {items?.length === 0 && <Text style={styles.muted}>Nothing has ended yet.</Text>}
            {!!items?.length && <Text style={styles.muted}>{done} of {items.length} done. Tap to tick or untick.</Text>}

            {items?.map((i) => (
                <TouchableOpacity key={`${i.kind}:${i.id}`} onPress={() => toggle(i)} disabled={busy} style={styles.card}>
                    <View style={[styles.box, i.done && styles.boxDone]}>
                        {i.done && <Text style={styles.tick}>✓</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.title}>{i.title}</Text>
                        <Text style={styles.muted}>{formatParts([i])} · {i.kind}</Text>
                    </View>
                </TouchableOpacity>
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: "#14171F" },
    row: { flexDirection: "row", gap: 8, marginBottom: 12 },
    chip: { borderColor: "#2A2F42", borderWidth: 1, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 14 },
    chipActive: { backgroundColor: "#F2A65A", borderColor: "#F2A65A" },
    chipText: { color: "#8B8FA3", textTransform: "capitalize" },
    chipTextActive: { color: "#14171F", fontWeight: "600" },
    card: {
        flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#181B26",
        borderColor: "#2A2F42", borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 8,
    },
    box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: "#8B8FA3", alignItems: "center", justifyContent: "center" },
    boxDone: { backgroundColor: "#6FCF97", borderColor: "#6FCF97" },
    tick: { color: "#14171F", fontSize: 13, fontWeight: "700" },
    title: { color: "#EDEBE3", fontSize: 15 },
    muted: { color: "#8B8FA3", fontSize: 12, marginTop: 2 },
});