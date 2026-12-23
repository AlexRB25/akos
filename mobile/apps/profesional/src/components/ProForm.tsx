import { C, Chip, Field, MapPicker, MODE_ICON, MODE_LABEL, MODES, Muted, Row, styles, t, Toggle, type Mode, type Place, type Pro } from "@akos/shared";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

/** Lo que se edita del perfil profesional, como texto (los números se validan al guardar). */
export type Draft = {
  kind: Pro["kind"];
  name: string;
  headline: string;
  about: string;
  phone: string;
  whatsapp: string;
  public_email: string;
  website: string;
  instagram: string;
  facebook: string;
  license: string;
  years_experience: string;
  place: Place | null;
  address: string;
  city: string;
  show_exact_location: boolean;
  modes: Mode[];
  home_radius_km: string;
  travel_min: string;
  auto_accept: boolean;
  min_notice_min: string;
  max_days_ahead: string;
  slot_step_min: number;
};

export function draftFrom(pro: Pro | null, fallback: { name: string; phone: string }): Draft {
  return {
    kind: pro?.kind ?? "persona",
    name: pro?.name ?? fallback.name,
    headline: pro?.headline ?? "",
    about: pro?.about ?? "",
    phone: pro?.phone ?? fallback.phone,
    whatsapp: pro?.whatsapp ?? fallback.phone,
    public_email: pro?.public_email ?? "",
    website: pro?.website ?? "",
    instagram: pro?.instagram ?? "",
    facebook: pro?.facebook ?? "",
    license: pro?.license ?? "",
    years_experience: pro?.years_experience ? String(pro.years_experience) : "",
    place: pro
      ? {
          label: [pro.address, pro.city].filter(Boolean).join(", ") || t("Ubicación guardada"),
          lat: pro.lat,
          lng: pro.lng,
        }
      : null,
    address: pro?.address ?? "",
    city: pro?.city ?? "",
    show_exact_location: pro?.show_exact_location ?? true,
    modes: pro?.modes ?? ["local"],
    home_radius_km: String(pro?.home_radius_km ?? 10),
    travel_min: String(pro?.travel_min ?? 30),
    auto_accept: pro?.auto_accept ?? false,
    min_notice_min: String(pro ? pro.min_notice_min / 60 : 2),
    max_days_ahead: String(pro?.max_days_ahead ?? 60),
    slot_step_min: pro?.slot_step_min ?? 30,
  };
}

/** Borrador → columnas de `pros`, o un mensaje si algo falta. */
export function draftToRow(d: Draft): { row: Partial<Pro> } | { error: string } {
  if (d.name.trim().length < 2) return { error: t("Escribe tu nombre o el de tu negocio.") };
  if (!d.place) return { error: t("Elige tu ubicación en el mapa.") };
  if (d.modes.length === 0) return { error: t("Elige al menos una forma de atender.") };
  const num = (value: string, min: number, max: number, fallback: number) => Math.min(max, Math.max(min, Number(value.replace(",", ".")) || fallback));
  return {
    row: {
      kind: d.kind,
      name: d.name.trim(),
      headline: d.headline.trim().slice(0, 100),
      about: d.about.trim().slice(0, 3000),
      phone: d.phone.trim(),
      whatsapp: d.whatsapp.trim(),
      public_email: d.public_email.trim(),
      website: d.website.trim(),
      instagram: d.instagram.trim(),
      facebook: d.facebook.trim(),
      license: d.license.trim(),
      years_experience: Math.round(num(d.years_experience, 0, 80, 0)),
      lat: d.place.lat,
      lng: d.place.lng,
      address: d.address.trim(),
      city: d.city.trim(),
      show_exact_location: d.show_exact_location,
      modes: d.modes,
      home_radius_km: num(d.home_radius_km, 0.5, 200, 10),
      travel_min: Math.round(num(d.travel_min, 0, 240, 30)),
      auto_accept: d.auto_accept,
      min_notice_min: Math.round(num(d.min_notice_min, 0, 168, 2) * 60),
      max_days_ahead: Math.round(num(d.max_days_ahead, 1, 365, 60)),
      slot_step_min: d.slot_step_min,
    },
  };
}

type Props = { draft: Draft; set: (values: Partial<Draft>) => void };

