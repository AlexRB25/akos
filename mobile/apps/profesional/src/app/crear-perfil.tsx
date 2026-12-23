import { Button, C, Card, cityOf, dbError, ErrorText, H1, H2, Loading, Muted, Row, Screen, supabase, t, unregisterPush, useCategories, useSession } from "@akos/shared";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Text, View } from "react-native";

import {
  EMPTY_PROFESSION,
  professionCategoryIds,
  professionError,
  professionHeadline,
  professionNeedsLicense,
  ProfessionPicker,
  saveProfessionRequests,
  type Profession,
} from "@/components/ProfessionPicker";
import { BasicFields, draftFrom, draftToRow, LocationFields, ModeFields, type Draft } from "@/components/ProForm";
import { docsError, EMPTY_DOCS, uploadLocalDocs, VerificationFields, type LocalDocs } from "@/components/Verification";

// Nombres en español; se traducen al pintarlos.
const STEPS = ["Tus datos", "Ubicación", "Cómo atiendes", "Verificación"];

// Horario inicial (lunes a viernes 9–18, sábado 9–14); se ajusta después en Horarios.
const DEFAULT_HOURS = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, starts: "09:00", ends: "18:00" })).concat([{ weekday: 6, starts: "09:00", ends: "14:00" }]);

/** Asistente para crear el perfil profesional la primera vez. */
export default function CreateProfile() {
  const { session, profile, pro, loading, reload } = useSession();
  const router = useRouter();
  const categories = useCategories();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [profession, setProfession] = useState<Profession>(EMPTY_PROFESSION);
  const [docs, setDocs] = useState<LocalDocs>(EMPTY_DOCS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (loading) return <Loading />;
  if (!session) return <Redirect href="/entrar" />;
  if (pro) return <Redirect href="/" />;
  const d =
    draft ??
    draftFrom(null, {
      name: profile?.full_name ?? "",
      phone: profile?.phone ?? "",
    });
  const set = (values: Partial<Draft>) => setDraft({ ...d, ...values });
  const needsLicense = professionNeedsLicense(categories, profession);

  const next = () => {
    setError("");
    if (step === 0 && d.name.trim().length < 2) return setError(t("Escribe tu nombre o el de tu negocio."));
    if (step === 0 && professionError(categories, profession)) return setError(professionError(categories, profession));
    if (step === 1 && !d.place) return setError(t("Elige tu ubicación."));
    if (step === 2 && d.modes.length === 0) return setError(t("Elige al menos una forma de atender."));
    setStep(step + 1);
  };

  const finish = async () => {
    setError("");
    const missing = docsError(docs, needsLicense);
    if (missing) return setError(missing);
    const result = draftToRow({
      ...d,
      headline: professionHeadline(categories, profession),
    });
    if ("error" in result) return setError(result.error);
    setSaving(true);
    try {
      const db = supabase();
      const { data, error } = await db
        .from("pros")
        .insert({
          ...result.row,
          no_specialty: profession.noSpecialty,
          owner_id: session.user.id,
        })
        .select("id")
        .single();
      if (error) return setError(dbError(error));
      const ids = professionCategoryIds(profession);
      await Promise.all([
        ids.length ? db.from("pro_categories").insert(ids.map((category_id) => ({ pro_id: data.id, category_id }))) : null,
        db.from("pro_hours").insert(DEFAULT_HOURS.map((h) => ({ ...h, pro_id: data.id }))),
        saveProfessionRequests(data.id, profession),
      ]);
      const failed = await uploadLocalDocs(session.user.id, data.id, docs);
      await reload();
      router.replace("/");
      router.push({ pathname: "/servicios", params: { inicio: "1" } });
      if (failed)
        Alert.alert(
          t("Faltó subir algo"),
          failed === 1
            ? t("No se pudo subir 1 documento. Súbelo en Perfil → Documentos y verificación.")
            : t("No se pudieron subir {n} documentos. Súbelos en Perfil → Documentos y verificación.", { n: failed }),
        );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <H1>{t("Aparece en el mapa de Akos")}</H1>
      <Muted>
        {t("Es gratis. Paso {paso} de {total}: {nombre}", { paso: step + 1, total: STEPS.length, nombre: t(STEPS[step]) })}
      </Muted>
      <Row>
        {STEPS.map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: i <= step ? C.brand : C.border,
            }}
          />
        ))}
      </Row>
      <Card>
        <H2>{t(STEPS[step])}</H2>
        {step === 0 && <BasicFields draft={d} set={set} profession={<ProfessionPicker value={profession} onChange={setProfession} />} />}
        {step === 1 && (
          <LocationFields
            draft={d}
            set={set}
            onPlace={async (place) => {
              const city = d.city || (await cityOf(place.lat, place.lng));
              setDraft({
                ...d,
                place,
                city,
                address: d.address || (place.label !== t("Mi ubicación") ? place.label : ""),
              });
            }}
          />
        )}
        {step === 2 && <ModeFields draft={d} set={set} />}
        {step === 3 && <VerificationFields docs={docs} set={setDocs} needsLicense={needsLicense} />}
        <ErrorText>{error}</ErrorText>
        <Row>
          {step > 0 && (
            <View style={{ flex: 1 }}>
              <Button title={t("Atrás")} variant="outline" disabled={saving} onPress={() => setStep(step - 1)} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            {step < STEPS.length - 1 ? (
              <Button title={t("Siguiente")} onPress={next} />
            ) : (
              <Button title={saving ? t("Creando…") : t("Crear mi perfil")} disabled={saving} onPress={finish} />
            )}
          </View>
        </Row>
      </Card>
      <Text
        style={{ color: C.muted, textAlign: "center", padding: 8 }}
        onPress={async () => {
          await unregisterPush();
          await supabase().auth.signOut();
          router.replace("/entrar");
        }}
      >
        {t("Salir ({correo})", { correo: profile?.email ?? "" })}
      </Text>
    </Screen>
  );
}
