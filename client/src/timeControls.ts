export const TIME_CONTROLS = [
  { min: 1, label: "1 min", blurb: "Bullet" },
  { min: 2, label: "2 min", blurb: "Bullet" },
  { min: 5, label: "5 min", blurb: "Blitz" },
  { min: 10, label: "10 min", blurb: "Rapid" },
  { min: 30, label: "30 min", blurb: "Rapid" },
  { min: 60, label: "1 hour", blurb: "Classical" },
] as const;

export type TimeControlMin = (typeof TIME_CONTROLS)[number]["min"];

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function timeControlLabel(min: number): string {
  const found = TIME_CONTROLS.find((t) => t.min === min);
  return found?.label ?? `${min} min`;
}
