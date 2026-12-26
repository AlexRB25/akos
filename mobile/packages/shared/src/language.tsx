// Tarjeta de Ajustes para elegir idioma: el del dispositivo (automático) o uno fijo, que manda sobre el del dispositivo.
import { Ionicons } from "@expo/vector-icons";
import { useRootNavigationState, useRouter, usePathname, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { LANGUAGES, deviceLanguage, getLanguagePref, setLanguagePref, t, useLanguage, type LanguagePref } from "./i18n";
import { C, Card, H2, Muted, Row, Sheet } from "./ui";

// Al cambiar el idioma se vuelve a pintar toda la navegación; aquí se recuerda en qué pantalla estaba para volver a ella.
let returnTo: string | null = null;

async function chooseLanguage(value: LanguagePref, pathname: string) {
  if (value === getLanguagePref()) return;
  returnTo = pathname;
  await setLanguagePref(value);
}

/** Va en la navegación de cada app: después de cambiar el idioma regresa a la pantalla donde estaba. */
export function useReturnAfterLanguageChange() {
  const router = useRouter();
  const pathname = usePathname();
  const ready = useRootNavigationState()?.key;
  useEffect(() => {
    if (!ready || !returnTo) return;
    const path = returnTo;
    returnTo = null;
    if (path !== pathname) router.navigate(path as Href);
  }, [ready, router, pathname]);
}

/** Idiomas en botones, para Entrar y Crear cuenta (antes de tener Ajustes). */
export function LanguageSwitch() {
  const lang = useLanguage();
  const pathname = usePathname();
  return (
    <Row style={{ justifyContent: "flex-end", gap: 6 }}>
      <Ionicons name="language-outline" size={18} color={C.muted} />
      {LANGUAGES.map((l) => {
        const on = l.code === lang;
        return (
          <Pressable
            key={l.code}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => void chooseLanguage(l.code as LanguagePref, pathname)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: on ? C.brand : C.border,
              backgroundColor: on ? C.brand : C.surface,
            }}
          >
            <Text style={{ color: on ? "#fff" : C.text, fontWeight: "600", fontSize: 13 }}>{l.name}</Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

export function LanguageCard() {
  const lang = useLanguage();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const pref = getLanguagePref();
  const nameOf = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;
  const deviceName = nameOf(deviceLanguage());
  const options: { value: LanguagePref; label: string; hint?: string }[] = [
    { value: "auto", label: t("Automático"), hint: t("Idioma del teléfono: {idioma}", { idioma: deviceName }) },
    ...LANGUAGES.map((l) => ({ value: l.code as LanguagePref, label: l.name })),
  ];

  return (
    <Card>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button">
        <Row style={{ justifyContent: "space-between" }}>
          <Row>
            <Ionicons name="language-outline" size={22} color={C.brand} />
            <View>
              <H2>{t("Idioma")}</H2>
              <Muted>{pref === "auto" ? `${t("Automático")} · ${nameOf(lang)}` : nameOf(lang)}</Muted>
            </View>
          </Row>
          <Ionicons name="chevron-forward" size={20} color={C.muted} />
        </Row>
      </Pressable>
      <Sheet visible={open} title={t("Idioma")} onClose={() => setOpen(false)}>
        {options.map((option) => {
          const on = option.value === pref;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={async () => {
                await chooseLanguage(option.value, pathname);
                setOpen(false);
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 14,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: on ? C.brand : C.border,
                backgroundColor: C.surface,
              }}
            >
              <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? C.brand : C.muted} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: "600" }}>{option.label}</Text>
                {option.hint ? <Muted>{option.hint}</Muted> : null}
              </View>
            </Pressable>
          );
        })}
      </Sheet>
    </Card>
  );
}
