import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Socket } from "socket.io-client";
import { ChessBoard, type ChessBoardHandle } from "./ChessBoard";
import { summarizeCaptures, type CapturedPiece } from "./captured";
import { ChessPiece } from "./pieces";
import { GameChat, type GameChatHandle } from "./GameChat";
import { VideoCall } from "./VideoCall";
import {
  BOARD_THEMES,
  loadBoardTheme,
  saveBoardTheme,
  type BoardThemeId,
} from "./boardThemes";
import {
  PIECE_SETS,
  loadPieceSet,
  savePieceSet,
  type PieceSetId,
} from "./pieceSets";
import { EvalBar } from "./EvalBar";
import { buildPgn } from "./pgn";
import { replayPositions } from "./replay";
import { formatClock, timeControlLabel } from "./timeControls";
import { isMuted, playSound, setMuted, soundForMove } from "./sounds";
import { useVideoCall } from "./useVideoCall";
import type { ChatMessage, Color, RoomState } from "./types";
import type { ColorMode } from "./colorMode";
import { SoundControl } from "./SoundControl";
import { VoiceReview } from "./VoiceReview";
import "./GameRoom.css";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

const SHORTCUTS = [
  { keys: "← / →", action: "Rewind or go forward through the moves" },
  { keys: "Space", action: "Play or pause the move replay" },
  { keys: "Home / End", action: "Jump to the start or the live position" },
  { keys: "F", action: "Flip the board" },
  { keys: "M", action: "Mute or unmute sounds" },
  { keys: "C", action: "Focus chat" },
  { keys: "P", action: "Copy PGN" },
  { keys: "V", action: "Play the voice review after a game" },
  { keys: "D", action: "Toggle dark mode" },
  { keys: "Q / R / B / N", action: "Choose a promotion piece" },
  { keys: "Esc", action: "Cancel selection, promotion, premove, resign, or leave" },
  { keys: "?", action: "Show this shortcut list" },
] as const;

function useLiveClocks(state: RoomState): { w: number; b: number } {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (state.status !== "playing" || state.paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [state.status, state.paused, state.turn, state.serverNow]);

  const base = state.clocks ?? { w: 0, b: 0 };
  if (state.status !== "playing" || state.paused || state.serverNow == null) {
    return base;
  }

  const sinceSnapshot = Math.max(0, now - state.serverNow);
  const turn = state.turn;
  return {
    w: turn === "w" ? Math.max(0, base.w - sinceSnapshot) : base.w,
    b: turn === "b" ? Math.max(0, base.b - sinceSnapshot) : base.b,
  };
}

interface Props {
  state: RoomState;
  myColor: Color | null;
  isSpectator: boolean;
  connected: boolean;
  error: string | null;
  onMove: (from: string, to: string, promotion?: string) => Promise<{ ok: boolean }>;
  onResign: () => void;
  onAbort: () => void;
  onOfferDraw: () => void;
  onDeclineDraw: () => void;
  onRequestTakeback: () => void;
  onDeclineTakeback: () => void;
  onRematch: () => void;
  onLeave: () => void;
  chatMessages: ChatMessage[];
  onSendChat: (text: string) => void;
  socket: Socket | null;
  colorMode: ColorMode;
  onToggleColorMode: () => void;
}

