/**
 * Neon Tic Tac Toe — front-end app logic
 * Three modes:
 *   'ai'     — you (X) vs the computer (O), all client-side (ai.js)
 *   'local'  — two people, one device, alternating taps
 *   'online' — two people, two devices, synced via Socket.io (server.js)
 */

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const state = {
  mode: null,
  board: Array(9).fill(null),
  turn: 'X',
  mySymbol: 'X',
  difficulty: 'hard',
  roomId: null,
  scores: { X: 0, O: 0 },
  gameOver: false,
  opponentPresent: false,
};

let socket = null;
function getSocket() {
  // window.BACKEND_URL comes from config.js — same origin by default,
  // or a separate backend URL if frontend/backend are hosted apart.
  // Connecting lazily (only when an online action is first used) means
  // Vs AI / Pass & Play keep working even if the Socket.io script or the
  // backend is unreachable — only "Play Online" needs it.
  if (!socket) {
    if (typeof io === 'undefined') {
      showToast('Online play is unavailable right now (couldn\'t load Socket.io).');
      throw new Error('Socket.io client not loaded');
    }
    socket = io(window.BACKEND_URL);
    registerSocketHandlers(socket);
  }
  return socket;
}

// ---------------------------------------------------------------------------
// Screen routing
// ---------------------------------------------------------------------------
function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), 2200);
}

// ---------------------------------------------------------------------------
// Game helpers
// ---------------------------------------------------------------------------
function checkResult(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((c) => c !== null)) return { winner: 'draw', line: null };
  return null;
}

