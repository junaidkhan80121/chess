import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

export interface RatingRecord {
  rating: number;
  games: number;
  name?: string;
}

const START = 1200;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.resolve(__dirname, "../data/ratings.json");

const store = new Map<string, RatingRecord>();

function normalize(rec: Partial<RatingRecord>): RatingRecord {
  const name = typeof rec.name === "string" ? rec.name.trim().slice(0, 20) : "";
  return {
    rating: Number(rec.rating),
    games: rec.games || 0,
    ...(name ? { name } : {}),
  };
}

function load() {
  try {
    if (!existsSync(FILE)) return;
    const raw = JSON.parse(readFileSync(FILE, "utf8")) as Record<string, Partial<RatingRecord>>;
    for (const [id, rec] of Object.entries(raw)) {
      if (rec && Number.isFinite(rec.rating)) store.set(id, normalize(rec));
    }
  } catch {
    /* ignore corrupt file */
  }
}

function save() {
  try {
    mkdirSync(path.dirname(FILE), { recursive: true });
    const obj: Record<string, RatingRecord> = {};
    for (const [id, rec] of store) obj[id] = rec;
    writeFileSync(FILE, JSON.stringify(obj));
  } catch {
    /* ignore disk errors */
  }
}

load();

export function getRating(playerId: string): RatingRecord {
  return store.get(playerId) ?? { rating: START, games: 0 };
}

export function setProfileName(playerId: string, name: string): RatingRecord | null {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return null;
  const next = { ...getRating(playerId), name: trimmed };
  store.set(playerId, next);
  save();
  return next;
}

function expected(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

function kFactor(games: number): number {
  return games < 30 ? 32 : 16;
}

export function applyRatedResult(
  whiteId: string,
  blackId: string,
  whiteScore: number
): { w: number; b: number; wDelta: number; bDelta: number } {
  const w = getRating(whiteId);
  const b = getRating(blackId);
  const wNext = Math.round(w.rating + kFactor(w.games) * (whiteScore - expected(w.rating, b.rating)));
  const bNext = Math.round(b.rating + kFactor(b.games) * (1 - whiteScore - expected(b.rating, w.rating)));
  store.set(whiteId, { ...w, rating: wNext, games: w.games + 1 });
  store.set(blackId, { ...b, rating: bNext, games: b.games + 1 });
  save();
  return { w: wNext, b: bNext, wDelta: wNext - w.rating, bDelta: bNext - b.rating };
}
