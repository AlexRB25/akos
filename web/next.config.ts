import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Las variables visibles en el navegador se llaman PB_* (no NEXT_PUBLIC_*): Next.js solo inyecta las que se listan aquí.
  env: {
    PB_SUPABASE_URL: process.env.PB_SUPABASE_URL ?? "",
    PB_SUPABASE_PUBLISHABLE_KEY: process.env.PB_SUPABASE_PUBLISHABLE_KEY ?? "",
    // Direcciones de los otros sitios de Akos (usuarios y profesionales).
    PB_USUARIOS_URL: process.env.PB_USUARIOS_URL ?? "",
    PB_PRO_URL: process.env.PB_PRO_URL ?? "",
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
