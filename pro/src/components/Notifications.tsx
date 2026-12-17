"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dateTime } from "@/lib/format";
import { USUARIOS_URL } from "@/lib/links";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import type { Notification } from "@/lib/types";
import { ActionButton, Empty, PageHeader, Spinner } from "./ui";

/** Lista de avisos del usuario; al abrir uno se marca leído y se va a su pantalla. */
export function NotificationsPage() {
  const router = useRouter();
  const { session } = useSession();
  const [items, setItems] = useState<Notification[] | null>(null);

  useEffect(() => {
    if (!session) return;
    supabase()
      .from("notifications")
      .select("*")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data }) => setItems((data ?? []) as Notification[]));
  }, [session]);

  async function markAll() {
    if (!session) return;
    await supabase().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.user.id).is("read_at", null);
    setItems((items ?? []).map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
  }

  return (
    <>
      <PageHeader
        title="Notificaciones"
        actions={items?.some((n) => !n.read_at) && <ActionButton onAction={markAll}>Marcar todo como leído</ActionButton>}
      />
      {items === null ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty title="No tienes avisos">Aquí te avisamos de tus citas y calificaciones.</Empty>
      ) : (
        <ul className="card divide-y divide-line p-0">
          {items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className={`flex w-full cursor-pointer gap-3 px-5 py-4 text-left hover:bg-paper ${n.read_at ? "" : "bg-brand-soft/40"}`}
                onClick={async () => {
                  if (!n.read_at) await supabase().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
                  const url = String(n.data?.url ?? "");
                  // Los avisos del panel profesional viven en el otro sitio (y al revés).
                  if (url && !url.startsWith("/profesional")) window.open(`${USUARIOS_URL}${url}`, "_self");
                  else if (url) router.push(url);
                  else setItems(items.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
                }}
              >
                <Bell className={`mt-0.5 size-4 shrink-0 ${n.read_at ? "text-muted" : "text-brand"}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{n.title}</span>
                  {n.body && <span className="block text-sm text-muted">{n.body}</span>}
                  <span className="mt-1 block text-xs text-muted">{dateTime(n.created_at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
