import { Ionicons } from "@expo/vector-icons";
import { C, categoryIcon, childrenOf, Field, localName, Muted, parentsOf, Sheet, styles, supabase, t, useCategories, type Category } from "@akos/shared";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

/**
 * Profesión elegida en el registro: una categoría (Abogados) y, si tiene, una especialidad (Familiar).
 * Si no la encuentra la escribe a mano y queda como solicitud para el administrador.
 */
export type Profession = {
  categoryId: string | null;
  /** «No encuentro mi profesión»: nombre y qué hace. */
  newCategory: { name: string; note: string } | null;
  specialtyId: string | null;
  /** «No encuentro mi especialidad»: nombre escrito a mano. */
  newSpecialty: string | null;
  /** «Mi profesión no tiene especialidad». */
  noSpecialty: boolean;
};

export const EMPTY_PROFESSION: Profession = {
  categoryId: null,
  newCategory: null,
  specialtyId: null,
  newSpecialty: null,
  noSpecialty: false,
};

/** Lo que ven los clientes bajo el nombre: «Abogados · Familiar» o lo escrito a mano (en español: se guarda en la base). */
export function professionHeadline(all: Category[], p: Profession) {
  if (p.newCategory) return p.newCategory.name.trim();
  const category = all.find((c) => c.id === p.categoryId);
  if (!category) return "";
  const specialty = p.specialtyId ? all.find((c) => c.id === p.specialtyId)?.name : p.newSpecialty?.trim();
  return (specialty ? `${category.name} · ${specialty}` : category.name).slice(0, 100);
}

/** Mensaje si falta algo, o "" si está completa. */
export function professionError(all: Category[], p: Profession) {
  if (p.newCategory) {
    if (p.newCategory.name.trim().length < 2) return t("Escribe el nombre de tu profesión.");
    if (p.newCategory.note.trim().length < 5) return t("Cuéntanos en pocas palabras qué haces.");
    return "";
  }
  if (!p.categoryId) return t("Elige tu profesión.");
  const subs = childrenOf(all, p.categoryId);
  if (subs.length && !p.specialtyId && !p.noSpecialty && !(p.newSpecialty && p.newSpecialty.trim().length >= 2))
    return t("Elige tu especialidad, escríbela si no aparece o marca «Mi profesión no tiene especialidad».");
  return "";
}

/** Categorías existentes que quedan en pro_categories. */
export const professionCategoryIds = (p: Profession) => [p.categoryId, p.specialtyId].filter((id): id is string => !!id && !p.newCategory);

/** ¿La profesión elegida pide cédula o certificado? (Salud, Abogados…) */
export function professionNeedsLicense(all: Category[], p: Profession) {
  return professionCategoryIds(p).some((id) => {
    const c = all.find((x) => x.id === id);
    const parent = c?.parent_id ? all.find((x) => x.id === c.parent_id) : null;
    return Boolean(c?.requires_license || parent?.requires_license);
  });
}

/** Guarda las solicitudes de profesión o especialidad nueva del perfil. */
export async function saveProfessionRequests(proId: string, p: Profession) {
  const rows: {
    pro_id: string;
    parent_id: string | null;
    name: string;
    note: string;
  }[] = p.newCategory
    ? [
        {
          pro_id: proId,
          parent_id: null,
          name: p.newCategory.name.trim(),
          note: p.newCategory.note.trim().slice(0, 300),
        },
      ]
    : p.categoryId && p.newSpecialty?.trim()
      ? [
          {
            pro_id: proId,
            parent_id: p.categoryId,
            name: p.newSpecialty.trim(),
            note: "",
          },
        ]
      : [];
  if (!rows.length) return null;
  const { error } = await supabase().from("category_requests").insert(rows);
  return error;
}

function SelectBox({ label, value, placeholder, onPress }: { label: string; value: string; placeholder: string; onPress: () => void }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={onPress} style={[styles.input, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
        <Text style={{ flex: 1, color: value ? C.text : C.muted }}>{value || placeholder}</Text>
        <Ionicons name="chevron-down" size={18} color={C.muted} />
      </Pressable>
    </View>
  );
}

function Option({ icon, label, hint, on, onPress }: { icon?: keyof typeof Ionicons.glyphMap; label: string; hint?: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: C.border,
      }}
    >
      {icon && <Ionicons name={icon} size={20} color={on ? C.brand : C.text} />}
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: on ? C.brand : C.text,
            fontWeight: on ? "700" : "500",
          }}
        >
          {label}
        </Text>
        {hint && <Muted>{hint}</Muted>}
      </View>
      {on && <Ionicons name="checkmark" size={20} color={C.brand} />}
    </Pressable>
  );
}

