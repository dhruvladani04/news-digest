import { useState } from "react";
import type { Story } from "@/lib/types";
import { ago, ord, plural } from "@/lib/text";

type Props = {
  story: Story;
  slotId: string | null; // null for "more" stories, which have no slot
  generatedAt: string;
  lead?: boolean;
  more?: boolean;
  read: boolean;
  onOpen(story: Story): void;
  onPick?(story: Story): void;
};

export function Meter({ story, onPick }: { story: Story; onPick?(story: Story): void }) {
  const lamp = story.g >= 0.75 ? <span className="lamp" title={`Ranks ${ord(story.rank)} today`} /> : null;
  const inner = (
    <>
      <span className="ticks" aria-hidden="true">
        {Array.from({ length: Math.min(story.outlets, 30) }, (_, i) => <i key={i} />)}
      </span>
      <small>{lamp}{plural(story.outlets, "outlet")}</small>
    </>
  );
  if (story.links.length < 2) return <span className="meter">{inner}</span>;
  return (
    <button
      type="button"
      className="meter"
      aria-haspopup="dialog"
      aria-label={`${plural(story.outlets, "outlet")} ran this${story.g >= 0.75 ? `, ranks ${ord(story.rank)} today` : ""}; choose one`}
      onClick={(e) => { e.stopPropagation(); onPick?.(story); }}
    >
      {inner}
    </button>
  );
}

export default function StoryRow({ story, slotId, generatedAt, lead, more, read, onOpen, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const when = ago(story.published, generatedAt);
  const live = story.url !== "#";
  return (
    <article
      className={`row${lead ? " lead" : ""}${read ? " read" : ""}`}
      id={`st-${story.id}`}
      data-story-id={story.id}
      data-slot-id={slotId ?? undefined}
      data-more={more ? "" : undefined}
    >
      <Meter story={story} onPick={onPick} />
      <div>
        <h3>
          <a
            className="hl"
            href={story.url}
            {...(live ? { target: "_blank", rel: "noopener noreferrer" } : { "aria-disabled": true })}
            onClick={(e) => { if (!live) e.preventDefault(); else onOpen(story); }}
            onAuxClick={(e) => { if (live && e.button === 1) onOpen(story); }}
          >
            {story.title}
          </a>
        </h3>
        <p className="by">{story.source}{when ? `, ${when}` : ""}.</p>
        {lead && story.summary ? (
          <p
            className={`sum${open ? " open" : ""}`}
            title={open ? undefined : "Show the whole summary"}
            {...(open ? {} : { role: "button", tabIndex: 0, "aria-expanded": false })}
            onClick={() => setOpen(true)}
            onKeyDown={(e) => { if (!open && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setOpen(true); } }}
          >
            {story.summary}
          </p>
        ) : null}
      </div>
    </article>
  );
}
