import { Ionicons } from "@expo/vector-icons";
import {
  AddressPicker,
  Button,
  C,
  categoryIcon,
  categoryNameLocal,
  childrenOf,
  Chip,
  currentPlace,
  dbError,
  distance,
  Empty,
  ErrorText,
  localName,
  mapsEnabled,
  mediaUrl,
  MODE_LABEL,
  Muted,
  parentsOf,
  Row,
  Sheet,
  styles,
  supabase,
  t,
  useCategories,
  type Category,
  type Mode,
  type Place,
  type SearchResult,
} from "@akos/shared";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";

import { Carousel } from "@/components/Carousel";

const RADII = [5, 10, 25, 50, 100];
// Etiquetas en español; se traducen al pintarlas.
const SORTS = [
  ["relevancia", "Recomendados"],
  ["distancia", "Más cerca"],
  ["calificacion", "Mejor calificados"],
] as const;
type Sort = (typeof SORTS)[number][0];

/** «3 profesionales a 25 km de Colima», con singular y plural. */
function resultsLabel(n: number, km: number, place: string | undefined) {
  if (place) return n === 1 ? t("{n} profesional a {km} km de {lugar}", { n, km, lugar: place }) : t("{n} profesionales a {km} km de {lugar}", { n, km, lugar: place });
  return n === 1 ? t("{n} profesional a {km} km", { n, km }) : t("{n} profesionales a {km} km", { n, km });
}

/**
 * Inicio: carrusel de ofertas y noticias de la zona, categorías con imagen y «Cerca de su ubicación».
 * La lista sale primero con los que pagan (del plan más alto al gratis) y luego por cercanía (search_pros);
 * con el botón de mapa se ven los mismos resultados, con el filtro activo, en el mapa.
 */
