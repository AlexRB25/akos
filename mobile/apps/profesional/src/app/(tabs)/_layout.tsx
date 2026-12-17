import { Ionicons } from "@expo/vector-icons";
import { C, Loading, useSession } from "@akos/shared";
import { Redirect, Tabs } from "expo-router";
import type { ColorValue } from "react-native";

export default function TabsLayout() {
  const { session, pro, loading } = useSession();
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
      <Tabs.Screen name="index" options={{ title: "Agenda", tabBarIcon: icon("calendar") }} />
      <Tabs.Screen name="resumen" options={{ title: "Resumen", tabBarIcon: icon("stats-chart") }} />
      <Tabs.Screen name="perfil" options={{ title: "Mi perfil", tabBarIcon: icon("person-circle") }} />
      <Tabs.Screen name="resenas" options={{ title: "Reseñas", tabBarIcon: icon("star") }} />
      <Tabs.Screen name="mas" options={{ title: "Más", tabBarIcon: icon("ellipsis-horizontal") }} />
    </Tabs>
  );
}
