import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useRouter, useSegments } from "expo-router";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/core/supabaseClient";
import { StatusBar } from "expo-status-bar";
import { Alert, AppState, Platform, View } from "react-native";
import { clearChecks, syncChecks } from "@/lib/alarms/checkAlerts";
import { setDone } from "@/lib/tasks/reviewData";
import { allPermissionsGranted } from "@/lib/alarms/permissions";
import { resyncAlarms } from "@/lib/alarms/resyncAlarms";
import * as Notifications from "expo-notifications";
import { scheduleNightReview } from "@/lib/alarms/nightReview";

function ReviewNotificationHandler({ session }: { session: Session | null }) {
  const router = useRouter();
  const tapped = Notifications.useLastNotificationResponse();

  useEffect(() => {
    const data = tapped?.notification.request.content.data;
    if (!session || !tapped || data?.screen !== "review") return;
    Notifications.clearLastNotificationResponse();
    (async () => {
      const { kind, id, date } = data;
      if (tapped.actionIdentifier === "done" && (kind === "class" || kind === "task")
        && typeof id === "string" && typeof date === "string") {
        await setDone({ kind, id }, date, true);
        await Notifications.dismissNotificationAsync(tapped.notification.request.identifier);
      }
      router.push("/review");
    })().catch((err) => Alert.alert("Could not save", err?.message || String(err)));
  }, [session, tapped]);

  return null;
}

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
    if (session?.user.id) scheduleNightReview().catch(console.error);
  }, [session?.user.id]);

  // rebuild the "Done?" notifications when the app opens or closes
  useEffect(() => {
    if (session === undefined) return;
    const id = session?.user.id;
    if (!id) {
      clearChecks().catch(console.error); // signed out: no titles left behind
      return;
    }
    const sync = () => { syncChecks(id).catch(console.error); };
    sync();
    const sub = AppState.addEventListener("change", sync);
    return () => sub.remove();
  }, [session === undefined, session?.user.id]);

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
      {Platform.OS !== "web" && <ReviewNotificationHandler session={session} />}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#14171F" } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="setup" />
        <Stack.Screen name="review" options={{ headerShown: true, title: "Day check", headerStyle: { backgroundColor: "#14171F" }, headerTintColor: "#EDEBE3" }} />
        <Stack.Screen name="profile" options={{ headerShown: true, title: "Profile", headerStyle: { backgroundColor: "#14171F" }, headerTintColor: "#EDEBE3" }} />
      </Stack>
    </>
  );
}
