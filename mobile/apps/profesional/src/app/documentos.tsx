import { Ionicons } from "@expo/vector-icons";
import {
  Button,
  C,
  Card,
  Chip,
  dateShort,
  docUrl,
  Empty,
  ErrorText,
  getLanguage,
  H2,
  Loading,
  Muted,
  Pill,
  removeDoc,
  Row,
  Screen,
  supabase,
  t,
  useSession,
  type DocKind,
  type ProDocument,
} from "@akos/shared";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { DOC_LABEL, isPdf, pickFile, saveDocument } from "@/components/Verification";

// Etiquetas en español; se traducen al pintarlas.
const STATUS: Record<ProDocument["status"], { label: string; tone: "gold" | "ok" | "bad" }> = {
  pendiente: { label: "En revisión", tone: "gold" },
  aprobado: { label: "Aprobado", tone: "ok" },
  rechazado: { label: "Rechazado", tone: "bad" },
};
const KINDS: DocKind[] = ["foto_titular", "identificacion", "cedula", "certificado", "otro"];

/** Documentos privados para la verificación: ver su estado, subir más y borrar los que no están aprobados. */
export default function Documents() {
  const { pro, session } = useSession();
  const [rows, setRows] = useState<ProDocument[] | null>(null);
  const [kind, setKind] = useState<DocKind>("identificacion");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("pro_documents").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false });
    const list = (data ?? []) as ProDocument[];
    setRows(list);
    // Enlaces temporales para ver las miniaturas (el bucket es privado).
    const urls: Record<string, string> = {};
    await Promise.all(
      list.map(async (doc) => {
        const url = await docUrl(doc.path);
        if (url) urls[doc.id] = url;
      }),
    );
    setPreview(urls);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !session || !rows) return <Loading />;
  const has = (k: DocKind) => rows.some((r) => r.kind === k && r.status !== "rechazado");

  const add = async () => {
    setError("");
    // La foto del titular es solo imagen; los demás pueden ser foto o PDF.
    const image = await pickFile({ selfie: kind === "foto_titular", pdf: kind !== "foto_titular" });
    if (!image) return;
    setUploading(true);
    const failed = await saveDocument(session.user.id, pro.id, kind, image);
    setUploading(false);
    if (failed) return setError(failed);
    await load();
  };

  return (
    <Screen>
      <Card>
        <Row>
          <Ionicons name={pro.verified ? "checkmark-circle" : "shield-outline"} size={26} color={pro.verified ? C.info : C.muted} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{pro.verified ? t("Perfil verificado") : t("Perfil sin verificar")}</Text>
            <Muted>
              {pro.verified
                ? t("Tus clientes ven la insignia de verificado en tu perfil.")
                : t("Sube tu foto, tu identificación y, si aplica, tu cédula. El equipo de Akos los revisa y te da la insignia de verificado.")}
            </Muted>
          </View>
        </Row>
        {!pro.verified && (
          <Muted>
            {t("Falta: {pendiente}.", {
              pendiente:
                [!has("foto_titular") && t("foto del titular"), !has("identificacion") && t("identificación oficial")].filter(Boolean).join(", ") ||
                t("nada, ya está en revisión"),
            })}
          </Muted>
        )}
      </Card>

      <Card>
        <H2>{t("Subir documento")}</H2>
        <Row style={{ alignItems: "flex-start" }}>
          <Ionicons name="lock-closed-outline" size={16} color={C.muted} />
          <Muted style={{ flex: 1 }}>{t("Son privados: solo los ve el equipo de Akos. Tus clientes no los ven.")}</Muted>
        </Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {KINDS.map((k) => (
            <Chip key={k} label={t(DOC_LABEL[k])} on={kind === k} onPress={() => setKind(k)} />
          ))}
        </View>
        <Button title={uploading ? t("Subiendo…") : t("Agregar {documento}", { documento: getLanguage() === "es" ? DOC_LABEL[kind].toLowerCase() : t(DOC_LABEL[kind]) })} icon="camera-outline" disabled={uploading} onPress={add} />
        <ErrorText>{error}</ErrorText>
      </Card>

      {rows.length === 0 && <Empty title={t("Aún no subes documentos")}>{t("Con tu identificación y tu cédula los clientes confían más en ti.")}</Empty>}
      {rows.map((doc) => (
        <Card key={doc.id} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Pressable
            onPress={async () => {
              // Se abre con un enlace temporal (el bucket es privado).
              const url = preview[doc.id] ?? (await docUrl(doc.path));
              if (url) await WebBrowser.openBrowserAsync(url);
            }}
          >
            {preview[doc.id] && !isPdf(null, doc.path) ? (
              <Image source={{ uri: preview[doc.id] }} style={{ width: 64, height: 64, borderRadius: 8, backgroundColor: C.border }} contentFit="cover" />
            ) : (
              <View style={{ width: 64, height: 64, borderRadius: 8, backgroundColor: C.border, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name={isPdf(null, doc.path) ? "document-text-outline" : "document-outline"} size={26} color={C.text} />
                {isPdf(null, doc.path) && <Text style={{ fontSize: 10, color: C.muted }}>PDF</Text>}
              </View>
            )}
          </Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontWeight: "600", color: C.text }}>
              {t(DOC_LABEL[doc.kind])}
              {doc.label ? ` · ${doc.label}` : ""}
            </Text>
            <Row style={{ flexWrap: "wrap" }}>
              <Pill label={t(STATUS[doc.status].label)} tone={STATUS[doc.status].tone} />
              <Muted>{dateShort(doc.created_at)}</Muted>
            </Row>
            {doc.status === "rechazado" && !!doc.admin_note && <Muted style={{ color: C.danger }}>{doc.admin_note}</Muted>}
          </View>
          {doc.status !== "aprobado" && (
            <Pressable
              hitSlop={10}
              onPress={() =>
                Alert.alert(t("Borrar documento"), t("¿Lo borramos?"), [
                  { text: t("Cancelar"), style: "cancel" },
                  {
                    text: t("Borrar"),
                    style: "destructive",
                    onPress: async () => {
                      const { error } = await supabase().from("pro_documents").delete().eq("id", doc.id);
                      if (error) return Alert.alert(t("No se pudo"), error.message);
                      await removeDoc(doc.path);
                      await load();
                    },
                  },
                ])
              }
            >
              <Ionicons name="trash-outline" size={20} color={C.danger} />
            </Pressable>
          )}
        </Card>
      ))}
    </Screen>
  );
}
