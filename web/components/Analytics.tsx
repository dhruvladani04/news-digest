"use client";
import Script from "next/script";
import { UMAMI_ID, flushTrack } from "@/lib/track";

export default function Analytics() {
  if (!UMAMI_ID) return null;
  return (
    <Script
      src="https://cloud.umami.is/script.js"
      strategy="afterInteractive"
      data-website-id={UMAMI_ID}
      data-do-not-track="true"
      onLoad={flushTrack}
    />
  );
}
