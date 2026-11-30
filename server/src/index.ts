import express from "express";
import { createServer } from "http";
import { Server, Socket } from "socket.io";
import cors from "cors";
import { Chess, type Square } from "chess.js";
import { randomBytes } from "crypto";

const PORT = Number(process.env.PORT) || 3001;
const RECONNECT_GRACE_MS = 90_000;

type Color = "w" | "b";

interface Player {
  id: string;
  name: string;
  color: Color;
  token: string;
  connected: boolean;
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

interface Room {
  id: string;
  players: Player[];
  chess: Chess;
  spectators: string[];
  createdAt: number;
  endedResult: string | null;
  lastMove: MoveRecord | null;
  drawOfferFrom: Color | null;
  rematchVotes: Set<Color>;
  disconnectTimers: Map<Color, ReturnType<typeof setTimeout>>;
}

interface PublicRoomState {
  roomId: string;
  fen: string;
  turn: Color;
  players: { name: string; color: Color; connected: boolean }[];
  status: "waiting" | "playing" | "ended";
  result: string | null;
  lastMove: MoveRecord | null;
  moves: string[];
  inCheck: boolean;
  drawOfferFrom: Color | null;
  rematchVotes: Color[];
  paused: boolean;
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

function isPaused(room: Room): boolean {
  return bothSeated(room) && room.players.some((p) => !p.connected) && getGameStatus(room).status !== "ended";
}

function toPublicState(room: Room): PublicRoomState {
  const { status: gameStatus, result } = getGameStatus(room);
  const status: PublicRoomState["status"] = !bothSeated(room) ? "waiting" : gameStatus;

  return {
    roomId: room.id,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    players: room.players.map((p) => ({
      name: p.name,
      color: p.color,
      connected: p.connected,
    })),
    status,
    result: status === "ended" ? result : null,
    lastMove: room.lastMove,
    moves: room.chess.history(),
    inCheck: room.chess.inCheck(),
    drawOfferFrom: room.drawOfferFrom,
    rematchVotes: [...room.rematchVotes],
    paused: isPaused(room),
  };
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
    ({ playerName }: { playerName: string }, ack?: (res: unknown) => void) => {
      const name = (playerName || "Player").trim().slice(0, 20) || "Player";
      const roomId = generateRoomCode();
      const token = newSeatToken();
      const room: Room = {
        id: roomId,
        players: [{ id: socket.id, name, color: "w", token, connected: true }],
        chess: new Chess(),
        spectators: [],
        createdAt: Date.now(),
        endedResult: null,
        lastMove: null,
        drawOfferFrom: null,
        rematchVotes: new Set(),
        disconnectTimers: new Map(),
      };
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
        seatToken,
      }: { roomId: string; playerName: string; seatToken?: string },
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

      // Reclaim seat by token (reconnect)
      if (seatToken) {
        const seat = room.players.find((p) => p.token === seatToken);
        if (seat) {
          seat.id = socket.id;
          seat.connected = true;
          if (name && name !== "Player") seat.name = name;
          clearDisconnectTimer(room, seat.color);
          socket.join(code);
          socket.data.roomId = code;
          socket.data.playerName = seat.name;
          socket.data.spectator = false;

          const state = toPublicState(room);
          io.to(code).emit("room-update", state);
          const payload = {
            ok: true as const,
            roomId: code,
            color: seat.color,
            token: seat.token,
            state,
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
        clearDisconnectTimer(room, nameMatch.color);
        socket.join(code);
        socket.data.roomId = code;
        socket.data.playerName = nameMatch.name;

        const state = toPublicState(room);
        io.to(code).emit("room-update", state);
        const payload = {
          ok: true as const,
          roomId: code,
          color: nameMatch.color,
          token: nameMatch.token,
          state,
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

      const color: Color = room.players[0]?.color === "w" ? "b" : "w";
      const token = newSeatToken();
      room.players.push({ id: socket.id, name, color, token, connected: true });
      socket.join(code);
      socket.data.roomId = code;
      socket.data.playerName = name;

      const state = toPublicState(room);
      io.to(code).emit("room-update", state);
      const payload = { ok: true as const, roomId: code, color, token, state };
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

        let capturedSquare: string | undefined;
        if (move.flags.includes("e")) {
          capturedSquare = `${move.to[0]}${move.from[1]}`;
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
        room.rematchVotes.clear();

        const state = toPublicState(room);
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
    const player = findPlayer(room, socket.id);
    if (!player || !bothSeated(room)) return;
    if (getGameStatus(room).status === "ended") return;

    const winner = player.color === "w" ? "Black" : "White";
    room.endedResult = `${player.name} resigned — ${winner} wins`;
    room.drawOfferFrom = null;
    room.rematchVotes.clear();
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
      room.endedResult = "Draw by agreement";
      room.drawOfferFrom = null;
      room.rematchVotes.clear();
      broadcast(room);
      return;
    }

    room.drawOfferFrom = player.color;
    broadcast(room);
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
    if (room.rematchVotes.has("w") && room.rematchVotes.has("b")) {
      room.chess.reset();
      room.endedResult = null;
      room.lastMove = null;
      room.drawOfferFrom = null;
      room.rematchVotes.clear();
    }
    broadcast(room);
  });

  socket.on("leave-room", () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    room.spectators = room.spectators.filter((id) => id !== socket.id);
    const player = findPlayer(room, socket.id);
    if (player) {
      const left = { ...player };
      removePlayer(room, player.color);
      socket.leave(roomId);
      delete socket.data.roomId;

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
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    room.spectators = room.spectators.filter((id) => id !== socket.id);
    const player = findPlayer(room, socket.id);
    if (!player) return;

    player.connected = false;
    player.id = `disconnected:${player.token}`;

    if (room.drawOfferFrom === player.color) {
      room.drawOfferFrom = null;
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

httpServer.listen(PORT, () => {
  console.log(`Chess server listening on http://localhost:${PORT}`);
});
