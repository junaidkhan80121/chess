import { analyzeFen } from "./evalEngine";
import { replayPositions } from "./replay";
import type { Color } from "./types";

export interface ReviewBeat {
  ply: number;
  text: string;
}

const PIECE_NAME: Record<string, string> = {
  K: "king",
  Q: "queen",
  R: "rook",
  B: "bishop",
  N: "knight",
};

function sideName(color: Color): string {
  return color === "w" ? "White" : "Black";
}

function speakSquare(square: string): string {
  return `${square[0]} ${square[1]}`;
}

/** Turn SAN into a short spoken phrase. */
export function speakSan(san: string, color: Color, moveNumber: number): string {
  const side = sideName(color);
  const mate = san.includes("#");
  const check = !mate && san.includes("+");
  let core = san.replace(/[+#?!]/g, "");
  const suffix = mate ? ", checkmate" : check ? ", check" : "";

  if (core === "O-O") return `Move ${moveNumber}. ${side} castled kingside${suffix}.`;
  if (core === "O-O-O") return `Move ${moveNumber}. ${side} castled queenside${suffix}.`;

  let promotion = "";
  if (core.includes("=")) {
    const [base, piece] = core.split("=");
    core = base;
    promotion = `, promoting to a ${PIECE_NAME[piece] ?? "queen"}`;
  }

  const capture = core.includes("x");
  const dest = core.slice(-2);
  const pieceChar = "KQRBN".includes(core[0]) ? core[0] : "";
  const piece = pieceChar ? PIECE_NAME[pieceChar] : "pawn";
  const fromFile = !pieceChar && capture ? core[0] : "";
  const subject = fromFile ? `${fromFile}-pawn` : piece;
  const verb = capture ? "takes on" : "to";

  return `Move ${moveNumber}. ${side} plays ${subject} ${verb} ${speakSquare(dest)}${promotion}${suffix}.`;
}

export function speakResult(result: string | null): string {
  if (!result) return "The game is over.";
  const text = result.trim();
  if (text.startsWith("Checkmate — ")) {
    return `${text.replace("Checkmate — ", "")} by checkmate.`;
  }
  if (text.startsWith("Time out — ")) {
    return `${text.replace("Time out — ", "")} on time.`;
  }
  if (text.includes(" resigned — ")) {
    const winner = text.split(" resigned — ")[1] ?? "the opponent";
    return `The game ended by resignation. ${winner.replace(/\.$/, "")}.`;
  }
  if (text.toLowerCase().includes("abort")) return "The game was aborted.";
  return text.endsWith(".") ? text : `${text}.`;
}

function lossForMover(before: number, after: number, mover: Color): number {
  return mover === "w" ? before - after : after - before;
}

function swingLabel(loss: number): "blunder" | "mistake" | "inaccuracy" | null {
  if (loss >= 300) return "blunder";
  if (loss >= 150) return "mistake";
  if (loss >= 80) return "inaccuracy";
  return null;
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

export async function buildGameReview(
  moves: string[],
  result: string | null,
  onProgress?: (done: number, total: number) => void
): Promise<ReviewBeat[]> {
  const positions = replayPositions(moves);
  const scores: number[] = [];

  for (let i = 0; i < positions.length; i++) {
    scores.push(analyzeFen(positions[i].fen, 2));
    onProgress?.(i + 1, positions.length);
    if (i % 2 === 1) await yieldToUi();
  }

  const moments: { ply: number; loss: number; text: string }[] = [];

  for (let ply = 1; ply < positions.length; ply++) {
    const mover: Color = ply % 2 === 1 ? "w" : "b";
    const moveNumber = Math.ceil(ply / 2);
    const san = positions[ply].lastMove?.san ?? moves[ply - 1] ?? "";
    const loss = lossForMover(scores[ply - 1], scores[ply], mover);
    const early = moveNumber < 6;
    const label = swingLabel(early ? loss - 80 : loss);
    if (!label && !san.includes("#")) continue;

    const spoken = speakSan(san, mover, moveNumber);
    let text = spoken;
    if (label === "blunder") {
      text = `${spoken} That was a blunder. The position swung sharply.`;
    } else if (label === "mistake") {
      text = `${spoken} That was a mistake.`;
    } else if (label === "inaccuracy") {
      text = `${spoken} That was inaccurate.`;
    }
    moments.push({ ply, loss: san.includes("#") ? Math.max(loss, 50) : loss, text });
  }

  moments.sort((a, b) => b.loss - a.loss);
  const picked = moments.slice(0, 4).sort((a, b) => a.ply - b.ply);

  const beats: ReviewBeat[] = [{ ply: 0, text: speakResult(result) }];

  if (picked.length === 0) {
    beats.push({
      ply: Math.max(0, positions.length - 1),
      text: "The engine did not find a major blunder. The game stayed fairly balanced.",
    });
  } else {
    beats.push({
      ply: picked[0].ply,
      text:
        picked.length === 1
          ? "Here is the turning point."
          : `Here are the ${picked.length} biggest turning points.`,
    });
    for (const moment of picked) beats.push({ ply: moment.ply, text: moment.text });
  }

  const last = positions[positions.length - 1];
  if (last?.lastMove?.san.includes("#") && !picked.some((moment) => moment.ply === positions.length - 1)) {
    const ply = positions.length - 1;
    const mover: Color = ply % 2 === 1 ? "w" : "b";
    beats.push({
      ply,
      text: speakSan(last.lastMove.san, mover, Math.ceil(ply / 2)),
    });
  }

  beats.push({
    ply: Math.max(0, positions.length - 1),
    text: "That is the review.",
  });

  return beats;
}
