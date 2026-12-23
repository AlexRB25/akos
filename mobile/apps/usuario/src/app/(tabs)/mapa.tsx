import { Ionicons } from "@expo/vector-icons";
import {
  mapsEnabled,
  AddressPicker,
  Button,
  C,
  categoryIcon,
  childrenOf,
  Chip,
  currentPlace,
  dbError,
  Empty,
  ErrorText,
  localName,
  MEXICO,
  MODE_LABEL,
  Muted,
  parentsOf,
  Row,
  Sheet,
  styles,
  supabase,
  t,
  useCategories,
  type Mode,
  type Place,
  type SearchResult,
} from "@akos/shared";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import MapView, { Circle, Marker, type Region } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";

import { PromoStrip } from "@/components/PromoStrip";
import { ProRow } from "@/components/ProRow";

const RADII = [5, 10, 25, 50];
// Etiquetas en español; se traducen al pintarlas.
const SORTS = [
  ["relevancia", "Recomendados"],
  ["distancia", "Más cerca"],
  ["calificacion", "Mejor calificados"],
] as const;
type Sort = (typeof SORTS)[number][0];

/** search_pros redondea a 2 decimales la ubicación de quien la oculta: se dibuja como zona, no como punto. */
const approximate = (row: SearchResult) => {
  const round = (x: number) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-7;
  return round(row.lat) && round(row.lng);
};

