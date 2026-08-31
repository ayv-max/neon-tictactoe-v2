/**
 * Tic Tac Toe AI
 * - easy:   fully random legal move
 * - medium: minimax most of the time, random move sometimes (so it's beatable)
 * - hard:   pure minimax, perfect play (unbeatable — best case for the human is a draw)
 *
 * Everything is wrapped in an IIFE so only `getAIMove` becomes a global —
 * its internal helpers (AI_WIN_LINES, minimax, etc.) can't collide with
 * anything of the same name in script.js or any other plain <script>.
 */
(function () {
  const AI_WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  function getWinner(board) {
    for (const [a, b, c] of AI_WIN_LINES) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
    }
    if (board.every((c) => c !== null)) return 'draw';
    return null;
  }

  function emptyIndices(board) {
    return board.reduce((acc, v, i) => { if (!v) acc.push(i); return acc; }, []);
  }

  function otherSymbol(sym) {
    return sym === 'X' ? 'O' : 'X';
  }

  // Minimax with depth-preference (prefers faster wins / slower losses)
  function minimax(board, currentTurn, aiSymbol, depth) {
    const winner = getWinner(board);
    if (winner === aiSymbol) return { score: 10 - depth };
    if (winner === otherSymbol(aiSymbol)) return { score: depth - 10 };
    if (winner === 'draw') return { score: 0 };

    const moves = [];
    for (const idx of emptyIndices(board)) {
      board[idx] = currentTurn;
      const result = minimax(board, otherSymbol(currentTurn), aiSymbol, depth + 1);
      moves.push({ index: idx, score: result.score });
      board[idx] = null;
    }

    if (currentTurn === aiSymbol) {
      // AI maximizes
      let best = moves[0];
      for (const m of moves) if (m.score > best.score) best = m;
      return best;
    } else {
      // Opponent minimizes
      let best = moves[0];
      for (const m of moves) if (m.score < best.score) best = m;
      return best;
    }
  }

  function bestMove(board, aiSymbol) {
    const result = minimax([...board], aiSymbol, aiSymbol, 0);
    return result.index;
  }

  function randomMove(board) {
    const options = emptyIndices(board);
    return options[Math.floor(Math.random() * options.length)];
  }

  /**
   * Returns the index the AI should play.
   * @param {Array} board - 9-cell board array
   * @param {string} aiSymbol - 'X' or 'O'
   * @param {string} difficulty - 'easy' | 'medium' | 'hard'
   */
  window.getAIMove = function (board, aiSymbol, difficulty) {
    if (difficulty === 'easy') {
      return randomMove(board);
    }
    if (difficulty === 'medium') {
      // 65% of the time play optimally, otherwise play randomly
      return Math.random() < 0.65 ? bestMove(board, aiSymbol) : randomMove(board);
    }
    // hard / default
    return bestMove(board, aiSymbol);
  };
})();
