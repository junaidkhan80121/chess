import { useEffect, useState, type FormEvent } from "react";
import {
  AI_DIFFICULTIES,
  INCREMENT_OPTIONS,
  TIME_CONTROLS,
  type AiDifficulty,
  type IncrementSec,
  type TimeControlMin,
} from "./timeControls";
import "./Lobby.css";

export interface CreateOptions {
  name: string;
  timeControlMin: TimeControlMin;
  incrementSec: IncrementSec;
  vsAi?: boolean;
  aiDifficulty?: AiDifficulty;
}

interface Props {
  connected: boolean;
  error: string | null;
  onCreate: (opts: CreateOptions) => Promise<unknown>;
  onJoin: (roomId: string, name: string) => Promise<unknown>;
  initialCode?: string;
}

export function Lobby({ connected, error, onCreate, onJoin, initialCode }: Props) {
  const [name, setName] = useState(() => localStorage.getItem("blade-chess-name") || "");
  const [roomCode, setRoomCode] = useState(initialCode || "");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"create" | "join" | "ai">(initialCode ? "join" : "create");
  const [autoTried, setAutoTried] = useState(false);
  const [timeControlMin, setTimeControlMin] = useState<TimeControlMin>(() => {
    const saved = Number(localStorage.getItem("blade-chess-time"));
    return (TIME_CONTROLS.find((t) => t.min === saved)?.min ?? 10) as TimeControlMin;
  });
  const [incrementSec, setIncrementSec] = useState<IncrementSec>(() => {
    const saved = Number(localStorage.getItem("blade-chess-inc"));
    return (INCREMENT_OPTIONS.find((t) => t.sec === saved)?.sec ?? 0) as IncrementSec;
  });
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>(() => {
    const saved = localStorage.getItem("blade-chess-ai");
    return (AI_DIFFICULTIES.find((d) => d.id === saved)?.id ?? "medium") as AiDifficulty;
  });

  useEffect(() => {
    if (initialCode) {
      setRoomCode(initialCode);
      setMode("join");
    }
  }, [initialCode]);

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
    localStorage.setItem("blade-chess-inc", String(incrementSec));
    localStorage.setItem("blade-chess-ai", aiDifficulty);
    setBusy(true);
    try {
      if (mode === "join") {
        await onJoin(roomCode.trim().toUpperCase(), trimmed);
      } else {
        await onCreate({
          name: trimmed,
          timeControlMin,
          incrementSec,
          vsAi: mode === "ai",
          aiDifficulty: mode === "ai" ? aiDifficulty : undefined,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const ctaLabel = (() => {
    if (!connected) return "Connecting…";
    if (busy) return "Please wait…";
    if (mode === "join") return "Enter the arena";
    const base = TIME_CONTROLS.find((t) => t.min === timeControlMin)?.label ?? "";
    const clock = incrementSec > 0 ? `${base.replace(" min", "").replace("1 hour", "1h")}+${incrementSec}` : base;
    if (mode === "ai") return `Fight bot · ${clock}`;
    return `Open · ${clock}`;
  })();

  return (
    <div className="lobby">
      <div className="lobby-bg" aria-hidden />
      <div className="lobby-grid" aria-hidden />

      <header className="lobby-hero">
        <p className="lobby-eyebrow">Multiplayer · AI · Clocks · Combat</p>
        <h1 className="lobby-brand">Blade Chess</h1>
        <p className="lobby-tagline">
          Pick a clock, challenge a friend or the bot, and fight for every square.
        </p>
      </header>

      <form className="lobby-panel" onSubmit={handleSubmit}>
        <div className="mode-tabs mode-tabs-3" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "create"}
            className={mode === "create" ? "active" : ""}
            onClick={() => setMode("create")}
          >
            Create
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "join"}
            className={mode === "join" ? "active" : ""}
            onClick={() => setMode("join")}
          >
            Join
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ai"}
            className={mode === "ai" ? "active" : ""}
            onClick={() => setMode("ai")}
          >
            vs AI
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

        {(mode === "create" || mode === "ai") && (
          <>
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

            <fieldset className="time-field">
              <legend>Increment (per move)</legend>
              <div className="time-grid inc-grid" role="radiogroup" aria-label="Increment">
                {INCREMENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.sec}
                    type="button"
                    role="radio"
                    aria-checked={incrementSec === opt.sec}
                    className={`time-chip ${incrementSec === opt.sec ? "active" : ""}`}
                    onClick={() => setIncrementSec(opt.sec)}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.blurb}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}

        {mode === "ai" && (
          <fieldset className="time-field">
            <legend>Bot strength</legend>
            <div className="time-grid ai-grid" role="radiogroup" aria-label="AI difficulty">
              {AI_DIFFICULTIES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={aiDifficulty === opt.id}
                  className={`time-chip ${aiDifficulty === opt.id ? "active" : ""}`}
                  onClick={() => setAiDifficulty(opt.id)}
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
          {ctaLabel}
        </button>

        <p className="lobby-hint">
          {mode === "ai"
            ? "You play White. Fischer increment adds time after each of your moves."
            : "Creator picks the clock; joiner inherits it. Flagging loses on time."}
        </p>
      </form>
    </div>
  );
}
