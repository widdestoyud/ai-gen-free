import "@mantine/core/styles.css";
import "./globals.css";
import { ColorSchemeScript, mantineHtmlProps } from "@mantine/core";
import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AppProviders } from "@/components/app-providers";
import { AnalyticsTracker } from "@/components/analytics";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const gtmId = process.env.NEXT_PUBLIC_GTM_ID;
const gaId = process.env.NEXT_PUBLIC_GA_ID;

export const metadata: Metadata = {
  title: {
    template: "%s | satulabs.id",
    default: "satulabs.id — Platform Studio AI Video & Photo",
  },
  description:
    "Platform studio AI video dan photo untuk kamu yang ingin kebebasan kreasi sesungguhnya. Tanpa langganan bulanan mengikat, hasil sekelas studio profesional.",
  keywords: [
    "AI Studio",
    "AI Video Generator",
    "AI Image Generator",
    "satulabs",
    "satulabs.id",
    "Kreator Konten",
  ],
  authors: [{ name: "satulabs.id" }],
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://satulabs.id"),
  openGraph: {
    title: "satulabs.id — Platform Studio AI Video & Photo",
    description:
      "Platform studio AI video dan photo untuk kamu yang ingin kebebasan kreasi sesungguhnya. Cukup beli sparks saat kamu butuh.",
    url: "https://satulabs.id",
    siteName: "satulabs.id",
    locale: "id_ID",
    type: "website",
    images: [
      {
        url: "/landing-page/hero-main.avif",
        width: 1280,
        height: 720,
        alt: "satulabs.id Studio AI",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "satulabs.id — Platform Studio AI Video & Photo",
    description:
      "Platform studio AI video dan photo untuk kamu yang ingin kebebasan kreasi sesungguhnya. Cukup beli sparks saat kamu butuh.",
    images: ["/landing-page/hero-main.avif"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={plusJakartaSans.variable} {...mantineHtmlProps} suppressHydrationWarning>
      <head>
        <ColorSchemeScript defaultColorScheme="dark" />
        {gtmId ? (
          <Script
            id="gtm-script"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${gtmId}');`,
            }}
          />
        ) : null}
        {gaId ? (
          <>
            <Script
              id="ga4-script"
              strategy="afterInteractive"
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
            />
            <Script
              id="ga4-config"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gaId}', {
  page_path: window.location.pathname,
});`,
              }}
            />
          </>
        ) : null}
      </head>
      <body suppressHydrationWarning>
        {gtmId ? (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        ) : null}
        <AnalyticsTracker />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
