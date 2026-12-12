"use client";
/* The client root: owns the day shown and everything interactive. */
import { useEffect, useReducer, useRef, useState } from "react";
import type { DayModel, Story } from "@/lib/types";
import { initialState, reducer, type Theme } from "@/lib/state";
import { useRead } from "@/lib/read";
import { track } from "@/lib/track";
import Masthead from "./Masthead";
import Legend from "./Legend";
import Rail from "./Rail";
import StoryList from "./StoryList";
import Footer from "./Footer";
import ThemeButton from "./ThemeButton";
import OutletPicker from "./OutletPicker";
import ShareSheet from "./ShareSheet";

type Props = { initial: DayModel; dates: string[] };

export default function DayApp({ initial, dates }: Props) {
  const [state, dispatch] = useReducer(reducer, initialState(initial, dates));
  const { model, theme } = state;
  const { read, markRead } = useRead();
  const [picking, setPicking] = useState<Story | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);

  // the layout's inline script already applied the saved theme; adopt it
  useEffect(() => {
    if (document.documentElement.dataset.theme === "night") dispatch({ type: "theme", to: "night" });
  }, []);
  const themed = useRef(false);
  useEffect(() => {
    if (!themed.current) { themed.current = true; return; } // first run: the attribute is already right
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("landscape-theme", theme); } catch {}
  }, [theme]);

  const i = state.dates.indexOf(model.date);
  const older = i >= 0 && i < state.dates.length - 1 ? state.dates[i + 1] : null;
  const newer = i > 0 ? state.dates[i - 1] : null;
  const hasTopics = model.sectors.some((s) => s.slots.some((sl) => sl.kind === "topic"));

  const open = (s: Story, from = "row") => {
    markRead(s.url);
    track("story_open", { from, sector: s.sector });
  };
  const pick = (s: Story) => {
    setPicking(s);
    track("picker_open", { outlets: s.outlets });
  };
  const toggleTheme = () => {
    const to: Theme = theme === "night" ? "sunrise" : "night";
    dispatch({ type: "theme", to });
    track("theme_toggle", { to });
  };
  const share = () => {
    setSharing(model.date);
    track("share_open", { latest: i === 0 });
  };

  return (
    <>
      <div className="sky">
        <div className="top">
          <Masthead
            model={model}
            older={older}
            newer={newer}
            after={<>
              <ThemeButton theme={theme} onToggle={toggleTheme} />
              <button type="button" className="ed" id="shareDay" onClick={share}>Share</button>
            </>}
          />
          <div className="fig" id="fig" />
          <Legend topics={hasTopics} />
        </div>
      </div>
      <div className="wrap">
        <Rail model={model} read={read} />
        <StoryList
          model={model}
          read={read}
          onOpen={(s) => open(s)}
          onPick={pick}
          onTopic={(label, isOpen) => isOpen && track("topic_open", { label })}
        />
      </div>
      <Footer model={model} />
      <OutletPicker story={picking} onClose={() => setPicking(null)} onOpen={(s) => open(s, "picker")} />
      <ShareSheet date={sharing} onClose={() => setSharing(null)} />
    </>
  );
}
