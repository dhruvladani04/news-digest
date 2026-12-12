import type { DayModel } from "@/lib/types";
import { builtAt, fmt } from "@/lib/text";

export default function Footer({ model }: { model: DayModel }) {
  const m = model.meta;
  const time = builtAt(model.generatedAt);
  return (
    <footer>
      <div>
        <p id="health">
          {fmt(m.published)} stories from {m.feedsOk} of {m.feedsTotal} feeds, {fmt(m.fetched)} headlines scanned
          {time ? `, built ${time} IST` : ""}.
          {m.failedFeeds.length ? ` No answer from ${m.failedFeeds.join(", ")}.` : ""}
        </p>
        <p>Headlines and summaries are the publishers&apos; own, from their public RSS feeds. Every link opens the full article at the source.</p>
      </div>
      <div>
        <p>
          <kbd>←</kbd> <kbd>→</kbd> change day. <kbd>P</kbd> plays the briefing. <kbd>J</kbd> <kbd>K</kbd> move through stories.{" "}
          <kbd>T</kbd> switches sunrise and night. Drag the landscape to turn it.
        </p>
        <p>
          The current dashboard is still at{" "}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the old dashboard lives outside this app's basePath */}
          <a href="/">the main page</a> while this one is being finished.
        </p>
      </div>
    </footer>
  );
}
