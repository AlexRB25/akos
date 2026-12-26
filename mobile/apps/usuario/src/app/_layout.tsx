import "@/lib/config";
import "@/locales";

import { C, SessionProvider, initLanguage, t, useLanguage, usePushNotifications, useReturnAfterLanguageChange, useSession } from "@akos/shared";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";

function Navigator() {
  const { session } = useSession();
  const router = useRouter();
  useReturnAfterLanguageChange();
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
        headerBackTitle: t("Atrás"),
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="entrar" options={{ title: t("Entrar") }} />
      <Stack.Screen name="registro" options={{ title: t("Crear cuenta") }} />
      <Stack.Screen name="pro/[id]" options={{ title: "" }} />
      <Stack.Screen name="agendar/[id]" options={{ title: t("Agendar cita") }} />
      <Stack.Screen name="notificaciones" options={{ title: t("Notificaciones") }} />
      <Stack.Screen name="favoritos" options={{ title: t("Favoritos") }} />
    </Stack>
  );
}

export default function RootLayout() {
  // Idioma guardado en Ajustes (o el del teléfono). Al cambiarlo se vuelve a pintar toda la navegación.
  const lang = useLanguage();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void initLanguage().finally(() => setReady(true));
  }, []);
  if (!ready) return null;
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Navigator key={lang} />
    </SessionProvider>
  );
}
