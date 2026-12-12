import { useEffect, useState } from "react";
import type { DayModel } from "@/lib/types";
import { shortDay } from "@/lib/format";
import Skyline from "./Skyline";

type Props = { model: DayModel; sel: string | null; onSelect(slotId: string): void };

/** The skyline in a bar across the top once the landscape scrolls away. */
export default function Strip({ model, sel, onSelect }: Props) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const fig = document.getElementById("fig");
    if (!fig) return;
    const io = new IntersectionObserver(([e]) => setOn(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(fig);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--strip", on ? "56px" : "0px");
  }, [on]);
  return (
    <div className={`strip${on ? " on" : ""}`} id="strip" aria-hidden="true">
      <b>{shortDay(model.date)}</b>
      {on ? <Skyline model={model} sel={sel} labels={false} onSelect={onSelect} /> : <svg />}
      <button type="button" className="ed" tabIndex={-1}
        onClick={() => document.querySelector(".sky")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
        Back to the landscape
      </button>
    </div>
  );
}
