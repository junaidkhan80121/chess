import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { Color } from "./types";

export type CallStatus =
  | "idle"
  | "calling"
  | "ringing"
  | "connecting"
  | "connected"
  | "error";

interface WebrtcSignal {
  type: "invite" | "accept" | "decline" | "hangup" | "offer" | "answer" | "ice";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit | null;
  from?: Color;
  fromName?: string;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

async function getMedia(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video: {
      facingMode: "user",
      width: { ideal: 640 },
      height: { ideal: 480 },
    },
  });
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

interface Options {
  socket: Socket | null;
  enabled: boolean;
  opponentOnline: boolean;
  myColor: Color | null;
}

export function useVideoCall({ socket, enabled, opponentOnline, myColor }: Options) {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [incomingName, setIncomingName] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const remoteRef = useRef<MediaStream | null>(null);
  const makingOffer = useRef(false);
  const polite = useRef(false);
  const ignoreOffer = useRef(false);
  const statusRef = useRef<CallStatus>("idle");
  const myColorRef = useRef<Color | null>(myColor);
  myColorRef.current = myColor;

  const setCallStatus = useCallback((next: CallStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const send = useCallback(
    (payload: WebrtcSignal) => {
      socket?.emit("webrtc", payload);
    },
    [socket]
  );

  const cleanup = useCallback(() => {
    makingOffer.current = false;
    ignoreOffer.current = false;
    pcRef.current?.close();
    pcRef.current = null;
    stopStream(localRef.current);
    localRef.current = null;
    remoteRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setIncomingName(null);
    setMicOn(true);
    setCamOn(true);
    setCallStatus("idle");
  }, [setCallStatus]);

  const ensurePc = useCallback(() => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        send({ type: "ice", candidate: ev.candidate.toJSON() });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      remoteRef.current = stream;
      setRemoteStream(stream);
      setCallStatus("connected");
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "failed" || state === "disconnected" || state === "closed") {
        if (statusRef.current !== "idle") {
          cleanup();
        }
      } else if (state === "connected") {
        setCallStatus("connected");
      }
    };

    return pc;
  }, [cleanup, send, setCallStatus]);

  const attachLocal = useCallback(
    async (stream: MediaStream) => {
      localRef.current = stream;
      setLocalStream(stream);
      const pc = ensurePc();
      for (const track of stream.getTracks()) {
        const already = pc.getSenders().some((s) => s.track?.id === track.id);
        if (!already) pc.addTrack(track, stream);
      }
    },
    [ensurePc]
  );

  const hangup = useCallback(
    (notify = true) => {
      if (notify && statusRef.current !== "idle") {
        send({ type: "hangup" });
      }
      cleanup();
      setError(null);
    },
    [cleanup, send]
  );

  const startCall = useCallback(async () => {
    if (!enabled || !opponentOnline || !socket?.connected) return;
    if (statusRef.current !== "idle") return;

    setError(null);
    polite.current = false;
    setCallStatus("calling");
    send({ type: "invite" });

    try {
      const stream = await getMedia();
      await attachLocal(stream);
    } catch {
      setError("Camera/mic permission denied");
      setCallStatus("error");
      send({ type: "hangup" });
      cleanup();
    }
  }, [attachLocal, cleanup, enabled, opponentOnline, send, setCallStatus, socket]);

  const acceptCall = useCallback(async () => {
    if (statusRef.current !== "ringing") return;
    setError(null);
    polite.current = true;
    setCallStatus("connecting");
    send({ type: "accept" });

    try {
      const stream = await getMedia();
      await attachLocal(stream);
    } catch {
      setError("Camera/mic permission denied");
      setCallStatus("error");
      send({ type: "decline" });
      cleanup();
    }
  }, [attachLocal, cleanup, send, setCallStatus]);

  const declineCall = useCallback(() => {
    send({ type: "decline" });
    cleanup();
    setError(null);
  }, [cleanup, send]);

  const toggleMic = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicOn(track.enabled);
  }, []);

  const toggleCam = useCallback(() => {
    const track = localRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCamOn(track.enabled);
  }, []);

  useEffect(() => {
    if (!socket || !enabled) return;

    const onSignal = async (msg: WebrtcSignal) => {
      if (!msg?.type) return;

      if (msg.type === "invite") {
        if (statusRef.current === "calling") {
          // Both dialed at once — Black yields and accepts; White keeps caller role.
          if (myColorRef.current === "b") {
            polite.current = true;
            setIncomingName(msg.fromName || "Opponent");
            setCallStatus("connecting");
            send({ type: "accept" });
          }
          return;
        }
        if (statusRef.current !== "idle") {
          send({ type: "decline" });
          return;
        }
        setIncomingName(msg.fromName || "Opponent");
        setCallStatus("ringing");
        return;
      }

      if (msg.type === "decline" || msg.type === "hangup") {
        cleanup();
        if (msg.type === "decline") setError("Call declined");
        return;
      }

      if (msg.type === "accept") {
        if (statusRef.current !== "calling") return;
        setCallStatus("connecting");
        try {
          const pc = ensurePc();
          makingOffer.current = true;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          send({ type: "offer", sdp: pc.localDescription ?? offer });
        } catch {
          setError("Could not start call");
          hangup(true);
        } finally {
          makingOffer.current = false;
        }
        return;
      }

      if (msg.type === "offer" && msg.sdp) {
        const pc = ensurePc();
        const offerCollision =
          makingOffer.current || pc.signalingState !== "stable";
        ignoreOffer.current = !polite.current && offerCollision;
        if (ignoreOffer.current) return;

        try {
          await pc.setRemoteDescription(msg.sdp);
          if (!localRef.current) {
            const stream = await getMedia();
            await attachLocal(stream);
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          send({ type: "answer", sdp: pc.localDescription ?? answer });
          setCallStatus("connecting");
        } catch {
          setError("Could not answer call");
          hangup(true);
        }
        return;
      }

      if (msg.type === "answer" && msg.sdp) {
        try {
          const pc = ensurePc();
          await pc.setRemoteDescription(msg.sdp);
          setCallStatus("connecting");
        } catch {
          setError("Could not connect call");
          hangup(true);
        }
        return;
      }

      if (msg.type === "ice" && msg.candidate) {
        try {
          const pc = ensurePc();
          await pc.addIceCandidate(msg.candidate);
        } catch {
          if (!ignoreOffer.current) {
            /* ignore late/failed ice */
          }
        }
      }
    };

    socket.on("webrtc", onSignal);
    return () => {
      socket.off("webrtc", onSignal);
    };
  }, [attachLocal, cleanup, enabled, ensurePc, hangup, send, setCallStatus, socket]);

  useEffect(() => {
    if (!enabled || !opponentOnline) {
      if (statusRef.current !== "idle") hangup(true);
    }
  }, [enabled, hangup, opponentOnline]);

  const hangupRef = useRef(hangup);
  hangupRef.current = hangup;
  useEffect(() => {
    return () => {
      hangupRef.current(true);
    };
  }, []);

  return {
    status,
    error,
    incomingName,
    localStream,
    remoteStream,
    micOn,
    camOn,
    startCall,
    acceptCall,
    declineCall,
    hangup: () => hangup(true),
    toggleMic,
    toggleCam,
  };
}
