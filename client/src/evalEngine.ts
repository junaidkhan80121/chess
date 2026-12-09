import { Chess, type Move } from "chess.js";

const PIECE_VALUE: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluate(chess: Chess): number {
  if (chess.isCheckmate()) return chess.turn() === "w" ? -100000 : 100000;
  if (chess.isDraw()) return 0;

  let score = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const value = PIECE_VALUE[cell.type] ?? 0;
      score += cell.color === "w" ? value : -value;
    }
  }

  // Tiny mobility nudge
  const turn = chess.turn();
  const mobility = chess.moves().length;
  score += turn === "w" ? mobility : -mobility;
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const capA = a.captured ? PIECE_VALUE[a.captured] : 0;
    const capB = b.captured ? PIECE_VALUE[b.captured] : 0;
    return capB - capA;
  });
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean
): number {
  if (depth === 0 || chess.isGameOver()) return evaluate(chess);

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      best = Math.max(best, minimax(chess, depth - 1, alpha, beta, false));
      chess.undo();
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const move of moves) {
    chess.move(move);
    best = Math.min(best, minimax(chess, depth - 1, alpha, beta, true));
    chess.undo();
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

/** Centipawn-ish score from White's perspective. */
export function analyzeFen(fen: string, depth = 2): number {
  const chess = new Chess(fen);
  return minimax(chess, depth, -Infinity, Infinity, chess.turn() === "w");
}

/** Map score to 0..1 fill where 1 = White winning completely. */
export function scoreToWhiteShare(score: number): number {
  // Logistic squash around ±800 cp
  const t = 1 / (1 + Math.exp(-score / 400));
  return Math.min(0.98, Math.max(0.02, t));
}

export function formatEval(score: number): string {
  if (score >= 90000) return "M";
  if (score <= -90000) return "-M";
  const pawns = score / 100;
  const abs = Math.abs(pawns);
  const text = abs >= 10 ? abs.toFixed(0) : abs.toFixed(1);
  return pawns > 0 ? `+${text}` : pawns < 0 ? `-${text}` : "0.0";
}
