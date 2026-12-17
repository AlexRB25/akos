import { configure } from "@akos/shared";

// Expo solo incrusta EXPO_PUBLIC_* en el código de la app, por eso se le pasan aquí al paquete compartido.
configure({
  app: "profesional",
  url: process.env.EXPO_PUBLIC_SUPABASE_URL,
  key: process.env.EXPO_PUBLIC_SUPABASE_KEY,
  webUrl: process.env.EXPO_PUBLIC_WEB_URL,
  proUrl: process.env.EXPO_PUBLIC_PRO_URL,
});
