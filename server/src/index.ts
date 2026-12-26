import express from "express";
import { createServer } from "http";
import { Server, Socket } from "socket.io";
import cors from "cors";
import { Chess, type Square } from "chess.js";
import { randomBytes } from "crypto";
import path from "path";
import { existsSync } from "fs";
import { fileURLToPath } from "url";
import { botAcceptsDraw, pickAiMove, type AiDifficulty } from "./ai.js";
import { applyRatedResult, getRating, setProfileName } from "./ratings.js";

const PORT = Number(process.env.PORT) || 3001;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, "../../client/dist");
const RECONNECT_GRACE_MS = 90_000;

type Color = "w" | "b";

const TIME_OPTIONS_MIN = [1, 2, 5, 10, 30, 60] as const;
type TimeControlMin = (typeof TIME_OPTIONS_MIN)[number];
const INCREMENT_OPTIONS_SEC = [0, 1, 2, 3, 5, 10] as const;
type IncrementSec = (typeof INCREMENT_OPTIONS_SEC)[number];
const AI_DIFFICULTIES = ["easy", "medium", "hard"] as const;

interface Player {
  id: string;
  name: string;
  color: Color;
  token: string;
  connected: boolean;
  isBot?: boolean;
  playerId?: string;
  rating?: number;
}

interface MoveRecord {
  from: string;
  to: string;
  san: string;
  captured?: string;
  promotion?: string;
  flags?: string;
  capturedSquare?: string;
}

interface ChatMessage {
  id: string;
  name: string;
  color: Color | null;
  text: string;
  at: number;
}

interface Room {
  id: string;
  players: Player[];
  chess: Chess;
  spectators: string[];
  createdAt: number;
  endedResult: string | null;
  lastMove: MoveRecord | null;
  drawOfferFrom: Color | null;
  takebackOfferFrom: Color | null;
  rematchVotes: Set<Color>;
  disconnectTimers: Map<Color, ReturnType<typeof setTimeout>>;
  timeControlMin: TimeControlMin;
  incrementSec: IncrementSec;
  clocks: { w: number; b: number };
  turnStartedAt: number | null;
  vsAi: boolean;
  aiDifficulty: AiDifficulty;
  aiTimer: ReturnType<typeof setTimeout> | null;
  chat: ChatMessage[];
  rated: boolean;
  ratingApplied: boolean;
  ratingDelta: { w: number; b: number } | null;
}

const MAX_CHAT = 80;
const MAX_CHAT_LEN = 120;
const CHAT_COOLDOWN_MS = 700;

function sanitizeChatText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, MAX_CHAT_LEN);
  return text.length > 0 ? text : null;
}

function pushChat(room: Room, msg: ChatMessage) {
  room.chat.push(msg);
  if (room.chat.length > MAX_CHAT) {
    room.chat.splice(0, room.chat.length - MAX_CHAT);
  }
}

interface PublicRoomState {
  roomId: string;
  fen: string;
  turn: Color;
  players: { name: string; color: Color; connected: boolean; rating?: number }[];
  status: "waiting" | "playing" | "ended";
  result: string | null;
  lastMove: MoveRecord | null;
  moves: string[];
  inCheck: boolean;
  drawOfferFrom: Color | null;
  takebackOfferFrom: Color | null;
  rematchVotes: Color[];
  paused: boolean;
  timeControlMin: number;
  incrementSec: number;
  clocks: { w: number; b: number };
  turnStartedAt: number | null;
  serverNow: number;
  vsAi: boolean;
  aiDifficulty: AiDifficulty | null;
  rated: boolean;
  ratingDelta: { w: number; b: number } | null;
}

const rooms = new Map<string, Room>();

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  if (rooms.has(code)) return generateRoomCode();
  return code;
}

function newSeatToken(): string {
  return randomBytes(16).toString("hex");
}

function parseTimeControl(raw: unknown): TimeControlMin {
  const n = Number(raw);
  if ((TIME_OPTIONS_MIN as readonly number[]).includes(n)) return n as TimeControlMin;
  return 10;
}

function parseIncrement(raw: unknown): IncrementSec {
  const n = Number(raw);
  if ((INCREMENT_OPTIONS_SEC as readonly number[]).includes(n)) return n as IncrementSec;
  return 0;
}

function parseAiDifficulty(raw: unknown): AiDifficulty {
  if (typeof raw === "string" && (AI_DIFFICULTIES as readonly string[]).includes(raw)) {
    return raw as AiDifficulty;
  }
  return "medium";
}

function freshClocks(min: TimeControlMin): { w: number; b: number } {
  const ms = min * 60 * 1000;
  return { w: ms, b: ms };
}

function clearAiTimer(room: Room) {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
}

/** Bank elapsed time onto the side to move. Returns true if they flagged. */
function applyClockTick(room: Room): boolean {
  if (room.endedResult || !bothSeated(room) || room.turnStartedAt == null) return false;
  if (isPaused(room)) return false;
  const turn = room.chess.turn();
  const elapsed = Date.now() - room.turnStartedAt;
  room.clocks[turn] = Math.max(0, room.clocks[turn] - elapsed);
  room.turnStartedAt = Date.now();
  if (room.clocks[turn] <= 0) {
    const winner = turn === "w" ? "Black" : "White";
    room.endedResult = `Time out — ${winner} wins`;
    room.turnStartedAt = null;
    room.drawOfferFrom = null;
    room.takebackOfferFrom = null;
    room.rematchVotes.clear();
    return true;
  }
  return false;
}

