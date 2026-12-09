export const PIECE_SETS = [
  { id: "classic", label: "Classic" },
  { id: "modern", label: "Modern" },
  { id: "mono", label: "Mono" },
] as const;

export type PieceSetId = (typeof PIECE_SETS)[number]["id"];

const STORAGE_KEY = "blade-chess-piece-set";

export function loadPieceSet(): PieceSetId {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (PIECE_SETS.some((s) => s.id === saved)) return saved as PieceSetId;
  return "classic";
}

export function savePieceSet(id: PieceSetId) {
  localStorage.setItem(STORAGE_KEY, id);
}
