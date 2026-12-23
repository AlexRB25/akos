import { Ionicons } from "@expo/vector-icons";
import {
  Button,
  C,
  Card,
  dateLong,
  dbError,
  Empty,
  ErrorText,
  Field,
  Loading,
  MODE_ICON,
  MODE_LABEL,
  Muted,
  Pill,
  priceLabel,
  Row,
  Sheet,
  STATUS_LABEL,
  STATUS_TONE,
  supabase,
  t,
  time,
  trialState,
  useSession,
  whatsappNumber,
  ymd,
  type Appointment,
} from "@akos/shared";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

type Answer = { row: Appointment; accept: boolean; message: string };
type Finish = { row: Appointment; price: string };

/** Agenda: solicitudes por responder, citas por cerrar y próximas por día. */
export default function Agenda() {
  const { pro } = useSession();
  const router = useRouter();
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [cancel, setCancel] = useState<{ row: Appointment; reason: string } | null>(null);
  const [error, setError] = useState("");
  // Momento de la última carga: separa solicitudes, por cerrar y próximas.
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    if (!pro) return;
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const { data } = await supabase()
      .from("appointments")
      .select("*")
      .eq("pro_id", pro.id)
      .in("status", ["pendiente", "aceptada"])
      .gte("starts_at", since)
      .order("starts_at")
      .limit(300);
    setNow(Date.now());
    setRows((data ?? []) as Appointment[]);
  }, [pro]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!pro || !rows) return <Loading />;
  const tz = pro.timezone;
  const pending = rows.filter((a) => a.status === "pendiente" && new Date(a.starts_at).getTime() > now);
  const toClose = rows.filter((a) => a.status === "aceptada" && new Date(a.starts_at).getTime() <= now + 30 * 60000);
  const upcoming = rows.filter((a) => a.status === "aceptada" && new Date(a.starts_at).getTime() > now + 30 * 60000);
  const byDay = new Map<string, Appointment[]>();
  for (const a of upcoming) {
    const day = ymd(new Date(a.starts_at), tz);
    byDay.set(day, [...(byDay.get(day) ?? []), a]);
  }

  const rpc = async (fn: string, args: Record<string, unknown>) => {
    setError("");
    const { error } = await supabase().rpc(fn, args);
    if (error) {
      setError(dbError(error));
      return false;
    }
    await load();
    return true;
  };

  const card = (a: Appointment, actions: React.ReactNode) => (
    <Card key={a.id}>
      <Row style={{ justifyContent: "space-between" }}>
        <Text style={{ fontWeight: "800", color: C.text, fontSize: 16 }}>{time(a.starts_at, tz)}</Text>
        <Pill label={a.client_attended_at && a.status === "aceptada" ? t("Llegó") : t(STATUS_LABEL[a.status])} tone={a.client_attended_at ? "ok" : STATUS_TONE[a.status]} />
      </Row>
      <Text style={{ fontWeight: "700", color: C.text }}>{a.client_name || t("Cliente")}</Text>
      <Muted>
        {a.service_name || t("Cita")} · {priceLabel(a.price_type, a.price)} · {MODE_ICON[a.mode]} {t(MODE_LABEL[a.mode])}
      </Muted>
      {a.mode === "domicilio" && !!a.address && (
        <Pressable onPress={() => a.lat != null && Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}`)}>
          <Muted style={{ color: C.info }}>🏠 {a.address}</Muted>
        </Pressable>
      )}
      {!!a.notes && <Muted>📝 {a.notes}</Muted>}
      {!!a.pro_message && <Muted>{t("Tu mensaje: {mensaje}", { mensaje: a.pro_message })}</Muted>}
      <Row style={{ flexWrap: "wrap" }}>
        {actions}
        {!!a.client_phone && <Button small title="WhatsApp" icon="logo-whatsapp" variant="outline" onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber(a.client_phone)}`)} />}
      </Row>
    </Card>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 96 }}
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
        {(pro.suspended || !pro.active) && (
          <Card style={{ borderColor: C.danger, backgroundColor: C.dangerSoft }}>
            <Text style={{ color: C.danger, fontWeight: "700" }}>{pro.suspended ? t("Tu perfil está suspendido") : t("Tu perfil está en pausa")}</Text>
            <Muted>{pro.suspended ? t("No apareces en el mapa. Escríbenos a soporte para revisarlo.") : t("No apareces en el mapa ni recibes citas. Actívalo en Mi perfil.")}</Muted>
          </Card>
        )}
        <TrialBanner />
        <ErrorText>{error}</ErrorText>

        {pending.length > 0 && <Text style={{ fontWeight: "800", fontSize: 17, color: C.text }}>{t("Solicitudes ({n})", { n: pending.length })}</Text>}
        {pending.map((a) =>
          card(
            a,
            <>
              <Text style={{ width: "100%", color: C.text, fontWeight: "600", textTransform: "capitalize" }}>{dateLong(a.starts_at, tz)}</Text>
              {a.respond_by && <Muted style={{ width: "100%" }}>{t("Responde antes de las {hora} o vence.", { hora: time(a.respond_by, tz) })}</Muted>}
              <Button small title={t("Aceptar")} icon="checkmark" onPress={() => setAnswer({ row: a, accept: true, message: "" })} />
              <Button small title={t("Rechazar")} variant="danger" onPress={() => setAnswer({ row: a, accept: false, message: "" })} />
            </>,
          ),
        )}

        {toClose.length > 0 && <Text style={{ fontWeight: "800", fontSize: 17, color: C.text }}>{t("Por cerrar")}</Text>}
        {toClose.map((a) =>
          card(
            a,
            <>
              <Text style={{ width: "100%", color: C.muted, textTransform: "capitalize" }}>{dateLong(a.starts_at, tz)}</Text>
              <Button small title={t("Terminar")} icon="checkmark-done" onPress={() => setFinish({ row: a, price: a.price != null ? String(a.price) : "" })} />
              {!a.client_attended_at && (
                <Button
                  small
                  title={t("No asistió")}
                  variant="danger"
                  onPress={() =>
                    Alert.alert(t("¿No llegó?"), a.client_name ? t("{nombre} no asistió a su cita.", { nombre: a.client_name }) : t("El cliente no asistió a su cita."), [
                      { text: t("Volver") },
                      { text: t("Marcar"), style: "destructive", onPress: () => void rpc("finish_appointment", { p_id: a.id, p_status: "no_asistio" }) },
                    ])
                  }
                />
              )}
            </>,
          ),
        )}

        <Text style={{ fontWeight: "800", fontSize: 17, color: C.text }}>{t("Próximas")}</Text>
        {upcoming.length === 0 && <Empty title={t("No tienes citas confirmadas por venir")}>{t("Cuando aceptes una solicitud aparecerá aquí.")}</Empty>}
        {[...byDay.entries()].map(([day, list]) => (
          <View key={day} style={{ gap: 8 }}>
            <Text style={{ color: C.muted, fontWeight: "700", textTransform: "capitalize" }}>{dateLong(list[0].starts_at, tz)}</Text>
            {list.map((a) => card(a, <Button small title={t("Cancelar")} variant="outline" onPress={() => setCancel({ row: a, reason: "" })} />))}
          </View>
        ))}
      </ScrollView>

      <Pressable
        onPress={() => router.push("/cita-manual")}
        style={{ position: "absolute", right: 20, bottom: 20, backgroundColor: C.brand, borderRadius: 30, paddingHorizontal: 18, height: 52, flexDirection: "row", alignItems: "center", gap: 6, elevation: 4 }}
        accessibilityLabel={t("Agregar cita")}
      >
        <Ionicons name="add" size={22} color="#fff" />
        <Text style={{ color: "#fff", fontWeight: "700" }}>{t("Cita")}</Text>
      </Pressable>

      <Sheet visible={answer !== null} title={answer?.accept ? t("Aceptar cita") : t("Rechazar cita")} onClose={() => setAnswer(null)}>
        {answer && (
          <>
            <Muted>
              {answer.row.client_name} · {answer.row.service_name} · {time(answer.row.starts_at, tz)}
            </Muted>
            <Field
              multiline
              label={answer.accept ? t("Mensaje (opcional): indicaciones, enlace de videollamada, qué llevar…") : t("Motivo (opcional)")}
              value={answer.message}
              onChangeText={(message) => setAnswer({ ...answer, message })}
            />
            <ErrorText>{error}</ErrorText>
            <Button
              title={answer.accept ? t("Aceptar") : t("Rechazar")}
              variant={answer.accept ? "primary" : "danger"}
              onPress={async () => {
                if (await rpc("respond_appointment", { p_id: answer.row.id, p_accept: answer.accept, p_message: answer.message.trim() })) setAnswer(null);
              }}
            />
          </>
        )}
      </Sheet>

      <Sheet visible={finish !== null} title={t("Terminar cita")} onClose={() => setFinish(null)}>
        {finish && (
          <>
            <Muted>{t("¿Cuánto cobraste? Es solo para tus números; el pago es directo entre tú y tu cliente.")}</Muted>
            <Field label={t("Cobrado (MXN)")} keyboardType="decimal-pad" value={finish.price} onChangeText={(price) => setFinish({ ...finish, price })} />
            <ErrorText>{error}</ErrorText>
            <Button
              title={t("Terminar")}
              onPress={async () => {
                const price = finish.price.trim() ? Number(finish.price.replace(",", ".")) : null;
                if (price !== null && (Number.isNaN(price) || price < 0)) return setError(t("Escribe un monto válido."));
                if (await rpc("finish_appointment", { p_id: finish.row.id, p_status: "completada", p_final_price: price })) setFinish(null);
              }}
            />
          </>
        )}
      </Sheet>

      <Sheet visible={cancel !== null} title={t("Cancelar cita")} onClose={() => setCancel(null)}>
        {cancel && (
          <>
            <Muted>{cancel.row.client_name ? t("Le avisamos a {nombre}.", { nombre: cancel.row.client_name }) : t("Le avisamos a tu cliente.")}</Muted>
            <Field placeholder={t("Motivo")} value={cancel.reason} onChangeText={(reason) => setCancel({ ...cancel, reason })} />
            <ErrorText>{error}</ErrorText>
            <Button
              title={t("Cancelar la cita")}
              variant="danger"
              onPress={async () => {
                if (await rpc("cancel_appointment", { p_id: cancel.row.id, p_reason: cancel.reason.trim() })) setCancel(null);
              }}
            />
          </>
        )}
      </Sheet>
    </View>
  );
}

/** Aviso de la prueba gratis: cuando falta una semana o menos, o ya terminó. */
function TrialBanner() {
  const { pro } = useSession();
  const router = useRouter();
  if (!pro) return null;
  const state = trialState(pro);
  if (state.kind !== "expired" && !(state.kind === "trial" && state.daysLeft <= 7)) return null;
  const expired = state.kind === "expired";
  return (
    <Pressable onPress={() => router.push("/plan")}>
      <Card style={{ borderColor: expired ? C.danger : C.gold, backgroundColor: expired ? C.dangerSoft : C.goldSoft }}>
        <Text style={{ color: expired ? C.danger : C.gold, fontWeight: "700" }}>
          {expired
            ? t("Tu prueba gratis terminó")
            : state.daysLeft === 1
              ? t("Tu prueba gratis termina en 1 día")
              : t("Tu prueba gratis termina en {n} días", { n: state.daysLeft })}
        </Text>
        <Muted>
          {expired
            ? t("Ya no apareces en el mapa ni recibes citas nuevas. Toca para elegir un plan, canjear créditos o pedir más días.")
            : t("Toca para ver los planes, canjear créditos o pedir más días.")}
        </Muted>
      </Card>
    </Pressable>
  );
}
