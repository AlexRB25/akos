import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Si se pueden mostrar mapas. En Android, Google Maps cierra la app al abrir un mapa si la compilación
 * no trae GOOGLE_MAPS_API_KEY (app.config.js pone extra.mapsKey). iOS usa Apple Maps y no necesita llave.
 */
export const mapsEnabled = Platform.OS !== "android" || Constants.expoConfig?.extra?.mapsKey === true;
