import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { IpoProvider } from "@/components/ipo-provider";
import { Header } from "@/components/header";
import { NewsFooter } from "@/components/news-footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "IPO Tracker",
  description: "Live IPO GMP, subscription and allotment chance tracker",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-dvh flex flex-col overflow-hidden bg-slate-100 text-slate-900">
        <IpoProvider>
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
