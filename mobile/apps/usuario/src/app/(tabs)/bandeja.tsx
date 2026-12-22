import { Button, Empty, NotificationsScreen, Screen, useSession } from "@akos/shared";
import { useRouter } from "expo-router";

/** Bandeja: avisos de tus citas (aceptadas, recordatorios, cambios). */
export default function Inbox() {
  const { session } = useSession();
  const router = useRouter();
  if (!session)
    return (
      <Screen>
        <Empty title="Tu bandeja">Entra para ver los avisos de tus citas.</Empty>
        <Button title="Entrar" onPress={() => router.push("/entrar")} />
      </Screen>
    );
  return <NotificationsScreen onOpen={(url) => url === "/panel/citas" && router.push("/citas")} />;
}
