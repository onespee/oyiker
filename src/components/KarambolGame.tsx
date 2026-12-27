import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { audio } from '../game/audio';

export interface KarambolProps {
  mode: 'bot' | 'multiplayer';
  playerName: string;
  opponentName: string;
  /** 0 = Putih (bawah), 1 = Hitam (atas) */
  mySeat: 0 | 1;
  onSendAction?: (action: Record<string, unknown>) => void;
  incomingAction?: { seq: number; action: Record<string, unknown> } | null;
  onFinish?: (won: boolean, myScore: number, oppScore: number) => void;
  onClose: () => void;
}

type CoinKind = 'white' | 'black' | 'queen' | 'striker';

interface Disc {
  id: string;
  kind: CoinKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  pocketed: boolean;
}

const SIZE = 480;
const RAIL = 34;
const POCKET_R = 23;
const COIN_R = 13.5;
const STRIKER_R = 17.5;
const BASE_Y_BOTTOM = SIZE - RAIL - 66;
const BASE_Y_TOP = RAIL + 66;
const BASE_MIN_X = RAIL + 78;
const BASE_MAX_X = SIZE - RAIL - 78;

const POCKETS = [
  { x: RAIL + 14, y: RAIL + 14 },
  { x: SIZE - RAIL - 14, y: RAIL + 14 },
  { x: RAIL + 14, y: SIZE - RAIL - 14 },
  { x: SIZE - RAIL - 14, y: SIZE - RAIL - 14 },
];

function createInitialCoins(): Disc[] {
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const discs: Disc[] = [
    { id: 'queen', kind: 'queen', x: cx, y: cy, vx: 0, vy: 0, r: COIN_R, pocketed: false },
  ];

  // Inner ring of 6 alternating coins
  const r1 = COIN_R * 2.08;
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    discs.push({
      id: `c_in_${i}`,
      kind: i % 2 === 0 ? 'white' : 'black',
      x: cx + Math.cos(ang) * r1,
      y: cy + Math.sin(ang) * r1,
      vx: 0,
      vy: 0,
      r: COIN_R,
      pocketed: false,
    });
  }

  // Outer ring of 6 alternating coins (compact & fast to play)
  const r2 = COIN_R * 4.02;
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3 + Math.PI / 6;
    discs.push({
      id: `c_out_${i}`,
      kind: i % 2 === 0 ? 'black' : 'white',
      x: cx + Math.cos(ang) * r2,
      y: cy + Math.sin(ang) * r2,
      vx: 0,
      vy: 0,
      r: COIN_R,
      pocketed: false,
    });
  }

  discs.push({
    id: 'striker',
    kind: 'striker',
    x: cx,
    y: BASE_Y_BOTTOM,
    vx: 0,
    vy: 0,
    r: STRIKER_R,
    pocketed: false,
  });

  return discs;
}

