# Blade Chess

Animated multiplayer chess with proper FIDE rules and cinematic capture combat.

## Features

- Full chess rules via [chess.js](https://github.com/jhlywa/chess.js) (castling, en passant, promotion, check/mate, draws)
- Time controls: **1 / 2 / 5 / 10 / 30 min** and **1 hour**, plus Fischer **increments** (+0 / +1 / +2 / +3 / +5 / +10)
- **Play vs AI** (easy / medium / hard) or create/join multiplayer rooms
- Move / capture / check / game-end **sounds** (mute toggle in-game)
- In-game **chat** between players (quick messages + free text; spectators can chat too)
- **WebRTC video call** between seated players (Socket.IO signaling; Start call / Accept; mic & camera toggles). Needs camera/mic permission; HTTPS (or localhost) required.
- Create or join rooms with a 6-character code (or shareable `?code=` link)
- Reconnect with a 90s grace period if a player drops; game pauses while they are offline
- Move history, draw offers, and mutual rematch
- Drag-and-drop or click to move
- On-board capture animations: the attacker strikes, the captured piece is sliced apart, sparks and a shockwave burst from the square
- Authoritative server so both players stay in sync

## Run locally

```bash
# from repo root (installs root concurrent runner if needed)
npm install
npm install --prefix server
npm install --prefix client

npm run dev
```

- Client: http://localhost:5173  
- Server: http://localhost:3001  

Open two browser windows, create a room in one, join with the code (or shared link) in the other.

### Production tip

Set `VITE_SERVER_URL` to your Socket.IO server origin when the client is not served behind the Vite `/socket.io` proxy.
