import { sendPendingPushes } from "@/lib/push";
import { fail, isCron } from "@/lib/server";

/**
 * Manda como push los avisos pendientes. Lo llama un Database Webhook de Supabase en INSERT de public.notifications
 * (encabezado x-cron-secret: CRON_SECRET), así cada aviso llega en segundos.
 */
export async function POST(request: Request) {
  if (!isCron(request)) return fail(401, "No autorizado.");
  return Response.json({ sent: await sendPendingPushes() });
}
