"use client";
/* The client root: owns the day shown and everything interactive. */
import { memo, useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { DayModel, Story } from "@/lib/types";
import { initialState, reducer, type Theme } from "@/lib/state";
import { useRead } from "@/lib/read";
import { track } from "@/lib/track";
import { fetchModel, neighbour } from "@/lib/fetch-day";
import { longDay, pageTitle } from "@/lib/format";
import { STOP_MS, briefStops } from "@/lib/brief";
import { SECTOR_SHORT } from "@/lib/encoding";
import BriefControls from "./BriefControls";
import HowItWorks from "./HowItWorks";
import Masthead from "./Masthead";
import Legend from "./Legend";
import Rail from "./Rail";
import StoryListRaw from "./StoryList";
import Footer from "./Footer";
import ThemeButton from "./ThemeButton";
import OutletPicker from "./OutletPicker";
import ShareSheet from "./ShareSheet";
import Figure from "./Figure";
import Probe from "./Probe";
import Strip from "./Strip";

const StoryList = memo(StoryListRaw);
const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const DAY_PATH = /\/(\d{4}-\d{2}-\d{2})\/?$/;
const KEY_GAP = 700; // ms between day changes from the arrow keys


/** Scroll the list to a slot's row (or a story inside a topic) and flash it. */
function jumpTo(slotId: string, storyId?: string) {
  const wrap = document.getElementById(`slot-${slotId}`) ?? document.getElementById(`st-${slotId}`);
  if (!wrap) return;
  wrap.closest("details")?.setAttribute("open", "");
  const topic = wrap.classList.contains("topic");
  if (topic) wrap.dispatchEvent(new Event("topic-open")); // TopicRow opens itself
  const go = () => {
    const el = (topic && storyId && document.getElementById(`st-${storyId}`)) || wrap;
    el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
    el.classList.remove("flash");
    void (el as HTMLElement).offsetWidth;
    el.classList.add("flash");
  };
  if (topic) requestAnimationFrame(go); else go();
}

type Props = { initial: DayModel; dates: string[] };

export default function DayApp({ initial, dates }: Props) {
  const [state, dispatch] = useReducer(reducer, initialState(initial, dates));
  const { model, theme } = state;
  const { read, markRead } = useRead();
  const [picking, setPicking] = useState<Story | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const sel = state.hovered ?? state.pinned;
  const shown = useRef(model.date);
  useEffect(() => { shown.current = model.date; }, [model.date]);
  const ask = useRef(0); // the latest day request; older answers are dropped
  const lastKey = useRef(-Infinity); // when the last day-changing key was pressed (event time)
  const b = state.brief;
  const briefLeft = useRef(STOP_MS); // time left on the current stop
  const briefT0 = useRef(0); // when the current stop's timer started

  // the layout's inline script already applied the saved theme; adopt it
  useEffect(() => {
    if (document.documentElement.dataset.theme === "night") dispatch({ type: "theme", to: "night" });
  }, []);
  const adopted = useRef(false);
  useEffect(() => {
    // until the saved theme is adopted, the attribute set before paint is the truth
    if (!adopted.current) { if (document.documentElement.dataset.theme === theme) adopted.current = true; else return; }
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("landscape-theme", theme); } catch {}
  }, [theme]);

  const i = state.dates.indexOf(model.date);
  const older = i >= 0 && i < state.dates.length - 1 ? state.dates[i + 1] : null;
  const newer = i > 0 ? state.dates[i - 1] : null;
  const hasTopics = model.sectors.some((s) => s.slots.some((sl) => sl.kind === "topic"));

  const open = useCallback((s: Story, from = "card") => {
    markRead(s.url);
    track("story_open", { from, sector: s.sector });
  }, [markRead]);
  const openRow = useCallback((s: Story) => open(s), [open]);
  const pick = useCallback((s: Story) => {
    setPicking(s);
    track("picker_open", { outlets: s.outlets, sector: s.sector });
  }, []);
  const onMore = useCallback((sector: string) => track("more_open", { sector }), []);
  // arrived from a shared link: count it once, then drop the marker from the address
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("from") !== "share") return;
    track("share_arrival", { latest: state.dates[0] === initial.date });
    url.searchParams.delete("from");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival
  const onTopic = useCallback((label: string, isOpen: boolean) => { if (isOpen) track("topic_open", { label }); }, []);
  const select = useCallback((id: string | null, via: string) => {
    dispatch({ type: "select", id, via });
    if (id) track("landscape_select", { via });
  }, []);
  const toggleTheme = () => {
    const to: Theme = theme === "night" ? "sunrise" : "night";
    dispatch({ type: "theme", to });
    track("theme_toggle", { to });
  };
  const share = () => {
    setSharing(model.date);
    track("share_open", { latest: i === 0 });
  };

  /** Show another day in place. `push` adds a history entry; popstate passes false. */
  const goDay = useCallback(async (date: string, via: string, push = true) => {
    if (date === shown.current && push) return;
    const n = ++ask.current;
    dispatch({ type: "loading", date });
    try {
      const m = await fetchModel(date);
      if (n !== ask.current) return;
      dispatch({ type: "day", model: m });
      document.title = pageTitle(date);
      if (push) history.pushState({ date }, "", `${BASE}/${date}/`);
      track("day_change", { via });
    } catch {
      if (n !== ask.current) return;
      if (!push) { location.reload(); return; } // the address already moved: load its static page
      dispatch({ type: "error", message: `Couldn't load ${longDay(date)}` });
    }
  }, []);
  const onDay = useCallback((date: string, e: React.MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab etc.
    e.preventDefault();
    goDay(date, "button");
  }, [goDay]);
  // Back and Forward
  useEffect(() => {
    const onPop = () => {
      const date = location.pathname.match(DAY_PATH)?.[1] ?? state.dates[0];
      if (!date) return;
      if (date === shown.current) { ask.current++; dispatch({ type: "idle" }); return; } // drop a load still on its way
      goDay(date, "history", false);
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, [goDay, state.dates]);
  /* the briefing: the five biggest stories, eight seconds each */
  const startBrief = () => {
    if (b) { stopBrief(); return; }
    const stops = briefStops(model);
    if (!stops.length) return;
    briefLeft.current = STOP_MS;
    dispatch({ type: "brief", op: "start", stops });
    track("briefing_start");
    document.querySelector(".sky")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth" });
  };
  // the probe's briefing buttons vanish when it ends; keep keyboard focus on the page
  const focusPlay = () => {
    if (document.activeElement?.closest("#probe")) document.getElementById("play")?.focus(); // #play is always there
  };
  const stopBrief = () => {
    if (!b) return;
    focusPlay();
    track("briefing_stop", { at: b.i + 1 });
    dispatch({ type: "brief", op: "stop" });
  };
  const nextStop = () => {
    if (!b) return;
    if (b.i + 1 >= b.stops.length) { track("briefing_complete"); focusPlay(); }
    briefLeft.current = STOP_MS;
    dispatch({ type: "brief", op: "next" });
  };
  const pauseBrief = () => {
    if (!b) return;
    if (b.paused) { dispatch({ type: "brief", op: "resume" }); return; }
    briefLeft.current = Math.max(300, briefLeft.current - (Date.now() - briefT0.current));
    dispatch({ type: "brief", op: "pause" });
  };
  const advance = useRef(nextStop);
  useEffect(() => { advance.current = nextStop; });
  const briefOn = !!b, briefAt = b?.i ?? -1, briefHeld = b?.paused ?? false;
  useEffect(() => {
    if (!briefOn || briefHeld) return;
    briefT0.current = Date.now();
    const id = setTimeout(() => advance.current(), briefLeft.current);
    return () => clearTimeout(id);
  }, [briefOn, briefAt, briefHeld]);
  const stopSlot = b ? b.stops[b.i] : null;
  const stopSector = stopSlot ? model.sectors.find((s) => s.slots.some((sl) => sl.id === stopSlot))?.id : undefined;

  // page keys: ← older, → newer, T theme, J/K through the story rows. Not in text
  // fields or while a dialog is open; the landscape handles its own arrows.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (document.querySelector("dialog[open]") || t.closest?.("input, textarea, select, [contenteditable]")) return;
      const k = e.key;
      if (k === "t" || k === "T") { toggleTheme(); return; }
      if (k === "p" || k === "P") { startBrief(); return; }
      if (k === "Escape" && b) { e.preventDefault(); stopBrief(); return; }
      if (k === "j" || k === "k") {
        const rows = [...document.querySelectorAll<HTMLElement>("#list .row h3 a, #list .topic-toggle")].filter((x) => x.offsetParent);
        const at = rows.indexOf(document.activeElement as HTMLElement);
        const n = rows[at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + (k === "j" ? 1 : -1)))];
        if (n) { e.preventDefault(); n.focus({ preventScroll: true }); n.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" }); }
        return;
      }
      if ((k !== "ArrowLeft" && k !== "ArrowRight") || e.shiftKey || t.closest?.("#fig")) return;
      e.preventDefault();
      const now = e.timeStamp; // when it was pressed, not when a busy page got to it
      if (now - lastKey.current < KEY_GAP) return;
      const to = neighbour(state.dates, shown.current, k === "ArrowLeft" ? 1 : -1);
      if (!to) return;
      lastKey.current = now;
      goDay(to, "key");
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  // hovering a row lights its column; clicking a row (not a link or button) selects it
  const slotOf = (t: EventTarget) => (t as Element).closest?.("[data-slot-id]")?.getAttribute("data-slot-id") ?? null;
  const listEvents = {
    onMouseOver: (e: React.MouseEvent) => dispatch({ type: "hover", id: slotOf(e.target) }),
    onMouseLeave: () => dispatch({ type: "hover", id: null }),
    onClick: (e: React.MouseEvent) => {
      if ((e.target as Element).closest("a, button, summary, [role=button]")) return;
      const id = slotOf(e.target);
      if (id) select(id, "row");
    },
  };

  return (
    <>
      {sel ? (
        <style>{`.row[data-slot-id="${sel}"],.topic[data-slot-id="${sel}"]>.topic-toggle{background:color-mix(in srgb,var(--sec) 12%,transparent)}`}</style>
      ) : null}
      <Strip model={model} sel={sel} onSelect={(id) => { select(id, "strip"); jumpTo(id); }} />
      <div className="sky">
        <div className="top">
          <Masthead
            model={model}
            older={older}
            newer={newer}
            onDay={onDay}
            status={state.error ? <p className="err" role="alert">{state.error}</p> : null}
            after={<>
              <ThemeButton theme={theme} onToggle={toggleTheme} />
              <button type="button" className="ed" id="shareDay" onClick={share}>Share</button>
              <a className="ed howb" href="#how" onClick={() => track("how_open")}>How it works</a>
            </>}
          >
            <button type="button" className="ed play" id="play" onClick={startBrief}>
              {b ? (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2.5" y="2.5" width="9" height="9" rx="1.5" fill="currentColor" /></svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z" fill="currentColor" /></svg>
              )}
              <span>{b ? "Stop the briefing" : "Play the briefing"}</span>
            </button>
          </Masthead>
          <Figure state={state} dispatch={dispatch} onSelect={select} />
          <Legend topics={hasTopics} />
          <Probe model={model} slotId={sel} onOpen={(s) => open(s, "probe")} onPick={pick} onJump={jumpTo}
            paused={b?.paused}
            head={b && stopSector ? `Briefing, story ${b.i + 1} of ${b.stops.length}, ${SECTOR_SHORT[stopSector]}` : undefined}
            actions={b ? <BriefControls last={b.i + 1 >= b.stops.length} paused={b.paused} onPause={pauseBrief} onNext={nextStop} onStop={stopBrief} /> : undefined}>
            {b ? (
              <div className="prog" aria-hidden="true">
                {b.stops.map((id, k) => <i key={id} className={k < b.i ? "done" : k === b.i ? "now" : ""} />)}
              </div>
            ) : null}
          </Probe>
        </div>
      </div>
      <div className="wrap">
        <Rail model={model} read={read} />
        <div {...listEvents}>
          <StoryList key={model.date} model={model} read={read} onOpen={openRow} onPick={pick} onTopic={onTopic} onMore={onMore} />
        </div>
      </div>
      <HowItWorks model={model} />
      <Footer model={model} />
      <OutletPicker story={picking} onClose={() => setPicking(null)} onOpen={(s) => { open(s, "picker"); setPicking(null); }} />
      <ShareSheet date={sharing} onClose={() => setSharing(null)} />
    </>
  );
}
