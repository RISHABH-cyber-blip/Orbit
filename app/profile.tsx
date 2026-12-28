import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as IntentLauncher from "expo-intent-launcher";
import { File, Paths } from "expo-file-system";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/lib/supabaseClient";
import { cancelAllAlarms } from "@/lib/notifications";
import { resyncAlarms } from "@/lib/resyncAlarms";
import { AlarmSound, getAlarmSound, saveAlarmSound } from "@/lib/alarmSound";

export default function Profile() {
    const [email, setEmail] = useState("");
    const [sound, setSound] = useState<AlarmSound>({ name: "Default alarm sound" });
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
        getAlarmSound().then(setSound);
    }, []);

    async function run(job: () => Promise<void>) {
        if (busy) return;
        setBusy(true);
        try { await job(); }
        catch (e: any) { Alert.alert("Something went wrong", e.message); }
        finally { setBusy(false); }
    }

    async function use(next: AlarmSound) {
        await saveAlarmSound(next);
        setSound(next);
        await resyncAlarms(); // old alarms get the new sound
        Alert.alert("Saved", "All alarms now use this sound.");
    }

    async function pickMusic() {
        const res = await DocumentPicker.getDocumentAsync({ type: "audio/*" });
        if (res.canceled) return;
        const file = res.assets[0];
        const dest = new File(Paths.document, `alarm-${Date.now()}-${file.name}`);
        await new File(file.uri).copy(dest);
        await use({ uri: dest.uri, name: file.name });
    }

    async function pickRingtone() {
        const res = await IntentLauncher.startActivityAsync("android.intent.action.RINGTONE_PICKER", {
            extra: {
                "android.intent.extra.ringtone.TYPE": 7,
                "android.intent.extra.ringtone.SHOW_SILENT": false,
            },
        });
        if (res.resultCode !== IntentLauncher.ResultCode.Success) return;
        const uri = (res.extra as any)?.["android.intent.extra.ringtone.PICKED_URI"];
        if (typeof uri !== "string") {
            Alert.alert("Could not read ringtone", JSON.stringify(res));
            return;
        }
        await use({ uri, name: "Phone ringtone" });
    }

    async function logOut() {
        await cancelAllAlarms();
        await AsyncStorage.removeItem("alarmsFor");
        await supabase.auth.signOut();
    }

    const Btn = ({ text, onPress }: { text: string; onPress: () => Promise<void> }) => (
        <TouchableOpacity style={styles.btn} disabled={busy} onPress={() => run(onPress)}>
            <Text style={styles.text}>{text}</Text>
        </TouchableOpacity>
    );

    return (
        <View style={styles.page}>
            <Text style={styles.text}>{email}</Text>
            <Text style={styles.muted}>Alarm sound: {sound.name}</Text>
            <Btn text="Choose my music" onPress={pickMusic} />
            <Btn text="Choose phone ringtone" onPress={pickRingtone} />
            <Btn
                text="Allow alarm screen over other apps"
                onPress={async () => {
                    await IntentLauncher.startActivityAsync("android.settings.action.MANAGE_OVERLAY_PERMISSION", {
                        data: "package:com.orbit.student",
                    });
                }}
            />
            <Btn text="Log out" onPress={logOut} />
        </View>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: "#14171F", padding: 20, gap: 14 },
    btn: { backgroundColor: "#1E2230", borderRadius: 12, padding: 16 },
    text: { color: "#EDEBE3", fontSize: 14 },
    muted: { color: "#8B8FA3", fontSize: 12 },
});