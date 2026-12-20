import type { Metadata, Viewport } from "next";
import "./globals.css";
import { IpoProvider } from "@/components/ipo-provider";
import { Header } from "@/components/header";
import { NewsFooter } from "@/components/news-footer";
import { getServerIpos } from "@/lib/ipos";
import { SITE_NAME, SITE_URL } from "@/lib/config";

// Server HTML har 60 sec me naya banta hai (IPO data aur SEO text dono taaza)
export const revalidate = 60;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#059669",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} - Live IPO GMP, Subscription Status & Allotment`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Aaj ke live aur upcoming IPO ka GMP, subscription status, price band, issue size, allotment aur listing date. Mainboard aur SME IPO tracker.",
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_IN",
    url: "/",
    title: `${SITE_NAME} - Live IPO GMP, Subscription Status & Allotment`,
    description:
      "Live aur upcoming IPO ka GMP, subscription, allotment chance aur listing date ek jagah.",
  },
  twitter: { card: "summary" },
  robots: { index: true, follow: true },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { ipos, updatedAt } = await getServerIpos();
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: "en-IN",
  };
  return (
    <html
      lang="en-IN"
      className="h-full antialiased"
    >
      <body className="h-dvh flex flex-col overflow-hidden bg-slate-100 text-slate-900">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd).replace(/</g, "\\u003c") }}
        />
        <IpoProvider initialIpos={ipos} initialUpdatedAt={updatedAt}>
          <Header />
          <main id="app-scroll" className="flex-1 min-h-0 overflow-y-auto">
            {children}
          </main>
          <NewsFooter />
        </IpoProvider>
      </body>
    </html>
  );
}
