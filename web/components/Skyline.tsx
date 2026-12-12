import { useEffect, useRef, useState } from "react";
import type { DayModel } from "@/lib/types";
import { SECTOR_SHORT, SECTOR_TINY } from "@/lib/encoding";
import { hitSlot, skyGeom, skyPad, skylineBars } from "@/lib/skyline";

type Props = { model: DayModel; sel: string | null; labels: boolean; onSelect(slotId: string): void; className?: string };

/** The day drawn flat as SVG; fills its parent and redraws when resized. */
export default function Skyline({ model, sel, labels, onSelect, className }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w: W, h: H } = size;
  const bars = W && H ? skylineBars(model, W, H, labels) : [];
  const { gap, gw } = skyGeom(W);
  const base = H - skyPad(labels).bottom;
  return (
    <svg
      ref={ref}
      className={className}
      viewBox={W && H ? `0 0 ${W} ${H}` : undefined}
      aria-hidden="true"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const id = hitSlot(model, r.width, e.clientX - r.left);
        if (id) onSelect(id);
      }}
    >
      {W && H ? (
        <>
          <line x1="0" y1={base + 0.5} x2={W} y2={base + 0.5} stroke="rgba(255,255,255,.35)" />
          {bars.map((b) => {
            const on = sel === b.slotId;
            return (
              <g key={b.storyId} data-slot={b.slotId}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={b.color}
                  opacity={sel && !on ? 0.4 : 0.6 + 0.4 * b.g}
                  {...(on ? { stroke: "#fff", strokeWidth: 1.5 } : {})} />
                {b.lit > 0.05 ? <rect x={b.x} y={b.y - 3} width={b.w} height={3} fill="#FFE7B0" opacity={b.lit} /> : null}
                {labels && b.peak ? (
                  <text x={b.x + b.w / 2} y={b.y - 8} textAnchor="middle" fill="#FFE1A0" fontSize="14" fontWeight="800">
                    {model.loudest?.outlets}
                  </text>
                ) : null}
              </g>
            );
          })}
          {labels
            ? model.sectors.map((s, si) => (
                <text key={s.id} x={si * (gw + gap) + gw / 2} y={H - 10} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="600">
                  {W < 640 ? SECTOR_TINY[s.id] : SECTOR_SHORT[s.id]}
                </text>
              ))
            : null}
        </>
      ) : null}
    </svg>
  );
}
