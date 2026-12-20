import { Ionicons } from "@expo/vector-icons";
import { C, Loading, useSession } from "@akos/shared";
import { Redirect, Tabs, useRouter } from "expo-router";
import { Pressable, type ColorValue } from "react-native";

export default function TabsLayout() {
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
          title: "Agenda",
          tabBarIcon: icon("calendar"),
          // Atajo al horario de trabajo (días y horas en que te pueden agendar).
          headerRight: () => (
            <Pressable onPress={() => router.push("/horarios")} hitSlop={10} style={{ marginRight: 16 }} accessibilityLabel="Horario de trabajo">
              <Ionicons name="time-outline" size={24} color="#fff" />
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen name="resumen" options={{ title: "Resumen", tabBarIcon: icon("stats-chart") }} />
      <Tabs.Screen name="perfil" options={{ title: "Mi perfil", tabBarIcon: icon("person-circle") }} />
      <Tabs.Screen name="resenas" options={{ title: "Reseñas", tabBarIcon: icon("star") }} />
      <Tabs.Screen name="mas" options={{ title: "Más", tabBarIcon: icon("ellipsis-horizontal") }} />
    </Tabs>
  );
}
