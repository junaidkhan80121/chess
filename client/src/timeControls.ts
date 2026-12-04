export const TIME_CONTROLS = [
  { min: 1, label: "1 min", blurb: "Bullet" },
  { min: 2, label: "2 min", blurb: "Bullet" },
  { min: 5, label: "5 min", blurb: "Blitz" },
  { min: 10, label: "10 min", blurb: "Rapid" },
  { min: 30, label: "30 min", blurb: "Rapid" },
  { min: 60, label: "1 hour", blurb: "Classical" },
] as const;

export const INCREMENT_OPTIONS = [
  { sec: 0, label: "0", blurb: "No inc" },
  { sec: 1, label: "+1", blurb: "Fischer" },
  { sec: 2, label: "+2", blurb: "Fischer" },
  { sec: 3, label: "+3", blurb: "Fischer" },
  { sec: 5, label: "+5", blurb: "Fischer" },
  { sec: 10, label: "+10", blurb: "Fischer" },
] as const;

export const AI_DIFFICULTIES = [
  { id: "easy", label: "Easy", blurb: "Casual" },
  { id: "medium", label: "Medium", blurb: "Solid" },
  { id: "hard", label: "Hard", blurb: "Sharp" },
] as const;

export type TimeControlMin = (typeof TIME_CONTROLS)[number]["min"];
export type IncrementSec = (typeof INCREMENT_OPTIONS)[number]["sec"];
export type AiDifficulty = (typeof AI_DIFFICULTIES)[number]["id"];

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

export function timeControlLabel(min: number, incrementSec = 0): string {
  const found = TIME_CONTROLS.find((t) => t.min === min);
  const base = found?.label ?? `${min} min`;
  if (!incrementSec) return base;
  const short = found ? found.label.replace(" min", "").replace(" hour", "h") : String(min);
  // e.g. "10+5" or "1h+10"
  if (found?.min === 60) return `1h+${incrementSec}`;
  return `${short}+${incrementSec}`;
}
