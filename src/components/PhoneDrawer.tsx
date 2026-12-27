import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardList,
  MessageSquare,
  Radio,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveMission,
  BuildStartChoice,
  ChatMessage,
  FacilityKey,
  FacilityLevels,
  PhoneMessage,
  PhoneReplyOption,
  RoleId,
  formatRupiah,
  getGuyubTitle,
  getJulidTierLabel,
} from '../game/types';
import { BuildOrderItem, FACILITY_UPGRADES, ROLES_BY_ID } from '../game/roles';

interface PhoneDrawerProps {
  messages: PhoneMessage[];
  missions: ActiveMission[];
  chatMessages: ChatMessage[];
  roomCode: string;
  onlineCount: number;
  mpConnected: boolean;
  selfClientId: string;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  roleLabel: string;
  buildOrders: BuildOrderItem[];
  monthNumber: number;
  dayInMonth: number;
  monthlyDuesAmount: number;
  duesPaidThisMonth: boolean;
  facilityLevels: FacilityLevels;
  onDonateToKasRt: (amount: number) => void;
  onUpgradeFacility: (key: FacilityKey) => void;
  onPayMonthlyDues: () => void;
  onStartBuildTarget: (target: BuildStartChoice) => void;
  onReply: (messageId: string, option: PhoneReplyOption) => void;
  onSendChat: (text: string) => void;
  onClose: () => void;
}

function formatChatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function PhoneDrawer({
  messages,
  missions,
  chatMessages,
  roomCode,
  onlineCount,
  mpConnected,
  selfClientId,
  guyub,
  ghibah,
  dompet,
  kasRT01,
  roleLabel,
  buildOrders,
  monthNumber,
  dayInMonth,
  monthlyDuesAmount,
  duesPaidThisMonth,
  facilityLevels,
  onDonateToKasRt,
  onUpgradeFacility,
  onPayMonthlyDues,
  onStartBuildTarget,
  onReply,
  onSendChat,
  onClose,
}: PhoneDrawerProps) {
  const [tab, setTab] = useState<'chat_rt' | 'pribadi' | 'grup_rt' | 'tugas'>('chat_rt');
  const [draft, setDraft] = useState('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const pribadi = messages.filter((m) => m.channel === 'pribadi');
  const grup = messages.filter((m) => m.channel === 'grup_rt');

  useEffect(() => {
    if (tab === 'chat_rt' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [tab, chatMessages.length]);

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSendChat(text);
    setDraft('');
  };

  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/55 p-3 pb-safe">
      <div className="flex max-h-[84%] w-full max-w-[390px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl">
        {/* Phone Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#1b2430] px-4 py-3">
          <div className="min-w-0">
            <p className="font-display text-base font-bold leading-tight truncate">
              HP Warga · {roleLabel}
            </p>
            <p className="text-[11px] text-white/60">
              Ruang {roomCode} · {onlineCount} warga {mpConnected ? 'terhubung' : '(offline)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white hover:bg-white/10"
            aria-label="Tutup HP"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-4 border-b border-white/10 bg-[#151b23] p-1.5 gap-1">
          <button
            type="button"
            onClick={() => setTab('chat_rt')}
            className={`flex h-10 items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
              tab === 'chat_rt'
                ? 'bg-[#38bdf8] text-[#0f172a]'
                : 'text-white/70 hover:bg-white/5'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Chat RT</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('pribadi')}
            className={`flex h-10 items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
              tab === 'pribadi'
                ? 'bg-[#25a366] text-white'
                : 'text-white/70 hover:bg-white/5'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>WA ({pribadi.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('grup_rt')}
            className={`flex h-10 items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
              tab === 'grup_rt'
                ? 'bg-[#25a366] text-white'
                : 'text-white/70 hover:bg-white/5'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Grup RT</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tugas')}
            className={`flex h-10 items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
              tab === 'tugas'
                ? 'bg-[#f2b705] text-[#12161c]'
                : 'text-white/70 hover:bg-white/5'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Tugas</span>
          </button>
        </div>

        {/* Content */}
        {tab === 'chat_rt' ? (
          <div className="flex flex-1 min-h-0 flex-col">
            <div
              ref={chatScrollRef}
              className="thin-scroll flex-1 overflow-y-auto p-3 space-y-2"
            >
              {chatMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-white/55 space-y-1">
                  <p className="font-semibold text-white/75">Obrolan RT masih sepi</p>
                  <p>
                    Bagikan kode <span className="font-mono text-[#fcd34d]">{roomCode}</span> ke
                    teman agar bisa bangun kampung & ngobrol bareng!
                  </p>
                </div>
              ) : (
                chatMessages.map((cm) => {
                  const isSelf = cm.senderId === selfClientId;
                  const rLabel =
                    ROLES_BY_ID[cm.senderRole as RoleId]?.label ?? cm.senderRole;
                  return (
                    <div
                      key={cm.id}
                      className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          isSelf
                            ? 'rounded-tr-sm bg-[#256348] text-white'
                            : 'rounded-tl-sm border border-white/10 bg-[#1d2632] text-[#f4f6f8]'
                        }`}
                      >
                        {!isSelf && (
                          <p className="mb-0.5 text-[10px] font-semibold text-[#7dd3fc]">
                            {cm.senderName} · {rLabel}
                          </p>
                        )}
                        <p className="break-words">{cm.text}</p>
                        <p className="mt-0.5 text-right font-mono text-[9px] text-white/50 tabular-nums">
                          {formatChatTime(cm.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSubmitChat}
              className="flex items-center gap-2 border-t border-white/10 bg-[#1b2430] p-2.5"
            >
              <input
                type="text"
                maxLength={180}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Tulis pesan ke ${roomCode}...`}
                className="h-10 flex-1 rounded-xl border border-white/15 bg-[#12161c] px-3 text-xs text-white placeholder-white/40 focus:border-[#38bdf8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#38bdf8] text-[#0f172a] disabled:opacity-40 active:scale-95"
                aria-label="Kirim pesan"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        ) : (
          <div className="thin-scroll flex-1 overflow-y-auto p-3 space-y-3">
            {tab === 'pribadi' && (
              <>
                {pribadi.length === 0 ? (
                  <p className="py-8 text-center text-sm text-white/55">
                    Belum ada pesan WA masuk. Lanjut muter kampung dulu ya.
                  </p>
                ) : (
                  pribadi.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-white/10 bg-[#1d2632] p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#6ee7b7]">
                          {m.sender} · {m.senderRole}
                        </span>
                        <span className="font-mono text-[11px] text-white/50 tabular-nums">
                          {m.timeText}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-[#f4f6f8]">{m.text}</p>

                      {m.repliedText ? (
                        <div className="space-y-1.5 border-t border-white/10 pt-2">
                          <div className="ml-6 rounded-xl bg-[#1f4d36] px-3 py-1.5 text-xs text-white">
                            Kamu: {m.repliedText}
                          </div>
                          {m.followUpText && (
                            <div className="mr-4 rounded-xl bg-white/8 px-3 py-1.5 text-xs text-white/85">
                              {m.sender}: {m.followUpText}
                            </div>
                          )}
                        </div>
                      ) : (
                        m.replies && (
                          <div className="flex flex-col gap-1.5 pt-1">
                            {m.replies.map((rep) => (
                              <button
                                key={rep.id}
                                type="button"
                                onClick={() => onReply(m.id, rep)}
                                className="flex min-h-[40px] items-center justify-between rounded-xl border border-[#25a366]/45 bg-[#25a366]/15 px-3 py-2 text-left text-xs font-semibold text-[#d1fae5] hover:bg-[#25a366]/30 active:scale-[0.98]"
                              >
                                <span>{rep.label}</span>
                                <span className="text-[11px] opacity-75">Balas</span>
                              </button>
                            ))}
                          </div>
                        )
                      )}
                    </div>
                  ))
                )}
              </>
            )}

            {tab === 'grup_rt' && (
              <div className="space-y-2.5">
                {grup.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-white/10 bg-[#1d2632] p-3"
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#fcd34d]">{m.sender}</span>
                      <span className="font-mono text-[11px] text-white/50 tabular-nums">
                        {m.timeText}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-white/90">{m.text}</p>
                  </div>
                ))}
              </div>
            )}

            {tab === 'tugas' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#1d2632] p-3 text-xs">
                  <div>
                    <p className="text-white/55">Guyub · Gelar</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#6ee7b7] tabular-nums">
                      {guyub} · {getGuyubTitle(guyub)}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/55">Bahan Ghibah</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#fca5a5] tabular-nums">
                      {ghibah}/100 · {getJulidTierLabel(ghibah)}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/55">Dompet Pribadi</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                      {formatRupiah(dompet)}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/55">Kas RT 01</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#fcd34d] tabular-nums">
                      {formatRupiah(kasRT01)}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#f2b705]/35 bg-[#231f16] p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#fcd34d]">Iuran Kas RT 10% / Bulan</p>
                      <p className="text-[11px] text-white/65">
                        Bulan {monthNumber} · Hari {dayInMonth}/30 (otomatis potong akhir bulan)
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#fcd34d] tabular-nums">
                      {formatRupiah(monthlyDuesAmount)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={duesPaidThisMonth || monthlyDuesAmount <= 0}
                    onClick={onPayMonthlyDues}
                    className={`flex h-9 w-full items-center justify-center rounded-xl text-[11px] font-bold transition-colors ${
                      duesPaidThisMonth
                        ? 'bg-[#25a366]/25 text-[#6ee7b7] cursor-default'
                        : 'bg-[#f2b705] text-[#12161c] active:scale-[0.98]'
                    }`}
                  >
                    {duesPaidThisMonth
                      ? 'Iuran bulan ini sudah dibayar'
                      : `Setor Kas RT 10% (${formatRupiah(monthlyDuesAmount)})`}
                  </button>
                </div>

                {/* Urunan Sukarela & Upgrade Fasilitas Umum */}
                <div className="rounded-2xl border border-[#38bdf8]/35 bg-[#16202a] p-3 text-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-[#7dd3fc]">Upgrade Fasilitas Umum</p>
                      <p className="text-[10px] text-white/60">
                        Pakai Kas RT 01 · semua warga satu ruang melihat hasilnya
                      </p>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-[#fcd34d] tabular-nums">
                      {formatRupiah(kasRT01)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-white/65 shrink-0">Urunan:</span>
                    {[10000, 25000, 50000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        disabled={dompet < amt}
                        onClick={() => onDonateToKasRt(amt)}
                        className="flex-1 rounded-lg border border-[#38bdf8]/40 bg-[#38bdf8]/15 py-1.5 font-mono text-[10px] font-bold text-[#e0f2fe] disabled:opacity-35 active:scale-95"
                      >
                        +{amt / 1000}rb
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 pt-0.5">
                    {FACILITY_UPGRADES.map((fac) => {
                      const lv = Math.max(1, Math.min(3, facilityLevels[fac.key] ?? 1));
                      const isMax = lv >= 3;
                      const nextCost = isMax ? 0 : fac.costs[lv - 1];
                      const nextDesc = isMax ? 'Sudah mencapai tingkat paling megah!' : fac.descNext[lv - 1];
                      const canAfford = !isMax && kasRT01 >= nextCost;
                      return (
                        <div
                          key={fac.key}
                          className="rounded-xl border border-white/10 bg-[#1d2632] p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white truncate">
                                {fac.label}
                              </p>
                              <p className="text-[10px] text-[#6ee7b7] truncate">
                                {fac.tierNames[lv - 1]}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#fcd34d] tabular-nums">
                              Lv {lv}/3
                            </span>
                          </div>
                          <p className="text-[10px] leading-snug text-white/60">{nextDesc}</p>
                          <button
                            type="button"
                            disabled={isMax || !canAfford}
                            onClick={() => onUpgradeFacility(fac.key)}
                            className={`flex h-8 w-full items-center justify-center rounded-lg text-[11px] font-bold transition-colors ${
                              isMax
                                ? 'bg-[#25a366]/20 text-[#6ee7b7] cursor-default'
                                : canAfford
                                  ? 'bg-[#f2b705] text-[#12161c] active:scale-[0.98]'
                                  : 'bg-white/10 text-white/45 cursor-not-allowed'
                            }`}
                          >
                            {isMax
                              ? 'Level Maksimal'
                              : `Upgrade Lv ${lv + 1} (${formatRupiah(nextCost)})`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  {missions.map((ms) => (
                    <div
                      key={ms.id}
                      className={`rounded-2xl border p-3 ${
                        ms.completed
                          ? 'border-[#25a366]/40 bg-[#182e24]'
                          : 'border-white/10 bg-[#1d2632]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold leading-tight text-white">
                            {ms.title}
                          </p>
                          <p className="mt-1 text-xs text-white/65">{ms.hint}</p>
                        </div>
                        {ms.completed ? (
                          <Check className="h-4 w-4 shrink-0 text-[#6ee7b7]" />
                        ) : (
                          <span className="font-mono text-xs text-[#f2b705] tabular-nums">
                            {ms.progress}/{ms.goal}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-semibold text-white/75">
                    Permintaan Bangun Warga (Upah Uang Saku)
                  </p>
                  {buildOrders.map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => onStartBuildTarget(order.target)}
                      className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-colors active:scale-[0.99] ${
                        order.completed
                          ? 'border-[#25a366]/35 bg-[#182e24]/70'
                          : 'border-white/10 bg-[#1d2632] hover:border-[#4ade80]/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {order.title}
                        </p>
                        <p className="text-[10px] text-white/55">
                          Dari {order.sender} · {order.completed ? 'Sudah berdiri (bisa tambah)' : 'Ketuk untuk bangun'}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-[#6ee7b7] tabular-nums">
                        +{formatRupiah(order.reward)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
