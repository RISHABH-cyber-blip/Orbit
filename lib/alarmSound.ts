import AsyncStorage from "@react-native-async-storage/async-storage";

export type AlarmSound = { uri?: string; name: string };
const KEY = "alarmSound";

export async function getAlarmSound(): Promise<AlarmSound> {
    const saved = await AsyncStorage.getItem(KEY);
    return saved ? JSON.parse(saved) : { name: "Default alarm sound" };
}

export async function saveAlarmSound(sound: AlarmSound) {
    await AsyncStorage.setItem(KEY, JSON.stringify(sound));
}