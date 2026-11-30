import { useCallback, useState } from "react";
import { Lobby } from "./Lobby";
import { GameRoom } from "./GameRoom";
import { useGameSocket } from "./useGameSocket";

function readInviteCode(): string | undefined {
  const code = new URLSearchParams(window.location.search).get("code");
  return code ? code.trim().toUpperCase() : undefined;
}

export default function App() {
  const [inviteCode, setInviteCode] = useState<string | undefined>(readInviteCode);
  const {
    connected,
    roomState,
    myColor,
    isSpectator,
    error,
    createRoom,
    joinRoom,
    makeMove,
    resign,
    offerDraw,
    declineDraw,
    requestRematch,
    leaveRoom,
  } = useGameSocket();

  const handleLeave = useCallback(() => {
    leaveRoom();
    setInviteCode(undefined);
  }, [leaveRoom]);

  if (!roomState) {
    return (
      <Lobby
        connected={connected}
        error={error}
        onCreate={createRoom}
        onJoin={joinRoom}
        initialCode={inviteCode}
      />
    );
  }

  return (
    <GameRoom
      state={roomState}
      myColor={myColor}
      isSpectator={isSpectator}
      connected={connected}
      error={error}
      onMove={makeMove}
      onResign={resign}
      onOfferDraw={offerDraw}
      onDeclineDraw={declineDraw}
      onRematch={requestRematch}
      onLeave={handleLeave}
    />
  );
}
