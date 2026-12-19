import { NotificationsScreen } from "@akos/shared";
import { useRouter } from "expo-router";

export default function Notifications() {
  const router = useRouter();
  return (
    <NotificationsScreen
      onOpen={(url) => {
        if (url === "/profesional/agenda") router.push("/");
        else if (url === "/profesional/resenas") router.push("/resenas");
        else if (url === "/profesional/perfil") router.push("/perfil");
        else if (url === "/profesional/plan") router.push("/plan");
        else if (url === "/profesional/creditos") router.push("/creditos");
        else if (url === "/profesional/promociones") router.push("/promociones");
      }}
    />
  );
}
