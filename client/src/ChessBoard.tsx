import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Chess, type Square } from "chess.js";
import { ChessPiece, type PieceType } from "./pieces";
import type { Color, RoomState } from "./types";
import "./ChessBoard.css";

interface Props {
  state: RoomState;
  myColor: Color | null;
  isSpectator: boolean;
  onMove: (from: string, to: string, promotion?: string) => Promise<{ ok: boolean }>;
}

interface BoardPiece {
  type: PieceType;
  color: Color;
}

interface FlightAnim {
  id: string;
  from: string;
  to: string;
  victimSq: string | null;
  piece: BoardPiece;
  isCapture: boolean;
  dx: number;
  dy: number;
}

function squareTone(file: number, rank: number): "light" | "dark" {
  return (file + rank) % 2 === 0 ? "dark" : "light";
}

function fenToMap(fen: string): Map<string, BoardPiece> {
  const chess = new Chess(fen);
  const map = new Map<string, BoardPiece>();
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell) map.set(cell.square, { type: cell.type as PieceType, color: cell.color });
    }
  }
  return map;
}

function mapBeforeMove(fen: string, move: NonNullable<RoomState["lastMove"]>): Map<string, BoardPiece> {
  const after = fenToMap(fen);
  const landed = after.get(move.to);
  if (!landed) return after;

  const before = new Map(after);
  before.delete(move.to);

  const moverType: PieceType = move.promotion ? "p" : landed.type;
  before.set(move.from, { type: moverType, color: landed.color });

  if (move.captured) {
    const fromFile = move.from.charCodeAt(0);
    const toFile = move.to.charCodeAt(0);
    const fromRank = Number(move.from[1]);
    const toRank = Number(move.to[1]);
    const isEp =
      move.captured === "p" &&
      Math.abs(fromFile - toFile) === 1 &&
      Math.abs(fromRank - toRank) === 1 &&
      moverType === "p";

    const victimSq = isEp ? `${move.to[0]}${move.from[1]}` : move.to;
    before.set(victimSq, {
      type: move.captured as PieceType,
      color: landed.color === "w" ? "b" : "w",
    });
  }

  // Castling: also move the rook back (chess.js puts king on to, rook already relocated in fen)
  if (move.san === "O-O" || move.san === "O-O-O") {
    const rank = landed.color === "w" ? "1" : "8";
    if (move.san === "O-O") {
      before.delete(`f${rank}`);
      before.set(`h${rank}`, { type: "r", color: landed.color });
    } else {
      before.delete(`d${rank}`);
      before.set(`a${rank}`, { type: "r", color: landed.color });
    }
  }

  return before;
}

