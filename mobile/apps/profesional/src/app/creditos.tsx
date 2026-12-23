import { Ionicons } from "@expo/vector-icons";
import {
  api,
  Button,
  C,
  Card,
  dateShort,
  dbError,
  Empty,
  ErrorText,
  H2,
  Loading,
  locale,
  Muted,
  Row,
  Screen,
  supabase,
  t,
  trialState,
  useAppSettings,
  useSession,
  webUrl,
  type CreditEntry,
} from "@akos/shared";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Share, Text, View } from "react-native";

// En español; se traducen al pintarlos.
const REASON: Record<CreditEntry["reason"], string> = { referido: "Invitaste a alguien", canje: "Canje", admin: "Ajuste de Akos" };

/** Créditos por invitar: saldo, enlace para compartir, canje por un mes gratis y movimientos. */
export default function Credits() {
  const { pro, reload } = useSession();
  const settings = useAppSettings();
  const [rows, setRows] = useState<CreditEntry[] | null>(null);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("credit_ledger").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false }).limit(200);
    setRows((data ?? []) as CreditEntry[]);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !settings || rows === null) return <Loading />;
  const link = `${webUrl()}/?ref=${pro.ref_code ?? ""}`;
  const cost = settings.credits_per_month;
  const credits = pro.credits ?? 0;
  const state = trialState(pro);
  const message = t("Encuentra profesionales cerca de ti y agenda tu cita en Akos: {enlace}", { enlace: link });

  const redeem = async () => {
    setDone("");
    setError("");
    try {
      if (state.kind === "paid") {
        const { amount } = await api<{ amount: number }>("/api/creditos/canjear", {});
        setDone(t("Listo: Stripe te descontará ${monto} de tu siguiente pago.", { monto: amount.toLocaleString(locale()) }));
      } else {
        const { data, error } = await supabase().rpc("redeem_credits");
        if (error) throw new Error(dbError(error));
        setDone(t("Listo: apareces en el mapa hasta el {fecha}.", { fecha: dateShort(String(data)) }));
      }
      await Promise.all([reload(), load()]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <Screen>
      <Muted>{t("Invita a otras personas a Akos y gana meses gratis.")}</Muted>
      <Card>
        <Muted>{t("Tu saldo")}</Muted>
        <Row>
          <Ionicons name="wallet" size={28} color={C.brand} />
          <Text style={{ fontSize: 34, fontWeight: "900", color: C.text }}>{credits}</Text>
        </Row>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: C.background, overflow: "hidden" }}>
          <View style={{ height: 8, width: `${Math.min(100, (credits / cost) * 100)}%`, backgroundColor: C.brand }} />
        </View>
        <Muted>
          {credits >= cost
            ? t("Ya puedes canjear {n} créditos por un mes gratis.", { n: cost })
            : cost - credits === 1
              ? t("Te falta 1 crédito para un mes gratis.")
              : t("Te faltan {n} créditos para un mes gratis.", { n: cost - credits })}
        </Muted>
        {state.kind === "forever" ? (
          <Muted style={{ fontSize: 12 }}>{t("Tu plan Gratis no vence; guarda tus créditos para cuando los necesites.")}</Muted>
        ) : (
          <Button
            title={t("Canjear un mes gratis")}
            disabled={credits < cost}
            onPress={() =>
              Alert.alert(t("Canjear créditos"), t("¿Canjear {n} créditos por un mes gratis?", { n: cost }), [
                { text: t("Cancelar") },
                { text: t("Canjear"), onPress: () => void redeem() },
              ])
            }
          />
        )}
        {!!done && <Text style={{ color: C.money, fontWeight: "600" }}>{done}</Text>}
        <ErrorText>{error}</ErrorText>
      </Card>

      <Card>
        <H2>{t("Tu enlace para invitar")}</H2>
        <Text selectable style={{ fontFamily: "monospace", fontSize: 12, color: C.text }}>
          {link}
        </Text>
        <Row>
          <View style={{ flex: 1 }}>
            <Button title={t("Compartir")} icon="share-social-outline" variant="outline" onPress={() => Share.share({ message })} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="WhatsApp" icon="logo-whatsapp" variant="outline" onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`)} />
          </View>
        </Row>
        <Muted>{t("• Ganas {n} créditos por cada persona que crea su cuenta con tu enlace o tu código.", { n: settings.referral_credits })}</Muted>
        <Muted>
          {state.kind === "paid"
            ? t("• Cada {n} créditos valen un mes gratis (Stripe lo descuenta de tu siguiente pago).", { n: cost })
            : t("• Cada {n} créditos valen un mes gratis (30 días más en el mapa sin pagar).", { n: cost })}
        </Muted>
        <Muted>{t("• Solo cuentan las cuentas nuevas. Tu código: {codigo}", { codigo: pro.ref_code ?? "" })}</Muted>
      </Card>

      <H2>{t("Movimientos")}</H2>
      {rows.length === 0 ? (
        <Empty title={t("Aún no tienes movimientos")}>{t("Comparte tu enlace para empezar a ganar créditos.")}</Empty>
      ) : (
        <Card>
          {rows.map((row) => (
            <Row key={row.id} style={{ justifyContent: "space-between", paddingVertical: 4 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "600", color: C.text }}>{t(REASON[row.reason])}</Text>
                <Muted style={{ fontSize: 12 }}>
                  {dateShort(row.created_at)}
                  {row.note ? ` · ${row.note}` : ""}
                </Muted>
              </View>
              <Text style={{ fontWeight: "900", color: row.amount > 0 ? C.money : C.danger }}>
                {row.amount > 0 ? "+" : ""}
                {row.amount}
              </Text>
            </Row>
          ))}
        </Card>
      )}
    </Screen>
  );
}
