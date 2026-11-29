import { useEffect, useMemo, type CSSProperties } from "react";
import { ChessPiece } from "./pieces";
import type { CaptureEvent, Color } from "./types";
import "./CaptureAnimation.css";

interface Props {
  event: CaptureEvent | null;
  onDone: () => void;
}

const PIECE_MAP = {
  k: "k",
  q: "q",
  r: "r",
  b: "b",
  n: "n",
  p: "p",
} as const;

function Sparks({ count = 18 }: { count?: number }) {
  const sparks = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        angle: (360 / count) * i + Math.random() * 20,
        dist: 60 + Math.random() * 90,
        delay: Math.random() * 0.15,
        size: 3 + Math.random() * 5,
      })),
    [count]
  );

  return (
    <div className="sparks" aria-hidden>
      {sparks.map((s) => (
        <span
          key={s.id}
          className="spark"
          style={
            {
              "--angle": `${s.angle}deg`,
              "--dist": `${s.dist}px`,
              "--delay": `${s.delay}s`,
              "--size": `${s.size}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Dust({ count = 12 }: { count?: number }) {
  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        x: -40 + Math.random() * 80,
        delay: 0.2 + Math.random() * 0.3,
        scale: 0.5 + Math.random() * 1,
      })),
    [count]
  );

  return (
    <div className="dust" aria-hidden>
      {particles.map((p) => (
        <span
          key={p.id}
          className="dust-puff"
          style={
            {
              "--x": `${p.x}px`,
              "--delay": `${p.delay}s`,
              "--scale": p.scale,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Sword({ side, color }: { side: "left" | "right"; color: Color }) {
  const blade = color === "w" ? "#e8e0d0" : "#a89880";
  const hilt = color === "w" ? "#c9a227" : "#6b5344";
  return (
    <svg
      className={`sword sword-${side}`}
      viewBox="0 0 40 120"
      aria-hidden
    >
      <defs>
        <linearGradient id={`blade-${side}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={blade} stopOpacity="0.7" />
          <stop offset="50%" stopColor="#fff8e8" />
          <stop offset="100%" stopColor={blade} stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <path
        d="M18 8 L22 8 L24 70 L16 70 Z"
        fill={`url(#blade-${side})`}
        stroke="#2a2118"
        strokeWidth="0.8"
      />
      <path d="M20 8 L20 4 L22 8 Z" fill="#fff8e8" />
      <rect x="12" y="70" width="16" height="5" rx="1" fill={hilt} stroke="#2a2118" strokeWidth="0.8" />
      <rect x="17" y="75" width="6" height="28" rx="1.5" fill="#3d2e22" stroke="#2a2118" strokeWidth="0.8" />
      <circle cx="20" cy="106" r="5" fill={hilt} stroke="#2a2118" strokeWidth="0.8" />
    </svg>
  );
}

const PIECE_NAMES = {
  k: "King",
  q: "Queen",
  r: "Rook",
  b: "Bishop",
  n: "Knight",
  p: "Pawn",
} as const;

const DURATION_MS = 2150;

export function CaptureAnimation({ event, onDone }: Props) {
  useEffect(() => {
    if (!event) return;
    const t = window.setTimeout(onDone, DURATION_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [event, onDone]);

  if (!event) return null;

  const attackerType = PIECE_MAP[event.attacker as keyof typeof PIECE_MAP] || "p";
  const victimType = PIECE_MAP[event.victim as keyof typeof PIECE_MAP] || "p";

  return (
    <div
      key={event.id}
      className="capture-overlay"
      role="dialog"
      aria-label="Capture animation"
      onClick={onDone}
    >
      <div className="capture-vignette" />
      <div className="capture-impact-flash" />
      <div className="capture-stage">
        <p className="capture-banner">CAPTURED</p>
        <p className="capture-san">{event.san}</p>

        <div className="combat-arena">
          <div className="combatant attacker">
            <div className="piece-glow attacker-glow" />
            <ChessPiece type={attackerType} color={event.attackerColor} className="combat-piece" />
            <Sword side="left" color={event.attackerColor} />
          </div>

          <div className="clash-center">
            <div className="clash-burst" />
            <span className="shockwave" />
            <span className="shockwave shockwave-late" />
            <Sparks />
            <Dust />
            <span className="clash-flash" />
          </div>

          <div className="combatant victim">
            <div className="piece-glow victim-glow" />
            <div className="victim-body">
              <div className="victim-half victim-top">
                <ChessPiece type={victimType} color={event.victimColor} className="combat-piece" />
              </div>
              <div className="victim-half victim-bottom">
                <ChessPiece type={victimType} color={event.victimColor} className="combat-piece" />
              </div>
              <span className="slash-streak" />
            </div>
            <Sword side="right" color={event.victimColor} />
          </div>
        </div>

        <p className="capture-sub">
          {PIECE_NAMES[attackerType]} strikes down the {PIECE_NAMES[victimType]}
        </p>
        <p className="capture-skip">Click to skip</p>
      </div>
    </div>
  );
}