export function KarambolGame({
  mode,
  playerName,
  opponentName,
  mySeat,
  onSendAction,
  incomingAction,
  onFinish,
  onClose,
}: KarambolProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const discsRef = useRef<Disc[]>(createInitialCoins());
  const turnRef = useRef<0 | 1>(0); // 0 = white/bottom, 1 = black/top
  const movingRef = useRef(false);
  const shotPocketedRef = useRef<CoinKind[]>([]);
  const baseXRef = useRef(SIZE / 2);
  const dragRef = useRef<{ active: boolean; x: number; y: number } | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const lastSeqRef = useRef(-1);
  const finishedRef = useRef(false);
  const scoresRef = useRef<[number, number]>([0, 0]);
  const queenOwnerRef = useRef<0 | 1 | null>(null);

  const [turn, setTurn] = useState<0 | 1>(0);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [baseSlider, setBaseSlider] = useState(0.5);
  const [statusText, setStatusText] = useState('Seret striker ke belakang lalu lepas untuk menembak.');
  const [winner, setWinner] = useState<0 | 1 | 'draw' | null>(null);
  const [isMoving, setIsMoving] = useState(false);

  const seatY = (s: 0 | 1) => (s === 0 ? BASE_Y_BOTTOM : BASE_Y_TOP);

  const placeStrikerForTurn = useCallback((nextTurn: 0 | 1, bx?: number) => {
    const striker = discsRef.current.find((d) => d.kind === 'striker');
    if (!striker) return;
    striker.pocketed = false;
    striker.vx = 0;
    striker.vy = 0;
    let x = bx !== undefined ? Math.max(BASE_MIN_X, Math.min(BASE_MAX_X, bx)) : SIZE / 2;
    const y = seatY(nextTurn);

    // Gently nudge away if another coin sits on the baseline spot
    const overlaps = (tx: number) =>
      discsRef.current.some(
        (d) =>
          d.kind !== 'striker' &&
          !d.pocketed &&
          Math.hypot(d.x - tx, d.y - y) < d.r + striker.r + 3
      );
    if (overlaps(x)) {
      for (let off = 12; off <= 130; off += 12) {
        if (x + off <= BASE_MAX_X && !overlaps(x + off)) {
          x += off;
          break;
        }
        if (x - off >= BASE_MIN_X && !overlaps(x - off)) {
          x -= off;
          break;
        }
      }
    }

    striker.x = x;
    striker.y = y;
    baseXRef.current = x;
    if (nextTurn === mySeat) {
      setBaseSlider((x - BASE_MIN_X) / (BASE_MAX_X - BASE_MIN_X));
    }
  }, [mySeat]);

  const checkWinState = useCallback(
    (s: [number, number]): 0 | 1 | 'draw' | null => {
      const wLeft = discsRef.current.filter((d) => d.kind === 'white' && !d.pocketed).length;
      const bLeft = discsRef.current.filter((d) => d.kind === 'black' && !d.pocketed).length;
      if (wLeft === 0 || bLeft === 0) {
        if (s[0] > s[1]) return 0;
        if (s[1] > s[0]) return 1;
        return wLeft === 0 && bLeft > 0 ? 0 : bLeft === 0 && wLeft > 0 ? 1 : 'draw';
      }
      return null;
    },
    []
  );

  const returnCoinToCenter = (kind: 'white' | 'black') => {
    const pocketed = discsRef.current.find((d) => d.kind === kind && d.pocketed);
    if (!pocketed) return;
    pocketed.pocketed = false;
    pocketed.vx = 0;
    pocketed.vy = 0;
    let tx = SIZE / 2;
    let ty = SIZE / 2;
    for (let rad = 0; rad <= 90; rad += 14) {
      let placed = false;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const cx = SIZE / 2 + Math.cos(ang) * rad;
        const cy = SIZE / 2 + Math.sin(ang) * rad;
        if (
          !discsRef.current.some(
            (d) =>
              d !== pocketed &&
              !d.pocketed &&
              Math.hypot(d.x - cx, d.y - cy) < d.r + pocketed.r + 2
          )
        ) {
          tx = cx;
          ty = cy;
          placed = true;
          break;
        }
      }
      if (placed) break;
    }
    pocketed.x = tx;
    pocketed.y = ty;
  };

  const finalizeShot = useCallback(() => {
    const shooter = turnRef.current;
    const myColor: CoinKind = shooter === 0 ? 'white' : 'black';
    const pocketed = shotPocketedRef.current;
    shotPocketedRef.current = [];
    movingRef.current = false;
    setIsMoving(false);

    const nextScores: [number, number] = [...scoresRef.current];
    let keepTurn = false;
    let foul = false;
    let msg = '';

    for (const pk of pocketed) {
      if (pk === 'striker') {
        foul = true;
      } else if (pk === 'queen') {
        nextScores[shooter] += 3;
        queenOwnerRef.current = shooter;
        keepTurn = true;
        msg = 'Ratu merah masuk! (+3)';
      } else if (pk === 'white') {
        nextScores[0] += 1;
        if (shooter === 0) keepTurn = true;
      } else if (pk === 'black') {
        nextScores[1] += 1;
        if (shooter === 1) keepTurn = true;
      }
    }

    if (foul) {
      keepTurn = false;
      if (nextScores[shooter] > 0) {
        nextScores[shooter] = Math.max(0, nextScores[shooter] - 1);
        returnCoinToCenter(myColor as 'white' | 'black');
      }
      msg = 'Foul! Striker masuk lubang.';
    }

    scoresRef.current = nextScores;
    setScores(nextScores);

    const w = checkWinState(nextScores);
    if (w !== null) {
      finishedRef.current = true;
      setWinner(w);
      setStatusText(
        w === 'draw'
          ? 'Seri!'
          : w === mySeat
            ? 'Menang karambol!'
            : `${opponentName} menang.`
      );
      if (onFinish && w !== 'draw') {
        onFinish(w === mySeat, nextScores[mySeat], nextScores[mySeat === 0 ? 1 : 0]);
      }
      return;
    }

    const nextTurn: 0 | 1 = keepTurn ? shooter : shooter === 0 ? 1 : 0;
    turnRef.current = nextTurn;
    setTurn(nextTurn);
    placeStrikerForTurn(nextTurn, SIZE / 2);

    if (msg) {
      setStatusText(msg);
    } else if (keepTurn) {
      setStatusText(nextTurn === mySeat ? 'Masuk! Giliran Anda lagi.' : `${opponentName} lanjut jalan.`);
    } else {
      setStatusText(nextTurn === mySeat ? 'Giliran Anda menembak.' : `Giliran ${opponentName}...`);
    }
  }, [checkWinState, mySeat, opponentName, onFinish, placeStrikerForTurn]);

  const fireShot = useCallback(
    (bx: number, angle: number, power: number, broadcast: boolean) => {
      if (movingRef.current || finishedRef.current) return;
      const striker = discsRef.current.find((d) => d.kind === 'striker');
      if (!striker) return;
      const clampedBx = Math.max(BASE_MIN_X, Math.min(BASE_MAX_X, bx));
      const clampedPower = Math.max(0.2, Math.min(1, power));
      striker.pocketed = false;
      striker.x = clampedBx;
      striker.y = seatY(turnRef.current);
      const speed = 7.5 + clampedPower * 17.5;
      striker.vx = Math.cos(angle) * speed;
      striker.vy = Math.sin(angle) * speed;
      shotPocketedRef.current = [];
      movingRef.current = true;
      setIsMoving(true);
      dragRef.current = null;
      audio.playKarambolClick(0.95);

      if (broadcast && mode === 'multiplayer' && onSendAction) {
        onSendAction({ kind: 'karambol_shot', bx: clampedBx, angle, power: clampedPower });
      }
    },
    [mode, onSendAction]
  );

  const resetMatch = useCallback(
    (broadcast: boolean) => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      discsRef.current = createInitialCoins();
      turnRef.current = 0;
      movingRef.current = false;
      finishedRef.current = false;
      shotPocketedRef.current = [];
      scoresRef.current = [0, 0];
      queenOwnerRef.current = null;
      dragRef.current = null;
      setTurn(0);
      setScores([0, 0]);
      setWinner(null);
      setIsMoving(false);
      placeStrikerForTurn(0, SIZE / 2);
      setStatusText(mySeat === 0 ? 'Giliran Anda (Putih).' : `Menunggu ${opponentName} (Putih).`);
      if (broadcast && mode === 'multiplayer' && onSendAction) {
        onSendAction({ kind: 'karambol_reset' });
      }
    },
    [mode, mySeat, onSendAction, opponentName, placeStrikerForTurn]
  );

  // Incoming remote multiplayer action
  useEffect(() => {
    if (!incomingAction || incomingAction.seq === lastSeqRef.current) return;
    lastSeqRef.current = incomingAction.seq;
    const act = incomingAction.action;
    if (act.kind === 'karambol_shot') {
      const bx = Number(act.bx);
      const angle = Number(act.angle);
      const power = Number(act.power);
      if (Number.isFinite(bx) && Number.isFinite(angle) && Number.isFinite(power)) {
        fireShot(bx, angle, power, false);
      }
    } else if (act.kind === 'karambol_reset') {
      resetMatch(false);
    }
  }, [incomingAction, fireShot, resetMatch]);

  // Bot turn AI
  useEffect(() => {
    if (mode !== 'bot' || winner !== null || isMoving || turn === mySeat) return;
    botTimerRef.current = window.setTimeout(() => {
      const botColor: CoinKind = turnRef.current === 0 ? 'white' : 'black';
      const targets = discsRef.current.filter(
        (d) => !d.pocketed && (d.kind === botColor || d.kind === 'queen')
      );
      if (targets.length === 0) return;

      // Pick coin closest to a corner pocket or closest straight line
      let best: { target: Disc; pocket: { x: number; y: number }; score: number } | null = null;
      for (const t of targets) {
        for (const p of POCKETS) {
          const dp = Math.hypot(p.x - t.x, p.y - t.y);
          const sc = dp + (t.kind === 'queen' ? -15 : 0);
          if (!best || sc < best.score) best = { target: t, pocket: p, score: sc };
        }
      }
      const chosen = best ? best.target : targets[0];
      const aimX = chosen.x + (Math.random() - 0.5) * 16;
      const aimY = chosen.y + (Math.random() - 0.5) * 16;
      const sy = seatY(turnRef.current);
      const bx = Math.max(BASE_MIN_X, Math.min(BASE_MAX_X, aimX + (Math.random() - 0.5) * 48));
      const angle = Math.atan2(aimY - sy, aimX - bx);
      const power = 0.55 + Math.random() * 0.35;
      fireShot(bx, angle, power, false);
    }, 680);

    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [mode, turn, mySeat, isMoving, winner, fireShot]);

  // Physics + Canvas Render Loop
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        // Physics substeps for crisp elastic disc collisions
        if (movingRef.current) {
          const discs = discsRef.current;
          const sub = 3;
          for (let st = 0; st < sub; st++) {
            for (const d of discs) {
              if (d.pocketed) continue;
              d.x += d.vx / sub;
              d.y += d.vy / sub;

              // Wall bounce
              if (d.x - d.r < RAIL) {
                d.x = RAIL + d.r;
                d.vx = Math.abs(d.vx) * 0.84;
                if (Math.abs(d.vx) > 2) audio.playKarambolClick(0.28);
              } else if (d.x + d.r > SIZE - RAIL) {
                d.x = SIZE - RAIL - d.r;
                d.vx = -Math.abs(d.vx) * 0.84;
                if (Math.abs(d.vx) > 2) audio.playKarambolClick(0.28);
              }
              if (d.y - d.r < RAIL) {
                d.y = RAIL + d.r;
                d.vy = Math.abs(d.vy) * 0.84;
                if (Math.abs(d.vy) > 2) audio.playKarambolClick(0.28);
              } else if (d.y + d.r > SIZE - RAIL) {
                d.y = SIZE - RAIL - d.r;
                d.vy = -Math.abs(d.vy) * 0.84;
                if (Math.abs(d.vy) > 2) audio.playKarambolClick(0.28);
              }

              // Pocket detection
              for (const p of POCKETS) {
                if (Math.hypot(d.x - p.x, d.y - p.y) < POCKET_R) {
                  d.pocketed = true;
                  d.vx = 0;
                  d.vy = 0;
                  shotPocketedRef.current.push(d.kind);
                  audio.playPocket();
                  break;
                }
              }
            }

            // Disc-disc elastic collisions
            for (let i = 0; i < discs.length; i++) {
              const a = discs[i];
              if (a.pocketed) continue;
              for (let j = i + 1; j < discs.length; j++) {
                const b = discs[j];
                if (b.pocketed) continue;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.hypot(dx, dy);
                const minDist = a.r + b.r;
                if (dist > 0 && dist < minDist) {
                  const nx = dx / dist;
                  const ny = dy / dist;
                  const overlap = minDist - dist;
                  const massA = a.kind === 'striker' ? 1.75 : 1;
                  const massB = b.kind === 'striker' ? 1.75 : 1;
                  const invA = 1 / massA;
                  const invB = 1 / massB;
                  const totalInv = invA + invB;
                  a.x -= nx * overlap * (invA / totalInv);
                  a.y -= ny * overlap * (invA / totalInv);
                  b.x += nx * overlap * (invB / totalInv);
                  b.y += ny * overlap * (invB / totalInv);

                  const rvx = b.vx - a.vx;
                  const rvy = b.vy - a.vy;
                  const rel = rvx * nx + rvy * ny;
                  if (rel < 0) {
                    const e = 0.88;
                    const imp = (-(1 + e) * rel) / totalInv;
                    a.vx -= imp * nx * invA;
                    a.vy -= imp * ny * invA;
                    b.vx += imp * nx * invB;
                    b.vy += imp * ny * invB;
                    if (Math.abs(rel) > 1.8) {
                      audio.playKarambolClick(Math.min(1, Math.abs(rel) / 14));
                    }
                  }
                }
              }
            }
          }

          // Felt friction
          let anyMoving = false;
          for (const d of discs) {
            if (d.pocketed) continue;
            d.vx *= 0.981;
            d.vy *= 0.981;
            if (Math.hypot(d.vx, d.vy) < 0.08) {
              d.vx = 0;
              d.vy = 0;
            } else {
              anyMoving = true;
            }
          }
          if (!anyMoving) {
            finalizeShot();
          }
        }

        // Draw wooden mahogany frame
        ctx.fillStyle = '#4a2511';
        ctx.fillRect(0, 0, SIZE, SIZE);
        ctx.fillStyle = '#6c381a';
        ctx.fillRect(6, 6, SIZE - 12, SIZE - 12);

        // Classic felt green surface
        ctx.fillStyle = '#0f5132';
        ctx.fillRect(RAIL, RAIL, SIZE - RAIL * 2, SIZE - RAIL * 2);

        // Subtle inner wood bevel
        ctx.strokeStyle = '#2d1609';
        ctx.lineWidth = 3;
        ctx.strokeRect(RAIL, RAIL, SIZE - RAIL * 2, SIZE - RAIL * 2);

        // Center compass circle & star
        const cx = SIZE / 2;
        const cy = SIZE / 2;
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.35)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.stroke();

        // Baselines
        [BASE_Y_BOTTOM, BASE_Y_TOP].forEach((by) => {
          ctx.strokeStyle = 'rgba(255, 236, 179, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(BASE_MIN_X, by - 11);
          ctx.lineTo(BASE_MAX_X, by - 11);
          ctx.moveTo(BASE_MIN_X, by + 11);
          ctx.lineTo(BASE_MAX_X, by + 11);
          ctx.stroke();
          [BASE_MIN_X, BASE_MAX_X].forEach((bx) => {
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fef3c7';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          });
        });

        // Diagonal foul guide lines
        ctx.strokeStyle = 'rgba(255,240,200,0.22)';
        ctx.lineWidth = 1.2;
        [
          [RAIL + 28, RAIL + 28, cx - 72, cy - 72],
          [SIZE - RAIL - 28, RAIL + 28, cx + 72, cy - 72],
          [RAIL + 28, SIZE - RAIL - 28, cx - 72, cy + 72],
          [SIZE - RAIL - 28, SIZE - RAIL - 28, cx + 72, cy + 72],
        ].forEach(([x1, y1, x2, y2]) => {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        });

        // Corner pockets
        for (const p of POCKETS) {
          ctx.fillStyle = '#111315';
          ctx.beginPath();
          ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Slingshot aim line when dragging
        const drag = dragRef.current;
        const striker = discsRef.current.find((d) => d.kind === 'striker');
        if (drag?.active && striker && !movingRef.current && turnRef.current === mySeat) {
          const dx = striker.x - drag.x;
          const dy = striker.y - drag.y;
          const pull = Math.min(130, Math.hypot(dx, dy));
          if (pull > 8) {
            const ang = Math.atan2(dy, dx);
            const ex = striker.x + Math.cos(ang) * (pull * 1.45);
            const ey = striker.y + Math.sin(ang) * (pull * 1.45);
            ctx.save();
            ctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([7, 6]);
            ctx.beginPath();
            ctx.moveTo(striker.x, striker.y);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Render discs
        for (const d of discsRef.current) {
          if (d.pocketed) continue;
          ctx.save();
          // Ground shadow
          ctx.fillStyle = 'rgba(0,0,0,0.38)';
          ctx.beginPath();
          ctx.arc(d.x + 2, d.y + 2.5, d.r, 0, Math.PI * 2);
          ctx.fill();

          if (d.kind === 'white') {
            ctx.fillStyle = '#f8f2e4';
          } else if (d.kind === 'black') {
            ctx.fillStyle = '#1f2937';
          } else if (d.kind === 'queen') {
            ctx.fillStyle = '#dc2626';
          } else {
            ctx.fillStyle = '#38bdf8';
          }
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle =
            d.kind === 'white'
              ? '#b49a73'
              : d.kind === 'black'
                ? '#475569'
                : d.kind === 'queen'
                  ? '#fecaca'
                  : '#e0f2fe';
          ctx.lineWidth = d.kind === 'striker' ? 2.5 : 1.8;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r * 0.56, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [finalizeShot, mySeat]);

  const toCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIZE,
      y: ((e.clientY - rect.top) / rect.height) * SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (movingRef.current || finishedRef.current || turnRef.current !== mySeat) return;
    const pt = toCanvasPoint(e);
    const striker = discsRef.current.find((d) => d.kind === 'striker');
    if (!striker) return;
    if (Math.hypot(pt.x - striker.x, pt.y - striker.y) < 42) {
      dragRef.current = { active: true, x: pt.x, y: pt.y };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current?.active) return;
    const pt = toCanvasPoint(e);
    dragRef.current.x = pt.x;
    dragRef.current.y = pt.y;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag?.active) return;
    dragRef.current = null;
    const striker = discsRef.current.find((d) => d.kind === 'striker');
    if (!striker) return;
    const dx = striker.x - drag.x;
    const dy = striker.y - drag.y;
    const pull = Math.hypot(dx, dy);
    if (pull < 14) return;
    const power = Math.min(1, pull / 120);
    const angle = Math.atan2(dy, dx);
    fireShot(striker.x, angle, power, true);
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    setBaseSlider(v);
    if (movingRef.current || turnRef.current !== mySeat) return;
    const bx = BASE_MIN_X + v * (BASE_MAX_X - BASE_MIN_X);
    placeStrikerForTurn(mySeat, bx);
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#14191e] text-[#f4f6f8]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold leading-tight">Karambol Balai RT</h2>
          <p className="text-[11px] text-white/60">
            {mode === 'multiplayer' ? 'Online antar warga' : 'Melawan Bot RT'} · Ratu Merah +3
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

      {/* Score row (clean unboxed metadata) */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs tabular-nums">
        <div className={turn === 0 ? 'font-bold text-[#fde047]' : 'text-white/75'}>
          {mySeat === 0 ? playerName : opponentName} (Putih) · {scores[0]}
        </div>
        <div className="text-white/35">vs</div>
        <div className={turn === 1 ? 'font-bold text-[#fde047]' : 'text-white/75'}>
          {mySeat === 1 ? playerName : opponentName} (Hitam) · {scores[1]}
        </div>
      </div>

      {/* Canvas board */}
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-3">
        <div className="w-full max-w-[360px] aspect-square overflow-hidden rounded-xl shadow-2xl ring-1 ring-white/10">
          <canvas
            ref={canvasRef}
            width={SIZE}
            height={SIZE}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="h-full w-full touch-none select-none cursor-crosshair"
          />
        </div>

        <div className="w-full max-w-[360px] space-y-2">
          <div className="flex items-center justify-between text-[11px] text-white/70">
            <span>Geser posisi striker</span>
            <span>{turn === mySeat ? 'Giliran Anda' : `Giliran ${opponentName}`}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={baseSlider}
            onChange={handleSliderChange}
            disabled={isMoving || turn !== mySeat || winner !== null}
            className="w-full accent-[#f59e0b]"
          />
          <p className="text-center text-xs text-[#fde68a]">{statusText}</p>
        </div>

        {winner !== null && (
          <div className="flex w-full max-w-[360px] items-center justify-between rounded-xl border border-[#f59e0b]/40 bg-[#1f2933] px-4 py-3">
            <div>
              <p className="text-sm font-bold text-white">
                {winner === 'draw'
                  ? 'Permainan Seri!'
                  : winner === mySeat
                    ? 'Anda Menang!'
                    : `${opponentName} Menang`}
              </p>
              <p className="text-[11px] text-white/65 tabular-nums">
                Skor {scores[0]} - {scores[1]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetMatch(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#f59e0b] px-3 py-2 text-xs font-bold text-[#12161c] active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Main Lagi</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
