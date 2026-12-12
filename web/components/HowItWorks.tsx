import type { DayModel } from "@/lib/types";
import { funnel } from "@/lib/how";
import { fmt } from "@/lib/text";
import { prettyDay, shortDay } from "@/lib/format";

/** How the day's digest was made, with that day's real numbers. */
export default function HowItWorks({ model }: { model: DayModel }) {
  const t = model.meta;
  const rows = funnel(model);
  const top = Math.max(1, rows[0].value);
  const failed = t.failedFeeds.length ? `; ${t.failedFeeds.join(", ")} did not` : "";
  const score = model.loudest ? Math.round(model.loudest.score * 10) / 10 : null;
  return (
    <section className="how" id="how" aria-labelledby="howT">
      <div>
        <h2 id="howT">{fmt(t.fetched)} headlines in, {fmt(t.shown)} columns out</h2>
        <p className="lede">
          How the digest for {prettyDay(model.date)} was made, with that day&apos;s real numbers. It all runs once a day on a
          free GitHub Actions machine, and the site is plain static files, so there is no server to keep alive.
        </p>
        <div className="funnel">
          {rows.map((r) => (
            <div className="fr" key={r.label}>
              <span>{r.label}</span>
              <div><div className="bar" style={{ width: `${Math.max(1.5, (r.value / top) * 100).toFixed(1)}%` }} /></div>
              <b>{fmt(r.value)}</b>
            </div>
          ))}
        </div>
        <ol className="steps">
          <li>
            <h3>Collect</h3>
            <p>
              {t.feedsTotal} public RSS feeds across five sectors, fetched at 05:50 IST by a scheduled GitHub Action, 16 at a
              time. No database, no API keys, no paid services: it costs nothing to run. On {shortDay(model.date)}, {t.feedsOk} feeds
              answered{failed}.
            </p>
          </li>
          <li>
            <h3>Group the same story</h3>
            <p>
              Each headline becomes a meaning vector from a small open model (all-MiniLM-L6-v2) running on the build machine. Two
              headlines are one story when they mean the same thing, or are close and share words. The thresholds were tuned on
              124 hand-labelled pairs from the archive: they catch 41 of 71 true duplicates with 4 false merges, where the old
              word-matching rule caught 10 with 10 false merges.
            </p>
            <p>The model only compares headlines. It never writes text, so every word on this page is a publisher&apos;s own.</p>
          </li>
          <li>
            <h3>Rank</h3>
            <p>
              Each story scores its source&apos;s tier (6, 3.5 or 1.5 points), freshness (up to 5 points, halving every 12 hours),
              4 points for each extra outlet (up to 16) and sector keywords. The top 10 then skips any story too close to one
              already shown, so one big story can&apos;t fill a sector.{score !== null ? ` That day's loudest story scored ${score} points.` : ""}
            </p>
          </li>
          <li>
            <h3>Draw the landscape</h3>
            <p>
              Height is reach: the number of outlets, on a log scale so one 28-outlet story doesn&apos;t flatten everything else.
              Glow is importance: the digest&apos;s rank. They stay separate on purpose. A tall dim column is everywhere but ranked
              lower; a short bright one is a well-sourced story few outlets picked up. Frontier usually stays low, which is
              honest: science news is rarely syndicated.
            </p>
          </li>
        </ol>
        <div className="cols2">
          <div>
            <h3>Choices and trade-offs</h3>
            <ul>
              <li><b>Static files, rebuilt daily.</b> If a build fails, yesterday&apos;s page still loads.</li>
              <li><b>Publishers&apos; words only.</b> No generated summaries, so nothing on the page can be invented.</li>
              <li><b>Topics over repetition.</b> When several stories in a sector are about one thing, they share one row, which frees slots for other news.</li>
              <li><b>The 3D view is optional.</b> The list renders first; without WebGL the landscape is drawn flat.</li>
            </ul>
          </div>
          <div>
            <h3>How success is measured</h3>
            <ul>
              <li><b>North star:</b> readers who come back on 4 or more days a week.</li>
              <li><b>Stories opened per visit</b>, and from where: the list, the landscape card or the outlet picker.</li>
              <li><b>Briefing plays, and how many reach story 5.</b></li>
              <li><b>Outlet picker use</b> on multi-outlet stories: whether choosing the outlet matters to readers.</li>
              <li><b>Guardrails:</b> the first headline readable within 2.5 seconds on a mid-range phone, and the landscape never delays the list.</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
