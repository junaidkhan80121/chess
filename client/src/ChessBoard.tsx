import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Chess, type Square } from "chess.js";
import { ChessPiece } from "./pieces";
import type { Color, RoomState } from "./types";
import "./ChessBoard.css";

interface Props {
  state: RoomState;
  myColor: Color | null;
  isSpectator: boolean;
  onMove: (from: string, to: string, promotion?: string) => Promise<{ ok: boolean }>;
}

type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

const SPARKS = Array.from({ length: 12 }, (_, i) => ({
  angle: i * 30 + ((i * 17) % 13),
  dist: 0.45 + ((i * 7) % 5) * 0.09,
  delay: ((i * 5) % 4) * 0.02,
}));

function squareColor(file: number, rank: number): "light" | "dark" {
  return (file + rank) % 2 === 0 ? "dark" : "light";
}

export function ChessBoard({ state, myColor, isSpectator, onMove }: Props) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [moving, setMoving] = useState(false);

  const chess = useMemo(() => new Chess(state.fen), [state.fen]);
  const orientation: Color = myColor || "w";

  const ranks = orientation === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files = orientation === "w"
    ? ["a", "b", "c", "d", "e", "f", "g", "h"]
    : ["h", "g", "f", "e", "d", "c", "b", "a"];

  const legalTargets = useMemo(() => {
    if (!selected) return new Set<string>();
    const moves = chess.moves({ square: selected as Square, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, selected]);

  const canInteract =
    !isSpectator &&
    !moving &&
    state.status === "playing" &&
    myColor === state.turn;

  const boardMap = useMemo(() => {
    const map = new Map<string, { type: PieceType; color: Color }>();
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell) {
          map.set(cell.square, { type: cell.type as PieceType, color: cell.color });
        }
      }
    }
    return map;
  }, [chess]);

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

    const piece = boardMap.get(sq);

    if (selected) {
      if (selected === sq) {
        setSelected(null);
        return;
      }

      if (legalTargets.has(sq)) {
        const movingPiece = boardMap.get(selected);
        const isPromo =
          movingPiece?.type === "p" &&
          ((movingPiece.color === "w" && sq[1] === "8") ||
            (movingPiece.color === "b" && sq[1] === "1"));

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

    if (piece && piece.color === myColor) {
      setSelected(sq);
    }
  }

  const lastMove = state.lastMove;
  const lastFrom = lastMove?.from;
  const lastTo = lastMove?.to;
  const moveKey = lastMove ? `${lastMove.from}${lastMove.to}${lastMove.san}${state.fen}` : null;
  const [initialMoveKey] = useState(moveKey);
  const shouldSlide = !!moveKey && moveKey !== initialMoveKey;

  const slides = new Map<string, { dx: number; dy: number }>();
  if (shouldSlide && lastMove) {
    const pos = (sq: string) => ({
      col: files.indexOf(sq[0]),
      row: ranks.indexOf(Number(sq[1])),
    });
    const addSlide = (from: string, to: string) => {
      const a = pos(from);
      const b = pos(to);
      slides.set(to, { dx: a.col - b.col, dy: a.row - b.row });
    };
    addSlide(lastMove.from, lastMove.to);
    const rank = lastMove.to[1];
    if (lastMove.san.startsWith("O-O-O")) addSlide(`a${rank}`, `d${rank}`);
    else if (lastMove.san.startsWith("O-O")) addSlide(`h${rank}`, `f${rank}`);
  }

  const ghost = useMemo(() => {
    if (!shouldSlide || !lastMove?.captured || !lastTo) return null;
    const attacker = boardMap.get(lastTo);
    if (!attacker) return null;
    const promoRank = attacker.color === "w" ? "6" : "3";
    // En passant removes a pawn from another square; we can't tell it apart here.
    if (attacker.type === "p" && lastMove.captured === "p" && lastTo[1] === promoRank) return null;
    return {
      type: lastMove.captured as PieceType,
      color: (attacker.color === "w" ? "b" : "w") as Color,
    };
  }, [shouldSlide, lastMove, lastTo, boardMap]);

  const isCaptureFx = shouldSlide && !!lastMove?.captured;

  useEffect(() => {
    if (!isCaptureFx || !boardRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    boardRef.current.animate(
      [
        { transform: "translate(0, 0)" },
        { transform: "translate(-5px, 3px)" },
        { transform: "translate(4px, -3px)" },
        { transform: "translate(-3px, 1px)" },
        { transform: "translate(2px, -1px)" },
        { transform: "translate(0, 0)" },
      ],
      { duration: 320, delay: 240, easing: "ease-out" }
    );
  }, [isCaptureFx, moveKey]);

  const checkedKingSquare = useMemo(() => {
    if (!state.inCheck) return null;
    for (const [sq, p] of boardMap) {
      if (p.type === "k" && p.color === state.turn) return sq;
    }
    return null;
  }, [state.inCheck, state.turn, boardMap]);

  return (
    <div className="board-wrap">
      <div
        ref={boardRef}
        className={`board ${orientation === "b" ? "flipped" : ""}`}
        role="grid"
        aria-label="Chess board"
      >
        {ranks.map((rank, ri) =>
          files.map((file, fi) => {
            const sq = `${file}${rank}`;
            const piece = boardMap.get(sq);
            const tone = squareColor(fi, ri);
            const isSelected = selected === sq;
            const isTarget = legalTargets.has(sq);
            const isLast = sq === lastFrom || sq === lastTo;
            const isCaptureTarget = isTarget && !!piece;
            const slide = piece ? slides.get(sq) : undefined;
            const isMovable = canInteract && piece?.color === myColor;

            return (
              <button
                key={sq}
                type="button"
                className={[
                  "square",
                  tone,
                  isSelected && "selected",
                  isLast && "last-move",
                  isTarget && "legal",
                  isCaptureTarget && "capture-target",
                  isMovable && "movable",
                  slide && "slide-dest",
                  checkedKingSquare === sq && "in-check",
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
                {isCaptureFx && sq === lastTo && (
                  <span key={`fx-${moveKey}`} className="capture-fx" aria-hidden>
                    {ghost && (
                      <>
                        <span className="victim-half victim-top">
                          <ChessPiece type={ghost.type} color={ghost.color} />
                        </span>
                        <span className="victim-half victim-bottom">
                          <ChessPiece type={ghost.type} color={ghost.color} />
                        </span>
                      </>
                    )}
                    <span className="fx-flash" />
                    <span className="fx-ring" />
                    <span className="fx-slash" />
                    {SPARKS.map((s, i) => (
                      <span
                        key={i}
                        className="fx-spark"
                        style={
                          {
                            "--angle": `${s.angle}deg`,
                            "--dist": s.dist,
                            "--delay": `${s.delay}s`,
                          } as CSSProperties
                        }
                      />
                    ))}
                  </span>
                )}
                {piece && (
                  <span
                    key={slide ? `slide-${moveKey}` : "static"}
                    className={
                      slide
                        ? `piece ${isCaptureFx && sq === lastTo ? "piece-strike" : "piece-slide"}`
                        : "piece"
                    }
                    style={
                      slide
                        ? ({ "--dx": slide.dx, "--dy": slide.dy } as CSSProperties)
                        : undefined
                    }
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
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
                onClick={() =>
                  void attemptMove(pendingPromotion.from, pendingPromotion.to, p)
                }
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
