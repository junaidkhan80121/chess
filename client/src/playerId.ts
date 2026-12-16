const KEY = "blade-chess-player-id";
const RATING_KEY = "blade-chess-rating";
const NAME_KEY = "blade-chess-name";

export function getPlayerId(): string {
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

export function loadDisplayName(): string {
  return localStorage.getItem(NAME_KEY)?.trim().slice(0, 20) || "";
}

export function saveDisplayName(name: string) {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return;
  localStorage.setItem(NAME_KEY, trimmed);
}

export function loadCachedRating(): number {
  const n = Number(localStorage.getItem(RATING_KEY));
  return Number.isFinite(n) && n > 0 ? n : 1200;
}

export function saveCachedRating(rating: number) {
  localStorage.setItem(RATING_KEY, String(Math.round(rating)));
}
