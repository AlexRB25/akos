import { Button, Card, H2, Muted, ProfileScreen, proUrl, ReferralCard, t, useSession } from "@akos/shared";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";

const PRO_APP = "com.akos.pro";

export default function ProfileTab() {
  const { pro, session } = useSession();
  const router = useRouter();
  return (
    <ProfileScreen signedOut={t("Entra para agendar citas, calificar y guardar a tus profesionales favoritos.")}>
      {session && <Button title={t("Mis favoritos")} icon="heart-outline" variant="outline" onPress={() => router.push("/favoritos")} />}
      <ReferralCard />
      <Card>
        <H2>{pro ? t("Tu perfil profesional") : t("¿Eres profesional?")}</H2>
        <Muted>
          {pro
            ? t("Tu agenda, servicios, horarios y fotos están en la app Akos Pro (con esta misma cuenta) o en la web.")
            : t("Abogados, electricistas, panaderías, wedding planners… Aparece en el mapa y recibe citas gratis con Akos Pro.")}
        </Muted>
        <Button
          title={t("Descargar Akos Pro")}
          variant="dark"
          icon="download-outline"
          onPress={() => Linking.openURL(`market://details?id=${PRO_APP}`).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PRO_APP}`))}
        />
        <Button title={t("Abrir en la web")} variant="outline" onPress={() => WebBrowser.openBrowserAsync(`${proUrl()}${pro ? "/profesional" : ""}`)} />
      </Card>
    </ProfileScreen>
  );
}
