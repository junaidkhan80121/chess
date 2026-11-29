import { useState } from "react";
import { ChessBoard } from "./ChessBoard";
import type { Color, RoomState } from "./types";
import "./GameRoom.css";

interface Props {
  state: RoomState;
  myColor: Color | null;
  isSpectator: boolean;
  error: string | null;
  onMove: (from: string, to: string, promotion?: string) => Promise<{ ok: boolean }>;
  onResign: () => void;
  onReset: () => void;
  onLeave: () => void;
}

export function GameRoom({
  state,
  myColor,
  isSpectator,
  error,
  onMove,
  onResign,
  onReset,
  onLeave,
}: Props) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(state.roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  const white = state.players.find((p) => p.color === "w");
  const black = state.players.find((p) => p.color === "b");
  const youLabel =
    isSpectator ? "Spectating" : myColor === "w" ? "You play White" : myColor === "b" ? "You play Black" : "";

  let statusText = "";
  if (state.status === "waiting") statusText = "Waiting for opponent…";
  else if (state.status === "ended") statusText = state.result || "Game over";
  else if (state.inCheck) statusText = `${state.turn === "w" ? "White" : "Black"} is in check`;
  else statusText = `${state.turn === "w" ? "White" : "Black"} to move`;

  return (
    <div className="game-room">
      <div className="game-bg" aria-hidden />

      <header className="game-header">
        <div className="brand-mini">Blade Chess</div>
        <div className="room-chip">
          <span>Room</span>
          <strong>{state.roomId}</strong>
          <button type="button" onClick={() => void copyCode()}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <button type="button" className="leave-btn" onClick={onLeave}>
          Leave
        </button>
      </header>

      <div className="game-layout">
        <aside className="side-panel top-panel">
          <PlayerCard
            label="Black"
            name={black?.name || "Waiting…"}
            active={state.status === "playing" && state.turn === "b"}
            you={myColor === "b"}
          />
        </aside>

        <main className="board-panel">
          <ChessBoard
            state={state}
            myColor={myColor}
            isSpectator={isSpectator}
            onMove={onMove}
          />
        </main>

        <aside className="side-panel bottom-panel">
          <PlayerCard
            label="White"
            name={white?.name || "Waiting…"}
            active={state.status === "playing" && state.turn === "w"}
            you={myColor === "w"}
          />
        </aside>
      </div>

      <footer className="game-footer">
        <div className="status-block">
          <p key={statusText} className={`status-main ${state.inCheck ? "check" : ""}`}>
            {statusText}
          </p>
          <p className="status-sub">{youLabel}</p>
          {error && <p className="status-error">{error}</p>}
        </div>

        <div className="game-actions">
          {!isSpectator && state.status === "playing" && (
            <button type="button" className="ghost-btn danger" onClick={onResign}>
              Resign
            </button>
          )}
          {!isSpectator && state.status === "ended" && (
            <button type="button" className="ghost-btn" onClick={onReset}>
              Rematch
            </button>
          )}
          {state.lastMove && (
            <span key={state.lastMove.san + state.fen} className="last-san">
              Last: {state.lastMove.san}
            </span>
          )}
        </div>
      </footer>

    </div>
  );
}

function PlayerCard({
  label,
  name,
  active,
  you,
}: {
  label: string;
  name: string;
  active: boolean;
  you: boolean;
}) {
  return (
    <div className={`player-card ${active ? "active" : ""} ${you ? "you" : ""}`}>
      <span className="player-color">{label}</span>
      <span className="player-name">{name}</span>
      {you && <span className="you-badge">You</span>}
      {active && <span className="turn-pulse" aria-hidden />}
    </div>
  );
}
