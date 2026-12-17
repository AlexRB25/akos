import { sendPendingPushes } from "@/lib/push";
import { adminClient, fail, isCron } from "@/lib/server";

/**
 * Tareas periódicas: run_jobs (recordatorios, solicitudes vencidas, citas que se completan solas) y envío de los push
 * pendientes. Vercel Hobby solo permite un cron al día (vercel.json); para correrlo cada hora usa un cron externo
 * (p. ej. cron-job.org) con el encabezado "Authorization: Bearer <CRON_SECRET>".
 */
async function run(request: Request) {
  if (!isCron(request)) return fail(401, "No autorizado.");
  const { data, error } = await adminClient().rpc("run_jobs");
  if (error) return fail(500, error.message);
  return Response.json({ jobs: data, pushed: await sendPendingPushes() });
}

export const GET = run;
export const POST = run;
