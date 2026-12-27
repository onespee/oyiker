import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Gang Masjid & Gang 18 (Gg. 14A / Gang Majsid) corridor, RT 01 / RW 05 Kelurahan Dinoyo, Lowokwaru, Kota Malang
const DEFAULT_DINOYO_CENTER = { lat: -7.93765, lon: 112.60615 };
const BBOX_HALF_LAT = 0.0020; // ~222m north/south
const BBOX_HALF_LON = 0.0020; // ~221m east/west

const DATA_DIR = path.resolve(__dirname, 'data');
function safeDataFile(filename: string): string {
  const resolved = path.resolve(DATA_DIR, filename);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data path');
  }
  return resolved;
}
const OVERRIDES_FILE = safeDataFile('building_overrides.json');
const PROPOSALS_FILE = safeDataFile('building_proposals.json');
const ADMIN_AUTH_FILE = safeDataFile('admin_auth.json');
const CUSTOM_ROADS_FILE = safeDataFile('custom_roads.json');
const CUSTOM_BUILDINGS_FILE = safeDataFile('custom_buildings.json');
const ROOMS_DIR = safeDataFile('rooms');
const UPLOADS_DIR = safeDataFile('uploads');
const DEFAULT_ROOM_CODE = 'DINOYO-RT01';

const ALLOWED_KINDS = new Set([
  'house',
  'poskamling',
  'warung',
  'musala',
  'balai_rt',
  'rumah_pemain',
  'ruko',
  'gapura',
  'minimarket',
  'billboard',
]);

const ALLOWED_ROLES = new Set([
  'pemuda',
  'bapak',
  'ibu',
  'mbak',
  'anak',
  'pak_rt',
  'hansip',
  'marbot',
  'kurir',
  'mahasiswa',
]);

type StoredOverride = { buildingId: string; label: string; kind: string };
type StoredProposal = {
  id: string;
  buildingId: string;
  currentLabel?: string;
  currentKind?: string;
  proposedLabel: string;
  proposedKind: string;
  reason?: string;
  submittedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: number;
  reviewedAt?: number;
};
type StoredAdminAuth = { salt: string; hash: string; createdAt: number };
type StoredCustomRoad = {
  id: string;
  name: string;
  width: number;
  points: Array<{ lat: number; lon: number }>;
  createdAt: number;
};
type StoredCustomBuilding = {
  id: string;
  label: string;
  kind: string;
  lat: number;
  lon: number;
  width: number;
  depth: number;
  height: number;
  rotDeg: number;
  imageUrl?: string;
  createdAt: number;
};
type FacilityLevels = {
  musala: number;
  poskamling: number;
  jalan: number;
  penerangan: number;
  gapura: number;
};

const DEFAULT_FACILITY_LEVELS: FacilityLevels = {
  musala: 1,
  poskamling: 1,
  jalan: 1,
  penerangan: 1,
  gapura: 1,
};

function sanitizeFacilityLevels(raw: unknown): FacilityLevels {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof FacilityLevels, unknown>>;
  const clampLvl = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 1;
    return Math.min(3, Math.max(1, Math.round(n)));
  };
  return {
    musala: clampLvl(src.musala),
    poskamling: clampLvl(src.poskamling),
    jalan: clampLvl(src.jalan),
    penerangan: clampLvl(src.penerangan),
    gapura: clampLvl(src.gapura),
  };
}

type RoomData = {
  center: { lat: number; lon: number };
  roads: StoredCustomRoad[];
  buildings: StoredCustomBuilding[];
  facilityLevels?: FacilityLevels;
  updatedAt: number;
};
type PeerPlayer = {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  updatedAt: number;
};
type ChatMessage = {
  id: string;
  room: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: number;
};

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map<string, { expiresAt: number }>();

interface OsmNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
  tags?: Record<string, string>;
}

interface OsmWay {
  type: 'way';
  id: number;
  nodes?: number[];
  geometry?: Array<{ lat: number; lon: number }>;
  tags?: Record<string, string>;
}

type OsmElement = OsmNode | OsmWay;

interface CachedMap {
  key: string;
  fetchedAt: number;
  payload: unknown;
}

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const osmCache = new Map<string, CachedMap>();

function projectToLocalMeters(
  lat: number,
  lon: number,
  center: { lat: number; lon: number }
): { x: number; z: number } {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((center.lat * Math.PI) / 180);
  const x = (lon - center.lon) * lonScale;
  const z = -(lat - center.lat) * latScale;
  return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 };
}

function normalizeOverpassData(
  elements: OsmElement[],
  center: { lat: number; lon: number }
) {
  const nodes = new Map<number, { lat: number; lon: number }>();
  for (const el of elements) {
    if (el.type === 'node') {
      nodes.set(el.id, { lat: el.lat, lon: el.lon });
    }
  }

  const roads: Array<{
    id: string;
    name: string;
    kind: string;
    width: number;
    points: Array<{ x: number; z: number }>;
  }> = [];

  const buildings: Array<{
    id: string;
    name?: string;
    height: number;
    polygon: Array<{ x: number; z: number }>;
    cx: number;
    cz: number;
  }> = [];

  for (const el of elements) {
    if (el.type !== 'way' || !el.nodes || el.nodes.length < 2) continue;
    const tags = el.tags ?? {};

    if (tags.highway) {
      const pts: Array<{ x: number; z: number }> = [];
      for (const nid of el.nodes) {
        const n = nodes.get(nid);
        if (!n) continue;
        const p = projectToLocalMeters(n.lat, n.lon, center);
        if (Math.abs(p.x) <= 190 && Math.abs(p.z) <= 190) {
          pts.push(p);
        }
      }
      if (pts.length >= 2) {
        const hw = tags.highway;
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
      }
    } else if (tags.building && el.nodes.length >= 4) {
      const poly: Array<{ x: number; z: number }> = [];
      for (const nid of el.nodes) {
        const n = nodes.get(nid);
        if (!n) continue;
        poly.push(projectToLocalMeters(n.lat, n.lon, center));
      }
      if (poly.length >= 4) {
        const first = poly[0];
        const last = poly[poly.length - 1];
        if (Math.abs(first.x - last.x) < 0.05 && Math.abs(first.z - last.z) < 0.05) {
          poly.pop();
        }
        if (poly.length < 3) continue;
        const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
        const cz = poly.reduce((s, p) => s + p.z, 0) / poly.length;
        if (Math.abs(cx) > 150 || Math.abs(cz) > 150) continue;

        let height = 3.8;
        const rawHeight = Number.parseFloat(tags.height ?? '');
        const rawLevels = Number.parseFloat(tags['building:levels'] ?? '');
        if (!Number.isNaN(rawHeight) && rawHeight > 2 && rawHeight < 20) {
          height = rawHeight;
        } else if (!Number.isNaN(rawLevels) && rawLevels >= 1 && rawLevels <= 5) {
          height = rawLevels * 3.1 + 0.5;
        } else {
          height = 3.4 + (el.id % 3) * 1.1;
        }

        buildings.push({
          id: `osm_b_${el.id}`,
          name: tags.name,
          height: Math.round(height * 10) / 10,
          polygon: poly,
          cx: Math.round(cx * 100) / 100,
          cz: Math.round(cz * 100) / 100,
        });
      }
    }
  }

  return { roads, buildings };
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
];

