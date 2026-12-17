import { Button, Card, dateShort, H2, Muted, Pill, ProfileScreen, useSession, proUrl } from "@akos/shared";
import * as WebBrowser from "expo-web-browser";

/** Plan, panel web y la cuenta (datos, notificaciones, salir, borrar). */
export default function More() {
  const { pro, reload } = useSession();
  const paid = pro && pro.plan !== "free" && (!pro.plan_until || new Date(pro.plan_until) > new Date());
  return (
    <ProfileScreen signedOut="Entra para administrar tu perfil profesional.">
      <Card>
        <H2>Tu plan</H2>
        <Pill label={paid ? "Pro · Destacado" : "Gratis"} tone={paid ? "brand" : "muted"} />
        <Muted>
          {paid
            ? `Apareces primero en las búsquedas${pro?.plan_until ? ` · se renueva el ${dateShort(pro.plan_until)}` : ""}.`
            : "Con el plan Pro apareces primero en las búsquedas de tu zona, con insignia de destacado."}
        </Muted>
        <Button
          title={paid ? "Administrar suscripción" : "Mejorar a Pro"}
          variant={paid ? "outline" : "primary"}
          onPress={async () => {
            // El pago se hace en la web (Stripe); al volver se recarga el plan.
            await WebBrowser.openBrowserAsync(`${proUrl()}/profesional/plan`);
            await reload();
          }}
        />
      </Card>
      <Button title="Abrir el panel web" variant="outline" icon="desktop-outline" onPress={() => WebBrowser.openBrowserAsync(`${proUrl()}/profesional`)} />
    </ProfileScreen>
  );
}
