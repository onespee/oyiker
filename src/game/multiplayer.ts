import {
  BalaiGameInvite,
  BalaiGameKind,
  BalaiGameMatch,
  ChatMessage,
  CustomBuilding,
  CustomRoad,
  FacilityLevels,
  PeerPlayer,
  RoleId,
} from './types';

export const DEFAULT_ROOM_CODE = 'DINOYO-RT01';
const ROOM_STORAGE_KEY = 'warga_dinoyo_room_code_v1';
const PLAYER_ID_STORAGE_KEY = 'warga_dinoyo_player_id_v1';

export function sanitizeRoomCode(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned.length >= 3 ? cleaned : DEFAULT_ROOM_CODE;
}

export function loadSavedRoomCode(): string {
  try {
    const raw = localStorage.getItem(ROOM_STORAGE_KEY);
    if (raw) return sanitizeRoomCode(raw);
  } catch {
    // ignore
  }
  return DEFAULT_ROOM_CODE;
}

export function saveRoomCode(code: string): string {
  const clean = sanitizeRoomCode(code);
  try {
    localStorage.setItem(ROOM_STORAGE_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

export function getOrCreatePlayerId(): string {
  try {
    const existing = localStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,40}$/.test(existing)) return existing;
    const generated = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(PLAYER_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export interface JoinPayload {
  room: string;
  clientId: string;
  name: string;
  role: RoleId;
  x: number;
  z: number;
  yaw: number;
}

export type MultiplayerServerEvent =
  | {
      type: 'init';
      room: string;
      clientId: string;
      peers: PeerPlayer[];
      roads: CustomRoad[];
      buildings: CustomBuilding[];
      facilityLevels?: FacilityLevels;
      center: { lat: number; lon: number };
      chat: ChatMessage[];
    }
  | { type: 'peer:joined'; room: string; peer: PeerPlayer }
  | { type: 'peer:moved'; room: string; peer: PeerPlayer }
  | { type: 'peer:left'; room: string; clientId: string }
  | { type: 'road:created'; room: string; road: CustomRoad }
  | { type: 'road:deleted'; room: string; id: string }
  | { type: 'building:created'; room: string; building: CustomBuilding }
  | { type: 'building:updated'; room: string; building: CustomBuilding }
  | { type: 'building:deleted'; room: string; id: string }
  | { type: 'facilities:updated'; room: string; facilityLevels: FacilityLevels }
  | { type: 'world:center'; room: string; center: { lat: number; lon: number } }
  | { type: 'world:reset'; room: string }
  | { type: 'chat:new'; room: string; message: ChatMessage }
  | { type: 'game:invited'; room: string; invite: BalaiGameInvite }
  | { type: 'game:declined'; room: string; inviteId: string; byName: string }
  | { type: 'game:started'; room: string; match: BalaiGameMatch }
  | {
      type: 'game:action';
      room: string;
      matchId: string;
      fromId: string;
      action: Record<string, unknown>;
    }
  | { type: 'game:ended'; room: string; matchId: string; reason: string; byName?: string };

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private disposed = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private pendingJoin: JoinPayload | null = null;
  private lastMoveSent = 0;
  private onEvent: (event: MultiplayerServerEvent) => void;
  private onStatusChange: (connected: boolean) => void;

  constructor(
    onEvent: (event: MultiplayerServerEvent) => void,
    onStatusChange: (connected: boolean) => void
  ) {
    this.onEvent = onEvent;
    this.onStatusChange = onStatusChange;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private connect() {
    if (this.disposed) return;
    this.cleanupSocket();

    let socket: WebSocket;
    try {
      socket = new WebSocket(this.getWsUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.addEventListener('open', () => {
      if (this.disposed || this.ws !== socket) return;
      this.reconnectAttempt = 0;
      this.onStatusChange(true);
      if (this.pendingJoin) {
        this.sendRaw({ type: 'join', ...this.pendingJoin });
      }
    });

    socket.addEventListener('message', (ev) => {
      if (this.disposed || this.ws !== socket) return;
      try {
        const parsed = JSON.parse(String(ev.data)) as MultiplayerServerEvent;
        if (parsed && typeof parsed.type === 'string') {
          this.onEvent(parsed);
        }
      } catch {
        // ignore malformed packets
      }
    });

    socket.addEventListener('close', () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.onStatusChange(false);
      this.scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      // close event handles reconnect
    });
  }

  private scheduleReconnect() {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delay = Math.min(8000, 1000 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private sendRaw(payload: unknown): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  public joinRoom(payload: JoinPayload) {
    this.pendingJoin = {
      ...payload,
      room: sanitizeRoomCode(payload.room),
      name: payload.name.trim().slice(0, 24) || 'Warga Dinoyo',
    };
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw({ type: 'join', ...this.pendingJoin });
    } else {
      this.connect();
    }
  }

  public sendMove(payload: {
    x: number;
    z: number;
    yaw: number;
    moving: boolean;
    role: RoleId;
    name: string;
  }) {
    if (this.pendingJoin) {
      this.pendingJoin = {
        ...this.pendingJoin,
        x: payload.x,
        z: payload.z,
        yaw: payload.yaw,
        role: payload.role,
        name: payload.name.trim().slice(0, 24) || 'Warga Dinoyo',
      };
    }
    const now = performance.now();
    if (now - this.lastMoveSent < 90) return;
    this.lastMoveSent = now;
    this.sendRaw({
      type: 'move',
      x: Math.round(payload.x * 100) / 100,
      z: Math.round(payload.z * 100) / 100,
      yaw: Math.round(payload.yaw * 1000) / 1000,
      moving: payload.moving,
      role: payload.role,
      name: payload.name.trim().slice(0, 24) || 'Warga Dinoyo',
    });
  }

  public sendChat(text: string): boolean {
    const clean = text.trim().slice(0, 180);
    if (!clean) return false;
    return this.sendRaw({ type: 'chat', text: clean });
  }

  public sendGameInvite(game: BalaiGameKind, toId: string): boolean {
    return this.sendRaw({ type: 'game:invite', game, toId });
  }

  public sendGameAccept(inviteId: string): boolean {
    return this.sendRaw({ type: 'game:accept', inviteId });
  }

  public sendGameDecline(inviteId: string): boolean {
    return this.sendRaw({ type: 'game:decline', inviteId });
  }

  public sendGameAction(matchId: string, action: Record<string, unknown>): boolean {
    return this.sendRaw({ type: 'game:action', matchId, action });
  }

  public sendGameLeave(matchId: string): boolean {
    return this.sendRaw({ type: 'game:leave', matchId });
  }

  private cleanupSocket() {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  public dispose() {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocket();
  }
}