const HIGHWAY_FILTER_RE =
  /^(primary|secondary|tertiary|residential|living_street|service|unclassified|footway|path|pedestrian|track|alley|steps)$/;

async function queryOverpassMirrors(query: string, timeoutMs = 8000): Promise<OsmElement[]> {
  let lastErr: Error | null = null;
  for (const endpoint of OVERPASS_MIRRORS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'WargaTeladanDinoyo/1.2',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) {
        lastErr = new Error(`Overpass HTTP ${res.status}`);
        continue;
      }
      const json = (await res.json()) as { elements?: OsmElement[] };
      if (Array.isArray(json.elements) && json.elements.length > 0) {
        return json.elements;
      }
      lastErr = new Error('Empty Overpass response');
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Overpass error');
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastErr ?? new Error('All Overpass mirrors failed');
}

async function fetchOverpassRoadsOnly(center: { lat: number; lon: number }) {
  const south = (center.lat - BBOX_HALF_LAT).toFixed(6);
  const west = (center.lon - BBOX_HALF_LON).toFixed(6);
  const north = (center.lat + BBOX_HALF_LAT).toFixed(6);
  const east = (center.lon + BBOX_HALF_LON).toFixed(6);

  const query = `[out:json][timeout:10];way["highway"](${south},${west},${north},${east});out geom;`;
  const elements = await queryOverpassMirrors(query, 7500);

  const roads: Array<{
    id: string;
    name: string;
    kind: string;
    width: number;
    points: Array<{ x: number; z: number }>;
  }> = [];

  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const tags = el.tags ?? {};
    const hw = tags.highway ?? '';
    if (!HIGHWAY_FILTER_RE.test(hw)) continue;
    const rawPts = el.geometry.map((g) => projectToLocalMeters(g.lat, g.lon, center));
    if (!rawPts.some((p) => Math.abs(p.x) <= 170 && Math.abs(p.z) <= 170)) continue;
    const pts = rawPts.filter((p) => Math.abs(p.x) <= 240 && Math.abs(p.z) <= 240);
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
  }

  if (roads.length < 1) {
    throw new Error('No roads found in box');
  }

  const roadDistSq = (r: { points: Array<{ x: number; z: number }> }) => {
    let best = Infinity;
    for (const p of r.points) {
      const d = p.x * p.x + p.z * p.z;
      if (d < best) best = d;
    }
    return best;
  };
  roads.sort((a, b) => roadDistSq(a) - roadDistSq(b));

  return {
    source: 'osm_live' as const,
    attribution: '© OpenStreetMap contributors',
    center,
    radius: 145,
    roads: roads.slice(0, 90),
    buildings: [],
    fetchedAt: Date.now(),
  };
}

function polyAreaMeters(pts: Array<{ x: number; z: number }>): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i].x * pts[j].z - pts[j].x * pts[i].z;
  }
  return Math.abs(a) * 0.5;
}

function classifyMajorLandmark(
  tags: Record<string, string>,
  area: number
): { landmarkType: string; suggestedKind?: string; height: number } | null {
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

async function fetchOverpassDinoyo(center: { lat: number; lon: number }) {
  const roadSouth = (center.lat - BBOX_HALF_LAT).toFixed(6);
  const roadWest = (center.lon - BBOX_HALF_LON).toFixed(6);
  const roadNorth = (center.lat + BBOX_HALF_LAT).toFixed(6);
  const roadEast = (center.lon + BBOX_HALF_LON).toFixed(6);

  const lmLat = 0.0029;
  const lmLon = 0.0033;
  const lmSouth = (center.lat - lmLat).toFixed(6);
  const lmWest = (center.lon - lmLon).toFixed(6);
  const lmNorth = (center.lat + lmLat).toFixed(6);
  const lmEast = (center.lon + lmLon).toFixed(6);

  // Fast `out geom;` query: real roads + ONLY major reference landmarks (masjid, kampus, mall, pasar, sekolah)
  const query = `[out:json][timeout:14];(way["highway"](${roadSouth},${roadWest},${roadNorth},${roadEast});way["amenity"~"^(place_of_worship|university|college|school|hospital|mall|marketplace)$"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["shop"="mall"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["building"="mosque"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["building"="university"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["name"~"masjid|musala|mushola|majsid|unisma|universitas|mall dinoyo|pasar terpadu|sd negeri|pondok pesantren|sma islam|wahid hasyim",i](${lmSouth},${lmWest},${lmNorth},${lmEast}););out geom;`;

  const elements = await queryOverpassMirrors(query, 9500);

  const roads: Array<{
    id: string;
    name: string;
    kind: string;
    width: number;
    points: Array<{ x: number; z: number }>;
  }> = [];

  const buildings: Array<{
    id: string;
    name?: string;
    height: number;
    polygon: Array<{ x: number; z: number }>;
    cx: number;
    cz: number;
    suggestedKind?: string;
    landmarkType?: string;
  }> = [];
  const seenNames = new Set<string>();

  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const tags = el.tags ?? {};
    if (tags.highway) {
      const hw = tags.highway;
      if (!HIGHWAY_FILTER_RE.test(hw)) continue;
      const rawPts = el.geometry.map((g) => projectToLocalMeters(g.lat, g.lon, center));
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
      const poly = el.geometry.map((g) => projectToLocalMeters(g.lat, g.lon, center));
      const first = poly[0];
      const last = poly[poly.length - 1];
      if (Math.abs(first.x - last.x) < 0.05 && Math.abs(first.z - last.z) < 0.05) {
        poly.pop();
      }
      if (poly.length < 3) continue;
      const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
      const cz = poly.reduce((s, p) => s + p.z, 0) / poly.length;
      if (Math.hypot(cx, cz) > 330) continue;

      const area = polyAreaMeters(poly);
      const cls = classifyMajorLandmark(tags, area);
      if (!cls) continue;
      const cleanName = (tags.name ?? '').trim();
      const key = cleanName.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);

      buildings.push({
        id: `osm_b_${el.id}`,
        name: cleanName,
        height: cls.height,
        polygon: poly,
        cx: Math.round(cx * 100) / 100,
        cz: Math.round(cz * 100) / 100,
        landmarkType: cls.landmarkType,
        ...(cls.suggestedKind ? { suggestedKind: cls.suggestedKind } : {}),
      });
    }
  }

  if (roads.length < 1 && buildings.length < 1) {
    throw new Error('Insufficient OSM detail in box');
  }

  const roadDistSq = (r: { points: Array<{ x: number; z: number }> }) => {
    let best = Infinity;
    for (const p of r.points) {
      const d = p.x * p.x + p.z * p.z;
      if (d < best) best = d;
    }
    return best;
  };
  roads.sort((a, b) => roadDistSq(a) - roadDistSq(b));

  // Walkable compound zones first so dome/building landmarks render cleanly on top
  buildings.sort((a, b) => {
    const za = a.height < 1 ? 0 : 1;
    const zb = b.height < 1 ? 0 : 1;
    if (za !== zb) return za - zb;
    return a.cx * a.cx + a.cz * a.cz - (b.cx * b.cx + b.cz * b.cz);
  });

  return {
    source: 'osm_live' as const,
    attribution: '© OpenStreetMap contributors',
    center,
    radius: 290,
    roads: roads.slice(0, 100),
    buildings,
    fetchedAt: Date.now(),
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as T;
    }
  } catch {
    // ignore read errors
  }
  return fallback;
}

