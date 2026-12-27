import {
  AdminStatus,
  BuildingKind,
  BuildingOverride,
  BuildingProposal,
  CustomBuilding,
  CustomRoad,
  FacilityLevels,
  LandmarkAnchor,
  MapBuilding,
  MapDataset,
  MapRoad,
  Vec2,
} from './types';
import { DINOYO_REAL_ROADS_SNAPSHOT } from './dinoyoRoadsSnapshot';
import { DINOYO_REAL_BUILDINGS_SNAPSHOT } from './dinoyoPlacesSnapshot';

// Gang Masjid & Gang 18 (Gg. 14A / Gang Majsid) corridor, RT 01 / RW 05 Kelurahan Dinoyo, Lowokwaru, Kota Malang
export const DINOYO_CENTER_DEFAULT = { lat: -7.93765, lon: 112.60615 };

export const DINOYO_ANCHORS: Record<LandmarkAnchor['id'], LandmarkAnchor> = {
  lapangan: { id: 'lapangan', label: 'Lapangan Mini', x: 0, z: 4, rotY: 0 },
  rumah_pemain: { id: 'rumah_pemain', label: 'Rumah Anda', x: -16, z: -12, rotY: 0 },
  warung_sri: { id: 'warung_sri', label: 'Warung Mba Sri', x: -15, z: 12, rotY: Math.PI / 2 },
  poskamling: { id: 'poskamling', label: 'Poskamling RT 01', x: 14, z: -11, rotY: 0 },
  musala: { id: 'musala', label: 'Musala Al-Ikhlas', x: 18, z: 14, rotY: -Math.PI / 2 },
  balai_rt: { id: 'balai_rt', label: 'Balai RT 01', x: -6, z: 14, rotY: 0 },
  got_1: { id: 'got_1', label: 'Got Gang Utara', x: -5, z: -15, rotY: 0 },
  got_2: { id: 'got_2', label: 'Got Perempatan', x: 6, z: -15, rotY: 0 },
  got_3: { id: 'got_3', label: 'Got Ujung Timur', x: 24, z: -6, rotY: 0 },
  ronda_1: { id: 'ronda_1', label: 'Portal Barat', x: -25, z: 2, rotY: 0 },
  ronda_2: { id: 'ronda_2', label: 'Pertigaan Utara', x: 0, z: -22, rotY: 0 },
  ronda_3: { id: 'ronda_3', label: 'Ujung Selatan', x: 8, z: 24, rotY: 0 },
  jemuran: { id: 'jemuran', label: 'Jemuran Teras', x: -12, z: -9, rotY: 0 },
  paket_cod: { id: 'paket_cod', label: 'Pagar Bu Nora', x: -9, z: 15, rotY: 0 },
  bola_nyasar: { id: 'bola_nyasar', label: 'Halaman Timur', x: 20, z: 4, rotY: 0 },
  lampu_gang: { id: 'lampu_gang', label: 'Tiang Lampu Gang', x: -2, z: -2, rotY: 0 },
};

function rectPoly(cx: number, cz: number, w: number, d: number): Vec2[] {
  const hw = w / 2;
  const hd = d / 2;
  return [
    { x: cx - hw, z: cz - hd },
    { x: cx + hw, z: cz - hd },
    { x: cx + hw, z: cz + hd },
    { x: cx - hw, z: cz + hd },
  ];
}

const WALL_PALETTE = [0xe8dfd1, 0xd8e2dc, 0xf2e3c6, 0xdfe4ea, 0xe9d8c7, 0xd4e4e7, 0xf0ddd2];
const ROOF_PALETTE = [0xa14d3a, 0x8f4332, 0xb55d43, 0x7d3d30, 0x9c553b];

function shiftSnapshotRoads(center: { lat: number; lon: number }): MapRoad[] {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((DINOYO_CENTER_DEFAULT.lat * Math.PI) / 180);
  const dx = (DINOYO_CENTER_DEFAULT.lon - center.lon) * lonScale;
  const dz = -(DINOYO_CENTER_DEFAULT.lat - center.lat) * latScale;
  if (Math.hypot(dx, dz) > 350) return [];
  return DINOYO_REAL_ROADS_SNAPSHOT.map((r) => ({
    ...r,
    points: r.points.map((p) => ({
      x: Math.round((p.x + dx) * 100) / 100,
      z: Math.round((p.z + dz) * 100) / 100,
    })),
  }));
}

function shiftSnapshotBuildings(center: { lat: number; lon: number }): MapBuilding[] {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((DINOYO_CENTER_DEFAULT.lat * Math.PI) / 180);
  const dx = (DINOYO_CENTER_DEFAULT.lon - center.lon) * lonScale;
  const dz = -(DINOYO_CENTER_DEFAULT.lat - center.lat) * latScale;
  if (Math.hypot(dx, dz) > 350) return [];
  return DINOYO_REAL_BUILDINGS_SNAPSHOT.map((b, idx) => ({
    ...b,
    cx: Math.round((b.cx + dx) * 100) / 100,
    cz: Math.round((b.cz + dz) * 100) / 100,
    polygon: b.polygon.map((p) => ({
      x: Math.round((p.x + dx) * 100) / 100,
      z: Math.round((p.z + dz) * 100) / 100,
    })),
    wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
    roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
  }));
}

