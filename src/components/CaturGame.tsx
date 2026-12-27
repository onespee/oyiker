import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Undo2, X } from 'lucide-react';
import { audio } from '../game/audio';

export interface CaturProps {
  mode: 'bot' | 'multiplayer';
  playerName: string;
  opponentName: string;
  /** 0 = Putih (jalan duluan), 1 = Hitam */
  mySeat: 0 | 1;
  onSendAction?: (action: Record<string, unknown>) => void;
  incomingAction?: { seq: number; action: Record<string, unknown> } | null;
  onFinish?: (won: boolean) => void;
  onClose: () => void;
}

type Color = 'w' | 'b';
type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
interface Piece {
  c: Color;
  t: PieceType;
}
type Board = (Piece | null)[][];

interface Move {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
  promo?: PieceType;
  castle?: 'k' | 'q';
}

interface CastlingRights {
  wk: boolean;
  wq: boolean;
  bk: boolean;
  bq: boolean;
}

interface ChessState {
  board: Board;
  turn: Color;
  castling: CastlingRights;
  lastMove: { r1: number; c1: number; r2: number; c2: number } | null;
}

const PIECE_GLYPH: Record<string, string> = {
  wk: '♔',
  wq: '♕',
  wr: '♖',
  wb: '♗',
  wn: '♘',
  wp: '♙',
  bk: '♚',
  bq: '♛',
  br: '♜',
  bb: '♝',
  bn: '♞',
  bp: '♟',
};

const PIECE_VALUE: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function createInitialState(): ChessState {
  const row = (c: Color, types: PieceType[]): (Piece | null)[] =>
    types.map((t) => ({ c, t }));
  const back: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: Board = [
    row('b', back),
    row('b', Array(8).fill('p')),
    Array(8).fill(null),
    Array(8).fill(null),
    Array(8).fill(null),
    Array(8).fill(null),
    row('w', Array(8).fill('p')),
    row('w', back),
  ];
  return {
    board,
    turn: 'w',
    castling: { wk: true, wq: true, bk: true, bq: true },
    lastMove: null,
  };
}

function cloneBoard(b: Board): Board {
  return b.map((row) => row.map((p) => (p ? { ...p } : null)));
}

function inBounds(r: number, c: number) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function findKing(board: Board, color: Color): { r: number; c: number } | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.c === color && p.t === 'k') return { r, c };
    }
  }
  return null;
}

function isSquareAttacked(board: Board, tr: number, tc: number, byColor: Color): boolean {
  // Pawn
  const pDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const r = tr + pDir;
    const c = tc + dc;
    if (inBounds(r, c)) {
      const p = board[r][c];
      if (p && p.c === byColor && p.t === 'p') return true;
    }
  }
  // Knight
  const nJumps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of nJumps) {
    const r = tr + dr;
    const c = tc + dc;
    if (inBounds(r, c)) {
      const p = board[r][c];
      if (p && p.c === byColor && p.t === 'n') return true;
    }
  }
  // Orthogonal (rook/queen)
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.c === byColor && (p.t === 'r' || p.t === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  // Diagonal (bishop/queen)
  for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.c === byColor && (p.t === 'b' || p.t === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  // King
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = tr + dr;
      const c = tc + dc;
      if (inBounds(r, c)) {
        const p = board[r][c];
        if (p && p.c === byColor && p.t === 'k') return true;
      }
    }
  }
  return false;
}

function isInCheck(board: Board, color: Color): boolean {
  const k = findKing(board, color);
  if (!k) return false;
  return isSquareAttacked(board, k.r, k.c, color === 'w' ? 'b' : 'w');
}

function applyMoveState(state: ChessState, mv: Move): ChessState {
  const board = cloneBoard(state.board);
  const piece = board[mv.r1][mv.c1];
  const castling = { ...state.castling };
  if (!piece) return state;

  board[mv.r1][mv.c1] = null;
  board[mv.r2][mv.c2] = mv.promo ? { c: piece.c, t: mv.promo } : piece;

  if (mv.castle === 'k') {
    board[mv.r1][5] = board[mv.r1][7];
    board[mv.r1][7] = null;
  } else if (mv.castle === 'q') {
    board[mv.r1][3] = board[mv.r1][0];
    board[mv.r1][0] = null;
  }

  if (piece.t === 'k') {
    if (piece.c === 'w') {
      castling.wk = false;
      castling.wq = false;
    } else {
      castling.bk = false;
      castling.bq = false;
    }
  }
  if ((mv.r1 === 7 && mv.c1 === 0) || (mv.r2 === 7 && mv.c2 === 0)) castling.wq = false;
  if ((mv.r1 === 7 && mv.c1 === 7) || (mv.r2 === 7 && mv.c2 === 7)) castling.wk = false;
  if ((mv.r1 === 0 && mv.c1 === 0) || (mv.r2 === 0 && mv.c2 === 0)) castling.bq = false;
  if ((mv.r1 === 0 && mv.c1 === 7) || (mv.r2 === 0 && mv.c2 === 7)) castling.bk = false;

  return {
    board,
    turn: state.turn === 'w' ? 'b' : 'w',
    castling,
    lastMove: { r1: mv.r1, c1: mv.c1, r2: mv.r2, c2: mv.c2 },
  };
}

