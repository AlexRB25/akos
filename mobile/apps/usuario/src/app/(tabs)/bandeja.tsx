import { Button, Empty, NotificationsScreen, Screen, t, useSession } from "@akos/shared";
import { useRouter } from "expo-router";

/** Bandeja: avisos de tus citas (aceptadas, recordatorios, cambios). */
export default function Inbox() {
  const { session } = useSession();
  const router = useRouter();
  if (!session)
    return (
      <Screen>
        <Empty title={t("Tu bandeja")}>{t("Entra para ver los avisos de tus citas.")}</Empty>
        <Button title={t("Entrar")} onPress={() => router.push("/entrar")} />
      </Screen>
    );
  return <NotificationsScreen onOpen={(url) => url === "/panel/citas" && router.push("/citas")} />;
}
