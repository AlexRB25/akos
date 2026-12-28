import { Ionicons } from "@expo/vector-icons";
import {
  benefitText,
  Button,
  C,
  Card,
  dateShort,
  dbError,
  ErrorText,
  Field,
  H2,
  Loading,
  money,
  Muted,
  Pill,
  proUrl,
  Row,
  Screen,
  supabase,
  t,
  trialState,
  useSession,
  type Plan,
  type PlanFeature,
  type TrialExtension,
} from "@akos/shared";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";

/** Planes con sus beneficios, la prueba gratis y pedir más días. El pago se hace en la web (Stripe). */
export default function PlanScreen() {
  const { pro, reload } = useSession();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [features, setFeatures] = useState<PlanFeature[]>([]);

  useEffect(() => {
    const db = supabase();
    void Promise.all([
      db.from("plans").select("*").eq("active", true).order("sort"),
      db.from("plan_features").select("*").eq("active", true).order("sort"),
    ]).then(([p, f]) => {
      setFeatures((f.data ?? []) as PlanFeature[]);
      setPlans((p.data ?? []) as Plan[]);
    });
  }, []);

  if (!pro || !plans) return <Loading />;
  const state = trialState(pro);
  const paid = state.kind === "paid";
  const current = paid ? pro.plan : "free";
  const openWeb = async () => {
    // Contratar y administrar el pago es en la web (Stripe); al volver se recarga el plan.
    await WebBrowser.openBrowserAsync(`${proUrl()}/profesional/plan`);
    await reload();
  };

  return (
    <Screen>
      <Muted>
        {paid
          ? pro.plan_until
            ? t("Tu plan {plan} está activo hasta el {fecha} y se renueva solo.", {
                plan: plans.find((p) => p.id === pro.plan)?.name ?? pro.plan,
                fecha: dateShort(pro.plan_until),
              })
            : t("Tienes un plan de pago regalado por Akos.")
          : t("Estás en el plan Gratis.")}
      </Muted>
      {!paid && <TrialCard />}

      {plans.map((plan) => {
        const price = Number(plan.price_mxn);
        const highlight = plan.search_boost > 0;
        return (
          <Card key={plan.id} style={highlight ? { borderColor: C.brand, borderWidth: 2 } : undefined}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "800", color: C.muted, textTransform: "uppercase" }}>{plan.name}</Text>
              {current === plan.id && <Pill label={t("Tu plan")} tone="brand" />}
            </Row>
            <Text style={{ fontSize: 26, fontWeight: "900", color: C.text }}>
              {price ? money(plan.price_mxn) : t("Gratis")}
              {price > 0 && <Text style={{ fontSize: 13, fontWeight: "600", color: C.muted }}> / {plan.billing_interval === "year" ? t("año") : t("mes")}</Text>}
            </Text>
            {!!plan.description && <Muted>{plan.description}</Muted>}
            <View style={{ gap: 6 }}>
              {features.map((feature) => {
                const text = benefitText(feature, plan.benefits?.[feature.key]);
                return (
                  <Row key={feature.key}>
                    <Ionicons name={text ? "checkmark" : "close"} size={16} color={text ? C.brand : C.muted} />
                    <Text style={{ flex: 1, color: text ? C.text : C.muted, textDecorationLine: text ? "none" : "line-through" }}>{text ?? feature.name}</Text>
                  </Row>
                );
              })}
              {plan.search_boost > 0 && (
                <Row>
                  <Ionicons name="checkmark" size={16} color={C.brand} />
                  <Text style={{ flex: 1, color: C.text }}>{t("Prioridad en las búsquedas")}</Text>
                </Row>
              )}
              {(plan.features ?? []).map((f) => (
                <Row key={f}>
                  <Ionicons name="checkmark" size={16} color={C.brand} />
                  <Text style={{ flex: 1, color: C.text }}>{f}</Text>
                </Row>
              ))}
            </View>
            {current !== plan.id && price > 0 && !paid && <Button title={t("Contratar {plan}", { plan: plan.name })} onPress={openWeb} />}
          </Card>
        );
      })}
      {paid && pro.plan_until && <Button title={t("Administrar o cancelar plan")} variant="outline" icon="card-outline" onPress={openWeb} />}
      <Muted style={{ fontSize: 12 }}>
        {t("Pagos seguros con Stripe. Cancela cuando quieras; el plan sigue activo hasta el fin del periodo pagado.")}
      </Muted>
    </Screen>
  );
}

