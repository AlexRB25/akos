// Tarjeta de Ajustes para elegir idioma: el del dispositivo (automático) o uno fijo, que manda sobre el del dispositivo.
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { LANGUAGES, deviceLanguage, getLanguagePref, setLanguagePref, t, useLanguage, type LanguagePref } from "./i18n";
import { C, Card, H2, Muted, Row, Sheet } from "./ui";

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
                await setLanguagePref(option.value);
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
