import { Avatar, Button, C, Card, dateShort, dbError, Empty, ErrorText, Field, Loading, Muted, Row, Screen, Sheet, Stars, supabase, t, TranslatedText, useSession, type ReviewCard } from "@akos/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";

/** Reseñas de mis clientes; se pueden responder (la respuesta es pública). */
export default function Reviews() {
  const { pro } = useSession();
  const [rows, setRows] = useState<ReviewCard[] | null>(null);
  const [replying, setReplying] = useState<{ row: ReviewCard; text: string } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("review_cards").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false }).limit(200);
    setRows((data ?? []) as ReviewCard[]);
  }, [pro]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!pro || !rows) return <Loading />;
  return (
    <Screen>
      <Card>
        <Stars value={pro.rating_avg} count={pro.rating_count} size={20} />
        <Muted>{t("Responde con amabilidad: tu respuesta la ven todos en tu perfil.")}</Muted>
      </Card>
      {rows.length === 0 && <Empty title={t("Aún no tienes reseñas")}>{t("Cuando termines una cita, tu cliente podrá calificarte.")}</Empty>}
      {rows.map((r) => (
        <Card key={r.id}>
          <Row>
            <Avatar path={r.client_avatar} name={r.client_name} size={34} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "600", color: C.text }}>{r.client_name}</Text>
              <Muted>
                {dateShort(r.created_at)}
                {r.service_name ? ` · ${r.service_name}` : ""}
              </Muted>
            </View>
            <Text style={{ color: C.gold }}>{"★".repeat(r.rating)}</Text>
          </Row>
          {!!r.comment && <TranslatedText kind="review" id={r.id} field="comment" text={r.comment} style={{ color: C.text }} note />}
          {!!r.reply && (
            <View style={{ backgroundColor: C.background, borderRadius: 10, padding: 10 }}>
              <Text style={{ fontWeight: "600", color: C.text, fontSize: 12 }}>{t("Tu respuesta")}</Text>
              <Muted>{r.reply}</Muted>
            </View>
          )}
          <Button small variant="outline" title={r.reply ? t("Editar respuesta") : t("Responder")} onPress={() => setReplying({ row: r, text: r.reply })} />
        </Card>
      ))}
      <Sheet visible={replying !== null} title={t("Responder reseña")} onClose={() => setReplying(null)}>
        {replying && (
          <>
            <Muted>
              {replying.row.client_name}: {replying.row.comment || "★".repeat(replying.row.rating)}
            </Muted>
            <Field multiline value={replying.text} onChangeText={(text) => setReplying({ ...replying, text })} placeholder={t("¡Gracias por tu visita!…")} />
            <ErrorText>{error}</ErrorText>
            <Button
              title={t("Publicar respuesta")}
              onPress={async () => {
                setError("");
                const { error } = await supabase().rpc("reply_review", { p_id: replying.row.id, p_reply: replying.text.trim() });
                if (error) return setError(dbError(error));
                setReplying(null);
                await load();
              }}
            />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
