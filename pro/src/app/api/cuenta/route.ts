import { adminClient, caller, fail } from "@/lib/server";

/** Borra la cuenta de quien llama y todo lo que cuelga de ella (su perfil profesional incluido). */
export async function DELETE(request: Request) {
  const me = await caller(request);
  if (!me) return fail(401, "Inicia sesión.");
  const db = adminClient();
  const { data: pro } = await db.from("pros").select("id").eq("owner_id", me.user.id).maybeSingle();
  if (pro) {
    const { data: billing } = await db.from("billing").select("status").eq("pro_id", pro.id).maybeSingle();
    if (billing && ["active", "trialing", "past_due"].includes(billing.status)) {
      return fail(409, "Cancela primero tu suscripción desde «Plan».");
    }
  }
  const { error } = await db.auth.admin.deleteUser(me.user.id);
  if (error) return fail(500, error.message);
  return Response.json({ deleted: true });
}
