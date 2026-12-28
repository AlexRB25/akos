import { Ionicons } from "@expo/vector-icons";
import { C, languageScreenLayout, useLanguage, t } from "@akos/shared";
import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";

export default function TabsLayout() {
  useLanguage(); // repinta los títulos de las pestañas al cambiar el idioma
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
        tabBarLabelStyle: { fontWeight: "700" },
        headerStyle: { backgroundColor: C.ink },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "800" },
        sceneStyle: { backgroundColor: C.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("Inicio"), headerShown: false, tabBarIcon: icon("home") }} />
      <Tabs.Screen name="mapa" options={{ title: t("Mapa"), headerShown: false, tabBarIcon: icon("location") }} />
      <Tabs.Screen name="citas" options={{ title: t("Reservas"), tabBarIcon: icon("clipboard") }} />
      <Tabs.Screen name="bandeja" options={{ title: t("Bandeja"), tabBarIcon: icon("chatbubble-ellipses") }} />
      <Tabs.Screen name="perfil" options={{ title: t("Perfil"), tabBarIcon: icon("person") }} />
    </Tabs>
  );
}
