import { useEffect, useState, type FormEvent } from "react";
import {
  AI_DIFFICULTIES,
  INCREMENT_OPTIONS,
  TIME_CONTROLS,
  type AiDifficulty,
  type IncrementSec,
  type TimeControlMin,
} from "./timeControls";
import { loadCachedRating } from "./playerId";
import type { PlayerProfile } from "./types";
import { ProfileSheet } from "./ProfileSheet";
import type { ColorMode } from "./colorMode";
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
  onQueue: (name: string, timeControlMin: TimeControlMin, incrementSec: IncrementSec) => Promise<unknown>;
  onCancelQueue: () => void;
  queueWaiting: number | null;
  myRating: number | null;
  profile: PlayerProfile;
  onSaveProfile: (name: string) => void;
  initialCode?: string;
  colorMode: ColorMode;
  onToggleColorMode: () => void;
}

export function Lobby({
  connected,
  error,
  onCreate,
  onJoin,
  onQueue,
  onCancelQueue,
  queueWaiting,
  myRating,
  profile,
  onSaveProfile,
  initialCode,
  colorMode,
  onToggleColorMode,
}: Props) {
  const [name, setName] = useState(profile.name);
  const [profileOpen, setProfileOpen] = useState(false);
  const [roomCode, setRoomCode] = useState(initialCode || "");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"create" | "join" | "ai" | "rated">(initialCode ? "join" : "create");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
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
    setName(profile.name);
  }, [profile.name]);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  useEffect(() => {
    if (!initialCode || !connected || autoTried || busy) return;
    const saved = profile.name;
    if (!saved) return;
    setAutoTried(true);
    setBusy(true);
    void onJoin(initialCode, saved).finally(() => setBusy(false));
  }, [initialCode, connected, autoTried, busy, onJoin, profile.name]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim() || "Player";
    onSaveProfile(trimmed);
    localStorage.setItem("blade-chess-time", String(timeControlMin));
    localStorage.setItem("blade-chess-inc", String(incrementSec));
    localStorage.setItem("blade-chess-ai", aiDifficulty);
    setBusy(true);
    try {
      if (mode === "join") {
        await onJoin(roomCode.trim().toUpperCase(), trimmed);
      } else if (mode === "rated") {
        await onQueue(trimmed, timeControlMin, incrementSec);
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
    if (mode === "ai") return `Play bot · ${clock}`;
    if (mode === "rated") return `Find opponent · ${clock}`;
    return `Open · ${clock}`;
  })();

  const ratingLabel = myRating ?? loadCachedRating();
  const searching = queueWaiting != null;

  return (
    <div className="lobby">
      <div className="lobby-bg" aria-hidden />
      <div className="lobby-grid" aria-hidden />

      <header className="lobby-hero">
        <p className="lobby-eyebrow">Online chess</p>
        <h1 className="lobby-brand">Blade Chess</h1>
        <p className="lobby-tagline">
          Play a friend, find a rated match, or practice against the bot.
        </p>
        <p className="lobby-rating">Your rating · {ratingLabel}</p>
        <div className="lobby-actions">
          <button type="button" className="lobby-profile-btn" onClick={() => setProfileOpen(true)}>
            {profile.name || "Set your name"} · {ratingLabel}
          </button>
          <button
            type="button"
            className="lobby-mode-btn"
            onClick={onToggleColorMode}
            aria-pressed={colorMode === "dark"}
            title={colorMode === "dark" ? "Switch to light mode (D)" : "Switch to dark mode (D)"}
          >
            {colorMode === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      <form className="lobby-panel" onSubmit={handleSubmit}>
        <div className="mode-tabs mode-tabs-4" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "create"}
            className={mode === "create" ? "active" : ""}
            onClick={() => setMode("create")}
            disabled={searching}
          >
            Create
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "join"}
            className={mode === "join" ? "active" : ""}
            onClick={() => setMode("join")}
            disabled={searching}
          >
            Join
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "rated"}
            className={mode === "rated" ? "active" : ""}
            onClick={() => setMode("rated")}
            disabled={searching}
          >
            Rated
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ai"}
            className={mode === "ai" ? "active" : ""}
            onClick={() => setMode("ai")}
            disabled={searching}
          >
            vs AI
          </button>
        </div>

        <label className="field">
          <span>Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            maxLength={20}
            autoComplete="nickname"
          />
        </label>

        {(mode === "create" || mode === "ai" || mode === "rated") && (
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

        {error && error !== "Queue cancelled" && <p className="lobby-error">{error}</p>}

        {searching ? (
          <div className="lobby-queue" role="status">
            <p>Looking for a rated opponent…</p>
            <p className="lobby-hint">{queueWaiting} waiting in this pool</p>
            <button type="button" className="lobby-cta secondary" onClick={onCancelQueue}>
              Cancel search
            </button>
          </div>
        ) : (
          <button className="lobby-cta" type="submit" disabled={busy || !connected}>
            {ctaLabel}
          </button>
        )}

        {installEvent && (
          <button
            type="button"
            className="lobby-install"
            onClick={() => {
              void installEvent.prompt();
              setInstallEvent(null);
            }}
          >
            Install app
          </button>
        )}

        <p className="lobby-hint">
          {mode === "ai"
            ? "You play White. Fischer increment adds time after each of your moves."
            : mode === "rated"
              ? "Matched by time control and rating. Results update your Elo."
              : "Creator picks the clock; joiner inherits it. Finished games update both players' Elo."}
        </p>
      </form>

      <ProfileSheet
        open={profileOpen}
        name={profile.name}
        rating={ratingLabel}
        onClose={() => setProfileOpen(false)}
        onSave={(next) => {
          onSaveProfile(next);
          setProfileOpen(false);
        }}
      />
    </div>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}
