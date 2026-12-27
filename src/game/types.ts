export type RoleId =
  | 'pemuda'
  | 'bapak'
  | 'ibu'
  | 'mbak'
  | 'anak'
  | 'pak_rt'
  | 'hansip'
  | 'marbot'
  | 'kurir'
  | 'mahasiswa';

export type DayPhase = 'pagi' | 'siang' | 'sore' | 'malam';

export type JulidNpcId = 'bu_loloh' | 'bu_nora' | 'pak_jai' | 'pak_hasan';

export type AnyNpcId = JulidNpcId | 'mba_sri' | 'pak_rt';

export interface Vec2 {
  x: number;
  z: number;
}

export interface MapRoad {
  id: string;
  name: string;
  kind: string;
  width: number;
  points: Vec2[];
}

export interface CustomRoad {
  id: string;
  name: string;
  width: number;
  points: Array<{ lat: number; lon: number }>;
  createdAt: number;
}

export interface CustomBuilding {
  id: string;
  label: string;
  kind: BuildingKind;
  lat: number;
  lon: number;
  width: number;
  depth: number;
  height: number;
  rotDeg: number;
  imageUrl?: string;
  createdAt: number;
}

export type BuildingKind =
  | 'house'
  | 'poskamling'
  | 'warung'
  | 'musala'
  | 'balai_rt'
  | 'rumah_pemain'
  | 'ruko'
  | 'gapura'
  | 'minimarket'
  | 'billboard';

export interface BuildingOverride {
  buildingId: string;
  label: string;
  kind: BuildingKind;
  imageUrl?: string;
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected';

export interface BuildingProposal {
  id: string;
  buildingId: string;
  currentLabel?: string;
  currentKind?: BuildingKind;
  proposedLabel: string;
  proposedKind: BuildingKind;
  reason?: string;
  submittedBy: string;
  status: ProposalStatus;
  adminNote?: string;
  createdAt: number;
  reviewedAt?: number;
}

export interface AdminStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'unclaimed';
  authenticated: boolean;
}

export type LandmarkKind =
  | 'masjid'
  | 'kampus'
  | 'mall'
  | 'pasar'
  | 'sekolah'
  | 'dome'
  | 'ibadah';

export interface MapBuilding {
  id: string;
  name?: string;
  height: number;
  polygon: Vec2[];
  cx: number;
  cz: number;
  roofColor?: number;
  wallColor?: number;
  suggestedKind?: BuildingKind;
  landmarkType?: LandmarkKind;
}

export interface LandmarkAnchor {
  id:
    | 'rumah_pemain'
    | 'warung_sri'
    | 'poskamling'
    | 'musala'
    | 'balai_rt'
    | 'lapangan'
    | 'got_1'
    | 'got_2'
    | 'got_3'
    | 'ronda_1'
    | 'ronda_2'
    | 'ronda_3'
    | 'jemuran'
    | 'paket_cod'
    | 'bola_nyasar'
    | 'lampu_gang';
  label: string;
  x: number;
  z: number;
  rotY: number;
}

export interface MapDataset {
  source: 'custom_empty' | 'osm_live' | 'dinoyo_fallback';
  attribution: string;
  center: { lat: number; lon: number };
  radius: number;
  roads: MapRoad[];
  buildings: MapBuilding[];
  anchors: Record<LandmarkAnchor['id'], LandmarkAnchor>;
  fetchedAt?: number;
}

export interface RoleCostume {
  skin: number;
  shirt: number;
  lower: number;
  accent: number;
  hair: number;
  footwear: number;
  scale: number;
  isSarung?: boolean;
  isDaster?: boolean;
  hasPeci?: boolean;
  hasMustache?: boolean;
  hasCapBack?: boolean;
  hasToteBag?: boolean;
  hasBackpack?: boolean;
  hasHijab?: boolean;
  hasShoppingBag?: boolean;
  moveSpeed: number;
  sprintMultiplier: number;
}

export interface RoleProfile {
  id: RoleId;
  label: string;
  shortDesc: string;
  outfitNote: string;
  costume: RoleCostume;
  startWallet: number;
  waMissionId: string;
  roleMissionTitle: string;
  roleMissionHint: string;
  playable?: boolean;
  dayTitles: {
    high: string;
    mid: string;
    low: string;
    ghibah: string;
  };
}