export function createEmptyMapDataset(
  center: { lat: number; lon: number } = DINOYO_CENTER_DEFAULT
): MapDataset {
  const snapBuildings = shiftSnapshotBuildings(center);
  return {
    source: snapBuildings.length > 0 ? 'osm_live' : 'custom_empty',
    attribution: '© OpenStreetMap contributors · Peta asli',
    center: { ...center },
    radius: 290,
    roads: shiftSnapshotRoads(center),
    buildings: snapBuildings,
    anchors: { ...DINOYO_ANCHORS },
    fetchedAt: Date.now(),
  };
}

export function buildRotatedBuildingPolygon(
  cx: number,
  cz: number,
  width: number,
  depth: number,
  rotDeg: number
): Vec2[] {
  const hw = width / 2;
  const hd = depth / 2;
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Vec2[] = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];
  return corners.map((c) => ({
    x: Math.round((cx + c.x * cos - c.z * sin) * 100) / 100,
    z: Math.round((cz + c.x * sin + c.z * cos) * 100) / 100,
  }));
}

export function createDinoyoFallbackMap(): MapDataset {
  const roads: MapRoad[] = [
    {
      id: 'jl_mt_haryono',
      name: 'Jl. MT. Haryono (Dinoyo)',
      kind: 'secondary',
      width: 7.5,
      points: [
        { x: -46, z: 25 },
        { x: 0, z: 25 },
        { x: 46, z: 25 },
      ],
    },
    {
      id: 'gang_anggrek',
      name: 'Gang RT 01 / RW 05',
      kind: 'residential',
      width: 5.2,
      points: [
        { x: -38, z: -15 },
        { x: 0, z: -15 },
        { x: 26, z: -15 },
        { x: 26, z: 25 },
      ],
    },
    {
      id: 'gang_utama',
      name: 'Gang Dinoyo Tengah',
      kind: 'residential',
      width: 5.4,
      points: [
        { x: -32, z: 2 },
        { x: 26, z: 2 },
      ],
    },
    {
      id: 'gang_barat',
      name: 'Jl. MT. Haryono Gg. 18',
      kind: 'service',
      width: 4.5,
      points: [
        { x: -24, z: -26 },
        { x: -24, z: 25 },
      ],
    },
    {
      id: 'gang_tengah_ns',
      name: 'Jl. MT. Haryono Gg. Masjid',
      kind: 'service',
      width: 4.2,
      points: [
        { x: 0, z: -26 },
        { x: 0, z: 25 },
      ],
    },
  ];

  const houseSpecs: Array<[string, number, number, number, number, number, string?]> = [
    ['h_player', -16, -21, 9, 6.5, 3.8, 'Rumah Warga 1'],
    ['h_north_1', -7, -23, 7.5, 6, 3.6],
    ['h_north_2', 9, -23, 9, 6, 4.1],
    ['h_north_3', 20, -23, 8, 6, 3.7],
    ['h_west_1', -32, -8, 7.5, 8.5, 4.2],
    ['h_west_2', -32, 10, 8, 8, 3.9],
    ['h_west_3', -32, -21, 7.5, 6.5, 3.5],
    ['h_mid_w', -13, -6, 8, 6.5, 3.9],
    ['h_bu_loloh', 7, -6, 7.5, 6.5, 3.7, 'Rumah Bu Loloh'],
    ['h_bu_nora', -10, 14, 7.5, 6.5, 4.3, 'Rumah Bu Nora'],
    ['h_east_1', 34, -10, 8.5, 8.5, 4.0],
    ['h_east_2', 34, 4, 8.5, 9, 3.8],
    ['h_east_3', 34, 16, 8, 7, 4.4],
    ['h_south_1', -18, 34, 9, 7, 4.2],
    ['h_south_2', -6, 34, 8.5, 7, 3.9],
    ['h_south_3', 7, 34, 9, 7, 4.5],
    ['h_south_4', 20, 34, 9, 7, 3.8],
    ['h_south_w', -33, 34, 9, 7, 4.0],
    ['h_south_e', 34, 34, 9, 7, 4.2],
  ];

  const buildings: MapBuilding[] = houseSpecs.map(([id, cx, cz, w, d, h, name], idx) => ({
    id,
    name,
    height: h,
    polygon: rectPoly(cx, cz, w, d),
    cx,
    cz,
    wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
    roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
  }));

  return {
    source: 'osm_live',
    attribution: '© OpenStreetMap contributors',
    center: DINOYO_CENTER_DEFAULT,
    radius: 290,
    roads: DINOYO_REAL_ROADS_SNAPSHOT.length > 0 ? DINOYO_REAL_ROADS_SNAPSHOT : roads,
    buildings:
      DINOYO_REAL_BUILDINGS_SNAPSHOT.length > 0
        ? shiftSnapshotBuildings(DINOYO_CENTER_DEFAULT)
        : buildings,
    anchors: { ...DINOYO_ANCHORS },
  };
}

export function applyOverridesToAnchors(
  base: MapDataset,
  overrides: Record<string, BuildingOverride>
): MapDataset {
  const anchors: Record<LandmarkAnchor['id'], LandmarkAnchor> = {
    ...DINOYO_ANCHORS,
    ...base.anchors,
  };

  for (const b of base.buildings) {
    const ov = overrides[b.id];
    if (!ov) continue;
    if (ov.kind === 'poskamling') {
      anchors.poskamling = {
        ...anchors.poskamling,
        label: ov.label || 'Pos Kamling',
        x: b.cx,
        z: b.cz,
      };
    } else if (ov.kind === 'warung') {
      anchors.warung_sri = {
        ...anchors.warung_sri,
        label: ov.label || 'Warung Kampung',
        x: b.cx,
        z: b.cz,
      };
    } else if (ov.kind === 'musala') {
      anchors.musala = {
        ...anchors.musala,
        label: ov.label || 'Musala',
        x: b.cx,
        z: b.cz,
      };
    } else if (ov.kind === 'balai_rt') {
      anchors.balai_rt = {
        ...anchors.balai_rt,
        label: ov.label || 'Balai RT',
        x: b.cx,
        z: b.cz,
      };
    } else if (ov.kind === 'rumah_pemain') {
      anchors.rumah_pemain = {
        ...anchors.rumah_pemain,
        label: ov.label || 'Rumah Anda',
        x: b.cx,
        z: b.cz,
      };
      anchors.jemuran = {
        ...anchors.jemuran,
        x: b.cx + 3.2,
        z: b.cz + 3.2,
      };
    }
  }

  return { ...base, anchors };
}

