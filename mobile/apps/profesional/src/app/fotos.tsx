import { Ionicons } from "@expo/vector-icons";
import { Button, C, dbError, Empty, ErrorText, Field, Loading, mediaUrl, Muted, removeMedia, Screen, Sheet, supabase, t, uploadMedia, usage, usePlanLimit, useSession, type ProPhoto } from "@akos/shared";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useState } from "react";
import { Alert, Dimensions, Pressable, Text, View } from "react-native";

/** Fotos de trabajos: subir varias, ponerles pie y borrar. Las ven tus clientes en tu perfil. */
export default function Photos() {
  const { pro, session } = useSession();
  const [rows, setRows] = useState<ProPhoto[] | null>(null);
  const [edit, setEdit] = useState<{ row: ProPhoto; caption: string } | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(0);
  const router = useRouter();
  const limit = usePlanLimit(pro?.id, "fotos");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("pro_photos").select("*").eq("pro_id", pro.id).order("sort").order("created_at", { ascending: false });
    setRows((data ?? []) as ProPhoto[]);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !session || !rows) return <Loading />;
  const size = (Dimensions.get("window").width - 32 - 16) / 3;

  const add = async () => {
    setError("");
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsMultipleSelection: true, selectionLimit: 10 });
    if (picked.canceled) return;
    // Solo las que caben en el plan; la base rechaza las que pasen el límite.
    const room = limit == null ? picked.assets.length : Math.max(0, limit - rows.length);
    const assets = picked.assets.slice(0, room);
    if (assets.length < picked.assets.length) setError(t("Tu plan permite {limite} fotos: subimos solo {n}.", { limite: limit ?? 0, n: assets.length }));
    setUploading(assets.length);
    for (const asset of assets) {
      const { path, error } = await uploadMedia(session.user.id, asset.uri, asset.mimeType ?? "image/jpeg");
      if (error) {
        setError(dbError(error));
        break;
      }
      const saved = await supabase().from("pro_photos").insert({ pro_id: pro.id, path, sort: 0 });
      if (saved.error) {
        await removeMedia(path);
        setError(dbError(saved.error));
        break;
      }
      setUploading((n) => n - 1);
    }
    setUploading(0);
    await load();
  };

  return (
    <Screen>
      <Muted>{t("Sube fotos de tus trabajos terminados ({uso}). Toca una para ponerle descripción o borrarla.", { uso: usage(rows.length, limit) })}</Muted>
      {limit != null && rows.length >= limit ? (
        <Button title={t("Llegaste al límite de tu plan · Ver planes")} icon="rocket-outline" variant="outline" onPress={() => router.push("/plan")} />
      ) : (
        <Button title={uploading ? t("Subiendo… ({n})", { n: uploading }) : t("Agregar fotos")} icon="images-outline" disabled={uploading > 0} onPress={add} />
      )}
      <ErrorText>{error}</ErrorText>
      {rows.length === 0 && <Empty title={t("Aún no tienes fotos")}>{t("Los perfiles con fotos reciben más citas.")}</Empty>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {rows.map((photo) => (
          <Pressable key={photo.id} onPress={() => setEdit({ row: photo, caption: photo.caption })}>
            <Image source={{ uri: mediaUrl(photo.path) ?? undefined }} style={{ width: size, height: size, borderRadius: 10, backgroundColor: C.border }} contentFit="cover" />
            {!!photo.caption && (
              <View style={{ position: "absolute", bottom: 4, right: 4 }}>
                <Ionicons name="chatbox-ellipses" size={16} color="#fff" />
              </View>
            )}
          </Pressable>
        ))}
      </View>
      <Sheet visible={edit !== null} title={t("Foto")} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Image source={{ uri: mediaUrl(edit.row.path) ?? undefined }} style={{ width: "100%", height: 240, borderRadius: 12 }} contentFit="cover" />
            <Field label={t("Descripción")} placeholder={t("Instalación eléctrica en cocina")} value={edit.caption} onChangeText={(caption) => setEdit({ ...edit, caption })} />
            <Button
              title={t("Guardar")}
              onPress={async () => {
                const { error } = await supabase().from("pro_photos").update({ caption: edit.caption.trim().slice(0, 200) }).eq("id", edit.row.id);
                if (error) return Alert.alert(t("No se pudo"), dbError(error));
                setEdit(null);
                await load();
              }}
            />
            <Button
              title={t("Poner primero")}
              variant="outline"
              onPress={async () => {
                const first = Math.min(0, ...rows.map((r) => r.sort)) - 1;
                await supabase().from("pro_photos").update({ sort: first }).eq("id", edit.row.id);
                setEdit(null);
                await load();
              }}
            />
            <Button
              title={t("Borrar foto")}
              variant="danger"
              onPress={async () => {
                const { error } = await supabase().from("pro_photos").delete().eq("id", edit.row.id);
                if (error) return Alert.alert(t("No se pudo"), dbError(error));
                await removeMedia(edit.row.path);
                setEdit(null);
                await load();
              }}
            />
            <Text style={{ color: C.muted, fontSize: 12 }}>{t("Las fotos son públicas en tu perfil.")}</Text>
          </>
        )}
      </Sheet>
    </Screen>
  );
}