function freezeClock(room: Room) {
  if (room.turnStartedAt == null || room.endedResult) return;
  const turn = room.chess.turn();
  const elapsed = Date.now() - room.turnStartedAt;
  room.clocks[turn] = Math.max(0, room.clocks[turn] - elapsed);
  room.turnStartedAt = null;
  if (room.clocks[turn] <= 0) {
    const winner = turn === "w" ? "Black" : "White";
    room.endedResult = `Time out — ${winner} wins`;
    room.drawOfferFrom = null;
    room.takebackOfferFrom = null;
    room.rematchVotes.clear();
  }
}

function resumeClock(room: Room) {
  if (room.endedResult || !bothSeated(room) || isPaused(room)) return;
  if (getGameStatus(room).status !== "playing") return;
  room.turnStartedAt = Date.now();
}

function getGameStatus(room: Room): { status: "playing" | "ended"; result: string | null } {
  if (room.endedResult) return { status: "ended", result: room.endedResult };
  const chess = room.chess;
  if (chess.isCheckmate()) {
    const winner = chess.turn() === "w" ? "Black" : "White";
    return { status: "ended", result: `Checkmate — ${winner} wins` };
  }
  if (chess.isStalemate()) return { status: "ended", result: "Draw by stalemate" };
  if (chess.isThreefoldRepetition()) return { status: "ended", result: "Draw by threefold repetition" };
  if (chess.isInsufficientMaterial()) return { status: "ended", result: "Draw by insufficient material" };
  if (chess.isDraw()) return { status: "ended", result: "Draw" };
  return { status: "playing", result: null };
}

function bothSeated(room: Room): boolean {
  return room.players.length >= 2;
}

function endGame(room: Room, result: string) {
  room.endedResult = result;
  room.turnStartedAt = null;
  room.drawOfferFrom = null;
  room.takebackOfferFrom = null;
  room.rematchVotes.clear();
  clearAiTimer(room);
}

function abortIfUnstarted(room: Room): boolean {
  if (room.chess.history().length > 0) return false;
  applyClockTick(room);
  if (room.endedResult) return true;
  if (getGameStatus(room).status === "ended") return false;
  endGame(room, "Game aborted");
  return true;
}

function isPaused(room: Room): boolean {
  return bothSeated(room) && room.players.some((p) => !p.connected) && getGameStatus(room).status !== "ended";
}

function parsePlayerId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const id = raw.trim().slice(0, 64);
  return id.length >= 8 ? id : undefined;
}

function whiteScoreFromResult(result: string | null): number | null {
  if (!result) return null;
  const r = result.toLowerCase();
  if (r.includes("draw")) return 0.5;
  if (r.includes("white wins")) return 1;
  if (r.includes("black wins")) return 0;
  return null;
}

function attachPlayerRating(player: Player, playerId: string | undefined) {
  if (!playerId || player.isBot) return;
  player.playerId = playerId;
  player.rating = getRating(playerId).rating;
}

function maybeApplyRatings(room: Room) {
  if (room.ratingApplied || room.vsAi) return;
  const { status, result } = getGameStatus(room);
  if (status !== "ended") return;
  if (room.chess.history().length === 0) {
    room.ratingApplied = true;
    return;
  }
  const white = room.players.find((p) => p.color === "w");
  const black = room.players.find((p) => p.color === "b");
  if (!white?.playerId || !black?.playerId || white.playerId === black.playerId) {
    room.ratingApplied = true;
    return;
  }
  const score = whiteScoreFromResult(result);
  if (score == null) {
    room.ratingApplied = true;
    return;
  }
  const next = applyRatedResult(white.playerId, black.playerId, score);
  white.rating = next.w;
  black.rating = next.b;
  room.ratingDelta = { w: next.wDelta, b: next.bDelta };
  room.ratingApplied = true;
}

function toPublicState(room: Room): PublicRoomState {
  maybeApplyRatings(room);
  const { status: gameStatus, result } = getGameStatus(room);
  const status: PublicRoomState["status"] = !bothSeated(room) ? "waiting" : gameStatus;
  const paused = isPaused(room);

  let clocks = { ...room.clocks };
  if (status === "playing" && !paused && room.turnStartedAt != null) {
    const turn = room.chess.turn();
    const elapsed = Date.now() - room.turnStartedAt;
    clocks = { ...clocks, [turn]: Math.max(0, clocks[turn] - elapsed) };
  }

  return {
    roomId: room.id,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    players: room.players.map((p) => ({
      name: p.name,
      color: p.color,
      connected: p.connected,
      rating: p.rating,
    })),
    status,
    result: status === "ended" ? result : null,
    lastMove: room.lastMove,
    moves: room.chess.history(),
    inCheck: room.chess.inCheck(),
    drawOfferFrom: room.drawOfferFrom,
    takebackOfferFrom: room.takebackOfferFrom,
    rematchVotes: [...room.rematchVotes],
    paused,
    timeControlMin: room.timeControlMin,
    incrementSec: room.incrementSec,
    clocks,
    turnStartedAt: status === "playing" && !paused ? room.turnStartedAt : null,
    serverNow: Date.now(),
    vsAi: room.vsAi,
    aiDifficulty: room.vsAi ? room.aiDifficulty : null,
    rated: room.rated,
    ratingDelta: room.ratingDelta,
  };
}

