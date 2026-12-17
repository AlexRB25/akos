import { Button, Card, cityOf, dbError, ErrorText, H2, Loading, Screen, supabase, useSession } from "@akos/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

import { AgendaFields, BasicFields, draftFrom, draftToRow, LocationFields, ModeFields, type Draft } from "@/components/ProForm";

/** Editar todo el perfil profesional en una pantalla. */
export default function EditProfile() {
  const { pro, profile, reload } = useSession();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  if (!pro) return <Loading />;
  const d = draft ?? draftFrom(pro, { name: profile?.full_name ?? "", phone: profile?.phone ?? "" });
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
        <BasicFields draft={d} set={set} full />
      </Card>
      <Card>
        <H2>Ubicación</H2>
        <LocationFields
          draft={d}
          set={set}
          onPlace={async (place) => setDraft({ ...d, place, city: (await cityOf(place.lat, place.lng)) || d.city })}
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
