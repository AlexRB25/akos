import { useState } from "react";
import { Text } from "react-native";

import { t } from "./i18n";
import { useSession } from "./session";
import { dbError, supabase } from "./supabase";
import { Button, C, Card, ErrorText, Field, H2, Muted } from "./ui";

const WEEK = 7 * 86_400_000;

/**
 * «¿Te invitó un profesional?»: canjea su código (claim_referral) para que gane créditos.
 * Solo en cuentas de menos de 7 días que todavía no usaron un código (lo mismo que revisa la base).
 */
export function ReferralCard() {
  const { profile, pro, reload } = useSession();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  // Momento de abrir la pantalla (la tarjeta se oculta a los 7 días de la cuenta).
  const [now] = useState(() => Date.now());

  if (!profile) return null;
  if (done)
    return (
      <Card>
        <Text style={{ color: C.money, fontWeight: "700" }}>{done}</Text>
      </Card>
    );
  if (profile.referred_by || now - new Date(profile.created_at).getTime() > WEEK) return null;

  return (
    <Card>
      <H2>{t("¿Te invitó alguien?")}</H2>
      <Muted>{t("Escribe el código de la persona que te recomendó Akos y ella gana créditos.")}</Muted>
      <Field placeholder={t("Ej.: 3FA9C1")} autoCapitalize="characters" maxLength={12} value={code} onChangeText={setCode} />
      <ErrorText>{error}</ErrorText>
      <Button
        title={t("Usar código")}
        variant="outline"
        disabled={code.trim().length < 4}
        onPress={async () => {
          setError("");
          const clean = code.trim().toUpperCase();
          if (pro?.ref_code === clean) return setError(t("Ese es tu propio código."));
          const { data, error } = await supabase().rpc("claim_referral", { p_code: clean });
          if (error) return setError(dbError(error));
          if (!data) return setError(t("Ese código no existe o ya no se puede usar."));
          setDone(t("¡Listo! Gracias por venir de parte de {nombre}.", { nombre: String(data) }));
          await reload();
        }}
      />
    </Card>
  );
}
