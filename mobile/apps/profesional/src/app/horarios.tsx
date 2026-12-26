import { Ionicons } from "@expo/vector-icons";
import {
  addDays,
  Button,
  C,
  Card,
  dateShort,
  dbError,
  ErrorText,
  Field,
  H2,
  hhmm,
  Loading,
  Muted,
  normalizeTime,
  Row,
  Screen,
  supabase,
  t,
  time,
  useSession,
  WEEKDAYS,
  ymd,
  zonedInstant,
  type ProHour,
  type TimeOff,
} from "@akos/shared";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

type Range = { starts: string; ends: string };
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Horario semanal (varios rangos por día para poner descansos) y días libres. */
export default function Hours() {
  const { pro } = useSession();
  const [week, setWeek] = useState<Range[][] | null>(null);
  const [off, setOff] = useState<TimeOff[]>([]);
  const [error, setError] = useState("");
  const [offForm, setOffForm] = useState({ from: "", to: "", fromTime: "", toTime: "", reason: "" });
  const [offError, setOffError] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const db = supabase();
    const [hours, timeOff] = await Promise.all([
      db.from("pro_hours").select("*").eq("pro_id", pro.id).order("starts"),
      db.from("time_off").select("*").eq("pro_id", pro.id).gte("ends_at", new Date().toISOString()).order("starts_at"),
    ]);
    const days: Range[][] = WEEKDAYS.map(() => []);
    for (const h of (hours.data ?? []) as ProHour[]) days[h.weekday].push({ starts: hhmm(h.starts), ends: hhmm(h.ends) });
    setWeek(days);
    setOff((timeOff.data ?? []) as TimeOff[]);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !week) return <Loading />;
  const tz = pro.timezone;
  const setDay = (weekday: number, ranges: Range[]) => setWeek(week.map((r, i) => (i === weekday ? ranges : r)));

  const save = async () => {
    setError("");
    const rows: { pro_id: string; weekday: number; starts: string; ends: string }[] = [];
    for (const weekday of ORDER) {
      const ranges = week[weekday].map((r) => ({ starts: normalizeTime(r.starts), ends: normalizeTime(r.ends) }));
      for (const r of ranges) {
        if (!r.starts || !r.ends) return setError(t("{dia}: escribe las horas como 09:00.", { dia: t(WEEKDAYS[weekday]) }));
        if (r.ends <= r.starts) return setError(t("{dia}: la hora final es antes de la inicial.", { dia: t(WEEKDAYS[weekday]) }));
      }
      const sorted = [...ranges].sort((a, b) => a.starts!.localeCompare(b.starts!));
      for (let i = 1; i < sorted.length; i++)
        if (sorted[i].starts! < sorted[i - 1].ends!) return setError(t("{dia}: dos horarios se enciman.", { dia: t(WEEKDAYS[weekday]) }));
      for (const r of sorted) rows.push({ pro_id: pro.id, weekday, starts: r.starts!, ends: r.ends! });
    }
    const db = supabase();
    const removed = await db.from("pro_hours").delete().eq("pro_id", pro.id);
    if (removed.error) return setError(dbError(removed.error));
    if (rows.length) {
      const { error } = await db.from("pro_hours").insert(rows);
      if (error) return setError(dbError(error));
    }
    await load();
    Alert.alert(t("Listo"), rows.length ? t("Horario guardado.") : t("Guardado sin horario: nadie podrá agendarte hasta que agregues uno."));
  };

  const addOff = async () => {
    setOffError("");
    const today = ymd(new Date(), tz);
    const from = offForm.from.trim() || today;
    const to = offForm.to.trim() || from;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return setOffError(t("Escribe las fechas como 2026-12-24."));
    const t1 = offForm.fromTime.trim() ? normalizeTime(offForm.fromTime) : "00:00";
    const t2 = offForm.toTime.trim() ? normalizeTime(offForm.toTime) : null;
    if (!t1 || (offForm.toTime.trim() && !t2)) return setOffError(t("Escribe las horas como 14:00."));
    let starts: string;
    let ends: string;
    try {
      starts = zonedInstant(from, t1, tz);
      ends = t2 ? zonedInstant(to, t2, tz) : zonedInstant(addDays(to, 1), "00:00", tz);
    } catch {
      return setOffError(t("Escribe las fechas como 2026-12-24."));
    }
    if (ends <= starts) return setOffError(t("El final es antes del inicio."));
    const { error } = await supabase().from("time_off").insert({ pro_id: pro.id, starts_at: starts, ends_at: ends, reason: offForm.reason.trim() });
    if (error) return setOffError(dbError(error));
    setOffForm({ from: "", to: "", fromTime: "", toTime: "", reason: "" });
    await load();
    Alert.alert(t("Listo"), t("Día libre guardado: en ese tiempo nadie te puede agendar."));
  };

  return (
    <Screen>
      <Muted>
        {t("Tus clientes ven horarios libres dentro de estos rangos. Usa dos rangos el mismo día para tomar un descanso (por ejemplo 09:00–14:00 y 16:00–19:00).")}
      </Muted>
      {ORDER.map((weekday) => (
        <Card key={weekday}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{t(WEEKDAYS[weekday])}</Text>
            {week[weekday].length === 0 && <Muted>{t("Cerrado")}</Muted>}
          </Row>
          {week[weekday].map((range, i) => (
            <Row key={i}>
              <View style={{ flex: 1 }}>
                <Field value={range.starts} onChangeText={(starts) => setDay(weekday, week[weekday].map((r, j) => (j === i ? { ...r, starts } : r)))} />
              </View>
              <Text style={{ color: C.muted }}>{t("a")}</Text>
              <View style={{ flex: 1 }}>
                <Field value={range.ends} onChangeText={(ends) => setDay(weekday, week[weekday].map((r, j) => (j === i ? { ...r, ends } : r)))} />
              </View>
              <Pressable hitSlop={8} onPress={() => setDay(weekday, week[weekday].filter((_, j) => j !== i))} accessibilityLabel={t("Quitar horario")}>
                <Ionicons name="close-circle" size={22} color={C.muted} />
              </Pressable>
            </Row>
          ))}
          <Row>
            <Button
              small
              variant="outline"
              icon="add"
              title={week[weekday].length ? t("Otro rango") : t("Abrir este día")}
              onPress={() => {
                const last = week[weekday].at(-1);
                setDay(weekday, [...week[weekday], last ? { starts: last.ends, ends: "20:00" } : { starts: "09:00", ends: "18:00" }]);
              }}
            />
            {weekday !== 1 && week[1].length > 0 && (
              <Button small variant="outline" title={t("Igual que lunes")} onPress={() => setDay(weekday, week[1].map((r) => ({ ...r })))} />
            )}
          </Row>
        </Card>
      ))}
      <ErrorText>{error}</ErrorText>
      <Button title={t("Guardar horario")} onPress={save} />

      <H2>{t("Días libres")}</H2>
      <Muted>{t("Vacaciones, permisos o un rato sin servicio: en ese tiempo nadie te puede agendar.")}</Muted>
      {off.map((o) => (
        <Card key={o.id} style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontWeight: "600" }}>
              {dateShort(o.starts_at, tz)} {time(o.starts_at, tz)} → {dateShort(o.ends_at, tz)} {time(o.ends_at, tz)}
            </Text>
            {!!o.reason && <Muted>{o.reason}</Muted>}
          </View>
          <Pressable
            hitSlop={8}
            accessibilityLabel={t("Borrar día libre")}
            onPress={async () => {
              await supabase().from("time_off").delete().eq("id", o.id);
              await load();
            }}
          >
            <Ionicons name="trash-outline" size={20} color={C.danger} />
          </Pressable>
        </Card>
      ))}
      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <Field label={t("Desde (fecha)")} placeholder={ymd(new Date(), tz)} value={offForm.from} onChangeText={(from) => setOffForm({ ...offForm, from })} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("Hasta (fecha)")} placeholder={t("igual")} value={offForm.to} onChangeText={(to) => setOffForm({ ...offForm, to })} />
          </View>
        </Row>
        <Row>
          <View style={{ flex: 1 }}>
            <Field label={t("Desde las (opcional)")} placeholder="00:00" value={offForm.fromTime} onChangeText={(fromTime) => setOffForm({ ...offForm, fromTime })} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("Hasta las (opcional)")} placeholder={t("todo el día")} value={offForm.toTime} onChangeText={(toTime) => setOffForm({ ...offForm, toTime })} />
          </View>
        </Row>
        <Field label={t("Motivo (solo lo ves tú)")} value={offForm.reason} onChangeText={(reason) => setOffForm({ ...offForm, reason })} />
        <ErrorText>{offError}</ErrorText>
        <Button title={t("Agregar día libre")} variant="dark" onPress={addOff} />
      </Card>
    </Screen>
  );
}
