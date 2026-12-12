import type { DayModel, Story } from "@/lib/types";
import { slotStories } from "@/lib/model";
import StoryRow from "./StoryRow";
import TopicRow from "./TopicRow";

type Props = {
  model: DayModel;
  read: Set<string>;
  onOpen(story: Story): void;
  onPick?(story: Story): void;
  onTopic?(label: string, open: boolean): void;
  onMore?(sector: string): void;
};

export default function StoryList({ model, read, onOpen, onPick, onTopic, onMore }: Props) {
  const g = model.generatedAt;
  return (
    <main id="list">
      {model.sectors.map((s) => (
        <section key={s.id} className={`sec s-${s.id}`} id={`sec-${s.id}`} aria-labelledby={`h-${s.id}`}>
          <div className="sh">
            <h2 id={`h-${s.id}`}>{s.name}</h2>
            <p>{s.blurb}. {s.count} found, {s.slots.length ? `top ${s.slots.flatMap(slotStories).length} shown` : "none made the cut today"}.</p>
          </div>
          {s.slots.length === 0 ? <p className="empty">No {s.name} stories in this digest.</p> : null}
          {s.slots.map((sl, i) =>
            sl.kind === "topic" ? (
              <TopicRow key={sl.id} slot={sl} generatedAt={g} read={read} onOpen={onOpen} onPick={onPick}
                onToggle={(open) => onTopic?.(sl.label, open)} />
            ) : (
              <StoryRow key={sl.id} story={sl.story} slotId={sl.id} generatedAt={g} lead={i < 3} read={read.has(sl.story.url)}
                onOpen={onOpen} onPick={onPick} />
            ),
          )}
          {s.more.length ? (
            <details className="more" onToggle={(e) => { if (e.currentTarget.open) onMore?.(s.id); }}>
              <summary>{s.more.length} more from {s.name}</summary>
              {s.more.map((x) => (
                <StoryRow key={x.id} story={x} slotId={null} generatedAt={g} more read={read.has(x.url)} onOpen={onOpen} onPick={onPick} />
              ))}
            </details>
          ) : null}
        </section>
      ))}
    </main>
  );
}
