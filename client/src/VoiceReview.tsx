import { useEffect, useRef, useState } from "react";
import { buildGameReview, type ReviewBeat } from "./gameReview";
import { getVolume, isMuted } from "./sounds";
import "./VoiceReview.css";

interface Props {
  available: boolean;
  moves: string[];
  result: string | null;
  roomId: string;
  muted: boolean;
  startSignal: number;
  onShowPly: (ply: number) => void;
}

type Phase = "idle" | "analyzing" | "playing" | "paused" | "done";

function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function readingMs(text: string): number {
  return Math.max(1800, Math.min(7000, text.length * 55));
}

export function VoiceReview({
  available,
  moves,
  result,
  roomId,
  muted,
  startSignal,
  onShowPly,
}: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [beats, setBeats] = useState<ReviewBeat[]>([]);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const runRef = useRef(0);
  const indexRef = useRef(0);
  const beatsRef = useRef<ReviewBeat[]>([]);
  const pausedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  function clearTimer() {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function stopSpeech() {
    clearTimer();
    if (speechSupported()) window.speechSynthesis.cancel();
  }

  function reset() {
    runRef.current += 1;
    stopSpeech();
    pausedRef.current = false;
    indexRef.current = 0;
    beatsRef.current = [];
    setPhase("idle");
    setBeats([]);
    setIndex(0);
    setProgress("");
    setNote("");
  }

  useEffect(() => {
    reset();
    // Reset when the room or the finished game changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, available, moves.length, result]);

  useEffect(() => () => stopSpeech(), []);

  useEffect(() => {
    if (phase === "idle" || phase === "done") return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      stop();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // Stop the spoken review with Escape.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, moves.length]);

  function canSpeak(): boolean {
    return speechSupported() && !isMuted() && getVolume() > 0 && !muted;
  }

  function speakBeat(beatIndex: number, runId: number) {
    const beat = beatsRef.current[beatIndex];
    if (!beat || runId !== runRef.current) return;

    indexRef.current = beatIndex;
    setIndex(beatIndex);
    onShowPly(beat.ply);
    setPhase("playing");
    pausedRef.current = false;

    const advance = () => {
      if (runId !== runRef.current || pausedRef.current) return;
      const next = beatIndex + 1;
      if (next >= beatsRef.current.length) {
        setPhase("done");
        setNote("Review finished.");
        return;
      }
      speakBeat(next, runId);
    };

    if (!canSpeak()) {
      setNote(muted || isMuted() || getVolume() === 0 ? "Sound is off, so the review is shown as text." : "");
      timerRef.current = window.setTimeout(advance, readingMs(beat.text));
      return;
    }

    setNote("");
    const utterance = new SpeechSynthesisUtterance(beat.text);
    utterance.rate = 1.02;
    utterance.pitch = 1;
    utterance.volume = getVolume() / 100;
    const voices = window.speechSynthesis.getVoices();
    const english = voices.find((voice) => voice.lang.toLowerCase().startsWith("en"));
    if (english) utterance.voice = english;
    const startedAt = Date.now();
    const finish = () => {
      if (runId !== runRef.current || pausedRef.current) return;
      const hold = Math.max(0, 900 - (Date.now() - startedAt));
      timerRef.current = window.setTimeout(advance, hold);
    };
    utterance.onend = finish;
    utterance.onerror = (event) => {
      if (event.error === "interrupted" || event.error === "canceled") return;
      finish();
    };
    window.speechSynthesis.cancel();
    window.setTimeout(() => {
      if (runId !== runRef.current || pausedRef.current) return;
      window.speechSynthesis.speak(utterance);
    }, 40);
  }

  async function start() {
    if (!available || phase === "analyzing") return;
    const runId = runRef.current + 1;
    runRef.current = runId;
    stopSpeech();
    setPhase("analyzing");
    setNote("");
    setProgress("Reviewing the game…");

    try {
      const nextBeats = await buildGameReview(moves, result, (done, total) => {
        if (runId === runRef.current) setProgress(`Reviewing the game… ${done}/${total}`);
      });
      if (runId !== runRef.current) return;
      beatsRef.current = nextBeats;
      setBeats(nextBeats);
      setProgress("");
      speakBeat(0, runId);
    } catch {
      if (runId !== runRef.current) return;
      setPhase("idle");
      setProgress("");
      setNote("The review could not be prepared.");
    }
  }

  useEffect(() => {
    if (startSignal > 0) void start();
    // Start only when the shortcut or button asks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startSignal]);

  function pause() {
    if (phase !== "playing") return;
    pausedRef.current = true;
    stopSpeech();
    setPhase("paused");
  }

  function resume() {
    if (phase !== "paused") return;
    speakBeat(indexRef.current, runRef.current);
  }

  function stop() {
    const finalPly = Math.max(0, moves.length);
    reset();
    onShowPly(finalPly);
  }

  if (!available) return null;

  const current = beats[index];

  return (
    <section className="voice-review" aria-label="Voice game review">
      <div className="voice-review-head">
        <h2>Voice review</h2>
        <div className="voice-review-actions">
          {phase === "idle" || phase === "done" ? (
            <button type="button" className="ghost-btn" onClick={() => void start()}>
              {phase === "done" ? "Play again" : "Play review"}
            </button>
          ) : null}
          {phase === "playing" ? (
            <button type="button" className="ghost-btn" onClick={pause}>
              Pause
            </button>
          ) : null}
          {phase === "paused" ? (
            <button type="button" className="ghost-btn" onClick={resume}>
              Resume
            </button>
          ) : null}
          {phase === "playing" || phase === "paused" || phase === "analyzing" ? (
            <button type="button" className="ghost-btn" onClick={stop}>
              Stop
            </button>
          ) : null}
        </div>
      </div>
      {phase === "analyzing" ? <p className="voice-review-line">{progress}</p> : null}
      {current && phase !== "idle" && phase !== "analyzing" ? (
        <p className="voice-review-line" aria-live="polite">
          {current.text}
        </p>
      ) : null}
      {phase === "idle" && !note ? (
        <p className="voice-review-line">Hear a short spoken review of the turning points.</p>
      ) : null}
      {note ? <p className="voice-review-note">{note}</p> : null}
    </section>
  );
}
