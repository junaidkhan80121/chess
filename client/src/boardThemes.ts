export const BOARD_THEMES = [
  { id: "walnut", label: "Walnut" },
  { id: "emerald", label: "Emerald" },
  { id: "midnight", label: "Midnight" },
  { id: "ivory", label: "Ivory" },
  { id: "rosewood", label: "Rosewood" },
  { id: "slate", label: "Slate" },
] as const;

export type BoardThemeId = (typeof BOARD_THEMES)[number]["id"];

const STORAGE_KEY = "blade-chess-board-theme";

export function loadBoardTheme(): BoardThemeId {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (BOARD_THEMES.some((t) => t.id === saved)) return saved as BoardThemeId;
  return "walnut";
}

export function saveBoardTheme(id: BoardThemeId) {
  localStorage.setItem(STORAGE_KEY, id);
}
