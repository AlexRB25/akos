import { Ionicons } from "@expo/vector-icons";
import { Avatar, C, Card, dbError, mediaUrl, Muted, Pill, Row, Screen, Stars, supabase, t, Toggle, uploadMedia, useSession } from "@akos/shared";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useRouter, type Href } from "expo-router";
import { Alert, Pressable, Text, View } from "react-native";

const LINKS: {
  href: Href;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
}[] = [
  {
    href: "/datos",
    icon: "create-outline",
    title: "Editar perfil",
    hint: "Datos, contacto, ubicación, cómo atiendes y agenda",
  },
  {
    href: "/categorias",
    icon: "pricetags-outline",
    title: "Categorías",
    hint: "Dónde te encuentran (abogado penal, electricista…)",
  },
  {
    href: "/servicios",
    icon: "list-outline",
    title: "Servicios",
    hint: "Lo que tus clientes agendan, con precio y duración",
  },
  {
    href: "/horarios",
    icon: "time-outline",
    title: "Horarios y días libres",
    hint: "Cuándo te pueden agendar",
  },
  {
    href: "/fotos",
    icon: "images-outline",
    title: "Fotos de trabajos",
    hint: "Muestra lo que haces",
  },
  {
    href: "/documentos",
    icon: "shield-checkmark-outline",
    title: "Documentos y verificación",
    hint: "Identificación y cédula para tu insignia de verificado",
  },
];

/** Mi perfil: foto, portada, pausa y accesos a cada parte del perfil. */
export default function MyProfile() {
  const { pro, session, reload } = useSession();
  const router = useRouter();
  if (!pro || !session) return null;

  const pick = async (field: "avatar_path" | "cover_path") => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      allowsEditing: true,
      aspect: field === "avatar_path" ? [1, 1] : [16, 9],
    });
    if (picked.canceled) return;
    const asset = picked.assets[0];
    const { path, error } = await uploadMedia(session.user.id, asset.uri, asset.mimeType ?? "image/jpeg");
    if (error) return Alert.alert(t("No se pudo subir"), dbError(error));
    const { error: saveError } = await supabase()
      .from("pros")
      .update({ [field]: path })
      .eq("id", pro.id);
    if (saveError) return Alert.alert(t("No se pudo guardar"), dbError(saveError));
    await reload();
  };
  const cover = mediaUrl(pro.cover_path);

  return (
    <Screen padded={false}>
      <Pressable onPress={() => pick("cover_path")} style={{ height: 130, backgroundColor: C.ink }}>
        {cover && <Image source={{ uri: cover }} style={{ flex: 1 }} contentFit="cover" />}
        <View
          style={{
            position: "absolute",
            right: 10,
            top: 10,
            backgroundColor: "rgba(0,0,0,0.5)",
            borderRadius: 99,
            padding: 6,
          }}
        >
          <Ionicons name="camera" size={16} color="#fff" />
        </View>
      </Pressable>
      <View style={{ padding: 16, gap: 12, marginTop: -44 }}>
        <Pressable
          onPress={() => pick("avatar_path")}
          style={{
            alignSelf: "flex-start",
            borderWidth: 3,
            borderColor: "#fff",
            borderRadius: 46,
          }}
        >
          <Avatar path={pro.avatar_path} name={pro.name} size={80} />
        </Pressable>
        <View style={{ gap: 4 }}>
          <Row style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 22,
                fontWeight: "800",
                color: C.text,
                flexShrink: 1,
              }}
            >
              {pro.name}
            </Text>
            {pro.verified && <Ionicons name="checkmark-circle" size={20} color={C.info} />}
          </Row>
          {!!pro.headline && <Text style={{ color: C.text }}>{pro.headline}</Text>}
          <Row style={{ flexWrap: "wrap" }}>
            <Stars value={pro.rating_avg} count={pro.rating_count} />
            <Pill label={pro.plan === "free" ? t("Plan Gratis") : t("Plan Pro")} tone={pro.plan === "free" ? "muted" : "brand"} />
            {!pro.verified && <Pill label={t("Sin verificar")} tone="gold" />}
          </Row>
        </View>
        <Card>
          <Toggle
            label={pro.active ? t("Perfil visible") : t("Perfil en pausa")}
            hint={pro.active ? t("Apareces en el mapa y te pueden agendar.") : t("No apareces en el mapa ni recibes citas nuevas.")}
            value={pro.active}
            onChange={async (active) => {
              const { error } = await supabase().from("pros").update({ active }).eq("id", pro.id);
              if (error) Alert.alert(t("No se pudo"), dbError(error));
              await reload();
            }}
          />
          {pro.suspended && <Muted style={{ color: C.danger }}>{t("Tu perfil fue suspendido por el equipo de Akos. Escríbenos para revisarlo.")}</Muted>}
        </Card>
        {LINKS.map((link) => (
          <Pressable key={link.title} onPress={() => router.push(link.href)}>
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Ionicons name={link.icon} size={22} color={C.brand} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700", color: C.text }}>{t(link.title)}</Text>
                <Muted>{t(link.hint)}</Muted>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.muted} />
            </Card>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
