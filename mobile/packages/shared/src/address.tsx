import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { t } from "./i18n";
import { mapsEnabled } from "./maps";

import { currentPlace, geocode, MEXICO, placeLabel, type Place } from "./location";
import { C, ErrorText, Field, Muted, Row, styles } from "./ui";

/** Escribe una dirección (y busca) o usa la ubicación del teléfono. Muestra el lugar elegido abajo. */
export function AddressPicker({
  value,
  onChange,
  placeholder = t("Calle, colonia, ciudad"),
}: {
  value: Place | null;
  onChange: (place: Place) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (find: () => Promise<Place>) => {
    setBusy(true);
    setError("");
    try {
      onChange(await find());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <Row>
        <View style={{ flex: 1 }}>
          <Field placeholder={placeholder} value={text} onChangeText={setText} returnKeyType="search" onSubmitEditing={() => void run(() => geocode(text))} />
        </View>
        <Pressable onPress={() => void run(() => geocode(text))} style={[styles.chip, { paddingVertical: 11 }]} accessibilityLabel={t("Buscar dirección")}>
          <Ionicons name="search" size={18} color={C.text} />
        </Pressable>
        <Pressable onPress={() => void run(currentPlace)} style={[styles.chip, { paddingVertical: 11 }]} accessibilityLabel={t("Usar mi ubicación")}>
          {busy ? <ActivityIndicator size="small" color={C.brand} /> : <Ionicons name="locate" size={18} color={C.text} />}
        </Pressable>
      </Row>
      <ErrorText>{error}</ErrorText>
      {value && <Muted>📍 {value.label}</Muted>}
    </View>
  );
}

/** Busca una dirección y ajusta el punto exacto en el mapa (tocando o arrastrando el marcador). */
export function MapPicker({
  value,
  onChange,
  height = 220,
  placeholder,
}: {
  value: Place | null;
  onChange: (place: Place) => void;
  height?: number;
  placeholder?: string;
}) {
  const center = value ?? MEXICO;
  const move = async (lat: number, lng: number) => onChange({ lat, lng, label: await placeLabel(lat, lng) });
  return (
    <View style={{ gap: 8 }}>
      <AddressPicker value={value} onChange={onChange} placeholder={placeholder} />
      {mapsEnabled && (
        <>
          <View
            style={{
              height,
              borderRadius: 14,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: C.border,
            }}
          >
            <MapView
              style={{ flex: 1 }}
              region={{
                latitude: center.lat,
                longitude: center.lng,
                latitudeDelta: value ? 0.01 : 12,
                longitudeDelta: value ? 0.01 : 12,
              }}
              onPress={(event) => void move(event.nativeEvent.coordinate.latitude, event.nativeEvent.coordinate.longitude)}
            >
              {value && (
                <Marker
                  draggable
                  pinColor={C.brand}
                  coordinate={{ latitude: value.lat, longitude: value.lng }}
                  onDragEnd={(event) => void move(event.nativeEvent.coordinate.latitude, event.nativeEvent.coordinate.longitude)}
                />
              )}
            </MapView>
          </View>
          <Muted>{t("Toca el mapa o arrastra el marcador para ajustar el punto exacto.")}</Muted>
        </>
      )}
    </View>
  );
}