export function GameRoom({
  state,
  myColor,
  isSpectator,
  connected,
  error,
  onMove,
  onResign,
  onAbort,
  onOfferDraw,
  onDeclineDraw,
  onRequestTakeback,
  onDeclineTakeback,
  onRematch,
  onLeave,
  chatMessages,
  onSendChat,
  socket,
  colorMode,
  onToggleColorMode,
}: Props) {
  const [copied, setCopied] = useState<"code" | "link" | "pgn" | null>(null);
  const [muted, setMutedUi] = useState(() => isMuted());
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(() => loadBoardTheme());
  const [pieceSet, setPieceSet] = useState<PieceSetId>(() => loadPieceSet());
  const [flipped, setFlipped] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [voiceReviewSignal, setVoiceReviewSignal] = useState(0);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [replaying, setReplaying] = useState(false);
  const movesEndRef = useRef<HTMLLIElement | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const prevMoveCountRef = useRef(state.moves.length);
  const boardRef = useRef<ChessBoardHandle | null>(null);
  const chatRef = useRef<GameChatHandle | null>(null);
  const soundKeyRef = useRef<string | null>(null);
  const lowTickRef = useRef(false);
  const clocks = useLiveClocks(state);
  const tcLabel = timeControlLabel(state.timeControlMin ?? 10, state.incrementSec ?? 0);

  const opponent = state.players.find((p) => p.color !== myColor);
  const videoAvailable =
    !isSpectator &&
    !state.vsAi &&
    !!myColor &&
    state.players.filter((p) => p.color === "w" || p.color === "b").length >= 2;

  const video = useVideoCall({
    socket,
    enabled: videoAvailable && connected,
    opponentOnline: !!opponent?.connected,
    myColor,
  });

  const positions = useMemo(() => replayPositions(state.moves), [state.moves]);
  const livePly = Math.min(state.moves.length, Math.max(0, positions.length - 1));
  const ply = reviewPly == null ? livePly : Math.max(0, Math.min(reviewPly, livePly));
  const reviewing = reviewPly != null && ply < livePly;
  const viewed = positions[ply] ?? positions[0];
  const boardState: RoomState = reviewing && viewed
    ? {
        ...state,
        fen: viewed.fen,
        turn: viewed.turn,
        inCheck: viewed.inCheck,
        lastMove: viewed.lastMove,
      }
    : state;

  useEffect(() => {
    setReviewPly(null);
    setReplaying(false);
    prevMoveCountRef.current = state.moves.length;
  }, [state.roomId]);

  useEffect(() => {
    const next = livePly;
    const prev = prevMoveCountRef.current;
    prevMoveCountRef.current = next;
    setReviewPly((cur) => {
      if (cur == null) return null;
      if (next === 0) return null;
      if (cur > next) return null;
      if (next > prev && cur === prev) return null;
      return cur;
    });
    if (next === 0) setReplaying(false);
  }, [livePly]);

  useEffect(() => {
    if (reviewing) {
      activeMoveRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    movesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [state.moves.length, ply, reviewing]);

  useEffect(() => {
    if (!replaying) return;
    if (ply >= livePly) {
      setReplaying(false);
      return;
    }
    const id = window.setTimeout(() => {
      const next = ply + 1;
      setReviewPly(next >= livePly ? null : next);
    }, 520);
    return () => window.clearTimeout(id);
  }, [replaying, ply, livePly]);

  function goToPly(next: number) {
    setReplaying(false);
    const clamped = Math.max(0, Math.min(next, livePly));
    setReviewPly(clamped >= livePly ? null : clamped);
  }

  function toggleReplay() {
    if (livePly === 0) return;
    if (replaying) {
      setReplaying(false);
      return;
    }
    if (ply >= livePly) setReviewPly(0);
    setReplaying(true);
  }

  useEffect(() => {
    const last = state.lastMove;
    if (!last) {
      soundKeyRef.current = null;
      return;
    }
    const key = `${state.moves.length}:${last.san}:${state.status}:${state.result ?? ""}`;
    if (soundKeyRef.current === key) return;
    soundKeyRef.current = key;
    soundForMove({
      captured: last.captured,
      flags: last.flags,
      inCheck: state.inCheck && state.status === "playing",
      gameEnded: state.status === "ended",
    });
  }, [state.lastMove, state.moves.length, state.inCheck, state.status, state.result]);

  useEffect(() => {
    if (state.status === "ended" && !state.lastMove) {
      const key = `end:${state.result ?? ""}`;
      if (soundKeyRef.current === key) return;
      soundKeyRef.current = key;
      playSound("gameEnd");
    }
  }, [state.status, state.result, state.lastMove]);

  useEffect(() => {
    if (!myColor || state.status !== "playing" || state.paused) {
      lowTickRef.current = false;
      return;
    }
    const mine = clocks[myColor];
    if (mine > 0 && mine < 10_000) {
      if (!lowTickRef.current) {
        lowTickRef.current = true;
        playSound("lowTime");
      }
    } else {
      lowTickRef.current = false;
    }
  }, [clocks, myColor, state.status, state.paused]);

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
        await navigator.share({ title: "Chessly", url, text: `Join my game: ${state.roomId}` });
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

  async function copyPgn() {
    try {
      await navigator.clipboard.writeText(buildPgn(state));
      setCopied("pgn");
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  }

  const white = state.players.find((p) => p.color === "w");
  const black = state.players.find((p) => p.color === "b");
  const boardOrientation: Color = (() => {
    const base: Color = myColor || "w";
    if (!flipped) return base;
    return base === "w" ? "b" : "w";
  })();
  const topIsBlack = boardOrientation === "w";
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
  const incomingTakeback =
    !isSpectator &&
    myColor &&
    state.takebackOfferFrom &&
    state.takebackOfferFrom !== myColor &&
    state.status === "playing";
  const myTakebackOffer =
    !isSpectator &&
    myColor &&
    state.takebackOfferFrom === myColor &&
    state.status === "playing";
  const myRematchVote = myColor ? state.rematchVotes.includes(myColor) : false;
  const rematchWaiting =
    state.status === "ended" && state.rematchVotes.length === 1 && !myRematchVote;
  const showEval = isSpectator || state.status === "ended";
  const canAbort =
    !isSpectator && state.status === "playing" && state.moves.length === 0;
  const canResign =
    !isSpectator &&
    state.status === "playing" &&
    !state.paused &&
    state.moves.length > 0;
  const gameAborted = state.status === "ended" && !!state.result?.toLowerCase().includes("abort");
  const needsLeaveConfirm = !isSpectator && state.status === "playing";

  useEffect(() => {
    if (!canResign) setConfirmResign(false);
  }, [canResign]);

  useEffect(() => {
    if (!needsLeaveConfirm) setConfirmLeave(false);
  }, [needsLeaveConfirm]);

  function requestLeave() {
    if (!needsLeaveConfirm) {
      onLeave();
      return;
    }
    setConfirmResign(false);
    setConfirmLeave(true);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "Escape") {
        if (isTypingTarget(event.target)) {
          (event.target as HTMLElement).blur();
          event.preventDefault();
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          event.preventDefault();
          return;
        }
        if (confirmLeave) {
          setConfirmLeave(false);
          event.preventDefault();
          return;
        }
        if (confirmResign) {
          setConfirmResign(false);
          event.preventDefault();
          return;
        }
        if (boardRef.current?.cancelInteraction()) event.preventDefault();
        return;
      }

      if (isTypingTarget(event.target)) return;
      if (shortcutsOpen && event.key !== "?" && !(event.key === "/" && event.shiftKey)) {
        return;
      }

      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (key === "f") {
        event.preventDefault();
        setFlipped((v) => !v);
        return;
      }
      if (key === "m") {
        event.preventDefault();
        const next = !muted;
        setMuted(next);
        setMutedUi(next);
        return;
      }
      if (key === "c") {
        event.preventDefault();
        chatRef.current?.focusInput();
        return;
      }
      if (key === "p") {
        if (state.moves.length === 0) return;
        event.preventDefault();
        void copyPgn();
        return;
      }
      if (key === "v") {
        if (state.status !== "ended" || state.moves.length === 0) return;
        event.preventDefault();
        setVoiceReviewSignal((n) => n + 1);
        return;
      }
      if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        event.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (livePly > 0 && !confirmLeave && !confirmResign) {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          goToPly(ply - 1);
          return;
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          goToPly(ply + 1);
          return;
        }
        if (event.key === "Home") {
          event.preventDefault();
          goToPly(0);
          return;
        }
        if (event.key === "End") {
          event.preventDefault();
          goToPly(livePly);
          return;
        }
        if (event.key === " " || event.code === "Space") {
          event.preventDefault();
          toggleReplay();
          return;
        }
      }
      if (key === "q" || key === "r" || key === "b" || key === "n") {
        if (boardRef.current?.choosePromotion(key)) event.preventDefault();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmLeave, confirmResign, shortcutsOpen, state.moves.length, state.status, muted, livePly, ply, replaying]);

  let statusText = "";
  if (!connected) statusText = "Reconnecting…";
  else if (state.paused || opponentDisconnected) statusText = "Opponent disconnected — game paused";
  else if (state.status === "waiting") statusText = "Waiting for opponent…";
  else if (reviewing) {
    statusText = ply === 0 ? "Reviewing the starting position" : `Reviewing after ${state.moves[ply - 1]}`;
  } else if (state.status === "ended") statusText = state.result || "Game over";
  else if (state.vsAi && state.turn === "b") statusText = "Bot is thinking…";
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

  const captures = summarizeCaptures(state.moves.slice(0, ply));
  const shownTurn = reviewing ? boardState.turn : state.turn;
  const shownPlaying = state.status === "playing" && !state.paused && !reviewing;
  const topCaptures = topIsBlack ? captures.byBlack : captures.byWhite;
  const bottomCaptures = topIsBlack ? captures.byWhite : captures.byBlack;
  const topLead = topIsBlack ? captures.blackLead : captures.whiteLead;
  const bottomLead = topIsBlack ? captures.whiteLead : captures.blackLead;

  return (
    <div className="game-room">
      <div className="game-bg" aria-hidden />

      <header className="game-header">
        <div className="brand-mini">Chessly</div>
        <div className="header-chips">
          <div className="room-chip time-chip-badge" title="Time control">
            <span>Clock</span>
            <strong>{tcLabel}</strong>
          </div>
          {state.vsAi && (
            <div className="room-chip" title="Playing the computer">
              <span>Mode</span>
              <strong>vs AI · {state.aiDifficulty ?? "medium"}</strong>
            </div>
          )}
          {state.rated && (
            <div className="room-chip" title="Rated match">
              <span>Rated</span>
              <strong>
                {white?.rating ?? "—"} vs {black?.rating ?? "—"}
              </strong>
            </div>
          )}
          {!state.vsAi && (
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
          )}
          <label className="room-chip theme-chip" title="Board theme">
            <span>Theme</span>
            <select
              value={boardTheme}
              onChange={(e) => {
                const next = e.target.value as BoardThemeId;
                setBoardTheme(next);
                saveBoardTheme(next);
              }}
              aria-label="Board theme"
            >
              {BOARD_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="room-chip theme-chip" title="Piece set">
            <span>Pieces</span>
            <select
              value={pieceSet}
              onChange={(e) => {
                const next = e.target.value as PieceSetId;
                setPieceSet(next);
                savePieceSet(next);
              }}
              aria-label="Piece set"
            >
              {PIECE_SETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <SoundControl
          muted={muted}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            setMutedUi(next);
          }}
        />
        <button
          type="button"
          className="leave-btn"
          onClick={onToggleColorMode}
          aria-pressed={colorMode === "dark"}
          title={colorMode === "dark" ? "Switch to light mode (D)" : "Switch to dark mode (D)"}
        >
          {colorMode === "dark" ? "Light" : "Dark"}
        </button>
        <button
          type="button"
          className="leave-btn"
          onClick={() => setShortcutsOpen(true)}
          title="Keyboard shortcuts (?)"
          aria-haspopup="dialog"
        >
          Keys
        </button>
        <button
          type="button"
          className="leave-btn"
          onClick={requestLeave}
          aria-expanded={needsLeaveConfirm ? confirmLeave : undefined}
        >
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

      {confirmResign && (
        <div className="banner danger" role="dialog" aria-label="Confirm resign">
          <span>Resign this game?</span>
          <div className="banner-actions">
            <button
              type="button"
              className="ghost-btn danger"
              onClick={() => {
                setConfirmResign(false);
                onResign();
              }}
            >
              Resign
            </button>
            <button type="button" className="ghost-btn" onClick={() => setConfirmResign(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {reviewing && (
        <div className="banner review" role="status">
          <span>
            {state.status === "playing"
              ? "Viewing an earlier position. The live game is still going."
              : "Replaying this match."}
          </span>
          <button type="button" className="ghost-btn" onClick={() => goToPly(livePly)}>
            {state.status === "playing" ? "Back to live" : "Back to final position"}
          </button>
        </div>
      )}

      {confirmLeave && (
        <div className="banner danger" role="dialog" aria-label="Confirm leave">
          <span>Leave this game? Your seat will be given up.</span>
          <div className="banner-actions">
            <button
              type="button"
              className="ghost-btn danger"
              onClick={() => {
                setConfirmLeave(false);
                onLeave();
              }}
            >
              Leave
            </button>
            <button type="button" className="ghost-btn" onClick={() => setConfirmLeave(false)}>
              Stay
            </button>
          </div>
        </div>
      )}

      {incomingTakeback && (
        <div className="banner draw" role="dialog" aria-label="Takeback offer">
          <span>Opponent wants a takeback</span>
          <div className="banner-actions">
            <button type="button" className="ghost-btn" onClick={onRequestTakeback}>
              Accept
            </button>
            <button type="button" className="ghost-btn danger" onClick={onDeclineTakeback}>
              Decline
            </button>
          </div>
        </div>
      )}

      <div className={`game-layout ${videoAvailable ? "with-video" : ""}`}>
        {videoAvailable && (
          <aside className="video-rail">
            <VideoCall
              available={videoAvailable}
              status={video.status}
              error={video.error}
              incomingName={video.incomingName}
              localStream={video.localStream}
              remoteStream={video.remoteStream}
              micOn={video.micOn}
              camOn={video.camOn}
              onStart={() => void video.startCall()}
              onAccept={() => void video.acceptCall()}
              onDecline={video.declineCall}
              onHangup={video.hangup}
              onToggleMic={video.toggleMic}
              onToggleCam={video.toggleCam}
            />
          </aside>
        )}

        <main className="board-panel">
          <div className="board-with-eval">
            <EvalBar fen={boardState.fen} active={showEval} orientation={boardOrientation} />
            <ChessBoard
              ref={boardRef}
              state={boardState}
              myColor={myColor}
              isSpectator={isSpectator}
              onMove={onMove}
              theme={boardTheme}
              pieceSet={pieceSet}
              orientation={boardOrientation}
              preview={reviewing}
            />
          </div>
        </main>

        <aside className="side-panel info-panel">
          <PlayerCard
            label={topIsBlack ? "Black" : "White"}
            name={(topIsBlack ? black : white)?.name || "Waiting…"}
            active={shownPlaying && shownTurn === (topIsBlack ? "b" : "w")}
            you={myColor === (topIsBlack ? "b" : "w")}
            connected={(topIsBlack ? black : white)?.connected ?? false}
            present={!!(topIsBlack ? black : white)}
            clockMs={topIsBlack ? clocks.b : clocks.w}
            showClock={state.status !== "waiting"}
            rating={(topIsBlack ? black : white)?.rating}
            ratingDelta={
              state.status === "ended" && state.ratingDelta
                ? state.ratingDelta[topIsBlack ? "b" : "w"]
                : null
            }
            captured={topCaptures}
            materialLead={topLead}
            pieceSet={pieceSet}
          />
          <MoveList
            pairs={movePairs}
            endRef={movesEndRef}
            activeRef={activeMoveRef}
            ply={ply}
            livePly={livePly}
            replaying={replaying}
            onSelect={goToPly}
            onTogglePlay={toggleReplay}
          />
          <PlayerCard
            label={topIsBlack ? "White" : "Black"}
            name={(topIsBlack ? white : black)?.name || "Waiting…"}
            active={shownPlaying && shownTurn === (topIsBlack ? "w" : "b")}
            you={myColor === (topIsBlack ? "w" : "b")}
            connected={(topIsBlack ? white : black)?.connected ?? false}
            present={!!(topIsBlack ? white : black)}
            clockMs={topIsBlack ? clocks.w : clocks.b}
            showClock={state.status !== "waiting"}
            rating={(topIsBlack ? white : black)?.rating}
            ratingDelta={
              state.status === "ended" && state.ratingDelta
                ? state.ratingDelta[topIsBlack ? "w" : "b"]
                : null
            }
            captured={bottomCaptures}
            materialLead={bottomLead}
            pieceSet={pieceSet}
          />
          <GameChat
            ref={chatRef}
            messages={chatMessages}
            myColor={myColor}
            disabled={!connected}
            onSend={onSendChat}
          />
        </aside>
      </div>

      <VoiceReview
        available={state.status === "ended" && state.moves.length > 0}
        moves={state.moves}
        result={state.result}
        roomId={state.roomId}
        muted={muted}
        startSignal={voiceReviewSignal}
        onShowPly={goToPly}
      />

      <footer className="game-footer">
        <div className="status-block">
          <p key={statusText} className={`status-main ${boardState.inCheck && !state.paused ? "check" : ""}`}>
            {statusText}
          </p>
          <p className="status-sub">{youLabel}</p>
          {myDrawOffer && <p className="status-sub">Draw offer sent — waiting…</p>}
          {myTakebackOffer && <p className="status-sub">Takeback requested — waiting…</p>}
          {rematchWaiting && <p className="status-sub">Opponent wants a rematch</p>}
          {myRematchVote && state.status === "ended" && (
            <p className="status-sub">Waiting for opponent to rematch…</p>
          )}
          {state.status === "ended" && state.ratingDelta && myColor && (
            <p className="status-sub rating-result">
              Elo {state.players.find((p) => p.color === myColor)?.rating ?? "—"}{" "}
              ({state.ratingDelta[myColor] >= 0 ? "+" : ""}
              {state.ratingDelta[myColor]})
            </p>
          )}
          {state.status === "ended" && state.vsAi && (
            <p className="status-sub">Practice games do not change Elo.</p>
          )}
          {gameAborted && !state.vsAi && (
            <p className="status-sub">Aborted games do not change Elo.</p>
          )}
          {error && <p className="status-error">{error}</p>}
        </div>

        <div className="game-actions">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => setFlipped((v) => !v)}
            aria-pressed={flipped}
            title="Flip board (F)"
          >
            Flip board
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => void copyPgn()}
            disabled={state.moves.length === 0}
            title="Copy PGN (P)"
          >
            {copied === "pgn" ? "PGN copied" : "Copy PGN"}
          </button>
          {!isSpectator && state.status === "playing" && !state.paused && (
            <>
              <button
                type="button"
                className="ghost-btn"
                onClick={onRequestTakeback}
                disabled={!!myTakebackOffer || state.moves.length === 0}
              >
                {myTakebackOffer ? "Takeback sent" : "Takeback"}
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={onOfferDraw}
                disabled={!!myDrawOffer}
              >
                {myDrawOffer ? "Draw offered" : "Offer draw"}
              </button>
            </>
          )}
          {canAbort && (
            <button type="button" className="ghost-btn danger" onClick={onAbort}>
              Abort
            </button>
          )}
          {canResign && (
            <button
              type="button"
              className="ghost-btn danger"
              onClick={() => {
                setConfirmLeave(false);
                setConfirmResign(true);
              }}
              aria-expanded={confirmResign}
            >
              Resign
            </button>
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

      {shortcutsOpen && (
        <div
          className="shortcut-overlay"
          role="presentation"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="shortcut-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard shortcuts"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="shortcut-head">
              <h2>Keyboard shortcuts</h2>
              <button type="button" className="ghost-btn" onClick={() => setShortcutsOpen(false)}>
                Close
              </button>
            </div>
            <ul className="shortcut-list">
              {SHORTCUTS.map((item) => (
                <li key={item.keys}>
                  <kbd>{item.keys}</kbd>
                  <span>{item.action}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

const PIECE_NAMES: Record<CapturedPiece["type"], string> = {
  q: "queen",
  r: "rook",
  b: "bishop",
  n: "knight",
  p: "pawn",
};

function PlayerCard({
  label,
  name,
  active,
  you,
  connected,
  present,
  clockMs,
  showClock,
  rating,
  ratingDelta,
  captured,
  materialLead,
  pieceSet,
}: {
  label: string;
  name: string;
  active: boolean;
  you: boolean;
  connected: boolean;
  present: boolean;
  clockMs: number;
  showClock: boolean;
  rating?: number;
  ratingDelta: number | null;
  captured: CapturedPiece[];
  materialLead: number;
  pieceSet: PieceSetId;
}) {
  const low = clockMs > 0 && clockMs < 30_000;
  const flat = clockMs <= 0;
  const showCaptures = captured.length > 0 || materialLead > 0;
  const captureLabel = captured
    .map((piece) => `${piece.color === "w" ? "white" : "black"} ${PIECE_NAMES[piece.type]}`)
    .join(", ");

  return (
    <div
      className={`player-card ${active ? "active" : ""} ${you ? "you" : ""} ${
        present && !connected ? "offline" : ""
      }`}
    >
      <div className="player-meta">
        <span className="player-color">{label}</span>
        <span className="player-name">{name}</span>
        {you && <span className="you-badge">You</span>}
        {present && !connected && <span className="offline-badge">Offline</span>}
        {typeof rating === "number" && (
          <span className="player-rating">
            {rating}
            {ratingDelta != null && (
              <span className={ratingDelta >= 0 ? "rating-up" : "rating-down"}>
                {" "}
                {ratingDelta >= 0 ? "+" : ""}
                {ratingDelta}
              </span>
            )}
          </span>
        )}
      </div>
      {showClock && (
        <div
          className={`player-clock ${active ? "ticking" : ""} ${low ? "low" : ""} ${flat ? "flat" : ""}`}
          aria-label={`${label} clock`}
        >
          {formatClock(clockMs)}
        </div>
      )}
      {showCaptures && (
        <div
          className="captured-row"
          aria-label={
            captured.length
              ? `Captured ${captureLabel}${materialLead > 0 ? `, material +${materialLead}` : ""}`
              : `Material +${materialLead}`
          }
        >
          {captured.map((piece, index) => (
            <span className="captured-piece" key={`${piece.color}-${piece.type}-${index}`} title={PIECE_NAMES[piece.type]}>
              <ChessPiece type={piece.type} color={piece.color} pieceSet={pieceSet} />
            </span>
          ))}
          {materialLead > 0 && <span className="material-lead">+{materialLead}</span>}
        </div>
      )}
      {active && <span className="turn-pulse" aria-hidden />}
    </div>
  );
}

function MoveList({
  pairs,
  endRef,
  activeRef,
  ply,
  livePly,
  replaying,
  onSelect,
  onTogglePlay,
}: {
  pairs: { num: number; white?: string; black?: string }[];
  endRef: RefObject<HTMLLIElement | null>;
  activeRef: RefObject<HTMLButtonElement | null>;
  ply: number;
  livePly: number;
  replaying: boolean;
  onSelect: (ply: number) => void;
  onTogglePlay: () => void;
}) {
  const canReplay = livePly > 0;
  const activeIndex = ply - 1;

  return (
    <div className="move-list" aria-label="Move history">
      <div className="move-list-head">
        <h2 className="move-list-title">Moves</h2>
        <span className="move-list-count">
          {livePly === 0 ? "Start" : `${ply} / ${livePly}`}
        </span>
      </div>
      <div className="replay-controls" role="group" aria-label="Replay controls">
        <button type="button" onClick={() => onSelect(0)} disabled={!canReplay || ply === 0} aria-label="Go to start">
          |◀
        </button>
        <button type="button" onClick={() => onSelect(ply - 1)} disabled={!canReplay || ply === 0} aria-label="Previous move">
          ◀
        </button>
        <button
          type="button"
          className="replay-play"
          onClick={onTogglePlay}
          disabled={!canReplay}
          aria-label={replaying ? "Pause replay" : "Play moves"}
          aria-pressed={replaying}
        >
          {replaying ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={() => onSelect(ply + 1)}
          disabled={!canReplay || ply >= livePly}
          aria-label="Next move"
        >
          ▶
        </button>
        <button
          type="button"
          onClick={() => onSelect(livePly)}
          disabled={!canReplay || ply >= livePly}
          aria-label="Go to latest move"
        >
          ▶|
        </button>
      </div>
      {pairs.length === 0 ? (
        <p className="move-list-empty">No moves yet</p>
      ) : (
        <ol className="move-list-rows">
          {pairs.map((pair, idx) => {
            const whitePly = idx * 2 + 1;
            const blackPly = idx * 2 + 2;
            return (
              <li
                key={pair.num}
                className="move-row"
                ref={idx === pairs.length - 1 ? endRef : undefined}
              >
                <span className="move-num">{pair.num}.</span>
                {pair.white ? (
                  <button
                    type="button"
                    className={`move-san ${activeIndex === whitePly - 1 ? "active" : ""}`}
                    ref={activeIndex === whitePly - 1 ? activeRef : undefined}
                    aria-current={activeIndex === whitePly - 1 ? "true" : undefined}
                    onClick={() => onSelect(whitePly)}
                  >
                    {pair.white}
                  </button>
                ) : (
                  <span className="move-san" />
                )}
                {pair.black ? (
                  <button
                    type="button"
                    className={`move-san ${activeIndex === blackPly - 1 ? "active" : ""}`}
                    ref={activeIndex === blackPly - 1 ? activeRef : undefined}
                    aria-current={activeIndex === blackPly - 1 ? "true" : undefined}
                    onClick={() => onSelect(blackPly)}
                  >
                    {pair.black}
                  </button>
                ) : (
                  <span className="move-san" />
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
