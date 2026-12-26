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
    if (data.url === "/profesional/agenda") router.push("/");
    else if (data.url === "/profesional/resenas") router.push("/resenas");
    else if (data.url === "/profesional/perfil") router.push("/perfil");
    else if (data.url === "/profesional/plan") router.push("/plan");
    else if (data.url === "/profesional/creditos") router.push("/creditos");
    else if (data.url === "/profesional/promociones") router.push("/promociones");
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
      <Stack.Screen name="entrar" options={{ title: "Akos Pro" }} />
      <Stack.Screen name="registro" options={{ title: t("Crear cuenta") }} />
      <Stack.Screen name="crear-perfil" options={{ title: t("Tu perfil profesional"), headerBackVisible: false }} />
      <Stack.Screen name="datos" options={{ title: t("Editar perfil") }} />
      <Stack.Screen name="categorias" options={{ title: t("Categorías") }} />
      <Stack.Screen name="servicios" options={{ title: t("Servicios") }} />
      <Stack.Screen name="horarios" options={{ title: t("Horarios") }} />
      <Stack.Screen name="fotos" options={{ title: t("Fotos de trabajos") }} />
      <Stack.Screen name="documentos" options={{ title: t("Documentos y verificación") }} />
      <Stack.Screen name="cita-manual" options={{ title: t("Agregar cita") }} />
      <Stack.Screen name="notificaciones" options={{ title: t("Notificaciones") }} />
      <Stack.Screen name="plan" options={{ title: t("Plan") }} />
      <Stack.Screen name="creditos" options={{ title: t("Créditos") }} />
      <Stack.Screen name="promociones" options={{ title: t("Promociones") }} />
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
