import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { Color, RoomState } from "./types";
import type { TimeControlMin } from "./timeControls";

/** Empty URL uses same origin (Vite proxies /socket.io → server in dev). */
const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? "";

interface JoinResult {
  ok: boolean;
  error?: string;
  roomId?: string;
  color?: Color | null;
  spectator?: boolean;
  state?: RoomState;
}

export function useGameSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [myColor, setMyColor] = useState<Color | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingJoin = useRef<((res: JoinResult) => void) | null>(null);

  const applyJoin = useCallback((res: JoinResult) => {
    if (res.ok && res.state) {
      setRoomState(res.state);
      setMyColor(res.color ?? null);
      setIsSpectator(!!res.spectator);
      setError(null);
    } else {
      setError(res.error || "Could not join room");
    }
    pendingJoin.current?.(res);
    pendingJoin.current = null;
  }, []);

  useEffect(() => {
    const socket = io(SERVER_URL || undefined, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
    socketRef.current = socket;
    if (import.meta.env.DEV) {
      (window as unknown as { __chessSocket?: Socket }).__chessSocket = socket;
    }

    socket.on("connect", () => {
      setConnected(true);
      setError(null);
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (err) => {
      setConnected(false);
      setError(err.message || "Connection failed");
    });
    socket.on("joined", (res: JoinResult) => applyJoin(res));
    socket.on("room-update", (state: RoomState) => setRoomState(state));
    socket.on("move-made", (state: RoomState) => setRoomState(state));
    socket.on("player-left", ({ state }: { state: RoomState }) => {
      setRoomState(state);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applyJoin]);

  const createRoom = useCallback((playerName: string, timeControlMin: TimeControlMin = 10) => {
    return new Promise<JoinResult>((resolve) => {
      setError(null);
      pendingJoin.current = resolve;
      const socket = socketRef.current;
      if (!socket?.connected) {
        const fail = { ok: false, error: "Not connected to server" };
        applyJoin(fail);
        return;
      }
      socket.emit("create-room", { playerName, timeControlMin }, (res: JoinResult) => {
        if (pendingJoin.current) applyJoin(res);
      });
      window.setTimeout(() => {
        if (pendingJoin.current) {
          applyJoin({ ok: false, error: "Server did not respond" });
        }
      }, 8000);
    });
  }, [applyJoin]);

  const joinRoom = useCallback((roomId: string, playerName: string) => {
    return new Promise<JoinResult>((resolve) => {
      setError(null);
      pendingJoin.current = resolve;
      const socket = socketRef.current;
      if (!socket?.connected) {
        applyJoin({ ok: false, error: "Not connected to server" });
        return;
      }
      socket.emit("join-room", { roomId, playerName }, (res: JoinResult) => {
        if (pendingJoin.current) applyJoin(res);
      });
      window.setTimeout(() => {
        if (pendingJoin.current) {
          applyJoin({ ok: false, error: "Server did not respond" });
        }
      }, 8000);
    });
  }, [applyJoin]);

  const makeMove = useCallback(
    (from: string, to: string, promotion?: string) => {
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
    },
    []
  );

  const resign = useCallback(() => {
    socketRef.current?.emit("resign");
  }, []);

  const resetGame = useCallback(() => {
    socketRef.current?.emit("reset-game");
  }, []);

  const leaveRoom = useCallback(() => {
    const old = socketRef.current;
    old?.disconnect();
    setRoomState(null);
    setMyColor(null);
    setIsSpectator(false);
    setError(null);
    setConnected(false);

    const socket = io(SERVER_URL || undefined, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (err) => {
      setConnected(false);
      setError(err.message || "Connection failed");
    });
    socket.on("joined", (res: JoinResult) => applyJoin(res));
    socket.on("room-update", (state: RoomState) => setRoomState(state));
    socket.on("move-made", (state: RoomState) => setRoomState(state));
    socket.on("player-left", ({ state }: { state: RoomState }) => {
      setRoomState(state);
    });
  }, [applyJoin]);

  return {
    connected,
    roomState,
    myColor,
    isSpectator,
    error,
    setError,
    createRoom,
    joinRoom,
    makeMove,
    resign,
    resetGame,
    leaveRoom,
  };
}
