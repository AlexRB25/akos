// Tarjeta de Ajustes para elegir idioma: el del dispositivo (automático) o uno fijo, que manda sobre el del dispositivo.
import { Ionicons } from "@expo/vector-icons";
import { Fragment, useState, type ReactElement } from "react";
import { Pressable, Text, View } from "react-native";

import { LANGUAGES, deviceLanguage, getLanguagePref, setLanguagePref, t, useLanguage, type LanguagePref } from "./i18n";
import { C, Card, H2, Muted, Row, Sheet } from "./ui";

async function chooseLanguage(value: LanguagePref) {
  if (value === getLanguagePref()) return;
  await setLanguagePref(value);
}

// Al cambiar el idioma se vuelve a pintar solo el contenido de cada pantalla (la navegación se queda igual, así no se
// pierde la pantalla en la que estaba ni se cierra la app). Las pantallas que son otra navegación, como "(tabs)", no se tocan:
// su propia navegación ya repinta sus pantallas.
function LanguageRemount({ children }: { children: ReactElement }) {
  const lang = useLanguage();
  return <Fragment key={lang}>{children}</Fragment>;
}

/** screenLayout para Stack y Tabs de cada app. */
export function languageScreenLayout({ children, route }: { children: ReactElement; route: { name: string } }) {
  if (route.name.startsWith("(")) return children;
  return <LanguageRemount>{children}</LanguageRemount>;
}

/** Idiomas en botones, para Entrar y Crear cuenta (antes de tener Ajustes). */
export function LanguageSwitch() {
  const lang = useLanguage();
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
            onPress={() => void chooseLanguage(l.code as LanguagePref)}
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
                setOpen(false);
                await chooseLanguage(option.value);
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
