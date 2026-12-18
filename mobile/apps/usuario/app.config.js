// Configuración de Expo. Es .js (no app.json) para leer la llave de Google Maps del entorno:
// GOOGLE_MAPS_API_KEY=... (en .env o en los secretos de EAS). Sin ella el mapa sale en gris en Android.
module.exports = () => ({
  expo: {
    name: "Akos",
    slug: "akos",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: "akos",
    userInterfaceStyle: "light",
    ios: {
      bundleIdentifier: "com.akos.app",
      supportsTablet: false,
      infoPlist: { ITSAppUsesNonExemptEncryption: false },
    },
    android: {
      package: "com.akos.app",
      adaptiveIcon: { backgroundColor: "#1D1D1B", foregroundImage: "./assets/images/adaptive-icon.png" },
      predictiveBackGestureEnabled: false,
      config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY ?? "" } },
    },
    plugins: [
      "expo-router",
      ["expo-splash-screen", { backgroundColor: "#1D1D1B", image: "./assets/images/splash-icon.png", imageWidth: 160 }],
      ["expo-notifications", { color: "#D0131A" }],
      ["expo-location", { locationWhenInUsePermission: "Akos usa tu ubicación para mostrarte los profesionales más cercanos y para recibir servicios a domicilio." }],
      ["expo-image-picker", { photosPermission: "Akos usa tus fotos para tu foto de perfil.", cameraPermission: "Akos usa tus fotos para tu foto de perfil." }],
    ],
    experiments: { reactCompiler: true },
    extra: { mapsKey: Boolean(process.env.GOOGLE_MAPS_API_KEY), eas: { projectId: process.env.EAS_PROJECT_ID ?? "" } },
    platforms: ["ios", "android"],
  },
});
