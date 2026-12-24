import { Ionicons } from "@expo/vector-icons";
import { Avatar, C, categoryNameLocal, distance, MODE_ICON, money, Muted, Pill, Row, Stars, styles, t, useCategories, useTranslation, type Mode } from "@akos/shared";
import { Pressable, Text, View } from "react-native";

export type ProRowData = {
  id: string;
  name: string;
  headline: string;
  avatar_path: string | null;
  city: string;
  rating_avg: number;
  rating_count: number;
  verified: boolean;
  featured: boolean;
  modes: Mode[];
  distance_km?: number | null;
  min_price?: number | null;
  categories?: string[];
  open_now?: boolean;
};

/** Tarjeta de un profesional en la lista, en favoritos y en la vista previa del mapa. */
export function ProRow({ row, onPress, right }: { row: ProRowData; onPress: () => void; right?: React.ReactNode }) {
  const categories = useCategories();
  const headline = useTranslation("pro", row.id, "headline", row.headline) ?? row.headline;
  return (
    <Pressable onPress={onPress} style={[styles.card, { flexDirection: "row", gap: 12 }, row.featured && { borderColor: C.brand, borderWidth: 1.5 }]}>
      <Avatar path={row.avatar_path} name={row.name} size={56} />
      <View style={{ flex: 1, gap: 3 }}>
        <Row style={{ gap: 4 }}>
          <Text style={{ fontWeight: "700", fontSize: 16, color: C.text, flexShrink: 1 }} numberOfLines={1}>
            {row.name}
          </Text>
          {row.verified && <Ionicons name="checkmark-circle" size={16} color={C.info} />}
        </Row>
        {!!row.headline && (
          <Muted style={{ color: C.text }} numberOfLines={1}>
            {headline}
          </Muted>
        )}
        {row.categories && row.categories.length > 0 && <Muted numberOfLines={1}>{row.categories.slice(0, 3).map((name) => categoryNameLocal(categories, name)).join(" · ")}</Muted>}
        <Row style={{ flexWrap: "wrap", gap: 6 }}>
          <Stars value={row.rating_avg} count={row.rating_count} />
          {row.distance_km != null && <Muted>· {distance(row.distance_km)}</Muted>}
          {!row.distance_km && row.city ? <Muted>· {row.city}</Muted> : null}
          {row.min_price != null && <Muted>· {t("desde {precio}", { precio: money(row.min_price) })}</Muted>}
          <Muted>{row.modes.map((m) => MODE_ICON[m]).join(" ")}</Muted>
        </Row>
        <Row style={{ gap: 6 }}>
          {row.featured && <Pill label={t("Destacado")} tone="brand" />}
          {row.open_now !== undefined && <Pill label={row.open_now ? t("Disponible hoy") : t("Cerrado ahora")} tone={row.open_now ? "ok" : "muted"} />}
        </Row>
      </View>
      {right}
    </Pressable>
  );
}
