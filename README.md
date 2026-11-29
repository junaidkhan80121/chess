# Blade Chess

Animated multiplayer chess with proper FIDE rules and cinematic capture combat.

## Features

- Full chess rules via [chess.js](https://github.com/jhlywa/chess.js) (castling, en passant, promotion, check/mate, draws)
- Create or join rooms with a 6-character code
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

Open two browser windows, create a room in one, join with the code in the other.

## Stack

- React + Vite (client)
- Express + Socket.IO (server)
- chess.js (rules)
