import { Ionicons } from "@expo/vector-icons";
import { mapsEnabled, Avatar, Button, C, Card, categoryLabel, dateShort, dbError, Empty, ErrorText, Field, H1, H2, hhmm, Loading, mediaUrl, minutes, MODE_ICON, MODE_LABEL, Muted, Pill, priceLabel, Row, Screen, SectionTitle, Sheet, Stars, supabase, t, useCategories, useSession, WEEKDAYS, whatsappNumber, type ProCard, type ProHour, type ProPhoto, type ReviewCard, type Service, TranslatedText, styles } from "@akos/shared";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Alert, Dimensions, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";

type Data = {
  pro: ProCard;
  services: Service[];
  hours: ProHour[];
  photos: ProPhoto[];
  reviews: ReviewCard[];
};

/** Perfil público de un profesional: fotos, servicios, horario, reseñas, contacto y agendar. */
export default function ProProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const categories = useCategories();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [favorite, setFavorite] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const db = supabase();
    (async () => {
      const { data: pro } = await db.from("pro_cards").select("*").eq("id", id).maybeSingle();
      if (!pro) return setData(null);
      const [services, hours, photos, reviews] = await Promise.all([
        db.from("services").select("*").eq("pro_id", id).eq("active", true).order("sort").order("name"),
        db.from("pro_hours").select("*").eq("pro_id", id).order("weekday").order("starts"),
        db.from("pro_photos").select("*").eq("pro_id", id).order("sort").order("created_at", { ascending: false }),
        db.from("review_cards").select("*").eq("pro_id", id).order("created_at", { ascending: false }).limit(30),
      ]);
      setData({
        pro: pro as ProCard,
        services: (services.data ?? []) as Service[],
        hours: (hours.data ?? []) as ProHour[],
        photos: (photos.data ?? []) as ProPhoto[],
        reviews: (reviews.data ?? []) as ReviewCard[],
      });
    })();
  }, [id]);

  useEffect(() => {
    if (!session) return;
    supabase()
      .from("favorites")
      .select("pro_id")
      .eq("user_id", session.user.id)
      .eq("pro_id", id)
      .maybeSingle()
      .then(({ data }) => setFavorite(Boolean(data)));
  }, [session, id]);

  const toggleFavorite = async () => {
    if (!session) return router.push("/entrar");
    const db = supabase().from("favorites");
    const { error } = favorite ? await db.delete().eq("user_id", session.user.id).eq("pro_id", id) : await db.insert({ user_id: session.user.id, pro_id: id });
    if (error) return Alert.alert(t("No se pudo"), dbError(error));
    setFavorite(!favorite);
  };

  if (data === undefined) return <Loading />;
  if (data === null) return <Empty title={t("Este profesional ya no está disponible.")} />;
  const { pro, services, hours, photos, reviews } = data;
  const cover = mediaUrl(pro.cover_path);
  const width = Dimensions.get("window").width;
  const book = (service?: string) =>
    router.push({
      pathname: "/agendar/[id]",
      params: { id: pro.id, ...(service ? { servicio: service } : {}) },
    });

  return (
    <Screen padded={false}>
      <Stack.Screen
        options={{
          title: pro.name,
          headerRight: () => (
            <Pressable onPress={toggleFavorite} hitSlop={10} accessibilityLabel={favorite ? t("Quitar de favoritos") : t("Agregar a favoritos")}>
              <Ionicons name={favorite ? "heart" : "heart-outline"} size={24} color={C.brand} />
            </Pressable>
          ),
        }}
      />
      <View style={{ height: 150, backgroundColor: C.ink }}>{cover && <Image source={{ uri: cover }} style={{ flex: 1 }} contentFit="cover" />}</View>
      <View style={{ padding: 16, gap: 12, marginTop: -48 }}>
        <View
          style={{
            borderWidth: 3,
            borderColor: "#fff",
            borderRadius: 48,
            alignSelf: "flex-start",
          }}
        >
          <Avatar path={pro.avatar_path} name={pro.name} size={88} />
        </View>
        <View style={{ gap: 4 }}>
          <Row style={{ gap: 6 }}>
            <View style={{ flexShrink: 1 }}>
              <H1>{pro.name}</H1>
            </View>
            {pro.verified && <Ionicons name="checkmark-circle" size={22} color={C.info} />}
          </Row>
          {!!pro.headline && <TranslatedText kind="pro" id={pro.id} field="headline" text={pro.headline} style={{ color: C.text, fontSize: 15 }} />}
          <Row style={{ flexWrap: "wrap" }}>
            <Stars value={pro.rating_avg} count={pro.rating_count} size={14} />
            {pro.featured && <Pill label={t("Destacado")} tone="brand" />}
            {pro.verified && <Pill label={t("Verificado")} tone="ok" />}
            {pro.years_experience > 0 && <Muted>· {pro.years_experience === 1 ? t("1 año de experiencia") : t("{n} años de experiencia", { n: pro.years_experience })}</Muted>}
          </Row>
          <Muted>
            {pro.category_ids
              .map((c) => categoryLabel(categories, c))
              .filter(Boolean)
              .join(" · ")}
          </Muted>
          <Muted>{pro.modes.map((m) => `${MODE_ICON[m]} ${t(MODE_LABEL[m])}${m === "domicilio" ? ` ${t("(hasta {km} km)", { km: Number(pro.home_radius_km) })}` : ""}`).join("   ")}</Muted>
        </View>

        <Row style={{ flexWrap: "wrap" }}>
          {!!pro.whatsapp && (
            <Button small title="WhatsApp" icon="logo-whatsapp" variant="outline" onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber(pro.whatsapp)}`)} />
          )}
          {!!pro.phone && <Button small title={t("Llamar")} icon="call-outline" variant="outline" onPress={() => Linking.openURL(`tel:${pro.phone}`)} />}
          {pro.show_exact_location && (
            <Button
              small
              title={t("Cómo llegar")}
              icon="navigate-outline"
              variant="outline"
              onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${pro.lat},${pro.lng}`)}
            />
          )}
          {!!pro.website && (
            <Button
              small
              title={t("Sitio")}
              icon="globe-outline"
              variant="outline"
              onPress={() => WebBrowser.openBrowserAsync(pro.website.startsWith("http") ? pro.website : `https://${pro.website}`)}
            />
          )}
          {!!pro.instagram && (
            <Button
              small
              title="Instagram"
              icon="logo-instagram"
              variant="outline"
              onPress={() => Linking.openURL(`https://instagram.com/${pro.instagram.replace(/^@/, "")}`)}
            />
          )}
        </Row>

        {pro.listed === false ? (
          <Card style={{ borderColor: C.gold, backgroundColor: C.goldSoft }}>
            <Text style={{ color: C.gold, fontWeight: "700" }}>{t("No recibe citas por ahora")}</Text>
            <Muted>{t("Puedes contactarle por teléfono o WhatsApp.")}</Muted>
          </Card>
        ) : (
          <>
            <Button title={t("Agendar cita")} icon="calendar" onPress={() => book()} disabled={services.length === 0} />
            <Muted>{pro.auto_accept ? t("Tu cita queda confirmada al agendar.") : t("El profesional confirma tu cita; te avisamos cuando la acepte.")}</Muted>
          </>
        )}

        {!!pro.about && (
          <Card>
            <H2>{t("Acerca de")}</H2>
            <TranslatedText kind="pro" id={pro.id} field="about" text={pro.about} style={{ color: C.text, lineHeight: 21 }} note />
          </Card>
        )}

        {photos.length > 0 && (
          <>
            <SectionTitle>{t("Trabajos")}</SectionTitle>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {photos.map((photo, i) => (
                <Pressable key={photo.id} onPress={() => setViewer(i)}>
                  <Image source={{ uri: mediaUrl(photo.path) ?? undefined }} style={{ width: 140, height: 140, borderRadius: 12 }} contentFit="cover" />
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        <SectionTitle>{t("Servicios")}</SectionTitle>
        {services.length === 0 && <Muted>{t("Todavía no hay servicios publicados.")}</Muted>}
        {services.map((s) => (
          <Card key={s.id}>
            <Row
              style={{
                justifyContent: "space-between",
                alignItems: "flex-start",
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <TranslatedText kind="service" id={s.id} field="name" text={s.name} style={{ fontWeight: "700", color: C.text, fontSize: 15 }} />
                <Muted>
                  {minutes(s.duration_min)} · {s.modes.map((m) => MODE_ICON[m]).join(" ")}
                </Muted>
              </View>
              <Text style={{ fontWeight: "700", color: C.text }}>{priceLabel(s.price_type, s.price)}</Text>
            </Row>
            {!!s.description && <TranslatedText kind="service" id={s.id} field="description" text={s.description} style={styles.muted} note />}
            {pro.listed !== false && <Button small title={t("Agendar")} variant="dark" onPress={() => book(s.id)} />}
          </Card>
        ))}

        <SectionTitle>{t("Horario")}</SectionTitle>
        <Card>
          {[1, 2, 3, 4, 5, 6, 0].map((day) => {
            const ranges = hours.filter((h) => h.weekday === day);
            return (
              <Row key={day} style={{ justifyContent: "space-between" }}>
                <Text style={{ color: C.text }}>{t(WEEKDAYS[day])}</Text>
                <Text style={{ color: ranges.length ? C.text : C.muted }}>
                  {ranges.length ? ranges.map((h) => `${hhmm(h.starts)}–${hhmm(h.ends)}`).join(", ") : t("Cerrado")}
                </Text>
              </Row>
            );
          })}
        </Card>

        <SectionTitle>{t("Ubicación")}</SectionTitle>
        {mapsEnabled && (
          <View style={{ height: 180, borderRadius: 14, overflow: "hidden" }}>
            <MapView
              style={{ flex: 1 }}
              scrollEnabled={false}
              initialRegion={{
                latitude: pro.lat,
                longitude: pro.lng,
                latitudeDelta: 0.03,
                longitudeDelta: 0.03,
              }}
            >
              {pro.show_exact_location ? (
                <Marker coordinate={{ latitude: pro.lat, longitude: pro.lng }} pinColor={C.brand} />
              ) : (
                <Circle center={{ latitude: pro.lat, longitude: pro.lng }} radius={800} strokeColor={C.brand} fillColor="rgba(208,19,26,0.15)" />
              )}
            </MapView>
          </View>
        )}
        <Muted>{pro.show_exact_location ? [pro.address, pro.city].filter(Boolean).join(", ") : t("Zona aproximada · {ciudad}", { ciudad: pro.city })}</Muted>

        <SectionTitle>{t("Reseñas ({n})", { n: pro.rating_count })}</SectionTitle>
        {reviews.length === 0 && <Muted>{t("Todavía no tiene reseñas.")}</Muted>}
        {reviews.map((r) => (
          <Card key={r.id}>
            <Row>
              <Avatar path={r.client_avatar} name={r.client_name} size={32} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "600", color: C.text }}>{r.client_name}</Text>
                <Muted>
                  {dateShort(r.created_at)}
                  {r.service_name ? ` · ${r.service_name}` : ""}
                </Muted>
              </View>
              <Text style={{ color: C.gold }}>{"★".repeat(r.rating)}</Text>
            </Row>
            {!!r.comment && <TranslatedText kind="review" id={r.id} field="comment" text={r.comment} style={{ color: C.text }} note />}
            {!!r.reply && (
              <View
                style={{
                  backgroundColor: C.background,
                  borderRadius: 10,
                  padding: 10,
                }}
              >
                <Text style={{ fontWeight: "600", color: C.text, fontSize: 12 }}>{t("Respuesta de {nombre}", { nombre: pro.name })}</Text>
                <TranslatedText kind="review" id={r.id} field="reply" text={r.reply} style={styles.muted} note />
              </View>
            )}
          </Card>
        ))}

        <Pressable onPress={() => (session ? setReporting(true) : router.push("/entrar"))}>
          <Text style={{ color: C.muted, textAlign: "center", padding: 12 }}>{t("Reportar este perfil")}</Text>
        </Pressable>
      </View>

      <Modal visible={viewer !== null} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.95)",
            justifyContent: "center",
          }}
        >
          <ScrollView horizontal pagingEnabled contentOffset={{ x: (viewer ?? 0) * width, y: 0 }} showsHorizontalScrollIndicator={false}>
            {photos.map((photo) => (
              <View key={photo.id} style={{ width, justifyContent: "center", gap: 10 }}>
                <Image source={{ uri: mediaUrl(photo.path) ?? undefined }} style={{ width, height: width * 1.2 }} contentFit="contain" />
                {!!photo.caption && (
                  <Text
                    style={{
                      color: "#fff",
                      textAlign: "center",
                      paddingHorizontal: 20,
                    }}
                  >
                    {photo.caption}
                  </Text>
                )}
              </View>
            ))}
          </ScrollView>
          <Pressable onPress={() => setViewer(null)} style={{ position: "absolute", top: 50, right: 20 }} hitSlop={12} accessibilityLabel={t("Cerrar")}>
            <Ionicons name="close" size={32} color="#fff" />
          </Pressable>
        </View>
      </Modal>

      <Sheet visible={reporting} title={t("Reportar perfil")} onClose={() => setReporting(false)}>
        <Muted>{t("Cuéntanos qué pasa (perfil falso, trato indebido, información engañosa…). Lo revisa el equipo de Akos.")}</Muted>
        <Field multiline value={reason} onChangeText={setReason} placeholder={t("Motivo")} />
        <ErrorText>{error}</ErrorText>
        <Button
          title={t("Enviar reporte")}
          variant="dark"
          onPress={async () => {
            setError("");
            if (reason.trim().length < 5) return setError(t("Escribe el motivo (al menos 5 letras)."));
            const { error } = await supabase().from("reports").insert({
              reporter_id: session?.user.id,
              pro_id: pro.id,
              reason: reason.trim(),
            });
            if (error) return setError(dbError(error));
            setReporting(false);
            setReason("");
            Alert.alert(t("Gracias"), t("Recibimos tu reporte."));
          }}
        />
      </Sheet>
    </Screen>
  );
}
