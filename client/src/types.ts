export type Color = "w" | "b";

export interface RoomState {
  roomId: string;
  fen: string;
  turn: Color;
  players: { name: string; color: Color; connected: boolean }[];
  status: "waiting" | "playing" | "ended";
  result: string | null;
  lastMove: {
    from: string;
    to: string;
    san: string;
    captured?: string;
    promotion?: string;
  } | null;
  inCheck: boolean;
  timeControlMin: number;
  clocks: { w: number; b: number };
  turnStartedAt: number | null;
  serverNow: number;
}
