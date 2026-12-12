"use client";
/* The client root: owns the day shown and everything interactive. */
import type { DayModel, Story } from "@/lib/types";
import { useRead } from "@/lib/read";
import Masthead from "./Masthead";
import Legend from "./Legend";
import Rail from "./Rail";
import StoryList from "./StoryList";
import Footer from "./Footer";

type Props = { initial: DayModel; dates: string[] };

export default function DayApp({ initial, dates }: Props) {
  const model = initial;
  const { read, markRead } = useRead();
  const i = dates.indexOf(model.date);
  const older = i >= 0 && i < dates.length - 1 ? dates[i + 1] : null;
  const newer = i > 0 ? dates[i - 1] : null;
  const hasTopics = model.sectors.some((s) => s.slots.some((sl) => sl.kind === "topic"));
  const open = (s: Story) => markRead(s.url);

  return (
    <>
      <div className="sky">
        <div className="top">
          <Masthead model={model} older={older} newer={newer} />
          <div className="fig" id="fig" />
          <Legend topics={hasTopics} />
        </div>
      </div>
      <div className="wrap">
        <Rail model={model} read={read} />
        <StoryList model={model} read={read} onOpen={open} />
      </div>
      <Footer model={model} />
    </>
  );
}
