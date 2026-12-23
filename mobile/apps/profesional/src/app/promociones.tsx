import { Ionicons } from "@expo/vector-icons";
import {
  addDays,
  Button,
  C,
  Card,
  Chip,
  dateShort,
  dbError,
  Empty,
  ErrorText,
  Field,
  Loading,
  mediaUrl,
  Muted,
  Pill,
  removeMedia,
  Row,
  Screen,
  Sheet,
  styles,
  supabase,
  t,
  todayMx,
  uploadMedia,
  useAppSettings,
  usePlanLimit,
  useSession,
  type Promo,
} from "@akos/shared";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";

// Etiquetas en español; se traducen al pintarlas.
const STATUS: Record<Promo["status"], { label: string; tone: "gold" | "ok" | "bad" }> = {
  pendiente: { label: "En revisión", tone: "gold" },
  aprobada: { label: "Publicada", tone: "ok" },
  rechazada: { label: "No aprobada", tone: "bad" },
};
const RADII = [5, 10, 15, 25, 50, 100];
const LENGTHS: [number | null, string][] = [
  [7, "1 semana"],
  [14, "2 semanas"],
  [30, "1 mes"],
  [null, "Sin fecha de fin"],
];

/** ¿Cuenta para el límite del plan? (no rechazada y sin terminar). */
const counts = (p: Promo) => p.status !== "rechazada" && (!p.ends_on || p.ends_on >= todayMx());
const noon = (day: string) => `${day}T12:00:00`;

/** Promociones en banner que ven los usuarios cerca del profesional. */
export default function Promos() {
  const { pro } = useSession();
  const router = useRouter();
  const settings = useAppSettings();
  const limit = usePlanLimit(pro?.id, "promociones");
  const [rows, setRows] = useState<Promo[] | null>(null);
  const [editing, setEditing] = useState<Promo | "new" | null>(null);

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("promos").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false });
    setRows((data ?? []) as Promo[]);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !settings || rows === null || limit === undefined) return <Loading />;
  const active = rows.filter(counts).length;
  const full = limit !== null && active >= limit;

  return (
    <Screen>
      <Muted>
        {settings.promo_review
          ? t("Banners que ven los usuarios que están cerca de ti. Los revisamos antes de publicarlos.")
          : t("Banners que ven los usuarios que están cerca de ti.")}
      </Muted>
      {limit === 0 ? (
        <Card style={{ borderColor: C.gold }}>
          <Text style={{ color: C.text }}>{t("Tu plan no incluye promociones. Mejora tu plan para publicarlas.")}</Text>
          <Button title={t("Ver planes")} icon="rocket-outline" onPress={() => router.push("/plan")} />
        </Card>
      ) : (
        <>
          <Muted>
            {limit === null
              ? active === 1
                ? t("Tienes 1 promoción activa (sin límite).")
                : t("Tienes {n} promociones activas (sin límite).", { n: active })
              : t("Tienes {n} de {limite} promociones activas que permite tu plan.", { n: active, limite: limit })}
          </Muted>
          {full ? (
            <Button title={t("Llegaste al límite · Ver planes")} variant="outline" icon="rocket-outline" onPress={() => router.push("/plan")} />
          ) : (
            <Button title={t("Nueva promoción")} icon="add" onPress={() => setEditing("new")} />
          )}
        </>
      )}

      {rows.length === 0 ? (
        <Empty title={t("Aún no tienes promociones")}>{t("Ej.: «2x1 en instalaciones este mes» o «Primera consulta con 20 % de descuento».")}</Empty>
      ) : (
        rows.map((promo) => (
          <Card key={promo.id}>
            <Banner title={promo.title} body={promo.body} image={mediaUrl(promo.image_path)} name={pro.name} />
            <Row style={{ flexWrap: "wrap" }}>
              <Pill label={t(STATUS[promo.status].label)} tone={STATUS[promo.status].tone} />
              {promo.paused && <Pill label={t("En pausa")} />}
              {promo.ends_on && promo.ends_on < todayMx() && <Pill label={t("Terminó")} />}
              <Pill label={`${promo.radius_km} km`} />
              <Pill label={promo.clicks === 1 ? t("1 clic") : t("{n} clics", { n: promo.clicks })} />
            </Row>
            <Muted style={{ fontSize: 12 }}>
              {promo.ends_on
                ? t("Desde el {inicio} hasta el {fin}", { inicio: dateShort(noon(promo.starts_on)), fin: dateShort(noon(promo.ends_on)) })
                : t("Desde el {inicio} sin fecha de fin", { inicio: dateShort(noon(promo.starts_on)) })}
            </Muted>
            {promo.status === "rechazada" && !!promo.admin_note && <ErrorText>{promo.admin_note}</ErrorText>}
            <Row>
              <View style={{ flex: 1 }}>
                <Button small title={t("Editar")} icon="create-outline" variant="outline" onPress={() => setEditing(promo)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  small
                  title={promo.paused ? t("Reanudar") : t("Pausar")}
                  icon={promo.paused ? "play" : "pause"}
                  variant="outline"
                  onPress={async () => {
                    const { error } = await supabase().from("promos").update({ paused: !promo.paused }).eq("id", promo.id);
                    if (error) return Alert.alert(t("No se pudo"), dbError(error));
                    await load();
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  small
                  title={t("Borrar")}
                  icon="trash-outline"
                  variant="danger"
                  onPress={() =>
                    Alert.alert(t("Borrar promoción"), t("¿Borrar esta promoción?"), [
                      { text: t("Cancelar") },
                      {
                        text: t("Borrar"),
                        style: "destructive",
                        onPress: async () => {
                          const { error } = await supabase().from("promos").delete().eq("id", promo.id);
                          if (error) return Alert.alert(t("No se pudo"), dbError(error));
                          await removeMedia(promo.image_path);
                          await load();
                        },
                      },
                    ])
                  }
                />
              </View>
            </Row>
          </Card>
        ))
      )}

      {editing && (
        <Editor
          promo={editing === "new" ? null : editing}
          maxRadius={settings.promo_max_radius_km}
          review={settings.promo_review}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
    </Screen>
  );
}

/** Cómo se ve el banner para los usuarios. */
function Banner({ title, body, image, name }: { title: string; body: string; image: string | null; name: string }) {
  return (
    <View style={{ aspectRatio: 2, borderRadius: 12, overflow: "hidden", backgroundColor: C.ink, justifyContent: "flex-end" }}>
      {image && <Image source={{ uri: image }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.35)" }} />
      {!image && (
        <Row style={{ position: "absolute", top: 10, right: 10 }}>
          <Ionicons name="megaphone-outline" size={14} color="rgba(255,255,255,0.7)" />
          <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12 }}>{t("Sube una imagen")}</Text>
        </Row>
      )}
      <View style={{ padding: 12 }}>
        <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "600" }}>{name}</Text>
        <Text style={{ color: "#fff", fontSize: 18, fontWeight: "900" }}>{title || t("Título de tu promoción")}</Text>
        {!!body && <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 13 }}>{body}</Text>}
      </View>
    </View>
  );
}

