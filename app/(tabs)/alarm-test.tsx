import { useState } from "react";
import { View, Button, Text, Alert } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import AlarmScheduler from "react-native-alarm-scheduler";

export default function AlarmTest() {
    const [soundUri, setSoundUri] = useState<string>();
    const [name, setName] = useState("Default alarm sound");

    async function pickMusic() {
        try {
            const res = await DocumentPicker.getDocumentAsync({ type: "audio/*" });
            if (res.canceled) return;
            const picked = res.assets[0];
            // keep our own copy, so it still works if the cache is cleared
            const dest = new File(Paths.document, `alarm-${Date.now()}-${picked.name}`);
            await new File(picked.uri).copy(dest);
            setSoundUri(dest.uri);
            setName(picked.name);
        } catch (e: any) {
            Alert.alert("Could not use this file", e.message);
        }
    }

    async function ringInOneMinute() {
        try {
            const p = await AlarmScheduler.requestPermissionsAsync();
            if (!p.canScheduleExactAlarms) {
                await AlarmScheduler.openAlarmSettingsAsync();
                return;
            }
            const t = new Date(Date.now() + 60_000);
            t.setSeconds(0, 0);
            if (t.getTime() <= Date.now() + 5000) t.setMinutes(t.getMinutes() + 1);
            await AlarmScheduler.scheduleAlarmAsync({
                hour: t.getHours(),
                minute: t.getMinutes(),
                timestamp: t.getTime(),
                title: "Test class: Maths",
                soundUri,
            });
            Alert.alert("Alarm set", "Lock your phone and wait.");
        } catch (e: any) {
            Alert.alert("Alarm failed", e.message);
        }
    }

    return (
        <View style={{ flex: 1, padding: 24, gap: 16, backgroundColor: "#14171F" }}>
            <Text style={{ color: "#EDEBE3" }}>Sound: {name}</Text>
            <Button title="Choose my music" onPress={pickMusic} />
            <Button title="Ring in 1 minute" onPress={ringInOneMinute} />
        </View>
    );
}