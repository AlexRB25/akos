import {
  Button,
  Card,
  Chip,
  dateShort,
  dbError,
  ErrorText,
  Field,
  H2,
  Loading,
  Muted,
  parentsOf,
  Pill,
  Row,
  Screen,
  supabase,
  useCategories,
  usePlanLimit,
  useSession,
  type CategoryRequest,
} from "@akos/shared";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";

import { CategoryPicker } from "@/components/CategoryPicker";

const STATUS: Record<CategoryRequest["status"], { label: string; tone: "gold" | "ok" | "bad" }> = {
  pendiente: { label: "En revisión", tone: "gold" },
  aprobada: { label: "Agregada", tone: "ok" },
  rechazada: { label: "No agregada", tone: "bad" },
};

/** Categorías y subcategorías donde aparece el profesional, y solicitudes de profesión o especialidad nueva. */
export default function Categories() {
  const { pro } = useSession();
  const router = useRouter();
  const categories = useCategories();
  const [value, setValue] = useState<string[] | null>(null);
  const [requests, setRequests] = useState<CategoryRequest[]>([]);
  const [error, setError] = useState("");
  // Solicitud nueva: parent null = profesión nueva; con id = especialidad dentro de esa categoría.
  const [ask, setAsk] = useState<{
    parent: string | null;
    name: string;
    note: string;
  } | null>(null);
  const [askError, setAskError] = useState("");
  const limit = usePlanLimit(pro?.id, "categorias");

  const loadRequests = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("category_requests").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false });
    setRequests((data ?? []) as CategoryRequest[]);
  }, [pro]);

  useEffect(() => {
    if (!pro) return;
    supabase()
      .from("pro_categories")
      .select("category_id")
      .eq("pro_id", pro.id)
      .then(({ data }) => setValue((data ?? []).map((row: { category_id: string }) => row.category_id)));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void loadRequests();
  }, [pro, loadRequests]);

  if (!pro || !value) return <Loading />;
  const nameOf = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "";

  const sendRequest = async () => {
    if (!ask) return;
    setAskError("");
    if (ask.name.trim().length < 2) return setAskError(ask.parent ? "Escribe la especialidad." : "Escribe tu profesión.");
    if (!ask.parent && ask.note.trim().length < 5) return setAskError("Cuéntanos en pocas palabras qué haces.");
    const { error } = await supabase()
      .from("category_requests")
      .insert({
        pro_id: pro.id,
        parent_id: ask.parent,
        name: ask.name.trim(),
        note: ask.note.trim().slice(0, 300),
      });
    if (error) return setAskError(dbError(error));
    setAsk(null);
    await loadRequests();
    Alert.alert("Enviada", "La revisamos y te avisamos cuando la agreguemos.");
  };

  return (
    <Screen>
      <Muted>Elige dónde te encuentran. Una subcategoría (por ejemplo Abogados → Penal) te pone también en su categoría.</Muted>
      {limit != null && (
        <Muted>
          Tu plan te deja aparecer en {limit} {limit === 1 ? "categoría" : "categorías"} (llevas {value.length}).
        </Muted>
      )}
      <CategoryPicker value={value} onChange={setValue} />
      <ErrorText>{error}</ErrorText>
      <Button
        title="Guardar"
        onPress={async () => {
          setError("");
          if (value.length === 0) return setError("Elige al menos una categoría.");
          if (limit != null && value.length > limit) return setError(`Tu plan permite ${limit} categorías; quita alguna o mejora tu plan en Más → Plan.`);
          const db = supabase().from("pro_categories");
          const removed = await db
            .delete()
            .eq("pro_id", pro.id)
            .not("category_id", "in", `(${value.join(",")})`);
          if (removed.error) return setError(dbError(removed.error));
          const added = await supabase()
            .from("pro_categories")
            .upsert(
              value.map((category_id) => ({ pro_id: pro.id, category_id })),
              { ignoreDuplicates: true },
            );
          if (added.error) return setError(dbError(added.error));
          router.back();
        }}
      />

      <Card>
        <H2>¿No encuentras tu profesión o especialidad?</H2>
        <Muted>Escríbela y el equipo de Akos la agrega. Te avisamos cuando ya aparezcas en ella.</Muted>
        {ask ? (
          <View style={{ gap: 10 }}>
            <Text style={{ fontWeight: "600" }}>¿Qué quieres agregar?</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              <Chip label="Una profesión nueva" on={ask.parent === null} onPress={() => setAsk({ ...ask, parent: null })} />
              {parentsOf(categories).map((p) => (
                <Chip key={p.id} label={`Especialidad en ${p.name}`} on={ask.parent === p.id} onPress={() => setAsk({ ...ask, parent: p.id })} />
              ))}
            </View>
            <Field
              label={ask.parent ? `Especialidad en ${nameOf(ask.parent)}` : "Tu profesión"}
              placeholder={ask.parent ? "Ej.: Agrario" : "Ej.: Reparación de celulares"}
              value={ask.name}
              onChangeText={(name) => setAsk({ ...ask, name })}
            />
            <Field
              label={ask.parent ? "Nota (opcional)" : "¿Qué haces?"}
              placeholder="Ej.: Reparación de celulares — arreglo pantallas y baterías de celulares y tablets"
              multiline
              value={ask.note}
              onChangeText={(note) => setAsk({ ...ask, note })}
            />
            <ErrorText>{askError}</ErrorText>
            <Row>
              <View style={{ flex: 1 }}>
                <Button title="Cancelar" variant="outline" onPress={() => setAsk(null)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Enviar" onPress={sendRequest} />
              </View>
            </Row>
          </View>
        ) : (
          <Button title="Pedir una nueva" variant="outline" icon="add-circle-outline" onPress={() => setAsk({ parent: null, name: "", note: "" })} />
        )}
        {requests.map((r) => (
          <View key={r.id} style={{ gap: 2, paddingTop: 8 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "600", flex: 1 }}>{r.parent_id ? `${nameOf(r.parent_id)} · ${r.name}` : r.name}</Text>
              <Pill label={STATUS[r.status].label} tone={STATUS[r.status].tone} />
            </Row>
            <Muted>
              Enviada el {dateShort(r.created_at)}
              {r.admin_note ? ` · ${r.admin_note}` : ""}
            </Muted>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
