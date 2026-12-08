import { Chess } from "chess.js";
import type { RoomState } from "./types";

function resultToken(state: RoomState): string {
  if (state.status !== "ended" || !state.result) return "*";
  const r = state.result.toLowerCase();
  if (r.includes("draw")) return "1/2-1/2";
  if (r.includes("white wins")) return "1-0";
  if (r.includes("black wins")) return "0-1";
  return "*";
}

export function buildPgn(state: RoomState): string {
  const white = state.players.find((p) => p.color === "w")?.name || "White";
  const black = state.players.find((p) => p.color === "b")?.name || "Black";
  const chess = new Chess();

  for (const san of state.moves) {
    try {
      chess.move(san);
    } catch {
      break;
    }
  }

  const tc = state.timeControlMin ?? 10;
  const inc = state.incrementSec ?? 0;
  const timeControl = inc > 0 ? `${tc * 60}+${inc}` : `${tc * 60}`;
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, ".");

  chess.header(
    "Event",
    "Blade Chess",
    "Site",
    typeof window !== "undefined" ? window.location.host : "Blade Chess",
    "Date",
    date,
    "Round",
    state.roomId || "-",
    "White",
    white,
    "Black",
    black,
    "Result",
    resultToken(state),
    "TimeControl",
    timeControl
  );

  if (state.vsAi) {
    chess.header("Annotator", `AI ${state.aiDifficulty ?? "medium"}`);
  }

  return chess.pgn();
}
