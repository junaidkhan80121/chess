# Blade Chess

Animated multiplayer chess with proper FIDE rules and cinematic capture combat.

## Features

- Full chess rules via [chess.js](https://github.com/jhlywa/chess.js) (castling, en passant, promotion, check/mate, draws)
- Time controls: **1 / 2 / 5 / 10 / 30 min** and **1 hour** (flag = loss on time)
- Create or join rooms with a 6-character code
- On-board capture animations with 3D-styled pieces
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
