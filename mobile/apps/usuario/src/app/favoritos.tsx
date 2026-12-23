import { Ionicons } from "@expo/vector-icons";
import { Button, C, Empty, Loading, Screen, supabase, t, useSession, type ProCard } from "@akos/shared";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable } from "react-native";

import { ProRow } from "@/components/ProRow";

/** Profesionales guardados con el corazón. */
export default function Favorites() {
  const { session, loading } = useSession();
  const router = useRouter();
  const [rows, setRows] = useState<ProCard[] | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    const db = supabase();
    const { data } = await db.from("favorites").select("pro_id").eq("user_id", session.user.id).order("created_at", { ascending: false });
    const ids = (data ?? []).map((row: { pro_id: string }) => row.pro_id);
    if (!ids.length) return setRows([]);
    const { data: pros } = await db.from("pro_cards").select("*").in("id", ids);
    const byId = new Map(((pros ?? []) as ProCard[]).map((p) => [p.id, p]));
    setRows(ids.map((id) => byId.get(id)).filter((p): p is ProCard => Boolean(p)));
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading) return <Loading />;
  if (!session)
    return (
      <Screen>
        <Empty title={t("Guarda a tus profesionales")}>{t("Entra y toca el corazón en un perfil para tenerlo a la mano.")}</Empty>
        <Button title={t("Entrar")} onPress={() => router.push("/entrar")} />
      </Screen>
    );
  if (!rows) return <Loading />;
  return (
    <Screen>
      {rows.length === 0 && <Empty title={t("Aún no tienes favoritos")}>{t("Toca el corazón en el perfil de un profesional.")}</Empty>}
      {rows.map((p) => (
        <ProRow
          key={p.id}
          row={p}
          onPress={() => router.push({ pathname: "/pro/[id]", params: { id: p.id } })}
          right={
            <Pressable
              hitSlop={10}
              accessibilityLabel={t("Quitar de favoritos")}
              onPress={async () => {
                await supabase().from("favorites").delete().eq("user_id", session.user.id).eq("pro_id", p.id);
                setRows(rows.filter((row) => row.id !== p.id));
              }}
            >
              <Ionicons name="heart" size={22} color={C.brand} />
            </Pressable>
          }
        />
      ))}
    </Screen>
  );
}
