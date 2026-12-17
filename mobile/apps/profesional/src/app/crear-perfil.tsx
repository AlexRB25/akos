import { Button, C, Card, cityOf, dbError, ErrorText, H1, H2, Loading, Muted, Row, Screen, supabase, unregisterPush, useSession } from "@akos/shared";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { CategoryPicker } from "@/components/CategoryPicker";
import { BasicFields, draftFrom, draftToRow, LocationFields, ModeFields, type Draft } from "@/components/ProForm";

const STEPS = ["Tus datos", "Ubicación", "Categorías", "Cómo atiendes"];

// Horario inicial (lunes a viernes 9–18, sábado 9–14); se ajusta después en Horarios.
const DEFAULT_HOURS = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, starts: "09:00", ends: "18:00" })).concat([{ weekday: 6, starts: "09:00", ends: "14:00" }]);

/** Asistente para crear el perfil profesional la primera vez. */
export default function CreateProfile() {
  const { session, profile, pro, loading, reload } = useSession();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [error, setError] = useState("");

  if (loading) return <Loading />;
  if (!session) return <Redirect href="/entrar" />;
  if (pro) return <Redirect href="/" />;
  const d = draft ?? draftFrom(null, { name: profile?.full_name ?? "", phone: profile?.phone ?? "" });
  const set = (values: Partial<Draft>) => setDraft({ ...d, ...values });

  const next = () => {
    setError("");
    if (step === 0 && d.name.trim().length < 2) return setError("Escribe tu nombre o el de tu negocio.");
    if (step === 1 && !d.place) return setError("Elige tu ubicación en el mapa.");
    if (step === 2 && categories.length === 0) return setError("Elige al menos una categoría para que te encuentren.");
    setStep(step + 1);
  };

  const finish = async () => {
    setError("");
    const result = draftToRow(d);
    if ("error" in result) return setError(result.error);
    const db = supabase();
    const { data, error } = await db
      .from("pros")
      .insert({ ...result.row, owner_id: session.user.id })
      .select("id")
      .single();
    if (error) return setError(dbError(error));
    await Promise.all([
      db.from("pro_categories").insert(categories.map((category_id) => ({ pro_id: data.id, category_id }))),
      db.from("pro_hours").insert(DEFAULT_HOURS.map((h) => ({ ...h, pro_id: data.id }))),
    ]);
    await reload();
    router.replace("/");
    router.push({ pathname: "/servicios", params: { inicio: "1" } });
  };

  return (
    <Screen>
      <H1>Aparece en el mapa de Akos</H1>
      <Muted>Es gratis. Paso {step + 1} de {STEPS.length}: {STEPS[step]}</Muted>
      <Row>
        {STEPS.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? C.brand : C.border }} />
        ))}
      </Row>
      <Card>
        <H2>{STEPS[step]}</H2>
        {step === 0 && <BasicFields draft={d} set={set} />}
        {step === 1 && (
          <LocationFields
            draft={d}
            set={set}
            onPlace={async (place) => {
              const city = d.city || (await cityOf(place.lat, place.lng));
              setDraft({ ...d, place, city, address: d.address || (place.label !== "Mi ubicación" ? place.label : "") });
            }}
          />
        )}
        {step === 2 && (
          <>
            <Muted>Elige tu categoría y, si aplica, tu especialidad (por ejemplo Abogados → Familiar).</Muted>
            <CategoryPicker value={categories} onChange={setCategories} />
          </>
        )}
        {step === 3 && <ModeFields draft={d} set={set} />}
        <ErrorText>{error}</ErrorText>
        <Row>
          {step > 0 && (
            <View style={{ flex: 1 }}>
              <Button title="Atrás" variant="outline" onPress={() => setStep(step - 1)} />
            </View>
          )}
          <View style={{ flex: 1 }}>{step < STEPS.length - 1 ? <Button title="Siguiente" onPress={next} /> : <Button title="Crear mi perfil" onPress={finish} />}</View>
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
        Salir ({profile?.email})
      </Text>
    </Screen>
  );
}
