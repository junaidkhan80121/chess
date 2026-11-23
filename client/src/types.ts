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
}

export interface CaptureEvent {
  id: string;
  attacker: string;
  victim: string;
  attackerColor: Color;
  victimColor: Color;
  square: string;
  san: string;
}
