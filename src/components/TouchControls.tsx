import React, { useEffect, useRef, useState } from 'react';
import { Footprints, Hand, Smartphone, Swords, Zap } from 'lucide-react';
import { InteractionPrompt } from '../game/types';

interface TouchControlsProps {
  onJoystick: (x: number, y: number) => void;
  onSprint: (active: boolean) => void;
  onAction: () => void;
  onPunch: () => void;
  onSlide: () => void;
  onOpenPhone: () => void;
  activePrompt: InteractionPrompt | null;
  unreadWa: number;
  phoneAlertPulse: boolean;
}

export function TouchControls({
  onJoystick,
  onSprint,
  onAction,
  onPunch,
  onSlide,
  onOpenPhone,
  activePrompt,
  unreadWa,
  phoneAlertPulse,
}: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onJoystickRef = useRef(onJoystick);
  const onSprintRef = useRef(onSprint);
  onJoystickRef.current = onJoystick;
  onSprintRef.current = onSprint;

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const [punchCd, setPunchCd] = useState(false);
  const [slideCd, setSlideCd] = useState(false);

  const maxRadius = 38;

  useEffect(() => {
    return () => {
      onJoystickRef.current(0, 0);
      onSprintRef.current(false);
    };
  }, []);

  const resetStick = () => {
    pointerIdRef.current = null;
    setDragging(false);
    setKnob({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    onJoystick(dx / maxRadius, dy / maxRadius);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some Android WebViews/browsers throw if pointer capture is unsupported
    }
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    resetStick();
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    resetStick();
  };

  const triggerPunch = (e: React.PointerEvent | React.MouseEvent) => {
    e.stopPropagation();
    if (punchCd) return;
    onPunch();
    setPunchCd(true);
    window.setTimeout(() => setPunchCd(false), 380);
  };

  const triggerSlide = (e: React.PointerEvent | React.MouseEvent) => {
    e.stopPropagation();
    if (slideCd) return;
    onSlide();
    setSlideCd(true);
    window.setTimeout(() => setSlideCd(false), 1050);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-safe pb-5">
      {/* Left Thumb: Virtual Joystick */}
      <div
        ref={baseRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handleLostPointerCapture}
        className="pointer-events-auto relative flex h-[112px] w-[112px] select-none items-center justify-center rounded-full border border-white/20 bg-[#161b22]/70 touch-none"
        aria-label="Joystick gerak"
      >
        <div className="pointer-events-none h-14 w-14 rounded-full border border-white/10" />
        <div
          style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
          className={`pointer-events-none absolute h-12 w-12 rounded-full border border-white/30 bg-[#f4f6f8]/90 shadow-md ${
            dragging ? '' : 'transition-transform duration-75'
          }`}
        />
      </div>

      {/* Right Thumb: HP, Action, Pukul, Sleeding & Sprint */}
      <div
        className="pointer-events-auto flex flex-col items-end gap-2"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onOpenPhone}
          className={`relative flex h-11 w-11 items-center justify-center rounded-full border text-white shadow-md active:scale-95 transition-transform ${
            phoneAlertPulse
              ? 'border-[#25a366] bg-[#1f4d36]'
              : 'border-white/20 bg-[#161b22]/88'
          }`}
          aria-label="Buka Handphone"
        >
          <Smartphone className="h-4 w-4" />
          {unreadWa > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#25a366] px-1 text-[11px] font-bold text-white tabular-nums">
              {unreadWa}
            </span>
          )}
        </button>

        {/* Combat buttons row */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={triggerSlide}
            disabled={slideCd}
            className={`flex h-[48px] min-w-[58px] select-none flex-col items-center justify-center rounded-full border px-2 text-[10px] font-bold transition-transform active:scale-90 touch-none ${
              slideCd
                ? 'border-white/10 bg-[#161b22]/60 text-white/40'
                : 'border-[#38bdf8]/60 bg-[#0c2d42]/90 text-[#e0f2fe] shadow-md'
            }`}
            aria-label="Sleeding"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Sleeding</span>
          </button>

          <button
            type="button"
            onPointerDown={triggerPunch}
            disabled={punchCd}
            className={`flex h-[50px] min-w-[54px] select-none flex-col items-center justify-center rounded-full border px-2 text-[10px] font-bold transition-transform active:scale-90 touch-none ${
              punchCd
                ? 'border-white/10 bg-[#161b22]/60 text-white/40'
                : 'border-[#ef4444]/65 bg-[#451212]/90 text-[#fee2e2] shadow-md'
            }`}
            aria-label="Pukul"
          >
            <Swords className="h-3.5 w-3.5" />
            <span>Pukul</span>
          </button>
        </div>

        {/* Sprint & Context Action row */}
        <div className="flex items-end gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              setSprinting(true);
              onSprint(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setSprinting(false);
              onSprint(false);
            }}
            onPointerCancel={() => {
              setSprinting(false);
              onSprint(false);
            }}
            onPointerLeave={() => {
              setSprinting(false);
              onSprint(false);
            }}
            className={`flex h-[50px] w-[50px] select-none flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-95 touch-none ${
              sprinting
                ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                : 'border-white/20 bg-[#161b22]/88 text-[#e5e9f0]'
            }`}
            aria-label="Lari"
          >
            <Footprints className="h-4 w-4" />
            <span>Lari</span>
          </button>

          <button
            type="button"
            onClick={onAction}
            disabled={!activePrompt}
            className={`flex h-[62px] min-w-[66px] flex-col items-center justify-center rounded-full border px-3 text-center transition-transform active:scale-95 ${
              activePrompt
                ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c] shadow-lg'
                : 'border-white/15 bg-[#161b22]/75 text-white/40'
            }`}
            aria-label={activePrompt ? activePrompt.actionText : 'Aksi'}
          >
            <Hand className="h-4 w-4" />
            <span className="mt-0.5 whitespace-nowrap text-[11px] font-bold leading-tight">
              {activePrompt ? activePrompt.actionText : 'Aksi'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