function applyLegalMove(
  room: Room,
  from: string,
  to: string,
  promotion?: string
): { ok: true; mover: Color } | { ok: false; error: string } {
  if (applyClockTick(room)) {
    return { ok: false, error: "Time expired" };
  }

  const { status } = getGameStatus(room);
  if (status === "ended") {
    return { ok: false, error: "Game is over" };
  }

  try {
    const move = room.chess.move({
      from: from as Square,
      to: to as Square,
      promotion: (promotion as "q" | "r" | "b" | "n") || undefined,
    });

    let capturedSquare: string | undefined;
    if (move.flags.includes("e")) {
      capturedSquare = `${move.to[0]}${move.from[1]}`;
    }

    const mover = move.color as Color;
    if (room.incrementSec > 0) {
      room.clocks[mover] += room.incrementSec * 1000;
    }

    room.lastMove = {
      from: move.from,
      to: move.to,
      san: move.san,
      captured: move.captured,
      promotion: move.promotion,
      flags: move.flags,
      capturedSquare,
    };
    room.drawOfferFrom = null;
    room.takebackOfferFrom = null;
    room.rematchVotes.clear();

    const after = getGameStatus(room);
    room.turnStartedAt = after.status === "ended" ? null : Date.now();
    return { ok: true, mover };
  } catch {
    return { ok: false, error: "Illegal move" };
  }
}

function rebuildLastMove(room: Room) {
  const hist = room.chess.history({ verbose: true });
  const last = hist[hist.length - 1];
  if (!last) {
    room.lastMove = null;
    return;
  }
  let capturedSquare: string | undefined;
  if (last.flags.includes("e")) {
    capturedSquare = `${last.to[0]}${last.from[1]}`;
  }
  room.lastMove = {
    from: last.from,
    to: last.to,
    san: last.san,
    captured: last.captured,
    promotion: last.promotion,
    flags: last.flags,
    capturedSquare,
  };
}

function applyTakeback(room: Room): boolean {
  if (room.chess.history().length === 0) return false;
  applyClockTick(room);
  if (room.endedResult) return false;

  const undone = room.chess.undo();
  if (!undone) return false;

  const mover = undone.color as Color;
  if (room.incrementSec > 0) {
    room.clocks[mover] = Math.max(0, room.clocks[mover] - room.incrementSec * 1000);
  }

  rebuildLastMove(room);
  room.drawOfferFrom = null;
  room.takebackOfferFrom = null;
  room.rematchVotes.clear();
  room.endedResult = null;
  room.turnStartedAt = Date.now();
  return true;
}

function scheduleAiMove(room: Room) {
  clearAiTimer(room);
  if (!room.vsAi || room.endedResult || isPaused(room)) return;
  if (!bothSeated(room)) return;
  const bot = room.players.find((p) => p.isBot);
  if (!bot) return;
  if (getGameStatus(room).status !== "playing") return;
  if (room.chess.turn() !== bot.color) return;

  const thinkMs =
    room.aiDifficulty === "easy"
      ? 350 + Math.random() * 400
      : room.aiDifficulty === "medium"
        ? 550 + Math.random() * 500
        : 700 + Math.random() * 700;

  room.aiTimer = setTimeout(() => {
    room.aiTimer = null;
    const current = rooms.get(room.id);
    if (!current || !current.vsAi || current.endedResult) return;
    if (isPaused(current) || getGameStatus(current).status !== "playing") return;
    const seat = current.players.find((p) => p.isBot);
    if (!seat || current.chess.turn() !== seat.color) return;

    const pick = pickAiMove(current.chess.fen(), current.aiDifficulty);
    if (!pick) return;

    const result = applyLegalMove(current, pick.from, pick.to, pick.promotion);
    if (!result.ok) {
      if (current.endedResult) broadcast(current);
      return;
    }

    io.to(current.id).emit("move-made", toPublicState(current));
  }, thinkMs);
}

function broadcast(room: Room) {
  io.to(room.id).emit("room-update", toPublicState(room));
}

function clearDisconnectTimer(room: Room, color: Color) {
  const timer = room.disconnectTimers.get(color);
  if (timer) {
    clearTimeout(timer);
    room.disconnectTimers.delete(color);
  }
}

function removePlayer(room: Room, color: Color) {
  clearDisconnectTimer(room, color);
  room.players = room.players.filter((p) => p.color !== color);
  if (room.drawOfferFrom === color) room.drawOfferFrom = null;
  if (room.takebackOfferFrom === color) room.takebackOfferFrom = null;
  room.rematchVotes.delete(color);
}

