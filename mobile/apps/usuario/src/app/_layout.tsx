import "@/lib/config";

import { C, SessionProvider, usePushNotifications, useSession } from "@akos/shared";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";

function Navigator() {
  const { session } = useSession();
  const router = useRouter();
  // Avisos (data.url de la web) → pantallas de esta app.
  usePushNotifications(session?.user.id, (data) => {
    if (data.url === "/panel/citas") router.push("/citas");
  });
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: C.surface },
        headerTintColor: C.text,
        headerTitleStyle: { fontWeight: "700" },
        contentStyle: { backgroundColor: C.background },
        headerBackTitle: "Atrás",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="entrar" options={{ title: "Entrar" }} />
      <Stack.Screen name="registro" options={{ title: "Crear cuenta" }} />
      <Stack.Screen name="pro/[id]" options={{ title: "" }} />
      <Stack.Screen name="agendar/[id]" options={{ title: "Agendar cita" }} />
      <Stack.Screen name="notificaciones" options={{ title: "Notificaciones" }} />
      <Stack.Screen name="favoritos" options={{ title: "Favoritos" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Navigator />
    </SessionProvider>
  );
}