/** Datos básicos. `profession` va bajo el nombre (selector en el registro; en editar, la profesión elegida). */
export function BasicFields({ draft, set, full = false, profession }: Props & { full?: boolean; profession?: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.label}>{t("¿Qué eres?")}</Text>
      <Row>
        <Chip label={t("👤 Persona")} on={draft.kind === "persona"} onPress={() => set({ kind: "persona" })} />
        <Chip label={t("🏪 Negocio")} on={draft.kind === "negocio"} onPress={() => set({ kind: "negocio" })} />
      </Row>
      <Field label={draft.kind === "persona" ? t("Tu nombre (como te verán)") : t("Nombre del negocio")} value={draft.name} onChangeText={(name) => set({ name })} />
      {profession}
      <Field label={t("Teléfono")} keyboardType="phone-pad" value={draft.phone} onChangeText={(phone) => set({ phone })} />
      <Field label="WhatsApp" keyboardType="phone-pad" value={draft.whatsapp} onChangeText={(whatsapp) => set({ whatsapp })} />
      {full && (
        <>
          <Field label={t("Acerca de ti o tu negocio")} multiline value={draft.about} onChangeText={(about) => set({ about })} />
          <Field label={t("Años de experiencia")} keyboardType="number-pad" value={draft.years_experience} onChangeText={(years_experience) => set({ years_experience })} />
          <Field label={t("Cédula o licencia profesional (opcional, para verificarte)")} value={draft.license} onChangeText={(license) => set({ license })} />
          <Field
            label={t("Correo público")}
            autoCapitalize="none"
            keyboardType="email-address"
            value={draft.public_email}
            onChangeText={(public_email) => set({ public_email })}
          />
          <Field label={t("Sitio web")} autoCapitalize="none" value={draft.website} onChangeText={(website) => set({ website })} />
          <Field label="Instagram" autoCapitalize="none" placeholder={t("@usuario")} value={draft.instagram} onChangeText={(instagram) => set({ instagram })} />
          <Field label="Facebook" autoCapitalize="none" value={draft.facebook} onChangeText={(facebook) => set({ facebook })} />
        </>
      )}
    </View>
  );
}

export function LocationFields({ draft, set, onPlace }: Props & { onPlace: (place: Place) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <MapPicker value={draft.place} onChange={onPlace} placeholder={t("Calle, número, colonia, ciudad")} />
      <Field label={t("Dirección (la ven tus clientes si muestras tu ubicación exacta)")} value={draft.address} onChangeText={(address) => set({ address })} />
      <Field label={t("Ciudad")} value={draft.city} onChangeText={(city) => set({ city })} />
      <Toggle
        label={t("Mostrar mi ubicación exacta")}
        hint={t("Apágalo si trabajas desde casa: en el mapa saldrá una zona aproximada (~1 km) y no tu dirección.")}
        value={draft.show_exact_location}
        onChange={(show_exact_location) => set({ show_exact_location })}
      />
    </View>
  );
}

export function ModeFields({ draft, set }: Props) {
  return (
    <View style={{ gap: 10 }}>
      <Muted>{t("¿Dónde atiendes? Puedes elegir varias.")}</Muted>
      <Row style={{ flexWrap: "wrap" }}>
        {MODES.map((m) => {
          const on = draft.modes.includes(m);
          return (
            <Chip
              key={m}
              label={`${MODE_ICON[m]} ${t(MODE_LABEL[m])}`}
              on={on}
              onPress={() =>
                set({
                  modes: on ? draft.modes.filter((x) => x !== m) : [...draft.modes, m],
                })
              }
            />
          );
        })}
      </Row>
      {draft.modes.includes("domicilio") && (
        <Row>
          <View style={{ flex: 1 }}>
            <Field label={t("Voy hasta (km)")} keyboardType="decimal-pad" value={draft.home_radius_km} onChangeText={(home_radius_km) => set({ home_radius_km })} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("Traslado (min)")} keyboardType="number-pad" value={draft.travel_min} onChangeText={(travel_min) => set({ travel_min })} />
          </View>
        </Row>
      )}
      {draft.modes.includes("domicilio") && <Muted>{t("El traslado se aparta en tu agenda antes y después de cada cita a domicilio.")}</Muted>}
    </View>
  );
}

const STEPS = [15, 20, 30, 45, 60, 90, 120];

export function AgendaFields({ draft, set }: Props) {
  return (
    <View style={{ gap: 10 }}>
      <Toggle
        label={t("Aceptar citas automáticamente")}
        hint={t("Si está apagado, cada cita llega como solicitud y tú la aceptas o rechazas (tienes hasta 24 h).")}
        value={draft.auto_accept}
        onChange={(auto_accept) => set({ auto_accept })}
      />
      <Row>
        <View style={{ flex: 1 }}>
          <Field label={t("Anticipación mínima (horas)")} keyboardType="decimal-pad" value={draft.min_notice_min} onChangeText={(min_notice_min) => set({ min_notice_min })} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t("Agenda abierta (días)")} keyboardType="number-pad" value={draft.max_days_ahead} onChangeText={(max_days_ahead) => set({ max_days_ahead })} />
        </View>
      </Row>
      <Text style={styles.label}>{t("Ofrecer horarios cada")}</Text>
      <Row style={{ flexWrap: "wrap" }}>
        {STEPS.map((step) => (
          <Chip key={step} label={`${step} min`} on={draft.slot_step_min === step} onPress={() => set({ slot_step_min: step })} />
        ))}
      </Row>
      <Text style={{ color: C.muted, fontSize: 12 }}>{t("Ejemplo: cada 30 min → 9:00, 9:30, 10:00…")}</Text>
    </View>
  );
}