export function mergeCustomRoadsIntoMap(
  base: MapDataset,
  customRoads: CustomRoad[]
): MapDataset {
  if (!customRoads || customRoads.length === 0) return base;
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((base.center.lat * Math.PI) / 180);

  const projected: MapRoad[] = [];
  for (const cr of customRoads) {
    if (!Array.isArray(cr.points) || cr.points.length < 2) continue;
    const pts: Vec2[] = cr.points.map((pt) => ({
      x: Math.round((pt.lon - base.center.lon) * lonScale * 100) / 100,
      z: Math.round(-(pt.lat - base.center.lat) * latScale * 100) / 100,
    }));
    // Keep custom roads that intersect or lie near the loaded neighborhood
    const nearCenter = pts.some((p) => Math.abs(p.x) <= 220 && Math.abs(p.z) <= 220);
    if (!nearCenter) continue;
    projected.push({
      id: cr.id,
      name: cr.name,
      kind: 'custom_gang',
      width: Math.min(9, Math.max(3.5, cr.width || 5.6)),
      points: pts,
    });
  }

  if (projected.length === 0) return base;
  const existingIds = new Set(base.roads.map((r) => r.id));
  const mergedRoads = [
    ...base.roads,
    ...projected.filter((r) => !existingIds.has(r.id)),
  ];
  return { ...base, roads: mergedRoads };
}

export function deriveOverridesFromCustomBuildings(
  customBuildings: CustomBuilding[]
): Record<string, BuildingOverride> {
  const map: Record<string, BuildingOverride> = {};
  for (const cb of customBuildings) {
    map[cb.id] = {
      buildingId: cb.id,
      label: cb.label,
      kind: cb.kind,
      ...(cb.imageUrl ? { imageUrl: cb.imageUrl } : {}),
    };
  }
  return map;
}

export function mergeCustomBuildingsIntoMap(
  base: MapDataset,
  customBuildings: CustomBuilding[]
): MapDataset {
  if (!customBuildings || customBuildings.length === 0) return base;
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((base.center.lat * Math.PI) / 180);

  const projected: MapBuilding[] = [];
  const anchors: Record<LandmarkAnchor['id'], LandmarkAnchor> = {
    ...DINOYO_ANCHORS,
    ...base.anchors,
  };

  customBuildings.forEach((cb, idx) => {
    const cx = Math.round((cb.lon - base.center.lon) * lonScale * 100) / 100;
    const cz = Math.round(-(cb.lat - base.center.lat) * latScale * 100) / 100;
    if (Math.abs(cx) > 220 || Math.abs(cz) > 220) return;

    const w = Math.min(24, Math.max(3, cb.width || 8.5));
    const d = Math.min(24, Math.max(0.6, cb.depth || 7));
    const h = Math.min(16, Math.max(2.8, cb.height || 4.2));
    const rotDeg = Number.isFinite(cb.rotDeg) ? cb.rotDeg : 0;

    projected.push({
      id: cb.id,
      name: cb.label || undefined,
      height: h,
      polygon: buildRotatedBuildingPolygon(cx, cz, w, d, rotDeg),
      cx,
      cz,
      wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
      roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
    });

    if (cb.kind === 'poskamling') {
      anchors.poskamling = { ...anchors.poskamling, label: cb.label || 'Poskamling', x: cx, z: cz };
    } else if (cb.kind === 'warung') {
      anchors.warung_sri = { ...anchors.warung_sri, label: cb.label || 'Warung', x: cx, z: cz };
    } else if (cb.kind === 'musala') {
      anchors.musala = { ...anchors.musala, label: cb.label || 'Masjid / Musala', x: cx, z: cz };
    } else if (cb.kind === 'balai_rt') {
      anchors.balai_rt = { ...anchors.balai_rt, label: cb.label || 'Balai RT', x: cx, z: cz };
    } else if (cb.kind === 'rumah_pemain') {
      anchors.rumah_pemain = { ...anchors.rumah_pemain, label: cb.label || 'Rumah Anda', x: cx, z: cz };
      anchors.jemuran = { ...anchors.jemuran, x: cx + 3.4, z: cz + 3.4 };
    }
  });

  const existingIds = new Set(base.buildings.map((b) => b.id));
  return {
    ...base,
    buildings: [...base.buildings, ...projected.filter((b) => !existingIds.has(b.id))],
    anchors,
  };
}

const OSM_CACHE_KEY = 'warga_dinoyo_osm_cache_v5';
const OVERRIDES_STORAGE_KEY = 'warga_dinoyo_building_overrides_v1';
const CUSTOM_ROADS_STORAGE_KEY = 'warga_dinoyo_custom_roads_v1';
const CUSTOM_BUILDINGS_STORAGE_KEY = 'warga_dinoyo_custom_buildings_v1';
const FACILITY_LEVELS_STORAGE_KEY = 'warga_dinoyo_facility_levels_v1';

