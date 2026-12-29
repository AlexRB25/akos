import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { DeleteAccount } from "./DeleteAccount";

export const metadata = { title: "Eliminar mi cuenta" };

/** Página pública para borrar la cuenta y sus datos (la pide Google Play). */
export default function DeleteAccountPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12 text-sm leading-relaxed [&_h2]:mt-6 [&_h2]:mb-2 [&_p]:mt-2 [&_li]:mt-1">
        <h1>Eliminar mi cuenta de Akos</h1>
        <p>Puedes borrar tu cuenta y sus datos cuando quieras, sin costo.</p>
        <h2>Desde la app</h2>
        <ol className="list-decimal pl-5">
          <li>Abre Akos e inicia sesión.</li>
          <li>Entra a la pestaña «Perfil».</li>
          <li>Toca «Borrar mi cuenta» (hasta abajo) y confírmalo.</li>
        </ol>
        <h2>Desde esta página</h2>
        <DeleteAccount />
        <h2>Qué se borra</h2>
        <p>Se borran de inmediato tu cuenta, tus citas, tus favoritos, tus reseñas y, si tienes, tu perfil profesional. No se puede deshacer.</p>
        <p>
          Si tienes una suscripción de pago activa, primero cancélala en «Plan» → «Administrar o cancelar plan». Los comprobantes de pago
          los conserva Stripe por obligación fiscal; nosotros no guardamos datos de tarjetas.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
