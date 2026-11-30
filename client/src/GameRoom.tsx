import { useEffect, useRef, useState, type RefObject } from "react";
import { ChessBoard } from "./ChessBoard";
import type { Color, RoomState } from "./types";
import "./GameRoom.css";

interface Props {
  state: RoomState;
  myColor: Color | null;
  isSpectator: boolean;
  connected: boolean;
  error: string | null;
  onMove: (from: string, to: string, promotion?: string) => Promise<{ ok: boolean }>;
  onResign: () => void;
  onOfferDraw: () => void;
  onDeclineDraw: () => void;
  onRematch: () => void;
  onLeave: () => void;
}

export function GameRoom({
  state,
  myColor,
  isSpectator,
  connected,
  error,
  onMove,
  onResign,
  onOfferDraw,
  onDeclineDraw,
  onRematch,
  onLeave,
}: Props) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const movesEndRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    movesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [state.moves.length]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(state.roomId);
      setCopied("code");
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  }

  async function copyLink() {
    const url = `${window.location.origin}${window.location.pathname}?code=${state.roomId}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Blade Chess", url, text: `Join my game: ${state.roomId}` });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied("link");
      setTimeout(() => setCopied(null), 1500);
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setCopied("link");
        setTimeout(() => setCopied(null), 1500);
      } catch {
        /* ignore */
      }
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

  const opponentDisconnected = state.players.some((p) => !p.connected && p.color !== myColor);
  const incomingDraw =
    !isSpectator &&
    myColor &&
    state.drawOfferFrom &&
    state.drawOfferFrom !== myColor &&
    state.status === "playing";
  const myDrawOffer =
    !isSpectator && myColor && state.drawOfferFrom === myColor && state.status === "playing";
  const myRematchVote = myColor ? state.rematchVotes.includes(myColor) : false;
  const rematchWaiting =
    state.status === "ended" && state.rematchVotes.length === 1 && !myRematchVote;

  let statusText = "";
  if (!connected) statusText = "Reconnecting…";
  else if (state.paused || opponentDisconnected) statusText = "Opponent disconnected — game paused";
  else if (state.status === "waiting") statusText = "Waiting for opponent…";
  else if (state.status === "ended") statusText = state.result || "Game over";
  else if (state.inCheck) statusText = `${state.turn === "w" ? "White" : "Black"} is in check`;
  else statusText = `${state.turn === "w" ? "White" : "Black"} to move`;

  const movePairs: { num: number; white?: string; black?: string }[] = [];
  for (let i = 0; i < state.moves.length; i += 2) {
    movePairs.push({
      num: i / 2 + 1,
      white: state.moves[i],
      black: state.moves[i + 1],
    });
  }

  return (
    <div className="game-room">
      <div className="game-bg" aria-hidden />

      <header className="game-header">
        <div className="brand-mini">Blade Chess</div>
        <div className="room-chip">
          <span>Room</span>
          <strong>{state.roomId}</strong>
          <button type="button" onClick={() => void copyCode()}>
            {copied === "code" ? "Copied" : "Copy"}
          </button>
          <button type="button" onClick={() => void copyLink()}>
            {copied === "link" ? "Link copied" : "Share"}
          </button>
        </div>
        <button type="button" className="leave-btn" onClick={onLeave}>
          Leave
        </button>
      </header>

      {(state.paused || !connected) && (
        <div className="banner pause" role="status">
          {!connected
            ? "Connection lost — trying to reconnect…"
            : "Opponent left. They have ~90s to rejoin before the seat opens."}
        </div>
      )}

      {incomingDraw && (
        <div className="banner draw" role="dialog" aria-label="Draw offer">
          <span>Opponent offers a draw</span>
          <div className="banner-actions">
            <button type="button" className="ghost-btn" onClick={onOfferDraw}>
              Accept
            </button>
            <button type="button" className="ghost-btn danger" onClick={onDeclineDraw}>
              Decline
            </button>
          </div>
        </div>
      )}

      <div className="game-layout">
        <aside className="side-panel top-panel">
          <PlayerCard
            label="Black"
            name={black?.name || "Waiting…"}
            active={state.status === "playing" && !state.paused && state.turn === "b"}
            you={myColor === "b"}
            connected={black?.connected ?? false}
            present={!!black}
          />
          <MoveList pairs={movePairs} endRef={movesEndRef} />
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
            active={state.status === "playing" && !state.paused && state.turn === "w"}
            you={myColor === "w"}
            connected={white?.connected ?? false}
            present={!!white}
          />
        </aside>
      </div>

      <footer className="game-footer">
        <div className="status-block">
          <p key={statusText} className={`status-main ${state.inCheck && !state.paused ? "check" : ""}`}>
            {statusText}
          </p>
          <p className="status-sub">{youLabel}</p>
          {myDrawOffer && <p className="status-sub">Draw offer sent — waiting…</p>}
          {rematchWaiting && <p className="status-sub">Opponent wants a rematch</p>}
          {myRematchVote && state.status === "ended" && (
            <p className="status-sub">Waiting for opponent to rematch…</p>
          )}
          {error && <p className="status-error">{error}</p>}
        </div>

        <div className="game-actions">
          {!isSpectator && state.status === "playing" && !state.paused && (
            <>
              <button
                type="button"
                className="ghost-btn"
                onClick={onOfferDraw}
                disabled={!!myDrawOffer}
              >
                {myDrawOffer ? "Draw offered" : "Offer draw"}
              </button>
              <button type="button" className="ghost-btn danger" onClick={onResign}>
                Resign
              </button>
            </>
          )}
          {!isSpectator && state.status === "ended" && (
            <button
              type="button"
              className="ghost-btn"
              onClick={onRematch}
              disabled={myRematchVote}
            >
              {myRematchVote ? "Rematch pending…" : rematchWaiting ? "Accept rematch" : "Rematch"}
            </button>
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
  connected,
  present,
}: {
  label: string;
  name: string;
  active: boolean;
  you: boolean;
  connected: boolean;
  present: boolean;
}) {
  return (
    <div
      className={`player-card ${active ? "active" : ""} ${you ? "you" : ""} ${
        present && !connected ? "offline" : ""
      }`}
    >
      <span className="player-color">{label}</span>
      <span className="player-name">{name}</span>
      {you && <span className="you-badge">You</span>}
      {present && !connected && <span className="offline-badge">Offline</span>}
      {active && <span className="turn-pulse" aria-hidden />}
    </div>
  );
}

function MoveList({
  pairs,
  endRef,
}: {
  pairs: { num: number; white?: string; black?: string }[];
  endRef: RefObject<HTMLLIElement | null>;
}) {
  return (
    <div className="move-list" aria-label="Move history">
      <h2 className="move-list-title">Moves</h2>
      {pairs.length === 0 ? (
        <p className="move-list-empty">No moves yet</p>
      ) : (
        <ol className="move-list-rows">
          {pairs.map((pair, idx) => (
            <li
              key={pair.num}
              className="move-row"
              ref={idx === pairs.length - 1 ? endRef : undefined}
            >
              <span className="move-num">{pair.num}.</span>
              <span className="move-san">{pair.white}</span>
              <span className="move-san">{pair.black || ""}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
