/* Everything the page can be doing, in one reducer. Selection is by slot id. */
import type { DayModel } from "./types";

export type Theme = "sunrise" | "night";
export type BriefState = { stops: string[]; i: number; paused: boolean };

export type State = {
  model: DayModel;
  dates: string[]; // newest first
  pinned: string | null; // slot id
  hovered: string | null; // slot id
  theme: Theme;
  brief: BriefState | null;
  loading: string | null; // date being fetched
  error: string | null;
};

export type Action =
  | { type: "select"; id: string | null; via: string }
  | { type: "hover"; id: string | null }
  | { type: "theme"; to?: Theme }
  | { type: "day"; model: DayModel }
  | { type: "loading"; date: string }
  | { type: "idle" } // a pending day load was abandoned
  | { type: "error"; message: string }
  | { type: "brief"; op: "start" | "next" | "pause" | "resume" | "stop"; stops?: string[] };

export const initialState = (model: DayModel, dates: string[], theme: Theme = "sunrise"): State => ({
  model, dates, pinned: null, hovered: null, theme, brief: null, loading: null, error: null,
});

function brief(s: State, a: Extract<Action, { type: "brief" }>): State {
  const b = s.brief;
  switch (a.op) {
    case "start":
      return a.stops?.length ? { ...s, brief: { stops: a.stops, i: 0, paused: false }, pinned: a.stops[0], hovered: null } : s;
    case "next":
      if (!b) return s;
      return b.i + 1 >= b.stops.length
        ? { ...s, brief: null, pinned: null }
        : { ...s, brief: { ...b, i: b.i + 1, paused: false }, pinned: b.stops[b.i + 1] };
    case "pause":
      return b ? { ...s, brief: { ...b, paused: true } } : s;
    case "resume":
      return b ? { ...s, brief: { ...b, paused: false } } : s;
    case "stop":
      return { ...s, brief: null, pinned: null };
  }
}

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "select": // the reader taking over ends the briefing
      return { ...s, pinned: a.id, hovered: null, brief: null };
    case "hover": // the briefing holds the probe while it plays
      return s.brief || s.hovered === a.id ? s : { ...s, hovered: a.id };
    case "theme":
      return { ...s, theme: a.to ?? (s.theme === "night" ? "sunrise" : "night") };
    case "day":
      return { ...s, model: a.model, pinned: null, hovered: null, brief: null, loading: null, error: null };
    case "loading":
      return { ...s, loading: a.date, error: null };
    case "idle":
      return s.loading ? { ...s, loading: null } : s;
    case "error":
      return { ...s, loading: null, error: a.message };
    case "brief":
      return brief(s, a);
  }
}
