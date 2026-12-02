import { useEffect, useState, type FormEvent } from "react";
import { TIME_CONTROLS, type TimeControlMin } from "./timeControls";
import "./Lobby.css";

interface Props {
  connected: boolean;
  error: string | null;
  onCreate: (name: string, timeControlMin: TimeControlMin) => Promise<unknown>;
  onJoin: (roomId: string, name: string) => Promise<unknown>;
  initialCode?: string;
}

export function Lobby({ connected, error, onCreate, onJoin, initialCode }: Props) {
  const [name, setName] = useState(() => localStorage.getItem("blade-chess-name") || "");
  const [roomCode, setRoomCode] = useState(initialCode || "");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"create" | "join">(initialCode ? "join" : "create");
  const [autoTried, setAutoTried] = useState(false);
  const [timeControlMin, setTimeControlMin] = useState<TimeControlMin>(() => {
    const saved = Number(localStorage.getItem("blade-chess-time"));
    return (TIME_CONTROLS.find((t) => t.min === saved)?.min ?? 10) as TimeControlMin;
  });

  useEffect(() => {
    if (initialCode) {
      setRoomCode(initialCode);
      setMode("join");
    }
  }, [initialCode]);

  // Auto-join when arriving via share link and we already have a saved name
  useEffect(() => {
    if (!initialCode || !connected || autoTried || busy) return;
    const saved = localStorage.getItem("blade-chess-name");
    if (!saved) return;
    setAutoTried(true);
    setBusy(true);
    void onJoin(initialCode, saved).finally(() => setBusy(false));
  }, [initialCode, connected, autoTried, busy, onJoin]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim() || "Player";
    localStorage.setItem("blade-chess-name", trimmed);
    localStorage.setItem("blade-chess-time", String(timeControlMin));
    setBusy(true);
    try {
      if (mode === "create") {
        await onCreate(trimmed, timeControlMin);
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
        <p className="lobby-eyebrow">Multiplayer · Clocks · Live combat</p>
        <h1 className="lobby-brand">Blade Chess</h1>
        <p className="lobby-tagline">
          Pick a time control, share a room code, and fight for every square.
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

        {mode === "create" && (
          <fieldset className="time-field">
            <legend>Time control</legend>
            <div className="time-grid" role="radiogroup" aria-label="Time control">
              {TIME_CONTROLS.map((opt) => (
                <button
                  key={opt.min}
                  type="button"
                  role="radio"
                  aria-checked={timeControlMin === opt.min}
                  className={`time-chip ${timeControlMin === opt.min ? "active" : ""}`}
                  onClick={() => setTimeControlMin(opt.min)}
                >
                  <strong>{opt.label}</strong>
                  <span>{opt.blurb}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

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
          {!connected
            ? "Connecting…"
            : busy
              ? "Please wait…"
              : mode === "create"
                ? `Open · ${TIME_CONTROLS.find((t) => t.min === timeControlMin)?.label}`
                : "Enter the arena"}
        </button>

        <p className="lobby-hint">
          Creator picks the clock; joiner inherits it. Flagging loses on time.
        </p>
      </form>
    </div>
  );
}
