import type { Theme } from "@/lib/state";

const SUN = (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="4.2" fill="currentColor" />
    <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="10" y1="1.8" x2="10" y2="3.6" transform={`rotate(${a} 10 10)`} />)}
    </g>
  </svg>
);
const MOON = (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M14.5 13.6A6.5 6.5 0 0 1 7.4 3.2a7 7 0 1 0 9.4 9.4 6.4 6.4 0 0 1-2.3 1z" fill="currentColor" />
  </svg>
);

export default function ThemeButton({ theme, onToggle }: { theme: Theme; onToggle(): void }) {
  const night = theme === "night";
  return (
    <button type="button" className="ed sun" id="sun" aria-label={night ? "Switch to sunrise" : "Switch to night"} onClick={onToggle}>
      {night ? SUN : MOON}
    </button>
  );
}
