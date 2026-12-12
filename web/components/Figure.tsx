import type { Dispatch } from "react";
import type { Action, State } from "@/lib/state";
import Skyline from "./Skyline";

type Props = { state: State; dispatch: Dispatch<Action> };

/** The landscape. Drawn flat until the 3D scene lands (Task 8), and flat
    wherever WebGL is missing. */
export default function Figure({ state, dispatch }: Props) {
  const sel = state.hovered ?? state.pinned;
  return (
    <div className="fig" id="fig" tabIndex={0} role="group" aria-roledescription="landscape"
      aria-label="Landscape of the day's stories. Arrow keys move between stories, Enter reads the selected one, Escape steps back.">
      <Skyline model={state.model} sel={sel} labels onSelect={(id) => dispatch({ type: "select", id, via: "click" })} />
      <p className="nogl">This browser can&apos;t draw the 3D landscape, so here it is flat.</p>
    </div>
  );
}
