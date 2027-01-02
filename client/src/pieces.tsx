import type { PieceSetId } from "./pieceSets";
import type { Color } from "./types";

type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

interface PieceProps {
  type: PieceType;
  color: Color;
  className?: string;
  pieceSet?: PieceSetId;
}

function palette(color: Color, set: PieceSetId) {
  if (set === "modern") {
    return {
      stroke: color === "w" ? "#115e59" : "#020617",
      fill: color === "w" ? "#f0fdfa" : "#134e4a",
      accent: color === "w" ? "#0f766e" : "#5eead4",
    };
  }
  if (set === "mono") {
    return {
      stroke: color === "w" ? "#111827" : "#111827",
      fill: color === "w" ? "#f8fafc" : "#111827",
      accent: color === "w" ? "#111827" : "#ffffff",
    };
  }
  return {
    stroke: color === "w" ? "#2a2118" : "#0c0a08",
    fill: color === "w" ? "#f3ebe0" : "#1c1712",
    accent: color === "w" ? "#c9a227" : "#8b7355",
  };
}

function ClassicPiece({ type, color, className }: PieceProps) {
  const { stroke: s, fill: f, accent: a } = palette(color, "classic");
  const common = { viewBox: "0 0 45 45", className, "aria-hidden": true as const };

  switch (type) {
    case "k":
      return (
        <svg {...common}>
          <g fill="none" fillRule="evenodd" stroke={s} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.63V6M20 8h5" stroke={a} strokeLinejoin="miter" />
            <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill={f} strokeLinecap="butt" />
            <path d="M12.5 37c5.5 3.5 14.5 3.5 20 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-2.5-7.5-12-10.5-16-4-3 6 6 10.5 6 10.5v7" fill={f} />
            <path d="M12.5 30c5.5-3 14.5-3 20 0M12.5 33.5c5.5-3 14.5-3 20 0M12.5 37c5.5-3 14.5-3 20 0" />
          </g>
        </svg>
      );
    case "q":
      return (
        <svg {...common}>
          <g fill={f} stroke={s} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0zm16.5-4.5a2 2 0 1 1 4 0 2 2 0 1 1-4 0zM41 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0zM23 9a2 2 0 1 1 4 0 2 2 0 1 1-4 0zM15.5 7.5a2 2 0 1 1 4 0 2 2 0 1 1-4 0z" />
            <path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z" strokeLinecap="butt" />
            <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
            <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" />
          </g>
        </svg>
      );
    case "r":
      return (
        <svg {...common}>
          <g fill={f} stroke={s} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" strokeLinecap="butt" />
            <path d="M34 14l-3 3H14l-3-3" />
            <path d="M31 17v12.5H14V17" strokeLinecap="butt" strokeLinejoin="miter" />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
            <path d="M11 14h23" fill="none" strokeLinejoin="miter" />
          </g>
        </svg>
      );
    case "b":
      return (
        <svg {...common}>
          <g fill="none" fillRule="evenodd" stroke={s} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <g fill={f} strokeLinecap="butt">
              <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.46 3-2 3-2z" />
              <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
              <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
            </g>
            <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={a} strokeLinejoin="miter" />
          </g>
        </svg>
      );
    case "n":
      return (
        <svg {...common}>
          <g fill="none" fillRule="evenodd" stroke={s} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill={f} />
            <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill={f} />
            <path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0zm5.47-9.94a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill={s} stroke={a} />
          </g>
        </svg>
      );
    case "p":
      return (
        <svg {...common}>
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03C15.41 27.09 11 31.58 11 39.5H34c0-7.92-4.41-12.41-7.41-13.47C28.06 24.84 29 23.03 29 21c0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={f}
            stroke={s}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

function ModernPiece({ type, color, className }: PieceProps) {
  const { stroke: s, fill: f, accent: a } = palette(color, "modern");
  const common = { viewBox: "0 0 45 45", className, "aria-hidden": true as const };
  const stroke = { fill: f, stroke: s, strokeWidth: 1.7, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

  switch (type) {
    case "k":
      return (
        <svg {...common}>
          <path d="M22.5 5.5v6M19.5 8.5h6" stroke={a} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M15 16.5h15l2.2 6.2H12.8z" {...stroke} />
          <path d="M14.2 22.7h16.6l-1.6 12.2H15.8z" {...stroke} />
          <rect x="11.5" y="34.6" width="22" height="4.2" rx="1.4" {...stroke} />
        </svg>
      );
    case "q":
      return (
        <svg {...common}>
          <circle cx="10.5" cy="13" r="2.1" fill={a} />
          <circle cx="17.2" cy="9.4" r="2.1" fill={a} />
          <circle cx="22.5" cy="8" r="2.1" fill={a} />
          <circle cx="27.8" cy="9.4" r="2.1" fill={a} />
          <circle cx="34.5" cy="13" r="2.1" fill={a} />
          <path d="M10.2 15.2 14 24h17l3.8-8.8-5.4 4.2-3.6-7.2-3.3 7.2-3.3-7.2-3.6 7.2z" {...stroke} />
          <path d="M14.4 24h16.2l-1.5 10.6H15.9z" {...stroke} />
          <rect x="11.5" y="34.4" width="22" height="4.4" rx="1.4" {...stroke} />
        </svg>
      );
    case "r":
      return (
        <svg {...common}>
          <path d="M11 9.5h5.2v3.2h3.4V9.5h5.8v3.2h3.4V9.5H34V16H11z" {...stroke} />
          <path d="M13.2 16h18.6v14.4H13.2z" {...stroke} />
          <rect x="10.5" y="30.4" width="24" height="3.4" rx="1" {...stroke} />
          <rect x="9.2" y="33.8" width="26.6" height="4.6" rx="1.3" {...stroke} />
        </svg>
      );
    case "b":
      return (
        <svg {...common}>
          <circle cx="22.5" cy="8.2" r="2.3" fill={a} />
          <path d="M22.5 11.2c6.4 2.4 8.4 8.2 6.6 13.4H15.9c-1.8-5.2.2-11 6.6-13.4z" {...stroke} />
          <path d="M22.5 14.2v7.2" stroke={a} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M15.2 24.6h14.6l1.4 5.4H13.8z" {...stroke} />
          <rect x="12" y="30" width="21" height="3.2" rx="1" {...stroke} />
          <rect x="10.4" y="33.4" width="24.2" height="5" rx="1.4" {...stroke} />
        </svg>
      );
    case "n":
      return (
        <svg {...common}>
          <path
            d="M24.8 8.2c1.2 0 2 .8 2.2 2.1 3.8 1.2 6.6 4.6 6.8 9.2.2 4.2-1.4 7.6-4.2 10.3H16.8c.2-3.4 2.2-5.4 4.6-6.8-2.6.4-5 2-6.4 4.2-1.4-2.4-.2-5.6 2.2-7.6.8-3.2 2.8-6.2 5.4-8.1.8-1.4 1.4-2.4 2.2-3.3z"
            {...stroke}
          />
          <path d="M22.2 7.4c.2-1.6 1.2-2.6 2.4-2.2.4 1.2-.2 2.4-1.2 3.1" {...stroke} />
          <circle cx="20.4" cy="16.2" r="1.05" fill={s} />
          <path d="M16.6 21.4c1.2.6 2.6.4 3.4-.6" fill="none" stroke={a} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="12.2" y="34.4" width="22.4" height="4.4" rx="1.3" {...stroke} />
        </svg>
      );
    case "p":
      return (
        <svg {...common}>
          <circle cx="22.5" cy="13.2" r="5.4" {...stroke} />
          <path d="M16.4 20.2h12.2l2.2 10.6H14.2z" {...stroke} />
          <rect x="12.2" y="30.8" width="20.6" height="3.2" rx="1" {...stroke} />
          <rect x="10.6" y="34" width="23.8" height="4.6" rx="1.4" {...stroke} />
        </svg>
      );
  }
}

function MonoPiece({ type, color, className }: PieceProps) {
  const { stroke: s, fill: f, accent: a } = palette(color, "mono");
  const common = { viewBox: "0 0 45 45", className, "aria-hidden": true as const };
  const body = {
    fill: f,
    stroke: s,
    strokeWidth: 2.1,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };

  switch (type) {
    case "k":
      return (
        <svg {...common}>
          <path d="M22.5 4.8v7.2M19 8.4h7" stroke={s} strokeWidth="2.2" strokeLinecap="square" />
          <path d="M13.2 16.2 16 14h13l2.8 2.2-2.2 4.2H15.4z" {...body} />
          <path d="M15.6 20.4h13.8L28 34.2H17z" {...body} />
          <path d="M12 34.2h21v4.4H12z" {...body} />
          {color === "b" ? <path d="M19.2 24.2h6.6" stroke={a} strokeWidth="1.6" /> : null}
        </svg>
      );
    case "q":
      return (
        <svg {...common}>
          <path d="M8.6 16.4 12.4 12l3.4 5.2 3.2-7.2 3.5 7.2 3.2-7.2 3.4 5.2 3.8-4.4-2.4 10.2H11z" {...body} />
          <path d="M12.2 26.6h20.6L31 34.2H14z" {...body} />
          <path d="M11.2 34.2h22.6v4.4H11.2z" {...body} />
        </svg>
      );
    case "r":
      return (
        <svg {...common}>
          <path d="M11 9.2h5v3.4h3.2V9.2h6.6v3.4H29V9.2h5V17H11z" {...body} />
          <path d="M13.4 17h18.2v13.2H13.4z" {...body} />
          <path d="M10.6 30.2h23.8v8.4H10.6z" {...body} />
        </svg>
      );
    case "b":
      return (
        <svg {...common}>
          <circle cx="22.5" cy="8" r="2.4" {...body} />
          <path d="M22.5 11.4c7 3.2 8.6 9.4 6.2 14.2H16.3c-2.4-4.8-.8-11 6.2-14.2z" {...body} />
          <path d="M14.2 25.6h16.6l1.6 8.6H12.6z" {...body} />
          <path d="M11.4 34.2h22.2v4.4H11.4z" {...body} />
          <path d="M22.5 15.2v6.4" stroke={color === "w" ? s : a} strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "n":
      return (
        <svg {...common}>
          <path
            d="M27.6 8.2c6.2 1.2 9.4 6.4 8.8 13.6-.4 5.2-2.6 9-5.8 12.4H13.8c1-5.2 4.2-7.4 7.4-8.8-3.8.4-6.6 2.6-8.2 5.4-1.2-3.4.6-7.2 3.2-9.6 1.4-4.6 4.6-8.6 8.4-10.6 1-.6 2-.9 3-1z"
            {...body}
          />
          <circle cx="18.2" cy="16.8" r="1.2" fill={color === "w" ? s : a} />
          <path d="M11.6 34.2h22.2v4.4H11.6z" {...body} />
        </svg>
      );
    case "p":
      return (
        <svg {...common}>
          <circle cx="22.5" cy="13.4" r="5.6" {...body} />
          <path d="M15.4 20.6h14.2l2.4 9.4H13z" {...body} />
          <path d="M12.2 30h20.6v8.6H12.2z" {...body} />
        </svg>
      );
  }
}

export function ChessPiece(props: PieceProps) {
  const set = props.pieceSet ?? "classic";
  if (set === "modern") return <ModernPiece {...props} />;
  if (set === "mono") return <MonoPiece {...props} />;
  return <ClassicPiece {...props} />;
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