export function loadLocalOverrides(): Record<string, BuildingOverride> {
  try {
    const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, BuildingOverride>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function loadBuildingOverrides(): Promise<Record<string, BuildingOverride>> {
  const local = loadLocalOverrides();
  try {
    const res = await fetch('/api/osm/overrides');
    if (res.ok) {
      const json = (await res.json()) as { overrides?: Record<string, BuildingOverride> };
      if (json.overrides && Object.keys(json.overrides).length > 0) {
        const merged = { ...local, ...json.overrides };
        try {
          localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      }
    }
  } catch {
    // ignore offline
  }
  return local;
}

export function saveLocalOverridesCache(overrides: Record<string, BuildingOverride>): void {
  try {
    localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore
  }
}

export async function fetchBuildingProposals(): Promise<BuildingProposal[]> {
  try {
    const res = await fetch('/api/osm/proposals');
    if (!res.ok) return [];
    const json = (await res.json()) as { proposals?: BuildingProposal[] };
    return Array.isArray(json.proposals) ? json.proposals : [];
  } catch {
    return [];
  }
}

export async function submitBuildingProposal(input: {
  buildingId: string;
  currentLabel?: string;
  proposedLabel: string;
  proposedKind: BuildingKind;
  reason?: string;
  submittedBy: string;
}): Promise<{ ok: true; proposal: BuildingProposal; proposals: BuildingProposal[] } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/osm/proposals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      proposal?: BuildingProposal;
      proposals?: BuildingProposal[];
    };
    if (!res.ok || !json.proposal || !Array.isArray(json.proposals)) {
      return { ok: false, error: json.error || 'Gagal mengirim usulan.' };
    }
    return { ok: true, proposal: json.proposal, proposals: json.proposals };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function fetchAdminStatus(token: string | null): Promise<AdminStatus> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/admin/status', { headers });
    if (!res.ok) {
      return { configured: true, source: 'env', authenticated: false };
    }
    return (await res.json()) as AdminStatus;
  } catch {
    return { configured: true, source: 'env', authenticated: false };
  }
}

