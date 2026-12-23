import { Ionicons } from "@expo/vector-icons";
import { C, categoryIcon, childrenOf, Chip, localName, Muted, parentsOf, Row, styles, t, useCategories } from "@akos/shared";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

/**
 * Categorías y subcategorías del profesional. Elegir una subcategoría marca también su categoría (para salir
 * en las búsquedas de la categoría completa); quitar la categoría quita sus subcategorías.
 */
export function CategoryPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const categories = useCategories();
  const [open, setOpen] = useState<string | null>(null);
  const parents = parentsOf(categories);

  if (!categories.length) return <Muted>{t("Cargando categorías…")}</Muted>;
  return (
    <View style={{ gap: 8 }}>
      {parents.map((p) => {
        const subs = childrenOf(categories, p.id);
        const on = value.includes(p.id);
        const chosenSubs = subs.filter((s) => value.includes(s.id));
        const expanded = open === p.id || (on && subs.length > 0 && open === null && chosenSubs.length === 0);
        return (
          <View key={p.id} style={[styles.card, { padding: 12, gap: 8 }, on && { borderColor: C.brand }]}>
            <Row>
              <Pressable
                style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}
                onPress={() => {
                  if (on) onChange(value.filter((id) => id !== p.id && !subs.some((s) => s.id === id)));
                  else {
                    onChange([...value, p.id]);
                    if (subs.length) setOpen(p.id);
                  }
                }}
              >
                <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? C.brand : C.muted} />
                <Ionicons name={categoryIcon(p.icon)} size={18} color={C.text} />
                <Text style={{ fontWeight: "600", color: C.text, flex: 1 }}>{localName(p)}</Text>
              </Pressable>
              {subs.length > 0 && (
                <Pressable hitSlop={8} onPress={() => setOpen(expanded ? "" : p.id)}>
                  <Row style={{ gap: 4 }}>
                    {chosenSubs.length > 0 && <Muted>{chosenSubs.length}</Muted>}
                    <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={C.muted} />
                  </Row>
                </Pressable>
              )}
            </Row>
            {expanded && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {subs.map((s) => {
                  const subOn = value.includes(s.id);
                  return (
                    <Chip
                      key={s.id}
                      label={localName(s)}
                      on={subOn}
                      onPress={() => onChange(subOn ? value.filter((id) => id !== s.id) : [...new Set([...value, s.id, p.id])])}
                    />
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
