import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState, type PropsWithChildren, type ReactNode } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { initials } from "./format";
import { mediaUrl } from "./supabase";

// Marca Akos: rojo #D0131A, negro #1D1D1B, blanco.
export const C = {
  background: "#F5F5F4",
  surface: "#FFFFFF",
  border: "#E4E4E1",
  text: "#1D1D1B",
  muted: "#6B6B67",
  brand: "#D0131A",
  brandSoft: "#FDE8E9",
  gold: "#A86B00",
  goldSoft: "#FEF3C7",
  money: "#15803D",
  moneySoft: "#DCFCE7",
  danger: "#B91C1C",
  dangerSoft: "#FEE2E2",
  ink: "#1D1D1B",
  info: "#2563EB",
};

export function Screen({ children, scroll = true, padded = true }: PropsWithChildren<{ scroll?: boolean; padded?: boolean }>) {
  const inner = <View style={[{ gap: 12 }, padded && { padding: 16 }]}>{children}</View>;
  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: C.background }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function H1({ children }: PropsWithChildren) {
  return <Text style={styles.h1}>{children}</Text>;
}

export function H2({ children }: PropsWithChildren) {
  return <Text style={styles.h2}>{children}</Text>;
}

export function Muted({ children, style, numberOfLines }: PropsWithChildren<{ style?: object; numberOfLines?: number }>) {
  return (
    <Text style={[styles.muted, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

export function Button({
  title,
  onPress,
  variant = "primary",
  disabled,
  small,
  icon,
}: {
  title: string;
  onPress: () => unknown;
  variant?: "primary" | "dark" | "outline" | "danger";
  disabled?: boolean;
  small?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const [busy, setBusy] = useState(false);
  const color = variant === "primary" || variant === "dark" ? "#fff" : variant === "danger" ? C.danger : C.text;
  return (
    <Pressable
      disabled={disabled || busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } finally {
          setBusy(false);
        }
      }}
      style={({ pressed }) => [
        styles.button,
        small && { paddingVertical: 6, paddingHorizontal: 12 },
        variant === "primary" && { backgroundColor: C.brand, borderColor: C.brand },
        variant === "dark" && { backgroundColor: C.ink, borderColor: C.ink },
        variant === "danger" && { borderColor: "#F3C2C2" },
        variant === "outline" && { borderColor: C.border },
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      {busy ? <ActivityIndicator color={color} size="small" /> : icon ? <Ionicons name={icon} size={small ? 14 : 16} color={color} /> : null}
      <Text style={{ color, fontWeight: "600", fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress, children }: PropsWithChildren<{ label?: string; on?: boolean; onPress: () => void }>) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, on && { borderColor: C.brand, backgroundColor: C.brandSoft }]}>
      {children ?? <Text style={{ color: on ? C.brand : C.text, fontWeight: "500" }}>{label}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 4 }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput placeholderTextColor="#A3A3A0" {...props} style={[styles.input, props.multiline && { minHeight: 90, textAlignVertical: "top" }, props.style]} />
    </View>
  );
}

export function ErrorText({ children }: PropsWithChildren) {
  if (!children) return null;
  return <Text style={styles.error}>{children}</Text>;
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 48, backgroundColor: C.background }}>
      <ActivityIndicator color={C.brand} />
    </View>
  );
}

export function Empty({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <Card style={{ alignItems: "center", paddingVertical: 32 }}>
      <Text style={{ fontWeight: "600", fontSize: 15, color: C.text, textAlign: "center" }}>{title}</Text>
      {children && <Muted style={{ textAlign: "center", marginTop: 6 }}>{children}</Muted>}
    </Card>
  );
}

export function Stars({ value, count, size = 13 }: { value: number; count?: number; size?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
      <Ionicons name="star" size={size} color={C.gold} />
      <Text style={{ fontWeight: "600", fontSize: size, color: C.text }}>{Number(value || 0).toFixed(1)}</Text>
      {count !== undefined && <Text style={{ color: C.muted, fontSize: size }}>({count})</Text>}
    </View>
  );
}

export function StarInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={6}>
          <Ionicons name={n <= value ? "star" : "star-outline"} size={32} color={n <= value ? C.gold : C.border} />
        </Pressable>
      ))}
    </View>
  );
}

export function Avatar({ path, name, size = 40 }: { path: string | null | undefined; name: string; size?: number }) {
  const uri = mediaUrl(path);
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.ink, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontWeight: "700", fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}

export function Pill({ label, tone = "muted" }: { label: string; tone?: "muted" | "ok" | "bad" | "brand" | "gold" }) {
  const colors = {
    muted: [C.background, C.muted],
    ok: [C.moneySoft, C.money],
    bad: [C.dangerSoft, C.danger],
    brand: [C.brandSoft, C.brand],
    gold: [C.goldSoft, C.gold],
  }[tone];
  return (
    <View style={{ backgroundColor: colors[0], borderRadius: 99, paddingHorizontal: 9, paddingVertical: 2, alignSelf: "flex-start" }}>
      <Text style={{ color: colors[1], fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

/** Interruptor con texto (y explicación opcional). */
export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: "600" }}>{label}</Text>
        {hint ? <Text style={styles.muted}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.brand }} thumbColor="#fff" />
    </View>
  );
}

export function Row({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: 8 }, style]}>{children}</View>;
}

export function Sheet({ visible, title, onClose, children }: PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  // Deja libre la barra de navegación de Android (con la pantalla de borde a borde tapaba el último botón).
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" }} onPress={onClose}>
        <Pressable style={{ backgroundColor: C.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "90%" }} onPress={() => {}}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 24 + Math.max(insets.bottom, 16), gap: 12 }} keyboardShouldPersistTaps="handled">
            <Row style={{ justifyContent: "space-between" }}>
              <H2>{title}</H2>
              <Pressable onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={24} color={C.muted} />
              </Pressable>
            </Row>
            {children}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function SectionTitle({ children, action }: PropsWithChildren<{ action?: ReactNode }>) {
  return (
    <Row style={{ justifyContent: "space-between", marginTop: 8 }}>
      <H2>{children}</H2>
      {action}
    </Row>
  );
}

export const styles = StyleSheet.create({
  card: { backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 16, gap: 8 },
  h1: { fontSize: 24, fontWeight: "800", color: C.text },
  h2: { fontSize: 17, fontWeight: "700", color: C.text },
  muted: { color: C.muted, fontSize: 13 },
  label: { color: C.muted, fontSize: 12, fontWeight: "600" },
  input: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.text },
  button: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 99,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  error: { backgroundColor: C.dangerSoft, color: C.danger, padding: 10, borderRadius: 10, fontSize: 13 },
});