/** Prueba gratis: cuánto queda, canjear créditos y pedir más días. */
function TrialCard() {
  const { pro, reload } = useSession();
  const router = useRouter();
  const [last, setLast] = useState<TrialExtension | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("trial_extensions").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false }).limit(1);
    setLast(((data ?? [])[0] as TrialExtension | undefined) ?? null);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro) return null;
  const state = trialState(pro);
  if (state.kind === "paid") return null;
  const tone = state.kind === "expired" ? C.danger : state.kind === "trial" && state.daysLeft <= 7 ? C.gold : C.border;

  return (
    <Card style={{ borderColor: tone }}>
      <H2>{t("Tu prueba gratis")}</H2>
      {state.kind === "forever" && <Muted>{t("Tu plan Gratis no vence: sigues apareciendo en el mapa.")}</Muted>}
      {state.kind === "trial" && (
        <Text style={{ color: C.text }}>
          {state.daysLeft === 1
            ? t("Te queda 1 día (hasta el {fecha}). Después necesitas un plan para seguir apareciendo en el mapa.", { fecha: dateShort(state.until) })
            : t("Te quedan {n} días (hasta el {fecha}). Después necesitas un plan para seguir apareciendo en el mapa.", {
                n: state.daysLeft,
                fecha: dateShort(state.until),
              })}
        </Text>
      )}
      {state.kind === "expired" && (
        <Text style={{ color: C.danger }}>
          {t("Tu prueba terminó el {fecha}: ya no apareces en el mapa ni recibes citas nuevas. Elige un plan, canjea tus créditos o pide más días.", {
            fecha: dateShort(state.until),
          })}
        </Text>
      )}
      {state.kind !== "forever" && (
        <>
          {last?.status === "pendiente" ? (
            <Muted>{t("Pediste más días el {fecha}. Te avisamos en cuanto lo revisemos.", { fecha: dateShort(last.created_at) })}</Muted>
          ) : (
            last && (
              <Text style={{ color: last.status === "aprobada" ? C.money : C.danger }}>
                {last.status === "aprobada" ? t("Te dimos {n} días más de prueba.", { n: last.days ?? "" }) : t("No pudimos darte más días de prueba.")}
                {last.admin_note ? ` ${last.admin_note}` : ""}
              </Text>
            )
          )}
          <Button title={t("Canjear créditos ({n})", { n: pro.credits ?? 0 })} variant="outline" icon="wallet-outline" onPress={() => router.push("/creditos")} />
          {last?.status !== "pendiente" && !asking && <Button title={t("Pedir más días de prueba")} variant="outline" onPress={() => setAsking(true)} />}
          {asking && (
            <>
              <Field
                label={t("¿Por qué necesitas más días? (opcional)")}
                multiline
                maxLength={500}
                value={reason}
                onChangeText={setReason}
                placeholder={t("Ej.: apenas estoy subiendo mis servicios")}
              />
              <ErrorText>{error}</ErrorText>
              <Row>
                <View style={{ flex: 1 }}>
                  <Button title={t("Cancelar")} variant="outline" onPress={() => setAsking(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title={t("Enviar")}
                    onPress={async () => {
                      setError("");
                      const { error } = await supabase().rpc("request_trial_extension", { p_reason: reason.trim() });
                      if (error) return setError(dbError(error));
                      setAsking(false);
                      setReason("");
                      await Promise.all([load(), reload()]);
                    }}
                  />
                </View>
              </Row>
            </>
          )}
        </>
      )}
    </Card>
  );
}
