type SoundKind = "move" | "capture" | "check" | "castle" | "gameEnd" | "lowTime" | "chat";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem("blade-chess-mute") === "1";
const VOLUME_KEY = "blade-chess-volume";

function clampVolume(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function loadVolume(): number {
  try {
    const saved = localStorage.getItem(VOLUME_KEY);
    if (saved === null || saved.trim() === "") return 100;
    const value = Number(saved);
    return Number.isFinite(value) ? clampVolume(value) : 100;
  } catch {
    return 100;
  }
}

let volume = loadVolume();

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = volume / 100;
    master.connect(ctx.destination);
  }
  return ctx;
}

export function getVolume(): number {
  return volume;
}

export function setVolume(next: number) {
  if (!Number.isFinite(next)) return;
  volume = clampVolume(next);
  if (master) master.gain.value = volume / 100;
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    /* Keep the volume for this session if storage is unavailable. */
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean) {
  muted = next;
  localStorage.setItem("blade-chess-mute", next ? "1" : "0");
  if (!next) void getCtx()?.resume();
}

export function toggleMute(): boolean {
  setMuted(!muted);
  return muted;
}

function tone(
  frequency: number,
  duration: number,
  type: OscillatorType,
  gain = 0.08,
  when = 0
) {
  const audio = getCtx();
  if (!audio || muted || volume === 0) return;
  const t0 = audio.currentTime + when;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g);
  g.connect(master ?? audio.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playSound(kind: SoundKind) {
  if (muted || volume === 0) return;
  void getCtx()?.resume();

  switch (kind) {
    case "move":
      tone(420, 0.07, "triangle", 0.06);
      tone(560, 0.05, "sine", 0.04, 0.03);
      break;
    case "capture":
      tone(180, 0.09, "square", 0.07);
      tone(90, 0.14, "sawtooth", 0.05, 0.02);
      tone(320, 0.06, "triangle", 0.04, 0.08);
      break;
    case "check":
      tone(660, 0.08, "square", 0.06);
      tone(880, 0.1, "triangle", 0.05, 0.07);
      tone(1100, 0.12, "sine", 0.04, 0.14);
      break;
    case "castle":
      tone(300, 0.06, "triangle", 0.05);
      tone(380, 0.06, "triangle", 0.05, 0.05);
      tone(460, 0.08, "sine", 0.04, 0.1);
      break;
    case "gameEnd":
      tone(520, 0.12, "sine", 0.07);
      tone(390, 0.14, "triangle", 0.06, 0.1);
      tone(260, 0.22, "sine", 0.05, 0.22);
      break;
    case "lowTime":
      tone(880, 0.05, "square", 0.045);
      break;
    case "chat":
      tone(640, 0.045, "sine", 0.035);
      tone(820, 0.04, "triangle", 0.025, 0.03);
      break;
  }
}

export function soundForMove(opts: {
  captured?: string;
  flags?: string;
  inCheck?: boolean;
  gameEnded?: boolean;
}) {
  if (opts.gameEnded) {
    playSound("gameEnd");
    return;
  }
  if (opts.inCheck) {
    playSound("check");
    return;
  }
  if (opts.flags?.includes("k") || opts.flags?.includes("q")) {
    playSound("castle");
    return;
  }
  if (opts.captured) {
    playSound("capture");
    return;
  }
  playSound("move");
}