/** Mapa (y lista) de profesionales cercanos con todos los filtros. Cualquiera puede explorar sin cuenta. */
export default function Explore() {
  const router = useRouter();
  const categories = useCategories();
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(true);
  const [view, setView] = useState<"mapa" | "lista">("mapa");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [parent, setParent] = useState("");
  const [sub, setSub] = useState("");
  const [radius, setRadius] = useState(10);
  const [mode, setMode] = useState<Mode | "">("");
  const [minRating, setMinRating] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>("relevancia");
  const [filters, setFilters] = useState(false);
  const [rows, setRows] = useState<SearchResult[] | null>(null);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [mapCenter, setMapCenter] = useState<Region | null>(null);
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
      p_min_rating: minRating,
      p_sort: sort,
      p_limit: 150,
    });
    setError(error ? dbError(error) : "");
    setRows((data ?? []) as SearchResult[]);
  }, [locating, place, radius, query, category, mode, minRating, sort]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void search();
  }, [search]);

  const parents = useMemo(() => parentsOf(categories), [categories]);
  const subs = parent ? childrenOf(categories, parent) : [];
  const center = place ?? MEXICO;
  const activeFilters = (mode ? 1 : 0) + (minRating ? 1 : 0) + (sort !== "relevancia" ? 1 : 0) + (radius !== 10 ? 1 : 0);
  const moved = mapCenter && place && Math.abs(mapCenter.latitude - place.lat) + Math.abs(mapCenter.longitude - place.lng) > 0.01;
  const open = (id: string) => router.push({ pathname: "/pro/[id]", params: { id } });

  const header = (
    <View style={{ gap: 8 }}>
      <Row>
        <View
          style={[
            styles.input,
            {
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingVertical: 0,
            },
          ]}
        >
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput
            style={{
              flex: 1,
              paddingVertical: 10,
              fontSize: 15,
              color: C.text,
            }}
            placeholder={t("Abogado, electricista, pasteles…")}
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
        <Pressable onPress={() => setFilters(true)} style={[styles.chip, { paddingVertical: 10 }, activeFilters > 0 && { borderColor: C.brand }]}>
          <Ionicons name="options" size={20} color={activeFilters ? C.brand : C.text} />
        </Pressable>
        {mapsEnabled && (
          <Pressable onPress={() => setView(view === "mapa" ? "lista" : "mapa")} style={[styles.chip, { paddingVertical: 10 }]}>
            <Ionicons name={view === "mapa" ? "list" : "map"} size={20} color={C.text} />
          </Pressable>
        )}
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {parents.map((c) => {
          const on = parent === c.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => {
                setParent(on ? "" : c.id);
                setSub("");
              }}
              style={[
                styles.chip,
                {
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingVertical: 7,
                },
                on && { borderColor: C.brand, backgroundColor: C.brandSoft },
              ]}
            >
              <Ionicons name={categoryIcon(c.icon)} size={16} color={on ? C.brand : C.text} />
              <Text
                style={{
                  color: on ? C.brand : C.text,
                  fontWeight: "600",
                  fontSize: 13,
                }}
              >
                {localName(c)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {subs.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Chip label={t("Todas")} on={!sub} onPress={() => setSub("")} />
          {subs.map((c) => (
            <Chip key={c.id} label={localName(c)} on={sub === c.id} onPress={() => setSub(sub === c.id ? "" : c.id)} />
          ))}
        </ScrollView>
      )}
      <ErrorText>{error}</ErrorText>
    </View>
  );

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
      <Text style={styles.label}>{t("Calificación")}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        {[null, 4, 4.5].map((r) => (
          <Chip key={String(r)} label={r ? t("{n}★ o más", { n: r }) : t("Cualquiera")} on={minRating === r} onPress={() => setMinRating(r)} />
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
          setMinRating(null);
          setSort("relevancia");
          setRadius(10);
        }}
      />
    </Sheet>
  );

  if (view === "lista" || !mapsEnabled)
    return (
      <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: C.background }}>
        <FlatList
          data={rows ?? []}
          keyExtractor={(row) => row.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              {header}
              <PromoStrip lat={place?.lat} lng={place?.lng} />
            </View>
          }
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
          ListEmptyComponent={
            rows ? (
              <Empty title={t("No hay profesionales con esos filtros")}>{t("Prueba con más distancia u otra categoría.")}</Empty>
            ) : (
              <Muted style={{ textAlign: "center", padding: 24 }}>{t("Buscando…")}</Muted>
            )
          }
          renderItem={({ item }) => <ProRow row={item} onPress={() => open(item.id)} />}
        />
        {filterSheet}
      </SafeAreaView>
    );

  return (
    <View style={{ flex: 1 }}>
      <MapView
        style={{ flex: 1 }}
        showsUserLocation
        // Al cambiar de zona se vuelve a montar centrado en ella.
        key={place ? `${place.lat},${place.lng}` : "mx"}
        initialRegion={{
          latitude: center.lat,
          longitude: center.lng,
          latitudeDelta: place ? 0.12 : 12,
          longitudeDelta: place ? 0.12 : 12,
        }}
        onRegionChangeComplete={setMapCenter}
        onPress={() => setSelected(null)}
      >
        {(rows ?? []).map((row) =>
          approximate(row) ? (
            <Circle
              key={`c${row.id}`}
              center={{ latitude: row.lat, longitude: row.lng }}
              radius={700}
              strokeColor={row.featured ? C.brand : C.ink}
              fillColor={row.featured ? "rgba(208,19,26,0.15)" : "rgba(29,29,27,0.12)"}
            />
          ) : null,
        )}
        {(rows ?? []).map((row) => (
          <Marker
            key={row.id}
            coordinate={{ latitude: row.lat, longitude: row.lng }}
            pinColor={row.featured ? C.brand : "#3F3F3C"}
            title={row.name}
            description={row.headline}
            onPress={(event) => {
              event.stopPropagation();
              setSelected(row);
            }}
          />
        ))}
      </MapView>
      <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 0, right: 0 }} pointerEvents="box-none">
        <View
          style={{
            margin: 12,
            padding: 10,
            borderRadius: 16,
            backgroundColor: "rgba(255,255,255,0.97)",
            gap: 8,
          }}
        >
          {header}
        </View>
        {moved && (
          <Pressable
            onPress={() =>
              mapCenter &&
              setPlace({
                label: t("Zona del mapa"),
                lat: mapCenter.latitude,
                lng: mapCenter.longitude,
              })
            }
            style={{
              alignSelf: "center",
              backgroundColor: C.ink,
              paddingHorizontal: 16,
              paddingVertical: 9,
              borderRadius: 99,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700" }}>{t("Buscar en esta zona")}</Text>
          </Pressable>
        )}
      </SafeAreaView>
      <View
        style={{
          position: "absolute",
          left: 12,
          right: 12,
          bottom: 12,
          gap: 8,
        }}
        pointerEvents="box-none"
      >
        {selected ? (
          <ProRow
            row={selected}
            onPress={() => open(selected.id)}
            right={<Ionicons name="chevron-forward" size={20} color={C.muted} style={{ alignSelf: "center" }} />}
          />
        ) : (
          <>
          <PromoStrip lat={place?.lat} lng={place?.lng} compact />
          <View
            style={{
              alignSelf: "center",
              backgroundColor: "rgba(255,255,255,0.95)",
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 99,
            }}
          >
            <Text style={{ color: C.text, fontWeight: "600" }}>
              {rows === null ? t("Buscando…") : rows.length === 1 ? t("{n} profesional · {km} km", { n: 1, km: radius }) : t("{n} profesionales · {km} km", { n: rows.length, km: radius })}
            </Text>
          </View>
          </>
        )}
      </View>
      {filterSheet}
    </View>
  );
}
