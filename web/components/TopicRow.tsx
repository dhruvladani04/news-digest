import { useEffect, useRef, useState } from "react";
import type { Slot, Story } from "@/lib/types";
import { plural } from "@/lib/text";
import StoryRow from "./StoryRow";

type Props = {
  slot: Extract<Slot, { kind: "topic" }>;
  generatedAt: string;
  read: Set<string>;
  onOpen(story: Story): void;
  onPick?(story: Story): void;
  onToggle?(open: boolean): void;
};

export default function TopicRow({ slot, generatedAt, read, onOpen, onPick, onToggle }: Props) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // "Show in list" asks a topic to open (see jumpTo in DayApp)
  useEffect(() => {
    const el = wrap.current;
    const onOpenAsk = () => setOpen(true);
    el?.addEventListener("topic-open", onOpenAsk);
    return () => el?.removeEventListener("topic-open", onOpenAsk);
  }, []);
  const outlets = slot.stories.reduce((n, s) => n + s.outlets, 0);
  const sources = [...new Set(slot.stories.map((s) => s.source))].join(", ");
  const panel = `tp-${slot.id}`;
  return (
    <div ref={wrap} className="topic" id={`slot-${slot.id}`} data-slot-id={slot.id}>
      <button
        type="button"
        className="topic-toggle"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => { setOpen(!open); onToggle?.(!open); }}
      >
        <span className="stack" aria-hidden="true">{slot.stories.map((s) => <i key={s.id} />)}</span>
        <span>
          <span className="topic-label">{slot.label}</span>
          <span className="topic-sum">
            {plural(slot.stories.length, "story")} from {sources}, {plural(outlets, "outlet")} in all.{" "}
            <span className="open">{open ? "Hide the stories" : "Show the stories"}</span>
          </span>
        </span>
      </button>
      <div id={panel} hidden={!open}>
        {slot.stories.map((s) => (
          <StoryRow key={s.id} story={s} slotId={slot.id} generatedAt={generatedAt} read={read.has(s.url)} onOpen={onOpen} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}