function writeJsonFile(filePath: string, data: unknown) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // ignore write errors
  }
}

function readOverrides(): Record<string, StoredOverride> {
  const data = readJsonFile<Record<string, StoredOverride>>(OVERRIDES_FILE, {});
  return Array.isArray(data) ? {} : data;
}

function writeOverrides(data: Record<string, StoredOverride>) {
  writeJsonFile(OVERRIDES_FILE, data);
}

function readProposals(): StoredProposal[] {
  const data = readJsonFile<StoredProposal[]>(PROPOSALS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function writeProposals(list: StoredProposal[]) {
  writeJsonFile(PROPOSALS_FILE, list.slice(0, 200));
}

function readCustomRoads(): StoredCustomRoad[] {
  const data = readJsonFile<StoredCustomRoad[]>(CUSTOM_ROADS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function readCustomBuildings(): StoredCustomBuilding[] {
  const data = readJsonFile<StoredCustomBuilding[]>(CUSTOM_BUILDINGS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function sanitizeRoomCode(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]/g, '');
  if (cleaned.length < 3 || cleaned.length > 24) return DEFAULT_ROOM_CODE;
  return cleaned;
}

function sanitizeRole(raw: unknown): string {
  const role = String(raw ?? 'bapak').trim();
  return ALLOWED_ROLES.has(role) ? role : 'bapak';
}

function sanitizeName(raw: unknown, fallback = 'Warga Dinoyo'): string {
  const name = String(raw ?? '').trim().slice(0, 24);
  return name || fallback;
}

const BILLBOARD_URL_RE = /^\/api\/uploads\/billboard\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/;

function sanitizeBillboardImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return BILLBOARD_URL_RE.test(trimmed) ? trimmed : undefined;
}

function safeUploadFile(filename: string): string {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path');
  }
  return resolved;
}

function detectImageExtension(buf: Buffer): { ext: 'png' | 'jpg' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function safeRoomFile(roomCode: string): string {
  if (!fs.existsSync(ROOMS_DIR)) {
    fs.mkdirSync(ROOMS_DIR, { recursive: true });
  }
  const resolved = path.resolve(ROOMS_DIR, `${roomCode}.json`);
  if (!resolved.startsWith(ROOMS_DIR + path.sep)) {
    throw new Error('Invalid room path');
  }
  return resolved;
}

function readRoomData(rawCode?: unknown): { code: string; data: RoomData } {
  const code = sanitizeRoomCode(rawCode);
  const filePath = safeRoomFile(code);
  if (fs.existsSync(filePath)) {
    const parsed = readJsonFile<Partial<RoomData>>(filePath, {});
    const center =
      parsed.center &&
      typeof parsed.center.lat === 'number' &&
      typeof parsed.center.lon === 'number' &&
      Number.isFinite(parsed.center.lat) &&
      Number.isFinite(parsed.center.lon)
        ? { lat: parsed.center.lat, lon: parsed.center.lon }
        : { ...DEFAULT_DINOYO_CENTER };
    return {
      code,
      data: {
        center,
        roads: Array.isArray(parsed.roads) ? parsed.roads : [],
        buildings: Array.isArray(parsed.buildings) ? parsed.buildings : [],
        facilityLevels: sanitizeFacilityLevels(parsed.facilityLevels),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      },
    };
  }

  // Migrate legacy global custom roads & buildings into default room on first access
  if (code === DEFAULT_ROOM_CODE) {
    const migrated: RoomData = {
      center: { ...DEFAULT_DINOYO_CENTER },
      roads: readCustomRoads(),
      buildings: readCustomBuildings(),
      facilityLevels: { ...DEFAULT_FACILITY_LEVELS },
      updatedAt: Date.now(),
    };
    writeRoomData(code, migrated);
    return { code, data: migrated };
  }

  return {
    code,
    data: {
      center: { ...DEFAULT_DINOYO_CENTER },
      roads: [],
      buildings: [],
      facilityLevels: { ...DEFAULT_FACILITY_LEVELS },
      updatedAt: Date.now(),
    },
  };
}

function writeRoomData(rawCode: unknown, data: RoomData): string {
  const code = sanitizeRoomCode(rawCode);
  const filePath = safeRoomFile(code);
  const sanitized: RoomData = {
    center: data.center,
    roads: Array.isArray(data.roads) ? data.roads.slice(0, 200) : [],
    buildings: Array.isArray(data.buildings) ? data.buildings.slice(0, 300) : [],
    facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
    updatedAt: Date.now(),
  };
  writeJsonFile(filePath, sanitized);
  return code;
}

type LiveRoomState = {
  clients: Map<string, { ws: WebSocket; peer: PeerPlayer }>;
  chat: ChatMessage[];
};
const liveRooms = new Map<string, LiveRoomState>();

function getLiveRoom(roomCode: string): LiveRoomState {
  let state = liveRooms.get(roomCode);
  if (!state) {
    state = { clients: new Map(), chat: [] };
    liveRooms.set(roomCode, state);
  }
  return state;
}

function broadcastRoom(roomCode: string, payload: unknown, excludeClientId?: string) {
  const state = liveRooms.get(roomCode);
  if (!state) return;
  const serialized = JSON.stringify(payload);
  for (const [cid, entry] of state.clients.entries()) {
    if (excludeClientId && cid === excludeClientId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(serialized);
    }
  }
}

function readAdminAuth(): StoredAdminAuth | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminAuth>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 64);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ah = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bh = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ah, bh);
}

