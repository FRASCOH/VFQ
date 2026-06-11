import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VFQ — Voglio Fare Qualcosa",
  description: "Organizza le tue uscite con gli amici. Crea gruppi, vota attività, e scopri chi vuole fare cosa!",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0a0a1a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it" suppressHydrationWarning>
      <body suppressHydrationWarning>
        {/* Animated mesh background */}
        <div className="mesh-bg" aria-hidden="true">
          <div className="mesh-orb"></div>
          <div className="mesh-orb"></div>
          <div className="mesh-orb"></div>
        </div>
        {children}
      </body>
    </html>
  );
}
