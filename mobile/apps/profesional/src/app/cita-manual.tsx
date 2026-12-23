import {
  Button,
  C,
  Card,
  Chip,
  dayLabel,
  dbError,
  ErrorText,
  Field,
  Loading,
  minutes,
  MODE_ICON,
  MODE_LABEL,
  Muted,
  nextDays,
  normalizeTime,
  priceLabel,
  Row,
  Screen,
  styles,
  supabase,
  t,
  useSession,
  zonedInstant,
  type Mode,
  type Service,
} from "@akos/shared";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text } from "react-native";

/** Registrar a mano una cita (alguien que llamó o llegó). Queda confirmada; solo revisa que no choque. */
export default function ManualAppointment() {
  const { pro } = useSession();
  const router = useRouter();
  const [services, setServices] = useState<Service[] | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", service: "", day: "", time: "10:00", duration: "", price: "", notes: "", address: "" });
  const [mode, setMode] = useState<Mode>("local");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!pro) return;
    supabase()
      .from("services")
      .select("*")
      .eq("pro_id", pro.id)
      .order("sort")
      .then(({ data }) => setServices((data ?? []) as Service[]));
  }, [pro]);

  const tz = pro?.timezone;
  const days = useMemo(() => nextDays(30, tz), [tz]);
  if (!pro || !services) return <Loading />;
  const day = form.day || days[0];
  const service = services.find((s) => s.id === form.service);

  return (
    <Screen>
      <Card>
        <Field label={t("Nombre del cliente")} value={form.name} onChangeText={(name) => setForm({ ...form, name })} />
        <Field label={t("Teléfono (opcional)")} keyboardType="phone-pad" value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} />
      </Card>
      <Text style={styles.label}>{t("Servicio")}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        <Chip label={t("Sin servicio")} on={!form.service} onPress={() => setForm({ ...form, service: "" })} />
        {services.map((s) => (
          <Chip
            key={s.id}
            label={`${s.name} · ${priceLabel(s.price_type, s.price)}`}
            on={form.service === s.id}
            onPress={() => setForm({ ...form, service: s.id, duration: String(s.duration_min), price: s.price != null ? String(s.price) : "" })}
          />
        ))}
      </Row>
      <Text style={styles.label}>{t("Día")}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map((d) => (
          <Chip key={d} label={dayLabel(d)} on={d === day} onPress={() => setForm({ ...form, day: d })} />
        ))}
      </ScrollView>
      <Card>
        <Row>
          <Field label={t("Hora")} value={form.time} onChangeText={(time) => setForm({ ...form, time })} style={{ minWidth: 90 }} />
          <Field label={t("Minutos")} keyboardType="number-pad" placeholder="60" value={form.duration} onChangeText={(duration) => setForm({ ...form, duration })} style={{ minWidth: 90 }} />
          <Field label={t("Precio")} keyboardType="decimal-pad" value={form.price} onChangeText={(price) => setForm({ ...form, price })} style={{ minWidth: 90 }} />
        </Row>
        {service && <Muted>{t("Duración del servicio: {duracion}", { duracion: minutes(service.duration_min) })}</Muted>}
        <Row style={{ flexWrap: "wrap" }}>
          {pro.modes.map((m) => (
            <Chip key={m} label={`${MODE_ICON[m]} ${t(MODE_LABEL[m])}`} on={mode === m} onPress={() => setMode(m)} />
          ))}
        </Row>
        {mode === "domicilio" && <Field label={t("Dirección")} value={form.address} onChangeText={(address) => setForm({ ...form, address })} />}
        <Field label={t("Notas")} multiline value={form.notes} onChangeText={(notes) => setForm({ ...form, notes })} />
        <ErrorText>{error}</ErrorText>
        <Button
          title={t("Guardar cita")}
          onPress={async () => {
            setError("");
            if (form.name.trim().length < 2) return setError(t("Escribe el nombre del cliente."));
            const hour = normalizeTime(form.time);
            if (!hour) return setError(t("Escribe la hora como 10:30."));
            const duration = form.duration.trim() ? Math.round(Number(form.duration)) : null;
            if (duration !== null && !(duration >= 10 && duration <= 720)) return setError(t("La duración va de 10 a 720 minutos."));
            const price = form.price.trim() ? Number(form.price.replace(",", ".")) : null;
            if (price !== null && (Number.isNaN(price) || price < 0)) return setError(t("Escribe un precio válido."));
            const { error } = await supabase().rpc("pro_book", {
              p_starts_at: zonedInstant(day, hour, pro.timezone),
              p_service: form.service || null,
              p_client_name: form.name.trim(),
              p_client_phone: form.phone.trim(),
              p_duration: duration,
              p_price: price,
              p_notes: form.notes.trim(),
              p_mode: mode,
              p_address: form.address.trim(),
            });
            if (error) return setError(dbError(error));
            router.back();
          }}
        />
        <Text style={{ color: C.muted, fontSize: 12 }}>{t("Puede quedar fuera de tu horario, pero no encimarse con otra cita.")}</Text>
      </Card>
    </Screen>
  );
}
