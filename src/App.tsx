/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Smartphone,
  ZoomIn,
  ZoomOut,
  Eye,
  Building2,
} from 'lucide-react';
import {
  ActiveMission,
  AdminStatus,
  AnyNpcId,
  BalaiGameInvite,
  BalaiGameKind,
  BuildingKind,
  BuildingOverride,
  BuildingProposal,
  BuildStartChoice,
  ChatMessage,
  CitizenFlags,
  CustomBuilding,
  CustomRoad,
  DamageableFacilityId,
  DaySummaryData,
  DialogueChoice,
  DialogueSession,
  FacilityDamage,
  FacilityKey,
  FacilityLevels,
  InteractionPrompt,
  LandmarkAnchor,
  MapBuilding,
  MapDataset,
  MetricDelta,
  MiniGameState,
  PeerPlayer,
  PhoneMessage,
  PhoneReplyOption,
  PrayerName,
  PrayerSchedule,
  RoleId,
  SavedProgress,
  ToastNotice,
  WeatherInfo,
  formatClock,
  formatRupiah,
  getGuyubTitle,
  getJulidTierLabel,
  getPhaseFromMinutes,
} from './game/types';
import {
  FALLBACK_PRAYER_SCHEDULE,
  FALLBACK_WEATHER,
  PRAYER_ORDER,
  fetchDinoyoPrayerSchedule,
  fetchDinoyoWeather,
  getDinoyoNow,
  getMatchingAdzan,
  getNextAdzan,
} from './game/dinoyoEnv';
import {
  applyOverridesToAnchors,
  claimAdminPassword,
  createCustomBuilding,
  createCustomRoad,
  createEmptyMapDataset,
  deleteCustomBuilding,
  deleteCustomRoad,
  deriveOverridesFromCustomBuildings,
  fetchAdminStatus,
  fetchBuildingProposals,
  fetchCustomBuildings,
  fetchCustomRoads,
  fetchFacilityLevels,
  loadBuildingOverrides,
  loadLocalCustomBuildings,
  loadLocalCustomRoads,
  loadLocalFacilityLevels,
  loadLocalOverrides,
  loadRealRoadsBase,
  loginAdmin,
  logoutAdmin,
  mergeCustomBuildingsIntoMap,
  mergeCustomRoadsIntoMap,
  resetBuildingOverrideAdmin,
  resetCustomWorld,
  reviewBuildingProposal,
  saveBuildingOverrideDirect,
  saveFacilityLevels,
  saveLocalCustomBuildings,
  saveLocalCustomRoads,
  saveLocalFacilityLevels,
  submitBuildingProposal,
  updateCustomBuilding,
  updateRoomCenter,
} from './game/dinoyoMap';
import {
  BUILDING_REWARDS,
  DEFAULT_FACILITY_LEVELS,
  FACILITY_UPGRADES,
  ROAD_BUILD_REWARD,
  calculateMonthlyRtDues,
  computeWorldFacilities,
  createDailyMissions,
  getActiveMissionHint,
  getBuildCommissionWa,
  getBuildOrders,
  getDayInMonth,
  getMonthFromDay,
  getPakRtGuidanceWa,
  getPhaseLabel,
  getRoleWaMessage,
  ROLES_BY_ID,
} from './game/roles';
import {
  buildDialogueForNpc,
  createAfternoonGossipWa,
  createInitialGroupWa,
  createNightRondaWa,
} from './game/dialogues';
import { KampungEngine, ThreatEventPayload, TrafficEventPayload } from './game/KampungEngine';
import { audio } from './game/audio';
import {
  MultiplayerClient,
  MultiplayerServerEvent,
  getOrCreatePlayerId,
  loadSavedRoomCode,
  sanitizeRoomCode,
  saveRoomCode,
} from './game/multiplayer';
import { RadarMiniMap } from './components/RadarMiniMap';
import { TouchControls } from './components/TouchControls';
import { PhoneDrawer } from './components/PhoneDrawer';
import { DialoguePanel } from './components/DialoguePanel';
import { MiniGameBar } from './components/MiniGameBar';
import { TitleScreen } from './components/TitleScreen';
import { DaySummaryModal } from './components/DaySummaryModal';
import { FullMapModal } from './components/FullMapModal';
import { AdminBuildingModal } from './components/AdminBuildingModal';
import { AdminReviewModal } from './components/AdminReviewModal';
import { BalaiRtModal } from './components/BalaiRtModal';
import { KarambolGame } from './components/KarambolGame';
import { CaturGame } from './components/CaturGame';

const SAVE_KEY = 'warga_dinoyo_save_v1';
const CENTER_STORAGE_KEY = 'warga_dinoyo_center_v2';
const DAMAGE_STORAGE_KEY = 'warga_dinoyo_damage_v1';

