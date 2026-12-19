import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { Referral } from "@/components/Referral";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap" });

export const metadata: Metadata = {
  metadataBase: process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined,
  title: { default: "Akos · Profesionales y servicios cerca de ti", template: "%s · Akos" },
  description:
    "Encuentra en el mapa abogados, electricistas, plomeros, panaderías, wedding planners y más profesionales cerca de ti. Mira sus trabajos y calificaciones y agenda tu cita en línea.",
  openGraph: { images: ["/akos-logo.jpg"] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`h-full antialiased ${montserrat.variable}`}>
      <body className="min-h-full">
        <SessionProvider>
          <Referral />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
