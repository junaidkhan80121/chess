import { useState, type FormEvent } from "react";
import "./Lobby.css";

interface Props {
  connected: boolean;
  error: string | null;
  onCreate: (name: string) => Promise<unknown>;
  onJoin: (roomId: string, name: string) => Promise<unknown>;
}

export function Lobby({ connected, error, onCreate, onJoin }: Props) {
  const [name, setName] = useState(() => localStorage.getItem("blade-chess-name") || "");
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"create" | "join">("create");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim() || "Player";
    localStorage.setItem("blade-chess-name", trimmed);
    setBusy(true);
    try {
      if (mode === "create") {
        await onCreate(trimmed);
      } else {
        await onJoin(roomCode.trim().toUpperCase(), trimmed);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lobby">
      <div className="lobby-bg" aria-hidden />
      <div className="lobby-grid" aria-hidden />

      <header className="lobby-hero">
        <p className="lobby-eyebrow">Multiplayer · Real rules · Live combat</p>
        <h1 className="lobby-brand">Blade Chess</h1>
        <p className="lobby-tagline">
          Challenge a rival across the board. Captures erupt into blade clashes —
          every piece fights for the square.
        </p>
      </header>

      <form className="lobby-panel" onSubmit={handleSubmit}>
        <div className="mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "create"}
            className={mode === "create" ? "active" : ""}
            onClick={() => setMode("create")}
          >
            Create room
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "join"}
            className={mode === "join" ? "active" : ""}
            onClick={() => setMode("join")}
          >
            Join room
          </button>
        </div>

        <label className="field">
          <span>Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Commander"
            maxLength={20}
            autoComplete="nickname"
          />
        </label>

        {mode === "join" && (
          <label className="field">
            <span>Room code</span>
            <input
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
              maxLength={6}
              autoCapitalize="characters"
              spellCheck={false}
              required
            />
          </label>
        )}

        {error && <p className="lobby-error">{error}</p>}

        <button className="lobby-cta" type="submit" disabled={busy || !connected}>
          {!connected ? "Connecting…" : busy ? "Please wait…" : mode === "create" ? "Open the arena" : "Enter the arena"}
        </button>

        <p className="lobby-hint">
          Share the 6-character room code with your opponent. Full FIDE rules —
          check, castling, en passant, promotion.
        </p>
      </form>
    </div>
  );
}