export function ChessBoard({ state, myColor, isSpectator, onMove }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const [moving, setMoving] = useState(false);
  const [flight, setFlight] = useState<FlightAnim | null>(null);
  const [displayMap, setDisplayMap] = useState(() => fenToMap(state.fen));
  /** Only mark a move done after its animation finishes (avoids Strict Mode skipping the fight). */
  const doneMoveKeys = useRef<Set<string>>(new Set());

  const chess = useMemo(() => new Chess(state.fen), [state.fen]);
  const orientation: Color = myColor || "w";
  const ranks = orientation === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files =
    orientation === "w"
      ? ["a", "b", "c", "d", "e", "f", "g", "h"]
      : ["h", "g", "f", "e", "d", "c", "b", "a"];

  useEffect(() => {
    const move = state.lastMove;
    if (!move) {
      doneMoveKeys.current.clear();
      setFlight(null);
      setDisplayMap(fenToMap(state.fen));
      return;
    }

    const key = `${move.san}:${move.from}:${move.to}`;
    if (doneMoveKeys.current.has(key)) {
      setDisplayMap(fenToMap(state.fen));
      setFlight(null);
      return;
    }

    const before = mapBeforeMove(state.fen, move);
    const mover = before.get(move.from);
    if (!mover) {
      doneMoveKeys.current.add(key);
      setDisplayMap(fenToMap(state.fen));
      return;
    }

    const fromIdx = { file: files.indexOf(move.from[0]), rank: ranks.indexOf(Number(move.from[1])) };
    const toIdx = { file: files.indexOf(move.to[0]), rank: ranks.indexOf(Number(move.to[1])) };

    const staging = new Map(before);
    staging.delete(move.from);
    setDisplayMap(staging);

    const isCapture = !!move.captured;
    let victimSq: string | null = null;
    if (isCapture) {
      const fromFile = move.from.charCodeAt(0);
      const toFile = move.to.charCodeAt(0);
      const fromRank = Number(move.from[1]);
      const toRank = Number(move.to[1]);
      const isEp =
        move.captured === "p" &&
        mover.type === "p" &&
        Math.abs(fromFile - toFile) === 1 &&
        Math.abs(fromRank - toRank) === 1;
      victimSq = isEp ? `${move.to[0]}${move.from[1]}` : move.to;
    }

    setFlight({
      id: key,
      from: move.from,
      to: move.to,
      victimSq,
      piece: mover,
      isCapture,
      dx: toIdx.file - fromIdx.file,
      dy: toIdx.rank - fromIdx.rank,
    });

    const duration = isCapture ? 2500 : 420;
    let cancelled = false;
    const t = window.setTimeout(() => {
      if (cancelled) return;
      doneMoveKeys.current.add(key);
      setFlight(null);
      setDisplayMap(fenToMap(state.fen));
    }, duration);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [state.lastMove, state.fen, orientation]); // eslint-disable-line react-hooks/exhaustive-deps

  const legalTargets = useMemo(() => {
    if (!selected) return new Set<string>();
    return new Set(chess.moves({ square: selected as Square, verbose: true }).map((m) => m.to));
  }, [chess, selected]);

  const animating = !!flight;
  const canInteract =
    !isSpectator && !animating && !moving && state.status === "playing" && myColor === state.turn;

  async function attemptMove(from: string, to: string, promotion?: string) {
    setMoving(true);
    setSelected(null);
    try {
      await onMove(from, to, promotion);
    } finally {
      setMoving(false);
      setPendingPromotion(null);
    }
  }

  function handleSquareClick(sq: string) {
    if (!canInteract || pendingPromotion) return;
    const piece = displayMap.get(sq);

    if (selected) {
      if (selected === sq) {
        setSelected(null);
        return;
      }
      if (legalTargets.has(sq)) {
        const movingPiece = displayMap.get(selected);
        const isPromo =
          movingPiece?.type === "p" &&
          ((movingPiece.color === "w" && sq[1] === "8") || (movingPiece.color === "b" && sq[1] === "1"));
        if (isPromo) {
          setPendingPromotion({ from: selected, to: sq });
          return;
        }
        void attemptMove(selected, sq);
        return;
      }
      if (piece && piece.color === myColor) {
        setSelected(sq);
        return;
      }
      setSelected(null);
      return;
    }

    if (piece && piece.color === myColor) setSelected(sq);
  }

  const lastFrom = state.lastMove?.from;
  const lastTo = state.lastMove?.to;

  return (
    <div className="board-wrap">
      <div
        className={`board ${orientation === "b" ? "flipped" : ""} ${flight?.isCapture ? "capturing" : ""}`}
        role="grid"
        aria-label="Chess board"
      >
        {ranks.map((rank, ri) =>
          files.map((file, fi) => {
            const sq = `${file}${rank}`;
            const piece = displayMap.get(sq);
            const isSelected = selected === sq;
            const isTarget = legalTargets.has(sq);
            const isLast = !flight && (sq === lastFrom || sq === lastTo);
            const isCaptureTarget = isTarget && !!piece;
            const isFlightFrom = flight?.from === sq;
            const isVictimSquare = !!flight?.victimSq && flight.victimSq === sq && !!piece;

            return (
              <button
                key={sq}
                type="button"
                className={[
                  "square",
                  squareTone(fi, ri),
                  isSelected && "selected",
                  isLast && "last-move",
                  isTarget && "legal",
                  isCaptureTarget && "capture-target",
                  isVictimSquare && "strike-square",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => handleSquareClick(sq)}
                disabled={!canInteract && !isSpectator}
                aria-label={sq}
              >
                {fi === 0 && <span className="coord rank">{rank}</span>}
                {ri === 7 && <span className="coord file">{file}</span>}
                {isTarget && !piece && <span className="dot" />}

                {piece && !isFlightFrom && (
                  <span className={`piece ${isVictimSquare ? "piece-victim" : "piece-idle"}`}>
                    <ChessPiece type={piece.type} color={piece.color} />
                    {isVictimSquare && (
                      <>
                        <span className="slash-fx" aria-hidden />
                        <span className="impact-ring" aria-hidden />
                        <span className="spark-burst" aria-hidden>
                          {Array.from({ length: 8 }, (_, i) => (
                            <i key={i} style={{ "--i": i } as CSSProperties} />
                          ))}
                        </span>
                      </>
                    )}
                  </span>
                )}

                {isFlightFrom && flight && (
                  <span
                    className={`piece piece-flight ${flight.isCapture ? "piece-flight-attack" : "piece-flight-move"}`}
                    style={{ "--dx": flight.dx, "--dy": flight.dy } as CSSProperties}
                  >
                    <ChessPiece type={flight.piece.type} color={flight.piece.color} />
                    {flight.isCapture && <span className="blade" aria-hidden />}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {pendingPromotion && (
        <div className="promo-modal" role="dialog" aria-label="Choose promotion piece">
          <p>Promote pawn</p>
          <div className="promo-options">
            {(["q", "r", "b", "n"] as const).map((p) => (
              <button
                key={p}
                type="button"
                className="promo-btn"
                onClick={() => void attemptMove(pendingPromotion.from, pendingPromotion.to, p)}
              >
                <ChessPiece type={p} color={myColor || "w"} />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="promo-cancel"
            onClick={() => {
              setPendingPromotion(null);
              setSelected(null);
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
