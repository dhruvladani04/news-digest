"use client";
import { useEffect, useRef, useState, type Dispatch } from "react";
import type { Action, State } from "@/lib/state";
import type { SceneApi } from "@/lib/scene/scene";
import { moveSelection, type NavKey } from "@/lib/nav";
import Skyline from "./Skyline";

type Props = { state: State; dispatch: Dispatch<Action>; onSelect(id: string | null, via: string): void };

declare global { interface Window { __landscape?: SceneApi } }

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The landscape: the 3D scene where WebGL works, the flat skyline where it does not. */
export default function Figure({ state, dispatch, onSelect }: Props) {
  const sel = state.hovered ?? state.pinned;
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<SceneApi | null>(null);
  const [mode, setMode] = useState<"pending" | "3d" | "flat">("pending");
  // the latest values, for the scene that arrives after an async import
  const live = useRef({ model: state.model, sel, theme: state.theme, onSelect, dispatch });
  useEffect(() => { live.current = { model: state.model, sel, theme: state.theme, onSelect, dispatch }; });

  useEffect(() => {
    let gone = false;
    let made: SceneApi | null = null;
    import("@/lib/scene/scene").then(({ createScene }) => {
      if (gone || !host.current) return;
      made = createScene(host.current, {
        reducedMotion: reduced(),
        onPick: (id) => live.current.onSelect(id, "click"),
        onHover: (id) => live.current.dispatch({ type: "hover", id }),
      });
      if (!made) { setMode("flat"); return; }
      api.current = made;
      made.show(live.current.model);
      made.select(live.current.sel);
      if (process.env.NEXT_PUBLIC_E2E === "1") window.__landscape = made;
      setMode("3d");
    }).catch(() => {
      // the module failed to load, or the scene threw while starting: draw it flat
      if (gone) return;
      made?.dispose();
      made = null;
      api.current = null;
      setMode("flat");
    });
    return () => {
      gone = true;
      made?.dispose();
      api.current = null;
      if (window.__landscape === made) delete window.__landscape;
    };
  }, []);

  useEffect(() => { api.current?.show(state.model); }, [state.model]);
  // the briefing flies to each stop and home at the end (before the selection effect below)
  const stop = state.brief ? state.brief.stops[state.brief.i] : null;
  const flying = useRef<string | null>(null);
  useEffect(() => {
    const a = api.current;
    if (a && stop) a.focus(stop);
    else if (a && flying.current) a.home();
    flying.current = stop;
  }, [stop]);
  useEffect(() => { api.current?.select(sel); }, [sel]);
  // the scene reads its first theme from <html data-theme>; this follows later changes
  useEffect(() => { api.current?.setTheme(state.theme); }, [state.theme]);

  // arrows move between columns, Home/End jump, Enter goes to the story's link, Escape clears
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === "Escape") {
      if (state.brief) return; // the page's Escape stops the briefing (and counts it)
      e.preventDefault(); onSelect(null, "key"); return;
    }
    if (k === "Enter") {
      e.preventDefault();
      // in order of preference (a selector list would return the first in document order)
      const to = ["#probe a.read", "#probe h2 a", "#probe button"].map((q) => document.querySelector<HTMLElement>(q)).find(Boolean);
      to?.focus();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(k)) return;
    e.preventDefault();
    e.stopPropagation(); // the page's ← → change day; here they move between columns
    const to = moveSelection(state.model, state.pinned, k as NavKey);
    if (to && to !== state.pinned) onSelect(to, "key");
  };
  // arriving by keyboard with nothing selected starts at the loudest story
  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || state.pinned || state.brief) return;
    if (e.currentTarget.matches(":focus-visible") && state.model.loudestSlot) onSelect(state.model.loudestSlot, "key");
  };

  return (
    <div ref={host} className="fig" id="fig" tabIndex={0} role="group" aria-roledescription="landscape" onKeyDown={onKeyDown} onFocus={onFocus}
      aria-label="Landscape of the day's stories. Arrow keys move between stories, Enter reads the selected one, Escape steps back.">
      {mode === "flat" ? (
        <>
          <Skyline model={state.model} sel={sel} labels onSelect={(id) => onSelect(id, "click")} />
          <p className="nogl">This browser can&apos;t draw the 3D landscape, so here it is flat.</p>
        </>
      ) : null}
    </div>
  );
}
