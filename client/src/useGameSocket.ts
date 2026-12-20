import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { ChatMessage, Color, PlayerProfile, RoomState } from "./types";
import type { AiDifficulty, IncrementSec, TimeControlMin } from "./timeControls";
import { playSound } from "./sounds";
import { getPlayerId, loadDisplayName, saveCachedRating, saveDisplayName } from "./playerId";

export interface CreateRoomOpts {
  playerName: string;
  timeControlMin?: TimeControlMin;
  incrementSec?: IncrementSec;
  vsAi?: boolean;
  aiDifficulty?: AiDifficulty;
}

/** Empty URL uses same origin (Vite proxies /socket.io → server in dev). */
const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? "";

const SEAT_KEY = (roomId: string) => `blade-chess-seat-${roomId}`;

interface JoinResult {
  ok: boolean;
  error?: string;
  roomId?: string;
  color?: Color | null;
  spectator?: boolean;
  token?: string;
  state?: RoomState;
  chat?: ChatMessage[];
}

function saveSeat(roomId: string, token: string, color: Color) {
  localStorage.setItem(SEAT_KEY(roomId), JSON.stringify({ token, color }));
}

function loadSeat(roomId: string): { token: string; color: Color } | null {
  try {
    const raw = localStorage.getItem(SEAT_KEY(roomId));
    if (!raw) return null;
    return JSON.parse(raw) as { token: string; color: Color };
  } catch {
    return null;
  }
}

function clearSeat(roomId: string) {
  localStorage.removeItem(SEAT_KEY(roomId));
}