export async function claimAdminPassword(
  password: string
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/admin/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const json = (await res.json()) as { ok?: boolean; token?: string; error?: string };
    if (!res.ok || !json.token) {
      return { ok: false, error: json.error || 'Gagal membuat password Admin.' };
    }
    return { ok: true, token: json.token };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function loginAdmin(
  password: string
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const json = (await res.json()) as { ok?: boolean; token?: string; error?: string };
    if (!res.ok || !json.token) {
      return { ok: false, error: json.error || 'Password Admin salah.' };
    }
    return { ok: true, token: json.token };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function logoutAdmin(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // ignore
  }
}

export async function reviewBuildingProposal(
  token: string,
  proposalId: string,
  action: 'approve' | 'reject',
  adminNote?: string
): Promise<
  | {
      ok: true;
      proposal: BuildingProposal;
      overrides: Record<string, BuildingOverride>;
      proposals: BuildingProposal[];
    }
  | { ok: false; error: string; unauthorized?: boolean }
> {
  try {
    const res = await fetch(`/api/osm/proposals/${encodeURIComponent(proposalId)}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action, adminNote }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      proposal?: BuildingProposal;
      overrides?: Record<string, BuildingOverride>;
      proposals?: BuildingProposal[];
    };
    if (!res.ok || !json.proposal || !json.overrides || !Array.isArray(json.proposals)) {
      return {
        ok: false,
        error: json.error || 'Gagal memproses usulan.',
        unauthorized: res.status === 401,
      };
    }
    saveLocalOverridesCache(json.overrides);
    return {
      ok: true,
      proposal: json.proposal,
      overrides: json.overrides,
      proposals: json.proposals,
    };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function saveBuildingOverrideDirect(input: {
  buildingId: string;
  label: string;
  kind: BuildingKind;
}): Promise<
  | { ok: true; override: BuildingOverride; overrides: Record<string, BuildingOverride> }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch(`/api/osm/overrides/${encodeURIComponent(input.buildingId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: input.label, kind: input.kind }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      override?: BuildingOverride;
      overrides?: Record<string, BuildingOverride>;
    };
    if (!res.ok || !json.override || !json.overrides) {
      return { ok: false, error: json.error || 'Gagal menyimpan label bangunan.' };
    }
    saveLocalOverridesCache(json.overrides);
    return { ok: true, override: json.override, overrides: json.overrides };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function resetBuildingOverrideAdmin(
  token: string | null,
  buildingId: string
): Promise<
  | { ok: true; overrides: Record<string, BuildingOverride> }
  | { ok: false; error: string; unauthorized?: boolean }
> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`/api/osm/overrides/${encodeURIComponent(buildingId)}`, {
      method: 'DELETE',
      headers,
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      overrides?: Record<string, BuildingOverride>;
    };
    if (!res.ok || !json.overrides) {
      return {
        ok: false,
        error: json.error || 'Gagal mereset bangunan.',
        unauthorized: res.status === 401,
      };
    }
    saveLocalOverridesCache(json.overrides);
    return { ok: true, overrides: json.overrides };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

function roomQuery(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase();
  return `?room=${encodeURIComponent(code || 'DINOYO-RT01')}`;
}

function roomRoadsKey(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase() || 'DINOYO-RT01';
  return `${CUSTOM_ROADS_STORAGE_KEY}_${code}`;
}

function roomBuildingsKey(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase() || 'DINOYO-RT01';
  return `${CUSTOM_BUILDINGS_STORAGE_KEY}_${code}`;
}

export function loadLocalCustomRoads(room?: string): CustomRoad[] {
  try {
    const raw =
      localStorage.getItem(roomRoadsKey(room)) ?? localStorage.getItem(CUSTOM_ROADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomRoad[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomRoads(roads: CustomRoad[], room?: string): void {
  try {
    localStorage.setItem(roomRoadsKey(room), JSON.stringify(roads));
  } catch {
    // ignore
  }
}

export async function fetchCustomRoads(room?: string): Promise<CustomRoad[]> {
  try {
    const res = await fetch(`/api/osm/custom-roads${roomQuery(room)}`);
    if (res.ok) {
      const json = (await res.json()) as { roads?: CustomRoad[] };
      if (Array.isArray(json.roads)) {
        saveLocalCustomRoads(json.roads, room);
        return json.roads;
      }
    }
  } catch {
    // offline fallback
  }
  return loadLocalCustomRoads(room);
}

export async function createCustomRoad(
  input: {
    name: string;
    width?: number;
    points: Array<{ lat: number; lon: number }>;
  },
  room?: string
): Promise<{ ok: true; road: CustomRoad; roads: CustomRoad[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/osm/custom-roads${roomQuery(room)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, room }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      road?: CustomRoad;
      roads?: CustomRoad[];
    };
    if (!res.ok || !json.road || !Array.isArray(json.roads)) {
      return { ok: false, error: json.error || 'Gagal menyimpan gang/jalan.' };
    }
    saveLocalCustomRoads(json.roads, room);
    return { ok: true, road: json.road, roads: json.roads };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function deleteCustomRoad(
  id: string,
  room?: string
): Promise<{ ok: true; roads: CustomRoad[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/osm/custom-roads/${encodeURIComponent(id)}${roomQuery(room)}`, {
      method: 'DELETE',
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      roads?: CustomRoad[];
    };
    if (!res.ok || !Array.isArray(json.roads)) {
      return { ok: false, error: json.error || 'Gagal menghapus gang/jalan.' };
    }
    saveLocalCustomRoads(json.roads, room);
    return { ok: true, roads: json.roads };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export function loadLocalCustomBuildings(room?: string): CustomBuilding[] {
  try {
    const raw =
      localStorage.getItem(roomBuildingsKey(room)) ??
      localStorage.getItem(CUSTOM_BUILDINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomBuilding[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomBuildings(buildings: CustomBuilding[], room?: string): void {
  try {
    localStorage.setItem(roomBuildingsKey(room), JSON.stringify(buildings));
  } catch {
    // ignore
  }
}

export async function fetchCustomBuildings(room?: string): Promise<CustomBuilding[]> {
  try {
    const res = await fetch(`/api/osm/custom-buildings${roomQuery(room)}`);
    if (res.ok) {
      const json = (await res.json()) as { buildings?: CustomBuilding[] };
      if (Array.isArray(json.buildings)) {
        saveLocalCustomBuildings(json.buildings, room);
        return json.buildings;
      }
    }
  } catch {
    // offline fallback
  }
  return loadLocalCustomBuildings(room);
}

export async function createCustomBuilding(
  input: {
    label: string;
    kind: BuildingKind;
    lat: number;
    lon: number;
    width?: number;
    depth?: number;
    height?: number;
    rotDeg?: number;
    imageUrl?: string;
  },
  room?: string
): Promise<
  { ok: true; building: CustomBuilding; buildings: CustomBuilding[] } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`/api/osm/custom-buildings${roomQuery(room)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, room }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      building?: CustomBuilding;
      buildings?: CustomBuilding[];
    };
    if (!res.ok || !json.building || !Array.isArray(json.buildings)) {
      return { ok: false, error: json.error || 'Gagal menyimpan bangunan.' };
    }
    saveLocalCustomBuildings(json.buildings, room);
    return { ok: true, building: json.building, buildings: json.buildings };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function updateCustomBuilding(
  id: string,
  input: Partial<Omit<CustomBuilding, 'id' | 'createdAt'>>,
  room?: string
): Promise<
  { ok: true; building: CustomBuilding; buildings: CustomBuilding[] } | { ok: false; error: string }
> {
  try {
    const res = await fetch(
      `/api/osm/custom-buildings/${encodeURIComponent(id)}${roomQuery(room)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, room }),
      }
    );
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      building?: CustomBuilding;
      buildings?: CustomBuilding[];
    };
    if (!res.ok || !json.building || !Array.isArray(json.buildings)) {
      return { ok: false, error: json.error || 'Gagal memperbarui bangunan.' };
    }
    saveLocalCustomBuildings(json.buildings, room);
    return { ok: true, building: json.building, buildings: json.buildings };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function deleteCustomBuilding(
  id: string,
  room?: string
): Promise<{ ok: true; buildings: CustomBuilding[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `/api/osm/custom-buildings/${encodeURIComponent(id)}${roomQuery(room)}`,
      {
        method: 'DELETE',
      }
    );
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      buildings?: CustomBuilding[];
    };
    if (!res.ok || !Array.isArray(json.buildings)) {
      return { ok: false, error: json.error || 'Gagal menghapus bangunan.' };
    }
    saveLocalCustomBuildings(json.buildings, room);
    return { ok: true, buildings: json.buildings };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function resetCustomWorld(
  room?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/osm/reset-world${roomQuery(room)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room }),
    });
    if (!res.ok) return { ok: false, error: 'Gagal mengosongkan lahan.' };
    saveLocalCustomRoads([], room);
    saveLocalCustomBuildings([], room);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

function clampFacilityLevel(v: unknown): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(3, n));
}

function sanitizeLocalFacilityLevels(raw: unknown): FacilityLevels {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof FacilityLevels, unknown>>;
  return {
    musala: clampFacilityLevel(src.musala),
    poskamling: clampFacilityLevel(src.poskamling),
    jalan: clampFacilityLevel(src.jalan),
    penerangan: clampFacilityLevel(src.penerangan),
    gapura: clampFacilityLevel(src.gapura),
  };
}

function roomFacilitiesKey(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase() || 'DINOYO-RT01';
  return `${FACILITY_LEVELS_STORAGE_KEY}_${code}`;
}

export function loadLocalFacilityLevels(room?: string): FacilityLevels {
  try {
    const raw =
      localStorage.getItem(roomFacilitiesKey(room)) ??
      localStorage.getItem(FACILITY_LEVELS_STORAGE_KEY);
    if (!raw) {
      return { musala: 1, poskamling: 1, jalan: 1, penerangan: 1, gapura: 1 };
    }
    return sanitizeLocalFacilityLevels(JSON.parse(raw));
  } catch {
    return { musala: 1, poskamling: 1, jalan: 1, penerangan: 1, gapura: 1 };
  }
}

export function saveLocalFacilityLevels(levels: FacilityLevels, room?: string): void {
  try {
    localStorage.setItem(
      roomFacilitiesKey(room),
      JSON.stringify(sanitizeLocalFacilityLevels(levels))
    );
  } catch {
    // ignore
  }
}

export async function fetchFacilityLevels(room?: string): Promise<FacilityLevels> {
  try {
    const res = await fetch(`/api/osm/facility-levels${roomQuery(room)}`);
    if (res.ok) {
      const json = (await res.json()) as { facilityLevels?: FacilityLevels };
      if (json.facilityLevels) {
        const clean = sanitizeLocalFacilityLevels(json.facilityLevels);
        saveLocalFacilityLevels(clean, room);
        return clean;
      }
    }
  } catch {
    // offline fallback
  }
  return loadLocalFacilityLevels(room);
}

export async function saveFacilityLevels(
  levels: FacilityLevels,
  room?: string
): Promise<{ ok: true; facilityLevels: FacilityLevels } | { ok: false; error: string }> {
  const clean = sanitizeLocalFacilityLevels(levels);
  saveLocalFacilityLevels(clean, room);
  try {
    const res = await fetch(`/api/osm/facility-levels${roomQuery(room)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, facilityLevels: clean }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      facilityLevels?: FacilityLevels;
    };
    if (!res.ok || !json.facilityLevels) {
      return { ok: false, error: json.error || 'Gagal menyimpan level fasilitas.' };
    }
    const saved = sanitizeLocalFacilityLevels(json.facilityLevels);
    saveLocalFacilityLevels(saved, room);
    return { ok: true, facilityLevels: saved };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function updateRoomCenter(
  lat: number,
  lon: number,
  room?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/rooms/center', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, lat, lon }),
    });
    if (!res.ok) return { ok: false, error: 'Gagal memindahkan pusat ruang RT.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function uploadBillboardImage(
  dataUrl: string
): Promise<{ ok: true; imageUrl: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/uploads/billboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    const json = (await res.json()) as { ok?: boolean; imageUrl?: string; error?: string };
    if (!res.ok || !json.imageUrl) {
      return { ok: false, error: json.error || 'Gagal mengunggah gambar billboard.' };
    }
    return { ok: true, imageUrl: json.imageUrl };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function loadDinoyoMap(
  customCenter?: { lat: number; lon: number },
  force = false
): Promise<MapDataset> {
  const center = customCenter ?? DINOYO_CENTER_DEFAULT;
  const cacheKey = `${OSM_CACHE_KEY}_${center.lat}_${center.lon}`;

  if (!force) {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as MapDataset;
        if (
          parsed &&
          parsed.source === 'osm_live' &&
          Array.isArray(parsed.roads) &&
          Array.isArray(parsed.buildings) &&
          parsed.fetchedAt &&
          Date.now() - parsed.fetchedAt < 24 * 60 * 60 * 1000
        ) {
          return { ...parsed, anchors: { ...DINOYO_ANCHORS } };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const url = `/api/osm/dinoyo?lat=${center.lat}&lon=${center.lon}${force ? '&force=1' : ''}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Proxy failed');
    const json = (await res.json()) as {
      source?: string;
      center?: { lat: number; lon: number };
      radius?: number;
      roads?: MapRoad[];
      buildings?: MapBuilding[];
      fetchedAt?: number;
    };
    if (
      json.source === 'osm_live' &&
      Array.isArray(json.roads) &&
      Array.isArray(json.buildings) &&
      json.buildings.length >= 3
    ) {
      // Keep ALL real OSM buildings faithfully without deleting polygons!
      const realBuildings = json.buildings.map((b, idx) => ({
        ...b,
        wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
        roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
      }));

      const dataset: MapDataset = {
        source: 'osm_live',
        attribution: '© OpenStreetMap contributors',
        center: json.center ?? center,
        radius: Math.max(85, json.radius ?? 135),
        roads: json.roads,
        buildings: realBuildings,
        anchors: { ...DINOYO_ANCHORS },
        fetchedAt: json.fetchedAt ?? Date.now(),
      };
      try {
        localStorage.setItem(cacheKey, JSON.stringify(dataset));
      } catch {
        // ignore quota
      }
      return dataset;
    }
  } catch {
    // Graceful fallback to Dinoyo snapshot
  }

  return createDinoyoFallbackMap();
}

function polyAreaLocal(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i].x * pts[j].z - pts[j].x * pts[i].z;
  }
  return Math.abs(a) * 0.5;
}

function classifyLandmarkClient(
  tags: Record<string, string>,
  area: number
): { landmarkType: NonNullable<MapBuilding['landmarkType']>; suggestedKind?: BuildingKind; height: number } | null {
  if (tags.highway) return null;
  const nameRaw = (tags.name ?? '').trim();
  if (!nameRaw) return null;
  const b = (tags.building ?? '').toLowerCase();
  const a = (tags.amenity ?? '').toLowerCase();
  const s = (tags.shop ?? '').toLowerCase();
  const nm = nameRaw.toLowerCase();
  if (
    b === 'mosque' ||
    nm.includes('masjid') ||
    nm.includes('musala') ||
    nm.includes('mushola') ||
    nm.includes('majsid')
  ) {
    return { landmarkType: 'masjid', suggestedKind: 'musala', height: 6.5 };
  }
  if (nm.includes('dome') && (nm.includes('unisma') || area > 1500)) {
    return { landmarkType: 'dome', height: 16.0 };
  }
  if (s === 'mall' || a === 'mall' || nm.includes('mall dinoyo') || nm.startsWith('mall ')) {
    return { landmarkType: 'mall', height: 13.5 };
  }
  if (a === 'marketplace' || nm.includes('pasar terpadu')) {
    return { landmarkType: 'pasar', height: 8.5 };
  }
  if (a === 'university' || a === 'college' || b === 'university' || nm.includes('unisma') || nm.includes('universitas')) {
    return { landmarkType: 'kampus', height: area > 8000 ? 0.25 : 11.0 };
  }
  if (a === 'hospital' || nm.includes('rumah sakit') || nm.startsWith('rs ')) {
    return { landmarkType: 'kampus', height: 10.5 };
  }
  if (
    a === 'school' ||
    nm.includes('sd negeri') ||
    nm.includes('sma ') ||
    nm.includes('smp ') ||
    nm.includes('pesantren') ||
    nm.includes('madrasah') ||
    nm.includes('wahid hasyim')
  ) {
    return { landmarkType: 'sekolah', height: !b ? 0.25 : 7.5 };
  }
  if (a === 'place_of_worship') {
    return { landmarkType: 'ibadah', height: 7.0 };
  }
  return null;
}

async function fetchOverpassFullDirect(
  center: { lat: number; lon: number }
): Promise<{ roads: MapRoad[]; buildings: MapBuilding[] }> {
  const roadHalf = 0.002;
  const rSouth = (center.lat - roadHalf).toFixed(6);
  const rWest = (center.lon - roadHalf).toFixed(6);
  const rNorth = (center.lat + roadHalf).toFixed(6);
  const rEast = (center.lon + roadHalf).toFixed(6);
  const lmLat = 0.0029;
  const lmLon = 0.0033;
  const lSouth = (center.lat - lmLat).toFixed(6);
  const lWest = (center.lon - lmLon).toFixed(6);
  const lNorth = (center.lat + lmLat).toFixed(6);
  const lEast = (center.lon + lmLon).toFixed(6);
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((center.lat * Math.PI) / 180);
  const allowed = new Set([
    'primary',
    'secondary',
    'tertiary',
    'residential',
    'living_street',
    'service',
    'unclassified',
    'footway',
    'path',
    'pedestrian',
    'track',
    'alley',
    'steps',
  ]);
  const query = `[out:json][timeout:14];(way["highway"](${rSouth},${rWest},${rNorth},${rEast});way["amenity"~"^(place_of_worship|university|college|school|hospital|mall|marketplace)$"](${lSouth},${lWest},${lNorth},${lEast});way["shop"="mall"](${lSouth},${lWest},${lNorth},${lEast});way["building"="mosque"](${lSouth},${lWest},${lNorth},${lEast});way["building"="university"](${lSouth},${lWest},${lNorth},${lEast});way["name"~"masjid|musala|mushola|majsid|unisma|universitas|mall dinoyo|pasar terpadu|sd negeri|pondok pesantren|sma islam|wahid hasyim",i](${lSouth},${lWest},${lNorth},${lEast}););out geom;`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      elements?: Array<{
        type?: string;
        id?: number;
        geometry?: Array<{ lat: number; lon: number }>;
        tags?: Record<string, string>;
      }>;
    };
    const els = Array.isArray(json.elements) ? json.elements : [];
    const roads: MapRoad[] = [];
    const buildings: MapBuilding[] = [];
    const seenNames = new Set<string>();

    for (const el of els) {
      if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
      const tags = el.tags ?? {};
      if (tags.highway) {
        const hw = tags.highway;
        if (!allowed.has(hw)) continue;
        const rawPts = el.geometry.map((g) => ({
          x: Math.round((g.lon - center.lon) * lonScale * 100) / 100,
          z: Math.round(-(g.lat - center.lat) * latScale * 100) / 100,
        }));
        if (!rawPts.some((p) => Math.abs(p.x) <= 210 && Math.abs(p.z) <= 210)) continue;
        const pts = rawPts.filter((p) => Math.abs(p.x) <= 280 && Math.abs(p.z) <= 280);
        if (pts.length < 2) continue;
        const width =
          hw === 'primary' || hw === 'secondary'
            ? 8.0
            : hw === 'tertiary' || hw === 'residential'
              ? 5.2
              : hw === 'service' || hw === 'living_street'
                ? 3.8
                : 2.8;
        roads.push({
          id: `osm_r_${el.id}`,
          name: tags.name ?? (hw === 'footway' || hw === 'path' ? 'Gang Dinoyo' : 'Jalan Dinoyo'),
          kind: hw,
          width,
          points: pts,
        });
      } else if (el.geometry.length >= 4) {
        const poly = el.geometry.map((g) => ({
          x: Math.round((g.lon - center.lon) * lonScale * 100) / 100,
          z: Math.round(-(g.lat - center.lat) * latScale * 100) / 100,
        }));
        const first = poly[0];
        const last = poly[poly.length - 1];
        if (Math.abs(first.x - last.x) < 0.05 && Math.abs(first.z - last.z) < 0.05) {
          poly.pop();
        }
        if (poly.length < 3) continue;
        const cx = Math.round((poly.reduce((s, p) => s + p.x, 0) / poly.length) * 100) / 100;
        const cz = Math.round((poly.reduce((s, p) => s + p.z, 0) / poly.length) * 100) / 100;
        if (Math.hypot(cx, cz) > 330) continue;
        const cls = classifyLandmarkClient(tags, polyAreaLocal(poly));
        if (!cls) continue;
        const cleanName = (tags.name ?? '').trim();
        const key = cleanName.toLowerCase();
        if (seenNames.has(key)) continue;
        seenNames.add(key);
        const idx = buildings.length;
        buildings.push({
          id: `osm_b_${el.id}`,
          name: cleanName,
          height: cls.height,
          polygon: poly,
          cx,
          cz,
          wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
          roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
          landmarkType: cls.landmarkType,
          ...(cls.suggestedKind ? { suggestedKind: cls.suggestedKind } : {}),
        });
      }
    }

    buildings.sort((a, b) => {
      const za = a.height < 1 ? 0 : 1;
      const zb = b.height < 1 ? 0 : 1;
      if (za !== zb) return za - zb;
      return a.cx * a.cx + a.cz * a.cz - (b.cx * b.cx + b.cz * b.cz);
    });

    return { roads: roads.slice(0, 100), buildings };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Load real-world roads + ONLY major reference landmarks (masjid, kampus, mall,
 * pasar, sekolah, dome) so surrounding neighborhood land stays open for building.
 */
export async function loadRealRoadsBase(
  center?: { lat: number; lon: number },
  force = false
): Promise<MapDataset> {
  const targetCenter = center ?? DINOYO_CENTER_DEFAULT;
  const cacheKey = `dinoyo_landmarks_v4_${targetCenter.lat.toFixed(5)}_${targetCenter.lon.toFixed(5)}`;

  if (!force) {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as MapDataset;
        if (
          parsed &&
          Array.isArray(parsed.roads) &&
          Array.isArray(parsed.buildings) &&
          parsed.fetchedAt &&
          Date.now() - parsed.fetchedAt < 24 * 60 * 60 * 1000
        ) {
          return {
            ...parsed,
            source: 'osm_live',
            radius: Math.max(290, parsed.radius ?? 290),
            center: { ...targetCenter },
            anchors: { ...DINOYO_ANCHORS },
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  const saveCache = (ds: MapDataset) => {
    try {
      localStorage.setItem(cacheKey, JSON.stringify(ds));
    } catch {
      // ignore quota
    }
  };

  // 1. Fast server proxy (roads + major landmarks via `out geom;`)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    const url = `/api/osm/dinoyo?lat=${targetCenter.lat}&lon=${targetCenter.lon}${force ? '&force=1' : ''}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        source?: string;
        radius?: number;
        roads?: MapRoad[];
        buildings?: MapBuilding[];
        fetchedAt?: number;
      };
      if (
        json.source === 'osm_live' &&
        Array.isArray(json.roads) &&
        Array.isArray(json.buildings) &&
        (json.roads.length > 0 || json.buildings.length > 0)
      ) {
        const colored = json.buildings.map((b, idx) => ({
          ...b,
          wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
          roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
        }));
        const ds: MapDataset = {
          source: 'osm_live',
          attribution: '© OpenStreetMap contributors',
          center: { ...targetCenter },
          radius: Math.max(290, json.radius ?? 290),
          roads: json.roads,
          buildings: colored,
          anchors: { ...DINOYO_ANCHORS },
          fetchedAt: json.fetchedAt ?? Date.now(),
        };
        saveCache(ds);
        return ds;
      }
    }
  } catch {
    // Fall through to direct Overpass
  }

  // 2. Direct browser Overpass fallback (works even on static Cloudflare Pages)
  try {
    const full = await fetchOverpassFullDirect(targetCenter);
    if (full.roads.length > 0 || full.buildings.length > 0) {
      const ds: MapDataset = {
        source: 'osm_live',
        attribution: '© OpenStreetMap contributors',
        center: { ...targetCenter },
        radius: 290,
        roads: full.roads,
        buildings: full.buildings,
        anchors: { ...DINOYO_ANCHORS },
        fetchedAt: Date.now(),
      };
      saveCache(ds);
      return ds;
    }
  } catch {
    // Fall through to baked-in real Dinoyo snapshot
  }

  // 3. Baked-in real Dinoyo roads + major landmarks snapshot
  const snapBuildings = shiftSnapshotBuildings(targetCenter);
  return {
    source: snapBuildings.length > 0 ? 'osm_live' : 'custom_empty',
    attribution: '© OpenStreetMap contributors · Patokan utama Dinoyo RT 1 / RW 5',
    center: { ...targetCenter },
    radius: 290,
    roads: shiftSnapshotRoads(targetCenter),
    buildings: snapBuildings,
    anchors: { ...DINOYO_ANCHORS },
    fetchedAt: Date.now(),
  };
}