export interface MetricDelta {
  guyub?: number;
  ghibah?: number;
  dompet?: number;
  kasRT01?: number;
  stamina?: number;
}

export type BuildStartChoice = 'explore' | 'road' | BuildingKind;

export interface PhoneReplyOption {
  id: string;
  label: string;
  playerText: string;
  botReply: string;
  delta?: MetricDelta;
  activateMissionId?: string;
  openBuildTarget?: BuildStartChoice;
}

export interface PhoneMessage {
  id: string;
  sender: string;
  senderRole: string;
  channel: 'pribadi' | 'grup_rt';
  text: string;
  timeText: string;
  unread: boolean;
  replies?: PhoneReplyOption[];
  repliedText?: string;
  followUpText?: string;
  missionId?: string;
}

export type DialogueTone = 'Sopan' | 'Satir' | 'Tanya' | 'Jajan' | 'Pamit';

export interface DialogueChoice {
  id: string;
  tone: DialogueTone;
  label: string;
  playerLine?: string;
  cost?: number;
  responseLine: string;
  npcMoodAfter: 'senang' | 'kaget' | 'nyinyir';
  delta: MetricDelta;
  setFlag?: string;
  nextNodeId?: string;
  openBuildTarget?: BuildStartChoice;
}

export interface DialogueNode {
  id: string;
  npcLine: string;
  choices: DialogueChoice[];
}

export interface DialogueTurn {
  speaker: 'npc' | 'player';
  text: string;
  tone?: DialogueTone;
}

export interface DialogueSession {
  npcId: AnyNpcId;
  npcName: string;
  npcRole: string;
  openingLine: string;
  accentColor: string;
  choices: DialogueChoice[];
  selectedChoice?: DialogueChoice;
  nodes: Record<string, DialogueNode>;
  currentNodeId: string;
  history: DialogueTurn[];
  finished: boolean;
  totalDelta: MetricDelta;
  julidTier?: JulidTier;
  julidTierLabel?: string;
}

export interface PeerPlayer {
  id: string;
  name: string;
  role: RoleId;
  x: number;
  z: number;
  yaw: number;
  moving?: boolean;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  room: string;
  senderId: string;
  senderName: string;
  senderRole: RoleId;
  text: string;
  createdAt: number;
}

export interface ActiveMission {
  id: string;
  title: string;
  hint: string;
  phase: DayPhase | 'any';
  targetAnchorId?: LandmarkAnchor['id'];
  targetNpcId?: AnyNpcId;
  progress: number;
  goal: number;
  completed: boolean;
  kind: 'got' | 'role_wa' | 'ronda' | 'julid' | 'warung' | 'build';
  reward: MetricDelta;
  buildTarget?: 'road' | 'poskamling' | 'warung' | 'musala' | 'balai_rt' | 'rumah_pemain' | 'gapura';
}

export interface InteractionPrompt {
  id: string;
  label: string;
  actionText: string;
  kind: 'npc' | 'got' | 'ronda' | 'warung' | 'role_pickup' | 'role_deliver' | 'kentongan' | 'balai_rt' | 'repair';
  targetId: string;
  x: number;
  z: number;
}

export type BalaiGameKind = 'karambol' | 'catur';

export interface BalaiGameInvite {
  inviteId: string;
  game: BalaiGameKind;
  fromId: string;
  fromName: string;
  toId: string;
  createdAt: number;
}

export interface BalaiGameMatch {
  matchId: string;
  game: BalaiGameKind;
  players: [
    { id: string; name: string },
    { id: string; name: string }
  ];
  startedAt: number;
}

export interface MiniGameState {
  kind: 'got' | 'gas_lpg' | 'kentongan' | 'jemuran' | 'paket' | 'lampu' | 'kecap' | 'bola' | 'repair';
  title: string;
  subtitle: string;
  actionLabel: string;
  progress: number;
  goal: number;
  targetAnchorId: LandmarkAnchor['id'];
  repairFacilityId?: DamageableFacilityId;
  sound: 'splash' | 'gas' | 'kentongan' | 'coin' | 'tap' | 'repair';
}

export type WeatherCondition = 'cerah' | 'mendung' | 'hujan' | 'deras';

