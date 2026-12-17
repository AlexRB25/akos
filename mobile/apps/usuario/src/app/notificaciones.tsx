import { NotificationsScreen } from "@akos/shared";
import { useRouter } from "expo-router";

export default function Notifications() {
  const router = useRouter();
  return <NotificationsScreen onOpen={(url) => url === "/panel/citas" && router.push("/citas")} />;
}
