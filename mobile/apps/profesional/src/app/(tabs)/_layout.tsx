import { Ionicons } from "@expo/vector-icons";
import { C, languageScreenLayout, useLanguage, Loading, t, useSession } from "@akos/shared";
import { Redirect, Tabs, useRouter } from "expo-router";
import { Pressable, type ColorValue } from "react-native";

export default function TabsLayout() {
  useLanguage(); // repinta los títulos de las pestañas al cambiar el idioma
  const { session, pro, loading } = useSession();
  const router = useRouter();
  if (loading) return <Loading />;
  if (!session) return <Redirect href="/entrar" />;
  if (!pro) return <Redirect href="/crear-perfil" />;

  const icon = (name: keyof typeof Ionicons.glyphMap) =>
    function TabIcon({ color, size }: { color: ColorValue; size: number }) {
      return <Ionicons name={name} color={color as string} size={size} />;
    };
  return (
    <Tabs
      screenLayout={languageScreenLayout}
      screenOptions={{
        tabBarActiveTintColor: C.brand,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.ink, borderTopColor: C.ink },
        headerStyle: { backgroundColor: C.ink },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "800" },
        sceneStyle: { backgroundColor: C.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("Agenda"),
          tabBarIcon: icon("calendar"),
          // Atajo al horario de trabajo (días y horas en que te pueden agendar).
          headerRight: () => (
            <Pressable onPress={() => router.push("/horarios")} hitSlop={10} style={{ marginRight: 16 }} accessibilityLabel={t("Horario de trabajo")}>
              <Ionicons name="time-outline" size={24} color="#fff" />
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen name="resumen" options={{ title: t("Resumen"), tabBarIcon: icon("stats-chart") }} />
      <Tabs.Screen name="perfil" options={{ title: t("Mi perfil"), tabBarIcon: icon("person-circle") }} />
      <Tabs.Screen name="resenas" options={{ title: t("Reseñas"), tabBarIcon: icon("star") }} />
      <Tabs.Screen name="mas" options={{ title: t("Más"), tabBarIcon: icon("ellipsis-horizontal") }} />
    </Tabs>
  );
}