/** Selector de profesión (categoría) y especialidad (subcategoría). */
export function ProfessionPicker({ value, onChange }: { value: Profession; onChange: (value: Profession) => void }) {
  const categories = useCategories();
  const [sheet, setSheet] = useState<"categoria" | "especialidad" | null>(null);
  const parents = parentsOf(categories);
  const category = categories.find((c) => c.id === value.categoryId) ?? null;
  const subs = category ? childrenOf(categories, category.id) : [];
  const specialty = categories.find((c) => c.id === value.specialtyId) ?? null;

  const categoryText = value.newCategory ? t("No encuentro mi profesión") : localName(category);
  const specialtyText = specialty
    ? localName(specialty)
    : value.newSpecialty !== null
      ? t("No encuentro mi especialidad")
      : value.noSpecialty
        ? t("Mi profesión no tiene especialidad")
        : "";

  return (
    <View style={{ gap: 10 }}>
      <SelectBox label={t("Tu profesión")} value={categoryText} placeholder={categories.length ? t("Elige tu profesión") : t("Cargando…")} onPress={() => setSheet("categoria")} />

      {value.newCategory && (
        <>
          <Field
            label={t("¿Cuál es tu profesión?")}
            placeholder={t("Ej.: Reparación de celulares")}
            value={value.newCategory.name}
            onChangeText={(name) =>
              onChange({
                ...value,
                newCategory: { ...value.newCategory!, name },
              })
            }
          />
          <Field
            label={t("¿Qué haces? (para ubicarte bien)")}
            placeholder={t("Ej.: Reparación de celulares — arreglo pantallas y baterías de celulares y tablets")}
            multiline
            value={value.newCategory.note}
            onChangeText={(note) =>
              onChange({
                ...value,
                newCategory: { ...value.newCategory!, note },
              })
            }
          />
          <Muted>{t("La revisamos y la agregamos a Akos. Te avisamos cuando ya aparezcas en ella.")}</Muted>
        </>
      )}

      {category && subs.length > 0 && (
        <SelectBox label={t("Tu especialidad")} value={specialtyText} placeholder={t("Ej.: {ejemplo}", { ejemplo: localName(subs[0]) })} onPress={() => setSheet("especialidad")} />
      )}
      {category && value.newSpecialty !== null && (
        <>
          <Field
            label={t("¿Cuál es tu especialidad?")}
            placeholder={t("Ej.: {categoria} — Agrario", { categoria: localName(category) })}
            value={value.newSpecialty}
            onChangeText={(newSpecialty) => onChange({ ...value, newSpecialty })}
          />
          <Muted>{t("La revisamos y la agregamos. Mientras, apareces en {categoria}.", { categoria: localName(category) })}</Muted>
        </>
      )}

      <Sheet visible={sheet === "categoria"} title={t("Tu profesión")} onClose={() => setSheet(null)}>
        <View>
          {parents.map((p) => (
            <Option
              key={p.id}
              icon={categoryIcon(p.icon)}
              label={localName(p)}
              on={p.id === value.categoryId && !value.newCategory}
              onPress={() => {
                onChange({ ...EMPTY_PROFESSION, categoryId: p.id });
                setSheet(null);
              }}
            />
          ))}
          <Option
            icon="help-circle-outline"
            label={t("No encuentro mi profesión")}
            hint={t("Escríbela y la agregamos")}
            on={!!value.newCategory}
            onPress={() => {
              onChange({
                ...EMPTY_PROFESSION,
                newCategory: value.newCategory ?? { name: "", note: "" },
              });
              setSheet(null);
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={sheet === "especialidad"} title={category ? t("Especialidad en {categoria}", { categoria: localName(category) }) : t("Especialidad")} onClose={() => setSheet(null)}>
        <View>
          {subs.map((s) => (
            <Option
              key={s.id}
              label={localName(s)}
              on={s.id === value.specialtyId}
              onPress={() => {
                onChange({
                  ...value,
                  specialtyId: s.id,
                  newSpecialty: null,
                  noSpecialty: false,
                });
                setSheet(null);
              }}
            />
          ))}
          <Option
            icon="help-circle-outline"
            label={t("No encuentro mi especialidad")}
            hint={t("Escríbela y la agregamos")}
            on={value.newSpecialty !== null}
            onPress={() => {
              onChange({
                ...value,
                specialtyId: null,
                newSpecialty: value.newSpecialty ?? "",
                noSpecialty: false,
              });
              setSheet(null);
            }}
          />
          <Option
            icon="remove-circle-outline"
            label={t("Mi profesión no tiene especialidad")}
            hint={category ? t("Apareces en {categoria} en general", { categoria: localName(category) }) : undefined}
            on={value.noSpecialty}
            onPress={() => {
              onChange({
                ...value,
                specialtyId: null,
                newSpecialty: null,
                noSpecialty: true,
              });
              setSheet(null);
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}
