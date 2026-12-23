import { addDays, C, Card, Chip, dayLabel, dbError, ErrorText, H2, Loading, money, Muted, Row, Screen, Stars, supabase, t, useSession, ymd, type ProStats } from "@akos/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";

const PERIODS = [
  ["7", "7 días"],
  ["30", "30 días"],
  ["mes", "Este mes"],
] as const;

/** Resumen del profesional (pro_stats): citas, lo cobrado, clientes nuevos y calificación. */
export default function Summary() {
  const { pro } = useSession();
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>("30");
  const [stats, setStats] = useState<ProStats | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const today = ymd(new Date(), pro.timezone);
    const from = period === "mes" ? `${today.slice(0, 8)}01` : addDays(today, -(Number(period) - 1));
    const { data, error } = await supabase().rpc("pro_stats", { p_from: from, p_to: today });
    setError(error ? dbError(error) : "");
    setStats((data as ProStats) ?? null);
  }, [pro, period]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!pro) return <Loading />;
  const by = stats?.by_status ?? {};
  const max = Math.max(1, ...(stats?.by_day ?? []).map((d) => d.appointments));
  const tile = (label: string, value: string | number, tone = C.text) => (
    <Card style={{ flex: 1, minWidth: "45%", gap: 2 }}>
      <Muted>{label}</Muted>
      <Text style={{ fontSize: 22, fontWeight: "800", color: tone }}>{value}</Text>
    </Card>
  );

  return (
    <Screen>
      <Row>
        {PERIODS.map(([key, label]) => (
          <Chip key={key} label={t(label)} on={period === key} onPress={() => setPeriod(key)} />
        ))}
      </Row>
      <ErrorText>{error}</ErrorText>
      {!stats ? (
        <Loading />
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {tile(t("Cobrado"), money(stats.earned), C.money)}
            {tile(t("Citas terminadas"), by.completada ?? 0)}
            {tile(t("Solicitudes por responder"), stats.pending_now, stats.pending_now ? C.brand : C.text)}
            {tile(t("Próximas confirmadas"), stats.upcoming)}
            {tile(t("Clientes nuevos"), stats.new_clients)}
            {tile(t("En favoritos"), stats.favorites)}
          </View>
          <Card>
            <H2>{t("Calificación")}</H2>
            <Stars value={stats.rating_avg} count={stats.rating_count} size={18} />
          </Card>
          <Card>
            <H2>{t("Resultado de tus citas")}</H2>
            <Muted>
              {t("Terminadas {terminadas} · No asistieron {faltas} · Canceladas {canceladas} · Rechazadas {rechazadas} · Sin respuesta {vencidas}", {
                terminadas: by.completada ?? 0,
                faltas: by.no_asistio ?? 0,
                canceladas: by.cancelada ?? 0,
                rechazadas: by.rechazada ?? 0,
                vencidas: by.expirada ?? 0,
              })}
            </Muted>
          </Card>
          <Card>
            <H2>{t("Citas por día")}</H2>
            {stats.by_day.length === 0 && <Muted>{t("Sin citas en este periodo.")}</Muted>}
            {stats.by_day.map((d) => (
              <Row key={d.day}>
                <Text style={{ width: 92, color: C.muted, fontSize: 12 }}>{dayLabel(d.day)}</Text>
                <View style={{ flex: 1, height: 10, backgroundColor: C.background, borderRadius: 5 }}>
                  <View style={{ width: `${(d.appointments / max) * 100}%`, height: 10, backgroundColor: C.brand, borderRadius: 5 }} />
                </View>
                <Text style={{ width: 28, textAlign: "right", color: C.text }}>{d.appointments}</Text>
              </Row>
            ))}
          </Card>
          {stats.top_services.length > 0 && (
            <Card>
              <H2>{t("Servicios más pedidos")}</H2>
              {stats.top_services.map((s) => (
                <Row key={s.name} style={{ justifyContent: "space-between" }}>
                  <Text style={{ color: C.text, flex: 1 }}>{s.name}</Text>
                  <Muted>{s.times}</Muted>
                </Row>
              ))}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
