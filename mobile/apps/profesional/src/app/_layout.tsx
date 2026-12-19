import "@/lib/config";

import { C, SessionProvider, usePushNotifications, useSession } from "@akos/shared";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";

function Navigator() {
  const { session } = useSession();
  const router = useRouter();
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
        headerBackTitle: "Atrás",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="entrar" options={{ title: "Akos Pro" }} />
      <Stack.Screen name="registro" options={{ title: "Crear cuenta" }} />
      <Stack.Screen name="crear-perfil" options={{ title: "Tu perfil profesional", headerBackVisible: false }} />
      <Stack.Screen name="datos" options={{ title: "Editar perfil" }} />
      <Stack.Screen name="categorias" options={{ title: "Categorías" }} />
      <Stack.Screen name="servicios" options={{ title: "Servicios" }} />
      <Stack.Screen name="horarios" options={{ title: "Horarios" }} />
      <Stack.Screen name="fotos" options={{ title: "Fotos de trabajos" }} />
      <Stack.Screen name="documentos" options={{ title: "Documentos y verificación" }} />
      <Stack.Screen name="cita-manual" options={{ title: "Agregar cita" }} />
      <Stack.Screen name="notificaciones" options={{ title: "Notificaciones" }} />
      <Stack.Screen name="plan" options={{ title: "Plan" }} />
      <Stack.Screen name="creditos" options={{ title: "Créditos" }} />
      <Stack.Screen name="promociones" options={{ title: "Promociones" }} />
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
