import { useEffect, useId, useRef, useState } from "react";
import { getVolume, playSound, setVolume } from "./sounds";
import "./SoundControl.css";

interface Props {
  muted: boolean;
  onToggleMute: () => void;
}

export function SoundControl({ muted, onToggleMute }: Props) {
  const [open, setOpen] = useState(false);
  const [volume, setVolumeUi] = useState(() => getVolume());
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const changedRef = useRef(false);
  const panelId = useId();
  const sliderId = useId();

  useEffect(() => {
    if (!open) return;

    function place() {
      const root = rootRef.current;
      if (!root) return;
      const rect = root.getBoundingClientRect();
      const width = Math.min(240, window.innerWidth - 24);
      setPosition({
        top: rect.bottom + 8,
        left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
      });
    }

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector(".shortcut-overlay")) return;
      event.preventDefault();
      setOpen(false);
      toggleRef.current?.focus();
    }

    function onFocusIn(event: FocusEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    place();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  function preview() {
    if (!changedRef.current) return;
    changedRef.current = false;
    playSound("move");
  }

  return (
    <div className="sound-control" ref={rootRef}>
      <button
        type="button"
        className="leave-btn mute-btn"
        onClick={onToggleMute}
        aria-pressed={muted}
        title={muted ? "Unmute sounds (M)" : "Mute sounds (M)"}
      >
        {muted ? "Muted" : "Sound"}
      </button>
      <button
        ref={toggleRef}
        type="button"
        className="leave-btn volume-toggle"
        onClick={() => {
          if (!open && rootRef.current) {
            const rect = rootRef.current.getBoundingClientRect();
            const width = Math.min(240, window.innerWidth - 24);
            setPosition({
              top: rect.bottom + 8,
              left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
            });
          }
          setOpen((v) => !v);
        }}
        aria-label="Adjust volume"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="Adjust volume"
      >
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          id={panelId}
          className="volume-panel"
          role="group"
          aria-label="Sound settings"
          style={{ top: position.top, left: position.left }}
        >
          <div className="volume-heading">
            <label htmlFor={sliderId}>Sound volume</label>
            <span>{volume}%</span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={100}
            step={1}
            value={volume}
            aria-valuetext={`${volume}%`}
            onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              setVolumeUi(next);
              changedRef.current = true;
            }}
            onPointerUp={preview}
            onKeyUp={preview}
            onBlur={preview}
          />
          {muted && <p className="volume-hint">Sounds are muted. Unmute to hear them.</p>}
        </div>
      )}
    </div>
  );
}
