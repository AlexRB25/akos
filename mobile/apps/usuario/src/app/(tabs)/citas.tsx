import { Ionicons } from "@expo/vector-icons";
import {
  Avatar,
  Button,
  C,
  Card,
  Chip,
  dateTime,
  dbError,
  Empty,
  ErrorText,
  Field,
  Loading,
  MODE_ICON,
  MODE_LABEL,
  money,
  Muted,
  Pill,
  priceLabel,
  Row,
  Screen,
  Sheet,
  StarInput,
  STATUS_LABEL,
  STATUS_TONE,
  supabase,
  t,
  time,
  useSession,
  whatsappNumber,
  type Appointment,
  type ProCard,
  type Review,
} from "@akos/shared";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

type ProInfo = Pick<ProCard, "id" | "name" | "avatar_path" | "timezone" | "whatsapp" | "phone" | "address" | "city" | "lat" | "lng" | "show_exact_location">;
type Row_ = Appointment & { pro: ProInfo | null; review: Review | null };

const ACTIVE = ["pendiente", "aceptada"];

/** Citas del usuario: por venir (pendientes y confirmadas) e historial, con sus acciones. */
export default function Appointments() {
  const { session, loading } = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ nueva?: string }>();
  const [tab, setTab] = useState<"proximas" | "historial">("proximas");
  const [rows, setRows] = useState<Row_[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState<Row_ | null>(null);
  const [reason, setReason] = useState("");
  const [rating, setRating] = useState<{ row: Row_; stars: number; comment: string } | null>(null);
  const [error, setError] = useState("");
  // Momento de la última carga (las acciones que dependen de la hora se calculan con él).
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    if (!session) return;
    const db = supabase();
    const { data } = await db.from("appointments").select("*").eq("client_id", session.user.id).order("starts_at", { ascending: false }).limit(200);
    const appointments = (data ?? []) as Appointment[];
    const proIds = [...new Set(appointments.map((a) => a.pro_id))];
    const [pros, reviews] = await Promise.all([
      proIds.length
        ? db.from("pro_cards").select("id, name, avatar_path, timezone, whatsapp, phone, address, city, lat, lng, show_exact_location").in("id", proIds)
        : Promise.resolve({ data: [] }),
      appointments.length ? db.from("reviews").select("*").eq("client_id", session.user.id) : Promise.resolve({ data: [] }),
    ]);
    const byPro = new Map(((pros.data ?? []) as ProInfo[]).map((p) => [p.id, p]));
    const byAppt = new Map(((reviews.data ?? []) as Review[]).map((r) => [r.appointment_id, r]));
    setNow(Date.now());
    setRows(appointments.map((a) => ({ ...a, pro: byPro.get(a.pro_id) ?? null, review: byAppt.get(a.id) ?? null })));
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
        <Empty title={t("Entra para ver tus citas")}>{t("Agenda con profesionales cerca de ti y recibe avisos cuando te confirmen.")}</Empty>
        <Button title={t("Entrar")} onPress={() => router.push("/entrar")} />
      </Screen>
    );
  if (!rows) return <Loading />;

  const upcoming = rows.filter((a) => ACTIVE.includes(a.status)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const history = rows.filter((a) => !ACTIVE.includes(a.status));
  const list = tab === "proximas" ? upcoming : history;
  const run = async (fn: string, args: Record<string, unknown>) => {
    const { error } = await supabase().rpc(fn, args);
    if (error) Alert.alert(t("No se pudo"), dbError(error));
    await load();
    return !error;
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        {params.nueva === "1" && (
          <Card style={{ borderColor: C.money, backgroundColor: C.moneySoft }}>
            <Text style={{ color: C.money, fontWeight: "700" }}>{t("¡Listo! Tu cita quedó registrada.")}</Text>
            <Muted>{t("Te avisamos cuando el profesional la confirme.")}</Muted>
          </Card>
        )}
        <Row>
          <Chip label={t("Próximas ({n})", { n: upcoming.length })} on={tab === "proximas"} onPress={() => setTab("proximas")} />
          <Chip label={t("Historial")} on={tab === "historial"} onPress={() => setTab("historial")} />
        </Row>
        {list.length === 0 && (
          <Empty title={tab === "proximas" ? t("No tienes citas por venir") : t("Aún no hay historial")}>
            {tab === "proximas" ? t("Busca un profesional en Explorar y agenda.") : undefined}
          </Empty>
        )}
        {list.map((a) => {
          const tz = a.pro?.timezone;
          const canAttend = a.status === "aceptada" && !a.client_attended_at && now >= new Date(a.starts_at).getTime() - 30 * 60000;
          return (
            <Card key={a.id}>
              <Pressable onPress={() => router.push({ pathname: "/pro/[id]", params: { id: a.pro_id } })}>
                <Row>
                  <Avatar path={a.pro?.avatar_path} name={a.pro?.name ?? "?"} size={42} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: C.text }}>{a.pro?.name ?? t("Profesional")}</Text>
                    <Muted>{a.service_name}</Muted>
                  </View>
                  <Pill label={t(STATUS_LABEL[a.status])} tone={STATUS_TONE[a.status]} />
                </Row>
              </Pressable>
              <Text style={{ color: C.text, fontWeight: "600", textTransform: "capitalize" }}>{dateTime(a.starts_at, tz)}</Text>
              <Muted>
                {MODE_ICON[a.mode]} {t(MODE_LABEL[a.mode])}
                {a.mode === "domicilio" && a.address ? ` · ${a.address}` : ""}
                {a.mode === "local" && a.pro?.show_exact_location ? ` · ${[a.pro.address, a.pro.city].filter(Boolean).join(", ")}` : ""}
                {" · "}
                {a.final_price != null ? money(a.final_price) : priceLabel(a.price_type, a.price)}
              </Muted>
              {a.status === "pendiente" && a.respond_by && <Muted>{t("Esperando respuesta (a más tardar {hora}).", { hora: time(a.respond_by, tz) })}</Muted>}
              {!!a.pro_message && (
                <View style={{ backgroundColor: C.background, borderRadius: 10, padding: 10 }}>
                  <Text style={{ fontWeight: "600", color: C.text, fontSize: 12 }}>{t("Mensaje del profesional")}</Text>
                  <Text style={{ color: C.text }}>{a.pro_message}</Text>
                </View>
              )}
              {a.status === "cancelada" && !!a.cancel_reason && <Muted>{t("Motivo: {motivo}", { motivo: a.cancel_reason })}</Muted>}
              {a.client_attended_at && a.status === "aceptada" && <Pill label={t("Marcaste que llegaste")} tone="ok" />}
              {a.review && (
                <Muted>
                  {t("Tu calificación:")} <Text style={{ color: C.gold }}>{"★".repeat(a.review.rating)}</Text> {a.review.comment}
                </Muted>
              )}
              <Row style={{ flexWrap: "wrap" }}>
                {canAttend && <Button small title={t("Ya estoy aquí / asistí")} icon="checkmark-circle-outline" onPress={() => run("confirm_attendance", { p_id: a.id })} />}
                {a.status === "completada" && (
                  <Button
                    small
                    title={a.review ? t("Editar calificación") : t("Calificar")}
                    icon="star-outline"
                    variant={a.review ? "outline" : "primary"}
                    onPress={() => setRating({ row: a, stars: a.review?.rating ?? 5, comment: a.review?.comment ?? "" })}
                  />
                )}
                {ACTIVE.includes(a.status) && !!a.pro?.whatsapp && (
                  <Button small title="WhatsApp" icon="logo-whatsapp" variant="outline" onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber(a.pro!.whatsapp)}`)} />
                )}
                {a.status === "aceptada" && a.mode === "local" && a.pro?.show_exact_location && (
                  <Button
                    small
                    title={t("Cómo llegar")}
                    icon="navigate-outline"
                    variant="outline"
                    onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${a.pro!.lat},${a.pro!.lng}`)}
                  />
                )}
                {ACTIVE.includes(a.status) && new Date(a.starts_at).getTime() > now && (
                  <Button small title={t("Cancelar")} variant="danger" onPress={() => setCancelling(a)} />
                )}
                {!ACTIVE.includes(a.status) && (
                  <Button small title={t("Agendar otra vez")} variant="outline" onPress={() => router.push({ pathname: "/agendar/[id]", params: { id: a.pro_id, ...(a.service_id ? { servicio: a.service_id } : {}) } })} />
                )}
              </Row>
            </Card>
          );
        })}
        <Pressable onPress={() => router.push("/notificaciones")} style={{ alignSelf: "center", padding: 8 }}>
          <Row>
            <Ionicons name="notifications-outline" size={16} color={C.muted} />
            <Muted>{t("Ver notificaciones")}</Muted>
          </Row>
        </Pressable>
      </ScrollView>

      <Sheet visible={cancelling !== null} title={t("Cancelar cita")} onClose={() => setCancelling(null)}>
        <Muted>{t("Le avisamos al profesional. Si quieres, dile por qué.")}</Muted>
        <Field placeholder={t("Motivo (opcional)")} value={reason} onChangeText={setReason} />
        <Button
          title={t("Cancelar la cita")}
          variant="danger"
          onPress={async () => {
            if (!cancelling) return;
            if (await run("cancel_appointment", { p_id: cancelling.id, p_reason: reason.trim() })) {
              setCancelling(null);
              setReason("");
            }
          }}
        />
      </Sheet>

      <Sheet visible={rating !== null} title={t("Califica tu cita")} onClose={() => setRating(null)}>
        {rating && (
          <>
            <Muted>
              {rating.row.pro?.name} · {rating.row.service_name}
            </Muted>
            <StarInput value={rating.stars} onChange={(stars) => setRating({ ...rating, stars })} />
            <Field multiline placeholder={t("Cuéntales a otros cómo te fue (opcional)")} value={rating.comment} onChangeText={(comment) => setRating({ ...rating, comment })} />
            <ErrorText>{error}</ErrorText>
            <Button
              title={t("Enviar calificación")}
              onPress={async () => {
                setError("");
                const { error } = await supabase().rpc("rate_appointment", { p_id: rating.row.id, p_rating: rating.stars, p_comment: rating.comment.trim() });
                if (error) return setError(dbError(error));
                setRating(null);
                await load();
              }}
            />
          </>
        )}
      </Sheet>
    </>
  );
}
