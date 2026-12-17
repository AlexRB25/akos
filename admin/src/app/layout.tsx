import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { AdminShell } from "@/components/AdminShell";
import "./globals.css";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat" });

export const metadata: Metadata = {
  title: { default: "Akos · Administración", template: "%s · Akos Admin" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`h-full antialiased ${montserrat.variable}`}>
      <body className="min-h-full">
        <AdminShell>{children}</AdminShell>
      </body>
    </html>
  );
}
