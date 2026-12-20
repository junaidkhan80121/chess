import { useCallback, useState } from "react";
import { Lobby, type CreateOptions } from "./Lobby";
import { GameRoom } from "./GameRoom";
import { useGameSocket } from "./useGameSocket";

function readInviteCode(): string | undefined {
  const code = new URLSearchParams(window.location.search).get("code");
  return code ? code.trim().toUpperCase() : undefined;
}

export default function App() {
  const [inviteCode, setInviteCode] = useState<string | undefined>(readInviteCode);
  const {
    socket,
    connected,
    roomState,
    myColor,
    isSpectator,
    error,
    createRoom,
    joinRoom,
    queueRated,
    cancelQueue,
    queueWaiting,
    myRating,
    profile,
    updateProfile,
    makeMove,
    resign,
    abortGame,
    offerDraw,
    declineDraw,
    requestTakeback,
    declineTakeback,
    requestRematch,
    sendChat,
    leaveRoom,
    chatMessages,
  } = useGameSocket();

  const handleLeave = useCallback(() => {
    leaveRoom();
    setInviteCode(undefined);
  }, [leaveRoom]);

  const handleCreate = useCallback(
    (opts: CreateOptions) =>
      createRoom({
        playerName: opts.name,
        timeControlMin: opts.timeControlMin,
        incrementSec: opts.incrementSec,
        vsAi: opts.vsAi,
        aiDifficulty: opts.aiDifficulty,
      }),
    [createRoom]
  );

  const handleQueue = useCallback(
    (name: string, timeControlMin: CreateOptions["timeControlMin"], incrementSec: CreateOptions["incrementSec"]) =>
      queueRated(name, timeControlMin, incrementSec),
    [queueRated]
  );

  if (!roomState) {
    return (
      <Lobby
        connected={connected}
        error={error}
        onCreate={handleCreate}
        onJoin={joinRoom}
        onQueue={handleQueue}
        onCancelQueue={cancelQueue}
        queueWaiting={queueWaiting}
        myRating={myRating}
        profile={profile}
        onSaveProfile={updateProfile}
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
      onAbort={abortGame}
      onOfferDraw={offerDraw}
      onDeclineDraw={declineDraw}
      onRequestTakeback={requestTakeback}
      onDeclineTakeback={declineTakeback}
      onRematch={requestRematch}
      onLeave={handleLeave}
      chatMessages={chatMessages}
      onSendChat={sendChat}
      socket={socket}
    />
  );
}
