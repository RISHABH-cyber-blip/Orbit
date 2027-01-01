import { useState } from "react";
import { Text, TouchableOpacity, StyleSheet } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { format12h, toDate, toHHMM } from "@/lib/utils/time";

type Props = { label: string; value: string; onChange: (v: string) => void };

export default function TimeField({ label, value, onChange }: Props) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <TouchableOpacity style={styles.field} onPress={() => setOpen(true)}>
                <Text style={styles.label}>{label}</Text>
                <Text style={styles.value}>{format12h(value)}</Text>
            </TouchableOpacity>
            {open && (
                <DateTimePicker
                    mode="time"
                    is24Hour={false}
                    value={toDate(value)}
                    onValueChange={(_e, date) => { setOpen(false); onChange(toHHMM(date)); }}
                    onDismiss={() => setOpen(false)}
                />
            )}
        </>
    );
}

const styles = StyleSheet.create({
    field: { flex: 1, backgroundColor: "#181B26", borderColor: "#2A2F42", borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 8 },
    label: { color: "#8B8FA3", fontSize: 10 },
    value: { color: "#EDEBE3", fontSize: 14 },
});