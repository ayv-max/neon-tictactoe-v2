/**
 * Neon Tic Tac Toe — Backend
 * ---------------------------------------------------------------------------
 * This server does two jobs:
 *   1. (Optional convenience) Serves the ../frontend folder as static files,
 *      so running just this one server gives you the whole app at
 *      http://localhost:3000 — nothing else to start.
 *   2. Runs the Socket.io realtime layer that powers "Play Online" rooms so
 *      two people on two different devices can play against each other.
 *
 * "Play vs AI" and "Pass & Play" (same device) never touch this server —
 * they run entirely in the browser (see frontend/ai.js and frontend/script.js).
 *
 * Deploying frontend and backend SEPARATELY (e.g. frontend on Netlify/Vercel,
 * backend on Render/Railway)? That works too:
 *   - Set FRONTEND_URL below (or via env var) to your frontend's real URL,
 *     so Socket.io's CORS check allows it.
 *   - In frontend/config.js, point BACKEND_URL at this server's deployed URL.
 * ---------------------------------------------------------------------------
 */

const path = require('path');
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;
// If the frontend is hosted on a different origin, set this so Socket.io's
// CORS check allows the connection. '*' (default) allows any origin, which
// is fine for local testing / a quick demo.
const FRONTEND_URL = process.env.FRONTEND_URL || '*';

const io = new Server(server, {
  cors: {
    origin: FRONTEND_URL,
    methods: ['GET', 'POST'],
  },
});

app.use(cors({ origin: FRONTEND_URL }));
app.use(express.json());

// Simple health check — useful when the backend is deployed on its own.
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', rooms: Object.keys(rooms).length });
});

// Convenience: serve the sibling frontend/ folder so `npm start` in this
// folder alone runs the whole app. Harmless (and ignored) if you deploy
// the frontend separately instead.
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ---- In-memory room store -------------------------------------------------
// roomId -> { board, turn, players: { X: socketId, O: socketId }, scores, rematch: Set }
const rooms = {};

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
  [0, 4, 8], [2, 4, 6],           // diagonals
];

function checkResult(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: null };
  }
  return null;
}

function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars
  let id = '';
  for (let i = 0; i < 5; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

function freshRoom() {
  return {
    board: Array(9).fill(null),
    turn: 'X',
    players: {},
    scores: { X: 0, O: 0 },
    rematch: new Set(),
  };
}

function roomIsEmpty(room) {
  return !room.players.X && !room.players.O;
}

io.on('connection', (socket) => {
  // ---- Create a new online room ----
  socket.on('create-room', () => {
    let roomId = generateRoomId();
    while (rooms[roomId]) roomId = generateRoomId();

    const room = freshRoom();
    room.players.X = socket.id;
    rooms[roomId] = room;

    socket.join(roomId);
    socket.data.roomId = roomId;
    socket.data.symbol = 'X';

    socket.emit('room-created', { roomId, symbol: 'X' });
  });

  // ---- Join an existing room by code ----
  socket.on('join-room', (roomId) => {
    roomId = (roomId || '').trim().toUpperCase();
    const room = rooms[roomId];

    if (!room) {
      socket.emit('join-error', 'That room code doesn\'t exist.');
      return;
    }
    if (room.players.X && room.players.O) {
      socket.emit('join-error', 'That room is already full.');
      return;
    }

    const symbol = room.players.X ? 'O' : 'X';
    room.players[symbol] = socket.id;

    socket.join(roomId);
    socket.data.roomId = roomId;
    socket.data.symbol = symbol;

    socket.emit('room-joined', {
      roomId,
      symbol,
      board: room.board,
      turn: room.turn,
      scores: room.scores,
    });

    socket.to(roomId).emit('opponent-joined', { scores: room.scores });
  });

  // ---- A move was made ----
  socket.on('make-move', ({ index }) => {
    const roomId = socket.data.roomId;
    const symbol = socket.data.symbol;
    const room = rooms[roomId];
    if (!room) return;
    if (typeof index !== 'number' || index < 0 || index > 8) return;
    if (room.turn !== symbol) return; // not your turn
    if (room.board[index]) return; // cell occupied
    if (!room.players.X || !room.players.O) return; // opponent not present

    room.board[index] = symbol;
    const result = checkResult(room.board);
    room.turn = symbol === 'X' ? 'O' : 'X';

    if (result && (result.winner === 'X' || result.winner === 'O')) {
      room.scores[result.winner]++;
    }

    io.to(roomId).emit('move-made', {
      board: room.board,
      turn: room.turn,
      result,
      scores: room.scores,
    });
  });

  // ---- Rematch handshake: both players must agree ----
  socket.on('request-rematch', () => {
    const roomId = socket.data.roomId;
    const room = rooms[roomId];
    if (!room) return;

    room.rematch.add(socket.data.symbol);
    socket.to(roomId).emit('rematch-requested', { by: socket.data.symbol });

    const bothIn = room.players.X && room.players.O
      && room.rematch.has('X') && room.rematch.has('O');

    if (bothIn) {
      room.board = Array(9).fill(null);
      room.turn = 'X';
      room.rematch.clear();
      io.to(roomId).emit('game-restarted', { board: room.board, turn: room.turn, scores: room.scores });
    }
  });

  // ---- Leave room deliberately (e.g. back to menu) ----
  socket.on('leave-room', () => {
    handleLeave(socket);
  });

  socket.on('disconnect', () => {
    handleLeave(socket);
  });
});

function handleLeave(socket) {
  const roomId = socket.data.roomId;
  if (!roomId) return;
  const room = rooms[roomId];
  if (!room) return;

  const symbol = socket.data.symbol;
  if (room.players[symbol] === socket.id) delete room.players[symbol];
  room.rematch.delete(symbol);

  socket.to(roomId).emit('opponent-left');
  socket.leave(roomId);
  socket.data.roomId = null;

  if (roomIsEmpty(room)) delete rooms[roomId];
}

server.listen(PORT, () => {
  console.log(`Neon Tic Tac Toe backend running at http://localhost:${PORT}`);
});
