import type { Metadata } from "next";
import { Literata, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const ui = Schibsted_Grotesk({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-ui" });
const read = Literata({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-read" });

export const metadata: Metadata = {
  title: "Daily Digest",
  description: "The day's news in five sectors, drawn as a landscape.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${ui.variable} ${read.variable}`}>
      <body>{children}</body>
    </html>
  );
}
