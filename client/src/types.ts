export type Color = "w" | "b";

export interface ChatMessage {
  id: string;
  name: string;
  color: Color | null;
  text: string;
  at: number;
}

export interface MoveRecord {
  from: string;
  to: string;
  san: string;
  captured?: string;
  promotion?: string;
  flags?: string;
  capturedSquare?: string;
}

export interface RoomState {
  roomId: string;
  fen: string;
  turn: Color;
  players: { name: string; color: Color; connected: boolean; rating?: number }[];
  status: "waiting" | "playing" | "ended";
  result: string | null;
  lastMove: MoveRecord | null;
  moves: string[];
  inCheck: boolean;
  drawOfferFrom: Color | null;
  takebackOfferFrom: Color | null;
  rematchVotes: Color[];
  paused: boolean;
  timeControlMin: number;
  incrementSec: number;
  clocks: { w: number; b: number };
  turnStartedAt: number | null;
  serverNow: number;
  vsAi: boolean;
  aiDifficulty: "easy" | "medium" | "hard" | null;
  rated: boolean;
  ratingDelta: { w: number; b: number } | null;
}

export interface PlayerProfile {
  name: string;
}
