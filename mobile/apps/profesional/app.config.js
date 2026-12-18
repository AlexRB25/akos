// Configuración de Expo. Es .js (no app.json) para leer la llave de Google Maps del entorno:
// GOOGLE_MAPS_API_KEY=... (en .env o en los secretos de EAS). Sin ella el mapa sale en gris en Android.
module.exports = () => ({
  expo: {
    name: "Akos Pro",
    slug: "akos-pro",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: "akospro",
    userInterfaceStyle: "light",
    ios: {
      bundleIdentifier: "com.akos.pro",
      supportsTablet: false,
      infoPlist: { ITSAppUsesNonExemptEncryption: false },
    },
    android: {
      package: "com.akos.pro",
      adaptiveIcon: { backgroundColor: "#1D1D1B", foregroundImage: "./assets/images/adaptive-icon.png" },
      predictiveBackGestureEnabled: false,
      config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY ?? "" } },
    },
    plugins: [
      "expo-router",
      ["expo-splash-screen", { backgroundColor: "#1D1D1B", image: "./assets/images/splash-icon.png", imageWidth: 160 }],
      ["expo-notifications", { color: "#D0131A" }],
      ["expo-location", { locationWhenInUsePermission: "Akos Pro usa tu ubicación para ponerte en el mapa donde te encuentran tus clientes." }],
      ["expo-image-picker", { photosPermission: "Akos Pro usa tus fotos para tu perfil y para mostrar tus trabajos.", cameraPermission: "Akos Pro usa tus fotos para tu perfil y para mostrar tus trabajos." }],
    ],
    experiments: { reactCompiler: true },
    extra: { mapsKey: Boolean(process.env.GOOGLE_MAPS_API_KEY), eas: { projectId: process.env.EAS_PROJECT_ID ?? "" } },
    platforms: ["ios", "android"],
  },
});
