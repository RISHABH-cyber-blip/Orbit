import { useCallback, useEffect, useState } from "react";
import { AppState, ScrollView, StyleSheet, Text, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { getPermissionSteps, openAppInfo } from "@/lib/alarms/permissions";
import { resyncAlarms } from "@/lib/alarms/resyncAlarms";

type Step = Awaited<ReturnType<typeof getPermissionSteps>>[number];

export default function Setup() {
    const router = useRouter();
    const [steps, setSteps] = useState<Step[] | null>(null);

    const check = useCallback(() => {
        getPermissionSteps().then(setSteps).catch(console.error);
    }, []);

    useEffect(() => {
        check();
        // check again when the user comes back from settings
        const sub = AppState.addEventListener("change", (s) => { if (s === "active") check(); });
        return () => sub.remove();
    }, [check]);

    const ready = !!steps && steps.every((s) => s.done);

    function finish() {
        resyncAlarms().catch(console.error);
        router.replace("/(tabs)/dashboard");
    }

    return (
        <ScrollView style={styles.page} contentContainerStyle={{ padding: 20, paddingTop: 60, gap: 12 }}>
            <Text style={styles.title}>Set up your alarms</Text>
            <Text style={styles.muted}>Allow all of these so your alarms work. Tap each one.</Text>

            {steps?.map((s) => (
                <TouchableOpacity key={s.title} style={styles.card} disabled={s.done}
                    onPress={() => { s.open().then(check).catch(console.error); }}>
                    <Text style={styles.text}>{s.done ? "✅" : "⬜"}  {s.title}</Text>
                    <Text style={styles.muted}>{s.why}</Text>
                </TouchableOpacity>
            ))}

            <Text style={styles.muted}>
                Switch is grey or says "Restricted setting"? First try that switch once. Then tap the button
                below, tap ⋮ at the top right, choose "Allow restricted settings", and try again.
            </Text>
            <TouchableOpacity style={styles.card} onPress={() => { openAppInfo().catch(console.error); }}>
                <Text style={styles.text}>Open app info</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.button, !ready && { opacity: 0.4 }]} disabled={!ready} onPress={finish}>
                <Text style={styles.buttonText}>Continue</Text>
            </TouchableOpacity>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: "#14171F" },
    title: { color: "#EDEBE3", fontSize: 20, fontWeight: "700" },
    card: { backgroundColor: "#1E2230", borderRadius: 12, padding: 16, gap: 4 },
    text: { color: "#EDEBE3", fontSize: 14 },
    muted: { color: "#8B8FA3", fontSize: 12 },
    button: { backgroundColor: "#F2A65A", borderRadius: 12, padding: 14, alignItems: "center" },
    buttonText: { color: "#14171F", fontWeight: "700" },
});