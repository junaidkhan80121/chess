import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { ChessPiece } from "./pieces";
import type { Color, RoomState } from "./types";
import "./ChessBoard.css";

interface Props {
  state: RoomState;
  myColor: Color | null;
  isSpectator: boolean;
  onMove: (from: string, to: string, promotion?: string) => Promise<{ ok: boolean }>;
  animating: boolean;
}

type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

function squareColor(file: number, rank: number): "light" | "dark" {
  return (file + rank) % 2 === 0 ? "dark" : "light";
}

export function ChessBoard({ state, myColor, isSpectator, onMove, animating }: Props) {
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
    !animating &&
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

  const lastFrom = state.lastMove?.from;
  const lastTo = state.lastMove?.to;

  return (
    <div className="board-wrap">
      <div className={`board ${orientation === "b" ? "flipped" : ""}`} role="grid" aria-label="Chess board">
        {ranks.map((rank, ri) =>
          files.map((file, fi) => {
            const sq = `${file}${rank}`;
            const piece = boardMap.get(sq);
            const tone = squareColor(fi, ri);
            const isSelected = selected === sq;
            const isTarget = legalTargets.has(sq);
            const isLast = sq === lastFrom || sq === lastTo;
            const isCaptureTarget = isTarget && !!piece;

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
                {piece && (
                  <span
                    className={[
                      "piece",
                      lastTo === sq && state.lastMove && "piece-land",
                    ]
                      .filter(Boolean)
                      .join(" ")}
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