function scheduleDisconnectRemoval(room: Room, color: Color) {
  clearDisconnectTimer(room, color);
  const timer = setTimeout(() => {
    const current = rooms.get(room.id);
    if (!current) return;
    const player = current.players.find((p) => p.color === color);
    if (!player || player.connected) return;

    removePlayer(current, color);
    if (current.players.length === 0 && current.spectators.length === 0) {
      rooms.delete(current.id);
      return;
    }
    io.to(current.id).emit("player-left", {
      name: player.name,
      color: player.color,
      state: toPublicState(current),
    });
  }, RECONNECT_GRACE_MS);
  room.disconnectTimers.set(color, timer);
}

function findPlayer(room: Room, socketId: string): Player | undefined {
  return room.players.find((p) => p.id === socketId);
}

interface QueueEntry {
  socketId: string;
  playerId: string;
  name: string;
  rating: number;
  timeControlMin: TimeControlMin;
  incrementSec: IncrementSec;
  queuedAt: number;
}

const ratedQueue: QueueEntry[] = [];

function queueKey(tc: TimeControlMin, inc: IncrementSec) {
  return `${tc}+${inc}`;
}

function removeFromQueue(socketId: string) {
  const idx = ratedQueue.findIndex((q) => q.socketId === socketId);
  if (idx >= 0) ratedQueue.splice(idx, 1);
}

function ratingWindow(waitedMs: number): number {
  if (waitedMs < 8000) return 150;
  if (waitedMs < 20000) return 400;
  return 2000;
}

function startRatedMatch(a: QueueEntry, b: QueueEntry) {
  const sockA = io.sockets.sockets.get(a.socketId);
  const sockB = io.sockets.sockets.get(b.socketId);
  if (!sockA || !sockB) return;

  const roomId = generateRoomCode();
  const whiteFirst = Math.random() < 0.5;
  const whiteQ = whiteFirst ? a : b;
  const blackQ = whiteFirst ? b : a;
  const whiteSock = whiteFirst ? sockA : sockB;
  const blackSock = whiteFirst ? sockB : sockA;
  const whiteToken = newSeatToken();
  const blackToken = newSeatToken();

  const room: Room = {
    id: roomId,
    players: [
      {
        id: whiteSock.id,
        name: whiteQ.name,
        color: "w",
        token: whiteToken,
        connected: true,
        playerId: whiteQ.playerId,
        rating: whiteQ.rating,
      },
      {
        id: blackSock.id,
        name: blackQ.name,
        color: "b",
        token: blackToken,
        connected: true,
        playerId: blackQ.playerId,
        rating: blackQ.rating,
      },
    ],
    chess: new Chess(),
    spectators: [],
    createdAt: Date.now(),
    endedResult: null,
    lastMove: null,
    drawOfferFrom: null,
    takebackOfferFrom: null,
    rematchVotes: new Set(),
    disconnectTimers: new Map(),
    timeControlMin: a.timeControlMin,
    incrementSec: a.incrementSec,
    clocks: freshClocks(a.timeControlMin),
    turnStartedAt: Date.now(),
    vsAi: false,
    aiDifficulty: "medium",
    aiTimer: null,
    chat: [],
    rated: true,
    ratingApplied: false,
    ratingDelta: null,
  };

  rooms.set(roomId, room);
  whiteSock.join(roomId);
  blackSock.join(roomId);
  whiteSock.data.roomId = roomId;
  blackSock.data.roomId = roomId;
  whiteSock.data.playerName = whiteQ.name;
  blackSock.data.playerName = blackQ.name;

  const state = toPublicState(room);
  const whitePayload = {
    ok: true as const,
    roomId,
    color: "w" as Color,
    token: whiteToken,
    state,
    chat: room.chat,
  };
  const blackPayload = {
    ok: true as const,
    roomId,
    color: "b" as Color,
    token: blackToken,
    state,
    chat: room.chat,
  };
  whiteSock.emit("joined", whitePayload);
  blackSock.emit("joined", blackPayload);
  whiteSock.emit("queue-matched", whitePayload);
  blackSock.emit("queue-matched", blackPayload);
}

function tryMatchQueue() {
  const now = Date.now();
  const used = new Set<string>();
  for (let i = 0; i < ratedQueue.length; i++) {
    const a = ratedQueue[i];
    if (used.has(a.socketId)) continue;
    let best: QueueEntry | null = null;
    let bestDiff = Infinity;
    for (let j = i + 1; j < ratedQueue.length; j++) {
      const b = ratedQueue[j];
      if (used.has(b.socketId)) continue;
      if (queueKey(a.timeControlMin, a.incrementSec) !== queueKey(b.timeControlMin, b.incrementSec)) {
        continue;
      }
      if (a.playerId === b.playerId) continue;
      const waited = Math.max(now - a.queuedAt, now - b.queuedAt);
      const diff = Math.abs(a.rating - b.rating);
      if (diff <= ratingWindow(waited) && diff < bestDiff) {
        best = b;
        bestDiff = diff;
      }
    }
    if (best) {
      used.add(a.socketId);
      used.add(best.socketId);
      startRatedMatch(a, best);
    }
  }
  if (used.size) {
    for (let i = ratedQueue.length - 1; i >= 0; i--) {
      if (used.has(ratedQueue[i].socketId)) ratedQueue.splice(i, 1);
    }
  }
}