export interface WeatherInfo {
  condition: WeatherCondition;
  label: string;
  tempC: number;
  humidity: number;
  cloudCover: number;
  rainMm: number;
  windKmh: number;
  weatherCode: number;
  updatedAt: number;
  live: boolean;
}

export type PrayerName = 'Subuh' | 'Dzuhur' | 'Ashar' | 'Maghrib' | 'Isya';

export type PrayerSchedule = Record<PrayerName, string>;

export type DamageableFacilityId =
  | 'poskamling'
  | 'musala'
  | 'warung_sri'
  | 'balai_rt'
  | 'lampu_gang'
  | 'got_1';

export interface FacilityDamage {
  id: DamageableFacilityId;
  label: string;
  cause: string;
  repairCost: number;
  damagedAt: number;
}

export interface ToastNotice {
  id: string;
  title: string;
  body: string;
  tone: 'wa' | 'info' | 'good' | 'warn';
}

export interface CitizenFlags {
  gotDone: boolean;
  roleWaTriggered: boolean;
  roleWaAccepted: boolean;
  hasKeyItem: boolean;
  keyItemName?: string;
  roleTaskDone: boolean;
  rondaDone: boolean;
  talkedTo: Partial<Record<AnyNpcId, boolean>>;
  eveningWarningSent: boolean;
  morningWaSent: boolean;
  afternoonGossipSent: boolean;
  nightWaSent: boolean;
}

export interface SavedProgress {
  playerName: string;
  role: RoleId;
  day: number;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  totalMissionsDone: number;
  totalJulidSurvived: number;
  duesPaidMonth?: number;
}

export interface HudSnapshot {
  screen: 'title' | 'playing' | 'summary';
  role: RoleId;
  day: number;
  minutes: number;
  phase: DayPhase;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  stamina: number;
  gotCleanPct: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  sprinting: boolean;
  mapSource: MapDataset['source'];
  attribution: string;
  unreadWa: number;
  activePrompt: InteractionPrompt | null;
  activeMission: ActiveMission | null;
  beaconTarget: { x: number; z: number; label: string } | null;
}

export interface DaySummaryData {
  day: number;
  role: RoleId;
  titleEarned: string;
  missionsCompleted: number;
  missionsTotal: number;
  julidTalked: number;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  gotCleanPct: number;
  note: string;
  rtDuesDeducted?: number;
}

export interface WorldFacilities {
  roadCount: number;
  buildingCount: number;
  hasHouse: boolean;
  hasPlayerHome: boolean;
  hasWarung: boolean;
  hasPoskamling: boolean;
  hasMusala: boolean;
  hasBalaiRt: boolean;
  hasGapura: boolean;
  hasMinimarket: boolean;
  hasBillboard: boolean;
  hasRuko: boolean;
}

export type FacilityKey = 'musala' | 'poskamling' | 'jalan' | 'penerangan' | 'gapura';

export type FacilityLevels = Record<FacilityKey, number>;

export type JulidTier = 'ramah' | 'nyinyir' | 'julid';

export function getJulidTier(ghibah: number): JulidTier {
  if (ghibah >= 65) return 'julid';
  if (ghibah >= 30) return 'nyinyir';
  return 'ramah';
}

export function getJulidTierLabel(ghibah: number): string {
  const tier = getJulidTier(ghibah);
  if (tier === 'julid') return 'Super Julid';
  if (tier === 'nyinyir') return 'Agak Nyinyir';
  return 'Ramah';
}

export function getGuyubTitle(guyub: number): string {
  if (guyub >= 90) return 'Favorit Se-RW 5';
  if (guyub >= 75) return 'Warga Teladan';
  if (guyub >= 50) return 'Warga Andalan';
  if (guyub >= 25) return 'Warga Santuy';
  return 'Warga Misterius';
}

export function getPhaseFromMinutes(minutes: number): DayPhase {
  if (minutes < 10 * 60) return 'pagi';
  if (minutes < 15 * 60) return 'siang';
  if (minutes < 18 * 60) return 'sore';
  return 'malam';
}

export function formatClock(minutes: number): string {
  const clamped = Math.max(0, Math.floor(minutes));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatRupiah(amount: number): string {
  if (Math.abs(amount) >= 1000) {
    const rb = amount / 1000;
    return `Rp ${Number.isInteger(rb) ? rb : rb.toFixed(1)}rb`;
  }
  return `Rp ${amount}`;
}