function getEnvAdminPasscode(): string {
  return String(process.env.ADMIN_PASSCODE ?? '').trim();
}

function getAdminAuthSource(): 'env' | 'claimed' | 'unclaimed' {
  if (getEnvAdminPasscode().length > 0) return 'env';
  if (readAdminAuth()) return 'claimed';
  return 'unclaimed';
}

function verifyAdminPasscode(passcode: string): boolean {
  const candidate = String(passcode ?? '');
  if (!candidate) return false;
  const envPass = getEnvAdminPasscode();
  if (envPass.length > 0) {
    return timingSafeEqualStr(candidate, envPass);
  }
  const stored = readAdminAuth();
  if (!stored) return false;
  try {
    const derived = hashPasscode(candidate, stored.salt);
    const expected = Buffer.from(stored.hash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const tok = auth.slice(7).trim();
  return tok.length > 0 ? tok : null;
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const session = adminSessions.get(token);
  if (!session) return false;
  if (Date.now() > session.expiresAt) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function issueAdminToken(): string {
  const now = Date.now();
  for (const [k, v] of adminSessions.entries()) {
    if (now > v.expiresAt) adminSessions.delete(k);
  }
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, { expiresAt: now + ADMIN_SESSION_TTL_MS });
  return token;
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'Akses Admin diperlukan. Silakan masuk sebagai Admin.' });
    return;
  }
  next();
}