const app = express();
app.use(cors());
app.get("/health", (_req, res) => res.json({ ok: true }));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

io.on("connection", (socket: Socket) => {
  socket.on(
    "get-rating",
    ({ playerId }: { playerId?: string }, ack?: (res: unknown) => void) => {
      const id = parsePlayerId(playerId);
      if (!id) {
        ack?.({ ok: false, rating: 1200, games: 0 });
        return;
      }
      const rec = getRating(id);
      ack?.({ ok: true, rating: rec.rating, games: rec.games, name: rec.name ?? "" });
    }
  );

  socket.on(
    "save-profile",
    ({ playerId, name }: { playerId?: string; name?: string }, ack?: (res: unknown) => void) => {
      const id = parsePlayerId(playerId);
      if (!id) {
        ack?.({ ok: false, error: "Missing player id" });
        return;
      }
      const rec = setProfileName(id, typeof name === "string" ? name : "");
      if (!rec?.name) {
        ack?.({ ok: false, error: "Enter a name" });
        return;
      }
      ack?.({ ok: true, name: rec.name, rating: rec.rating, games: rec.games });
    }
  );

  socket.on(
    "queue-rated",
    (
      {
        playerName,
        playerId,
        timeControlMin,
        incrementSec,
      }: {
        playerName: string;
        playerId?: string;
        timeControlMin?: number;
        incrementSec?: number;
      },
      ack?: (res: unknown) => void
    ) => {
      const id = parsePlayerId(playerId);
      if (!id) {
        ack?.({ ok: false, error: "Missing player id" });
        return;
      }
      removeFromQueue(socket.id);
      const rec = getRating(id);
      const entry: QueueEntry = {
        socketId: socket.id,
        playerId: id,
        name: (playerName || "Player").trim().slice(0, 20) || "Player",
        rating: rec.rating,
        timeControlMin: parseTimeControl(timeControlMin),
        incrementSec: parseIncrement(incrementSec),
        queuedAt: Date.now(),
      };
      ratedQueue.push(entry);
      ack?.({ ok: true, rating: rec.rating, waiting: ratedQueue.length });
      socket.emit("queue-status", { waiting: ratedQueue.length, rating: rec.rating });
      tryMatchQueue();
    }
  );

  socket.on("queue-cancel", () => {
    removeFromQueue(socket.id);
    socket.emit("queue-status", { waiting: 0, cancelled: true });
  });

  socket.on(
    "create-room",
    (
      {
        playerName,
        playerId,
        timeControlMin,
        incrementSec,
        vsAi,
        aiDifficulty,
      }: {
        playerName: string;
        playerId?: string;
        timeControlMin?: number;
        incrementSec?: number;
        vsAi?: boolean;
        aiDifficulty?: string;
      },
      ack?: (res: unknown) => void
    ) => {
      const name = (playerName || "Player").trim().slice(0, 20) || "Player";
      const tc = parseTimeControl(timeControlMin);
      const inc = parseIncrement(incrementSec);
      const playAi = !!vsAi;
      const difficulty = parseAiDifficulty(aiDifficulty);
      const roomId = generateRoomCode();
      const token = newSeatToken();
      const creator: Player = { id: socket.id, name, color: "w", token, connected: true };
      attachPlayerRating(creator, parsePlayerId(playerId));
      const room: Room = {
        id: roomId,
        players: [creator],
        chess: new Chess(),
        spectators: [],
        createdAt: Date.now(),
        endedResult: null,
        lastMove: null,
        drawOfferFrom: null,
        takebackOfferFrom: null,
        rematchVotes: new Set(),
        disconnectTimers: new Map(),
        timeControlMin: tc,
        incrementSec: inc,
        clocks: freshClocks(tc),
        turnStartedAt: null,
        vsAi: playAi,
        aiDifficulty: difficulty,
        aiTimer: null,
        chat: [],
        rated: false,
        ratingApplied: false,
        ratingDelta: null,
      };

      if (playAi) {
        room.players.push({
          id: `bot:${roomId}`,
          name: `Chessly Bot (${difficulty})`,
          color: "b",
          token: newSeatToken(),
          connected: true,
          isBot: true,
        });
        room.turnStartedAt = Date.now();
      }

      rooms.set(roomId, room);
      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.playerName = name;

      const payload = {
        ok: true as const,
        roomId,
        color: "w" as Color,
        token,
        state: toPublicState(room),
        chat: room.chat,
      };
      socket.emit("joined", payload);
      ack?.(payload);
    }
  );

  socket.on(
    "join-room",
    (
      {
        roomId,
        playerName,
        playerId,
        seatToken,
      }: { roomId: string; playerName: string; playerId?: string; seatToken?: string },
      ack?: (res: unknown) => void
    ) => {
      const code = (roomId || "").trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        const fail = { ok: false as const, error: "Room not found" };
        socket.emit("joined", fail);
        ack?.(fail);
        return;
      }

      const name = (playerName || "Player").trim().slice(0, 20) || "Player";
      const joiningId = parsePlayerId(playerId);

      // Reclaim seat by token (reconnect)
      if (seatToken) {
        const seat = room.players.find((p) => p.token === seatToken);
        if (seat) {
          seat.id = socket.id;
          seat.connected = true;
          if (name && name !== "Player") seat.name = name;
          if (!seat.playerId) attachPlayerRating(seat, joiningId);
          clearDisconnectTimer(room, seat.color);
          socket.join(code);
          socket.data.roomId = code;
          socket.data.playerName = seat.name;
          socket.data.spectator = false;
          resumeClock(room);

          const state = toPublicState(room);
          io.to(code).emit("room-update", state);
          const payload = {
            ok: true as const,
            roomId: code,
            color: seat.color,
            token: seat.token,
            state,
            chat: room.chat,
          };
          socket.emit("joined", payload);
          ack?.(payload);
          return;
        }
      }

      const existing = room.players.find((p) => p.id === socket.id);
      if (existing) {
        socket.join(code);
        socket.data.roomId = code;
        const payload = {
          ok: true as const,
          roomId: code,
          color: existing.color,
          token: existing.token,
          state: toPublicState(room),
          chat: room.chat,
        };
        socket.emit("joined", payload);
        ack?.(payload);
        return;
      }

      // Reclaim disconnected seat by name if only one open reconnect slot matches
      const disconnected = room.players.filter((p) => !p.connected);
      const nameMatch = disconnected.find(
        (p) => p.name.toLowerCase() === name.toLowerCase()
      );
      if (nameMatch) {
        nameMatch.id = socket.id;
        nameMatch.connected = true;
        if (!nameMatch.playerId) attachPlayerRating(nameMatch, joiningId);
        clearDisconnectTimer(room, nameMatch.color);
        socket.join(code);
        socket.data.roomId = code;
        socket.data.playerName = nameMatch.name;
        resumeClock(room);

        const state = toPublicState(room);
        io.to(code).emit("room-update", state);
        const payload = {
          ok: true as const,
          roomId: code,
          color: nameMatch.color,
          token: nameMatch.token,
          state,
          chat: room.chat,
        };
        socket.emit("joined", payload);
        ack?.(payload);
        return;
      }

      if (room.players.length >= 2) {
        room.spectators.push(socket.id);
        socket.join(code);
        socket.data.roomId = code;
        socket.data.spectator = true;
        const payload = {
          ok: true as const,
          roomId: code,
          color: null as Color | null,
          spectator: true,
          state: toPublicState(room),
          chat: room.chat,
        };
        socket.emit("joined", payload);
        ack?.(payload);
        return;
      }

      const color: Color = room.players[0]?.color === "w" ? "b" : "w";
      const token = newSeatToken();
      const joiner: Player = { id: socket.id, name, color, token, connected: true };
      attachPlayerRating(joiner, joiningId);
      room.players.push(joiner);
      socket.join(code);
      socket.data.roomId = code;
      socket.data.playerName = name;

      // Both seated — start White's clock
      if (!room.endedResult) {
        room.turnStartedAt = Date.now();
      }

      const state = toPublicState(room);
      io.to(code).emit("room-update", state);
      const payload = {
        ok: true as const,
        roomId: code,
        color,
        token,
        state,
        chat: room.chat,
      };
      socket.emit("joined", payload);
      ack?.(payload);
    }
  );

  socket.on(
    "webrtc",
    (
      payload: {
        type?: string;
        sdp?: unknown;
        candidate?: unknown;
      },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId) {
        ack?.({ ok: false, error: "Not in a room" });
        return;
      }
      const room = rooms.get(roomId);
      if (!room) {
        ack?.({ ok: false, error: "Room not found" });
        return;
      }
      if (room.vsAi) {
        ack?.({ ok: false, error: "Video call unavailable vs AI" });
        return;
      }

      const player = findPlayer(room, socket.id);
      if (!player || player.isBot) {
        ack?.({ ok: false, error: "Only seated players can call" });
        return;
      }

      const peer = room.players.find(
        (p) => !p.isBot && p.color !== player.color && p.connected && !p.id.startsWith("disconnected:")
      );
      if (!peer) {
        ack?.({ ok: false, error: "Opponent not connected" });
        return;
      }

      const type = typeof payload?.type === "string" ? payload.type : "";
      if (!["invite", "accept", "decline", "hangup", "offer", "answer", "ice"].includes(type)) {
        ack?.({ ok: false, error: "Invalid signal" });
        return;
      }

      io.to(peer.id).emit("webrtc", {
        type,
        sdp: payload.sdp,
        candidate: payload.candidate,
        from: player.color,
        fromName: player.name,
      });
      ack?.({ ok: true });
    }
  );

  socket.on(
    "chat-send",
    (
      payload: { text?: string },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId) {
        ack?.({ ok: false, error: "Not in a room" });
        return;
      }
      const room = rooms.get(roomId);
      if (!room) {
        ack?.({ ok: false, error: "Room not found" });
        return;
      }

      const text = sanitizeChatText(payload?.text);
      if (!text) {
        ack?.({ ok: false, error: "Empty message" });
        return;
      }

      const now = Date.now();
      const last = Number(socket.data.lastChatAt) || 0;
      if (now - last < CHAT_COOLDOWN_MS) {
        ack?.({ ok: false, error: "Slow down" });
        return;
      }
      socket.data.lastChatAt = now;

      const player = findPlayer(room, socket.id);
      const name =
        player?.name ||
        (socket.data.playerName as string | undefined) ||
        (socket.data.spectator ? "Spectator" : "Player");
      const msg: ChatMessage = {
        id: randomBytes(6).toString("hex"),
        name: String(name).slice(0, 20),
        color: player?.color ?? null,
        text,
        at: now,
      };
      pushChat(room, msg);
      io.to(roomId).emit("chat-message", msg);
      ack?.({ ok: true });
    }
  );

  socket.on(
    "make-move",
    (
      payload: { from: string; to: string; promotion?: string },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId) {
        ack?.({ ok: false, error: "Not in a room" });
        return;
      }

      const room = rooms.get(roomId);
      if (!room) {
        ack?.({ ok: false, error: "Room not found" });
        return;
      }

      const player = findPlayer(room, socket.id);
      if (!player) {
        ack?.({ ok: false, error: "Spectators cannot move" });
        return;
      }

      if (!bothSeated(room)) {
        ack?.({ ok: false, error: "Waiting for opponent" });
        return;
      }

      if (isPaused(room)) {
        ack?.({ ok: false, error: "Game paused — opponent disconnected" });
        return;
      }

      if (room.chess.turn() !== player.color) {
        ack?.({ ok: false, error: "Not your turn" });
        return;
      }

      const result = applyLegalMove(room, payload.from, payload.to, payload.promotion);
      if (!result.ok) {
        if (room.endedResult) broadcast(room);
        ack?.({ ok: false, error: result.error });
        return;
      }

      const state = toPublicState(room);
      io.to(roomId).emit("move-made", state);
      ack?.({ ok: true });
      scheduleAiMove(room);
    }
  );

  socket.on("abort", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = findPlayer(room, socket.id);
    if (!player || player.isBot || !bothSeated(room)) return;
    if (getGameStatus(room).status === "ended") return;
    if (!abortIfUnstarted(room)) return;
    broadcast(room);
  });

  socket.on("resign", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = findPlayer(room, socket.id);
    if (!player || !bothSeated(room)) return;
    if (getGameStatus(room).status === "ended") return;

    if (room.chess.history().length === 0) {
      if (abortIfUnstarted(room)) broadcast(room);
      return;
    }

    applyClockTick(room);
    if (room.endedResult) {
      broadcast(room);
      return;
    }
    const winner = player.color === "w" ? "Black" : "White";
    endGame(room, `${player.name} resigned — ${winner} wins`);
    broadcast(room);
  });

  socket.on("request-takeback", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = findPlayer(room, socket.id);
    if (!player || player.isBot || !bothSeated(room) || isPaused(room)) return;
    if (getGameStatus(room).status !== "playing") return;
    if (room.chess.history().length === 0) return;

    if (room.takebackOfferFrom && room.takebackOfferFrom !== player.color) {
      clearAiTimer(room);
      if (applyTakeback(room)) {
        broadcast(room);
        scheduleAiMove(room);
      } else {
        broadcast(room);
      }
      return;
    }

    room.takebackOfferFrom = player.color;
    broadcast(room);

    if (room.vsAi) {
      clearAiTimer(room);
      room.aiTimer = setTimeout(() => {
        room.aiTimer = null;
        const current = rooms.get(room.id);
        if (!current || current.takebackOfferFrom !== player.color) return;
        if (applyTakeback(current)) {
          broadcast(current);
          scheduleAiMove(current);
        } else {
          current.takebackOfferFrom = null;
          broadcast(current);
        }
      }, 400 + Math.random() * 500);
    }
  });

  socket.on("decline-takeback", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = findPlayer(room, socket.id);
    if (!player) return;
    if (!room.takebackOfferFrom || room.takebackOfferFrom === player.color) return;

    room.takebackOfferFrom = null;
    broadcast(room);
  });

  socket.on("offer-draw", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = findPlayer(room, socket.id);
    if (!player || !bothSeated(room) || isPaused(room)) return;
    if (getGameStatus(room).status === "ended") return;

    if (room.drawOfferFrom && room.drawOfferFrom !== player.color) {
      freezeClock(room);
      room.endedResult = "Draw by agreement";
      room.turnStartedAt = null;
      room.drawOfferFrom = null;
      room.rematchVotes.clear();
      broadcast(room);
      return;
    }

    room.drawOfferFrom = player.color;
    broadcast(room);

    // Bot decides on draw offers
    if (room.vsAi) {
      const bot = room.players.find((p) => p.isBot);
      if (bot && room.drawOfferFrom !== bot.color) {
        clearAiTimer(room);
        room.aiTimer = setTimeout(() => {
          room.aiTimer = null;
          const current = rooms.get(room.id);
          if (!current || current.drawOfferFrom !== player.color) return;
          if (botAcceptsDraw(current.chess.fen())) {
            freezeClock(current);
            current.endedResult = "Draw by agreement";
            current.turnStartedAt = null;
            current.drawOfferFrom = null;
            current.rematchVotes.clear();
          } else {
            current.drawOfferFrom = null;
          }
          broadcast(current);
        }, 600 + Math.random() * 800);
      }
    }
  });

  socket.on("decline-draw", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = findPlayer(room, socket.id);
    if (!player) return;
    if (!room.drawOfferFrom || room.drawOfferFrom === player.color) return;

    room.drawOfferFrom = null;
    broadcast(room);
  });

  socket.on("request-rematch", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = findPlayer(room, socket.id);
    if (!player || !bothSeated(room)) return;
    if (getGameStatus(room).status !== "ended") return;

    room.rematchVotes.add(player.color);

    if (room.vsAi) {
      const bot = room.players.find((p) => p.isBot);
      if (bot) room.rematchVotes.add(bot.color);
    }

    if (room.rematchVotes.has("w") && room.rematchVotes.has("b")) {
      clearAiTimer(room);
      room.chess.reset();
      room.endedResult = null;
      room.lastMove = null;
      room.drawOfferFrom = null;
      room.takebackOfferFrom = null;
      room.rematchVotes.clear();
      room.clocks = freshClocks(room.timeControlMin);
      room.turnStartedAt = Date.now();
      room.ratingApplied = false;
      room.ratingDelta = null;
    }
    broadcast(room);
  });

  socket.on("leave-room", () => {
    removeFromQueue(socket.id);
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    room.spectators = room.spectators.filter((id) => id !== socket.id);
    const player = findPlayer(room, socket.id);
    if (player) {
      const left = { ...player };
      clearAiTimer(room);
      removePlayer(room, player.color);
      socket.leave(roomId);
      delete socket.data.roomId;

      if (room.vsAi) {
        for (const color of room.disconnectTimers.keys()) {
          clearDisconnectTimer(room, color);
        }
        rooms.delete(roomId);
        return;
      }

      if (room.players.length === 0 && room.spectators.length === 0) {
        rooms.delete(roomId);
        return;
      }

      io.to(roomId).emit("player-left", {
        name: left.name,
        color: left.color,
        state: toPublicState(room),
      });
      return;
    }

    socket.leave(roomId);
    delete socket.data.roomId;
  });

  socket.on("disconnect", () => {
    removeFromQueue(socket.id);
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    room.spectators = room.spectators.filter((id) => id !== socket.id);
    const player = findPlayer(room, socket.id);
    if (!player) return;

    player.connected = false;
    player.id = `disconnected:${player.token}`;
    freezeClock(room);

    if (room.drawOfferFrom === player.color) {
      room.drawOfferFrom = null;
    }
    if (room.takebackOfferFrom === player.color) {
      room.takebackOfferFrom = null;
    }
    room.rematchVotes.delete(player.color);

    const stillAnyone =
      room.players.some((p) => p.connected) || room.spectators.length > 0;

    if (!stillAnyone && room.players.every((p) => !p.connected)) {
      // Keep room briefly for reconnect, then clean if empty seats remain
      scheduleDisconnectRemoval(room, player.color);
      for (const p of room.players) {
        if (!p.connected) scheduleDisconnectRemoval(room, p.color);
      }
      broadcast(room);
      return;
    }

    scheduleDisconnectRemoval(room, player.color);
    io.to(roomId).emit("player-left", {
      name: player.name,
      color: player.color,
      temporary: true,
      state: toPublicState(room),
    });
  });
});