function resetBoardState() {
  state.board = Array(9).fill(null);
  state.turn = 'X';
  state.gameOver = false;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function renderBoard(winLine) {
  document.querySelectorAll('.cell').forEach((cell) => {
    const i = Number(cell.dataset.index);
    const val = state.board[i];
    cell.classList.remove('x', 'o', 'filled', 'disabled', 'win-cell');
    cell.textContent = val || '';
    if (val === 'X') cell.classList.add('x', 'filled');
    if (val === 'O') cell.classList.add('o', 'filled');
    if (val || state.gameOver) cell.classList.add('disabled');
    if (winLine && winLine.includes(i)) cell.classList.add('win-cell');
  });
}

function updatePlayersBar() {
  document.getElementById('card-x').classList.toggle('active', state.turn === 'X' && !state.gameOver);
  document.getElementById('card-o').classList.toggle('active', state.turn === 'O' && !state.gameOver);
  document.getElementById('score-x').textContent = state.scores.X;
  document.getElementById('score-o').textContent = state.scores.O;

  const dots = document.querySelectorAll('#turn-dots span');
  dots.forEach((d, i) => d.classList.toggle('lit', i === (state.turn === 'X' ? 0 : 2) || i === 1));
}

function setNames(nameX, nameO) {
  document.getElementById('name-x').textContent = nameX;
  document.getElementById('name-o').textContent = nameO;
}

function setStatus(text) {
  document.getElementById('status-text').textContent = text;
}

function setModeLabel(text) {
  document.getElementById('mode-label').textContent = text;
}

// ---------------------------------------------------------------------------
// Game over modal
// ---------------------------------------------------------------------------
function showGameOverModal(result) {
  const overlay = document.getElementById('modal-overlay');
  const title = document.getElementById('modal-title');
  const sub = document.getElementById('modal-sub');
  const waitingEl = document.getElementById('modal-waiting');
  waitingEl.style.display = 'none';

  if (result.winner === 'draw') {
    title.textContent = "It's a draw!";
    sub.textContent = 'Nobody wins this round.';
  } else if (state.mode === 'ai') {
    title.textContent = result.winner === state.mySymbol ? 'You win! 🎉' : 'AI wins!';
    sub.textContent = result.winner === state.mySymbol
      ? 'Nicely played.'
      : 'Better luck next round.';
  } else if (state.mode === 'local') {
    title.textContent = `Player ${result.winner === 'X' ? '1 (X)' : '2 (O)'} wins! 🎉`;
    sub.textContent = 'Pass the device and go again.';
  } else {
    title.textContent = result.winner === state.mySymbol ? 'You win! 🎉' : 'You lose!';
    sub.textContent = result.winner === state.mySymbol
      ? 'Great game.'
      : 'Rematch to even the score?';
  }

  overlay.classList.add('active');
}

function hideGameOverModal() {
  document.getElementById('modal-overlay').classList.remove('active');
}

// ---------------------------------------------------------------------------
// Move handling — dispatches by mode
// ---------------------------------------------------------------------------
function handleCellClick(index) {
  if (state.gameOver || state.board[index]) return;

  if (state.mode === 'local') {
    playLocalMove(index);
  } else if (state.mode === 'ai') {
    playAIHumanMove(index);
  } else if (state.mode === 'online') {
    playOnlineMove(index);
  }
}

function finishTurn(result, winLine) {
  renderBoard(winLine);
  if (result) {
    state.gameOver = true;
    // Online scores are authoritative from the server (sent with move-made);
    // local/AI modes track score client-side since there's no server involved.
    if (state.mode !== 'online' && (result.winner === 'X' || result.winner === 'O')) {
      state.scores[result.winner]++;
    }
    updatePlayersBar();
    setStatus(result.winner === 'draw' ? "It's a draw!" : `${result.winner} wins!`);
    setTimeout(() => showGameOverModal(result), 400);
  } else {
    updatePlayersBar();
    updateStatusForTurn();
  }
}

function updateStatusForTurn() {
  if (state.mode === 'ai') {
    setStatus(state.turn === state.mySymbol ? 'Your turn' : 'AI is thinking…');
  } else if (state.mode === 'local') {
    setStatus(`Player ${state.turn === 'X' ? '1' : '2'}'s turn (${state.turn})`);
  } else if (state.mode === 'online') {
    if (!state.opponentPresent) {
      setStatus('Waiting for opponent…');
    } else {
      setStatus(state.turn === state.mySymbol ? 'Your turn' : "Opponent's turn");
    }
  }
}

// ---- Local (same device) ----
function playLocalMove(index) {
  state.board[index] = state.turn;
  const result = checkResult(state.board);
  state.turn = result ? state.turn : (state.turn === 'X' ? 'O' : 'X');
  finishTurn(result, result ? result.line : null);
}

// ---- vs AI ----
function playAIHumanMove(index) {
  if (state.turn !== state.mySymbol) return;
  state.board[index] = state.mySymbol;
  let result = checkResult(state.board);
  state.turn = result ? state.turn : otherSym(state.mySymbol);
  finishTurn(result, result ? result.line : null);

  if (!result) {
    setTimeout(() => {
      const aiSymbol = otherSym(state.mySymbol);
      const move = getAIMove(state.board, aiSymbol, state.difficulty);
      state.board[move] = aiSymbol;
      const r2 = checkResult(state.board);
      state.turn = r2 ? state.turn : state.mySymbol;
      finishTurn(r2, r2 ? r2.line : null);
    }, 450);
  }
}

function otherSym(s) { return s === 'X' ? 'O' : 'X'; }

// ---- Online ----
function playOnlineMove(index) {
  if (state.turn !== state.mySymbol || !state.opponentPresent) return;
  getSocket().emit('make-move', { index });
}

// ---------------------------------------------------------------------------
// Mode setup
// ---------------------------------------------------------------------------
function startLocalGame() {
  state.mode = 'local';
  state.mySymbol = 'X';
  state.scores = { X: 0, O: 0 };
  resetBoardState();
  setNames('Player 1', 'Player 2');
  setModeLabel('Pass & Play');
  showScreen('screen-game');
  renderBoard(null);
  updatePlayersBar();
  updateStatusForTurn();
}

function startAIGame(difficulty) {
  state.mode = 'ai';
  state.difficulty = difficulty;
  state.mySymbol = 'X';
  state.scores = { X: 0, O: 0 };
  resetBoardState();
  setNames('You', `AI (${difficulty[0].toUpperCase()}${difficulty.slice(1)})`);
  setModeLabel('Vs AI');
  showScreen('screen-game');
  renderBoard(null);
  updatePlayersBar();
  updateStatusForTurn();
}

function enterOnlineGame() {
  state.mode = 'online';
  state.scores = { X: 0, O: 0 };
  resetBoardState();
  setModeLabel('Online');
  setNames('You', 'Opponent');
  showScreen('screen-game');
  renderBoard(null);
  updatePlayersBar();
  updateStatusForTurn();
}

// ---------------------------------------------------------------------------
// Online room UI helpers
// ---------------------------------------------------------------------------
function roomLink(roomId) {
  const url = new URL(window.location.href);
  url.search = `?room=${roomId}`;
  return url.toString();
}

async function copyRoomLink(roomId) {
  const link = roomLink(roomId);
  try {
    await navigator.clipboard.writeText(link);
    showToast('Invite link copied!');
  } catch {
    showToast(link);
  }
}

function shareRoomLink(roomId) {
  const link = roomLink(roomId);
  if (navigator.share) {
    navigator.share({ title: 'Play Tic Tac Toe with me!', url: link }).catch(() => {});
  } else {
    copyRoomLink(roomId);
  }
}

// ---------------------------------------------------------------------------
// Wire up socket events (called once, right when the socket is first created)
// ---------------------------------------------------------------------------
function registerSocketHandlers(s) {
  s.on('room-created', ({ roomId }) => {
    state.roomId = roomId;
    document.getElementById('room-code-display').textContent = roomId;
    showScreen('screen-waiting');
  });

  s.on('opponent-joined', ({ scores }) => {
    state.opponentPresent = true;
    state.scores = scores;
    enterOnlineGame();
    updatePlayersBar();
    updateStatusForTurn();
    showToast('Opponent joined!');
  });

  s.on('room-joined', ({ roomId, symbol, board, turn, scores }) => {
    state.roomId = roomId;
    state.mySymbol = symbol;
    state.board = board;
    state.turn = turn;
    state.scores = scores;
    state.opponentPresent = true;
    enterOnlineGame();
    setNames(symbol === 'X' ? 'You' : 'Opponent', symbol === 'O' ? 'You' : 'Opponent');
    renderBoard(null);
    updatePlayersBar();
    updateStatusForTurn();
  });

  s.on('join-error', (msg) => {
    document.getElementById('join-error').textContent = msg;
  });

  s.on('move-made', ({ board, turn, result, scores }) => {
    state.board = board;
    state.turn = turn;
    state.scores = scores;
    state.gameOver = !!result;
    finishTurn(result, result ? result.line : null);
  });

  s.on('game-restarted', ({ board, turn, scores }) => {
    state.board = board;
    state.turn = turn;
    state.scores = scores;
    state.gameOver = false;
    hideGameOverModal();
    renderBoard(null);
    updatePlayersBar();
    updateStatusForTurn();
  });

  s.on('rematch-requested', () => {
    showToast('Opponent wants a rematch');
  });

  s.on('opponent-left', () => {
    showToast('Opponent left the game');
    state.opponentPresent = false;
    if (!state.gameOver) updateStatusForTurn();
  });
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------
function leaveOnlineRoom() {
  if (state.mode === 'online' && socket) {
    socket.emit('leave-room');
  }
  state.roomId = null;
  state.opponentPresent = false;
}

document.addEventListener('DOMContentLoaded', () => {
  // NOTE: we deliberately do NOT connect to the socket here. It only
  // connects the first time an online action is used (see getSocket()),
  // so a slow/blocked/offline connection to the multiplayer server can
  // never prevent Vs AI or Pass & Play (or any button) from working.

  // Menu navigation
  document.querySelectorAll('[data-action]').forEach((el) => {
    el.addEventListener('click', () => {
      const action = el.dataset.action;
      if (action === 'go-ai') showScreen('screen-difficulty');
      else if (action === 'go-local') startLocalGame();
      else if (action === 'go-create') {
        document.getElementById('room-code-display').textContent = '-----';
        getSocket().emit('create-room');
      } else if (action === 'go-join') {
        document.getElementById('join-error').textContent = '';
        showScreen('screen-join');
      } else if (action === 'back-menu') showScreen('screen-menu');
      else if (action === 'leave-room') {
        leaveOnlineRoom();
        hideGameOverModal();
        showScreen('screen-menu');
      }
    });
  });

  // Difficulty selection
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => startAIGame(btn.dataset.diff));
  });

  // Join room
  document.getElementById('join-room-btn').addEventListener('click', () => {
    const code = document.getElementById('join-code-input').value.trim().toUpperCase();
    if (!code) return;
    document.getElementById('join-error').textContent = '';
    getSocket().emit('join-room', code);
  });
  document.getElementById('join-code-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('join-room-btn').click();
  });

  // Waiting room share actions
  document.getElementById('copy-link-btn').addEventListener('click', () => copyRoomLink(state.roomId));
  document.getElementById('share-btn').addEventListener('click', () => shareRoomLink(state.roomId));

  // Board clicks
  document.getElementById('board').addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    handleCellClick(Number(cell.dataset.index));
  });

  // Restart (local/AI only restart instantly; online needs both to agree)
  document.getElementById('restart-btn').addEventListener('click', () => requestRematch());

  // Modal buttons
  document.getElementById('modal-rematch-btn').addEventListener('click', () => requestRematch());
  document.getElementById('modal-menu-btn').addEventListener('click', () => {
    leaveOnlineRoom();
    hideGameOverModal();
    showScreen('screen-menu');
  });

  // Auto-join via ?room=CODE in URL
  const params = new URLSearchParams(window.location.search);
  const roomFromUrl = params.get('room');
  if (roomFromUrl) {
    showScreen('screen-join');
    document.getElementById('join-code-input').value = roomFromUrl.toUpperCase();
    getSocket().emit('join-room', roomFromUrl);
  }
});

function requestRematch() {
  if (state.mode === 'local') {
    state.scores = { X: 0, O: 0 };
    resetBoardState();
    hideGameOverModal();
    renderBoard(null);
    updatePlayersBar();
    updateStatusForTurn();
  } else if (state.mode === 'ai') {
    resetBoardState();
    hideGameOverModal();
    renderBoard(null);
    updatePlayersBar();
    updateStatusForTurn();
  } else if (state.mode === 'online') {
    getSocket().emit('request-rematch');
    document.getElementById('modal-waiting').style.display = 'flex';
    showToast('Rematch request sent');
  }
}