function generateLegalMoves(state: ChessState, color: Color): Move[] {
  const { board, castling } = state;
  const moves: Move[] = [];
  const opp: Color = color === 'w' ? 'b' : 'w';

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.c !== color) continue;

      if (p.t === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startR = color === 'w' ? 6 : 1;
        const promoR = color === 'w' ? 0 : 7;
        const nr = r + dir;
        if (inBounds(nr, c) && !board[nr][c]) {
          moves.push({ r1: r, c1: c, r2: nr, c2: c, promo: nr === promoR ? 'q' : undefined });
          if (r === startR && !board[r + dir * 2][c]) {
            moves.push({ r1: r, c1: c, r2: r + dir * 2, c2: c });
          }
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (inBounds(nr, nc) && board[nr][nc] && board[nr][nc]!.c === opp) {
            moves.push({ r1: r, c1: c, r2: nr, c2: nc, promo: nr === promoR ? 'q' : undefined });
          }
        }
      } else if (p.t === 'n') {
        for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && board[nr][nc]?.c !== color) {
            moves.push({ r1: r, c1: c, r2: nr, c2: nc });
          }
        }
      } else if (p.t === 'b' || p.t === 'r' || p.t === 'q') {
        const dirs: Array<[number, number]> = [];
        if (p.t === 'b' || p.t === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        if (p.t === 'r' || p.t === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            const target = board[nr][nc];
            if (!target) {
              moves.push({ r1: r, c1: c, r2: nr, c2: nc });
            } else {
              if (target.c === opp) moves.push({ r1: r, c1: c, r2: nr, c2: nc });
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (p.t === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (inBounds(nr, nc) && board[nr][nc]?.c !== color) {
              moves.push({ r1: r, c1: c, r2: nr, c2: nc });
            }
          }
        }
        // Castling
        const homeR = color === 'w' ? 7 : 0;
        if (r === homeR && c === 4 && !isSquareAttacked(board, homeR, 4, opp)) {
          const canK = color === 'w' ? castling.wk : castling.bk;
          const canQ = color === 'w' ? castling.wq : castling.bq;
          if (
            canK &&
            !board[homeR][5] &&
            !board[homeR][6] &&
            board[homeR][7]?.t === 'r' &&
            !isSquareAttacked(board, homeR, 5, opp) &&
            !isSquareAttacked(board, homeR, 6, opp)
          ) {
            moves.push({ r1: homeR, c1: 4, r2: homeR, c2: 6, castle: 'k' });
          }
          if (
            canQ &&
            !board[homeR][3] &&
            !board[homeR][2] &&
            !board[homeR][1] &&
            board[homeR][0]?.t === 'r' &&
            !isSquareAttacked(board, homeR, 3, opp) &&
            !isSquareAttacked(board, homeR, 2, opp)
          ) {
            moves.push({ r1: homeR, c1: 4, r2: homeR, c2: 2, castle: 'q' });
          }
        }
      }
    }
  }

  return moves.filter((m) => !isInCheck(applyMoveState(state, m).board, color));
}

function evaluateBoard(board: Board): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const centerBonus = (3.5 - Math.abs(r - 3.5)) * 4 + (3.5 - Math.abs(c - 3.5)) * 4;
      const val = PIECE_VALUE[p.t] + (p.t === 'k' ? 0 : centerBonus);
      score += p.c === 'w' ? val : -val;
    }
  }
  return score;
}