// Flag players who run out of time
setInterval(() => {
  for (const room of rooms.values()) {
    if (!bothSeated(room) || room.endedResult || room.turnStartedAt == null || isPaused(room)) {
      continue;
    }
    const turn = room.chess.turn();
    const remaining = room.clocks[turn] - (Date.now() - room.turnStartedAt);
    if (remaining > 0) continue;

    room.clocks[turn] = 0;
    const winner = turn === "w" ? "Black" : "White";
    room.endedResult = `Time out — ${winner} wins`;
    room.turnStartedAt = null;
    room.drawOfferFrom = null;
    room.takebackOfferFrom = null;
    room.rematchVotes.clear();
    broadcast(room);
  }
}, 250);

setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    const allGone =
      room.players.every((p) => !p.connected) && room.spectators.length === 0;
    if (allGone && now - room.createdAt > 30 * 60 * 1000) {
      for (const color of room.disconnectTimers.keys()) {
        clearDisconnectTimer(room, color);
      }
      rooms.delete(id);
    }
  }
}, 60_000);

// Production: serve the Vite client from the same origin (Render single service).
if (existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

setInterval(() => {
  tryMatchQueue();
  for (const entry of ratedQueue) {
    io.to(entry.socketId).emit("queue-status", {
      waiting: ratedQueue.filter(
        (q) =>
          q.timeControlMin === entry.timeControlMin && q.incrementSec === entry.incrementSec
      ).length,
      rating: entry.rating,
    });
  }
}, 1500);

httpServer.listen(PORT, () => {
  console.log(`Chess server listening on http://localhost:${PORT}`);
  if (existsSync(CLIENT_DIST)) {
    console.log(`Serving client from ${CLIENT_DIST}`);
  }
});
