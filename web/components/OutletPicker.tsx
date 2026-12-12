import type { Story } from "@/lib/types";
import { plural } from "@/lib/text";
import Dialog from "./Dialog";

type Props = { story: Story | null; onClose(): void; onOpen(story: Story, url: string): void };

export default function OutletPicker({ story, onClose, onOpen }: Props) {
  return (
    <Dialog open={!!story} onClose={onClose} labelledBy="pt" className={story ? `s-${story.sector}` : undefined}>
      {story ? (
        <div className="pb">
          <div className="ph">
            <p>{plural(story.outlets, "outlet")} ran this story</p>
            <button type="button" className="btn" onClick={onClose}>Close</button>
          </div>
          <h3 id="pt">{story.title}</h3>
          <ul className="pl">
            {story.links.map((l) => (
              <li key={l.url + l.source}>
                {l.url === "#" ? (
                  <span><b>{l.source}</b><em>No usable link was kept</em></span>
                ) : (
                  <a href={l.url} target="_blank" rel="noopener noreferrer" onClick={() => onOpen(story, l.url)}
                    onAuxClick={(e) => { if (e.button === 1) onOpen(story, l.url); }}>
                    <b>{l.source}</b>
                    {l.title && l.title !== story.title ? <em>{l.title}</em> : null}
                  </a>
                )}
              </li>
            ))}
            {story.unlinked.map((n) => (
              <li key={`u-${n}`}><span><b>{n}</b><em>Counted, but no link was kept</em></span></li>
            ))}
          </ul>
        </div>
      ) : null}
    </Dialog>
  );
}
