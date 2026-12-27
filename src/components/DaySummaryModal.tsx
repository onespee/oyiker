import { DaySummaryData, formatRupiah, getGuyubTitle } from '../game/types';
import { ROLES_BY_ID } from '../game/roles';

interface DaySummaryModalProps {
  summary: DaySummaryData;
  onNextDay: () => void;
  onChangeRole: () => void;
}

export function DaySummaryModal({
  summary,
  onNextDay,
  onChangeRole,
}: DaySummaryModalProps) {
  const roleLabel = ROLES_BY_ID[summary.role].label;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-[360px] rounded-3xl border border-white/15 bg-[#151b23] p-5 text-[#f4f6f8] shadow-2xl">
        <p className="text-xs text-[#fcd34d]">
          Hari {summary.day} Selesai · {roleLabel}
        </p>
        <h2 className="font-display mt-1 text-2xl font-bold leading-tight [text-wrap:balance]">
          {summary.titleEarned}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-white/75">{summary.note}</p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 border-y border-white/10 py-3 text-xs">
          <div>
            <p className="text-white/55">Guyub · Gelar</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#6ee7b7] tabular-nums">
              {summary.guyub} · {getGuyubTitle(summary.guyub)}
            </p>
          </div>
          <div>
            <p className="text-white/55">Bahan Ghibah</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#fca5a5] tabular-nums">
              {summary.ghibah}/100
            </p>
          </div>
          <div>
            <p className="text-white/55">Dompet Pribadi</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
              {formatRupiah(summary.dompet)}
            </p>
          </div>
          <div>
            <p className="text-white/55">Kas RT 01</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#fcd34d] tabular-nums">
              {formatRupiah(summary.kasRT01)}
            </p>
          </div>
          <div>
            <p className="text-white/55">Misi Selesai</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
              {summary.missionsCompleted}/{summary.missionsTotal}
            </p>
          </div>
          <div>
            <p className="text-white/55">Got Bersih</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#6ee7b7] tabular-nums">
              {summary.gotCleanPct}%
            </p>
          </div>
          {summary.rtDuesDeducted !== undefined && summary.rtDuesDeducted > 0 && (
            <div className="col-span-2 rounded-xl border border-[#f2b705]/35 bg-[#f2b705]/10 px-3 py-2 text-[11px] text-[#fcd34d]">
              Potongan Iuran Kas RT 10% bulanan: -{formatRupiah(summary.rtDuesDeducted)}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onNextDay}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-[#f2b705] text-sm font-bold text-[#12161c] active:scale-[0.98]"
          >
            Lanjut Hari {summary.day + 1}
          </button>
          <button
            type="button"
            onClick={onChangeRole}
            className="flex h-11 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-white/85 hover:bg-white/10"
          >
            Ganti Role Warga
          </button>
        </div>
      </div>
    </div>
  );
}
