import { FormEvent, useEffect, useRef, useState } from 'react';
import { Bot, Gamepad2, MessageSquare, Send, ShieldAlert, Users, X } from 'lucide-react';
import { BalaiGameInvite, BalaiGameKind, ChatMessage, PeerPlayer } from '../game/types';

interface BalaiRtModalProps {
  balaiLabel: string;
  peers: PeerPlayer[];
  chatMessages: ChatMessage[];
  selfClientId: string;
  incomingInvite: BalaiGameInvite | null;
  waitingInviteTo: string | null;
  onStartBot: (game: BalaiGameKind) => void;
  onInvitePeer: (game: BalaiGameKind, peerId: string, peerName: string) => void;
  onAcceptInvite: (invite: BalaiGameInvite) => void;
  onDeclineInvite: (invite: BalaiGameInvite) => void;
  onSendChat: (text: string) => void;
  onTriggerThreat?: () => void;
  onClose: () => void;
}

function formatChatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function BalaiRtModal({
  balaiLabel,
  peers,
  chatMessages,
  selfClientId,
  incomingInvite,
  waitingInviteTo,
  onStartBot,
  onInvitePeer,
  onAcceptInvite,
  onDeclineInvite,
  onSendChat,
  onTriggerThreat,
  onClose,
}: BalaiRtModalProps) {
  const hasOtherUsers = peers.length > 0;
  const [section, setSection] = useState<'game' | 'chat'>('game');
  const [selectedGame, setSelectedGame] = useState<BalaiGameKind>('karambol');
  const [draft, setDraft] = useState('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (section === 'chat' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [section, chatMessages.length]);

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !hasOtherUsers) return;
    onSendChat(text);
    setDraft('');
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88%] w-full max-w-[380px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#171c22] text-[#f4f6f8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="font-display text-lg font-bold leading-tight">{balaiLabel}</h2>
            <p className="text-xs text-white/60">
              {hasOtherUsers
                ? `${peers.length} warga lain ada di ruang RT · Bisa ngobrol atau main`
                : 'Belum ada warga lain online · Mode main vs Bot'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Balai RT"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Main section tabs: Main Game vs Ngobrol Warga (only interactive if other users exist) */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-[#12161c] p-2">
          <button
            type="button"
            onClick={() => setSection('game')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
              section === 'game'
                ? 'bg-[#f59e0b] text-[#12161c]'
                : 'bg-white/5 text-white/70 hover:text-white'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span>Permainan</span>
          </button>
          <button
            type="button"
            disabled={!hasOtherUsers}
            onClick={() => hasOtherUsers && setSection('chat')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
              !hasOtherUsers
                ? 'cursor-not-allowed bg-white/5 text-white/30'
                : section === 'chat'
                  ? 'bg-[#25a366] text-white'
                  : 'bg-white/5 text-white/70 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Ngobrol ({peers.length})</span>
          </button>
        </div>

        {section === 'game' ? (
          <div className="space-y-3.5 overflow-y-auto p-4">
            {/* Incoming invite banner */}
            {incomingInvite && (
              <div className="rounded-xl border border-[#eab308]/50 bg-[#2b2410] p-3">
                <p className="text-xs font-bold text-[#fde047]">
                  Tantangan {incomingInvite.game === 'karambol' ? 'Karambol' : 'Catur'} dari{' '}
                  {incomingInvite.fromName}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onAcceptInvite(incomingInvite)}
                    className="flex-1 rounded-lg bg-[#eab308] px-3 py-2 text-xs font-bold text-[#12161c]"
                  >
                    Terima
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeclineInvite(incomingInvite)}
                    className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/80"
                  >
                    Tolak
                  </button>
                </div>
              </div>
            )}

            {/* Game switcher */}
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#0f1318] p-1">
              <button
                type="button"
                onClick={() => setSelectedGame('karambol')}
                className={`rounded-lg py-2.5 text-sm font-bold transition-colors ${
                  selectedGame === 'karambol'
                    ? 'bg-[#0f5132] text-white shadow'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Karambol
              </button>
              <button
                type="button"
                onClick={() => setSelectedGame('catur')}
                className={`rounded-lg py-2.5 text-sm font-bold transition-colors ${
                  selectedGame === 'catur'
                    ? 'bg-[#6b4423] text-white shadow'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Catur
              </button>
            </div>

            <p className="text-xs leading-relaxed text-white/70">
              {selectedGame === 'karambol'
                ? 'Tarik striker di garis bawah lalu lepas. Masukkan koin Anda ke lubang sudut; Ratu Merah bernilai +3.'
                : 'Aturan catur klasik lengkap dengan rokade, promosi menteri, skak, dan skakmat.'}
            </p>

            {/* Primary Play vs Bot button */}
            <button
              type="button"
              onClick={() => onStartBot(selectedGame)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f59e0b] px-4 py-3 text-sm font-bold text-[#12161c] active:scale-[0.98] transition-transform"
            >
              <Bot className="h-4 w-4" />
              <span>Main {selectedGame === 'karambol' ? 'Karambol' : 'Catur'} vs Bot</span>
            </button>

            {/* Online peers section */}
            <div className="border-t border-white/10 pt-3">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white/80">
                  <Users className="h-3.5 w-3.5 text-[#38bdf8]" />
                  <span>Warga Online di Sekitar</span>
                </div>
                {hasOtherUsers && (
                  <button
                    type="button"
                    onClick={() => setSection('chat')}
                    className="text-[11px] font-semibold text-[#4ade80] hover:underline"
                  >
                    Cuma Ngobrol →
                  </button>
                )}
              </div>
              {!hasOtherUsers ? (
                <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/55">
                  Tidak ada warga lain online saat ini. Di Balai RT kamu hanya bisa bermain melawan
                  bot sampai ada warga lain masuk.
                </p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {peers.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2"
                    >
                      <span className="truncate text-xs font-semibold text-white">{p.name}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSection('chat')}
                          className="rounded-md border border-[#4ade80]/40 bg-[#143322] px-2 py-1 text-[11px] font-semibold text-[#86efac]"
                        >
                          Ngobrol
                        </button>
                        <button
                          type="button"
                          onClick={() => onInvitePeer(selectedGame, p.id, p.name)}
                          className="rounded-md bg-[#38bdf8] px-2.5 py-1 text-[11px] font-bold text-[#0f172a]"
                        >
                          {waitingInviteTo === p.id ? 'Menunggu...' : 'Ajak Main'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {onTriggerThreat && (
              <button
                type="button"
                onClick={onTriggerThreat}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-400/35 bg-red-950/35 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/55"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Laporan Ronda: Cek Maling / Preman</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex min-h-[280px] flex-1 flex-col overflow-hidden">
            <div className="border-b border-white/10 bg-[#12261b] px-3 py-2 text-[11px] text-[#86efac]">
              Sedang nongkrong di {balaiLabel}: {peers.map((p) => p.name).join(', ')}
            </div>
            <div ref={chatScrollRef} className="flex-1 space-y-2 overflow-y-auto p-3">
              {chatMessages.length === 0 ? (
                <p className="py-8 text-center text-xs text-white/45">
                  Sapa warga lain dulu biar Balai RT makin guyub!
                </p>
              ) : (
                chatMessages.map((msg) => {
                  const mine = msg.senderId === selfClientId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      {!mine && (
                        <span className="mb-0.5 px-1 text-[10px] font-semibold text-[#7dd3fc]">
                          {msg.senderName}
                        </span>
                      )}
                      <div
                        className={`max-w-[82%] rounded-xl px-3 py-1.5 text-xs leading-snug ${
                          mine
                            ? 'bg-[#1f6f4a] text-white'
                            : 'border border-white/10 bg-white/10 text-white/95'
                        }`}
                      >
                        <p>{msg.text}</p>
                        <span className="mt-0.5 block text-right text-[9px] text-white/55">
                          {formatChatTime(msg.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <form
              onSubmit={handleSubmitChat}
              className="flex items-center gap-2 border-t border-white/10 bg-[#12161c] p-2.5"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={240}
                placeholder="Ketik obrolan santai..."
                className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white placeholder-white/40 focus:border-[#4ade80] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Kirim obrolan"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#25a366] text-white active:scale-95"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
