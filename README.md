# Chessly

Animated multiplayer chess with proper FIDE rules and cinematic capture combat.

## Features

- Full chess rules via [chess.js](https://github.com/jhlywa/chess.js) (castling, en passant, promotion, check/mate, draws)
- Time controls: **1 / 2 / 5 / 10 / 30 min** and **1 hour**, plus Fischer **increments** (+0 / +1 / +2 / +3 / +5 / +10)
- **Play vs AI** (easy / medium / hard) or create/join multiplayer rooms
- Move / capture / check / game-end **sounds** (mute toggle and volume slider in-game, saved locally)
- **Profile** — save a display name on this device and on the server; it is used when you create, join, or queue
- In-game **chat** between players (quick messages + free text; spectators can chat too)
- **WebRTC video call** between seated players (Socket.IO signaling; Start call / Accept; mic & camera toggles). Needs camera/mic permission; HTTPS (or localhost) required.
- Create or join rooms with a 6-character code (or shareable `?code=` link)
- Reconnect with a 90s grace period if a player drops; game pauses while they are offline
- Move history, draw offers, and mutual rematch
- Replay a match from the move list: rewind, step forward, click a move, or press Play. Arrow keys step, Space plays or pauses
- **Voice review** after a game: the engine finds the turning points and the browser speaks a short commentary while the board follows along

- Abort before the first move (no Elo change) and resign with a confirmation step
- Leave asks for confirmation during a live game so a seat is not given up by accident
- Board themes: Walnut, Emerald, Midnight, Ivory, Rosewood, Slate (saved locally)
- Light and dark mode for the site chrome, saved locally and defaulting to the system setting
- Flip board, copy PGN, and pre-moves (queue a move on opponent’s turn)
- Takeback requests (mutual accept; auto-accepted vs AI)
- Piece sets: Classic, Modern, and Mono, each with its own piece shapes
- Engine eval bar for spectators and finished games
- **Elo ratings** — every finished match between two players updates both ratings; the result screen shows the new Elo and the change
- **Rated matchmaking** — queue by clock and rating
- Mobile polish and installable **PWA** (touch drag, larger targets, standalone display)
- Drag-and-drop or click to move
- Keyboard shortcuts: **←/→** replay, **Space** play, **F** flip, **M** mute, **C** chat, **P** copy PGN, **V** voice review, **D** dark mode, **Q/R/B/N** promotion, **Esc** cancel, **?** help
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

## Deploy on Render (recommended: one Web Service)

The server can serve the built Vite client from `client/dist`, so Socket.IO stays same-origin (no `VITE_SERVER_URL` needed).

1. Push this repo to GitHub.
2. In [Render](https://dashboard.render.com) → **New** → **Blueprint** (uses `render.yaml`),  
   **or** **New** → **Web Service** and connect the repo with:
   - **Root Directory:** leave blank (repo root)
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Instance type:** Free is fine to try
3. Deploy. Open the service URL (HTTPS). Create a room in one tab, join in another.

Notes:
- Free tier spins down after idle; first load may be slow.
- Video calls need HTTPS (Render gives you that) and both players must allow camera/mic.
- Rooms live in memory — restarting the service clears active games.

### Split deploy (optional)

If you host the client separately (Static Site), set build env `VITE_SERVER_URL` to your Web Service origin (e.g. `https://blade-chess.onrender.com`) and keep the API as its own Web Service (`npm install --prefix server` / `npm start --prefix server`).