function pickBestBotMove(state: ChessState, botColor: Color): Move | null {
  const moves = generateLegalMoves(state, botColor);
  if (moves.length === 0) return null;
  const maxing = botColor === 'w';

  let bestScore = maxing ? -Infinity : Infinity;
  let bestMoves: Move[] = [];

  for (const mv of moves) {
    const next = applyMoveState(state, mv);
    const replies = generateLegalMoves(next, maxing ? 'b' : 'w');
    let evalScore: number;
    if (replies.length === 0) {
      evalScore = isInCheck(next.board, next.turn)
        ? maxing
          ? 99999
          : -99999
        : 0;
    } else {
      evalScore = maxing ? Infinity : -Infinity;
      for (const r of replies) {
        const after = applyMoveState(next, r);
        const s = evaluateBoard(after.board);
        if (maxing ? s < evalScore : s > evalScore) {
          evalScore = s;
        }
      }
    }
    if (
      (maxing && evalScore > bestScore) ||
      (!maxing && evalScore < bestScore)
    ) {
      bestScore = evalScore;
      bestMoves = [mv];
    } else if (Math.abs(evalScore - bestScore) < 12) {
      bestMoves.push(mv);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? moves[0];
}

function toAlg(r: number, c: number) {
  return `${'abcdefgh'[c]}${8 - r}`;
}

export function CaturGame({
  mode,
  playerName,
  opponentName,
  mySeat,
  onSendAction,
  incomingAction,
  onFinish,
  onClose,
}: CaturProps) {
  const myColor: Color = mySeat === 0 ? 'w' : 'b';
  const [state, setState] = useState<ChessState>(createInitialState);
  const [history, setHistory] = useState<ChessState[]>([]);
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [lastMoveNote, setLastMoveNote] = useState('Pilih bidak Anda untuk mulai.');
  const lastSeqRef = useRef(-1);
  const finishedNotifiedRef = useRef(false);

  const legalMoves = useMemo(() => generateLegalMoves(state, state.turn), [state]);
  const inCheck = useMemo(() => isInCheck(state.board, state.turn), [state]);

  const gameResult: 'w' | 'b' | 'draw' | null = useMemo(() => {
    if (legalMoves.length > 0) return null;
    if (inCheck) return state.turn === 'w' ? 'b' : 'w';
    return 'draw';
  }, [legalMoves, inCheck, state.turn]);

  useEffect(() => {
    if (gameResult && !finishedNotifiedRef.current) {
      finishedNotifiedRef.current = true;
      if (onFinish && gameResult !== 'draw') {
        onFinish(gameResult === myColor);
      }
    }
  }, [gameResult, myColor, onFinish]);

  const selectedMoves = useMemo(
    () =>
      selected
        ? legalMoves.filter((m) => m.r1 === selected.r && m.c1 === selected.c)
        : [],
    [legalMoves, selected]
  );

  const executeMove = useCallback(
    (mv: Move, broadcast: boolean) => {
      setState((prev) => {
        const captured = Boolean(prev.board[mv.r2][mv.c2]);
        audio.playChessMove(captured);
        setHistory((h) => [...h, prev]);
        setLastMoveNote(
          `${prev.turn === 'w' ? 'Putih' : 'Hitam'}: ${toAlg(mv.r1, mv.c1)} → ${toAlg(mv.r2, mv.c2)}${
            mv.promo ? ' (Promosi Menteri)' : mv.castle ? ' (Rokade)' : ''
          }`
        );
        return applyMoveState(prev, mv);
      });
      setSelected(null);
      if (broadcast && mode === 'multiplayer' && onSendAction) {
        onSendAction({ kind: 'chess_move', mv });
      }
    },
    [mode, onSendAction]
  );

  const resetMatch = useCallback(
    (broadcast: boolean) => {
      setState(createInitialState());
      setHistory([]);
      setSelected(null);
      finishedNotifiedRef.current = false;
      setLastMoveNote(myColor === 'w' ? 'Giliran Anda (Putih).' : `Menunggu ${opponentName} (Putih).`);
      if (broadcast && mode === 'multiplayer' && onSendAction) {
        onSendAction({ kind: 'chess_reset' });
      }
    },
    [mode, myColor, onSendAction, opponentName]
  );

  // Incoming remote move
  useEffect(() => {
    if (!incomingAction || incomingAction.seq === lastSeqRef.current) return;
    lastSeqRef.current = incomingAction.seq;
    const act = incomingAction.action;
    if (act.kind === 'chess_move' && act.mv && typeof act.mv === 'object') {
      const mv = act.mv as Move;
      if (
        Number.isInteger(mv.r1) &&
        Number.isInteger(mv.c1) &&
        Number.isInteger(mv.r2) &&
        Number.isInteger(mv.c2)
      ) {
        executeMove(mv, false);
      }
    } else if (act.kind === 'chess_reset') {
      resetMatch(false);
    }
  }, [incomingAction, executeMove, resetMatch]);

  // Bot turn
  useEffect(() => {
    if (mode !== 'bot' || gameResult || state.turn === myColor) return;
    const timer = window.setTimeout(() => {
      const mv = pickBestBotMove(state, state.turn);
      if (mv) executeMove(mv, false);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [mode, state, myColor, gameResult, executeMove]);

  const handleSquareTap = (r: number, c: number) => {
    if (gameResult || state.turn !== myColor) return;
    const mv = selectedMoves.find((m) => m.r2 === r && m.c2 === c);
    if (mv) {
      executeMove(mv, true);
      return;
    }
    const piece = state.board[r][c];
    if (piece && piece.c === myColor) {
      setSelected({ r, c });
    } else {
      setSelected(null);
    }
  };

  const handleUndo = () => {
    if (mode !== 'bot' || history.length < 2) return;
    const nextHist = history.slice(0, -2);
    const restored = history[history.length - 2];
    setHistory(nextHist);
    setState(restored);
    setSelected(null);
    finishedNotifiedRef.current = false;
    setLastMoveNote('Langkah diulang.');
  };

  const displayRows = myColor === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const displayCols = myColor === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  return (
    <div className="flex h-full w-full flex-col bg-[#16191e] text-[#f4f6f8]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold leading-tight">Catur Balai RT</h2>
          <p className="text-[11px] text-white/60">
            {mode === 'multiplayer' ? 'Online antar warga' : 'Melawan Bot RT'} · Anda{' '}
            {myColor === 'w' ? 'Putih' : 'Hitam'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Turn bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs">
        <span className={state.turn === myColor ? 'font-bold text-[#fde047]' : 'text-white/75'}>
          {state.turn === myColor ? `Giliran ${playerName}` : `Giliran ${opponentName}...`}
        </span>
        {inCheck && !gameResult && (
          <span className="font-bold text-[#f87171]">SKAK!</span>
        )}
      </div>

      {/* Board */}
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-3">
        <div className="w-full max-w-[368px] aspect-square grid grid-cols-8 grid-rows-8 overflow-hidden rounded-lg border-4 border-[#4d2f18] shadow-2xl">
          {displayRows.map((r) =>
            displayCols.map((c) => {
              const p = state.board[r][c];
              const isLight = (r + c) % 2 === 0;
              const isSel = selected?.r === r && selected?.c === c;
              const isLast =
                state.lastMove &&
                ((state.lastMove.r1 === r && state.lastMove.c1 === c) ||
                  (state.lastMove.r2 === r && state.lastMove.c2 === c));
              const isTarget = selectedMoves.some((m) => m.r2 === r && m.c2 === c);
              const isCheckKing =
                inCheck && p && p.t === 'k' && p.c === state.turn;

              let bg = isLight ? 'bg-[#ebd7b2]' : 'bg-[#8c5a36]';
              if (isLast) bg = isLight ? 'bg-[#f6e58d]' : 'bg-[#b59436]';
              if (isSel) bg = 'bg-[#f59e0b]';
              if (isCheckKing) bg = 'bg-[#dc2626]';

              return (
                <button
                  key={`${r}_${c}`}
                  type="button"
                  onClick={() => handleSquareTap(r, c)}
                  className={`relative flex items-center justify-center ${bg} select-none transition-colors`}
                  aria-label={toAlg(r, c)}
                >
                  {p && (
                    <span
                      className={`text-[30px] leading-none drop-shadow-sm ${
                        p.c === 'w' ? 'text-[#ffffff]' : 'text-[#15171a]'
                      }`}
                      style={
                        p.c === 'w'
                          ? { textShadow: '0 1px 2px rgba(0,0,0,0.65)' }
                          : undefined
                      }
                    >
                      {PIECE_GLYPH[`${p.c}${p.t}`]}
                    </span>
                  )}
                  {isTarget && (
                    <span
                      className={`pointer-events-none absolute rounded-full ${
                        p
                          ? 'h-[82%] w-[82%] border-[3px] border-black/35'
                          : 'h-3 w-3 bg-black/30'
                      }`}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>

        <p className="text-center text-xs text-white/75">{lastMoveNote}</p>

        <div className="flex w-full max-w-[368px] items-center justify-between gap-2">
          {mode === 'bot' ? (
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length < 2}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white/85 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Ulangi</span>
            </button>
          ) : (
            <div className="flex-1 text-xs text-white/55">
              Lawan: {opponentName}
            </div>
          )}
          <button
            type="button"
            onClick={() => resetMatch(true)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#f59e0b] px-3 py-2 text-xs font-bold text-[#12161c] active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{gameResult ? 'Main Lagi' : 'Reset'}</span>
          </button>
        </div>

        {gameResult && (
          <p className="text-sm font-bold text-[#fde047]">
            {gameResult === 'draw'
              ? 'Skakmat Batal — Remis (Seri)!'
              : gameResult === myColor
                ? 'Skakmat! Anda Menang!'
                : `Skakmat — ${opponentName} Menang.`}
          </p>
        )}
      </div>
    </div>
  );
}
