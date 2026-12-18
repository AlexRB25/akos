import { Ionicons } from "@expo/vector-icons";
import { C, Chip, Muted, Row, styles, supabase, uploadDoc, removeDoc, type DocKind } from "@akos/shared";
import * as DocumentPicker from "expo-document-picker";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

/** Archivo elegido en el teléfono (foto o PDF), aún sin subir. */
export type LocalFile = { uri: string; mimeType: string; name?: string };

export const DOC_LABEL: Record<DocKind, string> = {
  foto_titular: "Foto del titular",
  identificacion: "Identificación oficial",
  cedula: "Cédula profesional",
  certificado: "Certificado o título",
  otro: "Otro documento",
};

const MAX_BYTES = 10 * 1024 * 1024;
export const isPdf = (mimeType: string | null | undefined, path = "") => mimeType === "application/pdf" || path.toLowerCase().endsWith(".pdf");

async function takePhoto(selfie: boolean): Promise<LocalFile | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    Alert.alert("Sin permiso", "Permite el uso de la cámara o elige la foto de tu galería.");
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    quality: 0.7,
    cameraType: selfie ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
  });
  return result.canceled ? null : { uri: result.assets[0].uri, mimeType: result.assets[0].mimeType ?? "image/jpeg" };
}

async function choosePhoto(): Promise<LocalFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
  return result.canceled ? null : { uri: result.assets[0].uri, mimeType: result.assets[0].mimeType ?? "image/jpeg" };
}

async function choosePdf(): Promise<LocalFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const file = result.assets[0];
  if (file.size && file.size > MAX_BYTES) {
    Alert.alert("Archivo muy pesado", "El PDF pesa más de 10 MB. Comprímelo o sube una foto del documento.");
    return null;
  }
  return { uri: file.uri, mimeType: "application/pdf", name: file.name };
}

/**
 * Pregunta de dónde sale el archivo: cámara, galería o (si `pdf`) un PDF del teléfono.
 * null si cancela o no da permiso. La foto del titular es solo imagen.
 */
export function pickFile(opts: { selfie?: boolean; pdf?: boolean } = {}): Promise<LocalFile | null> {
  return new Promise((resolve) => {
    const run = (fn: () => Promise<LocalFile | null>) => async () => resolve(await fn().catch(() => null));
    const options: { text: string; style?: "cancel"; onPress: () => void }[] = [
      { text: "Tomar foto", onPress: run(() => takePhoto(!!opts.selfie)) },
      { text: "Elegir foto", onPress: run(choosePhoto) },
    ];
    if (opts.pdf) options.push({ text: "Elegir PDF", onPress: run(choosePdf) });
    options.push({ text: "Cancelar", style: "cancel", onPress: () => resolve(null) });
    Alert.alert(opts.selfie ? "Foto del titular" : "Agregar documento", opts.pdf ? "Una foto o un PDF (hasta 10 MB)." : "¿De dónde la tomamos?", options, {
      cancelable: true,
      onDismiss: () => resolve(null),
    });
  });
}

/** Sube un documento al bucket privado y lo registra para revisión. Devuelve un mensaje si falla. */
export async function saveDocument(userId: string, proId: string, kind: DocKind, file: LocalFile, label = "") {
  const { path, error } = await uploadDoc(userId, file.uri, file.mimeType);
  if (error) return "No se pudo subir el archivo. Revisa tu conexión.";
  const saved = await supabase()
    .from("pro_documents")
    .insert({ pro_id: proId, kind, path, label: (label || file.name || "").slice(0, 100) });
  if (saved.error) {
    await removeDoc(path);
    return saved.error.message;
  }
  return null;
}

/** Documentos que se juntan en el registro y se suben al crear el perfil. */
export type LocalDocs = {
  foto_titular: LocalFile | null;
  identificacion: LocalFile[];
  /** Cédulas y certificados, cada uno con su tipo. */
  licencias: { kind: "cedula" | "certificado"; file: LocalFile }[];
};
export const EMPTY_DOCS: LocalDocs = { foto_titular: null, identificacion: [], licencias: [] };

export function docsError(docs: LocalDocs, needsLicense: boolean) {
  if (!docs.foto_titular) return "Agrega una foto del titular.";
  if (!docs.identificacion.length) return "Agrega tu identificación oficial (INE o pasaporte).";
  if (needsLicense && !docs.licencias.length) return "Para Salud y Abogados pedimos tu cédula profesional.";
  return "";
}

export async function uploadLocalDocs(userId: string, proId: string, docs: LocalDocs) {
  const jobs: [DocKind, LocalFile, string][] = [
    ...(docs.foto_titular ? [["foto_titular", docs.foto_titular, ""] as [DocKind, LocalFile, string]] : []),
    ...docs.identificacion.map((file, i): [DocKind, LocalFile, string] => ["identificacion", file, i === 0 ? "Frente" : "Reverso"]),
    ...docs.licencias.map(({ kind, file }): [DocKind, LocalFile, string] => [kind, file, ""]),
  ];
  let failed = 0;
  for (const [kind, file, label] of jobs) if (await saveDocument(userId, proId, kind, file, label)) failed++;
  return failed;
}

