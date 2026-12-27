import { BuildStartChoice, MapDataset, RoleId, SavedProgress, formatRupiah } from '../game/types';
import { BUILD_START_OPTIONS, PLAYABLE_ROLES } from '../game/roles';

interface TitleScreenProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  roomCode: string;
  onRoomCodeChange: (code: string) => void;
  onlineCount: number;
  selectedRole: RoleId;
  onSelectRole: (role: RoleId) => void;
  startBuildChoice: BuildStartChoice;
  onSelectStartBuild: (choice: BuildStartChoice) => void;
  onStartNew: () => void;
  onContinue: () => void;
  saved: SavedProgress | null;
  mapSource: MapDataset['source'];
}

export function TitleScreen({
  playerName,
  onPlayerNameChange,
  roomCode,
  onRoomCodeChange,
  onlineCount,
  selectedRole,
  onSelectRole,
  startBuildChoice,
  onSelectStartBuild,
  onStartNew,
  onContinue,
  saved,
  mapSource,
}: TitleScreenProps) {
  const activeRole = PLAYABLE_ROLES.find((r) => r.id === selectedRole) ?? PLAYABLE_ROLES[0];
  const activeBuild =
    BUILD_START_OPTIONS.find((b) => b.id === startBuildChoice) ?? BUILD_START_OPTIONS[0];

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 pt-safe pb-safe">
      {/* Top Title over soft scrim */}
      <div className="rounded-2xl bg-gradient-to-b from-[#12161c]/82 to-transparent px-2 py-2">
        <p className="text-xs font-medium text-[#fcd34d]">
          RT 1 / RW 5 · Kel. Dinoyo, Lowokwaru, Malang
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold leading-tight text-white [text-wrap:balance]">
          Warga Teladan
        </h1>
        <p className="mt-1 text-xs text-white/80">
          {mapSource === 'custom_empty'
            ? `Jalan asli tampil · ${onlineCount} warga online · Pak RT pemberi tugas`
            : `Peta kampung Dinoyo · ${onlineCount} warga online`}
        </p>
      </div>

      {/* Bottom Name + Room Code + Role Selector + First Build Choice & Play CTA */}
      <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#151b23]/94 p-3.5 text-[#f4f6f8] shadow-2xl">
        <div className="mb-2.5 grid grid-cols-5 gap-2">
          <label className="col-span-3 block">
            <span className="text-[11px] font-semibold text-white/85">Nama panggilan</span>
            <input
              type="text"
              maxLength={24}
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              placeholder="Mas Budi, Bu Rina..."
              className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-xs text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
            />
          </label>
          <label className="col-span-2 block">
            <span className="text-[11px] font-semibold text-[#fcd34d]">Kode Ruang RT</span>
            <input
              type="text"
              maxLength={24}
              value={roomCode}
              onChange={(e) =>
                onRoomCodeChange(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
              }
              placeholder="DINOYO-RT01"
              className="mt-1 h-10 w-full rounded-xl border border-[#f2b705]/40 bg-[#1e2733] px-2.5 font-mono text-xs uppercase text-[#fcd34d] placeholder-white/35 focus:border-[#f2b705] focus:outline-none"
            />
          </label>
        </div>

        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-white/85">
            Pilih peran ({PLAYABLE_ROLES.length} warga) · Pak RT NPC
          </span>
          <span className="text-[11px] font-mono font-semibold text-[#6ee7b7] truncate tabular-nums">
            Modal {formatRupiah(activeRole.startWallet)}
          </span>
        </div>

        <div className="thin-scroll flex gap-2 overflow-x-auto pb-1.5">
          {PLAYABLE_ROLES.map((role) => {
            const active = role.id === selectedRole;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => onSelectRole(role.id)}
                className={`flex min-h-[44px] shrink-0 flex-col items-start rounded-xl border px-3 py-1.5 text-left transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                    : 'border-white/15 bg-[#1e2733] text-white/85 hover:bg-[#263140]'
                }`}
              >
                <span className="text-xs font-bold leading-tight">{role.label}</span>
                <span
                  className={`text-[10px] font-mono leading-tight mt-0.5 tabular-nums ${
                    active ? 'text-[#12161c]/80 font-semibold' : 'text-[#6ee7b7]'
                  }`}
                >
                  {formatRupiah(role.startWallet)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2 mb-1 flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-white/85">Mau bangun apa dulu?</span>
          <span className="text-[10px] text-white/55 truncate">
            {activeBuild.reward > 0
              ? `Upah +${formatRupiah(activeBuild.reward)} · Iuran RT 10%/bln`
              : 'Langsung masuk ke kampung'}
          </span>
        </div>

        <div className="thin-scroll flex gap-1.5 overflow-x-auto pb-1">
          {BUILD_START_OPTIONS.map((opt) => {
            const active = opt.id === startBuildChoice;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectStartBuild(opt.id)}
                className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-left transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                    : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                }`}
              >
                <span className="block text-[11px] font-bold leading-tight">{opt.label}</span>
                {opt.reward > 0 && (
                  <span
                    className={`block text-[9px] font-mono leading-tight tabular-nums ${
                      active ? 'text-[#0c1a12]/80 font-semibold' : 'text-[#fcd34d]'
                    }`}
                  >
                    +{formatRupiah(opt.reward)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={onStartNew}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-[#f2b705] px-3 text-sm font-bold text-[#12161c] active:scale-[0.98] transition-transform whitespace-nowrap"
          >
            {startBuildChoice === 'explore'
              ? 'Mulai Main'
              : `Masuk & Bangun ${activeBuild.label}`}
          </button>
          {saved && (
            <button
              type="button"
              onClick={onContinue}
              className="flex h-12 items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white active:scale-[0.98] transition-transform whitespace-nowrap"
            >
              Hari {saved.day}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
