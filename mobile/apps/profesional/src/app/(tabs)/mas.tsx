import { Ionicons } from "@expo/vector-icons";
import { Button, C, Card, dateShort, H2, Muted, Pill, ProfileScreen, proUrl, ReferralCard, Row, t, trialState, useSession } from "@akos/shared";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, Text } from "react-native";

/** Plan, crecer (créditos y promociones), panel web y la cuenta (datos, notificaciones, salir, borrar). */
export default function More() {
  const { pro } = useSession();
  const router = useRouter();
  const state = pro ? trialState(pro) : null;
  const paid = state?.kind === "paid";
  const link = (icon: keyof typeof Ionicons.glyphMap, title: string, hint: string, href: "/plan" | "/creditos" | "/promociones") => (
    <Pressable onPress={() => router.push(href)}>
      <Row style={{ paddingVertical: 8 }}>
        <Ionicons name={icon} size={22} color={C.brand} />
        <Text style={{ flex: 1, color: C.text, fontWeight: "600" }}>
          {title}
          {"\n"}
          <Text style={{ color: C.muted, fontWeight: "400", fontSize: 13 }}>{hint}</Text>
        </Text>
        <Ionicons name="chevron-forward" size={18} color={C.muted} />
      </Row>
    </Pressable>
  );
  return (
    <ProfileScreen signedOut={t("Entra para administrar tu perfil profesional.")}>
      <Card>
        <H2>{t("Tu plan")}</H2>
        <Pill
          label={
            paid
              ? t("Plan de pago")
              : state?.kind === "expired"
                ? t("Prueba terminada")
                : state?.kind === "trial"
                  ? state.daysLeft === 1
                    ? t("Prueba: 1 día")
                    : t("Prueba: {n} días", { n: state.daysLeft })
                  : t("Gratis")
          }
          tone={paid ? "brand" : state?.kind === "expired" ? "bad" : state?.kind === "trial" && state.daysLeft <= 7 ? "gold" : "muted"}
        />
        <Muted>
          {paid
            ? pro?.plan_until
              ? t("Apareces primero en las búsquedas · se renueva el {fecha}.", { fecha: dateShort(pro.plan_until) })
              : t("Apareces primero en las búsquedas.")
            : state?.kind === "expired"
              ? t("Ya no apareces en el mapa. Elige un plan, canjea créditos o pide más días.")
              : t("Mira lo que incluye cada plan.")}
        </Muted>
        <Button title={t("Ver planes")} variant={paid ? "outline" : "primary"} onPress={() => router.push("/plan")} />
      </Card>
      <Card>
        <H2>{t("Crecer")}</H2>
        {link("megaphone-outline", t("Promociones"), t("Banners que ven los usuarios cerca de ti"), "/promociones")}
        {link("wallet-outline", t("Créditos ({n})", { n: pro?.credits ?? 0 }), t("Invita y gana meses gratis"), "/creditos")}
      </Card>
      <ReferralCard />
      <Button title={t("Abrir el panel web")} variant="outline" icon="desktop-outline" onPress={() => WebBrowser.openBrowserAsync(`${proUrl()}/profesional`)} />
    </ProfileScreen>
  );
}
