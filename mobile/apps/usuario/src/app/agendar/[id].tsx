import {
  Button,
  C,
  Card,
  Chip,
  dateLong,
  dayLabel,
  dbError,
  Empty,
  ErrorText,
  Field,
  H2,
  km,
  Loading,
  MapPicker,
  minutes,
  MODE_ICON,
  MODE_LABEL,
  Muted,
  nextDays,
  priceLabel,
  Row,
  Screen,
  supabase,
  t,
  time,
  useSession,
  type Mode,
  type Place,
  type ProCard,
  type Service,
} from "@akos/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";

type Setup = { pro: ProCard; services: Service[] };

/** Agendar: servicio → cómo → día → hora → (dirección si es a domicilio) → notas → confirmar. */
export default function Book() {
  const params = useLocalSearchParams<{ id: string; servicio?: string }>();
  const router = useRouter();
  const { session } = useSession();
  const [setup, setSetup] = useState<Setup | null | undefined>(undefined);
  const [serviceId, setServiceId] = useState(params.servicio ?? "");
  const [pickedMode, setMode] = useState<Mode | "">("");
  const [pickedDay, setDay] = useState("");
  const [result, setResult] = useState<{ key: string; slots: string[] } | null>(null);
  const [chosen, setChosen] = useState<{ key: string; value: string } | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const db = supabase();
    (async () => {
      const [pro, services] = await Promise.all([
        db.from("pro_cards").select("*").eq("id", params.id).maybeSingle(),
        db.from("services").select("*").eq("pro_id", params.id).eq("active", true).order("sort").order("name"),
      ]);
      if (!pro.data) return setSetup(null);
      setSetup({ pro: pro.data as ProCard, services: (services.data ?? []) as Service[] });
    })();
  }, [params.id]);

  const tz = setup?.pro.timezone;
  const days = useMemo(() => (tz ? nextDays(30, tz) : []), [tz]);
  const service = setup?.services.find((s) => s.id === serviceId) ?? null;
  const modes = service && setup ? service.modes.filter((m) => setup.pro.modes.includes(m)) : [];
  const mode: Mode | "" = pickedMode && modes.includes(pickedMode) ? pickedMode : (modes[0] ?? "");
  const day = pickedDay || days[0] || "";
  const key = JSON.stringify([serviceId, mode, day, refresh]);
  const slots = result?.key === key ? result.slots : null;
  const slot = chosen?.key === key ? chosen.value : "";

  useEffect(() => {
    if (!setup || !serviceId || !mode || !day) return;
    let stale = false;
    supabase()
      .rpc("available_slots", { p_pro: setup.pro.id, p_date: day, p_service: serviceId, p_mode: mode })
      .then(({ data, error }) => {
        if (stale) return;
        if (error) setError(dbError(error));
        setResult({ key, slots: ((data ?? []) as { slot: string }[]).map((row) => row.slot) });
      });
    return () => {
      stale = true;
    };
  }, [setup, serviceId, mode, day, key]);

  if (setup === undefined) return <Loading />;
  if (setup === null) return <Empty title={t("Este profesional ya no está disponible.")} />;
  const { pro } = setup;
  const outOfZone = mode === "domicilio" && place ? km(place, pro) > Number(pro.home_radius_km) : false;
  const addressReady = mode !== "domicilio" || (place !== null && address.trim().length >= 5 && !outOfZone);

  return (
    <Screen>
      <Text style={{ color: C.muted }}>
        {t("Con")} <Text style={{ fontWeight: "700", color: C.text }}>{pro.name}</Text>
      </Text>
      {pro.listed === false && (
        <Card style={{ borderColor: C.gold, backgroundColor: C.goldSoft }}>
          <Text style={{ color: C.gold, fontWeight: "700" }}>{t("Este profesional no recibe citas por ahora")}</Text>
          <Muted>{t("Puedes contactarle por teléfono o WhatsApp desde su perfil.")}</Muted>
        </Card>
      )}

      <H2>{t("1. Servicio")}</H2>
      {setup.services.length === 0 && <Muted>{t("Este profesional todavía no publica servicios.")}</Muted>}
      {setup.services.map((s) => {
        const on = s.id === serviceId;
        return (
          <Chip key={s.id} on={on} onPress={() => setServiceId(s.id)}>
            <Row style={{ justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "600", color: on ? C.brand : C.text }}>{s.name}</Text>
                <Muted>
                  {minutes(s.duration_min)} · {s.modes.map((m) => MODE_ICON[m]).join(" ")}
                </Muted>
              </View>
              <Text style={{ fontWeight: "700", color: C.text }}>{priceLabel(s.price_type, s.price)}</Text>
            </Row>
          </Chip>
        );
      })}

      {service && (
        <>
          <H2>{t("2. ¿Cómo?")}</H2>
          <Row style={{ flexWrap: "wrap" }}>
            {modes.map((m) => (
              <Chip key={m} label={`${MODE_ICON[m]} ${t(MODE_LABEL[m])}`} on={mode === m} onPress={() => setMode(m)} />
            ))}
          </Row>
          {mode === "local" && <Muted>📍 {pro.show_exact_location ? [pro.address, pro.city].filter(Boolean).join(", ") : t("{ciudad} (te comparte la dirección al confirmar)", { ciudad: pro.city })}</Muted>}
          {mode === "en_linea" && <Muted>{t("El profesional te enviará el enlace de la videollamada al confirmar.")}</Muted>}
          {mode === "domicilio" && (
            <Card>
              <Muted>{t("Cubre hasta {km} km. ¿Dónde quieres el servicio?", { km: Number(pro.home_radius_km) })}</Muted>
              <MapPicker
                value={place}
                onChange={(next) => {
                  setPlace(next);
                  if (!address && next.label !== t("Mi ubicación")) setAddress(next.label);
                }}
                placeholder={t("Busca tu calle y colonia")}
              />
              <Field label={t("Dirección completa (número, interior, referencias)")} value={address} onChangeText={setAddress} />
              {outOfZone && <ErrorText>{t("Esa dirección está fuera de la zona que cubre este profesional.")}</ErrorText>}
            </Card>
          )}

          <H2>{t("3. Día y hora")}</H2>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {days.map((d) => (
              <Chip key={d} label={dayLabel(d)} on={d === day} onPress={() => setDay(d)} />
            ))}
          </ScrollView>
          {slots === null ? (
            <Muted>{t("Buscando horarios libres…")}</Muted>
          ) : slots.length === 0 ? (
            <Muted>{t("No hay horarios libres ese día. Prueba otro.")}</Muted>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {slots.map((s) => (
                <Chip key={s} label={time(s, tz)} on={s === slot} onPress={() => setChosen({ key, value: s })} />
              ))}
            </View>
          )}
        </>
      )}

      <Card>
        <H2>{t("Resumen")}</H2>
        {service ? (
          <>
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={{ color: C.text, flex: 1 }}>{service.name}</Text>
              <Text style={{ fontWeight: "700", color: C.text }}>{priceLabel(service.price_type, service.price)}</Text>
            </Row>
            <Muted>
              {minutes(service.duration_min)}
              {mode ? ` · ${t(MODE_LABEL[mode])}` : ""}
            </Muted>
          </>
        ) : (
          <Muted>{t("Elige un servicio.")}</Muted>
        )}
        {slot ? <Text style={{ fontWeight: "600", color: C.text, textTransform: "capitalize" }}>{`${dateLong(slot, tz)} · ${time(slot, tz)}`}</Text> : null}
        <Field placeholder={t("Notas para el profesional (opcional)")} multiline value={notes} onChangeText={setNotes} />
        <ErrorText>{error}</ErrorText>
        <Button
          title={session ? (pro.auto_accept ? t("Confirmar cita") : t("Enviar solicitud")) : t("Entrar para agendar")}
          disabled={!slot || !addressReady}
          onPress={async () => {
            if (!session) return router.push("/entrar");
            setError("");
            const home = mode === "domicilio";
            const { error } = await supabase().rpc("book_appointment", {
              p_pro: pro.id,
              p_service: serviceId,
              p_starts_at: slot,
              p_mode: mode,
              p_notes: notes.trim(),
              p_address: home ? address.trim() : "",
              p_lat: home ? (place?.lat ?? null) : null,
              p_lng: home ? (place?.lng ?? null) : null,
            });
            if (error) {
              setError(dbError(error));
              setRefresh((n) => n + 1);
              return;
            }
            router.dismissAll();
            router.navigate({ pathname: "/citas", params: { nueva: "1" } });
          }}
        />
        {mode === "domicilio" && !addressReady && <Muted>{t("Escribe la dirección donde quieres el servicio.")}</Muted>}
        <Muted>
          {pro.auto_accept ? "" : `${t("El profesional tiene hasta 24 horas (o hasta la hora de la cita) para aceptar.")} `}
          {t("El pago se hace directo con el profesional. Puedes cancelar desde «Mis citas».")}
        </Muted>
      </Card>
    </Screen>
  );
}
