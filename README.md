 Neon Tic Tac Toe

A neon-sty#led Tic Tac Toe game, split into a `frontend/` and `backend/` folder.

**Three ways to play:**
1. **Play vs AI** — Easy (random), Medium (mostly-smart), or Unbeatable (perfect minimax, can't be beaten).
2. **Pass & Play** — two people, one device, no link needed, turns alternate automatically.
3. **Play Online** — create a room, share the invite link or 5-character code with a friend on another device, moves sync live via Socket.io.

```
neon-tictactoe/
├── backend/
│   ├── server.js       Express + Socket.io — powers Online rooms, and can also serve the frontend
│   └── package.json
├── frontend/
│   ├── index.html      All screens: menu, difficulty picker, join/waiting room, game board
│   ├── style.css       Neon visual theme (colors/fonts as CSS variables at the top)
│   ├── config.js       The ONE file to edit if you host frontend/backend separately
│   ├── ai.js           Minimax AI (easy / medium / hard)
│   ├── script.js        App logic: screen routing + all 3 game modes
│   └── favicon.svg
└── README.md
```

Vs AI and Pass & Play run **entirely in the browser** — nothing in `frontend/` needs the backend for those two modes. Only "Play Online" talks to `backend/server.js`.

---

## Option A — Run both together (simplest)

The backend is set up to also serve the `frontend/` folder, so one command runs the whole app:

```bash
cd backend
npm install
npm start
```

Open **http://localhost:3000** — you get the full app, all three modes, at one address.

## Option B — Run frontend and backend as two separate servers

Useful if you want hot-reload tools on the frontend, or you're deploying them to two different hosts (e.g. frontend on Netlify/Vercel, backend on Render/Railway).

**1. Start the backend:**
```bash
cd backend
npm install
npm start
```
This runs on `http://localhost:3000` (or `$PORT` if set).

**2. Serve the frontend separately**, e.g.:
```bash
cd frontend
npx serve .          # or: python3 -m http.server 5500, or any static file server
```

**3. Tell the frontend where the backend lives** — open `frontend/config.js`:
```js
window.BACKEND_URL = window.location.origin; // default: assumes same server
```
Change it to your backend's address, e.g.:
```js
window.BACKEND_URL = 'http://localhost:3000';
```
Reload the page. Vs AI / Pass & Play work with no backend at all; Play Online will now connect to whatever `BACKEND_URL` points to.

## Deploying for real (so links work for other people)

- **Backend**: deploy `backend/` to Render, Railway, Fly.io, a VPS, etc. Start command: `npm start`. It respects `process.env.PORT` automatically.
  - If your frontend is hosted on a different domain, set the `FRONTEND_URL` environment variable on the backend to that domain (used for Socket.io's CORS check). Leaving it unset allows any origin, which is fine for a personal/demo project.
- **Frontend**: deploy `frontend/` to Netlify, Vercel, GitHub Pages, or anywhere that serves static files. Set `window.BACKEND_URL` in `config.js` to your deployed backend's URL before deploying.
- Invite links are built from `window.location.href`, so once deployed, "Create Room" automatically generates a real public link — no other code changes needed.

---

## How each mode works

### Vs AI (`frontend/ai.js`)
Minimax algorithm for "Unbeatable" — evaluates every possible line of play, never loses (best case for you is a draw). "Medium" plays optimally ~65% of the time and randomly otherwise, so it's beatable but still a challenge. "Easy" is fully random.

### Pass & Play (`frontend/script.js`, local mode)
No network — two people share one device, the app alternates whose turn it is (X then O).

### Play Online (`backend/server.js` + Socket.io)
- `create-room` — backend generates a unique 5-character room code, creator becomes `X`.
- `join-room` — second player joins as `O` using the code (or the auto-filled invite link).
- `make-move` — backend validates the move (right turn, empty cell, both players present) and broadcasts the new board to both players.
- `request-rematch` — both players must click "Play again" before the board resets.
- Room state lives in memory on the backend; if everyone disconnects, the room cleans itself up.
- `GET /api/health` — simple health-check endpoint, useful when the backend runs standalone.

## Customizing the look

All colors, glows, and fonts live in `frontend/style.css` as CSS variables at the top of the file (`--bg-1`, `--pink`, `--cyan`, `--violet`, etc.) — change those to re-theme the whole app
