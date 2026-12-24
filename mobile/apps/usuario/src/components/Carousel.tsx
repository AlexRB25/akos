import { C, distance, mediaUrl, supabase, t, TranslatedText, type CarouselItem, type NearbyPromo } from "@akos/shared";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Linking, Pressable, Text, useWindowDimensions, View, type ViewToken } from "react-native";

const KIND_LABEL: Record<CarouselItem["kind"], string> = { oferta: "Oferta", descuento: "Descuento", noticia: "Noticia", anuncio: "Anuncio" };
const EVERY_MS = 5000;

/** Lo del carrusel de un punto: espacios del administrador en esa zona y promociones cercanas. */
async function loadCarousel(lat: number | undefined, lng: number | undefined): Promise<CarouselItem[]> {
  const db = supabase();
  const { data, error } = await db.rpc("carousel", { p_lat: lat ?? null, p_lng: lng ?? null, p_limit: 10 });
  if (!error) return (data ?? []) as CarouselItem[];
  // Antes de correr el SQL del carrusel solo existen las promociones de los profesionales.
  if (lat === undefined || lng === undefined) return [];
  const promos = await db.rpc("nearby_promos", { p_lat: lat, p_lng: lng, p_limit: 10 });
  return ((promos.data ?? []) as NearbyPromo[]).map((p) => ({
    id: p.id,
    source: "promo",
    kind: "oferta",
    title: p.title,
    body: p.body,
    image_path: p.image_path,
    pro_id: p.pro_id,
    pro_name: p.pro_name,
    url: "",
    distance_km: p.distance_km,
  }));
}

/** Carrusel del inicio: ofertas, descuentos y noticias de la zona del usuario. Pasa solo cada 5 s. */
export function Carousel({ lat, lng }: { lat: number | undefined; lng: number | undefined }) {
  const router = useRouter();
  const { width: screen } = useWindowDimensions();
  const width = screen - 32;
  const [items, setItems] = useState<CarouselItem[]>([]);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<CarouselItem>>(null);
  const touching = useRef(false);

  useEffect(() => {
    let alive = true;
    void loadCarousel(lat, lng).then((rows) => {
      if (!alive) return;
      setItems(rows);
      setIndex(0);
    });
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  useEffect(() => {
    if (items.length < 2) return;
    const timer = setInterval(() => {
      if (touching.current) return;
      setIndex((i) => {
        const next = (i + 1) % items.length;
        list.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [items.length]);

  // FlatList no deja cambiar onViewableItemsChanged después de montarse: función estable.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0]?.index;
    if (first != null) setIndex(first);
  }, []);

  if (items.length === 0) return null;

  const open = (item: CarouselItem) => {
    void supabase().rpc(item.source === "banner" ? "banner_click" : "promo_click", { p_id: item.id });
    if (item.pro_id) router.push({ pathname: "/pro/[id]", params: { id: item.pro_id } });
    else if (item.url) void Linking.openURL(item.url);
  };

  return (
    <View style={{ gap: 8 }}>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(item) => `${item.source}-${item.id}`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        onScrollBeginDrag={() => (touching.current = true)}
        onScrollEndDrag={() => (touching.current = false)}
        style={{ borderRadius: 16 }}
        renderItem={({ item }) => (
          <Pressable onPress={() => open(item)} style={{ width, aspectRatio: 2, borderRadius: 16, overflow: "hidden", backgroundColor: C.ink }}>
            <Image source={{ uri: mediaUrl(item.image_path) ?? undefined }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: "rgba(0,0,0,0.45)" }}>
              <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700", opacity: 0.85 }}>
                {t(KIND_LABEL[item.kind])}
                {item.pro_name ? ` · ${item.pro_name}` : ""}
                {item.distance_km != null && item.source === "promo" ? ` · ${distance(item.distance_km)}` : ""}
              </Text>
              <TranslatedText kind={item.source} id={item.id} field="title" text={item.title} style={{ color: "#fff", fontSize: 17, fontWeight: "900" }} numberOfLines={1} />
              {!!item.body && (
                <TranslatedText kind={item.source} id={item.id} field="body" text={item.body} style={{ color: "rgba(255,255,255,0.9)", fontSize: 12 }} numberOfLines={1} />
              )}
            </View>
          </Pressable>
        )}
      />
      {items.length > 1 && (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          {items.map((item, i) => (
            <View key={`${item.source}-${item.id}`} style={{ width: i === index ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i === index ? C.brand : C.border }} />
          ))}
        </View>
      )}
    </View>
  );
}