function sortProposals(list: StoredProposal[]): StoredProposal[] {
  const rank = { pending: 0, approved: 1, rejected: 2 };
  return [...list].sort((a, b) => {
    const r = rank[a.status] - rank[b.status];
    if (r !== 0) return r;
    return b.createdAt - a.createdAt;
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/osm/dinoyo', async (req, res) => {
    const qLat = Number.parseFloat(String(req.query.lat ?? ''));
    const qLon = Number.parseFloat(String(req.query.lon ?? ''));
    const force = String(req.query.force ?? '') === '1';
    const roadsOnly = String(req.query.roadsOnly ?? '') === '1';

    // Allow any valid global coordinate so users can tap any RT/neighborhood on the map
    const validLat = Number.isFinite(qLat) && qLat >= -85 && qLat <= 85;
    const validLon = Number.isFinite(qLon) && qLon >= -180 && qLon <= 180;
    const center =
      validLat && validLon
        ? { lat: Math.round(qLat * 100000) / 100000, lon: Math.round(qLon * 100000) / 100000 }
        : DEFAULT_DINOYO_CENTER;

    const key = `${roadsOnly ? 'r' : 'f'}:${center.lat},${center.lon}`;
    const cached = osmCache.get(key);
    if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    try {
      const payload = roadsOnly
        ? await fetchOverpassRoadsOnly(center)
        : await fetchOverpassDinoyo(center);
      osmCache.set(key, { key, fetchedAt: Date.now(), payload });
      res.json(payload);
    } catch (err) {
      res.status(200).json({
        source: 'fallback_needed',
        center,
        reason: err instanceof Error ? err.message : 'OSM unavailable',
      });
    }
  });

  // Public: Approved building overrides & pending count
  app.get('/api/osm/overrides', (_req, res) => {
    const overrides = readOverrides();
    const pendingCount = readProposals().filter((p) => p.status === 'pending').length;
    res.json({ overrides, pendingCount });
  });

  // Admin-only direct override write (kept locked so citizens cannot bypass approval)
  app.post('/api/osm/overrides', requireAdmin, (req, res) => {
    const incoming = req.body?.overrides;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ error: 'Invalid overrides payload' });
      return;
    }
    const clean: Record<string, StoredOverride> = {};
    for (const [k, val] of Object.entries(incoming as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const item = val as { label?: unknown; kind?: unknown };
      const kind = String(item.kind ?? 'house');
      const label = String(item.label ?? '').trim().slice(0, 48);
      if (!ALLOWED_KINDS.has(kind)) continue;
      const cleanId = k.slice(0, 64);
      clean[cleanId] = { buildingId: cleanId, label, kind };
    }
    writeOverrides(clean);
    res.json({ ok: true, overrides: clean });
  });

  // Public (temporary open mode): Save a single building label & 3D kind immediately without admin approval
  app.put('/api/osm/overrides/:buildingId', (req, res) => {
    const buildingId = String(req.params.buildingId ?? '').trim().slice(0, 64);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const kind = String(body.kind ?? 'house').trim();
    const label = String(body.label ?? '').trim().slice(0, 48);

    if (!buildingId || !/^[a-zA-Z0-9_-]{1,64}$/.test(buildingId)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    if (!ALLOWED_KINDS.has(kind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }
    if (!label && kind === 'house') {
      res.status(400).json({ error: 'Isi label bangunan atau pilih jenis khusus.' });
      return;
    }

    const current = readOverrides();
    current[buildingId] = { buildingId, label, kind };
    writeOverrides(current);
    res.json({ ok: true, override: current[buildingId], overrides: current });
  });

  // Public (temporary open mode): Reset a single building override back to default OpenStreetMap
  app.delete('/api/osm/overrides/:buildingId', (req, res) => {
    const buildingId = String(req.params.buildingId ?? '').trim().slice(0, 64);
    if (!buildingId || !/^[a-zA-Z0-9_-]{1,64}$/.test(buildingId)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    const current = readOverrides();
    if (!(buildingId in current)) {
      res.status(404).json({ error: 'Bangunan override tidak ditemukan.' });
      return;
    }
    delete current[buildingId];
    writeOverrides(current);
    res.json({ ok: true, overrides: current });
  });

  // Public: Upload a billboard image securely (PNG/JPEG/WEBP, magic-byte checked, max 1.5MB)
  app.post('/api/uploads/billboard', express.json({ limit: '2.5mb' }), (req, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WEBP.' });
      return;
    }
    let buf: Buffer;
    try {
      buf = Buffer.from(match[2], 'base64');
    } catch {
      res.status(400).json({ error: 'Data gambar tidak valid.' });
      return;
    }
    const MAX_BYTES = 1_500_000;
    if (buf.length === 0 || buf.length > MAX_BYTES) {
      res.status(413).json({ error: 'Ukuran gambar maksimal 1.5 MB.' });
      return;
    }
    const detected = detectImageExtension(buf);
    if (!detected) {
      res.status(400).json({ error: 'Isi file bukan gambar PNG/JPG/WEBP yang valid.' });
      return;
    }
    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    try {
      const targetPath = safeUploadFile(filename);
      fs.writeFileSync(targetPath, buf);
      res.status(201).json({ ok: true, imageUrl: `/api/uploads/billboard/${filename}` });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan gambar billboard.' });
    }
  });

  // Public: Serve validated uploaded billboard images safely with nosniff header
  app.get('/api/uploads/billboard/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '').trim();
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    try {
      const filePath = safeUploadFile(filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Gambar tidak ditemukan.' });
        return;
      }
      const ext = filename.slice(filename.lastIndexOf('.') + 1);
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      res.setHeader('Content-Type', mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(filePath);
    } catch {
      res.status(400).json({ error: 'Akses file ditolak.' });
    }
  });

  // Public: List RT rooms summary (active online + saved room files)
  app.get('/api/rooms', (_req, res) => {
    const codes = new Set<string>([DEFAULT_ROOM_CODE]);
    for (const c of liveRooms.keys()) codes.add(c);
    try {
      if (fs.existsSync(ROOMS_DIR)) {
        for (const f of fs.readdirSync(ROOMS_DIR)) {
          if (f.endsWith('.json')) {
            codes.add(sanitizeRoomCode(f.slice(0, -5)));
          }
        }
      }
    } catch {
      // ignore
    }
    const rooms = Array.from(codes).map((code) => {
      const { data } = readRoomData(code);
      const onlineCount = liveRooms.get(code)?.clients.size ?? 0;
      return {
        code,
        onlineCount,
        roadCount: data.roads.length,
        buildingCount: data.buildings.length,
        center: data.center,
        updatedAt: data.updatedAt,
      };
    });
    rooms.sort((a, b) => b.onlineCount - a.onlineCount || b.updatedAt - a.updatedAt);
    res.json({ rooms });
  });

  // Public: Update room center coordinate and broadcast to peers in that RT room
  app.post('/api/rooms/center', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const lat = Number(body.lat);
    const lon = Number(body.lon);
    if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Koordinat pusat RT tidak valid.' });
      return;
    }
    const { code, data } = readRoomData(body.room);
    const nextCenter = {
      lat: Math.round(lat * 1000000) / 1000000,
      lon: Math.round(lon * 1000000) / 1000000,
    };
    const nextData: RoomData = { ...data, center: nextCenter, updatedAt: Date.now() };
    writeRoomData(code, nextData);
    broadcastRoom(code, { type: 'world:center', room: code, center: nextCenter });
    res.json({ ok: true, room: code, center: nextCenter });
  });

  // Public: List all custom-drawn roads/alleys for an RT room
  app.get('/api/osm/custom-roads', (req, res) => {
    const { code, data } = readRoomData(req.query.room);
    res.json({ room: code, center: data.center, roads: data.roads });
  });

  // Public: Create a custom-drawn road/alley immediately and broadcast to room
  app.post('/api/osm/custom-roads', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = String(body.name ?? '').trim().slice(0, 40);
    const rawWidth = Number(body.width ?? 5.6);
    const width = Number.isFinite(rawWidth) ? Math.min(9, Math.max(3.5, rawWidth)) : 5.6;
    const rawPoints = body.points;

    if (!name) {
      res.status(400).json({ error: 'Isi nama gang/jalan terlebih dahulu (mis. Gang 18).' });
      return;
    }
    if (!Array.isArray(rawPoints) || rawPoints.length < 2 || rawPoints.length > 30) {
      res.status(400).json({ error: 'Titik garis jalan harus berjumlah 2 sampai 30 titik.' });
      return;
    }

    const points: Array<{ lat: number; lon: number }> = [];
    for (const pt of rawPoints) {
      if (!pt || typeof pt !== 'object') {
        res.status(400).json({ error: 'Format titik jalan tidak valid.' });
        return;
      }
      const p = pt as { lat?: unknown; lon?: unknown };
      const lat = Number(p.lat);
      const lon = Number(p.lon);
      if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
        res.status(400).json({ error: 'Koordinat titik jalan di luar jangkauan.' });
        return;
      }
      points.push({
        lat: Math.round(lat * 1000000) / 1000000,
        lon: Math.round(lon * 1000000) / 1000000,
      });
    }

    const road: StoredCustomRoad = {
      id: `cr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      name,
      width: Math.round(width * 10) / 10,
      points,
      createdAt: Date.now(),
    };

    const { code, data } = readRoomData(body.room ?? req.query.room);
    const nextRoads = [road, ...data.roads].slice(0, 200);
    writeRoomData(code, { ...data, roads: nextRoads, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'road:created', room: code, road });
    res.status(201).json({ ok: true, room: code, road, roads: nextRoads });
  });

  // Public: Delete a custom-drawn road/alley in a room
  app.delete('/api/osm/custom-roads/:id', (req, res) => {
    const id = String(req.params.id ?? '').trim().slice(0, 64);
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'ID jalan tidak valid.' });
      return;
    }
    const { code, data } = readRoomData(req.query.room);
    const nextRoads = data.roads.filter((r) => r.id !== id);
    if (nextRoads.length === data.roads.length) {
      res.status(404).json({ error: 'Gang/jalan tidak ditemukan.' });
      return;
    }
    writeRoomData(code, { ...data, roads: nextRoads, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'road:deleted', room: code, id });
    res.json({ ok: true, room: code, roads: nextRoads });
  });

  // Public: List all user-placed custom buildings for an RT room
  app.get('/api/osm/custom-buildings', (req, res) => {
    const { code, data } = readRoomData(req.query.room);
    res.json({ room: code, center: data.center, buildings: data.buildings });
  });

  // Public: Place a new custom building directly on the map and broadcast to room
  app.post('/api/osm/custom-buildings', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const label = String(body.label ?? '').trim().slice(0, 48);
    const kind = String(body.kind ?? 'house').trim();
    const lat = Number(body.lat);
    const lon = Number(body.lon);
    const rawW = Number(body.width ?? 8.5);
    const rawD = Number(body.depth ?? 7);
    const rawH = Number(body.height ?? 4.2);
    const rawRot = Number(body.rotDeg ?? 0);

    if (!ALLOWED_KINDS.has(kind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }
    if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Koordinat bangunan di luar jangkauan.' });
      return;
    }

    const width = Number.isFinite(rawW) ? Math.min(24, Math.max(3, rawW)) : 8.5;
    const depth = Number.isFinite(rawD) ? Math.min(24, Math.max(0.6, rawD)) : 7;
    const height = Number.isFinite(rawH) ? Math.min(16, Math.max(2.8, rawH)) : 4.2;
    const rotDeg = Number.isFinite(rawRot) ? ((rawRot % 360) + 360) % 360 : 0;
    const imageUrl = sanitizeBillboardImageUrl(body.imageUrl);

    const building: StoredCustomBuilding = {
      id: `cb_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      label,
      kind,
      lat: Math.round(lat * 1000000) / 1000000,
      lon: Math.round(lon * 1000000) / 1000000,
      width: Math.round(width * 10) / 10,
      depth: Math.round(depth * 10) / 10,
      height: Math.round(height * 10) / 10,
      rotDeg: Math.round(rotDeg),
      ...(imageUrl ? { imageUrl } : {}),
      createdAt: Date.now(),
    };

    const { code, data } = readRoomData(body.room ?? req.query.room);
    const nextBuildings = [building, ...data.buildings].slice(0, 300);
    writeRoomData(code, { ...data, buildings: nextBuildings, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'building:created', room: code, building });
    res.status(201).json({ ok: true, room: code, building, buildings: nextBuildings });
  });

  // Public: Update an existing custom building in a room
  app.put('/api/osm/custom-buildings/:id', (req, res) => {
    const id = String(req.params.id ?? '').trim().slice(0, 64);
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    const current = [...data.buildings];
    const idx = current.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Bangunan tidak ditemukan.' });
      return;
    }

    const prev = current[idx];
    const kind = body.kind !== undefined ? String(body.kind).trim() : prev.kind;
    if (!ALLOWED_KINDS.has(kind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }

    const label = body.label !== undefined ? String(body.label).trim().slice(0, 48) : prev.label;
    const rawLat = body.lat !== undefined ? Number(body.lat) : prev.lat;
    const rawLon = body.lon !== undefined ? Number(body.lon) : prev.lon;
    if (!Number.isFinite(rawLat) || rawLat < -85 || rawLat > 85 || !Number.isFinite(rawLon) || rawLon < -180 || rawLon > 180) {
      res.status(400).json({ error: 'Koordinat bangunan di luar jangkauan.' });
      return;
    }
    const rawW = body.width !== undefined ? Number(body.width) : prev.width;
    const rawD = body.depth !== undefined ? Number(body.depth) : prev.depth;
    const rawH = body.height !== undefined ? Number(body.height) : prev.height;
    const rawRot = body.rotDeg !== undefined ? Number(body.rotDeg) : prev.rotDeg;
    const nextImageUrl =
      body.imageUrl !== undefined
        ? body.imageUrl === null || body.imageUrl === ''
          ? undefined
          : sanitizeBillboardImageUrl(body.imageUrl)
        : prev.imageUrl;

    const updated: StoredCustomBuilding = {
      ...prev,
      label,
      kind,
      lat: Math.round(rawLat * 1000000) / 1000000,
      lon: Math.round(rawLon * 1000000) / 1000000,
      width: Number.isFinite(rawW) ? Math.round(Math.min(24, Math.max(3, rawW)) * 10) / 10 : prev.width,
      depth: Number.isFinite(rawD) ? Math.round(Math.min(24, Math.max(0.6, rawD)) * 10) / 10 : prev.depth,
      height: Number.isFinite(rawH) ? Math.round(Math.min(16, Math.max(2.8, rawH)) * 10) / 10 : prev.height,
      rotDeg: Number.isFinite(rawRot) ? Math.round(((rawRot % 360) + 360) % 360) : prev.rotDeg,
      imageUrl: nextImageUrl,
    };
    current[idx] = updated;
    writeRoomData(code, { ...data, buildings: current, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'building:updated', room: code, building: updated });
    res.json({ ok: true, room: code, building: updated, buildings: current });
  });

  // Public: Delete a custom building in a room
  app.delete('/api/osm/custom-buildings/:id', (req, res) => {
    const id = String(req.params.id ?? '').trim().slice(0, 64);
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    const { code, data } = readRoomData(req.query.room);
    const nextBuildings = data.buildings.filter((b) => b.id !== id);
    if (nextBuildings.length === data.buildings.length) {
      res.status(404).json({ error: 'Bangunan tidak ditemukan.' });
      return;
    }
    writeRoomData(code, { ...data, buildings: nextBuildings, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'building:deleted', room: code, id });
    res.json({ ok: true, room: code, buildings: nextBuildings });
  });

  // Public: Reset custom world back to clean empty land for a room
  app.post('/api/osm/reset-world', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    writeRoomData(code, { ...data, roads: [], buildings: [], updatedAt: Date.now() });
    broadcastRoom(code, { type: 'world:reset', room: code });
    res.json({ ok: true, room: code, roads: [], buildings: [] });
  });

  // Public: Read public facility upgrade levels for a room
  app.get('/api/osm/facility-levels', (req, res) => {
    const { code, data } = readRoomData(req.query.room);
    res.json({
      room: code,
      facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
    });
  });

  // Public: Update public facility upgrade levels for a room and broadcast live
  app.put('/api/osm/facility-levels', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    const nextLevels = sanitizeFacilityLevels(body.facilityLevels ?? body);
    writeRoomData(code, { ...data, facilityLevels: nextLevels, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'facilities:updated', room: code, facilityLevels: nextLevels });
    res.json({ ok: true, room: code, facilityLevels: nextLevels });
  });

  // Public: List all building proposals (pending first)
  app.get('/api/osm/proposals', (_req, res) => {
    const proposals = sortProposals(readProposals()).slice(0, 100);
    res.json({
      proposals,
      pendingCount: proposals.filter((p) => p.status === 'pending').length,
    });
  });

  // Public: ANY citizen can submit a building change proposal for Admin approval
  app.post('/api/osm/proposals', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const buildingId = String(body.buildingId ?? '').trim().slice(0, 64);
    const proposedLabel = String(body.proposedLabel ?? '').trim().slice(0, 48);
    const proposedKind = String(body.proposedKind ?? '').trim();
    const reason = String(body.reason ?? '').trim().slice(0, 160);
    const submittedBy = String(body.submittedBy ?? '').trim().slice(0, 40) || 'Warga Dinoyo';

    if (!buildingId || !/^[a-zA-Z0-9_-]+$/.test(buildingId)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    if (!ALLOWED_KINDS.has(proposedKind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }
    if (!proposedLabel && proposedKind === 'house') {
      res.status(400).json({ error: 'Isi nama/label baru atau pilih jenis bangunan khusus.' });
      return;
    }

    const overrides = readOverrides();
    const existingOv = overrides[buildingId];
    const proposals = readProposals();

    const newProposal: StoredProposal = {
      id: `prop_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      buildingId,
      currentLabel: existingOv?.label ?? (typeof body.currentLabel === 'string' ? body.currentLabel.slice(0, 48) : undefined),
      currentKind: existingOv?.kind ?? 'house',
      proposedLabel,
      proposedKind,
      reason: reason || undefined,
      submittedBy,
      status: 'pending',
      createdAt: Date.now(),
    };

    const next = sortProposals([newProposal, ...proposals]);
    writeProposals(next);
    res.status(201).json({
      ok: true,
      proposal: newProposal,
      proposals: next.slice(0, 100),
      pendingCount: next.filter((p) => p.status === 'pending').length,
    });
  });

  // Admin status (public safe metadata only)
  app.get('/api/admin/status', (req, res) => {
    const source = getAdminAuthSource();
    const token = extractBearerToken(req);
    res.json({
      configured: source !== 'unclaimed',
      source,
      authenticated: isTokenValid(token),
    });
  });

  // First-run atomic admin claim (ONLY when env ADMIN_PASSCODE is unset and no hash exists yet)
  app.post('/api/admin/claim', (req, res) => {
    if (getAdminAuthSource() !== 'unclaimed') {
      res.status(403).json({ error: 'Password Admin sudah dikonfigurasi. Silakan masuk.' });
      return;
    }
    const password = String(req.body?.password ?? '');
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password Admin minimal 6 karakter.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(password, salt).toString('hex');
    const record: StoredAdminAuth = { salt, hash, createdAt: Date.now() };
    try {
      ensureDataDir();
      const fd = fs.openSync(ADMIN_AUTH_FILE, 'wx');
      fs.writeFileSync(fd, JSON.stringify(record, null, 2), 'utf-8');
      fs.closeSync(fd);
    } catch {
      res.status(409).json({ error: 'Admin sudah diklaim lebih dulu.' });
      return;
    }
    const token = issueAdminToken();
    res.status(201).json({ ok: true, token, source: 'claimed' });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const source = getAdminAuthSource();
    if (source === 'unclaimed') {
      res.status(400).json({ error: 'Belum ada password Admin. Buat password pertama dulu.' });
      return;
    }
    const password = String(req.body?.password ?? '');
    if (!verifyAdminPasscode(password)) {
      res.status(401).json({ error: 'Password Admin salah.' });
      return;
    }
    const token = issueAdminToken();
    res.json({ ok: true, token, source });
  });

  // Admin logout
  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ ok: true });
  });

  // Admin-only: Approve or reject a citizen proposal
  app.post('/api/osm/proposals/:id/review', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const action = String(req.body?.action ?? '');
    const adminNote = String(req.body?.adminNote ?? '').trim().slice(0, 140);

    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Aksi harus "approve" atau "reject".' });
      return;
    }

    const proposals = readProposals();
    const idx = proposals.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Usulan tidak ditemukan.' });
      return;
    }

    const target = proposals[idx];
    if (target.status !== 'pending') {
      res.status(409).json({ error: 'Usulan ini sudah ditinjau sebelumnya.' });
      return;
    }

    const updated: StoredProposal = {
      ...target,
      status: action === 'approve' ? 'approved' : 'rejected',
      adminNote: adminNote || undefined,
      reviewedAt: Date.now(),
    };
    proposals[idx] = updated;

    const overrides = readOverrides();
    if (action === 'approve') {
      overrides[target.buildingId] = {
        buildingId: target.buildingId,
        label: target.proposedLabel,
        kind: target.proposedKind,
      };
      writeOverrides(overrides);
    }

    const sorted = sortProposals(proposals);
    writeProposals(sorted);

    res.json({
      ok: true,
      proposal: updated,
      overrides,
      proposals: sorted.slice(0, 100),
      pendingCount: sorted.filter((p) => p.status === 'pending').length,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  type LiveInvite = {
    inviteId: string;
    game: 'karambol' | 'catur';
    fromId: string;
    fromName: string;
    toId: string;
    room: string;
    createdAt: number;
  };
  type LiveMatch = {
    matchId: string;
    game: 'karambol' | 'catur';
    room: string;
    players: [{ id: string; name: string }, { id: string; name: string }];
    startedAt: number;
  };
  const liveInvites = new Map<string, LiveInvite>();
  const liveMatches = new Map<string, LiveMatch>();

  const sendToClient = (room: string, clientId: string, payload: unknown) => {
    const rs = liveRooms.get(room);
    const target = rs?.clients.get(clientId);
    if (target && target.ws.readyState === WebSocket.OPEN) {
      try {
        target.ws.send(JSON.stringify(payload));
      } catch {
        // ignore send errors
      }
    }
  };

  wss.on('connection', (ws) => {
    let activeRoom: string | null = null;
    let activeClientId: string | null = null;

    const leaveCurrentRoom = () => {
      if (!activeRoom || !activeClientId) return;
      const prevRoom = activeRoom;
      const prevId = activeClientId;
      for (const [mid, m] of liveMatches.entries()) {
        if (m.room === prevRoom && (m.players[0].id === prevId || m.players[1].id === prevId)) {
          const other = m.players[0].id === prevId ? m.players[1] : m.players[0];
          sendToClient(prevRoom, other.id, {
            type: 'game:ended',
            room: prevRoom,
            matchId: mid,
            reason: 'opponent_left',
          });
          liveMatches.delete(mid);
        }
      }
      for (const [iid, inv] of liveInvites.entries()) {
        if (inv.room === prevRoom && (inv.fromId === prevId || inv.toId === prevId)) {
          liveInvites.delete(iid);
        }
      }
      const state = liveRooms.get(activeRoom);
      if (state) {
        state.clients.delete(activeClientId);
        broadcastRoom(activeRoom, {
          type: 'peer:left',
          room: activeRoom,
          clientId: activeClientId,
        });
        if (state.clients.size === 0 && state.chat.length === 0) {
          liveRooms.delete(activeRoom);
        }
      }
      activeRoom = null;
      activeClientId = null;
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type ?? '');

      if (type === 'join') {
        const nextRoom = sanitizeRoomCode(msg.room);
        const clientIdRaw = String(msg.clientId ?? '').trim().slice(0, 64);
        const clientId = /^[a-zA-Z0-9_-]{3,64}$/.test(clientIdRaw)
          ? clientIdRaw
          : `p_${crypto.randomBytes(6).toString('hex')}`;
        const name = sanitizeName(msg.name);
        const role = sanitizeRole(msg.role);
        const x = Number.isFinite(Number(msg.x)) ? Math.max(-260, Math.min(260, Number(msg.x))) : 0;
        const z = Number.isFinite(Number(msg.z)) ? Math.max(-260, Math.min(260, Number(msg.z))) : 4.5;
        const yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : Math.PI;

        if (activeRoom !== nextRoom || activeClientId !== clientId) {
          leaveCurrentRoom();
        }

        activeRoom = nextRoom;
        activeClientId = clientId;

        const roomState = getLiveRoom(nextRoom);
        const peer: PeerPlayer = {
          id: clientId,
          name,
          role,
          x: Math.round(x * 100) / 100,
          z: Math.round(z * 100) / 100,
          yaw: Math.round(yaw * 1000) / 1000,
          moving: false,
          updatedAt: Date.now(),
        };
        roomState.clients.set(clientId, { ws, peer });

        const { data } = readRoomData(nextRoom);
        const peers = Array.from(roomState.clients.values())
          .map((e) => e.peer)
          .filter((p) => p.id !== clientId);

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'init',
              room: nextRoom,
              clientId,
              peers,
              chat: roomState.chat,
              center: data.center,
              roads: data.roads,
              buildings: data.buildings,
              facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
            })
          );
        }

        broadcastRoom(nextRoom, { type: 'peer:joined', room: nextRoom, peer }, clientId);
        return;
      }

      if (!activeRoom || !activeClientId) return;
      const roomState = liveRooms.get(activeRoom);
      if (!roomState) return;
      const self = roomState.clients.get(activeClientId);
      if (!self) return;

      if (type === 'move') {
        const rawX = Number(msg.x);
        const rawZ = Number(msg.z);
        const rawYaw = Number(msg.yaw);
        if (!Number.isFinite(rawX) || !Number.isFinite(rawZ) || !Number.isFinite(rawYaw)) return;
        self.peer.x = Math.round(Math.max(-260, Math.min(260, rawX)) * 100) / 100;
        self.peer.z = Math.round(Math.max(-260, Math.min(260, rawZ)) * 100) / 100;
        self.peer.yaw = Math.round(rawYaw * 1000) / 1000;
        self.peer.moving = Boolean(msg.moving);
        if (msg.role !== undefined) self.peer.role = sanitizeRole(msg.role);
        if (msg.name !== undefined) self.peer.name = sanitizeName(msg.name, self.peer.name);
        self.peer.updatedAt = Date.now();

        broadcastRoom(
          activeRoom,
          { type: 'peer:moved', room: activeRoom, peer: self.peer },
          activeClientId
        );
        return;
      }

      if (type === 'chat') {
        const text = String(msg.text ?? '').trim().slice(0, 180);
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: `cm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          room: activeRoom,
          senderId: self.peer.id,
          senderName: self.peer.name,
          senderRole: self.peer.role,
          text,
          createdAt: Date.now(),
        };
        roomState.chat.push(chatMsg);
        if (roomState.chat.length > 50) {
          roomState.chat.splice(0, roomState.chat.length - 50);
        }
        broadcastRoom(activeRoom, { type: 'chat:new', room: activeRoom, message: chatMsg });
        return;
      }

      if (type === 'game:invite') {
        const game = msg.game === 'karambol' || msg.game === 'catur' ? msg.game : null;
        const toId = String(msg.toId ?? '').trim();
        if (!game || !toId || toId === activeClientId || !roomState.clients.has(toId)) return;
        const invite: LiveInvite = {
          inviteId: `gi_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          game,
          fromId: self.peer.id,
          fromName: self.peer.name,
          toId,
          room: activeRoom,
          createdAt: Date.now(),
        };
        liveInvites.set(invite.inviteId, invite);
        sendToClient(activeRoom, toId, {
          type: 'game:invited',
          room: activeRoom,
          invite: {
            inviteId: invite.inviteId,
            game: invite.game,
            fromId: invite.fromId,
            fromName: invite.fromName,
            toId: invite.toId,
            createdAt: invite.createdAt,
          },
        });
        return;
      }

      if (type === 'game:decline') {
        const inviteId = String(msg.inviteId ?? '').trim();
        const inv = liveInvites.get(inviteId);
        if (!inv || inv.room !== activeRoom || inv.toId !== activeClientId) return;
        liveInvites.delete(inviteId);
        sendToClient(activeRoom, inv.fromId, {
          type: 'game:declined',
          room: activeRoom,
          inviteId,
          byName: self.peer.name,
        });
        return;
      }

      if (type === 'game:accept') {
        const inviteId = String(msg.inviteId ?? '').trim();
        const inv = liveInvites.get(inviteId);
        if (!inv || inv.room !== activeRoom || inv.toId !== activeClientId) return;
        liveInvites.delete(inviteId);
        const inviter = roomState.clients.get(inv.fromId);
        if (!inviter) return;
        const match: LiveMatch = {
          matchId: `gm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          game: inv.game,
          room: activeRoom,
          players: [
            { id: inviter.peer.id, name: inviter.peer.name },
            { id: self.peer.id, name: self.peer.name },
          ],
          startedAt: Date.now(),
        };
        liveMatches.set(match.matchId, match);
        const payload = {
          type: 'game:started',
          room: activeRoom,
          match: {
            matchId: match.matchId,
            game: match.game,
            players: match.players,
            startedAt: match.startedAt,
          },
        };
        sendToClient(activeRoom, match.players[0].id, payload);
        sendToClient(activeRoom, match.players[1].id, payload);
        return;
      }

      if (type === 'game:action') {
        const matchId = String(msg.matchId ?? '').trim();
        const match = liveMatches.get(matchId);
        if (!match || match.room !== activeRoom) return;
        if (match.players[0].id !== activeClientId && match.players[1].id !== activeClientId) return;
        const action =
          msg.action && typeof msg.action === 'object' ? (msg.action as Record<string, unknown>) : null;
        if (!action) return;
        const serializedLen = JSON.stringify(action).length;
        if (serializedLen > 12000) return;
        const other = match.players[0].id === activeClientId ? match.players[1] : match.players[0];
        sendToClient(activeRoom, other.id, {
          type: 'game:action',
          room: activeRoom,
          matchId,
          fromId: activeClientId,
          action,
        });
        return;
      }

      if (type === 'game:leave') {
        const matchId = String(msg.matchId ?? '').trim();
        const match = liveMatches.get(matchId);
        if (!match || match.room !== activeRoom) return;
        if (match.players[0].id !== activeClientId && match.players[1].id !== activeClientId) return;
        const other = match.players[0].id === activeClientId ? match.players[1] : match.players[0];
        liveMatches.delete(matchId);
        sendToClient(activeRoom, other.id, {
          type: 'game:ended',
          room: activeRoom,
          matchId,
          reason: 'opponent_left',
          byName: self.peer.name,
        });
      }
    });

    ws.on('close', leaveCurrentRoom);
    ws.on('error', leaveCurrentRoom);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
