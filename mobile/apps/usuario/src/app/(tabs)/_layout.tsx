import { Ionicons } from "@expo/vector-icons";
import { C } from "@akos/shared";
import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";

export default function TabsLayout() {
  const icon = (name: keyof typeof Ionicons.glyphMap) =>
    function TabIcon({ color, size }: { color: ColorValue; size: number }) {
      return <Ionicons name={name} color={color as string} size={size} />;
    };
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: C.brand,
        tabBarInactiveTintColor: C.muted,
        headerStyle: { backgroundColor: C.ink },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "800" },
        sceneStyle: { backgroundColor: C.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Explorar", headerShown: false, tabBarIcon: icon("map") }} />
      <Tabs.Screen name="citas" options={{ title: "Mis citas", tabBarIcon: icon("calendar") }} />
      <Tabs.Screen name="favoritos" options={{ title: "Favoritos", tabBarIcon: icon("heart") }} />
      <Tabs.Screen name="perfil" options={{ title: "Perfil", tabBarIcon: icon("person") }} />
    </Tabs>
  );
}
