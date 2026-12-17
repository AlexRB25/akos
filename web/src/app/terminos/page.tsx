import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = { title: "Términos y condiciones" };

// Borrador: revisarlo con un abogado antes de publicar.
export default function Terms() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12 text-sm leading-relaxed [&_h2]:mt-6 [&_h2]:mb-2 [&_p]:mt-2">
        <h1>Términos y condiciones</h1>
        <p className="notice mt-4">Borrador. Debe revisarlo un abogado antes de publicar.</p>
        <h2>1. Qué es Akos</h2>
        <p>
          Akos es una plataforma que conecta a usuarios con profesionales y negocios de servicios (abogados, electricistas, panaderías,
          organizadores de eventos y otros). Los profesionales son independientes y son responsables de sus servicios, precios, horarios,
          permisos y del trato con sus clientes. Akos no presta los servicios ni garantiza su resultado.
        </p>
        <h2>2. Citas</h2>
        <p>
          Al agendar envías una solicitud que el profesional puede aceptar o rechazar. Te comprometes a asistir o a cancelar desde la
          plataforma antes de la hora. El pago del servicio se hace directamente con el profesional. En servicios a domicilio debes dar una
          dirección correcta y estar ahí a la hora acordada.
        </p>
        <h2>3. Reseñas</h2>
        <p>Solo se puede calificar una cita terminada. No se permiten reseñas falsas, ofensivas o con datos personales de terceros; Akos puede ocultarlas.</p>
        <h2>4. Profesionales y suscripciones</h2>
        <p>
          El registro de profesionales es gratuito. El plan de pago se cobra con Stripe y se renueva automáticamente hasta que se cancela;
          al cancelar sigue activo hasta el final del periodo pagado. La información del perfil (incluida la cédula o licencia) debe ser
          verdadera.
        </p>
        <h2>5. Cuentas</h2>
        <p>Podemos suspender cuentas o perfiles que hagan mal uso de la plataforma. Puedes borrar tu cuenta en cualquier momento desde tu perfil.</p>
      </main>
      <SiteFooter />
    </>
  );
}
