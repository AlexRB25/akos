import {
  Button,
  C,
  Card,
  categoryLabel,
  Chip,
  dbError,
  Empty,
  ErrorText,
  Field,
  Loading,
  minutes,
  MODE_ICON,
  MODE_LABEL,
  Muted,
  Pill,
  priceLabel,
  Row,
  Screen,
  Sheet,
  styles,
  supabase,
  t,
  Toggle,
  usage,
  useCategories,
  usePlanLimit,
  useSession,
  type Mode,
  type PriceType,
  type Service,
} from "@akos/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

type Edit = {
  id?: string;
  name: string;
  description: string;
  category_id: string | null;
  price_type: PriceType;
  price: string;
  duration_min: string;
  modes: Mode[];
  active: boolean;
};

// Etiquetas en español; se traducen al pintarlas.
const PRICE_TYPES: [PriceType, string][] = [
  ["fijo", "Precio fijo"],
  ["desde", "Desde"],
  ["cotizar", "A cotizar"],
];
const DURATIONS = [30, 60, 90, 120, 180];

/** Servicios que se pueden agendar: nombre, precio, duración y dónde se dan. */
export default function Services() {
  const { pro } = useSession();
  const params = useLocalSearchParams<{ inicio?: string }>();
  const categories = useCategories();
  const [rows, setRows] = useState<Service[] | null>(null);
  const [mine, setMine] = useState<string[]>([]);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();
  const limit = usePlanLimit(pro?.id, "servicios");

  const load = useCallback(async () => {
    if (!pro) return;
    const db = supabase();
    const [services, cats] = await Promise.all([
      db.from("services").select("*").eq("pro_id", pro.id).order("sort").order("name"),
      db.from("pro_categories").select("category_id").eq("pro_id", pro.id),
    ]);
    setRows((services.data ?? []) as Service[]);
    setMine((cats.data ?? []).map((row: { category_id: string }) => row.category_id));
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !rows) return <Loading />;
  const blank = (): Edit => ({
    name: "",
    description: "",
    category_id: mine.find((id) => categories.find((c) => c.id === id)?.parent_id) ?? mine[0] ?? null,
    price_type: "fijo",
    price: "",
    duration_min: "60",
    modes: pro.modes,
    active: true,
  });

  const save = async () => {
    if (!edit) return;
    setError("");
    if (edit.name.trim().length < 2) return setError(t("Escribe el nombre del servicio."));
    const price = edit.price.trim() ? Number(edit.price.replace(",", ".")) : null;
    if (edit.price_type !== "cotizar" && (price === null || Number.isNaN(price) || price < 0)) return setError(t("Escribe el precio."));
    const duration = Math.round(Number(edit.duration_min));
    if (!(duration >= 10 && duration <= 720)) return setError(t("La duración va de 10 a 720 minutos."));
    if (edit.modes.length === 0) return setError(t("Elige dónde das este servicio."));
    const row = {
      pro_id: pro.id,
      name: edit.name.trim(),
      description: edit.description.trim(),
      category_id: edit.category_id,
      price_type: edit.price_type,
      price: edit.price_type === "cotizar" ? null : price,
      duration_min: duration,
      modes: edit.modes,
      active: edit.active,
      ...(edit.id ? {} : { sort: rows.length }),
    };
    const db = supabase().from("services");
    const { error } = edit.id ? await db.update(row).eq("id", edit.id) : await db.insert(row);
    if (error) return setError(dbError(error));
    setEdit(null);
    await load();
  };

  return (
    <Screen>
      {params.inicio === "1" && (
        <Card style={{ borderColor: C.money, backgroundColor: C.moneySoft }}>
          <Text style={{ color: C.money, fontWeight: "700" }}>{t("¡Tu perfil ya está en el mapa!")}</Text>
          <Muted>{t("Agrega tus servicios para que te puedan agendar. Te pusimos un horario de lunes a sábado; ajústalo en Mi perfil → Horarios.")}</Muted>
        </Card>
      )}
      <Button title={t("Horario de trabajo (días y horas)")} icon="time-outline" variant="outline" onPress={() => router.push("/horarios")} />
      {limit != null && <Muted>{t("Servicios: {uso} que permite tu plan.", { uso: usage(rows.length, limit) })}</Muted>}
      {limit != null && rows.length >= limit ? (
        <Button title={t("Llegaste al límite de tu plan · Ver planes")} icon="rocket-outline" variant="outline" onPress={() => router.push("/plan")} />
      ) : (
        <Button title={t("Agregar servicio")} icon="add" onPress={() => setEdit(blank())} />
      )}
      {rows.length === 0 && <Empty title={t("Todavía no tienes servicios")}>{t("Por ejemplo: «Consulta inicial», «Instalación de contacto», «Pastel 20 personas».")}</Empty>}
      {rows.map((s) => (
        <Pressable
          key={s.id}
          onPress={() =>
            setEdit({
              id: s.id,
              name: s.name,
              description: s.description,
              category_id: s.category_id,
              price_type: s.price_type,
              price: s.price != null ? String(s.price) : "",
              duration_min: String(s.duration_min),
              modes: s.modes,
              active: s.active,
            })
          }
        >
          <Card style={!s.active ? { opacity: 0.6 } : undefined}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "700", color: C.text, flex: 1 }}>{s.name}</Text>
              <Text style={{ fontWeight: "700", color: C.text }}>{priceLabel(s.price_type, s.price)}</Text>
            </Row>
            <Muted>
              {minutes(s.duration_min)} · {s.modes.map((m) => `${MODE_ICON[m]} ${t(MODE_LABEL[m])}`).join(" · ")}
            </Muted>
            {s.category_id && <Muted>{categoryLabel(categories, s.category_id)}</Muted>}
            {!s.active && <Pill label={t("Oculto")} />}
          </Card>
        </Pressable>
      ))}

      <Sheet visible={edit !== null} title={edit?.id ? t("Editar servicio") : t("Nuevo servicio")} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Field label={t("Nombre")} value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
            <Field label={t("Descripción (opcional)")} multiline value={edit.description} onChangeText={(description) => setEdit({ ...edit, description })} />
            {mine.length > 0 && (
              <>
                <Text style={styles.label}>{t("Categoría")}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {mine.map((id) => (
                    <Chip key={id} label={categoryLabel(categories, id)} on={edit.category_id === id} onPress={() => setEdit({ ...edit, category_id: edit.category_id === id ? null : id })} />
                  ))}
                </View>
              </>
            )}
            <Text style={styles.label}>{t("Precio")}</Text>
            <Row style={{ flexWrap: "wrap" }}>
              {PRICE_TYPES.map(([type, label]) => (
                <Chip key={type} label={t(label)} on={edit.price_type === type} onPress={() => setEdit({ ...edit, price_type: type })} />
              ))}
            </Row>
            {edit.price_type !== "cotizar" ? (
              <Field label={t("Precio (MXN)")} keyboardType="decimal-pad" value={edit.price} onChangeText={(price) => setEdit({ ...edit, price })} />
            ) : (
              <Muted>{t("El precio se acuerda en la cita.")}</Muted>
            )}
            <Text style={styles.label}>{t("Duración (lo que se aparta en tu agenda)")}</Text>
            <Row style={{ flexWrap: "wrap" }}>
              {DURATIONS.map((m) => (
                <Chip key={m} label={minutes(m)} on={edit.duration_min === String(m)} onPress={() => setEdit({ ...edit, duration_min: String(m) })} />
              ))}
            </Row>
            <Field label={t("Minutos")} keyboardType="number-pad" value={edit.duration_min} onChangeText={(duration_min) => setEdit({ ...edit, duration_min })} />
            <Text style={styles.label}>{t("Dónde lo das")}</Text>
            <Row style={{ flexWrap: "wrap" }}>
              {pro.modes.map((m) => {
                const on = edit.modes.includes(m);
                return <Chip key={m} label={`${MODE_ICON[m]} ${t(MODE_LABEL[m])}`} on={on} onPress={() => setEdit({ ...edit, modes: on ? edit.modes.filter((x) => x !== m) : [...edit.modes, m] })} />;
              })}
            </Row>
            <Toggle label={t("Visible para agendar")} value={edit.active} onChange={(active) => setEdit({ ...edit, active })} />
            <ErrorText>{error}</ErrorText>
            <Button title={t("Guardar")} onPress={save} />
            {edit.id && (
              <Button
                title={t("Borrar servicio")}
                variant="danger"
                onPress={() =>
                  Alert.alert(t("Borrar servicio"), t("Las citas que ya tienes con este servicio se conservan."), [
                    { text: t("Cancelar") },
                    {
                      text: t("Borrar"),
                      style: "destructive",
                      onPress: async () => {
                        const { error } = await supabase().from("services").delete().eq("id", edit.id!);
                        if (error) return setError(dbError(error));
                        setEdit(null);
                        await load();
                      },
                    },
                  ])
                }
              />
            )}
          </>
        )}
      </Sheet>
    </Screen>
  );
}