/** Miniatura de una foto, o ícono con nombre si es PDF. */
export function FileThumb({ file, caption, onRemove }: { file: LocalFile; caption?: string; onRemove: () => void }) {
  return (
    <View style={{ width: 84, gap: 2 }}>
      {isPdf(file.mimeType) ? (
        <View style={{ width: 84, height: 84, borderRadius: 10, backgroundColor: C.border, alignItems: "center", justifyContent: "center", padding: 4 }}>
          <Ionicons name="document-text-outline" size={28} color={C.text} />
          <Text numberOfLines={2} style={{ fontSize: 10, color: C.muted, textAlign: "center" }}>
            {file.name ?? "PDF"}
          </Text>
        </View>
      ) : (
        <Image source={{ uri: file.uri }} style={{ width: 84, height: 84, borderRadius: 10, backgroundColor: C.border }} contentFit="cover" />
      )}
      {!!caption && <Text style={{ fontSize: 11, color: C.muted, textAlign: "center" }}>{caption}</Text>}
      <Pressable onPress={onRemove} hitSlop={8} style={{ position: "absolute", top: -6, right: -6, backgroundColor: C.ink, borderRadius: 99, padding: 3 }}>
        <Ionicons name="close" size={14} color="#fff" />
      </Pressable>
    </View>
  );
}

function AddTile({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        width: 84,
        height: 84,
        borderRadius: 10,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: C.muted,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
      }}
    >
      <Ionicons name="add-circle-outline" size={22} color={C.muted} />
      <Text style={{ color: C.muted, fontSize: 11 }}>{label}</Text>
    </Pressable>
  );
}

/** Paso «Verificación» del registro. */
export function VerificationFields({ docs, set, needsLicense }: { docs: LocalDocs; set: (docs: LocalDocs) => void; needsLicense: boolean }) {
  const [licenseKind, setLicenseKind] = useState<"cedula" | "certificado">("cedula");
  return (
    <View style={{ gap: 14 }}>
      <Row style={{ alignItems: "flex-start" }}>
        <Ionicons name="lock-closed-outline" size={18} color={C.muted} />
        <Muted style={{ flex: 1 }}>Tus documentos son privados: solo los ve el equipo de Akos para darte la insignia de verificado. Tus clientes no los ven.</Muted>
      </Row>

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Foto del titular (tu cara, de frente) *</Text>
        <Row>
          {docs.foto_titular ? (
            <FileThumb file={docs.foto_titular} onRemove={() => set({ ...docs, foto_titular: null })} />
          ) : (
            <AddTile
              label="Tomar foto"
              onPress={async () => {
                const file = await pickFile({ selfie: true });
                if (file) set({ ...docs, foto_titular: file });
              }}
            />
          )}
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Identificación oficial: INE o pasaporte * (frente y, si quieres, reverso; foto o PDF)</Text>
        <Row style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
          {docs.identificacion.map((file, i) => (
            <FileThumb
              key={file.uri}
              file={file}
              caption={i === 0 ? "Frente" : "Reverso"}
              onRemove={() => set({ ...docs, identificacion: docs.identificacion.filter((_, j) => j !== i) })}
            />
          ))}
          {docs.identificacion.length < 2 && (
            <AddTile
              label={docs.identificacion.length ? "Reverso" : "Frente"}
              onPress={async () => {
                const file = await pickFile({ pdf: true });
                if (file) set({ ...docs, identificacion: [...docs.identificacion, file] });
              }}
            />
          )}
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Cédula profesional o certificados {needsLicense ? "*" : "(opcional)"}</Text>
        {needsLicense && <Muted>Para Salud y Abogados pedimos tu cédula profesional.</Muted>}
        <Row>
          <Chip label="Cédula profesional" on={licenseKind === "cedula"} onPress={() => setLicenseKind("cedula")} />
          <Chip label="Certificado o título" on={licenseKind === "certificado"} onPress={() => setLicenseKind("certificado")} />
        </Row>
        <Row style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
          {docs.licencias.map((item, i) => (
            <FileThumb
              key={item.file.uri}
              file={item.file}
              caption={item.kind === "cedula" ? "Cédula" : "Certificado"}
              onRemove={() => set({ ...docs, licencias: docs.licencias.filter((_, j) => j !== i) })}
            />
          ))}
          {docs.licencias.length < 6 && (
            <AddTile
              label={licenseKind === "cedula" ? "Cédula" : "Certificado"}
              onPress={async () => {
                const file = await pickFile({ pdf: true });
                if (file) set({ ...docs, licencias: [...docs.licencias, { kind: licenseKind, file }] });
              }}
            />
          )}
        </Row>
      </View>
    </View>
  );
}
