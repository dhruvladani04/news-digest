import type { Metadata } from "next";
import { Literata, Schibsted_Grotesk } from "next/font/google";
import Analytics from "@/components/Analytics";
import "./globals.css";

const ui = Schibsted_Grotesk({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-ui" });
const read = Literata({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-read" });

/* Netlify sets URL (the site's address) at build time; link previews need absolute
   image URLs. Local builds fall back to the dev server's address. */
const SITE_URL = process.env.URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Daily Digest",
  description: "The day's news in five sectors, drawn as a landscape.",
};

/* Set the saved theme before first paint, so night readers don't see a flash
   of sunrise. DayApp reads it back from the attribute. */
const THEME_SCRIPT = `(function(){var d=document.documentElement;try{d.dataset.theme=localStorage.getItem("landscape-theme")==="night"?"night":"sunrise"}catch(e){d.dataset.theme="sunrise"}})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${ui.variable} ${read.variable}`} data-theme="sunrise" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
