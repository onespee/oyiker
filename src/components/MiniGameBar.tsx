import { MiniGameState } from '../game/types';

interface MiniGameBarProps {
  miniGame: MiniGameState;
  onTap: () => void;
  onCancel: () => void;
}

export function MiniGameBar({ miniGame, onTap, onCancel }: MiniGameBarProps) {
  const pct = Math.min(100, Math.round((miniGame.progress / miniGame.goal) * 100));

  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-28 z-30 flex justify-center px-4">
      <div className="w-full max-w-[340px] rounded-2xl border border-[#f2b705]/50 bg-[#151b23]/96 p-4 text-[#f4f6f8] shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="font-display text-base font-bold leading-tight">{miniGame.title}</h4>
            <p className="mt-0.5 text-xs text-white/65">{miniGame.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-xs text-white/50 hover:text-white px-2 py-1"
          >
            Batal
          </button>
        </div>

        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-[#f2b705] transition-transform duration-150 origin-left"
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-xs text-white/65 font-mono tabular-nums">
          <span>
            {miniGame.progress}/{miniGame.goal}
          </span>
          <span>{pct}%</span>
        </div>

        <button
          type="button"
          onClick={onTap}
          className="mt-3 flex h-12 w-full items-center justify-center rounded-xl bg-[#f2b705] text-sm font-bold text-[#12161c] active:scale-[0.97] transition-transform"
        >
          {miniGame.actionLabel}
        </button>
      </div>
    </div>
  );
}
