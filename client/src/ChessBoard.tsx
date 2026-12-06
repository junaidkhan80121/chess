import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { Chess, type Square } from "chess.js";
import { ChessPiece, pieceLabel } from "./pieces";
import type { BoardThemeId } from "./boardThemes";
import type { Color, RoomState } from "./types";
import "./ChessBoard.css";

interface Props {
  state: RoomState;
  myColor: Color | null;
  isSpectator: boolean;
  onMove: (from: string, to: string, promotion?: string) => Promise<{ ok: boolean }>;
  theme?: BoardThemeId;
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

export function ChessBoard({ state, myColor, isSpectator, onMove, theme = "walnut" }: Props) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [moving, setMoving] = useState(false);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const chess = useMemo(() => new Chess(state.fen), [state.fen]);
  const orientation: Color = myColor || "w";

  const ranks = orientation === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files =
    orientation === "w"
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
    !state.paused &&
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
    setDragOver(null);
    try {
      await onMove(from, to, promotion);
    } finally {
      setMoving(false);
      setPendingPromotion(null);
    }
  }

  function tryMoveOrPromo(from: string, to: string) {
    const movingPiece = boardMap.get(from);
    const isPromo =
      movingPiece?.type === "p" &&
      ((movingPiece.color === "w" && to[1] === "8") ||
        (movingPiece.color === "b" && to[1] === "1"));

    if (isPromo) {
      setSelected(from);
      setPendingPromotion({ from, to });
      return;
    }

    void attemptMove(from, to);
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
        tryMoveOrPromo(selected, sq);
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

  function onPieceDragStart(e: DragEvent, sq: string) {
    if (!canInteract || pendingPromotion) {
      e.preventDefault();
      return;
    }
    const piece = boardMap.get(sq);
    if (!piece || piece.color !== myColor) {
      e.preventDefault();
      return;
    }
    setSelected(sq);
    e.dataTransfer.setData("text/plain", sq);
    e.dataTransfer.effectAllowed = "move";
  }

  function onSquareDragOver(e: DragEvent, sq: string) {
    if (!selected || !legalTargets.has(sq)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOver(sq);
  }

  function onSquareDrop(e: DragEvent, sq: string) {
    e.preventDefault();
    const from = e.dataTransfer.getData("text/plain") || selected;
    setDragOver(null);
    if (!from || !canInteract) return;
    const moves = chess.moves({ square: from as Square, verbose: true });
    if (!moves.some((m) => m.to === sq)) return;
    tryMoveOrPromo(from, sq);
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

  const isEnPassant = !!(lastMove?.flags?.includes("e") || lastMove?.capturedSquare);
  const ghostSquare = isEnPassant
    ? lastMove?.capturedSquare || null
    : lastMove?.captured
      ? lastTo
      : null;

  const ghost = useMemo(() => {
    if (!shouldSlide || !lastMove?.captured || !ghostSquare) return null;
    const attacker = lastTo ? boardMap.get(lastTo) : null;
    if (!attacker && !isEnPassant) return null;
    const attackerColor = attacker?.color ?? (state.turn === "w" ? "b" : "w");
    return {
      square: ghostSquare,
      type: lastMove.captured as PieceType,
      color: (attackerColor === "w" ? "b" : "w") as Color,
    };
  }, [shouldSlide, lastMove, ghostSquare, lastTo, boardMap, isEnPassant, state.turn]);

  const isCaptureFx = shouldSlide && !!lastMove?.captured;
  const fxSquare = lastTo;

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

  function ariaForSquare(sq: string): string {
    const piece = boardMap.get(sq);
    const parts = [sq];
    if (piece) parts.push(pieceLabel(piece.type, piece.color));
    if (selected === sq) parts.push("selected");
    if (legalTargets.has(sq)) parts.push(piece ? "capture" : "legal move");
    if (checkedKingSquare === sq) parts.push("in check");
    return parts.join(", ");
  }

  return (
    <div className="board-wrap" data-theme={theme}>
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
            const showGhost = ghost && ghost.square === sq;
            const showFx = isCaptureFx && (sq === fxSquare || (isEnPassant && sq === ghost?.square));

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
                  dragOver === sq && "drag-over",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => onSquareDragOver(e, sq)}
                onDragLeave={() => setDragOver((cur) => (cur === sq ? null : cur))}
                onDrop={(e) => onSquareDrop(e, sq)}
                disabled={!canInteract && !isSpectator}
                aria-label={ariaForSquare(sq)}
              >
                {fi === 0 && <span className="coord rank">{rank}</span>}
                {ri === 7 && <span className="coord file">{file}</span>}
                {isTarget && !piece && <span className="dot" />}
                {showFx && sq === fxSquare && (
                  <span key={`fx-${moveKey}`} className="capture-fx" aria-hidden>
                    {showGhost && !isEnPassant && ghost && (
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
                {isEnPassant && showGhost && ghost && (
                  <span key={`ep-${moveKey}`} className="capture-fx ep-ghost" aria-hidden>
                    <span className="victim-half victim-top">
                      <ChessPiece type={ghost.type} color={ghost.color} />
                    </span>
                    <span className="victim-half victim-bottom">
                      <ChessPiece type={ghost.type} color={ghost.color} />
                    </span>
                    <span className="fx-flash" />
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
                    draggable={!!isMovable}
                    onDragStart={(e) => onPieceDragStart(e, sq)}
                    onDragEnd={() => setDragOver(null)}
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
