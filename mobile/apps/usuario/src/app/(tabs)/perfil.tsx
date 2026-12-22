import { Button, Card, H2, Muted, ProfileScreen, proUrl, ReferralCard, useSession } from "@akos/shared";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";

const PRO_APP = "com.akos.pro";

export default function ProfileTab() {
  const { pro, session } = useSession();
  const router = useRouter();
  return (
    <ProfileScreen signedOut="Entra para agendar citas, calificar y guardar a tus profesionales favoritos.">
      {session && <Button title="Mis favoritos" icon="heart-outline" variant="outline" onPress={() => router.push("/favoritos")} />}
      <ReferralCard />
      <Card>
        <H2>{pro ? "Tu perfil profesional" : "¿Eres profesional?"}</H2>
        <Muted>
          {pro
            ? "Tu agenda, servicios, horarios y fotos están en la app Akos Pro (con esta misma cuenta) o en la web."
            : "Abogados, electricistas, panaderías, wedding planners… Aparece en el mapa y recibe citas gratis con Akos Pro."}
        </Muted>
        <Button
          title="Descargar Akos Pro"
          variant="dark"
          icon="download-outline"
          onPress={() => Linking.openURL(`market://details?id=${PRO_APP}`).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PRO_APP}`))}
        />
        <Button title="Abrir en la web" variant="outline" onPress={() => WebBrowser.openBrowserAsync(`${proUrl()}${pro ? "/profesional" : ""}`)} />
      </Card>
    </ProfileScreen>
  );
}
