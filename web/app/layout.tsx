import type { Metadata } from "next";
import { Literata, Schibsted_Grotesk } from "next/font/google";
import Analytics from "@/components/Analytics";
import "./globals.css";

const ui = Schibsted_Grotesk({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-ui" });
const read = Literata({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-read" });

export const metadata: Metadata = {
  title: "Daily Digest",
  description: "The day's news in five sectors, drawn as a landscape.",
};

/* Set the saved theme before first paint, so night readers don't see a flash
   of sunrise. DayApp reads it back from the attribute. */
const THEME_SCRIPT = `try{var t=localStorage.getItem("landscape-theme");document.documentElement.dataset.theme=t==="night"?"night":"sunrise"}catch(e){document.documentElement.dataset.theme="sunrise"}`;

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
