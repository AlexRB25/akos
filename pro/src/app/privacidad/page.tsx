import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = { title: "Aviso de privacidad" };

// Borrador: revisarlo con un abogado antes de publicar (LFPDPPP en México).
export default function Privacy() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12 text-sm leading-relaxed [&_h2]:mt-6 [&_h2]:mb-2 [&_p]:mt-2">
        <h1>Aviso de privacidad</h1>
        <p className="notice mt-4">Borrador. Debe revisarlo un abogado antes de publicar.</p>
        <h2>Datos que recabamos</h2>
        <p>
          Nombre, correo, teléfono y foto de perfil; tus citas, favoritos y reseñas; tu ubicación solo cuando la compartes para buscar
          profesionales cercanos (no la guardamos, salvo la dirección de una cita a domicilio). De los profesionales, además, los datos de su
          perfil público, su ubicación y su cédula o licencia si la registran.
        </p>
        <h2>Para qué los usamos</h2>
        <p>
          Para agendar tus citas, avisarte de cambios y recordatorios, mostrar tus reseñas con tu primer nombre y permitir que el profesional
          con quien agendas vea tu nombre y teléfono para atenderte.
        </p>
        <h2>Con quién los compartimos</h2>
        <p>Con el profesional con quien agendas. Los pagos de suscripción de los profesionales los procesa Stripe; no guardamos datos de tarjetas.</p>
        <h2>Tus derechos</h2>
        <p>
          Puedes corregir tus datos en tu perfil o borrar tu cuenta y sus datos desde ahí mismo o en{" "}
          <a className="font-semibold text-brand" href="/eliminar-cuenta">
            Eliminar mi cuenta
          </a>
          .
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
