import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useRouter, useSegments } from "expo-router";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/core/supabaseClient";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { allPermissionsGranted } from "@/lib/alarms/permissions";
import { resyncAlarms } from "@/lib/alarms/resyncAlarms";

export default function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const id = session?.user.id;
    if (!id) return;
    (async () => {
      if ((await AsyncStorage.getItem("alarmsFor")) === id) return;
      await resyncAlarms();
      await AsyncStorage.setItem("alarmsFor", id);
    })().catch(console.error);
  }, [session?.user.id]);

  useEffect(() => {
    if (session === undefined) return;
    if (!session && segments[0] !== "login") router.replace("/login");
    else if (session && segments[0] === "login") router.replace("/(tabs)/dashboard");
  }, [session, segments]);

  useEffect(() => {
    if (!session || segments[0] === "login" || segments[0] === "setup") return;
    allPermissionsGranted()
      .then((ok) => { if (!ok) router.replace("/setup"); })
      .catch(console.error);
  }, [session, segments]);

  if (session === undefined) {
    return <View style={{ flex: 1, backgroundColor: "#14171F" }} />;
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#14171F" } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="setup" />
        <Stack.Screen name="profile" options={{ headerShown: true, title: "Profile", headerStyle: { backgroundColor: "#14171F" }, headerTintColor: "#EDEBE3" }} />
      </Stack>
    </>
  );
}
