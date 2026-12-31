import { Chess } from "chess.js";
import type { Color, MoveRecord } from "./types";

export interface ReplayPosition {
  fen: string;
  turn: Color;
  inCheck: boolean;
  lastMove: MoveRecord | null;
}

/** Positions after 0..N half-moves. Index 0 is the starting board. */
export function replayPositions(moves: string[]): ReplayPosition[] {
  const chess = new Chess();
  const positions: ReplayPosition[] = [
    { fen: chess.fen(), turn: "w", inCheck: false, lastMove: null },
  ];

  for (const san of moves) {
    try {
      const move = chess.move(san);
      positions.push({
        fen: chess.fen(),
        turn: chess.turn(),
        inCheck: chess.inCheck(),
        lastMove: {
          from: move.from,
          to: move.to,
          san: move.san,
          captured: move.captured,
          promotion: move.promotion,
          flags: move.flags,
          capturedSquare: move.flags.includes("e") ? `${move.to[0]}${move.from[1]}` : undefined,
        },
      });
    } catch {
      break;
    }
  }

  return positions;
}
