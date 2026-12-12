import { useEffect, useRef } from "react";
import type { DayModel } from "@/lib/types";
import { SECTOR_SHORT } from "@/lib/encoding";
import { slotStories } from "@/lib/model";
import { track } from "@/lib/track";

type Props = { model: DayModel; read: Set<string>; children?: React.ReactNode };

export default function Rail({ model, read, children }: Props) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const obs = new IntersectionObserver(
      (es) => es.forEach((en) => {
        if (!en.isIntersecting) return;
        nav.current?.querySelectorAll<HTMLAnchorElement>("a[data-sec]").forEach((a) =>
          a.classList.toggle("on", `sec-${a.dataset.sec}` === en.target.id));
      }),
      { rootMargin: "-30% 0px -60% 0px" },
    );
    document.querySelectorAll(".sec").forEach((s) => obs.observe(s));
    return () => obs.disconnect();
  }, [model]);
  return (
    <nav className="rail" ref={nav} aria-label="Sectors">
      {model.sectors.map((s) => {
        const stories = s.slots.flatMap(slotStories);
        const unread = stories.filter((x) => !read.has(x.url)).length;
        return (
          <a key={s.id} className={`s-${s.id}`} href={`#sec-${s.id}`} data-sec={s.id} onClick={() => track("sector_jump", { via: "rail", sector: s.id })}>
            <i />{SECTOR_SHORT[s.id]}<span>{stories.length === 0 ? "none" : unread ? `${unread} new` : "all read"}</span>
          </a>
        );
      })}
      {children}
    </nav>
  );
}
