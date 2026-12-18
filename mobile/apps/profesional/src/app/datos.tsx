import { Button, C, Card, categoryLabel, Chip, cityOf, dbError, ErrorText, H2, Loading, Muted, Screen, styles, supabase, useCategories, useSession } from "@akos/shared";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";

import { AgendaFields, BasicFields, draftFrom, draftToRow, LocationFields, ModeFields, type Draft } from "@/components/ProForm";

/** Editar todo el perfil profesional en una pantalla. */
export default function EditProfile() {
  const { pro, profile, reload } = useSession();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const categories = useCategories();
  const [mine, setMine] = useState<string[]>([]);
  useEffect(() => {
    if (!pro) return;
    supabase()
      .from("pro_categories")
      .select("category_id")
      .eq("pro_id", pro.id)
      .then(({ data }) => setMine((data ?? []).map((row: { category_id: string }) => row.category_id)));
  }, [pro]);
  if (!pro) return <Loading />;
  const d =
    draft ??
    draftFrom(pro, {
      name: profile?.full_name ?? "",
      phone: profile?.phone ?? "",
    });
  const set = (values: Partial<Draft>) => setDraft({ ...d, ...values });

  const save = async () => {
    setError("");
    const result = draftToRow(d);
    if ("error" in result) return setError(result.error);
    const { error } = await supabase().from("pros").update(result.row).eq("id", pro.id);
    if (error) return setError(dbError(error));
    await reload();
    Alert.alert("Listo", "Perfil guardado.");
    router.back();
  };

  return (
    <Screen>
      <Card>
        <H2>Datos y contacto</H2>
        <BasicFields
          draft={d}
          set={set}
          full
          profession={
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Profesión que ven tus clientes</Text>
              <Text style={{ fontWeight: "600" }}>{d.headline || "Sin elegir"}</Text>
              {/* Solo se elige entre sus categorías: no se escribe a mano. */}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[...new Set(mine.map((id) => categoryLabel(categories, id)).filter(Boolean))].map((label) => (
                  <Chip key={label} label={label} on={d.headline === label} onPress={() => set({ headline: label })} />
                ))}
              </View>
              <Muted>
                ¿No está tu profesión?{" "}
                <Text style={{ color: C.brand, fontWeight: "600" }} onPress={() => router.push("/categorias")}>
                  Agrégala en Categorías
                </Text>
              </Muted>
            </View>
          }
        />
      </Card>
      <Card>
        <H2>Ubicación</H2>
        <LocationFields
          draft={d}
          set={set}
          onPlace={async (place) =>
            setDraft({
              ...d,
              place,
              city: (await cityOf(place.lat, place.lng)) || d.city,
            })
          }
        />
      </Card>
      <Card>
        <H2>Cómo atiendes</H2>
        <ModeFields draft={d} set={set} />
      </Card>
      <Card>
        <H2>Agenda</H2>
        <AgendaFields draft={d} set={set} />
      </Card>
      <ErrorText>{error}</ErrorText>
      <Button title="Guardar" onPress={save} />
    </Screen>
  );
}
