import { Lobby } from "./Lobby";
import { GameRoom } from "./GameRoom";
import { useGameSocket } from "./useGameSocket";

export default function App() {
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
    resetGame,
    leaveRoom,
  } = useGameSocket();

  if (!roomState) {
    return (
      <Lobby
        connected={connected}
        error={error}
        onCreate={createRoom}
        onJoin={joinRoom}
      />
    );
  }

  return (
    <GameRoom
      state={roomState}
      myColor={myColor}
      isSpectator={isSpectator}
      error={error}
      onMove={makeMove}
      onResign={resign}
      onReset={resetGame}
      onLeave={leaveRoom}
    />
  );
}
