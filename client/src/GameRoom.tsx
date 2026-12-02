import { useEffect, useState } from "react";
import { ChessBoard } from "./ChessBoard";
import { formatClock, timeControlLabel } from "./timeControls";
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

function useLiveClocks(state: RoomState): { w: number; b: number } {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (state.status !== "playing") return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [state.status, state.turn, state.serverNow]);

  const base = state.clocks ?? { w: 0, b: 0 };
  if (state.status !== "playing" || state.serverNow == null) {
    return base;
  }

  // Server snapshot clocks are remaining as of serverNow; tick the active side locally.
  const sinceSnapshot = Math.max(0, now - state.serverNow);
  const turn = state.turn;
  return {
    w: turn === "w" ? Math.max(0, base.w - sinceSnapshot) : base.w,
    b: turn === "b" ? Math.max(0, base.b - sinceSnapshot) : base.b,
  };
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
  const clocks = useLiveClocks(state);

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
  const youLabel = isSpectator
    ? "Spectating"
    : myColor === "w"
      ? "You play White"
      : myColor === "b"
        ? "You play Black"
        : "";

  let statusText = "";
  if (state.status === "waiting") statusText = "Waiting for opponent…";
  else if (state.status === "ended") statusText = state.result || "Game over";
  else if (state.inCheck) statusText = `${state.turn === "w" ? "White" : "Black"} is in check`;
  else statusText = `${state.turn === "w" ? "White" : "Black"} to move`;

  const tcLabel = timeControlLabel(state.timeControlMin ?? 10);

  return (
    <div className="game-room">
      <div className="game-bg" aria-hidden />

      <header className="game-header">
        <div className="brand-mini">Blade Chess</div>
        <div className="header-chips">
          <div className="room-chip time-chip-badge" title="Time control">
            <span>Clock</span>
            <strong>{tcLabel}</strong>
          </div>
          <div className="room-chip">
            <span>Room</span>
            <strong>{state.roomId}</strong>
            <button type="button" onClick={() => void copyCode()}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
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
            clockMs={clocks.b}
            showClock={state.status !== "waiting"}
          />
        </aside>

        <main className="board-panel">
          <ChessBoard state={state} myColor={myColor} isSpectator={isSpectator} onMove={onMove} />
        </main>

        <aside className="side-panel bottom-panel">
          <PlayerCard
            label="White"
            name={white?.name || "Waiting…"}
            active={state.status === "playing" && state.turn === "w"}
            you={myColor === "w"}
            clockMs={clocks.w}
            showClock={state.status !== "waiting"}
          />
        </aside>
      </div>

      <footer className="game-footer">
        <div className="status-block">
          <p className="status-main">{statusText}</p>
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
          {state.lastMove && <span className="last-san">Last: {state.lastMove.san}</span>}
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
  clockMs,
  showClock,
}: {
  label: string;
  name: string;
  active: boolean;
  you: boolean;
  clockMs: number;
  showClock: boolean;
}) {
  const low = clockMs > 0 && clockMs < 30_000;
  const flat = clockMs <= 0;

  return (
    <div className={`player-card ${active ? "active" : ""} ${you ? "you" : ""}`}>
      <div className="player-meta">
        <span className="player-color">{label}</span>
        <span className="player-name">{name}</span>
        {you && <span className="you-badge">You</span>}
      </div>
      {showClock && (
        <div
          className={`player-clock ${active ? "ticking" : ""} ${low ? "low" : ""} ${flat ? "flat" : ""}`}
          aria-label={`${label} clock`}
        >
          {formatClock(clockMs)}
        </div>
      )}
      {active && <span className="turn-pulse" aria-hidden />}
    </div>
  );
}
