import Link from "next/link";
import type { DayModel } from "@/lib/types";
import { finding } from "@/lib/model";
import { prettyDay, shortDay } from "@/lib/format";

type Props = {
  model: DayModel;
  older: string | null;
  newer: string | null;
  children?: React.ReactNode; // edition buttons before the day links (the briefing)
  after?: React.ReactNode; // edition buttons after them (theme, share, how it works)
  onDay?(date: string, e: React.MouseEvent): void;
  status?: React.ReactNode; // a day that failed to load
};

/** The finding with its outlet count in bold, as in the prototype. */
function Finding({ text }: { text: string }) {
  const m = text.match(/^(The loudest story reached )(\d+ outlets?)([\s\S]*)$/);
  if (!m) return <p className="finding">{text}</p>;
  return <p className="finding">{m[1]}<b>{m[2]}</b>{m[3]}</p>;
}

export default function Masthead({ model, older, newer, children, after, onDay, status }: Props) {
  return (
    <header className="mast">
      <p className="brand">Daily Digest</p>
      <h1 id="day">{prettyDay(model.date)}</h1>
      <Finding text={finding(model)} />
      <div className="edition">
        {children}
        {older ? (
          <Link className="ed" id="prev" href={`/${older}/`} prefetch={false} aria-label={`Previous day, ${prettyDay(older)}`}
            onClick={(e) => onDay?.(older, e)}>
            ‹ <span>{shortDay(older)}</span>
          </Link>
        ) : (
          <button className="ed" id="prev" disabled aria-label="No earlier day">‹</button>
        )}
        {newer ? (
          <Link className="ed" id="next" href={`/${newer}/`} prefetch={false} aria-label={`Next day, ${prettyDay(newer)}`}
            onClick={(e) => onDay?.(newer, e)}>
            <span>{shortDay(newer)}</span> ›
          </Link>
        ) : (
          <button className="ed" id="next" disabled aria-label="No later day">›</button>
        )}
        {after}
      </div>
      {status}
    </header>
  );
}
