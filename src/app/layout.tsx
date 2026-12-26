import type { Metadata, Viewport } from "next";
import { Lora, Noto_Sans_Devanagari, Plus_Jakarta_Sans } from "next/font/google";
import { NirmanLoaderHost } from "@/components/NirmanLoaderHost";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
});

const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  weight: ["500", "600", "700"],
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "NIRMAN - Youth for Purposeful Life",
  description:
    "Your year-long companion for purposeful reading, reflection, and growth between NIRMAN Workshop .1 and .2.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3F6B35",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${lora.variable} ${devanagari.variable} h-full`}
    >
      <body className="min-h-full bg-cream-dark text-ink">
        {children}
        <NirmanLoaderHost />
      </body>
    </html>
  );
}
