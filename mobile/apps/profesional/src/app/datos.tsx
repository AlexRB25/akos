import { Button, C, Card, categoryLabel, Chip, type Category, cityOf, dbError, ErrorText, H2, Loading, Muted, Screen, styles, supabase, t, useCategories, useSession } from "@akos/shared";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";

import { AgendaFields, BasicFields, draftFrom, draftToRow, LocationFields, ModeFields, type Draft } from "@/components/ProForm";

/** «Categoría · Subcategoría» en español: es lo que se guarda como profesión (igual que en el registro). */
function spanishLabel(all: Category[], id: string) {
  const category = all.find((c) => c.id === id);
  if (!category) return "";
  const parent = category.parent_id ? all.find((c) => c.id === category.parent_id) : null;
  return parent ? `${parent.name} · ${category.name}` : category.name;
}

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
    Alert.alert(t("Listo"), t("Perfil guardado."));
    router.back();
  };

  return (
    <Screen>
      <Card>
        <H2>{t("Datos y contacto")}</H2>
        <BasicFields
          draft={d}
          set={set}
          full
          profession={
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{t("Profesión que ven tus clientes")}</Text>
              <Text style={{ fontWeight: "600" }}>{d.headline || t("Sin elegir")}</Text>
              {/* Solo se elige entre sus categorías: no se escribe a mano. */}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[...new Map(mine.map((id) => [spanishLabel(categories, id), categoryLabel(categories, id)] as const).filter(([value]) => value)).entries()].map(
                  ([value, label]) => (
                    <Chip key={value} label={label} on={d.headline === value} onPress={() => set({ headline: value })} />
                  ),
                )}
              </View>
              <Muted>
                {t("¿No está tu profesión?")}{" "}
                <Text style={{ color: C.brand, fontWeight: "600" }} onPress={() => router.push("/categorias")}>
                  {t("Agrégala en Categorías")}
                </Text>
              </Muted>
            </View>
          }
        />
      </Card>
      <Card>
        <H2>{t("Ubicación")}</H2>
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
        <H2>{t("Cómo atiendes")}</H2>
        <ModeFields draft={d} set={set} />
      </Card>
      <Card>
        <H2>{t("Agenda")}</H2>
        <AgendaFields draft={d} set={set} />
      </Card>
      <ErrorText>{error}</ErrorText>
      <Button title={t("Guardar")} onPress={save} />
    </Screen>
  );
}
