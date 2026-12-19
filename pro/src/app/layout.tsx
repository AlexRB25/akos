import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { ReferralCapture } from "@/components/ReferralCapture";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap" });

export const metadata: Metadata = {
  metadataBase: process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined,
  title: { default: "Akos para profesionales · Recibe clientes cerca de ti", template: "%s · Akos Pro" },
  description:
    "Regístrate gratis en Akos: aparece en el mapa, muestra tus trabajos, recibe citas con tu horario y califica tu servicio. Con el plan Pro sales primero en las búsquedas.",
  openGraph: { images: ["/akos-logo.jpg"] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`h-full antialiased ${montserrat.variable}`}>
      <body className="min-h-full">
        <SessionProvider>
          <ReferralCapture />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
