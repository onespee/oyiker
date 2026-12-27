import { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AdminStatus, BuildingProposal, MapDataset } from '../game/types';

interface AdminReviewModalProps {
  map: MapDataset;
  proposals: BuildingProposal[];
  adminStatus: AdminStatus;
  loadingOsm: boolean;
  onClaimAdmin: (password: string) => Promise<string | null>;
  onLoginAdmin: (password: string) => Promise<string | null>;
  onLogoutAdmin: () => void;
  onReviewProposal: (
    proposalId: string,
    action: 'approve' | 'reject',
    adminNote?: string
  ) => Promise<string | null>;
  onRefreshOsm: (lat: number, lon: number) => void;
  onClose: () => void;
}

const KIND_LABEL: Record<string, string> = {
  house: 'Rumah Warga',
  poskamling: 'Pos Kamling',
  warung: 'Warung / Toko',
  musala: 'Musala',
  balai_rt: 'Balai RT',
  rumah_pemain: 'Rumah Anda',
  ruko: 'Ruko / Fasum',
  gapura: 'Gapura Gang',
  minimarket: 'Indomaret / Minimarket',
  billboard: 'Billboard Jalan',
};

function formatTimeShort(ts: number): string {
  try {
    return new Date(ts).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdminReviewModal({
  map,
  proposals,
  adminStatus,
  loadingOsm,
  onClaimAdmin,
  onLoginAdmin,
  onLogoutAdmin,
  onReviewProposal,
  onRefreshOsm,
  onClose,
}: AdminReviewModalProps) {
  const [tab, setTab] = useState<'usulan' | 'admin'>('usulan');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [latInput, setLatInput] = useState(String(map.center.lat));
  const [lonInput, setLonInput] = useState(String(map.center.lon));

  const pendingCount = proposals.filter((p) => p.status === 'pending').length;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (adminStatus.source === 'unclaimed') {
      if (password.length < 6) {
        setAuthError('Password Admin minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Konfirmasi password tidak cocok.');
        return;
      }
      setAuthBusy(true);
      const err = await onClaimAdmin(password);
      setAuthBusy(false);
      if (err) {
        setAuthError(err);
      } else {
        setPassword('');
        setConfirmPassword('');
        setTab('usulan');
      }
      return;
    }

    if (!password) {
      setAuthError('Masukkan password Admin.');
      return;
    }
    setAuthBusy(true);
    const err = await onLoginAdmin(password);
    setAuthBusy(false);
    if (err) {
      setAuthError(err);
    } else {
      setPassword('');
      setTab('usulan');
    }
  };

  const handleReview = async (id: string, action: 'approve' | 'reject') => {
    setReviewError(null);
    setBusyId(id);
    const err = await onReviewProposal(id, action, reviewNotes[id]?.trim() || undefined);
    setBusyId(null);
    if (err) {
      setReviewError(err);
    }
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex max-h-[90%] w-full max-w-[390px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="font-display text-base font-bold leading-tight">
              Usulan Bangunan Dinoyo
            </h2>
            <p className="text-[11px] text-white/60">
              {pendingCount} menunggu persetujuan · {proposals.length} riwayat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup Panel Usulan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 border-b border-white/10 bg-[#12161c]/70 p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => setTab('usulan')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
              tab === 'usulan'
                ? 'bg-[#f2b705] text-[#12161c]'
                : 'text-white/75 hover:bg-white/5'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Daftar ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('admin')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
              tab === 'admin'
                ? 'bg-[#25a366] text-white'
                : 'text-white/75 hover:bg-white/5'
            }`}
          >
            {adminStatus.authenticated ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            {adminStatus.authenticated ? 'Admin Aktif' : 'Masuk Admin'}
          </button>
        </div>

        {tab === 'usulan' ? (
          <div className="thin-scroll flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {!adminStatus.authenticated && pendingCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('admin')}
                className="w-full rounded-xl border border-[#25a366]/45 bg-[#13291f] px-3 py-2 text-left text-[11px] text-[#bbf7d0]"
              >
                Anda Admin? Ketuk tab <span className="font-bold">Masuk Admin</span> untuk
                menyetujui atau menolak {pendingCount} usulan ini.
              </button>
            )}

            {reviewError && (
              <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-2 text-[11px] text-red-200">
                {reviewError}
              </p>
            )}

            {proposals.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#1c2430] px-4 py-8 text-center">
                <p className="text-sm font-semibold text-white/85">Belum ada usulan</p>
                <p className="mt-1 text-xs text-white/55">
                  Warga dapat mengetuk bangunan di Peta Dinoyo atau mode Usul di layar 3D untuk
                  mengirim usulan perubahan.
                </p>
              </div>
            ) : (
              proposals.map((p) => {
                const isPending = p.status === 'pending';
                const isApproved = p.status === 'approved';
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-3 text-xs ${
                      isPending
                        ? 'border-[#f2b705]/40 bg-[#1e2631]'
                        : isApproved
                          ? 'border-[#25a366]/35 bg-[#14231d]'
                          : 'border-red-400/25 bg-[#251a1d]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">
                          {p.proposedLabel || KIND_LABEL[p.proposedKind] || p.proposedKind}
                        </p>
                        <p className="text-[11px] text-white/70">
                          {KIND_LABEL[p.currentKind ?? 'house'] ?? 'Rumah Warga'} →{' '}
                          <span className="font-semibold text-[#fcd34d]">
                            {KIND_LABEL[p.proposedKind] ?? p.proposedKind}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                          isPending
                            ? 'bg-[#f2b705]/20 text-[#fcd34d]'
                            : isApproved
                              ? 'bg-[#25a366]/25 text-[#86efac]'
                              : 'bg-red-500/20 text-red-200'
                        }`}
                      >
                        {isPending ? (
                          <Clock className="h-3 w-3" />
                        ) : isApproved ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {isPending ? 'Menunggu' : isApproved ? 'Disetujui' : 'Ditolak'}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[10px] text-white/55">
                      Pengusul: <span className="text-white/80">{p.submittedBy}</span> ·{' '}
                      <span className="font-mono">{p.buildingId}</span>
                      {p.createdAt ? ` · ${formatTimeShort(p.createdAt)}` : ''}
                    </p>

                    {p.reason && (
                      <p className="mt-1 rounded-lg bg-black/25 px-2 py-1 text-[11px] text-white/75">
                        “{p.reason}”
                      </p>
                    )}

                    {p.adminNote && !isPending && (
                      <p className="mt-1 text-[11px] text-white/70">
                        Catatan Admin: <span className="italic">{p.adminNote}</span>
                      </p>
                    )}

                    {isPending && adminStatus.authenticated && (
                      <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2">
                        <input
                          type="text"
                          maxLength={140}
                          value={reviewNotes[p.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder="Catatan Admin (opsional)"
                          className="h-8 w-full rounded-lg border border-white/15 bg-[#12161c] px-2.5 text-[11px] text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleReview(p.id, 'reject')}
                            className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-red-400/40 bg-red-950/60 text-xs font-bold text-red-200 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Tolak
                          </button>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleReview(p.id, 'approve')}
                            className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-[#25a366] text-xs font-bold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Setujui
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="thin-scroll flex-1 space-y-3 overflow-y-auto p-4 text-xs">
            {adminStatus.authenticated ? (
              <>
                <div className="rounded-2xl border border-[#25a366]/45 bg-[#13291f] p-3">
                  <p className="font-bold text-[#86efac]">Sesi Admin Aktif</p>
                  <p className="mt-1 text-[11px] text-white/75">
                    Anda dapat menyetujui atau menolak usulan warga di tab Daftar, serta mereset
                    bangunan yang sudah diubah ke default OpenStreetMap.
                  </p>
                  <button
                    type="button"
                    onClick={onLogoutAdmin}
                    className="mt-3 flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-black/30 px-3 text-xs font-semibold text-white/90"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar dari Admin
                  </button>
                </div>

                <div className="rounded-2xl border border-white/12 bg-[#1d2632] p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-[#fcd34d]">
                    Segarkan Koordinat Asli OSM Dinoyo
                  </p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={latInput}
                      onChange={(e) => setLatInput(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-white/15 bg-[#151b23] px-2 font-mono text-[11px] text-white"
                      aria-label="Latitude"
                    />
                    <input
                      type="text"
                      value={lonInput}
                      onChange={(e) => setLonInput(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-white/15 bg-[#151b23] px-2 font-mono text-[11px] text-white"
                      aria-label="Longitude"
                    />
                    <button
                      type="button"
                      disabled={loadingOsm}
                      onClick={() => {
                        const lat = Number.parseFloat(latInput);
                        const lon = Number.parseFloat(lonInput);
                        if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                          onRefreshOsm(lat, lon);
                        }
                      }}
                      className="flex h-9 items-center gap-1 rounded-lg bg-[#25a366] px-2.5 text-[11px] font-bold text-white whitespace-nowrap disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingOsm ? 'animate-spin' : ''}`} />
                      OSM
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div className="rounded-2xl border border-white/12 bg-[#1d2632] p-3">
                  <p className="font-bold text-white">
                    {adminStatus.source === 'unclaimed'
                      ? 'Pengaturan Pertama: Klaim Password Admin'
                      : 'Masuk sebagai Admin Dinoyo'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/65">
                    {adminStatus.source === 'unclaimed'
                      ? 'Password Admin belum diatur. Buat password minimal 6 karakter sekarang untuk mulai menyetujui atau menolak usulan warga.'
                      : 'Masukkan password Admin untuk meninjau usulan bangunan dari warga.'}
                  </p>
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold text-white/80">Password Admin</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="mt-1 h-11 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-sm text-white placeholder-white/40 focus:border-[#25a366] focus:outline-none"
                  />
                </label>

                {adminStatus.source === 'unclaimed' && (
                  <label className="block">
                    <span className="text-[11px] font-semibold text-white/80">
                      Ulangi Password Admin
                    </span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang password"
                      className="mt-1 h-11 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-sm text-white placeholder-white/40 focus:border-[#25a366] focus:outline-none"
                    />
                  </label>
                )}

                {authError && (
                  <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-2 text-[11px] text-red-200">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="h-11 w-full rounded-xl bg-[#25a366] text-sm font-bold text-white disabled:opacity-60"
                >
                  {authBusy
                    ? 'Memproses...'
                    : adminStatus.source === 'unclaimed'
                      ? 'Simpan & Masuk Admin'
                      : 'Masuk Admin'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
