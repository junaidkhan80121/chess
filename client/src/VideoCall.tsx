import { useEffect, useRef } from "react";
import type { CallStatus } from "./useVideoCall";
import "./VideoCall.css";

interface Props {
  available: boolean;
  status: CallStatus;
  error: string | null;
  incomingName: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  onStart: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onHangup: () => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
}

function VideoTile({
  stream,
  muted,
  label,
  mirror,
  blank,
  badge,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  label: string;
  mirror?: boolean;
  blank?: boolean;
  badge?: string | null;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
  }, [stream]);

  return (
    <div className={`video-tile ${blank || !stream ? "blank" : ""}`}>
      <video ref={ref} autoPlay playsInline muted={muted} className={mirror ? "mirror" : ""} />
      {(blank || !stream) && <span className="video-placeholder">{label}</span>}
      <span className="video-label">{label}</span>
      {badge && <span className="video-badge">{badge}</span>}
    </div>
  );
}

export function VideoCall({
  available,
  status,
  error,
  incomingName,
  localStream,
  remoteStream,
  micOn,
  camOn,
  onStart,
  onAccept,
  onDecline,
  onHangup,
  onToggleMic,
  onToggleCam,
}: Props) {
  if (!available) return null;

  const inCall = status === "calling" || status === "connecting" || status === "connected";
  const showStage = inCall || status === "ringing";
  const localBadge = [
    !micOn ? "Muted" : null,
    !camOn ? "Camera off" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className={`video-call ${inCall || status === "ringing" ? "expanded" : ""}`} aria-label="Video call">
      <div className="video-call-header">
        <span className="video-call-title">Video call</span>
        <span className={`video-call-status status-${status}`}>
          {status === "idle" && "Ready"}
          {status === "calling" && "Calling…"}
          {status === "ringing" && "Incoming call"}
          {status === "connecting" && "Connecting…"}
          {status === "connected" && "Live"}
          {status === "error" && "Error"}
        </span>
      </div>

      {status === "ringing" && (
        <div className="video-incoming" role="dialog" aria-label="Incoming video call">
          <p>
            <strong>{incomingName || "Opponent"}</strong> is calling
          </p>
          <div className="video-incoming-actions">
            <button type="button" className="video-btn accept" onClick={onAccept}>
              Accept
            </button>
            <button type="button" className="video-btn decline" onClick={onDecline}>
              Decline
            </button>
          </div>
        </div>
      )}

      {showStage && status !== "ringing" && (
        <div className="video-stage">
          <VideoTile stream={remoteStream} label="Opponent" blank={!remoteStream} />
          <VideoTile
            stream={localStream}
            label="You"
            muted
            mirror
            blank={!localStream || !camOn}
            badge={localBadge || null}
          />
        </div>
      )}

      {error && <p className="video-error">{error}</p>}

      <div className="video-controls">
        {status === "idle" || status === "error" ? (
          <button type="button" className="video-btn start" onClick={onStart}>
            Start call
          </button>
        ) : status === "ringing" ? null : (
          <>
            <button
              type="button"
              className={`video-btn toggle ${micOn ? "" : "off"}`}
              onClick={onToggleMic}
              aria-pressed={!micOn}
              title={micOn ? "Mute microphone" : "Unmute microphone"}
            >
              {micOn ? "Mute mic" : "Unmute mic"}
            </button>
            <button
              type="button"
              className={`video-btn toggle ${camOn ? "" : "off"}`}
              onClick={onToggleCam}
              aria-pressed={!camOn}
              title={camOn ? "Turn camera off" : "Turn camera on"}
            >
              {camOn ? "Close camera" : "Open camera"}
            </button>
            <button type="button" className="video-btn hangup" onClick={onHangup}>
              End call
            </button>
          </>
        )}
      </div>
    </section>
  );
}
