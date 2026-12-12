import type { DayModel, Story } from "@/lib/types";
import { SECTOR_SHORT } from "@/lib/encoding";
import { allStories } from "@/lib/model";
import { ord, plural } from "@/lib/text";

type Props = {
  model: DayModel;
  slotId: string | null; // the hovered or pinned slot; null shows the loudest story
  onOpen(story: Story): void;
  onPick(story: Story): void;
  onJump(slotId: string, storyId?: string): void;
  children?: React.ReactNode; // briefing progress and controls (Task 11)
  head?: string; // overrides the kicker (the briefing)
  actions?: React.ReactNode; // replaces the secondary actions (the briefing); Read stays
  paused?: boolean; // the briefing is paused: its progress bar holds
};

/** The panel that describes the selected column. */
export default function Probe({ model, slotId, onOpen, onPick, onJump, children, head, actions, paused }: Props) {
  const held = paused ? " paused" : "";
  const slot = slotId ? model.sectors.flatMap((s) => s.slots).find((s) => s.id === slotId) ?? null : null;
  if (slot?.kind === "topic") {
    return (
      <aside className={`probe s-${slot.sector}${held}`} id="probe" aria-live="polite">
        {children}
        <p className="pk"><i />{head ?? `Topic in ${SECTOR_SHORT[slot.sector]}`}</p>
        <h2>{slot.label}</h2>
        <p className="why">{plural(slot.stories.length, "story")} grouped into one row so the top 10 has room for other news.</p>
        <div className="acts">
          {actions ?? <button type="button" className="btn go" onClick={() => onJump(slot.id)}>Show in list</button>}
        </div>
      </aside>
    );
  }
  const story = slot?.kind === "story" ? slot.story : model.loudest;
  if (!story) {
    return (
      <aside className="probe" id="probe" aria-live="polite">
        <p className="pk">Nothing to show</p>
        <h2>No stories were published for this day.</h2>
      </aside>
    );
  }
  const others = story.outlets - 1;
  const total = allStories(model).length;
  const live = story.url !== "#";
  const link = live ? { href: story.url, target: "_blank", rel: "noopener noreferrer" } : { href: "#", "aria-disabled": true };
  const target = slot?.id ?? model.loudestSlot ?? story.id;
  return (
    <aside className={`probe s-${story.sector}${held}`} id="probe" aria-live="polite">
      {children}
      <p className="pk"><i />{head ?? `${slot ? "" : "Loudest today in "}${SECTOR_SHORT[story.sector]}`}</p>
      <h2><a {...link} onClick={(e) => (live ? onOpen(story) : e.preventDefault())}>{story.title}</a></h2>
      <p className="why">
        {story.source}{others ? ` and ${plural(others, "other outlet")}` : " only"}. Ranks {ord(story.rank)} of {total} on the digest&apos;s score.
      </p>
      <div className="acts">
        {live ? <a className="btn go read" {...link} onClick={() => onOpen(story)}>Read at {story.source}</a> : null}
        {actions ?? (
          <>
            {story.links.length > 1 ? <button type="button" className="btn" onClick={() => onPick(story)}>Choose outlet</button> : null}
            <button type="button" className="btn" onClick={() => onJump(target, story.id)}>Show in list</button>
          </>
        )}
      </div>
    </aside>
  );
}
