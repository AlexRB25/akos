import { adminClient } from "./server";

// Server-only: sends the pending rows of `notifications` as Expo push notifications.
// https://docs.expo.dev/push-notifications/sending-notifications/

type Pending = { id: string; user_id: string; title: string; body: string; data: Record<string, unknown> };

/** Los avisos con url /profesional… van a la app Akos Pro; los demás a la app Akos (misma regla en mobile/shared). */
export const appFor = (data: Record<string, unknown>) =>
  String(data.url ?? "").startsWith("/profesional") ? "profesional" : "usuario";

/** Sends every notification of the last day not pushed yet (up to 500 per call) and marks them pushed. */
export async function sendPendingPushes(): Promise<number> {
  const db = adminClient();
  const { data: pending, error } = await db
    .from("notifications")
    .select("id, user_id, title, body, data")
    .is("pushed_at", null)
    .gte("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString())
    .order("created_at")
    .limit(500);
  if (error) throw new Error(error.message);
  if (!pending?.length) return 0;

  const users = [...new Set(pending.map((row) => row.user_id))];
  const { data: tokens } = await db.from("push_tokens").select("token, user_id, app").in("user_id", users);
  const byUser = new Map<string, { token: string; app: string }[]>();
  for (const row of tokens ?? []) byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row]);

  const messages = (pending as Pending[]).flatMap((row) =>
    (byUser.get(row.user_id) ?? []).filter((t) => t.app === appFor(row.data)).map(({ token }) => ({
      to: token,
      title: row.title,
      body: row.body,
      data: { ...row.data, notification_id: row.id },
      sound: "default",
    })),
  );

  const dead: string[] = [];
  // Expo takes up to 100 messages per request.
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(chunk),
    });
    const result = await response.json().catch(() => null);
    (result?.data ?? []).forEach((ticket: { status: string; details?: { error?: string } }, index: number) => {
      // The app was uninstalled or the token expired: stop sending to it.
      if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") dead.push(chunk[index].to);
    });
  }
  if (dead.length) await db.from("push_tokens").delete().in("token", dead);
  await db.from("notifications").update({ pushed_at: new Date().toISOString() }).in("id", pending.map((row) => row.id));
  return messages.length;
}
