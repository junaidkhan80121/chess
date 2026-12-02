import express from "express";
import { createServer } from "http";
import { Server, Socket } from "socket.io";
import cors from "cors";
import { Chess, type Square } from "chess.js";

const PORT = Number(process.env.PORT) || 3001;

type Color = "w" | "b";

/** Allowed game lengths in minutes. */
const TIME_OPTIONS_MIN = [1, 2, 5, 10, 30, 60] as const;
type TimeControlMin = (typeof TIME_OPTIONS_MIN)[number];

interface Player {
  id: string;
  name: string;
  color: Color;
}

interface Room {
  id: string;
  players: Player[];
  chess: Chess;
  spectators: string[];
  createdAt: number;
  endedResult: string | null;
  timeControlMin: TimeControlMin;
  clocks: { w: number; b: number };
  turnStartedAt: number | null;
}

interface PublicRoomState {
  roomId: string;
  fen: string;
  turn: Color;
  players: { name: string; color: Color; connected: boolean }[];
  status: "waiting" | "playing" | "ended";
  result: string | null;
  lastMove: {
    from: string;
    to: string;
    san: string;
    captured?: string;
    promotion?: string;
  } | null;
  inCheck: boolean;
  timeControlMin: number;
  clocks: { w: number; b: number };
  turnStartedAt: number | null;
  serverNow: number;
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

function parseTimeControl(raw: unknown): TimeControlMin {
  const n = Number(raw);
  if ((TIME_OPTIONS_MIN as readonly number[]).includes(n)) {
    return n as TimeControlMin;
  }
  return 10;
}

function msFor(min: TimeControlMin): number {
  return min * 60 * 1000;
}

function freshClocks(min: TimeControlMin): { w: number; b: number } {
  const ms = msFor(min);
  return { w: ms, b: ms };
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

/** Apply elapsed time to the side to move. Returns true if that side flagged. */
function applyClockTick(room: Room): boolean {
  if (room.endedResult || room.players.length < 2 || room.turnStartedAt == null) return false;
  const turn = room.chess.turn();
  const elapsed = Date.now() - room.turnStartedAt;
  room.clocks[turn] = Math.max(0, room.clocks[turn] - elapsed);
  room.turnStartedAt = Date.now();
  if (room.clocks[turn] <= 0) {
    const winner = turn === "w" ? "Black" : "White";
    room.endedResult = `Time out — ${winner} wins`;
    room.turnStartedAt = null;
    return true;
  }
  return false;
}

function toPublicState(room: Room, lastMove: PublicRoomState["lastMove"] = null): PublicRoomState {
  const { status: gameStatus, result } = getGameStatus(room);
  const status: PublicRoomState["status"] =
    room.players.length < 2 ? "waiting" : gameStatus;

  // Live remaining for the active side (without mutating room clocks)
  let clocks = { ...room.clocks };
  if (status === "playing" && room.turnStartedAt != null) {
    const turn = room.chess.turn();
    const elapsed = Date.now() - room.turnStartedAt;
    clocks = {
      ...clocks,
      [turn]: Math.max(0, clocks[turn] - elapsed),
    };
  }

  return {
    roomId: room.id,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    players: room.players.map((p) => ({
      name: p.name,
      color: p.color,
      connected: true,
    })),
    status,
    result: status === "ended" ? result : null,
    lastMove,
    inCheck: room.chess.inCheck(),
    timeControlMin: room.timeControlMin,
    clocks,
    turnStartedAt: status === "playing" ? room.turnStartedAt : null,
    serverNow: Date.now(),
  };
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
    "create-room",
    ({ playerName, timeControlMin }: { playerName: string; timeControlMin?: number }, ack) => {
      const name = (playerName || "Player").trim().slice(0, 20) || "Player";
      const tc = parseTimeControl(timeControlMin);
      const roomId = generateRoomCode();
      const room: Room = {
        id: roomId,
        players: [{ id: socket.id, name, color: "w" }],
        chess: new Chess(),
        spectators: [],
        createdAt: Date.now(),
        endedResult: null,
        timeControlMin: tc,
        clocks: freshClocks(tc),
        turnStartedAt: null,
      };
      rooms.set(roomId, room);
      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.playerName = name;

      const payload = { ok: true as const, roomId, color: "w" as Color, state: toPublicState(room) };
      socket.emit("joined", payload);
      ack?.(payload);
    }
  );

  socket.on(
    "join-room",
    ({ roomId, playerName }: { roomId: string; playerName: string }, ack) => {
      const code = (roomId || "").trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        const fail = { ok: false as const, error: "Room not found" };
        socket.emit("joined", fail);
        ack?.(fail);
        return;
      }

      const name = (playerName || "Player").trim().slice(0, 20) || "Player";
      const existing = room.players.find((p) => p.id === socket.id);

      if (existing) {
        socket.join(code);
        socket.data.roomId = code;
        const payload = {
          ok: true as const,
          roomId: code,
          color: existing.color,
          state: toPublicState(room),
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
        };
        socket.emit("joined", payload);
        ack?.(payload);
        return;
      }

      const color: Color = room.players[0].color === "w" ? "b" : "w";
      room.players.push({ id: socket.id, name, color });
      socket.join(code);
      socket.data.roomId = code;
      socket.data.playerName = name;

      // Both players present — start White's clock
      if (!room.endedResult) {
        room.turnStartedAt = Date.now();
      }

      const state = toPublicState(room);
      io.to(code).emit("room-update", state);
      const payload = { ok: true as const, roomId: code, color, state };
      socket.emit("joined", payload);
      ack?.(payload);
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

      const player = room.players.find((p) => p.id === socket.id);
      if (!player) {
        ack?.({ ok: false, error: "Spectators cannot move" });
        return;
      }

      if (room.players.length < 2) {
        ack?.({ ok: false, error: "Waiting for opponent" });
        return;
      }

      if (room.chess.turn() !== player.color) {
        ack?.({ ok: false, error: "Not your turn" });
        return;
      }

      if (applyClockTick(room)) {
        io.to(roomId).emit("room-update", toPublicState(room));
        ack?.({ ok: false, error: "Time expired" });
        return;
      }

      const { status } = getGameStatus(room);
      if (status === "ended") {
        ack?.({ ok: false, error: "Game is over" });
        return;
      }

      try {
        const move = room.chess.move({
          from: payload.from as Square,
          to: payload.to as Square,
          promotion: (payload.promotion as "q" | "r" | "b" | "n") || undefined,
        });

        const lastMove = {
          from: move.from,
          to: move.to,
          san: move.san,
          captured: move.captured,
          promotion: move.promotion,
        };

        // Opponent's clock starts now (unless game already ended by mate/draw)
        const after = getGameStatus(room);
        room.turnStartedAt = after.status === "ended" ? null : Date.now();

        const state = toPublicState(room, lastMove);
        io.to(roomId).emit("move-made", state);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: "Illegal move" });
      }
    }
  );

  socket.on("resign", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player || room.players.length < 2) return;
    if (getGameStatus(room).status === "ended") return;

    applyClockTick(room);
    if (room.endedResult) {
      io.to(roomId).emit("room-update", toPublicState(room));
      return;
    }

    const winner = player.color === "w" ? "Black" : "White";
    room.endedResult = `${player.name} resigned — ${winner} wins`;
    room.turnStartedAt = null;
    io.to(roomId).emit("room-update", toPublicState(room));
  });

  socket.on("reset-game", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    if (!room.players.some((p) => p.id === socket.id)) return;

    room.chess.reset();
    room.endedResult = null;
    room.clocks = freshClocks(room.timeControlMin);
    room.turnStartedAt = room.players.length >= 2 ? Date.now() : null;
    io.to(roomId).emit("room-update", toPublicState(room));
  });

  socket.on("disconnect", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    room.spectators = room.spectators.filter((id) => id !== socket.id);
    const idx = room.players.findIndex((p) => p.id === socket.id);

    if (idx !== -1) {
      const left = room.players[idx];
      room.players.splice(idx, 1);
      room.turnStartedAt = null;

      if (room.players.length === 0 && room.spectators.length === 0) {
        rooms.delete(roomId);
        return;
      }

      io.to(roomId).emit("player-left", {
        name: left.name,
        color: left.color,
        state: toPublicState(room),
      });
    }
  });
});

// Flag players who run out of time
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.players.length < 2 || room.endedResult || room.turnStartedAt == null) continue;
    const turn = room.chess.turn();
    const remaining = room.clocks[turn] - (Date.now() - room.turnStartedAt);
    if (remaining > 0) continue;

    room.clocks[turn] = 0;
    const winner = turn === "w" ? "Black" : "White";
    room.endedResult = `Time out — ${winner} wins`;
    room.turnStartedAt = null;
    io.to(room.id).emit("room-update", toPublicState(room));
  }
}, 250);

setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (room.players.length === 0 && now - room.createdAt > 30 * 60 * 1000) {
      rooms.delete(id);
    }
  }
}, 60_000);

httpServer.listen(PORT, () => {
  console.log(`Chess server listening on http://localhost:${PORT}`);
});
