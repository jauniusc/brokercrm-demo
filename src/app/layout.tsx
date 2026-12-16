import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  // Pages set their own short title ("Klientai", a client's name…) so that
  // several open tabs can be told apart.
  title: { default: "Broker CRM", template: "%s · Broker CRM" },
  description: "CRM nekilnojamo turto brokeriams",
  // Private app — keep every page, shared listing links included, out of
  // search results (robots.ts says the same to well-behaved crawlers).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#070f24",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="lt" className={jakarta.variable}>
      <body>
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
