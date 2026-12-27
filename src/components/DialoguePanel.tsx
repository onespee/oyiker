import { useEffect, useRef } from 'react';
import { DialogueChoice, DialogueSession, MetricDelta, formatRupiah } from '../game/types';

interface DialoguePanelProps {
  session: DialogueSession;
  dompet: number;
  onSelect: (choice: DialogueChoice) => void;
  onClose: () => void;
}

function formatDeltaSummary(delta: MetricDelta): string {
  const parts: string[] = [];
  if (delta.guyub) parts.push(`Guyub ${delta.guyub > 0 ? '+' : ''}${delta.guyub}`);
  if (delta.ghibah) parts.push(`Ghibah ${delta.ghibah > 0 ? '+' : ''}${delta.ghibah}`);
  if (delta.dompet) {
    parts.push(
      delta.dompet > 0
        ? `Dompet +${formatRupiah(delta.dompet)}`
        : `${formatRupiah(delta.dompet)}`
    );
  }
  if (delta.kasRT01) parts.push(`Kas RT +${formatRupiah(delta.kasRT01)}`);
  if (delta.stamina) parts.push(`Stamina ${delta.stamina > 0 ? '+' : ''}${delta.stamina}`);
  return parts.join(' · ');
}

function toneClass(tone: DialogueChoice['tone']): string {
  switch (tone) {
    case 'Sopan':
      return 'text-[#6ee7b7]';
    case 'Satir':
      return 'text-[#fca5a5]';
    case 'Jajan':
      return 'text-[#fcd34d]';
    case 'Tanya':
      return 'text-[#7dd3fc]';
    default:
      return 'text-white/70';
  }
}

export function DialoguePanel({ session, dompet, onSelect, onClose }: DialoguePanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const currentNode = session.nodes[session.currentNodeId];
  const deltaText = formatDeltaSummary(session.totalDelta);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [session.history.length, session.finished]);

  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 p-3 pb-safe">
      <div className="mx-auto flex max-h-[68vh] w-full max-w-[400px] flex-col rounded-2xl border border-white/15 bg-[#151b23]/96 p-3.5 text-[#f4f6f8] shadow-2xl">
        {/* Header */}
        <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: session.accentColor }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold leading-tight truncate">
                {session.npcName}
              </h3>
              <p className="truncate text-[10px] text-white/55">
                {session.npcRole}
                {session.julidTierLabel && (
                  <span
                    className={`ml-1.5 font-semibold ${
                      session.julidTier === 'julid'
                        ? 'text-[#fca5a5]'
                        : session.julidTier === 'nyinyir'
                          ? 'text-[#fcd34d]'
                          : 'text-[#6ee7b7]'
                    }`}
                  >
                    · {session.julidTierLabel}
                  </span>
                )}
              </p>
            </div>
          </div>
          {!session.finished && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-medium text-white/70 hover:bg-white/10"
            >
              Pamit
            </button>
          )}
        </div>

        {/* Multi-turn conversation bubbles */}
        <div
          ref={scrollRef}
          className="thin-scroll flex-1 min-h-[72px] max-h-[190px] overflow-y-auto space-y-2 pr-1"
        >
          {session.history.map((turn, idx) =>
            turn.speaker === 'npc' ? (
              <div
                key={`t_${idx}`}
                className="mr-5 rounded-2xl rounded-tl-sm border border-white/10 bg-[#1f2937] px-3 py-2 text-[13px] leading-relaxed text-[#f4f6f8]"
              >
                {turn.text}
              </div>
            ) : (
              <div
                key={`t_${idx}`}
                className="ml-8 rounded-2xl rounded-tr-sm bg-[#256348] px-3 py-1.5 text-[12px] leading-snug text-white"
              >
                {turn.text}
              </div>
            )
          )}
        </div>

        {/* Branch choices or summary */}
        {session.finished || !currentNode ? (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
            <span className="font-mono text-[11px] text-[#6ee7b7] tabular-nums leading-snug">
              {deltaText || 'Obrolan santai selesai'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] shrink-0 rounded-xl bg-[#f2b705] px-5 text-sm font-bold text-[#12161c] active:scale-95"
            >
              Selesai
            </button>
          </div>
        ) : (
          <div className="mt-2.5 flex flex-col gap-1.5 border-t border-white/10 pt-2.5">
            {deltaText && (
              <p className="mb-0.5 font-mono text-[10px] text-[#6ee7b7] tabular-nums">
                Efek sementara: {deltaText}
              </p>
            )}
            {currentNode.choices.map((ch) => {
              const cannotAfford = ch.cost !== undefined && dompet < ch.cost;
              return (
                <button
                  key={ch.id}
                  type="button"
                  disabled={cannotAfford}
                  onClick={() => onSelect(ch)}
                  className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors active:scale-[0.99] ${
                    cannotAfford
                      ? 'border-white/10 bg-white/5 text-white/35 cursor-not-allowed'
                      : 'border-white/15 bg-[#1e2733] text-white hover:border-[#f2b705]/60 hover:bg-[#243040]'
                  }`}
                >
                  <span className="leading-snug">
                    <span className={`mr-1.5 font-semibold ${toneClass(ch.tone)}`}>
                      {ch.tone}:
                    </span>
                    {ch.label}
                  </span>
                  {ch.openBuildTarget ? (
                    <span className="shrink-0 text-[10px] font-semibold text-[#4ade80]">
                      Buka Peta ›
                    </span>
                  ) : (
                    ch.nextNodeId && (
                      <span className="shrink-0 text-[10px] text-white/40">Lanjut ›</span>
                    )
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