export function useGameSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [myColor, setMyColor] = useState<Color | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [queueWaiting, setQueueWaiting] = useState<number | null>(null);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(() => ({ name: loadDisplayName() }));
  const pendingJoin = useRef<((res: JoinResult) => void) | null>(null);
  const roomIdRef = useRef<string | null>(null);
  const myColorRef = useRef<Color | null>(null);

  const applyJoin = useCallback((res: JoinResult) => {
    if (res.ok && res.state) {
      setRoomState(res.state);
      setMyColor(res.color ?? null);
      myColorRef.current = res.color ?? null;
      setIsSpectator(!!res.spectator);
      setError(null);
      setChatMessages(res.chat ?? []);
      roomIdRef.current = res.roomId ?? res.state.roomId;
      if (res.token && res.roomId && res.color) {
        saveSeat(res.roomId, res.token, res.color);
      }
      const url = new URL(window.location.href);
      url.searchParams.set("code", res.state.roomId);
      window.history.replaceState({}, "", url.toString());
    } else {
      setError(res.error || "Could not join room");
    }
    pendingJoin.current?.(res);
    pendingJoin.current = null;
  }, []);

  const applyServerProfile = useCallback((res: { rating?: number; name?: string } | undefined, socket?: Socket) => {
    if (typeof res?.rating === "number") {
      setMyRating(res.rating);
      saveCachedRating(res.rating);
    }
    const remote = typeof res?.name === "string" ? res.name.trim().slice(0, 20) : "";
    const local = loadDisplayName();
    if (!local && remote) {
      saveDisplayName(remote);
      setProfile({ name: remote });
      return;
    }
    if (local && local !== remote && socket?.connected) {
      socket.emit("save-profile", { playerId: getPlayerId(), name: local });
    }
  }, []);

  const attachHandlers = useCallback(
    (socket: Socket) => {
      socket.on("connect", () => {
        setConnected(true);
        setError(null);
        socket.emit("get-rating", { playerId: getPlayerId() }, (res: { rating?: number; name?: string }) => {
          applyServerProfile(res, socket);
        });
        // Auto-reclaim seat after reconnect
        const roomId = roomIdRef.current;
        if (roomId && myColorRef.current) {
          const seat = loadSeat(roomId);
          if (seat) {
            const name = loadDisplayName() || "Player";
            socket.emit(
              "join-room",
              { roomId, playerName: name, playerId: getPlayerId(), seatToken: seat.token },
              (res: JoinResult) => {
                if (res.ok && res.state) applyJoin(res);
              }
            );
          }
        }
      });
      socket.on("disconnect", () => setConnected(false));
      socket.on("connect_error", (err) => {
        setConnected(false);
        setError(err.message || "Connection failed");
      });
      socket.on("joined", (res: JoinResult) => {
        setQueueWaiting(null);
        applyJoin(res);
      });
      socket.on("queue-matched", (res: JoinResult) => {
        setQueueWaiting(null);
        applyJoin(res);
      });
      socket.on("queue-status", (info: { waiting?: number; rating?: number; cancelled?: boolean }) => {
        if (info.cancelled) {
          setQueueWaiting(null);
          return;
        }
        if (typeof info.waiting === "number") setQueueWaiting(info.waiting);
        if (typeof info.rating === "number") {
          setMyRating(info.rating);
          saveCachedRating(info.rating);
        }
      });
      const syncRating = (state: RoomState) => {
        setRoomState(state);
        if (state.status === "ended" && state.ratingDelta && myColorRef.current) {
          const me = state.players.find((p) => p.color === myColorRef.current);
          if (typeof me?.rating === "number") {
            setMyRating(me.rating);
            saveCachedRating(me.rating);
          }
        }
      };
      socket.on("room-update", syncRating);
      socket.on("move-made", syncRating);
      socket.on("player-left", ({ state }: { state: RoomState }) => {
        setRoomState(state);
      });
      socket.on("chat-message", (msg: ChatMessage) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg].slice(-80);
        });
        if (msg.color !== myColorRef.current) {
          playSound("chat");
        }
      });
    },
    [applyJoin, applyServerProfile]
  );

  useEffect(() => {
    const socket = io(SERVER_URL || undefined, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
    socketRef.current = socket;
    setSocket(socket);
    if (import.meta.env.DEV) {
      (window as unknown as { __chessSocket?: Socket }).__chessSocket = socket;
    }
    attachHandlers(socket);

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [attachHandlers]);

  const createRoom = useCallback(
    (opts: CreateRoomOpts) => {
      return new Promise<JoinResult>((resolve) => {
        setError(null);
        pendingJoin.current = resolve;
        const socket = socketRef.current;
        if (!socket?.connected) {
          const fail = { ok: false, error: "Not connected to server" };
          applyJoin(fail);
          return;
        }
        socket.emit(
          "create-room",
          {
            playerName: opts.playerName,
            playerId: getPlayerId(),
            timeControlMin: opts.timeControlMin ?? 10,
            incrementSec: opts.incrementSec ?? 0,
            vsAi: !!opts.vsAi,
            aiDifficulty: opts.aiDifficulty ?? "medium",
          },
          (res: JoinResult) => {
            if (pendingJoin.current) applyJoin(res);
          }
        );
        window.setTimeout(() => {
          if (pendingJoin.current) {
            applyJoin({ ok: false, error: "Server did not respond" });
          }
        }, 8000);
      });
    },
    [applyJoin]
  );

  const queueRated = useCallback(
    (playerName: string, timeControlMin: TimeControlMin, incrementSec: IncrementSec) => {
      return new Promise<JoinResult>((resolve) => {
        setError(null);
        const socket = socketRef.current;
        if (!socket?.connected) {
          const fail = { ok: false, error: "Not connected to server" };
          setError(fail.error);
          resolve(fail);
          return;
        }
        pendingJoin.current = resolve;
        setQueueWaiting(1);
        socket.emit(
          "queue-rated",
          {
            playerName,
            playerId: getPlayerId(),
            timeControlMin,
            incrementSec,
          },
          (res: { ok: boolean; error?: string; rating?: number }) => {
            if (!res?.ok) {
              setQueueWaiting(null);
              const fail = { ok: false, error: res?.error || "Could not join queue" };
              setError(fail.error);
              pendingJoin.current = null;
              resolve(fail);
              return;
            }
            if (typeof res.rating === "number") {
              setMyRating(res.rating);
              saveCachedRating(res.rating);
            }
          }
        );
      });
    },
    []
  );

  const cancelQueue = useCallback(() => {
    socketRef.current?.emit("queue-cancel");
    setQueueWaiting(null);
    if (pendingJoin.current) {
      pendingJoin.current({ ok: false, error: "Queue cancelled" });
      pendingJoin.current = null;
    }
  }, []);

  const joinRoom = useCallback(
    (roomId: string, playerName: string) => {
      return new Promise<JoinResult>((resolve) => {
        setError(null);
        pendingJoin.current = resolve;
        const socket = socketRef.current;
        if (!socket?.connected) {
          applyJoin({ ok: false, error: "Not connected to server" });
          return;
        }
        const code = roomId.trim().toUpperCase();
        const seat = loadSeat(code);
        socket.emit(
          "join-room",
          { roomId: code, playerName, playerId: getPlayerId(), seatToken: seat?.token },
          (res: JoinResult) => {
            if (pendingJoin.current) applyJoin(res);
          }
        );
        window.setTimeout(() => {
          if (pendingJoin.current) {
            applyJoin({ ok: false, error: "Server did not respond" });
          }
        }, 8000);
      });
    },
    [applyJoin]
  );

  const makeMove = useCallback((from: string, to: string, promotion?: string) => {
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        resolve({ ok: false, error: "Not connected" });
        return;
      }
      let settled = false;
      const finish = (res: { ok: boolean; error?: string }) => {
        if (settled) return;
        settled = true;
        if (!res.ok) setError(res.error || "Move failed");
        resolve(res);
      };
      socket.emit("make-move", { from, to, promotion }, finish);
      window.setTimeout(() => finish({ ok: false, error: "Move timed out" }), 5000);
    });
  }, []);

  const resign = useCallback(() => {
    socketRef.current?.emit("resign");
  }, []);

  const abortGame = useCallback(() => {
    socketRef.current?.emit("abort");
  }, []);

  const offerDraw = useCallback(() => {
    socketRef.current?.emit("offer-draw");
  }, []);

  const declineDraw = useCallback(() => {
    socketRef.current?.emit("decline-draw");
  }, []);

  const requestTakeback = useCallback(() => {
    socketRef.current?.emit("request-takeback");
  }, []);

  const declineTakeback = useCallback(() => {
    socketRef.current?.emit("decline-takeback");
  }, []);

  const requestRematch = useCallback(() => {
    socketRef.current?.emit("request-rematch");
  }, []);

  const sendChat = useCallback((text: string) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit("chat-send", { text });
  }, []);

  const leaveRoom = useCallback(() => {
    const socket = socketRef.current;
    const roomId = roomIdRef.current;
    socket?.emit("leave-room");
    socket?.emit("queue-cancel");
    if (roomId) clearSeat(roomId);
    roomIdRef.current = null;
    myColorRef.current = null;
    setRoomState(null);
    setQueueWaiting(null);
    socket?.emit("get-rating", { playerId: getPlayerId() }, (res: { rating?: number; name?: string }) => {
      applyServerProfile(res, socket ?? undefined);
    });
    setMyColor(null);
    setIsSpectator(false);
    setChatMessages([]);
    setError(null);

    const url = new URL(window.location.href);
    url.searchParams.delete("code");
    window.history.replaceState({}, "", url.pathname);

    // Stay on same socket; leave-room already cleared server seat
  }, [applyServerProfile]);

  const updateProfile = useCallback((name: string) => {
    const trimmed = name.trim().slice(0, 20);
    if (!trimmed) return;
    saveDisplayName(trimmed);
    setProfile({ name: trimmed });
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit("save-profile", { playerId: getPlayerId(), name: trimmed });
  }, []);

  return {
    socket,
    connected,
    roomState,
    myColor,
    isSpectator,
    error,
    setError,
    chatMessages,
    createRoom,
    joinRoom,
    queueRated,
    cancelQueue,
    queueWaiting,
    myRating,
    profile,
    updateProfile,
    makeMove,
    resign,
    abortGame,
    offerDraw,
    declineDraw,
    requestTakeback,
    declineTakeback,
    requestRematch,
    sendChat,
    leaveRoom,
  };
}
