import { Chess } from "chess.js";
import type { Color } from "./types";

export type CapturedType = "q" | "r" | "b" | "n" | "p";

export interface CapturedPiece {
  type: CapturedType;
  color: Color;
}

export interface CaptureSummary {
  byWhite: CapturedPiece[];
  byBlack: CapturedPiece[];
  whiteLead: number;
  blackLead: number;
}

const VALUE: Record<CapturedType | "k", number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const ORDER: CapturedType[] = ["q", "r", "b", "n", "p"];

function sortCaptured(pieces: CapturedPiece[]): CapturedPiece[] {
  return [...pieces].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
}

export function summarizeCaptures(moves: string[]): CaptureSummary {
  const chess = new Chess();
  const byWhite: CapturedPiece[] = [];
  const byBlack: CapturedPiece[] = [];

  for (const san of moves) {
    try {
      const move = chess.move(san);
      if (!move.captured || move.captured === "k") continue;
      const piece: CapturedPiece = {
        type: move.captured,
        color: move.color === "w" ? "b" : "w",
      };
      if (move.color === "w") byWhite.push(piece);
      else byBlack.push(piece);
    } catch {
      break;
    }
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece || piece.type === "k") continue;
      if (piece.color === "w") whiteMaterial += VALUE[piece.type];
      else blackMaterial += VALUE[piece.type];
    }
  }

  const diff = whiteMaterial - blackMaterial;
  return {
    byWhite: sortCaptured(byWhite),
    byBlack: sortCaptured(byBlack),
    whiteLead: Math.max(0, diff),
    blackLead: Math.max(0, -diff),
  };
}
