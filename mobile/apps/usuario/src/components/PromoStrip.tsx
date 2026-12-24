import { Ionicons } from "@expo/vector-icons";
import { C, distance, mediaUrl, supabase, t, TranslatedText, type NearbyPromo } from "@akos/shared";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

/**
 * Promociones de profesionales cerca de un punto (cada una llega hasta el radio que eligió su profesional).
 * No muestra nada si no hay promociones o todavía no hay ubicación.
 */
export function PromoStrip({ lat, lng, compact = false }: { lat: number | undefined; lng: number | undefined; compact?: boolean }) {
  const router = useRouter();
  const [promos, setPromos] = useState<NearbyPromo[]>([]);

  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    let alive = true;
    void supabase()
      .rpc("nearby_promos", { p_lat: lat, p_lng: lng, p_limit: 8 })
      .then(({ data }) => {
        if (alive) setPromos((data ?? []) as NearbyPromo[]);
      });
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  if (promos.length === 0) return null;

  const open = (promo: NearbyPromo) => {
    void supabase().rpc("promo_click", { p_id: promo.id });
    router.push({ pathname: "/pro/[id]", params: { id: promo.pro_id } });
  };

  return (
    <View style={{ gap: 6 }}>
      {!compact && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Ionicons name="megaphone" size={16} color={C.brand} />
          <Text style={{ fontWeight: "800", color: C.text }}>{t("Promociones cerca de ti")}</Text>
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {promos.map((promo) =>
          compact ? (
            <Pressable
              key={promo.id}
              onPress={() => open(promo)}
              style={{ width: 250, flexDirection: "row", gap: 8, padding: 6, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.97)", alignItems: "center" }}
            >
              <Image source={{ uri: mediaUrl(promo.image_path) ?? undefined }} style={{ width: 64, height: 48, borderRadius: 8, backgroundColor: C.border }} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <TranslatedText kind="promo" id={promo.id} field="title" text={promo.title} numberOfLines={1} style={{ fontWeight: "800", color: C.text, fontSize: 13 }} />
                <Text numberOfLines={1} style={{ color: C.muted, fontSize: 11 }}>
                  🏷️ {promo.pro_name} · {distance(promo.distance_km)}
                </Text>
              </View>
            </Pressable>
          ) : (
            <Pressable key={promo.id} onPress={() => open(promo)} style={{ width: 260, borderRadius: 14, overflow: "hidden", backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }}>
              <Image source={{ uri: mediaUrl(promo.image_path) ?? undefined }} style={{ width: "100%", aspectRatio: 2, backgroundColor: C.border }} contentFit="cover" />
              <View style={{ padding: 10, gap: 2 }}>
                <TranslatedText kind="promo" id={promo.id} field="title" text={promo.title} numberOfLines={1} style={{ fontWeight: "800", color: C.text }} />
                {!!promo.body && (
                  <TranslatedText kind="promo" id={promo.id} field="body" text={promo.body} numberOfLines={2} style={{ color: C.muted, fontSize: 13 }} />
                )}
                <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12, fontWeight: "600" }}>
                  {promo.pro_name} · {distance(promo.distance_km)}
                </Text>
              </View>
            </Pressable>
          ),
        )}
      </ScrollView>
    </View>
  );
}