function loadSavedDamages(): FacilityDamage[] {
  try {
    const raw = localStorage.getItem(DAMAGE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function loadSavedCenter(): { lat: number; lon: number } | undefined {
  try {
    const raw = localStorage.getItem(CENTER_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { lat?: number; lon?: number };
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number' &&
      parsed.lat > -8.1 &&
      parsed.lat < -7.8 &&
      parsed.lon > 112.45 &&
      parsed.lon < 112.75
    ) {
      return { lat: parsed.lat, lon: parsed.lon };
    }
  } catch {
    // ignore
  }
  return undefined;
}

function loadSave(): SavedProgress | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedProgress;
    if (parsed && typeof parsed.day === 'number' && parsed.role in ROLES_BY_ID) {
      if (parsed.role === 'pak_rt') {
        return { ...parsed, role: 'bapak' };
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeSave(data: SavedProgress) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function initialFlags(): CitizenFlags {
  return {
    gotDone: false,
    roleWaTriggered: false,
    roleWaAccepted: false,
    hasKeyItem: false,
    roleTaskDone: false,
    rondaDone: false,
    talkedTo: {},
    eveningWarningSent: false,
    morningWaSent: false,
    afternoonGossipSent: false,
    nightWaSent: false,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KampungEngine | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const tapStartRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  const [saved, setSaved] = useState<SavedProgress | null>(() => loadSave());
  const [roomCode, setRoomCode] = useState<string>(() => loadSavedRoomCode());
  const [peers, setPeers] = useState<PeerPlayer[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [mpConnected, setMpConnected] = useState(false);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const clientIdRef = useRef<string>(getOrCreatePlayerId());
  const roomCodeRef = useRef<string>(roomCode);
  const rawMapDataRef = useRef<MapDataset>(createEmptyMapDataset(loadSavedCenter()));
  const customRoadsRef = useRef<CustomRoad[]>([]);
  const customBuildingsRef = useRef<CustomBuilding[]>([]);
  const overridesRef = useRef<Record<string, BuildingOverride>>({});

  const [overrides, setOverrides] = useState<Record<string, BuildingOverride>>(() =>
    loadLocalOverrides()
  );
  const [customRoads, setCustomRoads] = useState<CustomRoad[]>(() =>
    loadLocalCustomRoads(loadSavedRoomCode())
  );
  const [customBuildings, setCustomBuildings] = useState<CustomBuilding[]>(() =>
    loadLocalCustomBuildings(loadSavedRoomCode())
  );
  const [facilityLevels, setFacilityLevels] = useState<FacilityLevels>(() =>
    loadLocalFacilityLevels(loadSavedRoomCode())
  );
  const [rawMapData, setRawMapData] = useState<MapDataset>(() =>
    createEmptyMapDataset(loadSavedCenter())
  );
  const effectiveOverrides = useMemo(
    () => ({ ...overrides, ...deriveOverridesFromCustomBuildings(customBuildings) }),
    [overrides, customBuildings]
  );
  const mapData = useMemo(
    () =>
      mergeCustomBuildingsIntoMap(
        mergeCustomRoadsIntoMap(rawMapData, customRoads),
        customBuildings
      ),
    [rawMapData, customRoads, customBuildings]
  );
  const worldFacilities = useMemo(
    () => computeWorldFacilities(customRoads, customBuildings),
    [customRoads, customBuildings]
  );
  const [contextLost, setContextLost] = useState(false);

  const [screen, setScreen] = useState<'title' | 'playing' | 'summary'>('title');
  const [role, setRole] = useState<RoleId>('bapak');
  const [playerName, setPlayerName] = useState<string>(() => loadSave()?.playerName ?? '');
  const [day, setDay] = useState(1);
  const [minutes, setMinutes] = useState(() => getDinoyoNow().minutes);
  const [weather, setWeather] = useState<WeatherInfo>(FALLBACK_WEATHER);
  const [prayerSchedule, setPrayerSchedule] = useState<PrayerSchedule>(FALLBACK_PRAYER_SCHEDULE);
  const [adzanBanner, setAdzanBanner] = useState<{ name: PrayerName; timeStr: string } | null>(null);
  const [damagedFacilities, setDamagedFacilities] = useState<FacilityDamage[]>(() => loadSavedDamages());
  const [guyub, setGuyub] = useState(55);
  const [ghibah, setGhibah] = useState(15);
  const [dompet, setDompet] = useState(ROLES_BY_ID.bapak.startWallet);
  const [kasRT01, setKasRT01] = useState(85000);
  const [stamina, setStamina] = useState(100);
  const [muted, setMuted] = useState(false);

  const [gotCleaned, setGotCleaned] = useState<boolean[]>([false, false, false]);
  const [rondaVisited, setRondaVisited] = useState<boolean[]>([false, false]);
  const [jemuranDone, setJemuranDone] = useState(false);
  const [paketTaken, setPaketTaken] = useState(false);
  const [lampuDone, setLampuDone] = useState(false);
  const [flags, setFlags] = useState<CitizenFlags>(initialFlags);

  const [missions, setMissions] = useState<ActiveMission[]>(() =>
    createDailyMissions('bapak', computeWorldFacilities(loadLocalCustomRoads(loadSavedRoomCode()), loadLocalCustomBuildings(loadSavedRoomCode())))
  );
  const [messages, setMessages] = useState<PhoneMessage[]>(() => createInitialGroupWa('07:05'));
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [startBuildChoice, setStartBuildChoice] = useState<BuildStartChoice>('rumah_pemain');
  const [mapInitialTarget, setMapInitialTarget] = useState<BuildStartChoice | null>(null);
  const [duesPaidMonth, setDuesPaidMonth] = useState<number>(() => loadSave()?.duesPaidMonth ?? 0);
  const [proposeMode, setProposeMode] = useState(false);
  const [alleyCamMode, setAlleyCamMode] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState<MapBuilding | null>(null);
  const [proposals, setProposals] = useState<BuildingProposal[]>([]);
  const [submittingProposal, setSubmittingProposal] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    configured: false,
    source: 'unclaimed',
    authenticated: false,
  });
  const [loadingOsm, setLoadingOsm] = useState(false);
  const [phoneAlertPulse, setPhoneAlertPulse] = useState(false);
  const [dialogue, setDialogue] = useState<DialogueSession | null>(null);
  const [miniGame, setMiniGame] = useState<MiniGameState | null>(null);
  const [balaiOpen, setBalaiOpen] = useState(false);
  const [incomingGameInvite, setIncomingGameInvite] = useState<BalaiGameInvite | null>(null);
  const [waitingInviteTo, setWaitingInviteTo] = useState<string | null>(null);
  const [activeBoardGame, setActiveBoardGame] = useState<{
    game: BalaiGameKind;
    mode: 'bot' | 'multiplayer';
    matchId?: string;
    mySeat: 0 | 1;
    opponentName: string;
  } | null>(null);
  const [incomingBoardAction, setIncomingBoardAction] = useState<{
    seq: number;
    action: Record<string, unknown>;
  } | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [summaryData, setSummaryData] = useState<DaySummaryData | null>(null);

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.status === 'pending'),
    [proposals]
  );
  const pendingCount = pendingProposals.length;
  const pendingBuildingIds = useMemo(
    () => new Set(pendingProposals.map((p) => p.buildingId)),
    [pendingProposals]
  );

  const [activePrompt, setActivePrompt] = useState<InteractionPrompt | null>(null);
  const [telemetry, setTelemetry] = useState({ x: 0, z: 4.5, yaw: Math.PI, sprinting: false });
  const prevPosRef = useRef({ x: 0, z: 4.5 });

  // Keep refs mirrored for WebSocket event handlers
  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);
  useEffect(() => {
    rawMapDataRef.current = rawMapData;
  }, [rawMapData]);
  useEffect(() => {
    customRoadsRef.current = customRoads;
  }, [customRoads]);
  useEffect(() => {
    customBuildingsRef.current = customBuildings;
  }, [customBuildings]);
  useEffect(() => {
    overridesRef.current = overrides;
  }, [overrides]);

  const toastTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const boardSeqRef = useRef(0);
  const onThreatEventRef = useRef<(ev: ThreatEventPayload) => void>(() => {});
  const onTrafficEventRef = useRef<(ev: TrafficEventPayload) => void>(() => {});
  const sentAdzanKeysRef = useRef<Set<string>>(new Set());
  const adzanBannerTimerRef = useRef<number | null>(null);
  const totalStatsRef = useRef({ missions: 0, julid: 0 });
  const sentWaKeysRef = useRef<Set<string>>(new Set());
  const prevFacilitiesRef = useRef(worldFacilities);

  const phase = getPhaseFromMinutes(minutes);
  const gotCleanPct = Math.round((gotCleaned.filter(Boolean).length / 3) * 100);
  const unreadWa = useMemo(() => messages.filter((m) => m.unread).length, [messages]);
  const activeMission = useMemo(() => getActiveMissionHint(missions, phase), [missions, phase]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ ...notice, id: `${Date.now()}_${Math.random()}` });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const applyDelta = useCallback((delta?: MetricDelta) => {
    if (!delta) return;
    if (delta.guyub) setGuyub((v) => clamp(v + delta.guyub!, 0, 100));
    if (delta.ghibah) setGhibah((v) => clamp(v + delta.ghibah!, 0, 100));
    if (delta.dompet) setDompet((v) => Math.max(0, v + delta.dompet!));
    if (delta.kasRT01) setKasRT01((v) => Math.max(0, v + delta.kasRT01!));
    if (delta.stamina) setStamina((v) => clamp(v + delta.stamina!, 0, 100));
  }, []);

  const beaconTarget = useMemo(() => {
    if (screen !== 'playing') return null;
    const A = mapData.anchors;

    // Highest priority: holding LPG / Paket COD / Kecap -> guide straight HOME (only if home exists)
    if (
      flags.hasKeyItem &&
      worldFacilities.hasPlayerHome &&
      (role === 'bapak' || role === 'mbak' || role === 'anak')
    ) {
      return {
        x: A.rumah_pemain.x,
        z: A.rumah_pemain.z + 2.5,
        label:
          role === 'bapak'
            ? 'Pulang ke Rumah Anda (Pasang Gas LPG)'
            : role === 'mbak'
              ? 'Pulang ke Rumah Anda (Taruh Paket)'
              : 'Pulang ke Rumah Anda (Kasih Ibu)',
      };
    }

    // Next priority: user accepted their role WA mission (only if facility exists)
    if (flags.roleWaAccepted && !flags.roleTaskDone) {
      if (role === 'bapak' && worldFacilities.hasWarung) {
        return { x: A.warung_sri.x + 2.2, z: A.warung_sri.z, label: 'Ke Warung Mba Sri (Beli Gas LPG)' };
      }
      if (role === 'anak' && worldFacilities.hasWarung) {
        return { x: A.warung_sri.x + 2.2, z: A.warung_sri.z, label: 'Ke Warung Mba Sri (Beli Kecap)' };
      }
      if (role === 'ibu' && worldFacilities.hasPlayerHome) {
        return { x: A.jemuran.x, z: A.jemuran.z, label: 'Pulang ke Jemuran Teras' };
      }
      if (role === 'mbak' && worldFacilities.hasPlayerHome) {
        return { x: A.paket_cod.x, z: A.paket_cod.z, label: 'Ambil Paket di Pagar Bu Nora' };
      }
      if (role === 'pemuda' && worldFacilities.roadCount > 0) {
        return { x: A.lampu_gang.x, z: A.lampu_gang.z, label: 'Cek Tiang Lampu Gang' };
      }
    }

    if (activeMission?.kind === 'build') {
      return null;
    }

    if (activeMission?.targetAnchorId) {
      let tid: LandmarkAnchor['id'] = activeMission.targetAnchorId;
      let prefix = '';
      if (activeMission.kind === 'got') {
        if (worldFacilities.roadCount === 0) return null;
        const idx = gotCleaned.findIndex((c) => !c);
        tid = (['got_1', 'got_2', 'got_3'] as LandmarkAnchor['id'][])[idx >= 0 ? idx : 0];
        prefix = 'Kerja Bakti: ';
      } else if (activeMission.kind === 'ronda') {
        if (!worldFacilities.hasPoskamling) return null;
        tid = 'poskamling';
        prefix = 'Ronda & Kentongan di ';
      } else if (tid === 'warung_sri' && !worldFacilities.hasWarung) {
        return null;
      } else if ((tid === 'rumah_pemain' || tid === 'jemuran') && !worldFacilities.hasPlayerHome) {
        return null;
      } else if (tid === 'poskamling' && !worldFacilities.hasPoskamling) {
        return null;
      } else if (tid === 'musala' && !worldFacilities.hasMusala) {
        return null;
      }
      const a = A[tid];
      return { x: a.x, z: a.z, label: `${prefix}${a.label}` };
    }

    if (activeMission?.targetNpcId === 'bu_loloh') {
      return { x: 6.8, z: -1.8, label: 'Temui Bu Loloh' };
    }
    return null;
  }, [
    screen,
    mapData,
    worldFacilities,
    flags.hasKeyItem,
    flags.roleWaAccepted,
    flags.roleTaskDone,
    role,
    activeMission,
    gotCleaned,
  ]);

  const distanceMeters = useMemo(() => {
    if (!beaconTarget) return null;
    return Math.max(0, Math.round(Math.hypot(beaconTarget.x - telemetry.x, beaconTarget.z - telemetry.z)));
  }, [beaconTarget, telemetry.x, telemetry.z]);

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new KampungEngine(
      mountRef.current,
      mapData,
      {
        screen,
        role,
        minutes,
        kasRT01,
        gotCleaned,
        rondaVisited,
        jemuranDone,
        paketTaken,
        bolaDone: false,
        lampuDone,
        hasKeyItem: flags.hasKeyItem,
        phoneOpen,
        phoneAlertPulse,
        dialogueNpcId: dialogue?.npcId ?? null,
        beaconTarget,
        needRolePickup: !flags.roleTaskDone,
        weatherCondition: weather.condition,
        damagedFacilities,
      },
      {
        onPromptChange: setActivePrompt,
        onTelemetry: setTelemetry,
        onContextLost: setContextLost,
        onThreatEvent: (ev) => onThreatEventRef.current(ev),
        onTrafficEvent: (ev) => onTrafficEventRef.current(ev),
      }
    );
    engineRef.current = engine;

    // Load real-world road network (keeping buildings empty) + room-scoped custom roads & buildings
    const initialRoom = sanitizeRoomCode(roomCodeRef.current);
    Promise.all([
      loadRealRoadsBase(rawMapDataRef.current.center),
      loadBuildingOverrides(),
      fetchCustomRoads(initialRoom),
      fetchCustomBuildings(initialRoom),
      fetchFacilityLevels(initialRoom),
      fetchBuildingProposals(),
      fetchAdminStatus(null),
    ]).then(
      ([
        realRoadsBase,
        loadedOverrides,
        loadedCustomRoads,
        loadedCustomBuildings,
        loadedFacilityLevels,
        loadedProposals,
        loadedAdminStatus,
      ]) => {
        rawMapDataRef.current = realRoadsBase;
        setRawMapData(realRoadsBase);
        setOverrides(loadedOverrides);
        setCustomRoads(loadedCustomRoads);
        setCustomBuildings(loadedCustomBuildings);
        setFacilityLevels(loadedFacilityLevels);
        setProposals(loadedProposals);
        setAdminStatus(loadedAdminStatus);
        overridesRef.current = loadedOverrides;
        customRoadsRef.current = loadedCustomRoads;
        customBuildingsRef.current = loadedCustomBuildings;
        const derivedOv = {
          ...loadedOverrides,
          ...deriveOverridesFromCustomBuildings(loadedCustomBuildings),
        };
        const merged = mergeCustomBuildingsIntoMap(
          mergeCustomRoadsIntoMap(realRoadsBase, loadedCustomRoads),
          loadedCustomBuildings
        );
        engine.updateFacilityLevels(loadedFacilityLevels);
        engine.updateMap(merged, derivedOv);
      }
    );

    const applyWorld = (
      nextBase: MapDataset,
      nextRoads: CustomRoad[],
      nextBuildings: CustomBuilding[],
      nextOverrides: Record<string, BuildingOverride>
    ) => {
      const mergedOv = {
        ...nextOverrides,
        ...deriveOverridesFromCustomBuildings(nextBuildings),
      };
      const merged = mergeCustomBuildingsIntoMap(
        mergeCustomRoadsIntoMap(nextBase, nextRoads),
        nextBuildings
      );
      engine.updateMap(merged, mergedOv);
    };

    const mp = new MultiplayerClient(
      (ev: MultiplayerServerEvent) => {
        switch (ev.type) {
          case 'init': {
            setPeers(ev.peers);
            setChatMessages(ev.chat);
            const cur = rawMapDataRef.current;
            const sameCenter =
              Math.abs(cur.center.lat - ev.center.lat) < 0.0001 &&
              Math.abs(cur.center.lon - ev.center.lon) < 0.0001;
            const nextBase = sameCenter && cur.roads.length > 0
              ? { ...cur, center: { ...ev.center } }
              : createEmptyMapDataset(ev.center);
            rawMapDataRef.current = nextBase;
            customRoadsRef.current = ev.roads;
            customBuildingsRef.current = ev.buildings;
            setRawMapData(nextBase);
            setCustomRoads(ev.roads);
            setCustomBuildings(ev.buildings);
            saveLocalCustomRoads(ev.roads, ev.room);
            saveLocalCustomBuildings(ev.buildings, ev.room);
            if (ev.facilityLevels) {
              setFacilityLevels(ev.facilityLevels);
              saveLocalFacilityLevels(ev.facilityLevels, ev.room);
              engine.updateFacilityLevels(ev.facilityLevels);
            }
            applyWorld(nextBase, ev.roads, ev.buildings, overridesRef.current);
            if (!sameCenter || nextBase.roads.length === 0) {
              loadRealRoadsBase(ev.center).then((roadBase) => {
                if (
                  Math.abs(rawMapDataRef.current.center.lat - ev.center.lat) < 0.0001 &&
                  Math.abs(rawMapDataRef.current.center.lon - ev.center.lon) < 0.0001
                ) {
                  rawMapDataRef.current = roadBase;
                  setRawMapData(roadBase);
                  applyWorld(
                    roadBase,
                    customRoadsRef.current,
                    customBuildingsRef.current,
                    overridesRef.current
                  );
                }
              });
            }
            break;
          }
          case 'peer:joined': {
            setPeers((prev) => {
              const filtered = prev.filter((p) => p.id !== ev.peer.id);
              return [...filtered, ev.peer];
            });
            break;
          }
          case 'peer:moved': {
            setPeers((prev) => {
              const idx = prev.findIndex((p) => p.id === ev.peer.id);
              if (idx === -1) return [...prev, ev.peer];
              const next = [...prev];
              next[idx] = ev.peer;
              return next;
            });
            break;
          }
          case 'peer:left': {
            setPeers((prev) => prev.filter((p) => p.id !== ev.clientId));
            break;
          }
          case 'road:created': {
            setCustomRoads((prev) => {
              if (prev.some((r) => r.id === ev.road.id)) return prev;
              const next = [ev.road, ...prev];
              customRoadsRef.current = next;
              saveLocalCustomRoads(next, ev.room);
              applyWorld(rawMapDataRef.current, next, customBuildingsRef.current, overridesRef.current);
              return next;
            });
            break;
          }
          case 'road:deleted': {
            setCustomRoads((prev) => {
              const next = prev.filter((r) => r.id !== ev.id);
              customRoadsRef.current = next;
              saveLocalCustomRoads(next, ev.room);
              applyWorld(rawMapDataRef.current, next, customBuildingsRef.current, overridesRef.current);
              return next;
            });
            break;
          }
          case 'building:created': {
            setCustomBuildings((prev) => {
              if (prev.some((b) => b.id === ev.building.id)) return prev;
              const next = [ev.building, ...prev];
              customBuildingsRef.current = next;
              saveLocalCustomBuildings(next, ev.room);
              applyWorld(rawMapDataRef.current, customRoadsRef.current, next, overridesRef.current);
              return next;
            });
            break;
          }
          case 'building:updated': {
            setCustomBuildings((prev) => {
              const idx = prev.findIndex((b) => b.id === ev.building.id);
              const next =
                idx === -1
                  ? [ev.building, ...prev]
                  : prev.map((b) => (b.id === ev.building.id ? ev.building : b));
              customBuildingsRef.current = next;
              saveLocalCustomBuildings(next, ev.room);
              applyWorld(rawMapDataRef.current, customRoadsRef.current, next, overridesRef.current);
              return next;
            });
            break;
          }
          case 'building:deleted': {
            setCustomBuildings((prev) => {
              const next = prev.filter((b) => b.id !== ev.id);
              customBuildingsRef.current = next;
              saveLocalCustomBuildings(next, ev.room);
              applyWorld(rawMapDataRef.current, customRoadsRef.current, next, overridesRef.current);
              return next;
            });
            break;
          }
          case 'world:center': {
            const nextBase = createEmptyMapDataset(ev.center);
            rawMapDataRef.current = nextBase;
            setRawMapData(nextBase);
            applyWorld(nextBase, customRoadsRef.current, customBuildingsRef.current, overridesRef.current);
            loadRealRoadsBase(ev.center).then((roadBase) => {
              if (
                Math.abs(rawMapDataRef.current.center.lat - ev.center.lat) < 0.0001 &&
                Math.abs(rawMapDataRef.current.center.lon - ev.center.lon) < 0.0001
              ) {
                rawMapDataRef.current = roadBase;
                setRawMapData(roadBase);
                applyWorld(
                  roadBase,
                  customRoadsRef.current,
                  customBuildingsRef.current,
                  overridesRef.current
                );
              }
            });
            break;
          }
          case 'world:reset': {
            customRoadsRef.current = [];
            customBuildingsRef.current = [];
            setCustomRoads([]);
            setCustomBuildings([]);
            saveLocalCustomRoads([], ev.room);
            saveLocalCustomBuildings([], ev.room);
            applyWorld(rawMapDataRef.current, [], [], overridesRef.current);
            break;
          }
          case 'facilities:updated': {
            setFacilityLevels(ev.facilityLevels);
            saveLocalFacilityLevels(ev.facilityLevels, ev.room);
            engine.updateFacilityLevels(ev.facilityLevels);
            break;
          }
          case 'chat:new': {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === ev.message.id)) return prev;
              const next = [...prev, ev.message];
              return next.length > 50 ? next.slice(next.length - 50) : next;
            });
            break;
          }
          case 'game:invited': {
            setIncomingGameInvite(ev.invite);
            audio.playWaNotification();
            showToast({
              title: `Tantangan ${ev.invite.game === 'karambol' ? 'Karambol' : 'Catur'}!`,
              body: `${ev.invite.fromName} mengajak bermain di Balai RT.`,
              tone: 'wa',
            });
            break;
          }
          case 'game:declined': {
            setWaitingInviteTo(null);
            showToast({
              title: 'Undangan ditolak',
              body: `${ev.byName} belum bisa main saat ini.`,
              tone: 'warn',
            });
            break;
          }
          case 'game:started': {
            setIncomingGameInvite(null);
            setWaitingInviteTo(null);
            setBalaiOpen(false);
            const mySeat: 0 | 1 = ev.match.players[0].id === clientIdRef.current ? 0 : 1;
            const opp = ev.match.players[mySeat === 0 ? 1 : 0];
            setIncomingBoardAction(null);
            setActiveBoardGame({
              game: ev.match.game,
              mode: 'multiplayer',
              matchId: ev.match.matchId,
              mySeat,
              opponentName: opp?.name || 'Warga',
            });
            audio.playCoin();
            break;
          }
          case 'game:action': {
            boardSeqRef.current += 1;
            setIncomingBoardAction({ seq: boardSeqRef.current, action: ev.action });
            break;
          }
          case 'game:ended': {
            showToast({
              title: 'Permainan selesai',
              body: `${ev.byName || 'Lawan'} keluar dari meja.`,
              tone: 'info',
            });
            setActiveBoardGame(null);
            setIncomingBoardAction(null);
            break;
          }
        }
      },
      setMpConnected
    );
    mpRef.current = mp;
    mp.joinRoom({
      room: initialRoom,
      clientId: clientIdRef.current,
      name: playerName.trim() || ROLES_BY_ID[role].label,
      role,
      x: 0,
      z: 4.5,
      yaw: Math.PI,
    });

    return () => {
      mp.dispose();
      mpRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live remote player positions into Three.js engine
  useEffect(() => {
    engineRef.current?.syncRemotePlayers(peers);
  }, [peers]);

  // Broadcast local player movement (throttled inside MultiplayerClient)
  useEffect(() => {
    if (screen !== 'playing') return;
    const dx = telemetry.x - prevPosRef.current.x;
    const dz = telemetry.z - prevPosRef.current.z;
    const moving = Math.hypot(dx, dz) > 0.04;
    prevPosRef.current = { x: telemetry.x, z: telemetry.z };
    mpRef.current?.sendMove({
      x: telemetry.x,
      z: telemetry.z,
      yaw: telemetry.yaw,
      moving,
      role,
      name: playerName.trim() || ROLES_BY_ID[role].label,
    });
  }, [screen, telemetry.x, telemetry.z, telemetry.yaw, role, playerName]);

  // Sync React state to Three.js engine cleanly via ref
  useEffect(() => {
    engineRef.current?.syncState({
      screen,
      role,
      minutes,
      kasRT01,
      gotCleaned,
      rondaVisited,
      jemuranDone,
      paketTaken,
      bolaDone: false,
      lampuDone,
      hasKeyItem: flags.hasKeyItem,
      phoneOpen,
      phoneAlertPulse,
      dialogueNpcId: dialogue?.npcId ?? null,
      beaconTarget,
      needRolePickup: !flags.roleTaskDone,
      modalOpen:
        fullMapOpen ||
        reviewOpen ||
        Boolean(editingBuilding) ||
        balaiOpen ||
        Boolean(activeBoardGame),
      weatherCondition: weather.condition,
      damagedFacilities,
    });
  }, [
    screen,
    role,
    minutes,
    kasRT01,
    gotCleaned,
    rondaVisited,
    jemuranDone,
    paketTaken,
    lampuDone,
    flags.hasKeyItem,
    flags.roleTaskDone,
    phoneOpen,
    phoneAlertPulse,
    dialogue,
    beaconTarget,
    fullMapOpen,
    reviewOpen,
    editingBuilding,
    balaiOpen,
    activeBoardGame,
    weather.condition,
    damagedFacilities,
  ]);

  const finishDay = useCallback(() => {
    const profile = ROLES_BY_ID[role];
    const completedCount = missions.filter((m) => m.completed).length;
    const julidTalked = Object.keys(flags.talkedTo).filter(
      (id) => id !== 'mba_sri' && id !== 'pak_rt'
    ).length;

    let titleEarned = profile.dayTitles.mid;
    if (ghibah >= 65) titleEarned = profile.dayTitles.ghibah;
    else if (guyub >= 78 && completedCount >= 3) titleEarned = profile.dayTitles.high;
    else if (completedCount === 0) titleEarned = profile.dayTitles.low;

    const currentMonth = getMonthFromDay(day);
    const shouldDeductMonthly = day % 30 === 0 && duesPaidMonth < currentMonth;
    const rtDuesDeducted = shouldDeductMonthly ? calculateMonthlyRtDues(dompet) : 0;
    const finalDompet = Math.max(0, dompet - rtDuesDeducted);
    const finalKas = kasRT01 + rtDuesDeducted;
    const nextDuesPaidMonth = shouldDeductMonthly ? currentMonth : duesPaidMonth;
    if (shouldDeductMonthly) {
      setDompet(finalDompet);
      setKasRT01(finalKas);
      setDuesPaidMonth(nextDuesPaidMonth);
    }

    const note =
      rtDuesDeducted > 0
        ? `Akhir Bulan ${currentMonth}: uang saku otomatis dipotong 10% (${formatRupiah(rtDuesDeducted)}) untuk Kas RT 01.`
        : completedCount >= 3
          ? 'Warga Dinoyo RT 1 / RW 5 salut dengan kontribusimu hari ini!'
          : ghibah >= 55
            ? 'Hati-hati, nama kamu lagi hangat dibahas di Grup WA ibu-ibu.'
            : 'Besok sempatkan kerja bakti, bangun fasilitas, dan ronda bareng Pak Ja’i ya.';

    const nextSave: SavedProgress = {
      role,
      playerName: playerName.trim(),
      day: day + 1,
      guyub,
      ghibah,
      dompet: finalDompet,
      kasRT01: finalKas,
      totalMissionsDone: totalStatsRef.current.missions + completedCount,
      totalJulidSurvived: totalStatsRef.current.julid + julidTalked,
      duesPaidMonth: nextDuesPaidMonth,
    };
    totalStatsRef.current = {
      missions: nextSave.totalMissionsDone,
      julid: nextSave.totalJulidSurvived,
    };
    writeSave(nextSave);
    setSaved(nextSave);

    setSummaryData({
      day,
      role,
      titleEarned,
      missionsCompleted: completedCount,
      missionsTotal: missions.length,
      julidTalked,
      guyub,
      ghibah,
      dompet: finalDompet,
      kasRT01: finalKas,
      gotCleanPct,
      note,
      rtDuesDeducted,
    });
    setPhoneOpen(false);
    setDialogue(null);
    setMiniGame(null);
    setScreen('summary');
  }, [role, playerName, missions, flags.talkedTo, ghibah, guyub, day, dompet, kasRT01, gotCleanPct, duesPaidMonth]);

  // Persist damaged public facilities locally
  useEffect(() => {
    try {
      localStorage.setItem(DAMAGE_STORAGE_KEY, JSON.stringify(damagedFacilities));
    } catch {
      // ignore
    }
  }, [damagedFacilities]);

  // Real Dinoyo (Kota Malang, WIB / Asia/Jakarta) clock, live prayer schedule & weather sync
  useEffect(() => {
    let active = true;
    const loadEnv = async () => {
      const [sched, wInfo] = await Promise.all([
        fetchDinoyoPrayerSchedule(),
        fetchDinoyoWeather(),
      ]);
      if (!active) return;
      setPrayerSchedule(sched);
      setWeather(wInfo);
    };
    loadEnv();
    const weatherId = window.setInterval(async () => {
      const wInfo = await fetchDinoyoWeather();
      if (active) setWeather(wInfo);
    }, 10 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(weatherId);
    };
  }, []);

  // Sync audio rain ambience to real Dinoyo weather & mute state
  useEffect(() => {
    const isRain = screen === 'playing' && (weather.condition === 'hujan' || weather.condition === 'deras');
    audio.setRainAmbient(isRain && !muted, weather.condition === 'deras');
  }, [screen, weather.condition, muted]);

  // Keep game clock locked 1:1 to real Dinoyo WIB time & trigger Adzan reminders
  useEffect(() => {
    const syncClock = () => {
      const now = getDinoyoNow();
      setMinutes((prev) => (prev === now.minutes ? prev : now.minutes));
      const matched = getMatchingAdzan(now.minutes, prayerSchedule);
      if (matched) {
        const key = `${now.dateKey}_${matched}`;
        if (!sentAdzanKeysRef.current.has(key)) {
          sentAdzanKeysRef.current.add(key);
          const timeStr = prayerSchedule[matched];
          if (screen === 'playing') {
            audio.playAdzanChime();
            setAdzanBanner({ name: matched, timeStr });
            if (adzanBannerTimerRef.current) window.clearTimeout(adzanBannerTimerRef.current);
            adzanBannerTimerRef.current = window.setTimeout(() => setAdzanBanner(null), 16000);
            setMessages((prev) => [
              {
                id: `adzan_${key}_${Date.now()}`,
                sender: 'Masjid Dinoyo',
                senderRole: 'Jadwal Adzan WIB',
                channel: 'grup_rt',
                timeText: timeStr,
                text: `Allahu Akbar... Telah masuk waktu adzan ${matched} (${timeStr} WIB) untuk wilayah Dinoyo, Kota Malang dan sekitarnya.`,
                unread: true,
              },
              ...prev,
            ]);
          }
        }
      }
    };
    syncClock();
    const id = window.setInterval(syncClock, 5000);
    return () => window.clearInterval(id);
  }, [prayerSchedule, screen]);

  const nextAdzan = useMemo(
    () => getNextAdzan(minutes, prayerSchedule),
    [minutes, prayerSchedule]
  );

  // Trigger realistic public facility damage helper
  const triggerRandomFacilityDamage = useCallback(
    (forcedCause?: string) => {
      const pool: Array<{
        id: DamageableFacilityId;
        label: string;
        available: boolean;
        causes: string[];
        repairCost: number;
      }> = [
        {
          id: 'poskamling',
          label: 'Poskamling RT',
          available: worldFacilities.hasPoskamling,
          causes: ['atap bocor kena angin hujan', 'pagar kayu lapuk', 'korsleting stopkontak'],
          repairCost: 15000,
        },
        {
          id: 'musala',
          label: 'Masjid / Musala',
          available: worldFacilities.hasMusala,
          causes: ['speaker luar mati mendadak', 'kipas angin macet', 'talang air mampet'],
          repairCost: 20000,
        },
        {
          id: 'warung_sri',
          label: 'Warung Mba Sri',
          available: worldFacilities.hasWarung,
          causes: ['kanopi terpal robek diterpa angin', 'meja kayu goyang', 'lampu neon mati'],
          repairCost: 12000,
        },
        {
          id: 'balai_rt',
          label: 'Balai RT',
          available: worldFacilities.hasBalaiRt,
          causes: ['meja karambol retak', 'engsel pintu rusak', 'plafon rembes hujan'],
          repairCost: 18000,
        },
        {
          id: 'lampu_gang',
          label: 'Lampu Gang',
          available: worldFacilities.roadCount > 0,
          causes: ['bohlam putus korsleting', 'kabel terkelupas kena ranting pohon'],
          repairCost: 10000,
        },
        {
          id: 'got_1',
          label: 'Saluran Got',
          available: worldFacilities.roadCount > 0,
          causes: ['tutup beton got ambles', 'drainase tersumbat sampah & lumpur'],
          repairCost: 12000,
        },
      ];

      setDamagedFacilities((prev) => {
        if (prev.length >= 2) return prev;
        const already = new Set(prev.map((d) => d.id));
        const eligible = pool.filter((p) => p.available && !already.has(p.id));
        if (eligible.length === 0) return prev;
        const picked = eligible[Math.floor(Math.random() * eligible.length)];
        const isRain = weather.condition === 'hujan' || weather.condition === 'deras';
        const cause =
          forcedCause ||
          (isRain && picked.causes[0]
            ? `${picked.causes[0]} (cuaca ${weather.label.toLowerCase()})`
            : picked.causes[Math.floor(Math.random() * picked.causes.length)]);
        const entry: FacilityDamage = {
          id: picked.id,
          label: picked.label,
          cause,
          repairCost: picked.repairCost,
          damagedAt: Date.now(),
        };
        const timeStr = formatClock(getDinoyoNow().minutes);
        audio.playWaNotification();
        showToast({
          title: `Fasilitas rusak: ${picked.label}`,
          body: `${cause}. Dekati & ketuk Perbaiki!`,
          tone: 'warn',
        });
        setMessages((msgs) => [
          {
            id: `dmg_${picked.id}_${Date.now()}`,
            sender: 'Pak RT 01',
            senderRole: 'Laporan Warga',
            channel: 'grup_rt',
            timeText: timeStr,
            text: `Mohon perhatian warga: ${picked.label} dilaporkan rusak karena ${cause}. Siapa dekat bisa bantu perbaiki ya!`,
            unread: true,
          },
          ...msgs,
        ]);
        return [...prev, entry];
      });
    },
    [worldFacilities, weather.condition, weather.label, showToast]
  );

  // Periodic realistic facility wear-and-tear / weather damage
  useEffect(() => {
    if (screen !== 'playing') return;
    const isRain = weather.condition === 'hujan' || weather.condition === 'deras';
    const intervalMs = isRain ? 70000 : 115000;
    const firstTimer = window.setTimeout(() => {
      triggerRandomFacilityDamage();
    }, 38000);
    const repeatTimer = window.setInterval(() => {
      triggerRandomFacilityDamage();
    }, intervalMs);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearInterval(repeatTimer);
    };
  }, [screen, weather.condition, triggerRandomFacilityDamage]);

  // Stamina drain when sprinting & gentle regen when walking
  useEffect(() => {
    if (screen !== 'playing') return;
    const id = window.setInterval(() => {
      setStamina((prev) => clamp(prev + (telemetry.sprinting ? -6 : 2.5), 5, 100));
    }, 450);
    return () => window.clearInterval(id);
  }, [screen, telemetry.sprinting]);

  // Contextual WA message triggers!
  const pushWaMessage = useCallback(
    (msg: PhoneMessage, noticeTitle: string) => {
      setMessages((prev) => [msg, ...prev]);
      setPhoneAlertPulse(true);
      audio.playWaNotification();
      showToast({ title: noticeTitle, body: msg.text, tone: 'wa' });
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => setPhoneAlertPulse(false), 6000);
    },
    [showToast]
  );

  // Reconcile missions dynamically whenever facilities or role change (preserve completed progress!)
  useEffect(() => {
    setMissions((prev) => {
      const prevById = new Map(prev.map((m) => [m.id, m]));
      const nextList = createDailyMissions(role, worldFacilities).map((m) => {
        const existing = prevById.get(m.id);
        return existing ? { ...m, progress: existing.progress, completed: existing.completed } : m;
      });
      return nextList;
    });

    if (screen !== 'playing') {
      prevFacilitiesRef.current = worldFacilities;
      return;
    }

    const prevF = prevFacilitiesRef.current;
    prevFacilitiesRef.current = worldFacilities;

    const unlockNotice = (title: string, body: string, bonus: MetricDelta) => {
      applyDelta(bonus);
      audio.playCoin();
      showToast({ title, body, tone: 'good' });
    };

    if (prevF.roadCount === 0 && worldFacilities.roadCount > 0) {
      unlockNotice(
        'Gang pertama terbentuk!',
        'Sekarang bangun Poskamling, Warung, & Masjid sesuai arahan Pak RT.',
        { guyub: 10, kasRT01: 15000 }
      );
    } else if (!prevF.hasWarung && worldFacilities.hasWarung) {
      unlockNotice(
        'Warung warga berdiri!',
        role === 'bapak'
          ? 'Tugas beli gas LPG 3 kg sekarang terbuka!'
          : role === 'anak'
            ? 'Tugas beli kecap manis sekarang terbuka!'
            : 'Warga sekarang bisa jajan & ngopi di Warung.',
        { guyub: 12, kasRT01: 15000 }
      );
    } else if (!prevF.hasPoskamling && worldFacilities.hasPoskamling) {
      unlockNotice(
        'Poskamling RT berdiri!',
        'Tugas ronda malam & pukul kentongan sekarang terbuka!',
        { guyub: 12, kasRT01: 15000 }
      );
    } else if (!prevF.hasMusala && worldFacilities.hasMusala) {
      unlockNotice(
        'Masjid / Musala berdiri!',
        'Suasana Gang Masjid makin adem & kegiatan warga terbuka.',
        { guyub: 14, kasRT01: 20000 }
      );
    } else if (!prevF.hasPlayerHome && worldFacilities.hasPlayerHome) {
      unlockNotice(
        'Rumah Anda berdiri!',
        'Alamat pulang, pasang LPG, jemuran & paket COD kini aktif.',
        { guyub: 10, kasRT01: 10000 }
      );
    } else if (!prevF.hasGapura && worldFacilities.hasGapura) {
      unlockNotice(
        'Gapura merah-putih terpasang!',
        'Pintu masuk kampung Dinoyo RT 1 / RW 5 makin gagah!',
        { guyub: 14, kasRT01: 20000 }
      );
    } else if (!prevF.hasBalaiRt && worldFacilities.hasBalaiRt) {
      unlockNotice(
        'Balai RT berdiri!',
        'Masuk ke Balai RT untuk main Karambol & Catur bareng warga atau bot!',
        { guyub: 18, kasRT01: 25000 }
      );
    }
  }, [role, worldFacilities, screen, applyDelta, showToast]);

  // Keep latest threat & traffic event handlers on refs so mounted Three.js engine never holds stale closures
  useEffect(() => {
    onThreatEventRef.current = (ev: ThreatEventPayload) => {
      const timeStr = formatClock(minutes);
      const isMaling = ev.kind === 'maling';
      if (ev.type === 'spawned') {
        audio.playWaNotification();
        showToast({
          title: isMaling ? 'Waspada Maling!' : 'Preman Berulah!',
          body: isMaling
            ? 'Kejar pakai Pukul atau Sleeding sebelum kabur!'
            : 'Preman bikin gaduh di jalan! Pukul atau Sleeding untuk mengamankan.',
          tone: 'warn',
        });
        setMessages((prev) => [
          {
            id: `threat_${Date.now()}_${Math.random()}`,
            sender: 'Pak RT 01',
            senderRole: 'Keamanan Warga',
            channel: 'grup_rt',
            timeText: timeStr,
            text: isMaling
              ? 'Darurat! Ada maling berkeliaran di sekitar RT 1/RW 5. Warga siap siaga, pakai tombol Pukul atau Sleeding!'
              : 'Info ronda! Ada preman berulah di kampung. Mohon dibantu amankan pakai Pukul atau Sleeding!',
            unread: true,
          },
          ...prev,
        ]);
      } else if (ev.type === 'hit') {
        audio.playHit(Boolean(ev.heavy));
      } else if (ev.type === 'defeated') {
        const reward = ev.reward ?? (isMaling ? 25000 : 35000);
        audio.playCoin();
        applyDelta({ guyub: 10, dompet: reward, kasRT01: 10000 });
        showToast({
          title: isMaling ? 'Mantap! Maling diamankan' : 'Mantap! Preman mundur',
          body: `Hadiah +${formatRupiah(reward)} · Guyub +10 · Kas RT +Rp 10rb`,
          tone: 'good',
        });
        setMessages((prev) => [
          {
            id: `threat_ok_${Date.now()}_${Math.random()}`,
            sender: 'Pak Jai',
            senderRole: 'Ketua Ronda',
            channel: 'grup_rt',
            timeText: timeStr,
            text: isMaling
              ? `Terima kasih! Maling berhasil diamankan. Warga dapat apresiasi ${formatRupiah(reward)}.`
              : `Joss tenan! Preman berhasil dilumpuhkan. Apresiasi ${formatRupiah(reward)} & guyub naik!`,
            unread: true,
          },
          ...prev,
        ]);
      } else if (ev.type === 'escaped') {
        applyDelta({ guyub: -4 });
        showToast({
          title: isMaling ? 'Waduh, maling kabur!' : 'Preman pergi dulu',
          body: 'Lain kali cepat kejar dengan Sleeding agar lebih efektif.',
          tone: 'warn',
        });
        // Troublemaker who escaped may leave a facility damaged!
        triggerRandomFacilityDamage(isMaling ? 'dirusak maling saat kabur' : 'dirusak ulah preman');
      }
    };

    onTrafficEventRef.current = (ev: TrafficEventPayload) => {
      const isCar = ev.vehicle === 'mobil';
      if (ev.type === 'near_miss') {
        audio.playHorn(isCar);
      } else {
        audio.playHorn(isCar);
        audio.playHit(true);
        const penalty = isCar ? 10000 : 5000;
        setStamina((s) => clamp(s - (isCar ? 24 : 15), 5, 100));
        setDompet((d) => Math.max(0, d - penalty));
        showToast({
          title: isCar ? 'Aduh! Tertabrak mobil!' : 'Aduh! Terserempet motor!',
          body: `Hati-hati di jalan raya! Stamina turun & biaya urut -${formatRupiah(penalty)}.`,
          tone: 'warn',
        });
      }
    };
  }, [minutes, applyDelta, showToast, triggerRandomFacilityDamage]);

  useEffect(() => {
    if (screen !== 'playing') return;

    // 1. Contextual Pak RT construction guidance WA (fires once per missing step)
    const guidance = getPakRtGuidanceWa(worldFacilities, formatClock(minutes));
    if (guidance && minutes >= 7 * 60 + 25 && !sentWaKeysRef.current.has(guidance.key)) {
      sentWaKeysRef.current.add(guidance.key);
      pushWaMessage(guidance.message, 'WA · Pak RT 01');
    }

    // 2. Role errand WA — ONLY fires once the required facility actually exists!
    if (minutes >= 7 * 60 + 45 && !flags.roleWaTriggered) {
      const msg = getRoleWaMessage(role, formatClock(minutes), worldFacilities);
      if (msg) {
        setFlags((f) => ({ ...f, roleWaTriggered: true }));
        pushWaMessage(msg, `WA · ${msg.sender}`);
      }
    }

    // 2b. Build commission WA (requesting user to build house/Indomaret/ruko/billboard for allowance!)
    if (minutes >= 8 * 60 + 20) {
      const commission = getBuildCommissionWa(worldFacilities, formatClock(minutes), sentWaKeysRef.current);
      if (commission) {
        sentWaKeysRef.current.add(commission.key);
        pushWaMessage(commission.message, `WA · ${commission.message.sender}`);
      }
    }

    // 3. Afternoon Grup WA RT 01 gossip reaction (adapts to world & ghibah level)
    if (minutes >= 15 * 60 + 10 && !flags.afternoonGossipSent) {
      setFlags((f) => ({ ...f, afternoonGossipSent: true }));
      const msg = createAfternoonGossipWa(role, flags.gotDone, formatClock(minutes), worldFacilities, ghibah);
      pushWaMessage(msg, 'Grup WA RT 01');
    }

    // 4. Night ronda announcement (adapts to whether Poskamling exists)
    if (minutes >= 18 * 60 + 10 && !flags.nightWaSent) {
      setFlags((f) => ({ ...f, nightWaSent: true }));
      const msg = createNightRondaWa(formatClock(minutes), worldFacilities);
      pushWaMessage(msg, 'Grup WA RT 01');
    }
  }, [
    screen,
    minutes,
    role,
    worldFacilities,
    ghibah,
    flags.roleWaTriggered,
    flags.afternoonGossipSent,
    flags.nightWaSent,
    flags.gotDone,
    pushWaMessage,
  ]);

  const startDay = useCallback(
    (nextRole: RoleId, startDayNum: number, keepProgress?: SavedProgress) => {
      audio.unlock();
      const playableRole: RoleId = nextRole === 'pak_rt' ? 'bapak' : nextRole;
      const prof = ROLES_BY_ID[playableRole];
      setRole(playableRole);
      setDay(startDayNum);
      setMinutes(getDinoyoNow().minutes);
      setGuyub(keepProgress ? keepProgress.guyub : 55);
      setGhibah(keepProgress ? keepProgress.ghibah : 15);
      setDompet(keepProgress ? keepProgress.dompet : prof.startWallet);
      setKasRT01(keepProgress ? keepProgress.kasRT01 : 85000);
      setStamina(100);
      setGotCleaned([false, false, false]);
      setRondaVisited([false, false]);
      setJemuranDone(false);
      setPaketTaken(false);
      setLampuDone(false);
      setFlags(initialFlags());
      setDuesPaidMonth(keepProgress?.duesPaidMonth ?? 0);
      sentWaKeysRef.current = new Set();
      prevFacilitiesRef.current = worldFacilities;
      setMissions(createDailyMissions(playableRole, worldFacilities));
      setMessages(createInitialGroupWa('07:05'));
      setPhoneOpen(false);
      setDialogue(null);
      setMiniGame(null);
      setSummaryData(null);
      engineRef.current?.resetPlayerPosition();
      const displayName = playerName.trim() || prof.label;
      if (keepProgress?.playerName && !playerName.trim()) {
        setPlayerName(keepProgress.playerName);
      }
      const cleanRoom = sanitizeRoomCode(roomCode);
      setRoomCode(cleanRoom);
      saveRoomCode(cleanRoom);
      mpRef.current?.joinRoom({
        room: cleanRoom,
        clientId: clientIdRef.current,
        name: displayName,
        role: playableRole,
        x: 0,
        z: 4.5,
        yaw: Math.PI,
      });
      setScreen('playing');
      const shouldOpenBuilder = !keepProgress && startBuildChoice !== 'explore';
      if (shouldOpenBuilder) {
        setMapInitialTarget(startBuildChoice);
        setFullMapOpen(true);
      } else {
        setMapInitialTarget(null);
        setFullMapOpen(false);
      }
      const startWalletDisplay = keepProgress ? keepProgress.dompet : prof.startWallet;
      showToast({
        title: `Hari ${startDayNum} · ${displayName}`,
        body: `Modal uang saku ${formatRupiah(startWalletDisplay)} · Ruang ${cleanRoom}`,
        tone: 'info',
      });
    },
    [playerName, roomCode, worldFacilities, startBuildChoice, showToast]
  );

  const handleToggleProposeMode = useCallback(() => {
    audio.unlock();
    audio.playTap();
    setProposeMode((prev) => {
      const next = !prev;
      showToast({
        title: next ? 'Mode Label aktif' : 'Mode Label selesai',
        body: next
          ? 'Ketuk bangunan di layar 3D untuk langsung beri label & bentuk baru.'
          : 'Kembali ke mode bermain biasa.',
        tone: next ? 'good' : 'info',
      });
      return next;
    });
  }, [showToast]);

  const handleToggleAlleyCam = useCallback(() => {
    audio.unlock();
    audio.playTap();
    setAlleyCamMode((prev) => {
      const next = !prev;
      engineRef.current?.setCameraMode(next ? 'alley' : 'normal');
      showToast({
        title: next ? 'Kamera Atas (Gang)' : 'Kamera Normal',
        body: next
          ? 'Sudut lebih tinggi agar gang sempit mudah terlihat.'
          : 'Kembali ke kamera orang ketiga.',
        tone: 'info',
      });
      return next;
    });
  }, [showToast]);

  const handleOpenReview = useCallback(async () => {
    audio.unlock();
    audio.playTap();
    setFullMapOpen(false);
    setReviewOpen(true);
    const [latestProposals, latestStatus] = await Promise.all([
      fetchBuildingProposals(),
      fetchAdminStatus(adminToken),
    ]);
    setProposals(latestProposals);
    setAdminStatus(latestStatus);
  }, [adminToken]);

  const handleSaveOverrideDirect = useCallback(
    async (input: {
      buildingId: string;
      label: string;
      kind: BuildingKind;
    }): Promise<string | null> => {
      setSubmittingProposal(true);
      try {
        const res = await saveBuildingOverrideDirect(input);
        if (!res.ok) return res.error;
        audio.playCoin();
        setOverrides(res.overrides);
        const merged = mergeCustomRoadsIntoMap(
          applyOverridesToAnchors(rawMapData, res.overrides),
          customRoads
        );
        engineRef.current?.updateMap(merged, res.overrides);
        setEditingBuilding(null);
        showToast({
          title: 'Label tersimpan!',
          body: input.label
            ? `"${input.label}" langsung muncul di peta & desa 3D.`
            : 'Bentuk bangunan 3D langsung diperbarui.',
          tone: 'good',
        });
        return null;
      } finally {
        setSubmittingProposal(false);
      }
    },
    [rawMapData, customRoads, showToast]
  );

  const syncCustomWorld = useCallback(
    (
      nextBase: MapDataset,
      nextRoads: CustomRoad[],
      nextBuildings: CustomBuilding[],
      nextOverrides: Record<string, BuildingOverride>
    ) => {
      const mergedOv = {
        ...nextOverrides,
        ...deriveOverridesFromCustomBuildings(nextBuildings),
      };
      const merged = mergeCustomBuildingsIntoMap(
        mergeCustomRoadsIntoMap(nextBase, nextRoads),
        nextBuildings
      );
      engineRef.current?.updateMap(merged, mergedOv);
    },
    []
  );

  const handleCreateCustomRoad = useCallback(
    async (input: {
      name: string;
      width?: number;
      points: Array<{ lat: number; lon: number }>;
    }): Promise<string | null> => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await createCustomRoad(input, code);
      if (!res.ok) return res.error;
      audio.playCoin();
      setCustomRoads(res.roads);
      customRoadsRef.current = res.roads;
      syncCustomWorld(rawMapData, res.roads, customBuildings, overrides);
      applyDelta({ dompet: ROAD_BUILD_REWARD, guyub: 4 });
      showToast({
        title: `Gang ditambahkan! +${formatRupiah(ROAD_BUILD_REWARD)}`,
        body: `"${res.road.name}" aktif di ruang ${code}. Uang saku masuk dompet!`,
        tone: 'good',
      });
      return null;
    },
    [rawMapData, customBuildings, overrides, syncCustomWorld, applyDelta, showToast]
  );

  const handleDeleteCustomRoad = useCallback(
    async (id: string) => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await deleteCustomRoad(id, code);
      if (!res.ok) {
        showToast({ title: 'Gagal menghapus', body: res.error, tone: 'warn' });
        return;
      }
      audio.playTap();
      setCustomRoads(res.roads);
      customRoadsRef.current = res.roads;
      syncCustomWorld(rawMapData, res.roads, customBuildings, overrides);
      showToast({
        title: 'Gang dihapus',
        body: 'Garis gang sudah dihapus dari peta & dunia 3D.',
        tone: 'info',
      });
    },
    [rawMapData, customBuildings, overrides, syncCustomWorld, showToast]
  );

  const handleCreateCustomBuilding = useCallback(
    async (input: {
      label: string;
      kind: BuildingKind;
      lat: number;
      lon: number;
      width: number;
      depth: number;
      height: number;
      rotDeg: number;
      imageUrl?: string;
    }): Promise<string | null> => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await createCustomBuilding(input, code);
      if (!res.ok) return res.error;
      audio.playCoin();
      setCustomBuildings(res.buildings);
      customBuildingsRef.current = res.buildings;
      syncCustomWorld(rawMapData, customRoads, res.buildings, overrides);
      const rewardInfo = BUILDING_REWARDS[input.kind];
      applyDelta({ dompet: rewardInfo.reward, guyub: rewardInfo.guyub });
      showToast({
        title: `${rewardInfo.label} berdiri! +${formatRupiah(rewardInfo.reward)}`,
        body: `Uang saku dari ${rewardInfo.sender} masuk dompet (iuran RT 10%/bln).`,
        tone: 'good',
      });
      return null;
    },
    [rawMapData, customRoads, overrides, syncCustomWorld, applyDelta, showToast]
  );

  const handleUpdateCustomBuilding = useCallback(
    async (
      id: string,
      input: Partial<Omit<CustomBuilding, 'id' | 'createdAt'>>
    ): Promise<string | null> => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await updateCustomBuilding(id, input, code);
      if (!res.ok) return res.error;
      audio.playCoin();
      setCustomBuildings(res.buildings);
      customBuildingsRef.current = res.buildings;
      syncCustomWorld(rawMapData, customRoads, res.buildings, overrides);
      showToast({
        title: 'Bangunan diperbarui',
        body: res.building.label
          ? `"${res.building.label}" langsung diperbarui di 3D.`
          : 'Posisi/ukuran bangunan langsung diperbarui.',
        tone: 'good',
      });
      return null;
    },
    [rawMapData, customRoads, overrides, syncCustomWorld, showToast]
  );

  const handleDeleteCustomBuilding = useCallback(
    async (id: string) => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await deleteCustomBuilding(id, code);
      if (!res.ok) {
        showToast({ title: 'Gagal menghapus', body: res.error, tone: 'warn' });
        return;
      }
      audio.playTap();
      setCustomBuildings(res.buildings);
      customBuildingsRef.current = res.buildings;
      syncCustomWorld(rawMapData, customRoads, res.buildings, overrides);
      showToast({
        title: 'Bangunan dihapus',
        body: 'Bangunan sudah dihapus dari peta & dunia 3D.',
        tone: 'info',
      });
    },
    [rawMapData, customRoads, overrides, syncCustomWorld, showToast]
  );

  const handleResetWorld = useCallback(async () => {
    const code = sanitizeRoomCode(roomCodeRef.current);
    const res = await resetCustomWorld(code);
    if (!res.ok) {
      showToast({ title: 'Gagal mengosongkan', body: res.error, tone: 'warn' });
      return;
    }
    audio.playTap();
    setCustomRoads([]);
    setCustomBuildings([]);
    customRoadsRef.current = [];
    customBuildingsRef.current = [];
    syncCustomWorld(rawMapData, [], [], overrides);
    engineRef.current?.resetPlayerPosition();
    showToast({
      title: 'Lahan dikosongkan',
      body: `Ruang ${code} siap dibangun ulang dari awal.`,
      tone: 'info',
    });
  }, [rawMapData, overrides, syncCustomWorld, showToast]);

  const handleSubmitProposal = useCallback(
    async (input: {
      buildingId: string;
      currentLabel?: string;
      proposedLabel: string;
      proposedKind: BuildingKind;
      reason?: string;
      submittedBy: string;
    }): Promise<string | null> => {
      setSubmittingProposal(true);
      try {
        const res = await submitBuildingProposal(input);
        if (!res.ok) return res.error;
        audio.playCoin();
        setProposals(res.proposals);
        setEditingBuilding(null);
        showToast({
          title: 'Usulan terkirim!',
          body: 'Menunggu persetujuan Admin sebelum bangunan berubah di peta.',
          tone: 'good',
        });
        return null;
      } finally {
        setSubmittingProposal(false);
      }
    },
    [showToast]
  );

  const handleClaimAdmin = useCallback(
    async (password: string): Promise<string | null> => {
      const res = await claimAdminPassword(password);
      if (!res.ok) return res.error;
      setAdminToken(res.token);
      setAdminStatus({ configured: true, source: 'claimed', authenticated: true });
      audio.playCoin();
      showToast({
        title: 'Admin aktif',
        body: 'Password Admin berhasil dibuat. Anda sekarang bisa meninjau usulan.',
        tone: 'good',
      });
      return null;
    },
    [showToast]
  );

  const handleLoginAdmin = useCallback(
    async (password: string): Promise<string | null> => {
      const res = await loginAdmin(password);
      if (!res.ok) return res.error;
      setAdminToken(res.token);
      const st = await fetchAdminStatus(res.token);
      setAdminStatus(st);
      audio.playTap();
      showToast({
        title: 'Berhasil masuk Admin',
        body: 'Silakan setujui atau tolak usulan perubahan bangunan.',
        tone: 'good',
      });
      return null;
    },
    [showToast]
  );

  const handleLogoutAdmin = useCallback(async () => {
    await logoutAdmin(adminToken);
    setAdminToken(null);
    const st = await fetchAdminStatus(null);
    setAdminStatus(st);
    audio.playTap();
    showToast({
      title: 'Keluar dari Admin',
      body: 'Sesi Admin telah ditutup.',
      tone: 'info',
    });
  }, [adminToken, showToast]);

  const handleReviewProposal = useCallback(
    async (
      proposalId: string,
      action: 'approve' | 'reject',
      adminNote?: string
    ): Promise<string | null> => {
      if (!adminToken) return 'Silakan masuk sebagai Admin terlebih dahulu.';
      const res = await reviewBuildingProposal(adminToken, proposalId, action, adminNote);
      if (!res.ok) {
        if (res.unauthorized) {
          setAdminToken(null);
          setAdminStatus((prev) => ({ ...prev, authenticated: false }));
        }
        return res.error;
      }
      setProposals(res.proposals);
      setOverrides(res.overrides);
      if (action === 'approve') {
        const merged = mergeCustomRoadsIntoMap(
          applyOverridesToAnchors(rawMapData, res.overrides),
          customRoads
        );
        engineRef.current?.updateMap(merged, res.overrides);
        audio.playCoin();
        showToast({
          title: 'Usulan disetujui',
          body: `${res.proposal.proposedLabel || 'Bangunan'} kini aktif di peta Dinoyo!`,
          tone: 'good',
        });
      } else {
        audio.playTap();
        showToast({
          title: 'Usulan ditolak',
          body: 'Bangunan tetap menggunakan bentuk sebelumnya.',
          tone: 'info',
        });
      }
      return null;
    },
    [adminToken, rawMapData, customRoads, showToast]
  );

  const handleResetOverrideAdmin = useCallback(
    async (buildingId: string) => {
      const res = await resetBuildingOverrideAdmin(adminToken, buildingId);
      if (!res.ok) {
        if (res.unauthorized) {
          setAdminToken(null);
          setAdminStatus((prev) => ({ ...prev, authenticated: false }));
        }
        showToast({ title: 'Gagal mereset', body: res.error, tone: 'warn' });
        return;
      }
      audio.playTap();
      setOverrides(res.overrides);
      const merged = mergeCustomRoadsIntoMap(
        applyOverridesToAnchors(rawMapData, res.overrides),
        customRoads
      );
      engineRef.current?.updateMap(merged, res.overrides);
      setEditingBuilding(null);
      showToast({
        title: 'Bangunan direset',
        body: 'Bentuk kembali ke default OpenStreetMap.',
        tone: 'info',
      });
    },
    [adminToken, rawMapData, customRoads, showToast]
  );

  const handleRefreshOsm = useCallback(
    async (lat: number, lon: number) => {
      setLoadingOsm(true);
      try {
        try {
          localStorage.setItem(CENTER_STORAGE_KEY, JSON.stringify({ lat, lon }));
        } catch {
          // ignore
        }
        const code = sanitizeRoomCode(roomCodeRef.current);
        await updateRoomCenter(lat, lon, code);
        const nextBase = await loadRealRoadsBase({ lat, lon }, true);
        rawMapDataRef.current = nextBase;
        setRawMapData(nextBase);
        syncCustomWorld(nextBase, customRoads, customBuildings, overrides);
        engineRef.current?.resetPlayerPosition();
        showToast({
          title: 'Titik RT dipindahkan',
          body: `Jalan asli & patokan besar (masjid, kampus, mall) di sekitar titik baru sudah dimuat untuk ruang ${code}.`,
          tone: 'good',
        });
      } finally {
        setLoadingOsm(false);
      }
    },
    [customRoads, customBuildings, overrides, syncCustomWorld, showToast]
  );

  const handleSendChat = useCallback((text: string) => {
    const sent = mpRef.current?.sendChat(text);
    if (!sent) {
      showToast({
        title: 'Koneksi sedang terputus',
        body: 'Menunggu tersambung ulang ke ruang RT...',
        tone: 'warn',
      });
    }
  }, [showToast]);

  const handleOpenPhone = useCallback(() => {
    audio.unlock();
    audio.playTap();
    setPhoneAlertPulse(false);
    setPhoneOpen(true);
    setMessages((prev) => prev.map((m) => ({ ...m, unread: false })));
  }, []);

  const handleReplyWa = useCallback(
    (messageId: string, option: PhoneReplyOption) => {
      audio.playTap();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                repliedText: option.playerText,
                followUpText: option.botReply,
                unread: false,
              }
            : m
        )
      );
      if (option.delta) applyDelta(option.delta);
      if (option.openBuildTarget) {
        setPhoneOpen(false);
        setMapInitialTarget(option.openBuildTarget);
        setFullMapOpen(true);
        showToast({
          title: 'Pilih lokasi di peta',
          body: 'Ketuk posisi yang sesuai untuk menaruh bangunan.',
          tone: 'good',
        });
        return;
      }
      if (option.activateMissionId) {
        setFlags((f) => ({ ...f, roleWaAccepted: true }));
        showToast({
          title: 'Tujuan ditandai di Radar',
          body: ROLES_BY_ID[role].roleMissionHint,
          tone: 'good',
        });
      }
    },
    [applyDelta, role, showToast]
  );

  const handlePayMonthlyDues = useCallback(() => {
    const currentMonth = getMonthFromDay(day);
    if (duesPaidMonth >= currentMonth) return;
    const dues = calculateMonthlyRtDues(dompet);
    if (dues <= 0) return;
    setDompet((v) => Math.max(0, v - dues));
    setKasRT01((v) => v + dues);
    setGuyub((v) => clamp(v + 5, 0, 100));
    setDuesPaidMonth(currentMonth);
    audio.playCoin();
    setMessages((prev) => [
      {
        id: `grp_dues_${Date.now()}`,
        sender: 'Bendahara RT 01',
        senderRole: 'Grup WA RT 01',
        channel: 'grup_rt',
        text: `Terima kasih ${playerName.trim() || ROLES_BY_ID[role].label}! Iuran 10% Bulan ${currentMonth} (${formatRupiah(dues)}) sudah masuk Kas RT 01.`,
        timeText: formatClock(minutes),
        unread: false,
      },
      ...prev,
    ]);
    showToast({
      title: `Iuran RT 10% terbayar`,
      body: `${formatRupiah(dues)} masuk ke Kas RT 01 · Guyub +5`,
      tone: 'good',
    });
  }, [day, duesPaidMonth, dompet, playerName, role, minutes, showToast]);

  const handleDonateToKasRt = useCallback(
    (amount: number) => {
      if (amount <= 0 || dompet < amount) return;
      audio.playCoin();
      setDompet((v) => Math.max(0, v - amount));
      setKasRT01((v) => v + amount);
      const guyubGain = amount >= 50000 ? 12 : amount >= 25000 ? 7 : 4;
      setGuyub((v) => clamp(v + guyubGain, 0, 100));
      setMessages((prev) => [
        {
          id: `grp_urun_${Date.now()}`,
          sender: 'Bendahara RT 01',
          senderRole: 'Grup WA RT 01',
          channel: 'grup_rt',
          text: `${playerName.trim() || ROLES_BY_ID[role].label} urunan ${formatRupiah(amount)} untuk Kas RT 01. Matur nuwun!`,
          timeText: formatClock(minutes),
          unread: false,
        },
        ...prev,
      ]);
      showToast({
        title: `Urunan ${formatRupiah(amount)} masuk!`,
        body: `Kas RT 01 bertambah · Guyub +${guyubGain}`,
        tone: 'good',
      });
    },
    [dompet, playerName, role, minutes, showToast]
  );

  const handleUpgradeFacility = useCallback(
    async (key: FacilityKey) => {
      const info = FACILITY_UPGRADES.find((f) => f.key === key);
      if (!info) return;
      const curLv = Math.max(1, Math.min(3, facilityLevels[key] ?? DEFAULT_FACILITY_LEVELS[key]));
      if (curLv >= 3) return;
      const cost = info.costs[curLv - 1];
      if (kasRT01 < cost) {
        showToast({
          title: 'Kas RT 01 belum cukup',
          body: `Butuh ${formatRupiah(cost)}. Ajak warga urunan atau setor iuran 10%.`,
          tone: 'warn',
        });
        return;
      }
      const nextLv = curLv + 1;
      const nextLevels: FacilityLevels = { ...facilityLevels, [key]: nextLv };
      const bonusGuyub = info.guyubBonus[curLv - 1];
      setKasRT01((v) => Math.max(0, v - cost));
      setGuyub((v) => clamp(v + bonusGuyub, 0, 100));
      setFacilityLevels(nextLevels);
      engineRef.current?.updateFacilityLevels(nextLevels);
      audio.playCoin();

      const code = sanitizeRoomCode(roomCodeRef.current);
      await saveFacilityLevels(nextLevels, code);

      setMessages((prev) => [
        {
          id: `grp_upg_${Date.now()}`,
          sender: 'Pak RT 01',
          senderRole: 'Grup WA RT 01',
          channel: 'grup_rt',
          text: `Alhamdulillah! ${info.label} resmi naik ke Lv ${nextLv}: ${info.tierNames[nextLv - 1]}! Terima kasih iuran warga Dinoyo RT 1.`,
          timeText: formatClock(minutes),
          unread: false,
        },
        ...prev,
      ]);
      showToast({
        title: `${info.label} naik Lv ${nextLv}!`,
        body: `${info.tierNames[nextLv - 1]} · Guyub +${bonusGuyub}`,
        tone: 'good',
      });
    },
    [facilityLevels, kasRT01, minutes, showToast]
  );

  const handleOpenBuildTargetFromPhone = useCallback((target: BuildStartChoice) => {
    audio.unlock();
    audio.playTap();
    setPhoneOpen(false);
    setMapInitialTarget(target);
    setFullMapOpen(true);
  }, []);

  const completeMissionById = useCallback(
    (missionId: string) => {
      setMissions((prev) =>
        prev.map((ms) => {
          if (ms.id !== missionId || ms.completed) return ms;
          applyDelta(ms.reward);
          audio.playCoin();
          showToast({
            title: `Selesai: ${ms.title}`,
            body: `Guyub +${ms.reward.guyub ?? 0} · Kas RT +${formatRupiah(ms.reward.kasRT01 ?? 0)}`,
            tone: 'good',
          });
          return { ...ms, progress: ms.goal, completed: true };
        })
      );
    },
    [applyDelta, showToast]
  );

  const triggerInteraction = useCallback(() => {
    if (!activePrompt || screen !== 'playing' || miniGame || dialogue || phoneOpen || balaiOpen || activeBoardGame) return;
    audio.unlock();

    if (activePrompt.kind === 'repair') {
      const dmg = damagedFacilities.find((d) => d.id === activePrompt.targetId);
      if (dmg) {
        setMiniGame({
          kind: 'repair',
          title: `Perbaiki ${dmg.label}`,
          subtitle: `Penyebab: ${dmg.cause}`,
          actionLabel: 'Perbaiki!',
          progress: 0,
          goal: 3,
          targetAnchorId: dmg.id,
          repairFacilityId: dmg.id,
          sound: 'repair',
        });
      }
      return;
    }

    if (activePrompt.kind === 'balai_rt') {
      audio.playTap();
      setBalaiOpen(true);
      return;
    }

    if (activePrompt.kind === 'npc' || activePrompt.kind === 'warung') {
      const npcId = activePrompt.targetId as AnyNpcId;
      const session = buildDialogueForNpc(npcId, {
        role,
        playerName: playerName.trim() || ROLES_BY_ID[role].label,
        phase,
        gotDone: flags.gotDone,
        ghibah,
        dompet,
        world: worldFacilities,
        facilityLevels,
      });
      setDialogue(session);
      audio.playTap();
      return;
    }

    if (activePrompt.kind === 'got') {
      const targetAnchorId = activePrompt.targetId as LandmarkAnchor['id'];
      setMiniGame({
        kind: 'got',
        title: `Bersihkan ${activePrompt.label}`,
        subtitle: 'Ketuk cepat untuk mengorek sampah sumbatan air!',
        actionLabel: 'Korek Sampah',
        progress: 0,
        goal: 4,
        targetAnchorId,
        sound: 'splash',
      });
      return;
    }

    if (activePrompt.kind === 'role_pickup') {
      if (role === 'bapak') {
        audio.playCoin();
        setFlags((f) => ({ ...f, hasKeyItem: true, keyItemName: 'Gas LPG 3 kg' }));
        showToast({
          title: 'Gas LPG 3 kg didapat!',
          body: 'Bawa ke dapur Rumah Anda untuk dipasang.',
          tone: 'good',
        });
        engineRef.current?.triggerBurst(activePrompt.x, 1.2, activePrompt.z, 0x43a047, 10);
      } else if (role === 'mbak') {
        audio.playTap();
        setPaketTaken(true);
        setFlags((f) => ({ ...f, hasKeyItem: true, keyItemName: 'Paket COD' }));
        showToast({
          title: 'Paket COD diamankan!',
          body: 'Bawa pulang sebelum di-unboxing Bu Nora.',
          tone: 'good',
        });
      } else if (role === 'anak') {
        audio.playCoin();
        setFlags((f) => ({ ...f, hasKeyItem: true, keyItemName: 'Kecap Manis' }));
        showToast({
          title: 'Kecap manis terbeli!',
          body: 'Antar ke Ibu — kembaliannya masuk dompet!',
          tone: 'good',
        });
      }
      return;
    }

    if (activePrompt.kind === 'role_deliver') {
      const targetAnchorId = activePrompt.targetId as LandmarkAnchor['id'];
      if (role === 'bapak') {
        setMiniGame({
          kind: 'gas_lpg',
          title: 'Pasang Gas LPG 3 kg',
          subtitle: 'Kencangkan regulator sampai berbunyi klik aman!',
          actionLabel: 'Pasang Regulator',
          progress: 0,
          goal: 3,
          targetAnchorId,
          sound: 'gas',
        });
      } else if (role === 'ibu') {
        setMiniGame({
          kind: 'jemuran',
          title: 'Angkat Jemuran Teras',
          subtitle: 'Cepat bereskan sebelum gerimis turun di Dinoyo!',
          actionLabel: 'Angkat Baju',
          progress: 0,
          goal: 3,
          targetAnchorId,
          sound: 'tap',
        });
      } else if (role === 'pemuda') {
        setMiniGame({
          kind: 'lampu',
          title: 'Perbaiki Lampu Gang',
          subtitle: 'Kencangkan sambungan kabel di tiang lampu.',
          actionLabel: 'Betulkan Lampu',
          progress: 0,
          goal: 3,
          targetAnchorId,
          sound: 'tap',
        });
      } else {
        setFlags((f) => ({ ...f, hasKeyItem: false, roleTaskDone: true }));
        completeMissionById(ROLES_BY_ID[role].waMissionId);
        engineRef.current?.triggerBurst(activePrompt.x, 1.4, activePrompt.z, 0xf2b705, 14);
      }
      return;
    }

    if (activePrompt.kind === 'ronda') {
      const idx = activePrompt.targetId === 'ronda_1' ? 0 : 1;
      setRondaVisited((prev) => {
        const next = [...prev];
        next[idx] = true;
        return next;
      });
      audio.playTap();
      setMissions((prev) =>
        prev.map((m) =>
          m.kind === 'ronda' && !m.completed ? { ...m, progress: Math.min(m.goal, m.progress + 1) } : m
        )
      );
      showToast({
        title: `${activePrompt.label} aman`,
        body: 'Lanjut patroli atau pukul kentongan di Poskamling.',
        tone: 'good',
      });
      return;
    }

    if (activePrompt.kind === 'kentongan') {
      setMiniGame({
        kind: 'kentongan',
        title: 'Bunyikan Kentongan Ronda',
        subtitle: 'Tabuh 4x untuk tanda aman Dinoyo RT 1 / RW 5!',
        actionLabel: 'Tok! Pukul Kentongan',
        progress: 0,
        goal: 4,
        targetAnchorId: 'poskamling',
        sound: 'kentongan',
      });
    }
  }, [activePrompt, screen, miniGame, dialogue, phoneOpen, balaiOpen, activeBoardGame, damagedFacilities, role, playerName, phase, flags.gotDone, ghibah, dompet, worldFacilities, facilityLevels, showToast, completeMissionById]);

  const handleMiniGameTap = useCallback(() => {
    if (!miniGame) return;
    if (miniGame.sound === 'splash') audio.playSplash();
    else if (miniGame.sound === 'gas') audio.playGasInstall();
    else if (miniGame.sound === 'repair') audio.playRepair();
    else if (miniGame.sound === 'kentongan') {
      audio.playKentongan();
      engineRef.current?.triggerKentonganHit();
    } else audio.playTap();

    const nextProgress = miniGame.progress + 1;
    if (nextProgress < miniGame.goal) {
      setMiniGame({ ...miniGame, progress: nextProgress });
      return;
    }

    // Completed mini-game!
    const anchor = mapData.anchors[miniGame.targetAnchorId];
    if (miniGame.kind === 'got') {
      const idx =
        miniGame.targetAnchorId === 'got_1' ? 0 : miniGame.targetAnchorId === 'got_2' ? 1 : 2;
      setStamina((s) => clamp(s - 6, 10, 100));
      setGotCleaned((prev) => {
        const next = [...prev];
        next[idx] = true;
        const count = next.filter(Boolean).length;
        setMissions((ms) =>
          ms.map((m) =>
            m.kind === 'got' ? { ...m, progress: count } : m
          )
        );
        if (count >= 3) {
          setFlags((f) => ({ ...f, gotDone: true }));
          completeMissionById('kerja_bakti_got');
        } else {
          applyDelta({ guyub: 5, ghibah: -3 });
          showToast({
            title: `${anchor.label} bersih!`,
            body: `${count}/3 titik got selesai dibersihkan.`,
            tone: 'good',
          });
        }
        return next;
      });
      engineRef.current?.triggerBurst(anchor.x, 0.6, anchor.z, 0x38bdf8, 12);
    } else if (miniGame.kind === 'gas_lpg') {
      setFlags((f) => ({ ...f, hasKeyItem: false, roleTaskDone: true }));
      completeMissionById('role_bapak_gas');
      engineRef.current?.triggerBurst(anchor.x + 2, 1.2, anchor.z + 2.5, 0x43a047, 14);
    } else if (miniGame.kind === 'jemuran') {
      setJemuranDone(true);
      setFlags((f) => ({ ...f, roleTaskDone: true }));
      completeMissionById('role_ibu_jemuran');
      engineRef.current?.triggerBurst(anchor.x, 1.4, anchor.z, 0xc85570, 12);
    } else if (miniGame.kind === 'lampu') {
      setLampuDone(true);
      setFlags((f) => ({ ...f, roleTaskDone: true }));
      completeMissionById('role_pemuda_lampu');
      engineRef.current?.triggerBurst(anchor.x, 4.0, anchor.z, 0xf2b705, 14);
    } else if (miniGame.kind === 'kentongan') {
      setFlags((f) => ({ ...f, rondaDone: true }));
      completeMissionById('ronda_malam');
    } else if (miniGame.kind === 'repair' && miniGame.repairFacilityId) {
      const fid = miniGame.repairFacilityId;
      const dmg = damagedFacilities.find((d) => d.id === fid);
      setDamagedFacilities((prev) => prev.filter((d) => d.id !== fid));
      applyDelta({ guyub: 10, dompet: 15000, kasRT01: 5000 });
      audio.playCoin();
      engineRef.current?.triggerBurst(anchor.x, 2.2, anchor.z, 0x4ade80, 14);
      showToast({
        title: `${dmg?.label || 'Fasilitas'} selesai diperbaiki!`,
        body: 'Guyub +10 · Apresiasi +Rp 15rb · Kas RT +Rp 5rb',
        tone: 'good',
      });
      setMessages((msgs) => [
        {
          id: `rep_${fid}_${Date.now()}`,
          sender: 'Pak RT 01',
          senderRole: 'Grup Warga',
          channel: 'grup_rt',
          timeText: formatClock(getDinoyoNow().minutes),
          text: `Matur nuwun! ${dmg?.label || 'Fasilitas umum'} sudah selesai diperbaiki dan normal kembali.`,
          unread: true,
        },
        ...msgs,
      ]);
    }

    setMiniGame(null);
  }, [miniGame, mapData, damagedFacilities, completeMissionById, applyDelta, showToast]);

  const handleSelectDialogueChoice = useCallback(
    (choice: DialogueChoice) => {
      if (!dialogue) return;
      applyDelta(choice.delta);
      const isGood = (choice.delta.guyub ?? 0) >= 6 || (choice.delta.ghibah ?? 0) < 0;
      audio.playJulidSting(isGood);

      const nextTotalDelta: MetricDelta = {
        guyub: (dialogue.totalDelta.guyub ?? 0) + (choice.delta.guyub ?? 0),
        ghibah: (dialogue.totalDelta.ghibah ?? 0) + (choice.delta.ghibah ?? 0),
        dompet: (dialogue.totalDelta.dompet ?? 0) + (choice.delta.dompet ?? 0),
        kasRT01: (dialogue.totalDelta.kasRT01 ?? 0) + (choice.delta.kasRT01 ?? 0),
        stamina: (dialogue.totalDelta.stamina ?? 0) + (choice.delta.stamina ?? 0),
      };

      const nextHistory = [
        ...dialogue.history,
        { speaker: 'player' as const, text: choice.playerLine ?? choice.label },
        { speaker: 'npc' as const, text: choice.responseLine },
      ];

      const nextNode = choice.nextNodeId ? dialogue.nodes[choice.nextNodeId] : undefined;
      if (nextNode) {
        if (nextNode.npcLine && nextNode.npcLine !== choice.responseLine) {
          nextHistory.push({ speaker: 'npc' as const, text: nextNode.npcLine });
        }
        setDialogue({
          ...dialogue,
          currentNodeId: nextNode.id,
          history: nextHistory,
          totalDelta: nextTotalDelta,
          finished: false,
        });
      } else {
        setDialogue({
          ...dialogue,
          history: nextHistory,
          totalDelta: nextTotalDelta,
          finished: true,
        });
      }

      if (choice.openBuildTarget) {
        setDialogue(null);
        setMapInitialTarget(choice.openBuildTarget);
        setFullMapOpen(true);
        showToast({
          title: 'Tugas dari Pak RT 01',
          body: 'Ketuk posisi yang sesuai di peta untuk mulai membangun.',
          tone: 'good',
        });
        return;
      }

      if (dialogue.npcId !== 'mba_sri' && dialogue.npcId !== 'pak_rt') {
        setFlags((prev) => {
          const nextTalked = { ...prev.talkedTo, [dialogue.npcId]: true };
          const count = Object.keys(nextTalked).filter(
            (id) => id !== 'mba_sri' && id !== 'pak_rt'
          ).length;
          setMissions((ms) =>
            ms.map((m) =>
              m.kind === 'julid' ? { ...m, progress: Math.min(m.goal, count) } : m
            )
          );
          if (count >= 2) {
            completeMissionById('hadapi_julid');
          }
          return { ...prev, talkedTo: nextTalked };
        });
      }
    },
    [dialogue, applyDelta, completeMissionById, showToast]
  );

  // Desktop keyboard shortcuts (E/Space = action, P = phone, M = map, A = admin toggle)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (screen !== 'playing') return;
      if (k === 'e' || k === ' ') {
        if (miniGame) handleMiniGameTap();
        else if (
          !dialogue &&
          !phoneOpen &&
          !fullMapOpen &&
          !editingBuilding &&
          !reviewOpen &&
          !balaiOpen &&
          !activeBoardGame
        ) {
          triggerInteraction();
        }
      } else if (k === 'j' || k === 'f') {
        if (
          !dialogue &&
          !phoneOpen &&
          !fullMapOpen &&
          !editingBuilding &&
          !reviewOpen &&
          !balaiOpen &&
          !activeBoardGame
        ) {
          audio.unlock();
          audio.playPunch();
          engineRef.current?.triggerPunch();
        }
      } else if (k === 'k' || k === 'g') {
        if (
          !dialogue &&
          !phoneOpen &&
          !fullMapOpen &&
          !editingBuilding &&
          !reviewOpen &&
          !balaiOpen &&
          !activeBoardGame
        ) {
          audio.unlock();
          audio.playSlide();
          engineRef.current?.triggerSlide();
        }
      } else if (k === 'p') {
        setFullMapOpen(false);
        setReviewOpen(false);
        setEditingBuilding(null);
        setBalaiOpen(false);
        if (phoneOpen) setPhoneOpen(false);
        else handleOpenPhone();
      } else if (k === 'm') {
        setPhoneOpen(false);
        setReviewOpen(false);
        setEditingBuilding(null);
        setBalaiOpen(false);
        setFullMapOpen((v) => !v);
      } else if (k === 'escape') {
        setPhoneOpen(false);
        setFullMapOpen(false);
        setReviewOpen(false);
        setEditingBuilding(null);
        setDialogue(null);
        setMiniGame(null);
        setBalaiOpen(false);
        if (activeBoardGame) {
          if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
            mpRef.current?.sendGameLeave(activeBoardGame.matchId);
          }
          setActiveBoardGame(null);
          setIncomingBoardAction(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    screen,
    miniGame,
    dialogue,
    phoneOpen,
    fullMapOpen,
    reviewOpen,
    editingBuilding,
    balaiOpen,
    activeBoardGame,
    handleMiniGameTap,
    triggerInteraction,
    handleOpenPhone,
  ]);

  // Camera drag (snappy 1-finger pan), 2-finger pinch zoom, wheel zoom & citizen tap-to-propose
  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (screen !== 'playing' || phoneOpen || dialogue || fullMapOpen || reviewOpen || editingBuilding) {
      return;
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (pointersRef.current.size === 1) {
      tapStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      pinchDistRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (tapStartRef.current) tapStartRef.current.moved = true;
    }
  };
  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDistRef.current !== null) {
        engineRef.current?.zoomCamera((pinchDistRef.current - curDist) * 0.045);
      }
      pinchDistRef.current = curDist;
      return;
    }

    if (tapStartRef.current?.id === e.pointerId) {
      const total = Math.hypot(e.clientX - tapStartRef.current.x, e.clientY - tapStartRef.current.y);
      if (total > 8) tapStartRef.current.moved = true;
    }
    engineRef.current?.rotateCamera(dx, dy);
  };
  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const tap = tapStartRef.current;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (tap && tap.id === e.pointerId) {
      if (
        !tap.moved &&
        proposeMode &&
        screen === 'playing' &&
        !phoneOpen &&
        !dialogue &&
        !fullMapOpen &&
        !reviewOpen &&
        !editingBuilding
      ) {
        const bId = engineRef.current?.pickBuildingAtClientPoint(e.clientX, e.clientY);
        if (bId) {
          const found = mapData.buildings.find((b) => b.id === bId);
          if (found) {
            audio.playTap();
            setEditingBuilding(found);
          }
        }
      }
      tapStartRef.current = null;
    }
  };
  const onStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (screen !== 'playing' || phoneOpen || dialogue || fullMapOpen || reviewOpen || editingBuilding) {
      return;
    }
    engineRef.current?.zoomCamera(e.deltaY * 0.012);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
  };

  const roleProfile = ROLES_BY_ID[role];

  return (
    <div className="flex h-full w-full flex-col bg-[#0f1318]">
      <div className="flex flex-1 min-h-0 w-full items-center justify-center lg:gap-8 lg:px-8">
      {/* Desktop Left Info Rail (hidden on mobile portrait) */}
      <aside className="hidden lg:flex w-64 flex-col gap-5 text-[#f4f6f8]">
        <div>
          <p className="text-xs font-medium text-[#fcd34d]">Dinoyo RT 1 / RW 5</p>
          <h1 className="font-display mt-1 text-3xl font-bold leading-tight">Warga Teladan</h1>
          <p className="mt-2 text-xs leading-relaxed text-white/65">
            Mulai dari lahan kosong di RT 1 / RW 5 Dinoyo. Gambar gang & bangun rumah sendiri sesuai
            peta asli Google Maps.
          </p>
        </div>

        <div className="space-y-2 border-y border-white/10 py-4 text-xs">
          <div className="flex justify-between">
            <span className="text-white/55">Nama Warga</span>
            <span className="font-semibold text-white truncate max-w-[140px]">
              {playerName.trim() || roleProfile.label}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Ruang RT</span>
            <span className="font-mono font-semibold text-[#7dd3fc]">
              {roomCode} · {peers.length + 1} online
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Peran Aktif</span>
            <span className="font-semibold text-white">{roleProfile.label}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Gelar Sosial</span>
            <span className="font-semibold text-[#6ee7b7]">{getGuyubTitle(guyub)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Guyub</span>
            <span className="font-mono tabular-nums">{guyub}/100</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Bahan Ghibah</span>
            <span className="font-mono text-[#fca5a5] tabular-nums">
              {ghibah}/100 · {getJulidTierLabel(ghibah)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Dompet Pribadi</span>
            <span className="font-mono tabular-nums">{formatRupiah(dompet)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Kas RT 01</span>
            <span className="font-mono text-[#fcd34d] tabular-nums">{formatRupiah(kasRT01)}</span>
          </div>
        </div>

        <div className="space-y-1.5 text-xs text-white/60">
          <p className="font-semibold text-white/85">Kontrol Keyboard & Kamera</p>
          <p>WASD / Panah · Jalan</p>
          <p>Shift · Lari cepat</p>
          <p>E / Spasi · Aksi kontekstual</p>
          <p>J / F · Pukul · K / G · Sleeding</p>
          <p>P · Buka Handphone (WA)</p>
          <p>M · Buka Peta & Mode Admin</p>
          <p>Seret / Cubit / Scroll · Putar & Zoom</p>
        </div>
      </aside>

      {/* Main Mobile Portrait Viewport Stage */}
      <div
        className="relative h-full w-full overflow-hidden touch-none bg-[#12161c] lg:h-[min(94vh,840px)] lg:w-[410px] lg:rounded-[34px] lg:border lg:border-white/15 lg:shadow-2xl"
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerUp}
        onPointerCancel={onStagePointerUp}
        onWheel={onStageWheel}
      >
        {/* Dedicated Isolated WebGL Mount */}
        <div ref={mountRef} className="absolute inset-0 h-full w-full" />

        {contextLost && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#12161c] p-6 text-center">
            <p className="font-display text-lg font-bold text-white">Tampilan 3D dijeda</p>
            <p className="mt-1 text-xs text-white/65">
              Perangkat sedang memulihkan konteks WebGL. Mohon tunggu sebentar...
            </p>
          </div>
        )}

        {/* Title / Role Selection Overlay */}
        {screen === 'title' && (
          <TitleScreen
            selectedRole={role}
            playerName={playerName}
            onPlayerNameChange={setPlayerName}
            roomCode={roomCode}
            onRoomCodeChange={(code) => {
              setRoomCode(code);
              if (code.length >= 3) {
                saveRoomCode(code);
              }
            }}
            onlineCount={peers.length + 1}
            onSelectRole={(r) => {
              audio.unlock();
              audio.playTap();
              setRole(r);
            }}
            startBuildChoice={startBuildChoice}
            onSelectStartBuild={(choice) => {
              audio.unlock();
              audio.playTap();
              setStartBuildChoice(choice);
            }}
            onStartNew={() => startDay(role, 1)}
            onContinue={() => saved && startDay(saved.role, saved.day, saved)}
            saved={saved}
            mapSource={mapData.source}
          />
        )}

        {/* Active Gameplay HUD (<= 14% top height, zero backdrop-blur) */}
        {screen === 'playing' && (
          <>
            <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2.5 px-3 pt-safe pt-2.5">
              <RadarMiniMap
                map={mapData}
                playerX={telemetry.x}
                playerZ={telemetry.z}
                playerYaw={telemetry.yaw}
                beaconTarget={beaconTarget}
                gotCleaned={gotCleaned}
                rondaVisited={rondaVisited}
                onOpenFullMap={() => {
                  audio.unlock();
                  audio.playTap();
                  setFullMapOpen(true);
                }}
              />

              <div className="flex flex-1 flex-col items-end gap-1 min-w-0">
                <div className="flex items-center gap-1.5 rounded-2xl border border-white/15 bg-[#151b23]/88 px-2.5 py-1.5 text-[11px]">
                  <span className="font-mono font-semibold text-[#fcd34d] tabular-nums whitespace-nowrap">
                    {formatClock(minutes)} WIB
                  </span>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span className="font-medium text-sky-200 whitespace-nowrap truncate max-w-[92px]">
                    {weather.label} {weather.tempC}°
                  </span>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="pointer-events-auto ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-white/75 hover:bg-white/10"
                    aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 rounded-2xl border border-white/12 bg-[#151b23]/84 px-2.5 py-1 text-[10px] font-mono tabular-nums">
                  <span className="text-[#fde68a] whitespace-nowrap">
                    {nextAdzan.name} {nextAdzan.timeStr}
                  </span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="text-[#6ee7b7] whitespace-nowrap">G {guyub}</span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="text-white whitespace-nowrap">{formatRupiah(dompet)}</span>
                </div>

                {/* Stamina slim bar */}
                <div className="flex items-center gap-1.5">
                  {damagedFacilities.length > 0 && (
                    <span className="rounded-md bg-red-900/90 px-1.5 py-0.5 text-[9px] font-bold text-red-100 border border-red-400/40">
                      {damagedFacilities.length} Rusak
                    </span>
                  )}
                  <div className="w-28 h-1.5 overflow-hidden rounded-full bg-black/50 border border-white/10">
                    <div
                      className="h-full bg-[#38bdf8] origin-left transition-transform duration-150"
                      style={{ transform: `scaleX(${stamina / 100})` }}
                    />
                  </div>
                </div>
              </div>
            </header>

            {/* Live Adzan Banner (Dinoyo, Kota Malang) */}
            {adzanBanner && (
              <div className="pointer-events-auto absolute inset-x-3 top-[92px] z-35 flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/60 bg-[#0d2a1f]/95 px-3.5 py-2.5 text-white shadow-xl">
                <div>
                  <p className="text-xs font-bold text-emerald-300">
                    Waktu Adzan {adzanBanner.name} · {adzanBanner.timeStr} WIB
                  </p>
                  <p className="text-[10px] text-emerald-100/80">
                    Wilayah Dinoyo, Kota Malang & sekitarnya ·{' '}
                    {PRAYER_ORDER.map((p) => `${p[0]} ${prayerSchedule[p]}`).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdzanBanner(null)}
                  className="shrink-0 rounded-lg border border-white/20 px-2 py-1 text-[10px] font-semibold text-white/80"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Incoming WA Toast Banner */}
            {toast && (
              <button
                type="button"
                onClick={() => {
                  if (toast.tone === 'wa') handleOpenPhone();
                  setToast(null);
                }}
                className={`pointer-events-auto absolute inset-x-3 top-[92px] z-30 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left shadow-xl transition-transform active:scale-[0.98] ${
                  toast.tone === 'wa'
                    ? 'border-[#25a366]/65 bg-[#13291f]/95 text-white'
                    : toast.tone === 'good'
                      ? 'border-[#2e9e6b]/50 bg-[#152820]/95 text-white'
                      : 'border-white/15 bg-[#151b23]/94 text-white'
                }`}
              >
                {toast.tone === 'wa' && (
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#4ade80]" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold leading-tight truncate">{toast.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-white/80 line-clamp-2">
                    {toast.body}
                  </p>
                </div>
              </button>
            )}

            {/* Active Propose Mode compact pill */}
            {proposeMode &&
              !dialogue &&
              !phoneOpen &&
              !miniGame &&
              !fullMapOpen &&
              !reviewOpen &&
              !editingBuilding && (
                <div className="pointer-events-auto absolute left-3 top-[102px] z-20 flex items-center gap-2 rounded-xl border border-[#f2b705]/60 bg-[#151b23]/92 px-3 py-1.5 text-[11px] text-[#fcd34d]">
                  <span className="font-semibold">Label: ketuk bangunan 3D</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleProposeMode();
                    }}
                    className="rounded-lg bg-[#f2b705] px-2 py-0.5 text-[10px] font-bold text-[#12161c]"
                  >
                    Selesai
                  </button>
                </div>
              )}

            {/* Right-edge Zoom In/Out, Label & Admin Review Controls */}
            {!dialogue && !phoneOpen && !miniGame && !fullMapOpen && !reviewOpen && !editingBuilding && !balaiOpen && !activeBoardGame && (
              <div
                className="pointer-events-auto absolute right-3 top-[120px] z-20 flex flex-col gap-1.5"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => engineRef.current?.zoomCamera(-2.6)}
                  aria-label="Zoom In"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#151b23]/88 text-white active:scale-95"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.zoomCamera(2.6)}
                  aria-label="Zoom Out"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#151b23]/88 text-white active:scale-95"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleAlleyCam}
                  aria-label={alleyCamMode ? 'Kamera Normal' : 'Kamera Atas Gang Sempit'}
                  title={alleyCamMode ? 'Kamera Normal' : 'Kamera Atas (Gang Sempit)'}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border active:scale-95 ${
                    alleyCamMode
                      ? 'border-[#38bdf8] bg-[#38bdf8] text-[#12161c]'
                      : 'border-white/15 bg-[#151b23]/88 text-white/85'
                  }`}
                >
                  <Eye className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.unlock();
                    audio.playTap();
                    setFullMapOpen(true);
                  }}
                  aria-label="Bangun di Peta"
                  title="Bangun gang & bangunan di peta"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4ade80]/45 bg-[#151b23]/88 text-[#86efac] active:scale-95"
                >
                  <Building2 className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Single-line Empty Land / Builder CTA or Objective Reminder above Thumb Zone */}
            {!dialogue && !phoneOpen && !miniGame && !fullMapOpen && !reviewOpen && !editingBuilding && !balaiOpen && !activeBoardGame && (
              <div className="pointer-events-none absolute inset-x-4 bottom-[148px] z-10 flex flex-col items-center gap-1 text-center">
                {customRoads.length === 0 && customBuildings.length === 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      audio.unlock();
                      audio.playTap();
                      setFullMapOpen(true);
                    }}
                    className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#4ade80]/60 bg-[#10291b]/95 px-3.5 py-2 text-xs font-bold text-[#dcfce7] shadow-lg active:scale-95 transition-transform"
                  >
                    <Building2 className="h-4 w-4 text-[#4ade80]" />
                    <span>Lahan kosong · Cek WA Pak RT / Buka Peta</span>
                  </button>
                ) : beaconTarget ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      audio.playTap();
                      setFullMapOpen(true);
                    }}
                    className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#f2b705]/45 bg-[#12161c]/88 px-3 py-1.5 text-xs font-semibold text-white active:scale-95 transition-transform"
                  >
                    <span className="truncate max-w-[230px] text-[#fcd34d]">
                      {beaconTarget.label}
                    </span>
                    {distanceMeters !== null && (
                      <span className="shrink-0 font-mono text-[11px] text-white/85 tabular-nums">
                        · {distanceMeters} m
                      </span>
                    )}
                  </button>
                ) : (
                  activeMission && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        audio.playTap();
                        setFullMapOpen(true);
                      }}
                      className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#4ade80]/50 bg-[#10291b]/90 px-3 py-1.5 text-xs font-semibold text-[#dcfce7] active:scale-95 transition-transform"
                    >
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#4ade80]" />
                      <span className="truncate max-w-[240px]">
                        {activeMission.title}
                      </span>
                    </button>
                  )
                )}
                <p className="text-[10px] text-white/70 drop-shadow">
                  {roomCode} · {peers.length + 1} warga · {customRoads.length} gang ·{' '}
                  {customBuildings.length} bangunan
                </p>
              </div>
            )}

            {/* One-Handed Portrait Controls */}
            {!dialogue && !phoneOpen && !miniGame && !fullMapOpen && !reviewOpen && !editingBuilding && !balaiOpen && !activeBoardGame && (
              <TouchControls
                onJoystick={(x, y) => engineRef.current?.setJoystick(x, y)}
                onSprint={(active) => engineRef.current?.setSprint(active)}
                onAction={triggerInteraction}
                onPunch={() => {
                  audio.unlock();
                  audio.playPunch();
                  engineRef.current?.triggerPunch();
                }}
                onSlide={() => {
                  audio.unlock();
                  audio.playSlide();
                  engineRef.current?.triggerSlide();
                }}
                onOpenPhone={handleOpenPhone}
                activePrompt={activePrompt}
                unreadWa={unreadWa}
                phoneAlertPulse={phoneAlertPulse}
              />
            )}

            {/* Incoming Balai RT Game Invite banner (outside modal) */}
            {incomingGameInvite && !balaiOpen && !activeBoardGame && (
              <div className="pointer-events-auto absolute inset-x-3 top-[92px] z-35 rounded-2xl border border-[#eab308]/60 bg-[#2b2410]/95 p-3 shadow-xl">
                <p className="text-xs font-bold text-[#fde047]">
                  Tantangan {incomingGameInvite.game === 'karambol' ? 'Karambol' : 'Catur'} dari{' '}
                  {incomingGameInvite.fromName}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      audio.playTap();
                      mpRef.current?.sendGameAccept(incomingGameInvite.inviteId);
                    }}
                    className="flex-1 rounded-lg bg-[#eab308] px-3 py-1.5 text-xs font-bold text-[#12161c]"
                  >
                    Terima
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      mpRef.current?.sendGameDecline(incomingGameInvite.inviteId);
                      setIncomingGameInvite(null);
                    }}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80"
                  >
                    Tolak
                  </button>
                </div>
              </div>
            )}

            {balaiOpen && (
              <BalaiRtModal
                balaiLabel={mapData.anchors.balai_rt?.label || 'Balai RT'}
                peers={peers}
                chatMessages={chatMessages}
                selfClientId={clientIdRef.current}
                incomingInvite={incomingGameInvite}
                waitingInviteTo={waitingInviteTo}
                onSendChat={handleSendChat}
                onStartBot={(game) => {
                  audio.unlock();
                  audio.playTap();
                  setBalaiOpen(false);
                  setIncomingBoardAction(null);
                  setActiveBoardGame({
                    game,
                    mode: 'bot',
                    mySeat: 0,
                    opponentName: game === 'karambol' ? 'Bot Karambol' : 'Bot Catur',
                  });
                }}
                onInvitePeer={(game, peerId, peerName) => {
                  audio.unlock();
                  audio.playTap();
                  setWaitingInviteTo(peerId);
                  mpRef.current?.sendGameInvite(game, peerId);
                  showToast({
                    title: 'Undangan terkirim',
                    body: `Menunggu ${peerName} menerima ${game === 'karambol' ? 'Karambol' : 'Catur'}.`,
                    tone: 'info',
                  });
                }}
                onAcceptInvite={(invite) => {
                  audio.unlock();
                  audio.playTap();
                  mpRef.current?.sendGameAccept(invite.inviteId);
                }}
                onDeclineInvite={(invite) => {
                  mpRef.current?.sendGameDecline(invite.inviteId);
                  setIncomingGameInvite(null);
                }}
                onTriggerThreat={() => {
                  setBalaiOpen(false);
                  engineRef.current?.spawnTroublemaker();
                }}
                onClose={() => setBalaiOpen(false)}
              />
            )}

            {activeBoardGame && (
              <div className="absolute inset-0 z-45 flex items-center justify-center bg-black/85 p-2">
                {activeBoardGame.game === 'karambol' ? (
                  <KarambolGame
                    mode={activeBoardGame.mode}
                    playerName={playerName.trim() || ROLES_BY_ID[role].label}
                    opponentName={activeBoardGame.opponentName}
                    mySeat={activeBoardGame.mySeat}
                    incomingAction={incomingBoardAction}
                    onSendAction={(action) => {
                      if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                        mpRef.current?.sendGameAction(activeBoardGame.matchId, action);
                      }
                    }}
                    onFinish={(won) => {
                      if (won) {
                        audio.playCoin();
                        applyDelta({ guyub: 8, dompet: 15000 });
                        showToast({
                          title: 'Menang Karambol!',
                          body: 'Guyub +8 · Dompet +Rp 15rb',
                          tone: 'good',
                        });
                      } else {
                        showToast({
                          title: 'Kalah tipis!',
                          body: 'Coba tarik striker lebih mantap di ronde berikutnya.',
                          tone: 'info',
                        });
                      }
                    }}
                    onClose={() => {
                      if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                        mpRef.current?.sendGameLeave(activeBoardGame.matchId);
                      }
                      setActiveBoardGame(null);
                      setIncomingBoardAction(null);
                    }}
                  />
                ) : (
                  <CaturGame
                    mode={activeBoardGame.mode}
                    playerName={playerName.trim() || ROLES_BY_ID[role].label}
                    opponentName={activeBoardGame.opponentName}
                    mySeat={activeBoardGame.mySeat}
                    incomingAction={incomingBoardAction}
                    onSendAction={(action) => {
                      if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                        mpRef.current?.sendGameAction(activeBoardGame.matchId, action);
                      }
                    }}
                    onFinish={(won) => {
                      if (won) {
                        audio.playCoin();
                        applyDelta({ guyub: 8, dompet: 15000 });
                        showToast({
                          title: 'Skakmat! Menang Catur!',
                          body: 'Guyub +8 · Dompet +Rp 15rb',
                          tone: 'good',
                        });
                      } else {
                        showToast({
                          title: 'Permainan Catur selesai',
                          body: 'Mantap! Tantang ulang di meja Balai RT.',
                          tone: 'info',
                        });
                      }
                    }}
                    onClose={() => {
                      if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                        mpRef.current?.sendGameLeave(activeBoardGame.matchId);
                      }
                      setActiveBoardGame(null);
                      setIncomingBoardAction(null);
                    }}
                  />
                )}
              </div>
            )}

            {fullMapOpen && (
              <FullMapModal
                map={mapData}
                overrides={effectiveOverrides}
                customRoads={customRoads}
                customBuildings={customBuildings}
                pendingBuildingIds={pendingBuildingIds}
                loadingOsm={loadingOsm}
                onSelectBuilding={(b) => {
                  audio.playTap();
                  setEditingBuilding(b);
                }}
                onChangeCenter={handleRefreshOsm}
                onCreateCustomRoad={handleCreateCustomRoad}
                onDeleteCustomRoad={handleDeleteCustomRoad}
                onCreateCustomBuilding={handleCreateCustomBuilding}
                onUpdateCustomBuilding={handleUpdateCustomBuilding}
                onDeleteCustomBuilding={handleDeleteCustomBuilding}
                onResetWorld={handleResetWorld}
                playerX={telemetry.x}
                playerZ={telemetry.z}
                playerYaw={telemetry.yaw}
                beaconTarget={beaconTarget}
                gotCleaned={gotCleaned}
                rondaVisited={rondaVisited}
                objectiveText={beaconTarget?.label ?? activeMission?.title ?? 'Bangun RT 1 / RW 5'}
                distanceMeters={distanceMeters}
                initialBuildTarget={mapInitialTarget}
                onClose={() => {
                  setFullMapOpen(false);
                  setMapInitialTarget(null);
                }}
              />
            )}

            {reviewOpen && (
              <AdminReviewModal
                map={mapData}
                proposals={proposals}
                adminStatus={adminStatus}
                loadingOsm={loadingOsm}
                onClaimAdmin={handleClaimAdmin}
                onLoginAdmin={handleLoginAdmin}
                onLogoutAdmin={handleLogoutAdmin}
                onReviewProposal={handleReviewProposal}
                onRefreshOsm={handleRefreshOsm}
                onClose={() => setReviewOpen(false)}
              />
            )}

            {editingBuilding && (
              <AdminBuildingModal
                building={editingBuilding}
                existing={overrides[editingBuilding.id]}
                submitting={submittingProposal}
                onSaveDirect={handleSaveOverrideDirect}
                onResetDirect={handleResetOverrideAdmin}
                onClose={() => setEditingBuilding(null)}
              />
            )}

            {miniGame && (
              <MiniGameBar
                miniGame={miniGame}
                onTap={handleMiniGameTap}
                onCancel={() => setMiniGame(null)}
              />
            )}

            {dialogue && (
              <DialoguePanel
                session={dialogue}
                dompet={dompet}
                onSelect={handleSelectDialogueChoice}
                onClose={() => setDialogue(null)}
              />
            )}

            {phoneOpen && (
              <PhoneDrawer
                messages={messages}
                missions={missions}
                chatMessages={chatMessages}
                roomCode={roomCode}
                onlineCount={peers.length + 1}
                mpConnected={mpConnected}
                selfClientId={clientIdRef.current}
                guyub={guyub}
                ghibah={ghibah}
                dompet={dompet}
                kasRT01={kasRT01}
                roleLabel={
                  playerName.trim()
                    ? `${playerName.trim()} · ${roleProfile.label}`
                    : roleProfile.label
                }
                buildOrders={getBuildOrders(worldFacilities)}
                monthNumber={getMonthFromDay(day)}
                dayInMonth={getDayInMonth(day)}
                monthlyDuesAmount={calculateMonthlyRtDues(dompet)}
                duesPaidThisMonth={duesPaidMonth >= getMonthFromDay(day)}
                facilityLevels={facilityLevels}
                onDonateToKasRt={handleDonateToKasRt}
                onUpgradeFacility={handleUpgradeFacility}
                onPayMonthlyDues={handlePayMonthlyDues}
                onStartBuildTarget={handleOpenBuildTargetFromPhone}
                onReply={handleReplyWa}
                onSendChat={handleSendChat}
                onClose={() => setPhoneOpen(false)}
              />
            )}
          </>
        )}

        {/* Day Summary Modal */}
        {screen === 'summary' && summaryData && (
          <DaySummaryModal
            summary={summaryData}
            onNextDay={() =>
              startDay(role, day + 1, {
                role,
                playerName: playerName.trim(),
                day: day + 1,
                guyub,
                ghibah,
                dompet,
                kasRT01,
                totalMissionsDone: totalStatsRef.current.missions,
                totalJulidSurvived: totalStatsRef.current.julid,
              })
            }
            onChangeRole={() => setScreen('title')}
          />
        )}
      </div>
      </div>
    </div>
  );
}