export default function Home() {
  const router = useRouter();
  const categories = useCategories();
  const { width } = useWindowDimensions();
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(true);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [parent, setParent] = useState("");
  const [sub, setSub] = useState("");
  const [radius, setRadius] = useState(25);
  const [mode, setMode] = useState<Mode | "">("");
  const [sort, setSort] = useState<Sort>("relevancia");
  const [view, setView] = useState<"lista" | "mapa">("lista");
  const [filters, setFilters] = useState(false);
  const [rows, setRows] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    currentPlace()
      .then(setPlace)
      .catch((caught: Error) => setError(caught.message))
      .finally(() => setLocating(false));
  }, []);

  const category = sub || parent || null;
  const search = useCallback(async () => {
    if (locating) return;
    const { data, error } = await supabase().rpc("search_pros", {
      p_lat: place?.lat ?? null,
      p_lng: place?.lng ?? null,
      p_radius_km: radius,
      p_query: query || null,
      p_category: category,
      p_mode: mode || null,
      p_min_rating: null,
      p_sort: sort,
      p_limit: 150,
    });
    setError(error ? dbError(error) : "");
    setRows((data ?? []) as SearchResult[]);
  }, [locating, place, radius, query, category, mode, sort]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void search();
  }, [search]);

  const parents = useMemo(() => parentsOf(categories), [categories]);
  const subs = parent ? childrenOf(categories, parent) : [];
  const activeFilters = (mode ? 1 : 0) + (sort !== "relevancia" ? 1 : 0) + (radius !== 25 ? 1 : 0);
  const open = (id: string) => router.push({ pathname: "/pro/[id]", params: { id } });
  const cardWidth = (width - 32 - 12) / 2;
  const parentName = localName(categories.find((c) => c.id === parent));
  const title = query ? t("Resultados para «{busqueda}»", { busqueda: query }) : parentName ? parentName : t("Cerca de su ubicación");

  const topBar = (
    <Row style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: C.surface, gap: 10 }}>
      <Image source={require("../../../assets/images/icon.png")} style={{ width: 40, height: 40, borderRadius: 10 }} />
      <View style={[styles.input, { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 0 }]}>
        <Ionicons name="search" size={18} color={C.muted} />
        <TextInput
          style={{ flex: 1, paddingVertical: 9, fontSize: 15, color: C.text }}
          placeholder={t("Abogado, dentista, pasteles…")}
          placeholderTextColor="#A3A3A0"
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
          onSubmitEditing={() => setQuery(q.trim())}
        />
        {!!q && (
          <Pressable
            hitSlop={8}
            onPress={() => {
              setQ("");
              setQuery("");
            }}
          >
            <Ionicons name="close-circle" size={18} color={C.muted} />
          </Pressable>
        )}
      </View>
      <Pressable onPress={() => setFilters(true)} hitSlop={8} accessibilityLabel={t("Filtros")}>
        <Ionicons name="funnel-outline" size={24} color={activeFilters ? C.brand : C.text} />
      </Pressable>
    </Row>
  );

  const categoryCard = (c: Category | null) => {
    const on = c ? parent === c.id : !parent;
    const image = c?.image_path ? mediaUrl(c.image_path) : null;
    return (
      <Pressable
        key={c?.id ?? "todas"}
        onPress={() => {
          setParent(c && !on ? c.id : "");
          setSub("");
        }}
        style={[
          styles.card,
          { width: 104, padding: 8, gap: 6, alignItems: "center" },
          on && { borderColor: C.brand, borderWidth: 2, backgroundColor: C.brandSoft },
        ]}
      >
        {image ? (
          <Image source={{ uri: image }} style={{ width: 86, height: 70, borderRadius: 10 }} contentFit="cover" />
        ) : (
          <View style={{ width: 86, height: 70, borderRadius: 10, backgroundColor: on ? C.brand : C.background, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={c ? categoryIcon(c.icon) : "apps-outline"} size={32} color={on ? "#fff" : C.brand} />
          </View>
        )}
        <Text numberOfLines={2} style={{ textAlign: "center", fontWeight: "700", fontSize: 12, color: on ? C.brand : C.text }}>
          {c ? localName(c) : t("Todas")}
        </Text>
      </Pressable>
    );
  };

  const header = (
    <View style={{ gap: 14 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {categoryCard(null)}
        {parents.map((c) => categoryCard(c))}
      </ScrollView>
      {subs.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Chip label={t("Todas")} on={!sub} onPress={() => setSub("")} />
          {subs.map((c) => (
            <Chip key={c.id} label={localName(c)} on={sub === c.id} onPress={() => setSub(sub === c.id ? "" : c.id)} />
          ))}
        </ScrollView>
      )}
      <Row style={{ justifyContent: "space-between", borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: C.text }} numberOfLines={1}>
            {title}
          </Text>
          <Muted style={{ fontSize: 12 }} numberOfLines={1}>
            {rows === null ? t("Buscando…") : resultsLabel(rows.length, radius, place?.label)}
          </Muted>
        </View>
        {mapsEnabled && (
          <Row style={{ gap: 0, borderRadius: 99, borderWidth: 1, borderColor: C.border, overflow: "hidden" }}>
            {(["lista", "mapa"] as const).map((v) => (
              <Pressable key={v} onPress={() => setView(v)} style={{ paddingHorizontal: 12, paddingVertical: 7, backgroundColor: view === v ? C.brand : C.surface }}>
                <Row style={{ gap: 4 }}>
                  <Ionicons name={v === "lista" ? "grid-outline" : "map-outline"} size={15} color={view === v ? "#fff" : C.text} />
                  <Text style={{ color: view === v ? "#fff" : C.text, fontWeight: "700", fontSize: 13 }}>{v === "lista" ? t("Lista") : t("Mapa")}</Text>
                </Row>
              </Pressable>
            ))}
          </Row>
        )}
      </Row>
      <ErrorText>{error}</ErrorText>
    </View>
  );

  const card = (row: SearchResult) => {
    const image = mediaUrl(row.cover_path) ?? mediaUrl(row.avatar_path);
    return (
      <Pressable
        onPress={() => open(row.id)}
        style={[styles.card, { width: cardWidth, padding: 0, overflow: "hidden", gap: 0 }, row.featured && { borderColor: C.brand, borderWidth: 1.5 }]}
      >
        <View style={{ width: "100%", aspectRatio: 1.1, backgroundColor: C.background }}>
          {image ? (
            <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="person-circle-outline" size={56} color={C.border} />
            </View>
          )}
          {row.featured && (
            <View style={{ position: "absolute", top: 8, left: 8, backgroundColor: C.brand, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{t("Destacado")}</Text>
            </View>
          )}
        </View>
        <View style={{ padding: 10, gap: 3 }}>
          <Row style={{ gap: 4 }}>
            <Text numberOfLines={1} style={{ flexShrink: 1, fontWeight: "800", fontSize: 15, color: C.brand }}>
              {row.name}
            </Text>
            {row.verified && <Ionicons name="checkmark-circle" size={14} color={C.info} />}
          </Row>
          <Text numberOfLines={1} style={{ fontWeight: "600", fontSize: 12, color: C.text }}>
            {row.categories[0] ? categoryNameLocal(categories, row.categories[0]) : row.headline}
          </Text>
          <Row style={{ justifyContent: "space-between", marginTop: 2 }}>
            <Row style={{ gap: 3 }}>
              <Ionicons name="location-outline" size={14} color={C.brand} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: C.text }}>{row.distance_km != null ? distance(row.distance_km) : row.city}</Text>
            </Row>
            <Row style={{ gap: 3 }}>
              <Ionicons name="star" size={13} color={C.brand} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: C.text }}>{row.rating_count ? Number(row.rating_avg).toFixed(1) : t("Nuevo")}</Text>
            </Row>
          </Row>
          <View style={{ marginTop: 6, backgroundColor: C.brand, borderRadius: 10, paddingVertical: 8, alignItems: "center" }}>
            <Text style={{ color: "#fff", fontWeight: "800" }}>{t("Detalle")}</Text>
          </View>
        </View>
      </Pressable>
    );
  };

  const filterSheet = (
    <Sheet visible={filters} title={t("Filtros")} onClose={() => setFilters(false)}>
      <Text style={styles.label}>{t("Tu ubicación")}</Text>
      <AddressPicker value={place} onChange={setPlace} placeholder={t("Busca otra zona o ciudad")} />
      <Text style={styles.label}>{t("Distancia")}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        {RADII.map((r) => (
          <Chip key={r} label={`${r} km`} on={radius === r} onPress={() => setRadius(r)} />
        ))}
      </Row>
      <Text style={styles.label}>{t("Cómo te atienden")}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        <Chip label={t("Todos")} on={!mode} onPress={() => setMode("")} />
        {(["local", "domicilio", "en_linea"] as Mode[]).map((m) => (
          <Chip key={m} label={t(MODE_LABEL[m])} on={mode === m} onPress={() => setMode(m)} />
        ))}
      </Row>
      <Text style={styles.label}>{t("Ordenar")}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        {SORTS.map(([key, label]) => (
          <Chip key={key} label={t(label)} on={sort === key} onPress={() => setSort(key)} />
        ))}
      </Row>
      <Button title={(rows?.length ?? 0) === 1 ? t("Ver 1 resultado") : t("Ver {n} resultados", { n: rows?.length ?? 0 })} onPress={() => setFilters(false)} />
      <Button
        title={t("Quitar filtros")}
        variant="outline"
        onPress={() => {
          setMode("");
          setSort("relevancia");
          setRadius(25);
        }}
      />
    </Sheet>
  );

  const empty = rows ? (
    <Empty title={t("No hay profesionales aquí todavía")}>{t("Prueba con más distancia en los filtros u otra categoría.")}</Empty>
  ) : (
    <Muted style={{ textAlign: "center", padding: 24 }}>{t("Buscando…")}</Muted>
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: C.background }}>
      {topBar}
      {view === "mapa" && mapsEnabled ? (
        <View style={{ flex: 1 }}>
          <View style={{ padding: 16, paddingBottom: 8 }}>{header}</View>
          <MapView
            style={{ flex: 1 }}
            showsUserLocation
            key={`${place?.lat ?? 0},${place?.lng ?? 0},${radius}`}
            initialRegion={{
              latitude: place?.lat ?? 19.4326,
              longitude: place?.lng ?? -99.1332,
              latitudeDelta: place ? Math.min(2, radius / 40) : 12,
              longitudeDelta: place ? Math.min(2, radius / 40) : 12,
            }}
          >
            {(rows ?? []).map((row) => (
              <Marker
                key={row.id}
                coordinate={{ latitude: row.lat, longitude: row.lng }}
                pinColor={row.featured ? C.brand : "#3F3F3C"}
                title={row.name}
                description={`${row.categories[0] ? categoryNameLocal(categories, row.categories[0]) : row.headline}${row.distance_km != null ? ` · ${distance(row.distance_km)}` : ""}`}
                onCalloutPress={() => open(row.id)}
              />
            ))}
          </MapView>
        </View>
      ) : (
        <FlatList
          data={rows ?? []}
          keyExtractor={(row) => row.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: 14 }}>
              <Carousel lat={place?.lat} lng={place?.lng} />
              {header}
            </View>
          }
          ListEmptyComponent={empty}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await search();
                setRefreshing(false);
              }}
            />
          }
          renderItem={({ item }) => card(item)}
        />
      )}
      {filterSheet}
    </SafeAreaView>
  );
}