function Editor({
  promo,
  maxRadius,
  review,
  onClose,
  onSaved,
}: {
  promo: Promo | null;
  maxRadius: number;
  review: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { pro, session } = useSession();
  const [title, setTitle] = useState(promo?.title ?? "");
  const [body, setBody] = useState(promo?.body ?? "");
  const [radius, setRadius] = useState(Math.min(promo?.radius_km ?? 15, maxRadius));
  const startsOn = promo?.starts_on ?? todayMx();
  const [endsOn, setEndsOn] = useState<string | null>(promo ? promo.ends_on : addDays(todayMx(), 30));
  const [picked, setPicked] = useState<{ uri: string; mime: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!pro || !session) return null;
  const preview = picked?.uri ?? (promo ? mediaUrl(promo.image_path) : null);
  const radii = [...new Set([...RADII.filter((r) => r <= maxRadius), maxRadius])].sort((a, b) => a - b);

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: true, aspect: [2, 1] });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) return setError(t("La imagen pesa más de 5 MB."));
    setError("");
    setPicked({ uri: asset.uri, mime: asset.mimeType ?? "image/jpeg" });
  };

  const save = async () => {
    setError("");
    if (title.trim().length < 3) return setError(t("Escribe un título de al menos 3 letras."));
    if (!promo && !picked) return setError(t("Sube una imagen para tu banner."));
    setBusy(true);
    let uploaded: string | null = null;
    try {
      if (picked) {
        const result = await uploadMedia(session.user.id, picked.uri, picked.mime);
        if (result.error) throw new Error(dbError(result.error));
        uploaded = result.path;
      }
      const values = {
        title: title.trim(),
        body: body.trim().slice(0, 160),
        radius_km: radius,
        starts_on: startsOn,
        ends_on: endsOn,
        ...(uploaded ? { image_path: uploaded } : {}),
      };
      const db = supabase().from("promos");
      const { error: saveError } = promo ? await db.update(values).eq("id", promo.id) : await db.insert({ ...values, pro_id: pro.id });
      if (saveError) throw new Error(dbError(saveError));
      if (promo && uploaded) await removeMedia(promo.image_path);
      await onSaved();
    } catch (caught) {
      if (uploaded) await removeMedia(uploaded);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible title={promo ? t("Editar promoción") : t("Nueva promoción")} onClose={onClose}>
      <Banner title={title} body={body} image={preview} name={pro.name} />
      <Button small title={preview ? t("Cambiar imagen") : t("Subir imagen")} icon="image-outline" variant="outline" onPress={pick} />
      <Muted style={{ fontSize: 12 }}>{t("Horizontal (2:1) se ve mejor. Hasta 5 MB.")}</Muted>
      <Field label={t("Título ({n}/60)", { n: title.length })} maxLength={60} value={title} onChangeText={setTitle} placeholder={t("2x1 en instalaciones")} />
      <Field label={t("Texto ({n}/160)", { n: body.length })} maxLength={160} multiline value={body} onChangeText={setBody} placeholder={t("Solo en diciembre. Agenda tu cita en Akos.")} />
      <Text style={styles.label}>{t("Se ve a {n} km a la redonda", { n: radius })}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        {radii.map((r) => (
          <Chip key={r} label={`${r} km`} on={radius === r} onPress={() => setRadius(r)} />
        ))}
      </Row>
      <Text style={styles.label}>{t("Duración (desde el {fecha})", { fecha: dateShort(noon(startsOn)) })}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        {LENGTHS.map(([days, label]) => {
          const value = days === null ? null : addDays(startsOn, days);
          return <Chip key={label} label={t(label)} on={endsOn === value} onPress={() => setEndsOn(value)} />;
        })}
      </Row>
      <Muted style={{ fontSize: 12 }}>{endsOn ? t("Termina el {fecha}.", { fecha: dateShort(noon(endsOn)) }) : t("Sin fecha de fin.")}</Muted>
      {review && (
        <Muted style={{ fontSize: 12 }}>
          {promo
            ? t("La revisamos antes de publicarla; si cambias el título, el texto o la imagen se vuelve a revisar.")
            : t("La revisamos antes de publicarla.")}
        </Muted>
      )}
      <ErrorText>{error}</ErrorText>
      <Button title={busy ? t("Guardando…") : t("Guardar")} disabled={busy} onPress={save} />
    </Sheet>
  );
}
