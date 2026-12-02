import type { Color } from "./types";

export type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

interface PieceProps {
  type: PieceType;
  color: Color;
  className?: string;
}

/** Carved ivory / ebony set with depth, rim light, and soft base shadow. */
export function ChessPiece({ type, color, className }: PieceProps) {
  const id = `${color}-${type}`;
  const isWhite = color === "w";

  const body = isWhite ? `url(#body-w-${id})` : `url(#body-b-${id})`;
  const edge = isWhite ? "#5c4a32" : "#0a0806";
  const shine = isWhite ? "#fff8ec" : "#4a4038";
  const metal = isWhite ? "#c9a227" : "#8a7355";

  return (
    <svg viewBox="0 0 64 80" className={className} aria-hidden>
      <defs>
        <linearGradient id={`body-w-${id}`} x1="18%" y1="0%" x2="82%" y2="100%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="35%" stopColor="#f0e2c8" />
          <stop offset="70%" stopColor="#d9c4a0" />
          <stop offset="100%" stopColor="#b89a70" />
        </linearGradient>
        <linearGradient id={`body-b-${id}`} x1="18%" y1="0%" x2="82%" y2="100%">
          <stop offset="0%" stopColor="#4a4038" />
          <stop offset="40%" stopColor="#2a221c" />
          <stop offset="75%" stopColor="#16120e" />
          <stop offset="100%" stopColor="#0a0806" />
        </linearGradient>
        <linearGradient id={`rim-${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={shine} stopOpacity="0.55" />
          <stop offset="45%" stopColor={shine} stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
        <radialGradient id={`base-${id}`} cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor={isWhite ? "#e8d8b8" : "#3a322c"} />
          <stop offset="100%" stopColor={isWhite ? "#a88858" : "#0c0a08"} />
        </radialGradient>
        <filter id={`soft-${id}`} x="-30%" y="-20%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#000" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Ground contact shadow */}
      <ellipse cx="32" cy="74" rx="18" ry="4.5" fill="#000" opacity="0.28" />

      <g filter={`url(#soft-${id})`} stroke={edge} strokeWidth="1.1" strokeLinejoin="round">
        {type === "p" && (
          <>
            <ellipse cx="32" cy="68" rx="16" ry="5" fill={`url(#base-${id})`} />
            <path d="M18 66c2-8 6-14 10-18 1-6 2-12 4-14 2 2 3 8 4 14 4 4 8 10 10 18z" fill={body} />
            <circle cx="32" cy="28" r="9" fill={body} />
            <path d="M24 26c2-6 14-6 16 0" fill="none" stroke={`url(#rim-${id})`} strokeWidth="2" />
          </>
        )}

        {type === "r" && (
          <>
            <ellipse cx="32" cy="68" rx="17" ry="5" fill={`url(#base-${id})`} />
            <path d="M16 64h32l-3-8H19z" fill={body} />
            <path d="M20 56h24v-22H20z" fill={body} />
            <path d="M18 34h28v-4H18z" fill={body} />
            <path d="M17 30V18h6v4h5V18h8v4h5V18h6v12z" fill={body} />
            <path d="M22 42h20M22 50h20" fill="none" stroke={shine} strokeOpacity="0.35" strokeWidth="1.2" />
          </>
        )}

        {type === "n" && (
          <>
            <ellipse cx="32" cy="68" rx="17" ry="5" fill={`url(#base-${id})`} />
            <path d="M18 64c4-4 8-6 12-6 8 0 16 4 18 8H18z" fill={body} />
            <path
              d="M22 58c-1-10 4-16 8-22 2-4 3-8 2-12 4 1 8 5 10 10 3 6 4 12 6 18 1 4-2 8-6 8-4 0-8-2-12-2-4 0-7 1-8 0z"
              fill={body}
            />
            <path
              d="M28 28c-2-2-4-6-3-10 3 0 6 2 8 5 3 4 5 2 6 5-3-1-7-1-11 0z"
              fill={body}
            />
            <circle cx="34" cy="26" r="1.6" fill={edge} />
            <path d="M24 40c6-2 14 0 18 4" fill="none" stroke={`url(#rim-${id})`} strokeWidth="1.8" />
          </>
        )}

        {type === "b" && (
          <>
            <ellipse cx="32" cy="68" rx="17" ry="5" fill={`url(#base-${id})`} />
            <path d="M18 64c3-6 7-10 14-10s11 4 14 10z" fill={body} />
            <path d="M24 54c-2-10 0-20 4-28 2-4 4-6 4-6s2 2 4 6c4 8 6 18 4 28z" fill={body} />
            <circle cx="32" cy="16" r="5" fill={body} />
            <path d="M32 22v18M27 34h10" stroke={metal} strokeWidth="1.6" fill="none" />
            <path d="M26 48c4-2 8-2 12 0" fill="none" stroke={`url(#rim-${id})`} strokeWidth="1.6" />
          </>
        )}

        {type === "q" && (
          <>
            <ellipse cx="32" cy="68" rx="18" ry="5.2" fill={`url(#base-${id})`} />
            <path d="M16 64c4-8 10-12 16-12s12 4 16 12z" fill={body} />
            <path d="M20 52c-1-8 2-16 6-22l6 16 6-18 6 18 6-16c4 6 7 14 6 22z" fill={body} />
            <circle cx="20" cy="28" r="3.2" fill={metal} stroke={edge} />
            <circle cx="32" cy="20" r="3.4" fill={metal} stroke={edge} />
            <circle cx="44" cy="28" r="3.2" fill={metal} stroke={edge} />
            <circle cx="26" cy="26" r="2.4" fill={body} />
            <circle cx="38" cy="26" r="2.4" fill={body} />
            <path d="M22 46c6-3 14-3 20 0" fill="none" stroke={`url(#rim-${id})`} strokeWidth="1.8" />
          </>
        )}

        {type === "k" && (
          <>
            <ellipse cx="32" cy="68" rx="18" ry="5.2" fill={`url(#base-${id})`} />
            <path d="M16 64c4-8 10-12 16-12s12 4 16 12z" fill={body} />
            <path d="M22 52c-2-10 2-20 6-26 2-2 4-4 4-4s2 2 4 4c4 6 8 16 6 26z" fill={body} />
            <path d="M29 22h6v-6h4v-4h-4V8h-6v4h-4v4h4z" fill={metal} stroke={edge} strokeWidth="1" />
            <path d="M22 46c6-3 14-3 20 0M22 52c6-2 14-2 20 0" fill="none" stroke={`url(#rim-${id})`} strokeWidth="1.5" />
          </>
        )}
      </g>
    </svg>
  );
}

export function pieceLabel(type: string, color: Color): string {
  const names: Record<string, string> = {
    k: "King",
    q: "Queen",
    r: "Rook",
    b: "Bishop",
    n: "Knight",
    p: "Pawn",
  };
  return `${color === "w" ? "White" : "Black"} ${names[type] || type}`;
}
