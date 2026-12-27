import { useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  BuildingKind,
  BuildingOverride,
  MapBuilding,
} from '../game/types';

interface AdminBuildingModalProps {
  building: MapBuilding;
  existing?: BuildingOverride;
  submitting: boolean;
  onSaveDirect: (input: {
    buildingId: string;
    label: string;
    kind: BuildingKind;
  }) => Promise<string | null>;
  onResetDirect: (buildingId: string) => void;
  onClose: () => void;
}

const KIND_OPTIONS: Array<{ id: BuildingKind; label: string; note: string }> = [
  { id: 'house', label: 'Rumah Warga', note: 'Rumah beratap genteng' },
  { id: 'poskamling', label: 'Pos Kamling', note: '4 tiang + kentongan' },
  { id: 'warung', label: 'Warung / Toko', note: 'Kanopi + LPG & galon' },
  { id: 'musala', label: 'Masjid / Musala', note: 'Kubah hijau + menara' },
  { id: 'balai_rt', label: 'Balai RT', note: 'Meja karambol & papan catur' },
  { id: 'rumah_pemain', label: 'Rumah Anda', note: 'Titik pulang pasang gas' },
  { id: 'ruko', label: 'Ruko / Fasum', note: 'Bangunan atap datar' },
  { id: 'gapura', label: 'Gapura Gang', note: 'Gerbang masuk bisa dilewati' },
  { id: 'minimarket', label: 'Indomaret', note: 'Minimarket kanopi merah-biru-kuning' },
  { id: 'billboard', label: 'Billboard Jalan', note: 'Reklame tiang bisa pasang gambar' },
];

export function AdminBuildingModal({
  building,
  existing,
  submitting,
  onSaveDirect,
  onResetDirect,
  onClose,
}: AdminBuildingModalProps) {
  const [label, setLabel] = useState(existing?.label ?? building.name ?? '');
  const [kind, setKind] = useState<BuildingKind>(existing?.kind ?? 'house');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!label.trim() && kind === 'house') {
      setErrorMsg('Isi nama/label bangunan atau pilih jenis khusus.');
      return;
    }
    const err = await onSaveDirect({
      buildingId: building.id,
      label: label.trim(),
      kind,
    });
    if (err) setErrorMsg(err);
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-end justify-center bg-black/65 p-3 pb-safe"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="thin-scroll max-h-[90%] w-full max-w-[380px] overflow-y-auto rounded-3xl border border-white/15 bg-[#151b23] p-4 text-[#f4f6f8] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <p className="text-[10px] font-semibold text-[#86efac]">Langsung Tampil</p>
            <h3 className="font-display text-base font-bold leading-tight">
              Beri Label & Bentuk 3D
            </h3>
            <p className="font-mono text-[10px] text-white/50">{building.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup Editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 rounded-xl border border-emerald-400/30 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] leading-snug text-emerald-100">
          Ketik nama bebas dan langsung tersimpan tanpa menunggu persetujuan Admin (sementara).
        </p>

        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-xs font-semibold text-white/80">Nama / Label Bangunan</span>
            <input
              type="text"
              maxLength={48}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: Rumah Bapak ..., Masjid, Warung Madura"
              className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-sm text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
            />
          </label>

          <div>
            <span className="text-xs font-semibold text-white/80">Jenis Bangunan 3D</span>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {KIND_OPTIONS.map((opt) => {
                const active = kind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setKind(opt.id)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                        : 'border-white/12 bg-[#1e2733] text-white/85 hover:bg-[#273342]'
                    }`}
                  >
                    <p className="text-xs font-bold leading-tight">{opt.label}</p>
                    <p
                      className={`text-[10px] leading-tight mt-0.5 ${
                        active ? 'text-[#12161c]/75' : 'text-white/50'
                      }`}
                    >
                      {opt.note}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-1.5 text-[11px] text-red-200">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          {existing && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onResetDirect(building.id)}
              className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/80 hover:bg-white/10 disabled:opacity-60"
            >
              Reset OSM
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f2b705] text-sm font-bold text-[#12161c] active:scale-[0.98] disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {submitting ? 'Menyimpan...' : 'Simpan Label'}
          </button>
        </div>
      </form>
    </div>
  );
}
