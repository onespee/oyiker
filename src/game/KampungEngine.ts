import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AnyNpcId,
  BuildingOverride,
  FacilityDamage,
  FacilityLevels,
  InteractionPrompt,
  LandmarkAnchor,
  MapDataset,
  PeerPlayer,
  RoleId,
  WeatherCondition,
} from './types';
import { ROLES_BY_ID } from './roles';
import { NPC_PROFILES } from './dialogues';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  buildBalaiRt,
  buildBillboard,
  buildBuildingLabelSprite,
  buildCat,
  buildCharacterRig,
  buildDamageMarkerSprite,
  buildDomeLandmark,
  buildExtrudedHouse,
  buildGapura,
  buildGotSpot,
  buildJemuran,
  buildLandmarkZone,
  buildMallLandmark,
  buildMinimarket,
  buildMotorMatic,
  buildMusala,
  buildNpcGroup,
  buildPortalGang,
  buildPoskamling,
  buildRoadLabelSprite,
  buildRuko,
  buildRumahPemain,
  buildStreetLamp,
  buildTree,
  buildTroublemakerRig,
  buildVehicleMesh,
  buildWarungMbaSri,
  CharacterRig,
} from './models';

export interface ThreatEventPayload {
  type: 'spawned' | 'hit' | 'defeated' | 'escaped';
  kind: 'maling' | 'preman';
  reward?: number;
  heavy?: boolean;
}

export interface TrafficEventPayload {
  type: 'hit' | 'near_miss';
  vehicle: 'mobil' | 'motor';
}

export interface EngineCallbacks {
  onPromptChange: (prompt: InteractionPrompt | null) => void;
  onTelemetry: (data: {
    x: number;
    z: number;
    yaw: number;
    sprinting: boolean;
  }) => void;
  onContextLost: (lost: boolean) => void;
  onThreatEvent?: (event: ThreatEventPayload) => void;
  onTrafficEvent?: (event: TrafficEventPayload) => void;
}

export interface EngineStateSync {
  screen: 'title' | 'playing' | 'summary';
  role: RoleId;
  minutes: number;
  kasRT01: number;
  gotCleaned: boolean[];
  rondaVisited: boolean[];
  jemuranDone: boolean;
  paketTaken: boolean;
  bolaDone: boolean;
  lampuDone: boolean;
  hasKeyItem: boolean;
  phoneOpen: boolean;
  phoneAlertPulse: boolean;
  dialogueNpcId: AnyNpcId | null;
  beaconTarget: { x: number; z: number; label: string } | null;
  needRolePickup: boolean;
  modalOpen?: boolean;
  weatherCondition?: WeatherCondition;
  damagedFacilities?: FacilityDamage[];
}

interface BoxCollider {
  kind: 'box';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PolyCollider {
  kind: 'poly';
  points: Array<{ x: number; z: number }>;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

type WorldCollider = BoxCollider | PolyCollider;

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const qx = ax + t * dx;
  const qz = az + t * dz;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

function pointInPolygon(px: number, pz: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _vFwd = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vMove = new THREE.Vector3();
const _vCamTarget = new THREE.Vector3();
const _vCamDesired = new THREE.Vector3();
const _skyMorning = new THREE.Color('#7eb8da');
const _skyNoon = new THREE.Color('#6db4e0');
const _skyEvening = new THREE.Color('#e29561');
const _skyNight = new THREE.Color('#162238');
const _skyOvercastDay = new THREE.Color('#717e8a');
const _skyOvercastNight = new THREE.Color('#101724');
const _skyRainDay = new THREE.Color('#4a5664');
const _skyRainNight = new THREE.Color('#0b111c');
const _skyTmp = new THREE.Color();
const _sunWarm = new THREE.Color('#fff1cf');
const _sunEvening = new THREE.Color('#ffaf6e');
const _sunNight = new THREE.Color('#6b8ec4');
const _sunTmp = new THREE.Color();

export class KampungEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private nightLights: THREE.PointLight[] = [];
  private lampBulbMats: THREE.MeshStandardMaterial[] = [];
  private windowMats: THREE.MeshStandardMaterial[] = [];

  private worldGroup = new THREE.Group();
  private peerGroup = new THREE.Group();
  private playerRig: CharacterRig | null = null;
  private playerRole: RoleId = 'bapak';
  private peerMeshes = new Map<
    string,
    {
      rig: CharacterRig;
      role: RoleId;
      name: string;
      curX: number;
      curZ: number;
      curYaw: number;
      targetX: number;
      targetZ: number;
      targetYaw: number;
      moving: boolean;
      walkTime: number;
      label: THREE.Sprite;
    }
  >();
  private npcRigs: Array<{
    id: AnyNpcId;
    name: string;
    x: number;
    z: number;
    baseRotY: number;
    rig: CharacterRig;
    marker: THREE.Mesh;
  }> = [];

  private gotTrashGroups: THREE.Group[] = [];
  private jemuranClothes: THREE.Group | null = null;
  private kentonganMesh: THREE.Mesh | null = null;
  private kentonganSwing = 0;
  private paketMesh: THREE.Mesh | null = null;
  private beaconGroup: THREE.Group;
  private beaconRing: THREE.Mesh;
  private beaconArrow: THREE.Mesh;
  private guideArrow: THREE.Group;
  private catGroup: THREE.Group;
  private catPhase = 0;

  private particles: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
  }> = [];

  private colliders: WorldCollider[] = [];
  private buildingObjects: THREE.Object3D[] = [];
  private occlusionMeshes: THREE.Mesh[] = [];
  private occluders: Array<{
    root: THREE.Object3D;
    mats: Array<{ mat: THREE.Material; baseOpacity: number; baseTransparent: boolean }>;
    opacity: number;
  }> = [];
  private blockedSet = new Set<THREE.Object3D>();
  private rayOrigin = new THREE.Vector3();
  private rayDir = new THREE.Vector3();
  private raySide = new THREE.Vector3();
  private rayUp = new THREE.Vector3(0, 1, 0);
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private map: MapDataset;
  private worldScale = 1;
  private overrides: Record<string, BuildingOverride> = {};
  private facilityLevels: FacilityLevels = {
    musala: 1,
    poskamling: 1,
    jalan: 1,
    penerangan: 1,
    gapura: 1,
  };

  // Player kinematics
  private playerX = 0;
  private playerZ = 4.5;
  private playerYaw = Math.PI;
  private walkTime = 0;
  private camYaw = 0;
  private camPitch = 0.42;
  private camPitchOffset = 0;
  private camDist = 9.8;
  private camDistTarget = 9.8;
  private camMode: 'normal' | 'alley' = 'normal';
  private titleOrbit = 0;

  // Inputs
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();
  private sprintHeld = false;

  // Combat & troublemaker state
  private punchTimer = 0;
  private slideTimer = 0;
  private slideDirX = 0;
  private slideDirZ = 1;
  private threatGroup = new THREE.Group();
  private threatSpawnCooldown = 18;
  private activeThreat: {
    kind: 'maling' | 'preman';
    rig: CharacterRig;
    marker: THREE.Sprite;
    x: number;
    z: number;
    vx: number;
    vz: number;
    hp: number;
    maxHp: number;
    life: number;
    stunTimer: number;
    hitFlash: number;
    walkTime: number;
    wanderAngle: number;
    wanderTimer: number;
  } | null = null;

  // Weather rain streaks
  private rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;

  // Traffic (mobil & motor on main roads)
  private trafficGroup = new THREE.Group();
  private trafficSegments: Array<{
    ax: number;
    az: number;
    bx: number;
    bz: number;
    dx: number;
    dz: number;
    len: number;
  }> = [];
  private vehicles: Array<{
    kind: 'mobil' | 'motor';
    group: THREE.Group;
    headlightMat: THREE.MeshStandardMaterial;
    segIdx: number;
    dir: 1 | -1;
    t: number;
    speed: number;
    laneOffset: number;
    x: number;
    z: number;
    hornCooldown: number;
  }> = [];
  private playerHitCooldown = 0;
  private playerStaggerTimer = 0;
  private knockVx = 0;
  private knockVz = 0;

  // Damaged facilities floating badges
  private damageGroup = new THREE.Group();
  private lastDamageSig = '';
  private damageSprites: THREE.Sprite[] = [];
  private lastNightFactor = 0;

  private state: EngineStateSync;
  private callbacks: EngineCallbacks;
  private lastPromptKey = '';
  private telemetryTimer = 0;

  constructor(
    container: HTMLElement,
    initialMap: MapDataset,
    initialState: EngineStateSync,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.map = this.expandMapForPlayability(initialMap);
    this.state = { ...initialState };
    this.playerRole = initialState.role;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 390, container.clientHeight || 720);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7eb8da');
    this.scene.fog = new THREE.Fog('#7eb8da', 110, 520);

    this.camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || 390) / (container.clientHeight || 720),
      0.2,
      900
    );

    // Studio RoomEnvironment reflection on every device
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Lighting rig (warm sun key + cool hemisphere fill)
    this.hemiLight = new THREE.HemisphereLight(0xaad8f5, 0x5c5342, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1cf, 1.85);
    this.sunLight.position.set(22, 32, 18);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 1024;
      this.sunLight.shadow.mapSize.height = 1024;
      const d = 34;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 90;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.sunLight);

    this.scene.add(this.worldGroup);
    this.scene.add(this.peerGroup);
    this.scene.add(this.threatGroup);
    this.scene.add(this.trafficGroup);
    this.scene.add(this.damageGroup);
    this.initRainSystem();

    // Active mission ground beacon
    this.beaconGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.95, 1.32, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf2b705,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.beaconRing.position.y = 0.09;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.45, 11.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf2b705,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 5.75;

    // Floating inverted chevron/arrow high above the destination (visible over rooftops)
    this.beaconArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.3, 4),
      new THREE.MeshStandardMaterial({
        color: 0xf2b705,
        emissive: 0xf2b705,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    this.beaconArrow.rotation.x = Math.PI;
    this.beaconArrow.position.y = 5.6;

    this.beaconGroup.add(this.beaconRing, pillar, this.beaconArrow);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // 3D GPS Directional Arrow above the player pointing to the current mission target
    this.guideArrow = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xf2b705,
      emissive: 0xd99b00,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.55), arrowMat);
    shaft.position.z = 0.05;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 4), arrowMat);
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.52;
    this.guideArrow.add(shaft, head);
    this.guideArrow.visible = false;
    this.scene.add(this.guideArrow);

    // Cute wandering orange cat
    this.catGroup = buildCat();
    this.scene.add(this.catGroup);

    this.buildWorld();
    this.rebuildPlayer(this.playerRole);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.tick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || 390;
    const h = this.container.clientHeight || 720;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      this.keys.add(k);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.sprintHeld = false;
  };

  public setJoystick(x: number, y: number) {
    this.joyX = x;
    this.joyY = y;
  }

  public setSprint(active: boolean) {
    this.sprintHeld = active;
  }

  public triggerPunch() {
    if (this.punchTimer > 0.05 || this.slideTimer > 0.08) return;
    if (
      this.state.screen !== 'playing' ||
      this.state.dialogueNpcId ||
      this.state.phoneOpen ||
      this.state.modalOpen
    ) {
      return;
    }
    this.punchTimer = 0.36;
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);
    this.triggerBurst(this.playerX + fx * 0.9, 1.35, this.playerZ + fz * 0.9, 0xfef08a, 5);
    this.checkThreatHit(2.85, 1, false);
  }

  public triggerSlide() {
    if (this.slideTimer > 0.08) return;
    if (
      this.state.screen !== 'playing' ||
      this.state.dialogueNpcId ||
      this.state.phoneOpen ||
      this.state.modalOpen
    ) {
      return;
    }
    this.slideTimer = 0.56;
    this.slideDirX = Math.sin(this.playerYaw);
    this.slideDirZ = Math.cos(this.playerYaw);
    this.triggerBurst(this.playerX, 0.25, this.playerZ, 0xd6d3d1, 8);
    this.checkThreatHit(3.45, 2, true);
  }

  public spawnTroublemaker(forcedKind?: 'maling' | 'preman') {
    if (this.activeThreat) {
      // Guide player to existing troublemaker
      this.callbacks.onThreatEvent?.({ type: 'spawned', kind: this.activeThreat.kind });
      return;
    }
    const kind: 'maling' | 'preman' =
      forcedKind ?? (Math.random() < 0.52 ? 'maling' : 'preman');
    const built = buildTroublemakerRig(kind, this.textures);
    let sx = this.playerX + Math.cos(Math.random() * Math.PI * 2) * 14;
    let sz = this.playerZ + Math.sin(Math.random() * Math.PI * 2) * 14;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const cx = this.playerX + Math.cos(ang) * 14;
      const cz = this.playerZ + Math.sin(ang) * 14;
      if (!this.collidersCheckSlide(cx, cz)) {
        sx = cx;
        sz = cz;
        break;
      }
    }
    built.rig.root.position.set(sx, 0, sz);
    this.threatGroup.add(built.rig.root);
    this.activeThreat = {
      kind,
      rig: built.rig,
      marker: built.marker,
      x: sx,
      z: sz,
      vx: 0,
      vz: 0,
      hp: kind === 'preman' ? 4 : 2,
      maxHp: kind === 'preman' ? 4 : 2,
      life: kind === 'maling' ? 38 : 48,
      stunTimer: 0,
      hitFlash: 0,
      walkTime: 0,
      wanderAngle: Math.random() * Math.PI * 2,
      wanderTimer: 1.5,
    };
    this.callbacks.onThreatEvent?.({ type: 'spawned', kind });
  }

  private clearActiveThreat() {
    if (!this.activeThreat) return;
    this.threatGroup.remove(this.activeThreat.rig.root);
    this.activeThreat.marker.material.map?.dispose();
    this.activeThreat.marker.material.dispose();
    this.activeThreat = null;
  }

  private checkThreatHit(range: number, dmg: number, knockdown: boolean) {
    const t = this.activeThreat;
    if (!t) return;
    const dist = Math.hypot(t.x - this.playerX, t.z - this.playerZ);
    if (dist > range) return;

    t.hp -= dmg;
    t.hitFlash = 0.25;
    const dx = t.x - this.playerX;
    const dz = t.z - this.playerZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const push = knockdown ? 7.5 : 4.2;
    t.vx = (dx / len) * push;
    t.vz = (dz / len) * push;
    if (knockdown) {
      t.stunTimer = 2.2;
    }
    this.triggerBurst(t.x, 1.35, t.z, knockdown ? 0x38bdf8 : 0xef4444, knockdown ? 14 : 10);

    if (t.hp <= 0) {
      const kind = t.kind;
      const reward = kind === 'preman' ? 35000 : 25000;
      this.triggerBurst(t.x, 1.2, t.z, 0xf2b705, 18);
      this.clearActiveThreat();
      this.threatSpawnCooldown = 48 + Math.random() * 18;
      this.callbacks.onThreatEvent?.({ type: 'defeated', kind, reward, heavy: knockdown });
    } else {
      this.callbacks.onThreatEvent?.({ type: 'hit', kind: t.kind, heavy: knockdown });
    }
  }

  public rotateCamera(deltaYaw: number, deltaPitch: number) {
    // Crisp, zero-lag camera rotation for mobile touch & mouse drag
    this.camYaw -= deltaYaw * 0.0115;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + deltaPitch * 0.0055, 0.2, 1.08);
  }

  public zoomCamera(deltaDist: number) {
    this.camDistTarget = THREE.MathUtils.clamp(this.camDistTarget + deltaDist, 4.8, 26.0);
  }

  public setCameraMode(mode: 'normal' | 'alley') {
    this.camMode = mode;
    if (mode === 'alley') {
      this.camPitch = 0.96;
      this.camDistTarget = Math.max(this.camDistTarget, 12.8);
    } else {
      this.camPitch = 0.42;
      this.camDistTarget = 9.8;
    }
  }

  public getCameraMode(): 'normal' | 'alley' {
    return this.camMode;
  }

  public pickBuildingAtClientPoint(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.buildingObjects, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (typeof cur.userData?.buildingId === 'string') {
          return cur.userData.buildingId as string;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  private expandMapForPlayability(raw: MapDataset): MapDataset {
    // Expand tight real-world kampung alleys in 3D space while keeping Google Maps/OSM 1:1 accurate
    const isScaled = raw.source === 'osm_live' || raw.source === 'custom_empty';
    const scale = isScaled ? 1.55 : 1;
    const footprintScale = raw.source === 'osm_live' ? 0.78 : 1;
    this.worldScale = scale;

    const roads = raw.roads.map((r) => ({
      ...r,
      width: Math.min(11.5, Math.max(5.6, r.width * (isScaled ? 1.3 : 1.08))),
      points: r.points.map((p) => ({ x: p.x * scale, z: p.z * scale })),
    }));

    const buildings = raw.buildings.map((b) => {
      const cx = b.cx * scale;
      const cz = b.cz * scale;
      const fpScale = b.landmarkType ? 1.0 : footprintScale;
      return {
        ...b,
        cx,
        cz,
        polygon: b.polygon.map((p) => ({
          x: cx + (p.x - b.cx) * fpScale,
          z: cz + (p.z - b.cz) * fpScale,
        })),
      };
    });

    const anchors = { ...raw.anchors };
    (Object.keys(anchors) as Array<keyof MapDataset['anchors']>).forEach((k) => {
      const a = anchors[k];
      anchors[k] = { ...a, x: a.x * scale, z: a.z * scale };
    });

    return {
      ...raw,
      radius: raw.radius * scale,
      roads,
      buildings,
      anchors,
    };
  }

  public updateMap(nextMap: MapDataset, nextOverrides?: Record<string, BuildingOverride>) {
    this.map = this.expandMapForPlayability(nextMap);
    if (nextOverrides) this.overrides = { ...nextOverrides };
    this.buildWorld();
    this.rebuildPlayer(this.playerRole);
  }

  public setBuildingOverrides(nextOverrides: Record<string, BuildingOverride>) {
    this.overrides = { ...nextOverrides };
    this.buildWorld();
    this.rebuildPlayer(this.playerRole);
  }

  public updateFacilityLevels(levels: FacilityLevels) {
    const next: FacilityLevels = {
      musala: Math.max(1, Math.min(3, Math.floor(levels.musala || 1))),
      poskamling: Math.max(1, Math.min(3, Math.floor(levels.poskamling || 1))),
      jalan: Math.max(1, Math.min(3, Math.floor(levels.jalan || 1))),
      penerangan: Math.max(1, Math.min(3, Math.floor(levels.penerangan || 1))),
      gapura: Math.max(1, Math.min(3, Math.floor(levels.gapura || 1))),
    };
    const prev = this.facilityLevels;
    if (
      prev.musala === next.musala &&
      prev.poskamling === next.poskamling &&
      prev.jalan === next.jalan &&
      prev.penerangan === next.penerangan &&
      prev.gapura === next.gapura
    ) {
      return;
    }
    this.facilityLevels = next;
    this.buildWorld();
    this.rebuildPlayer(this.playerRole);
  }

  public syncState(next: EngineStateSync) {
    const roleChanged = next.role !== this.playerRole;
    const nowFrozen =
      next.screen !== 'playing' ||
      next.dialogueNpcId !== null ||
      next.phoneOpen ||
      Boolean(next.modalOpen);
    if (nowFrozen) {
      this.joyX = 0;
      this.joyY = 0;
      this.sprintHeld = false;
    }
    this.state = { ...next };
    if (roleChanged) {
      this.playerRole = next.role;
      this.rebuildPlayer(next.role);
    }
    this.applyTaskVisuals();
  }

  public triggerBurst(x: number, y: number, z: number, color: number, count = 12) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 2.2 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0.75 + Math.random() * 0.35,
      });
    }
  }

  public triggerKentonganHit() {
    this.kentonganSwing = 1.0;
    const p = this.map.anchors.poskamling;
    this.triggerBurst(p.x - 1.35, 2.2, p.z + 1.35, 0xf2b705, 8);
  }

  public resetPlayerPosition() {
    this.playerX = 0;
    this.playerZ = 4.5;
    this.playerYaw = Math.PI;
    this.camYaw = 0;
    this.ensurePlayerUnstuck(true);
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    }
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private buildWorld() {
    this.clearGroup(this.worldGroup);
    this.colliders = [];
    this.buildingObjects = [];
    this.occlusionMeshes = [];
    this.occluders = [];
    this.blockedSet.clear();
    this.npcRigs = [];
    this.nightLights = [];
    this.lampBulbMats = [];
    this.windowMats = [];
    this.gotTrashGroups = [];
    this.jemuranClothes = null;
    this.paketMesh = null;

    // Ground plane extending beyond playable zone to horizon fog
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1500, 1500),
      new THREE.MeshStandardMaterial({ map: this.textures.grass, roughness: 0.96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Walkable roads & alleys from MapDataset upgraded by `jalan` level (Lv 1-3)
    const jalanLv = this.facilityLevels.jalan;
    const roadMat = new THREE.MeshStandardMaterial({
      color: jalanLv === 3 ? 0x66707c : jalanLv === 2 ? 0x9fa8b4 : 0xffffff,
      map: this.textures.asphalt,
      roughness: jalanLv === 3 ? 0.78 : jalanLv === 2 ? 0.84 : 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const customRoadMat = new THREE.MeshStandardMaterial({
      color: jalanLv === 3 ? 0x5c6672 : jalanLv === 2 ? 0x96a0ac : 0xf4f7fa,
      map: this.textures.asphalt,
      roughness: jalanLv === 3 ? 0.76 : jalanLv === 2 ? 0.82 : 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const curbMat =
      jalanLv >= 2
        ? new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.88 })
        : null;
    const stripeMat =
      jalanLv === 3
        ? new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        : null;
    const placedRoadLabels: Array<{ name: string; x: number; z: number }> = [];
    const genericRoadNames = new Set(['Jalan Dinoyo', 'Gang Dinoyo', '']);

    for (const r of this.map.roads) {
      const isCustom = r.kind === 'custom_gang';
      const segMat = isCustom ? customRoadMat : roadMat;
      const segY = isCustom ? 0.048 : 0.04;
      let bestSegMid: { x: number; z: number; len: number } | null = null;

      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) continue;
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        const angle = Math.atan2(dx, dz);
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(r.width, 0.08, len + r.width * 0.5),
          segMat
        );
        seg.position.set(mx, segY, mz);
        seg.rotation.y = angle;
        seg.receiveShadow = true;
        this.worldGroup.add(seg);

        // Lv 2+: crisp sidewalk curbs on both edges
        if (curbMat && len >= 3.2) {
          const nx = dz / len;
          const nz = -dx / len;
          const curbOffset = r.width / 2 + 0.14;
          [-1, 1].forEach((side) => {
            const curb = new THREE.Mesh(
              new THREE.BoxGeometry(0.28, 0.15, len),
              curbMat
            );
            curb.position.set(mx + nx * curbOffset * side, segY + 0.055, mz + nz * curbOffset * side);
            curb.rotation.y = angle;
            curb.receiveShadow = true;
            this.worldGroup.add(curb);
          });
        }

        // Lv 3: Boulevard dashed center lane stripes
        if (stripeMat && len >= 4.0) {
          const ux = dx / len;
          const uz = dz / len;
          const step = 4.2;
          for (let d = 1.6; d < len - 1.2; d += step) {
            const sx = a.x + ux * d;
            const sz = a.z + uz * d;
            const dash = new THREE.Mesh(
              new THREE.BoxGeometry(0.18, 0.02, Math.min(1.9, len - d)),
              stripeMat
            );
            dash.position.set(sx, segY + 0.052, sz);
            dash.rotation.y = angle;
            this.worldGroup.add(dash);
          }
        }

        if (!bestSegMid || len > bestSegMid.len) {
          bestSegMid = { x: mx, z: mz, len };
        }
      }

      const trimmedName = (r.name ?? '').trim();
      if (bestSegMid && !genericRoadNames.has(trimmedName) && (isCustom || bestSegMid.len >= 5)) {
        const tooClose = placedRoadLabels.some(
          (pl) =>
            pl.name.toLowerCase() === trimmedName.toLowerCase() &&
            Math.hypot(pl.x - bestSegMid!.x, pl.z - bestSegMid!.z) < 28
        );
        if (!tooClose) {
          placedRoadLabels.push({ name: trimmedName, x: bestSegMid.x, z: bestSegMid.z });
          const sprite = buildRoadLabelSprite(trimmedName, isCustom);
          sprite.position.set(bestSegMid.x, isCustom ? 2.4 : 2.1, bestSegMid.z);
          this.worldGroup.add(sprite);
        }
      }
    }

    const isCustomEmpty = this.map.source === 'custom_empty';

    // Subtle origin marker when land is completely empty so starting spot feels intentional
    if (isCustomEmpty && this.map.roads.length === 0 && this.map.buildings.length === 0) {
      const originRing = new THREE.Mesh(
        new THREE.RingGeometry(1.8, 2.15, 36),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      originRing.rotation.x = -Math.PI / 2;
      originRing.position.set(0, 0.03, 0);
      this.worldGroup.add(originRing);

      const gridHelper = new THREE.GridHelper(120, 24, 0xffffff, 0xffffff);
      const gm = gridHelper.material as THREE.Material;
      gm.transparent = true;
      gm.opacity = 0.14;
      gridHelper.position.y = 0.02;
      this.worldGroup.add(gridHelper);
    }

    // Lapangan Mini walkable gray marking only in legacy preset/OSM mode
    if (!isCustomEmpty) {
      const plaza = new THREE.Mesh(
        new THREE.PlaneGeometry(10.5, 9.5),
        new THREE.MeshStandardMaterial({
          color: 0xb0b6be,
          roughness: 0.94,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      plaza.rotation.x = -Math.PI / 2;
      plaza.position.set(0, 0.04, 5.5);
      plaza.receiveShadow = true;
      this.worldGroup.add(plaza);
    }

    // Track which landmark kinds were explicitly placed by user / Admin
    const overriddenKinds = new Set<string>();
    for (const b of this.map.buildings) {
      const ov = this.overrides[b.id];
      if (ov && ov.kind !== 'house') overriddenKinds.add(ov.kind);
    }

    // Extruded kampung houses from OSM / fallback — transformed live by Admin overrides & recorded place kinds!
    for (const b of this.map.buildings) {
      const ov = this.overrides[b.id];
      const effectiveKind = ov?.kind ?? b.suggestedKind;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const p of b.polygon) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      const bw = Math.max(3.6, maxX - minX);
      const bd = Math.max(3.6, maxZ - minZ);

      let obj: THREE.Group;
      let badgeColor = '#f2b705';
      let isWorldOriginMesh = false;
      let isWalkableZone = false;

      if (ov?.kind === 'poskamling') {
        const pk = buildPoskamling(this.textures, this.facilityLevels.poskamling);
        pk.group.position.set(b.cx, 0, b.cz);
        this.kentonganMesh = pk.kentonganMesh;
        this.lampBulbMats.push(pk.lampBulb);
        const posLight = new THREE.PointLight(
          0xffcf6e,
          0,
          this.facilityLevels.poskamling === 3 ? 18 : 14,
          1.7
        );
        posLight.position.set(b.cx, this.facilityLevels.poskamling === 3 ? 4.4 : 2.8, b.cz + 0.8);
        this.worldGroup.add(posLight);
        this.nightLights.push(posLight);
        obj = pk.group;
        badgeColor = '#a3e635';
      } else if (ov?.kind === 'warung') {
        const w = buildWarungMbaSri(this.textures);
        w.group.position.set(b.cx, 0, b.cz);
        this.lampBulbMats.push(w.lampBulb);
        const wLight = new THREE.PointLight(0xffd27d, 0, 13, 1.8);
        wLight.position.set(b.cx + 2, 2.4, b.cz);
        this.worldGroup.add(wLight);
        this.nightLights.push(wLight);
        obj = w.group;
        badgeColor = '#fb923c';
      } else if (effectiveKind === 'musala' || (!ov && b.landmarkType === 'masjid')) {
        const isBigMasjid = Math.max(bw, bd) >= 22;
        obj = buildMusala(this.textures, Math.max(this.facilityLevels.musala, isBigMasjid ? 3 : 2));
        if (isBigMasjid) {
          const s = Math.min(2.4, Math.max(1.25, Math.min(bw, bd) / 15));
          obj.scale.set(s, s * 0.9, s);
        }
        obj.position.set(b.cx, 0, b.cz);
        badgeColor = '#34d399';
      } else if (effectiveKind === 'balai_rt') {
        const br = buildBalaiRt(ov?.label || b.name || 'BALAI RT', this.textures);
        br.group.position.set(b.cx, 0, b.cz);
        this.lampBulbMats.push(br.lampBulb);
        const brLight = new THREE.PointLight(0xffd27d, 0, 18, 1.6);
        brLight.position.set(b.cx, 3.0, b.cz + 1.0);
        this.worldGroup.add(brLight);
        this.nightLights.push(brLight);
        obj = br.group;
        badgeColor = '#eab308';
      } else if (!ov && b.landmarkType === 'dome') {
        obj = buildDomeLandmark(b, this.textures);
        isWorldOriginMesh = true;
        badgeColor = '#0ea5e9';
      } else if (!ov && b.landmarkType === 'mall') {
        obj = buildMallLandmark(b, 0xf1f5f9, 0xf59e0b, this.textures, this.windowMats);
        isWorldOriginMesh = true;
        badgeColor = '#f59e0b';
      } else if (!ov && b.landmarkType === 'pasar') {
        obj = buildMallLandmark(b, 0xf7efe4, 0xf97316, this.textures, this.windowMats);
        isWorldOriginMesh = true;
        badgeColor = '#fb923c';
      } else if (!ov && b.landmarkType === 'kampus') {
        if (b.height < 1) {
          obj = buildLandmarkZone(b, 0x0d9488, 0x14b8a6);
          isWalkableZone = true;
        } else {
          obj = buildMallLandmark(b, 0xeef5f4, 0x0f766e, this.textures, this.windowMats);
        }
        isWorldOriginMesh = true;
        badgeColor = '#14b8a6';
      } else if (!ov && b.landmarkType === 'sekolah') {
        if (b.height < 1) {
          obj = buildLandmarkZone(b, 0x6366f1, 0x818cf8);
          isWalkableZone = true;
        } else {
          obj = buildMallLandmark(b, 0xf4f4f8, 0x6366f1, this.textures, this.windowMats);
        }
        isWorldOriginMesh = true;
        badgeColor = '#818cf8';
      } else if (!ov && b.landmarkType === 'ibadah') {
        obj = buildMallLandmark(b, 0xf5f3ff, 0x9333ea, this.textures, this.windowMats);
        isWorldOriginMesh = true;
        badgeColor = '#c084fc';
      } else if (ov?.kind === 'rumah_pemain') {
        obj = buildRumahPemain(this.textures);
        obj.position.set(b.cx, 0, b.cz);
        badgeColor = '#4ade80';
      } else if (effectiveKind === 'ruko' || (effectiveKind === 'warung' && !ov)) {
        obj = buildRuko(bw, bd, b.height, this.textures);
        obj.position.set(b.cx, 0, b.cz);
        badgeColor = effectiveKind === 'warung' ? '#fb923c' : '#38bdf8';
      } else if (ov?.kind === 'gapura') {
        const p0 = b.polygon[0];
        const p1 = b.polygon[1];
        const span = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : bw;
        const rotY = p0 && p1 ? -Math.atan2(p1.z - p0.z, p1.x - p0.x) : 0;
        obj = buildGapura(
          ov.label || b.name || 'GAPURA',
          Math.max(6.4, span * 0.95),
          this.facilityLevels.gapura
        );
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = rotY;
        badgeColor = '#ef4444';
      } else if (effectiveKind === 'minimarket') {
        const p0 = b.polygon[0];
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        const rotY = p0 && p1 ? -Math.atan2(p1.z - p0.z, p1.x - p0.x) : 0;
        const mm = buildMinimarket(
          edgeW,
          edgeD,
          b.height,
          ov?.label || b.name || 'INDOMARET',
          this.textures,
          this.renderer.capabilities.getMaxAnisotropy()
        );
        if (mm.lampBulbs[0]) this.windowMats.push(mm.lampBulbs[0]);
        mm.lampBulbs.slice(1).forEach((m) => this.lampBulbMats.push(m));
        const mmLight = new THREE.PointLight(0xfff4d4, 0, 16, 1.6);
        mmLight.position.set(0, 3.2, edgeD / 2 + 1.8);
        mm.group.add(mmLight);
        this.nightLights.push(mmLight);
        obj = mm.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = rotY;
        badgeColor = '#0b5cab';
      } else if (ov?.kind === 'billboard') {
        const p0 = b.polygon[0];
        const p1 = b.polygon[1];
        const edgeW = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : bw;
        const rotY = p0 && p1 ? -Math.atan2(p1.z - p0.z, p1.x - p0.x) : 0;
        const bb = buildBillboard(
          edgeW,
          b.height,
          ov.label || b.name || 'PASANG IKLAN',
          ov.imageUrl,
          this.renderer.capabilities.getMaxAnisotropy()
        );
        if (bb.lampBulbs[0]) this.windowMats.push(bb.lampBulbs[0]);
        bb.lampBulbs.slice(1).forEach((m) => this.lampBulbMats.push(m));
        obj = bb.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = rotY;
        badgeColor = '#f59e0b';
      } else {
        obj = buildExtrudedHouse(b, this.textures, this.windowMats);
        isWorldOriginMesh = true;
      }

      const displayLabel = ov?.label || b.name;
      if (
        displayLabel &&
        effectiveKind !== 'gapura' &&
        effectiveKind !== 'minimarket' &&
        effectiveKind !== 'billboard'
      ) {
        const sprite = buildBuildingLabelSprite(displayLabel, badgeColor);
        const isMajorLandmark = Boolean(b.landmarkType && !ov);
        const labelScale = isMajorLandmark ? (isWalkableZone ? 3.2 : 2.35) : 1.0;
        sprite.scale.multiplyScalar(labelScale);
        const labelY = isWalkableZone
          ? 24
          : isMajorLandmark
            ? Math.max(18, b.height + 11)
            : Math.max(5.8, b.height + 2.8);
        sprite.position.set(0, labelY, 0);
        if (!isWorldOriginMesh) {
          obj.add(sprite);
        } else {
          sprite.position.set(b.cx, labelY, b.cz);
          this.worldGroup.add(sprite);
        }
      }

      obj.userData.buildingId = b.id;
      this.worldGroup.add(obj);
      if (!isWalkableZone) {
        this.buildingObjects.push(obj);
      }

      // Register unique opaque materials so walls fade see-through when blocking the camera in narrow alleys
      if (!isWalkableZone) {
        const seenMats = new Set<THREE.Material>();
        const recMats: Array<{ mat: THREE.Material; baseOpacity: number; baseTransparent: boolean }> = [];
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh && !(child instanceof THREE.Sprite)) {
            this.occlusionMeshes.push(child);
            const list = Array.isArray(child.material) ? child.material : [child.material];
            for (const m of list) {
              if (!m || seenMats.has(m)) continue;
              seenMats.add(m);
              recMats.push({
                mat: m,
                baseOpacity: m.opacity ?? 1,
                baseTransparent: m.transparent,
              });
            }
          }
        });
        if (recMats.length > 0) {
          this.occluders.push({ root: obj, mats: recMats, opacity: 1 });
        }
      }

      const validBounds =
        Number.isFinite(minX) &&
        Number.isFinite(maxX) &&
        Number.isFinite(minZ) &&
        Number.isFinite(maxZ) &&
        Number.isFinite(b.cx) &&
        Number.isFinite(b.cz);

      // Exact polygon collision — never block players inside walkable campus/school zones, Poskamling, or Gapura
      if (validBounds && !isWalkableZone && ov?.kind !== 'poskamling' && ov?.kind !== 'gapura') {
        if (ov?.kind === 'billboard') {
          // Narrow concrete monopole footing so players can walk smoothly past roadside billboards
          this.colliders.push({
            kind: 'box',
            minX: b.cx - 0.78,
            maxX: b.cx + 0.78,
            minZ: b.cz - 0.78,
            maxZ: b.cz + 0.78,
          });
        } else if (
          ov?.kind === 'rumah_pemain' ||
          ov?.kind === 'warung' ||
          ov?.kind === 'musala' ||
          ov?.kind === 'balai_rt'
        ) {
          const halfW = ov.kind === 'balai_rt' ? 4.2 : 2.3;
          const halfD = ov.kind === 'balai_rt' ? 3.5 : 2.0;
          this.colliders.push({
            kind: 'box',
            minX: b.cx - halfW,
            maxX: b.cx + halfW,
            minZ: b.cz - halfD,
            maxZ: b.cz + halfD,
          });
        } else if (b.polygon.length >= 3) {
          this.colliders.push({
            kind: 'poly',
            points: b.polygon,
            minX,
            maxX,
            minZ,
            maxZ,
          });
        } else {
          this.colliders.push({ kind: 'box', minX, maxX, minZ, maxZ });
        }
      }
    }

    const A = this.map.anchors;

    if (isCustomEmpty) {
      // Custom-built world: only spawn props & NPCs beside landmarks actually built by the user!
      if (overriddenKinds.has('rumah_pemain')) {
        const jemuran = buildJemuran();
        jemuran.group.position.set(A.jemuran.x, 0, A.jemuran.z);
        this.worldGroup.add(jemuran.group);
        this.jemuranClothes = jemuran.clothesGroup;
      }

      if (overriddenKinds.has('poskamling')) {
        const motor1 = buildMotorMatic(0xd94e4e);
        motor1.position.set(A.poskamling.x - 3.6, 0, A.poskamling.z + 2.4);
        motor1.rotation.y = 0.6;
        this.worldGroup.add(motor1);
        const pakJai = NPC_PROFILES.find((n) => n.id === 'pak_jai');
        if (pakJai) {
          const built = buildNpcGroup(pakJai, this.textures);
          this.worldGroup.add(built.rig.root);
          this.npcRigs.push({
            id: pakJai.id,
            name: pakJai.name,
            x: A.poskamling.x + 2.2,
            z: A.poskamling.z + 2.6,
            baseRotY: Math.PI,
            rig: built.rig,
            marker: built.marker,
          });
        }
      }

      if (overriddenKinds.has('warung')) {
        const motor2 = buildMotorMatic(0x2b50aa);
        motor2.position.set(A.warung_sri.x + 3.6, 0, A.warung_sri.z + 2.0);
        motor2.rotation.y = -1.1;
        this.worldGroup.add(motor2);
        const mbaSri = NPC_PROFILES.find((n) => n.id === 'mba_sri');
        if (mbaSri) {
          const built = buildNpcGroup(mbaSri, this.textures);
          this.worldGroup.add(built.rig.root);
          this.npcRigs.push({
            id: mbaSri.id,
            name: mbaSri.name,
            x: A.warung_sri.x - 2.6,
            z: A.warung_sri.z + 1.8,
            baseRotY: 0,
            rig: built.rig,
            marker: built.marker,
          });
        }
      }

      if (overriddenKinds.has('musala')) {
        const pakHasan = NPC_PROFILES.find((n) => n.id === 'pak_hasan');
        if (pakHasan) {
          const built = buildNpcGroup(pakHasan, this.textures);
          this.worldGroup.add(built.rig.root);
          this.npcRigs.push({
            id: pakHasan.id,
            name: pakHasan.name,
            x: A.musala.x + 2.8,
            z: A.musala.z + 2.8,
            baseRotY: -Math.PI / 2,
            rig: built.rig,
            marker: built.marker,
          });
        }
      }

      // Dynamic roadside street lamps in custom_empty mode scaled by `penerangan` level
      const lampLv = this.facilityLevels.penerangan;
      const lampSpacing = lampLv === 3 ? 18 : lampLv === 2 ? 24 : 36;
      const placedLamps: Array<{ x: number; z: number }> = [];
      const maxDynLights = lampLv === 3 ? 9 : lampLv === 2 ? 7 : 5;
      let dynLightCount = 0;

      for (const r of this.map.roads) {
        for (let i = 0; i < r.points.length - 1; i++) {
          const a = r.points[i];
          const b = r.points[i + 1];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const len = Math.hypot(dx, dz);
          if (len < 12) continue;
          const ux = dx / len;
          const uz = dz / len;
          const nx = uz;
          const nz = -ux;
          const edgeOffset = r.width / 2 + 0.85;
          const rotY = -Math.atan2(dz, dx) + Math.PI / 2;

          for (let d = 6; d < len - 4; d += lampSpacing) {
            const side = placedLamps.length % 2 === 0 ? 1 : -1;
            const lx = a.x + ux * d + nx * edgeOffset * side;
            const lz = a.z + uz * d + nz * edgeOffset * side;
            if (Math.abs(lx) > 130 || Math.abs(lz) > 130) continue;
            const tooCloseLamp = placedLamps.some((p) => Math.hypot(p.x - lx, p.z - lz) < lampSpacing * 0.6);
            if (tooCloseLamp) continue;
            const hitsBuilding = this.map.buildings.some((mb) => Math.hypot(mb.cx - lx, mb.cz - lz) < 4.5);
            if (hitsBuilding) continue;

            placedLamps.push({ x: lx, z: lz });
            const lamp = buildStreetLamp(lampLv);
            lamp.group.position.set(lx, 0, lz);
            lamp.group.rotation.y = side === 1 ? rotY : rotY + Math.PI;
            this.worldGroup.add(lamp.group);
            this.lampBulbMats.push(lamp.bulbMat);

            if (dynLightCount < maxDynLights && Math.hypot(lx, lz) < 75) {
              const pt = new THREE.PointLight(
                lampLv >= 2 ? 0xffdd94 : 0xffcf70,
                0,
                lampLv === 3 ? 22 : lampLv === 2 ? 18 : 14,
                1.6
              );
              pt.position.set(lx, lampLv === 3 ? 5.2 : 4.2, lz);
              this.worldGroup.add(pt);
              this.nightLights.push(pt);
              dynLightCount++;
            }
            if (placedLamps.length >= 24) break;
          }
          if (placedLamps.length >= 24) break;
        }
        if (placedLamps.length >= 24) break;
      }

      // Distant soft horizon trees well outside the buildable RT area
      const horizonTrees: Array<[number, number, number]> = [
        [-130, -90, 1.9],
        [-75, -135, 2.0],
        [15, -140, 1.85],
        [95, -115, 2.1],
        [138, -40, 1.9],
        [136, 55, 2.0],
        [88, 128, 1.9],
        [0, 142, 2.1],
        [-92, 122, 1.85],
        [-136, 40, 2.0],
      ];
      for (const [tx, tz, ts] of horizonTrees) {
        const tree = buildTree(ts);
        tree.position.set(tx, 0, tz);
        this.worldGroup.add(tree);
      }

      this.applyTaskVisuals();
      this.ensurePlayerUnstuck(false);
      return;
    }

    // Default fallback landmarks if not yet mapped to an OSM building by Admin
    if (!overriddenKinds.has('rumah_pemain')) {
      const rumahPemain = buildRumahPemain(this.textures);
      rumahPemain.position.set(A.rumah_pemain.x, 0, A.rumah_pemain.z);
      this.worldGroup.add(rumahPemain);
      this.colliders.push({
        kind: 'box',
        minX: A.rumah_pemain.x - 2.8,
        maxX: A.rumah_pemain.x + 2.8,
        minZ: A.rumah_pemain.z - 2.1,
        maxZ: A.rumah_pemain.z + 2.1,
      });
    }

    if (!overriddenKinds.has('poskamling')) {
      const poskamling = buildPoskamling(this.textures, this.facilityLevels.poskamling);
      poskamling.group.position.set(A.poskamling.x, 0, A.poskamling.z);
      this.worldGroup.add(poskamling.group);
      this.kentonganMesh = poskamling.kentonganMesh;
      this.lampBulbMats.push(poskamling.lampBulb);
      const posLight = new THREE.PointLight(
        0xffcf6e,
        0,
        this.facilityLevels.poskamling === 3 ? 18 : 14,
        1.7
      );
      posLight.position.set(
        A.poskamling.x,
        this.facilityLevels.poskamling === 3 ? 4.4 : 2.8,
        A.poskamling.z + 0.5
      );
      this.worldGroup.add(posLight);
      this.nightLights.push(posLight);
    }

    if (!overriddenKinds.has('warung')) {
      const warung = buildWarungMbaSri(this.textures);
      warung.group.position.set(A.warung_sri.x, 0, A.warung_sri.z);
      warung.group.rotation.y = A.warung_sri.rotY;
      this.worldGroup.add(warung.group);
      this.lampBulbMats.push(warung.lampBulb);
      const warungLight = new THREE.PointLight(0xffd27d, 0, 13, 1.8);
      warungLight.position.set(A.warung_sri.x + 2.2, 2.4, A.warung_sri.z);
      this.worldGroup.add(warungLight);
      this.nightLights.push(warungLight);
      this.colliders.push({
        kind: 'box',
        minX: A.warung_sri.x - 1.6,
        maxX: A.warung_sri.x + 1.6,
        minZ: A.warung_sri.z - 2.2,
        maxZ: A.warung_sri.z + 2.2,
      });
    }

    if (!overriddenKinds.has('musala')) {
      const musala = buildMusala(this.textures, this.facilityLevels.musala);
      musala.position.set(A.musala.x, 0, A.musala.z);
      musala.rotation.y = A.musala.rotY;
      this.worldGroup.add(musala);
      this.colliders.push({
        kind: 'box',
        minX: A.musala.x - 2.6,
        maxX: A.musala.x + 2.6,
        minZ: A.musala.z - 2.9,
        maxZ: A.musala.z + 2.9,
      });
    }

    // Portal Gang Dinoyo RT 1 / RW 5
    const portal = buildPortalGang(this.textures);
    portal.position.set(0, 0, 21.8);
    this.worldGroup.add(portal);

    // 3 Got / Saluran Air spots
    (['got_1', 'got_2', 'got_3'] as LandmarkAnchor['id'][]).forEach((gid, idx) => {
      const got = buildGotSpot();
      got.group.position.set(A[gid].x, 0, A[gid].z);
      if (idx === 2) got.group.rotation.y = Math.PI / 2;
      this.worldGroup.add(got.group);
      this.gotTrashGroups.push(got.trashGroup);
    });

    // Ibu's Jemuran
    const jemuran = buildJemuran();
    jemuran.group.position.set(A.jemuran.x, 0, A.jemuran.z);
    this.worldGroup.add(jemuran.group);
    this.jemuranClothes = jemuran.clothesGroup;

    // Mbak-mbak's COD package box
    this.paketMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.45, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xc69c6d, roughness: 0.85 })
    );
    this.paketMesh.position.set(A.paket_cod.x, 0.225, A.paket_cod.z);
    this.paketMesh.castShadow = true;
    this.worldGroup.add(this.paketMesh);

    // Parked motor matic props for authentic kampung feel
    const motor1 = buildMotorMatic(0xd94e4e);
    motor1.position.set(A.poskamling.x - 3.2, 0, A.poskamling.z + 2.2);
    motor1.rotation.y = 0.6;
    this.worldGroup.add(motor1);

    const motor2 = buildMotorMatic(0x2b50aa);
    motor2.position.set(A.warung_sri.x + 3.2, 0, A.warung_sri.z + 1.8);
    motor2.rotation.y = -1.1;
    this.worldGroup.add(motor2);

    // Street lamps (key center lamp doubles as Pemuda's role task!)
    const lampSpots: Array<[number, number]> = [
      [A.lampu_gang.x, A.lampu_gang.z],
      [-12, 2.5],
      [12, 2.5],
      [0, -15],
      [18, 22],
    ];
    lampSpots.forEach(([lx, lz], i) => {
      const lamp = buildStreetLamp(this.facilityLevels.penerangan);
      lamp.group.position.set(lx, 0, lz);
      this.worldGroup.add(lamp.group);
      this.lampBulbMats.push(lamp.bulbMat);
      if (i < (this.facilityLevels.penerangan >= 2 ? 5 : 3)) {
        const pt = new THREE.PointLight(
          0xffcf70,
          0,
          this.facilityLevels.penerangan === 3 ? 20 : this.facilityLevels.penerangan === 2 ? 17 : 15,
          1.7
        );
        pt.position.set(lx + 0.8, this.facilityLevels.penerangan === 3 ? 5.0 : 3.8, lz);
        this.worldGroup.add(pt);
        this.nightLights.push(pt);
      }
    });

    // Natural outdoor perimeter trees (fading into horizon fog)
    const treeRing: Array<[number, number, number]> = [
      [-40, -28, 1.2],
      [-26, -34, 1.35],
      [-10, -35, 1.1],
      [8, -34, 1.25],
      [28, -33, 1.3],
      [42, -20, 1.15],
      [44, 0, 1.3],
      [43, 18, 1.15],
      [42, 34, 1.2],
      [-44, -8, 1.25],
      [-44, 12, 1.15],
      [-42, 32, 1.25],
      [9, 10, 0.92],
      [-8, -1, 0.88],
      [24, 9, 1.0],
    ];
    for (const [tx, tz, ts] of treeRing) {
      const tree = buildTree(ts);
      tree.position.set(tx, 0, tz);
      this.worldGroup.add(tree);
    }

    // Spawn 4 julid NPCs + Mba Sri
    for (const npc of NPC_PROFILES) {
      const built = buildNpcGroup(npc, this.textures);
      this.worldGroup.add(built.rig.root);
      this.npcRigs.push({
        id: npc.id,
        name: npc.name,
        x: npc.x,
        z: npc.z,
        baseRotY: npc.rotY,
        rig: built.rig,
        marker: built.marker,
      });
    }

    this.applyTaskVisuals();
    this.rebuildTraffic();
    this.ensurePlayerUnstuck(this.map.source === 'osm_live');
  }

  private initRainSystem() {
    const count = 420;
    const positions = new Float32Array(count * 2 * 3);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 22;
      const rz = (Math.random() - 0.5) * 44;
      const idx = i * 6;
      positions[idx] = rx;
      positions[idx + 1] = ry;
      positions[idx + 2] = rz;
      positions[idx + 3] = rx + 0.14;
      positions[idx + 4] = ry - 0.95;
      positions[idx + 5] = rz + 0.08;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xcbe3f7,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.rainPositions = positions;
    this.scene.add(this.rainLines);
  }

  private updateRain(dt: number) {
    if (!this.rainLines || !this.rainPositions) return;
    const cond = this.state.weatherCondition ?? 'cerah';
    const isRain = cond === 'hujan' || cond === 'deras';
    this.rainLines.visible = isRain;
    if (!isRain) return;

    const isHeavy = cond === 'deras';
    const mat = this.rainLines.material as THREE.LineBasicMaterial;
    mat.opacity = isHeavy ? 0.58 : 0.36;
    const dropLen = isHeavy ? 1.4 : 0.9;
    const speed = isHeavy ? 28 : 20;
    const windX = isHeavy ? 3.8 : 2.1;

    this.rainLines.position.set(this.playerX, 0, this.playerZ);
    const pos = this.rainPositions;
    for (let i = 0; i < pos.length; i += 6) {
      let x = pos[i] + windX * dt;
      let y = pos[i + 1] - speed * dt;
      let z = pos[i + 2];
      if (y < 0) {
        y = 20 + Math.random() * 4;
        x = (Math.random() - 0.5) * 44;
        z = (Math.random() - 0.5) * 44;
      }
      if (x > 22) x -= 44;
      if (x < -22) x += 44;
      pos[i] = x;
      pos[i + 1] = y;
      pos[i + 2] = z;
      pos[i + 3] = x + windX * 0.055;
      pos[i + 4] = y - dropLen;
      pos[i + 5] = z + 0.06;
    }
    (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private rebuildTraffic() {
    this.clearGroup(this.trafficGroup);
    this.vehicles = [];
    this.trafficSegments = [];

    const mainRoadKinds = new Set([
      'primary',
      'secondary',
      'tertiary',
      'trunk',
      'primary_link',
      'secondary_link',
      'unclassified',
      'residential',
    ]);

    const candidates: Array<{
      ax: number;
      az: number;
      bx: number;
      bz: number;
      dx: number;
      dz: number;
      len: number;
      score: number;
    }> = [];

    for (const r of this.map.roads) {
      const isMain = mainRoadKinds.has(r.kind) || r.width >= 5.2;
      const weight = (r.kind === 'primary' || r.kind === 'trunk' ? 3 : r.kind === 'secondary' ? 2.4 : isMain ? 1.5 : 0.7) * Math.max(1, r.width / 4);
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len >= 18) {
          candidates.push({
            ax: a.x,
            az: a.z,
            bx: b.x,
            bz: b.z,
            dx: dx / len,
            dz: dz / len,
            len,
            score: len * weight,
          });
        }
      }
    }

    candidates.sort((u, v) => v.score - u.score);
    const picked = candidates.slice(0, 12);
    for (const s of picked) {
      this.trafficSegments.push({
        ax: s.ax,
        az: s.az,
        bx: s.bx,
        bz: s.bz,
        dx: s.dx,
        dz: s.dz,
        len: s.len,
      });
    }

    if (this.trafficSegments.length === 0) return;

    const carColors = [0xdc2626, 0xe2e8f0, 0x2563eb, 0x334155, 0xd97706, 0x059669];
    const bikeColors = [0x111827, 0xb91c1c, 0x0284c7, 0x4b5563, 0xeab308];
    const vehicleCount = Math.min(10, Math.max(4, this.trafficSegments.length));

    for (let i = 0; i < vehicleCount; i++) {
      const isCar = i % 2 === 0;
      const kind: 'mobil' | 'motor' = isCar ? 'mobil' : 'motor';
      const palette = isCar ? carColors : bikeColors;
      const color = palette[i % palette.length];
      const built = buildVehicleMesh(kind, color);
      const segIdx = i % this.trafficSegments.length;
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const t = (i * 0.27) % 1;
      const seg = this.trafficSegments[segIdx];
      const laneOffset = isCar ? 1.55 : 1.15;
      const speed = isCar ? 6.2 + (i % 3) * 1.4 : 7.8 + (i % 3) * 1.6;
      this.trafficGroup.add(built.group);
      this.vehicles.push({
        kind,
        group: built.group,
        headlightMat: built.headlightMat,
        segIdx,
        dir,
        t,
        speed,
        laneOffset,
        x: seg.ax,
        z: seg.az,
        hornCooldown: 0,
      });
    }
  }

  private updateTraffic(dt: number, nightFactor: number, isRain: boolean) {
    if (this.vehicles.length === 0 || this.trafficSegments.length === 0) return;
    if (this.playerHitCooldown > 0) this.playerHitCooldown = Math.max(0, this.playerHitCooldown - dt);
    if (this.playerStaggerTimer > 0) this.playerStaggerTimer = Math.max(0, this.playerStaggerTimer - dt);

    const isPlaying =
      this.state.screen === 'playing' &&
      !this.state.dialogueNpcId &&
      !this.state.phoneOpen &&
      !this.state.modalOpen;
    const beamGlow = Math.max(nightFactor * 2.4, isRain ? 1.35 : 0.25);

    for (const v of this.vehicles) {
      const seg = this.trafficSegments[v.segIdx];
      if (!seg) continue;
      if (v.hornCooldown > 0) v.hornCooldown = Math.max(0, v.hornCooldown - dt);

      v.t += (v.speed * dt * v.dir) / Math.max(1, seg.len);
      if (v.t > 1) {
        v.t = 1;
        v.dir = -1;
      } else if (v.t < 0) {
        v.t = 0;
        v.dir = 1;
      }

      const vxDir = seg.dx * v.dir;
      const vzDir = seg.dz * v.dir;
      // Left-hand side traffic (Indonesia): normal rotated 90° left of travel direction
      const leftX = vzDir;
      const leftZ = -vxDir;
      const px = seg.ax + (seg.bx - seg.ax) * v.t + leftX * v.laneOffset;
      const pz = seg.az + (seg.bz - seg.az) * v.t + leftZ * v.laneOffset;
      v.x = px;
      v.z = pz;
      v.group.position.set(px, 0, pz);
      v.group.rotation.y = Math.atan2(vxDir, vzDir);
      v.headlightMat.emissiveIntensity = beamGlow;

      if (isPlaying) {
        const dxp = this.playerX - px;
        const dzp = this.playerZ - pz;
        const dist = Math.hypot(dxp, dzp);
        const hitDist = v.kind === 'mobil' ? 1.95 : 1.1;

        if (dist < hitDist && this.playerHitCooldown <= 0) {
          this.playerHitCooldown = 2.4;
          this.playerStaggerTimer = 0.72;
          const inv = dist > 0.01 ? 1 / dist : 1;
          const pushX = dist > 0.01 ? dxp * inv : leftX;
          const pushZ = dist > 0.01 ? dzp * inv : leftZ;
          this.knockVx = pushX * 7.5 + vxDir * 2.5;
          this.knockVz = pushZ * 7.5 + vzDir * 2.5;
          this.triggerBurst(this.playerX, 0.9, this.playerZ, 0xfbbf24, 12);
          this.callbacks.onTrafficEvent?.({ type: 'hit', vehicle: v.kind });
        } else if (dist < hitDist + 3.0 && v.hornCooldown <= 0) {
          // Only honk when player is roughly ahead of the vehicle
          const dot = dxp * vxDir + dzp * vzDir;
          if (dot > 0.4) {
            v.hornCooldown = 4.5;
            this.callbacks.onTrafficEvent?.({ type: 'near_miss', vehicle: v.kind });
          }
        }
      }
    }
  }

  private syncDamageMarkers(elapsed: number) {
    const list = this.state.damagedFacilities ?? [];
    const sig = list.map((d) => d.id).sort().join(',');
    if (sig !== this.lastDamageSig) {
      this.lastDamageSig = sig;
      this.clearGroup(this.damageGroup);
      this.damageSprites = [];
      const A = this.map.anchors;
      for (const d of list) {
        const a = A[d.id as LandmarkAnchor['id']];
        if (!a) continue;
        const sprite = buildDamageMarkerSprite(`RUSAK: ${d.label.split(' ')[0]}`);
        sprite.position.set(a.x, d.id === 'lampu_gang' ? 4.8 : d.id === 'got_1' ? 2.1 : 5.4, a.z);
        this.damageGroup.add(sprite);
        this.damageSprites.push(sprite);
      }
    }
    for (let i = 0; i < this.damageSprites.length; i++) {
      const sp = this.damageSprites[i];
      sp.position.y += Math.sin(elapsed * 4 + i) * 0.008;
    }
  }

  private rebuildPlayer(role: RoleId) {
    if (this.playerRig) {
      this.worldGroup.remove(this.playerRig.root);
    }
    const profile = ROLES_BY_ID[role];
    this.playerRig = buildCharacterRig(profile.costume, this.textures, true);
    // Subtle ground ring under player so position stays crystal clear in dark/narrow alleys
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf2b705,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    this.playerRig.root.add(halo);
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.worldGroup.add(this.playerRig.root);
    this.applyTaskVisuals();
  }

  public syncRemotePlayers(peers: PeerPlayer[]) {
    const activeIds = new Set<string>();
    for (const p of peers) {
      activeIds.add(p.id);
      const roleId: RoleId = p.role in ROLES_BY_ID ? p.role : 'bapak';
      const wx = p.x * this.worldScale;
      const wz = p.z * this.worldScale;
      const existing = this.peerMeshes.get(p.id);

      if (!existing || existing.role !== roleId || existing.name !== p.name) {
        if (existing) {
          this.peerGroup.remove(existing.rig.root);
          existing.label.material.map?.dispose();
          existing.label.material.dispose();
        }
        const profile = ROLES_BY_ID[roleId];
        const rig = buildCharacterRig(profile.costume, this.textures, false);

        // Sky-blue subtle ring under remote player so teammates stand out clearly
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 0.52, 24),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.7,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.08;
        rig.root.add(halo);

        const label = buildBuildingLabelSprite(p.name, '#38bdf8');
        label.scale.set(3.4, 0.72, 1);
        label.position.set(0, 2.55, 0);
        rig.root.add(label);

        const startX = existing ? existing.curX : wx;
        const startZ = existing ? existing.curZ : wz;
        const startYaw = existing ? existing.curYaw : p.yaw;
        rig.root.position.set(startX, 0, startZ);
        rig.root.rotation.y = startYaw;
        this.peerGroup.add(rig.root);

        this.peerMeshes.set(p.id, {
          rig,
          role: roleId,
          name: p.name,
          curX: startX,
          curZ: startZ,
          curYaw: startYaw,
          targetX: wx,
          targetZ: wz,
          targetYaw: p.yaw,
          moving: Boolean(p.moving),
          walkTime: existing?.walkTime ?? 0,
          label,
        });
      } else {
        existing.targetX = wx;
        existing.targetZ = wz;
        existing.targetYaw = p.yaw;
        existing.moving = Boolean(p.moving);
      }
    }

    for (const [id, entry] of this.peerMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.peerGroup.remove(entry.rig.root);
        entry.label.material.map?.dispose();
        entry.label.material.dispose();
        this.peerMeshes.delete(id);
      }
    }
  }

  private findBuildingRoot(obj: THREE.Object3D): THREE.Object3D | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData && typeof cur.userData.buildingId === 'string') return cur;
      cur = cur.parent;
    }
    return null;
  }

  private updateBuildingOcclusion(dt: number, active: boolean): boolean {
    this.blockedSet.clear();
    let centerBlocked = false;

    if (active && this.occlusionMeshes.length > 0) {
      this.rayOrigin.set(this.playerX, 1.35, this.playerZ);
      this.rayDir.copy(this.camera.position).sub(this.rayOrigin);
      const dist = this.rayDir.length();

      if (dist > 1.2) {
        this.rayDir.divideScalar(dist);
        this.raySide.crossVectors(this.rayDir, this.rayUp).normalize();
        const maxDist = Math.max(0.5, dist - 0.35);

        this.raycaster.camera = this.camera;
        const offsets = [0, -0.55, 0.55];
        for (let i = 0; i < offsets.length; i++) {
          const orig =
            i === 0
              ? this.rayOrigin
              : _vCamTarget.copy(this.rayOrigin).addScaledVector(this.raySide, offsets[i]);
          this.raycaster.set(orig, this.rayDir);
          this.raycaster.near = 0.25;
          this.raycaster.far = maxDist;
          const hits = this.raycaster.intersectObjects(this.occlusionMeshes, false);
          for (let h = 0; h < hits.length; h++) {
            const root = this.findBuildingRoot(hits[h].object);
            if (root) {
              this.blockedSet.add(root);
              if (i === 0) centerBlocked = true;
            }
          }
        }
      }
    }

    for (let i = 0; i < this.occluders.length; i++) {
      const rec = this.occluders[i];
      const blocked = this.blockedSet.has(rec.root);
      const target = blocked ? 0.18 : 1.0;
      const speed = blocked ? 13 : 8;
      if (Math.abs(rec.opacity - target) < 0.01 && !blocked && rec.opacity >= 0.99) continue;

      rec.opacity = THREE.MathUtils.damp(rec.opacity, target, speed, dt);
      const faded = rec.opacity < 0.99;

      for (let m = 0; m < rec.mats.length; m++) {
        const entry = rec.mats[m];
        const mat = entry.mat;
        const nextTransparent = faded || entry.baseTransparent;
        const nextOpacity = faded ? entry.baseOpacity * rec.opacity : entry.baseOpacity;
        const nextDepthWrite = !faded && !entry.baseTransparent;
        if (mat.transparent !== nextTransparent) {
          mat.transparent = nextTransparent;
          mat.depthWrite = nextDepthWrite;
          mat.needsUpdate = true;
        }
        mat.opacity = nextOpacity;
      }
    }

    return centerBlocked;
  }

  private applyTaskVisuals() {
    this.gotTrashGroups.forEach((tg, i) => {
      tg.visible = !this.state.gotCleaned[i];
    });
    if (this.jemuranClothes) {
      this.jemuranClothes.visible = !this.state.jemuranDone;
    }
    if (this.paketMesh) {
      this.paketMesh.visible = !this.state.paketTaken;
    }
    if (this.playerRig?.carriedProp) {
      this.playerRig.carriedProp.visible = this.state.hasKeyItem;
      const mat = this.playerRig.carriedProp.material as THREE.MeshStandardMaterial;
      if (this.state.role === 'bapak') {
        mat.color.setHex(0x43a047); // melon LPG 3kg
      } else if (this.state.role === 'mbak') {
        mat.color.setHex(0xc69c6d); // COD box
      } else {
        mat.color.setHex(0x8d3b2b); // kecap bottle
      }
    }
  }

  private findClosestPrompt(): InteractionPrompt | null {
    if (this.state.screen !== 'playing' || this.state.dialogueNpcId || this.state.phoneOpen) {
      return null;
    }

    const px = this.playerX;
    const pz = this.playerZ;
    let best: { dist: number; prompt: InteractionPrompt } | null = null;

    const consider = (dist: number, maxRange: number, prompt: InteractionPrompt) => {
      if (dist <= maxRange && (!best || dist < best.dist)) {
        best = { dist, prompt };
      }
    };

    const A = this.map.anchors;

    // Damaged public facilities repair prompt (high priority!)
    const damaged = this.state.damagedFacilities ?? [];
    for (const d of damaged) {
      const a = A[d.id as LandmarkAnchor['id']];
      if (!a) continue;
      consider(Math.hypot(px - a.x, pz - a.z), 5.0, {
        id: `repair_${d.id}`,
        label: `${d.label} (Rusak)`,
        actionText: 'Perbaiki',
        kind: 'repair',
        targetId: d.id,
        x: a.x,
        z: a.z,
      });
    }

    // NPCs
    for (const npc of this.npcRigs) {
      const d = Math.hypot(px - npc.x, pz - npc.z);
      consider(d, 3.6, {
        id: `npc_${npc.id}`,
        label: npc.name,
        actionText:
          npc.id === 'mba_sri' ? 'Warung' : npc.id === 'pak_rt' ? 'Lapor RT' : 'Ngobrol',
        kind: npc.id === 'mba_sri' ? 'warung' : 'npc',
        targetId: npc.id,
        x: npc.x,
        z: npc.z,
      });
    }

    const isCustomEmpty = this.map.source === 'custom_empty';
    const hasKind = (kind: string) =>
      !isCustomEmpty ||
      this.map.buildings.some((b) => this.overrides[b.id]?.kind === kind);

    // Got kerja bakti (only when legacy props are spawned)
    if (!isCustomEmpty) {
      (['got_1', 'got_2', 'got_3'] as LandmarkAnchor['id'][]).forEach((gid, idx) => {
        if (!this.state.gotCleaned[idx]) {
          const a = A[gid];
          consider(Math.hypot(px - a.x, pz - a.z), 3.4, {
            id: gid,
            label: a.label,
            actionText: 'Bersihkan',
            kind: 'got',
            targetId: gid,
            x: a.x,
            z: a.z,
          });
        }
      });
    }

    // Role-specific interactive spots
    if (hasKind('warung') && this.state.role === 'bapak' && !this.state.hasKeyItem && this.state.needRolePickup) {
      const w = A.warung_sri;
      consider(Math.hypot(px - w.x - 2.4, pz - w.z), 4.2, {
        id: 'pickup_lpg',
        label: 'Gas LPG 3 kg',
        actionText: 'Beli Gas',
        kind: 'role_pickup',
        targetId: 'warung_sri',
        x: w.x,
        z: w.z,
      });
    }
    if (hasKind('rumah_pemain') && this.state.role === 'bapak' && this.state.hasKeyItem) {
      const r = A.rumah_pemain;
      consider(Math.hypot(px - (r.x + 2.2), pz - (r.z + 3.2)), 4.0, {
        id: 'deliver_lpg',
        label: 'Dapur Rumah',
        actionText: 'Pasang Gas',
        kind: 'role_deliver',
        targetId: 'rumah_pemain',
        x: r.x,
        z: r.z,
      });
    }
    if (hasKind('rumah_pemain') && this.state.role === 'ibu' && !this.state.jemuranDone) {
      const j = A.jemuran;
      consider(Math.hypot(px - j.x, pz - j.z), 3.6, {
        id: 'task_jemuran',
        label: 'Jemuran Teras',
        actionText: 'Angkat',
        kind: 'role_deliver',
        targetId: 'jemuran',
        x: j.x,
        z: j.z,
      });
    }
    if (!isCustomEmpty && this.state.role === 'pemuda' && !this.state.lampuDone) {
      const l = A.lampu_gang;
      consider(Math.hypot(px - l.x, pz - l.z), 3.6, {
        id: 'task_lampu',
        label: 'Lampu Gang',
        actionText: 'Betulkan',
        kind: 'role_deliver',
        targetId: 'lampu_gang',
        x: l.x,
        z: l.z,
      });
    }
    if (!isCustomEmpty && this.state.role === 'mbak' && !this.state.paketTaken && this.state.needRolePickup) {
      const p = A.paket_cod;
      consider(Math.hypot(px - p.x, pz - p.z), 3.5, {
        id: 'pickup_paket',
        label: 'Paket COD',
        actionText: 'Ambil',
        kind: 'role_pickup',
        targetId: 'paket_cod',
        x: p.x,
        z: p.z,
      });
    }
    if (hasKind('rumah_pemain') && this.state.role === 'mbak' && this.state.hasKeyItem) {
      const r = A.rumah_pemain;
      consider(Math.hypot(px - r.x, pz - (r.z + 3.0)), 4.0, {
        id: 'deliver_paket',
        label: 'Rumah Anda',
        actionText: 'Taruh Paket',
        kind: 'role_deliver',
        targetId: 'rumah_pemain',
        x: r.x,
        z: r.z,
      });
    }
    if (hasKind('warung') && this.state.role === 'anak' && !this.state.hasKeyItem && this.state.needRolePickup) {
      const w = A.warung_sri;
      consider(Math.hypot(px - w.x - 2.4, pz - w.z), 4.2, {
        id: 'pickup_kecap',
        label: 'Kecap Manis',
        actionText: 'Beli Kecap',
        kind: 'role_pickup',
        targetId: 'warung_sri',
        x: w.x,
        z: w.z,
      });
    }
    if (hasKind('rumah_pemain') && this.state.role === 'anak' && this.state.hasKeyItem) {
      const r = A.rumah_pemain;
      consider(Math.hypot(px - r.x, pz - (r.z + 3.0)), 4.0, {
        id: 'deliver_kecap',
        label: 'Dapur Ibu',
        actionText: 'Kasih Ibu',
        kind: 'role_deliver',
        targetId: 'rumah_pemain',
        x: r.x,
        z: r.z,
      });
    }

    // Ronda points & kentongan (active sore/malam when poskamling exists)
    if (this.state.minutes >= 17 * 60 && hasKind('poskamling')) {
      if (!isCustomEmpty) {
        (['ronda_1', 'ronda_2'] as LandmarkAnchor['id'][]).forEach((rid, idx) => {
          if (!this.state.rondaVisited[idx]) {
            const a = A[rid];
            consider(Math.hypot(px - a.x, pz - a.z), 3.8, {
              id: rid,
              label: a.label,
              actionText: 'Cek Ronda',
              kind: 'ronda',
              targetId: rid,
              x: a.x,
              z: a.z,
            });
          }
        });
      }
      const pk = A.poskamling;
      consider(Math.hypot(px - pk.x, pz - (pk.z + 1.8)), 3.9, {
        id: 'kentongan_pos',
        label: 'Kentongan Poskamling',
        actionText: 'Pukul!',
        kind: 'kentongan',
        targetId: 'poskamling',
        x: pk.x,
        z: pk.z,
      });
    }

    // Balai RT entrance prompt (Karambol & Catur)
    if (hasKind('balai_rt')) {
      const br = A.balai_rt;
      consider(Math.hypot(px - br.x, pz - (br.z + 3.2)), 6.2, {
        id: 'enter_balai_rt',
        label: br.label || 'Balai RT',
        actionText: 'Main Game',
        kind: 'balai_rt',
        targetId: 'balai_rt',
        x: br.x,
        z: br.z,
      });
    }

    return best ? (best as { dist: number; prompt: InteractionPrompt }).prompt : null;
  }

  private updateLighting(dt: number) {
    const h = this.state.minutes / 60;
    let nightFactor = 0;
    if (h < 10) {
      const t = THREE.MathUtils.clamp((h - 6) / 4, 0, 1);
      _skyTmp.copy(_skyMorning).lerp(_skyNoon, t);
      _sunTmp.copy(_sunWarm);
      this.sunLight.intensity = 1.65 + t * 0.35;
      this.sunLight.position.set(28 - t * 14, 24 + t * 14, 18);
    } else if (h < 15) {
      const t = THREE.MathUtils.clamp((h - 10) / 5, 0, 1);
      _skyTmp.copy(_skyNoon).lerp(_skyEvening, t * 0.25);
      _sunTmp.copy(_sunWarm);
      this.sunLight.intensity = 2.0;
      this.sunLight.position.set(14 - t * 24, 38 - t * 8, 18);
    } else if (h < 18.3) {
      const t = THREE.MathUtils.clamp((h - 15) / 3.3, 0, 1);
      _skyTmp.copy(_skyEvening).lerp(_skyNight, t);
      _sunTmp.copy(_sunEvening).lerp(_sunNight, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.5, 0.48, t);
      this.sunLight.position.set(-22, THREE.MathUtils.lerp(18, 14, t), 14);
      nightFactor = t;
    } else {
      _skyTmp.copy(_skyNight);
      _sunTmp.copy(_sunNight);
      this.sunLight.intensity = 0.52;
      this.sunLight.position.set(-18, 22, -16);
      nightFactor = 1;
    }

    const cond = this.state.weatherCondition ?? 'cerah';
    const isRain = cond === 'hujan' || cond === 'deras';
    const isOvercast = cond === 'mendung';

    if (isRain) {
      _skyTmp.copy(_skyRainDay).lerp(_skyRainNight, nightFactor);
      this.sunLight.intensity *= cond === 'deras' ? 0.34 : 0.44;
      const fog = this.scene.fog as THREE.Fog;
      fog.near = THREE.MathUtils.lerp(fog.near, 42, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, 210, Math.min(1, dt * 1.5));
    } else if (isOvercast) {
      _skyTmp.copy(_skyOvercastDay).lerp(_skyOvercastNight, nightFactor);
      this.sunLight.intensity *= 0.58;
      const fog = this.scene.fog as THREE.Fog;
      fog.near = THREE.MathUtils.lerp(fog.near, 68, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, 310, Math.min(1, dt * 1.5));
    } else {
      const fog = this.scene.fog as THREE.Fog;
      fog.near = THREE.MathUtils.lerp(fog.near, 110, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, 520, Math.min(1, dt * 1.5));
    }

    (this.scene.background as THREE.Color).lerp(_skyTmp, Math.min(1, dt * 2.5));
    (this.scene.fog as THREE.Fog).color.copy(this.scene.background as THREE.Color);
    this.sunLight.color.copy(_sunTmp);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      isRain ? 0.62 : isOvercast ? 0.72 : 0.9,
      isRain ? 0.3 : 0.42,
      nightFactor
    );

    // Kas RT 01 + Penerangan facility level make Dinoyo's street lights brighter at night/rain!
    const kasBonus = THREE.MathUtils.clamp(this.state.kasRT01 / 120000, 0.65, 1.35);
    const lampUpgradeBonus =
      this.facilityLevels.penerangan === 3 ? 1.55 : this.facilityLevels.penerangan === 2 ? 1.25 : 1.0;
    const lampFactor = isRain ? Math.max(nightFactor, 0.65) : nightFactor;
    const targetLamp = lampFactor * 18 * kasBonus * lampUpgradeBonus;
    for (const pt of this.nightLights) {
      pt.intensity = targetLamp;
    }
    for (const bm of this.lampBulbMats) {
      bm.emissiveIntensity = 0.1 + lampFactor * 2.2 * kasBonus * lampUpgradeBonus;
    }
    for (const wm of this.windowMats) {
      wm.emissiveIntensity = 0.05 + lampFactor * 1.1;
    }
    if (this.playerRig?.flashlightCone) {
      this.playerRig.flashlightCone.visible = nightFactor > 0.55 && this.state.screen === 'playing';
    }
    this.lastNightFactor = nightFactor;
  }

  private tick = () => {
    if (this.disposed) return;
    try {
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

      if (!Number.isFinite(this.playerX) || !Number.isFinite(this.playerZ)) {
        this.playerX = 0;
        this.playerZ = 4.5;
        this.ensurePlayerUnstuck(true);
      }

      this.updateLighting(dt);
      this.updateRain(dt);
      const isRainNow =
        this.state.weatherCondition === 'hujan' || this.state.weatherCondition === 'deras';
      this.updateTraffic(dt, this.lastNightFactor, isRainNow);
      this.syncDamageMarkers(elapsed);

    // Update NPC idle animations & markers
    for (let i = 0; i < this.npcRigs.length; i++) {
      const n = this.npcRigs[i];
      n.rig.bodyPivot.position.y = Math.sin(elapsed * 2.4 + i) * 0.03;
      n.marker.position.y = 2.32 + Math.sin(elapsed * 3.1 + i * 1.4) * 0.12;
      n.marker.rotation.y += dt * 1.5;
      // Face player gently when chatting
      if (this.state.dialogueNpcId === n.id) {
        const targetRot = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
        n.rig.root.rotation.y = THREE.MathUtils.lerp(n.rig.root.rotation.y, targetRot, dt * 6);
      } else {
        n.rig.root.rotation.y = THREE.MathUtils.lerp(n.rig.root.rotation.y, n.baseRotY, dt * 2);
      }
    }

    // Smoothly interpolate remote multiplayer avatars
    for (const entry of this.peerMeshes.values()) {
      const dist = Math.hypot(entry.targetX - entry.curX, entry.targetZ - entry.curZ);
      if (dist > 18) {
        entry.curX = entry.targetX;
        entry.curZ = entry.targetZ;
      } else {
        entry.curX = THREE.MathUtils.lerp(entry.curX, entry.targetX, Math.min(1, dt * 10));
        entry.curZ = THREE.MathUtils.lerp(entry.curZ, entry.targetZ, Math.min(1, dt * 10));
      }
      // Shortest-angle yaw interpolation
      let dyaw = entry.targetYaw - entry.curYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      entry.curYaw += dyaw * Math.min(1, dt * 10);

      entry.rig.root.position.set(entry.curX, 0, entry.curZ);
      entry.rig.root.rotation.y = entry.curYaw;

      const isMoving = entry.moving || dist > 0.14;
      if (isMoving) {
        entry.walkTime += dt * 10;
        const swing = Math.sin(entry.walkTime) * 0.55;
        entry.rig.leftLeg.rotation.x = swing;
        entry.rig.rightLeg.rotation.x = -swing;
        if (entry.rig.leftLowerLeg) {
          entry.rig.leftLowerLeg.rotation.x = Math.max(0, -Math.sin(entry.walkTime + 0.5)) * 0.72;
        }
        if (entry.rig.rightLowerLeg) {
          entry.rig.rightLowerLeg.rotation.x = Math.max(0, Math.sin(entry.walkTime + 0.5)) * 0.72;
        }
        entry.rig.leftArm.rotation.x = -swing * 0.75;
        entry.rig.rightArm.rotation.x = swing * 0.75;
        if (entry.rig.leftForearm) entry.rig.leftForearm.rotation.x = -0.35 - Math.max(0, swing) * 0.35;
        if (entry.rig.rightForearm) entry.rig.rightForearm.rotation.x = -0.35 - Math.max(0, -swing) * 0.35;
        entry.rig.bodyPivot.position.y = Math.abs(Math.cos(entry.walkTime)) * 0.055;
        entry.rig.bodyPivot.rotation.y = swing * 0.14;
      } else {
        entry.rig.leftLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.leftLeg.rotation.x, 0, dt * 8);
        entry.rig.rightLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.rightLeg.rotation.x, 0, dt * 8);
        if (entry.rig.leftLowerLeg) entry.rig.leftLowerLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.leftLowerLeg.rotation.x, 0, dt * 8);
        if (entry.rig.rightLowerLeg) entry.rig.rightLowerLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.rightLowerLeg.rotation.x, 0, dt * 8);
        entry.rig.leftArm.rotation.x = THREE.MathUtils.lerp(entry.rig.leftArm.rotation.x, 0, dt * 8);
        entry.rig.rightArm.rotation.x = THREE.MathUtils.lerp(entry.rig.rightArm.rotation.x, 0, dt * 8);
        if (entry.rig.leftForearm) entry.rig.leftForearm.rotation.x = THREE.MathUtils.lerp(entry.rig.leftForearm.rotation.x, -0.22, dt * 8);
        if (entry.rig.rightForearm) entry.rig.rightForearm.rotation.x = THREE.MathUtils.lerp(entry.rig.rightForearm.rotation.x, -0.22, dt * 8);
        entry.rig.bodyPivot.position.y = THREE.MathUtils.lerp(entry.rig.bodyPivot.position.y, 0, dt * 8);
        entry.rig.bodyPivot.rotation.y = THREE.MathUtils.lerp(entry.rig.bodyPivot.rotation.y, 0, dt * 8);
      }
    }

    // Wandering orange cat around lapangan & warung
    this.catPhase += dt * 0.35;
    const cx = -3.5 + Math.cos(this.catPhase) * 6.5;
    const cz = 7.5 + Math.sin(this.catPhase * 1.3) * 3.2;
    this.catGroup.rotation.y = Math.atan2(
      -Math.sin(this.catPhase) * 6.5,
      Math.cos(this.catPhase * 1.3) * 3.2 * 1.3
    );
    this.catGroup.position.set(cx, 0, cz);

    // Kentongan swing feedback
    if (this.kentonganMesh) {
      if (this.kentonganSwing > 0.01) {
        this.kentonganMesh.rotation.z = Math.sin(elapsed * 42) * this.kentonganSwing * 0.38;
        this.kentonganSwing = THREE.MathUtils.damp(this.kentonganSwing, 0, 5, dt);
      } else {
        this.kentonganMesh.rotation.z = 0;
      }
    }

    // Active mission beacon + player GPS directional arrow
    if (this.state.beaconTarget && this.state.screen === 'playing') {
      const tx = this.state.beaconTarget.x * this.worldScale;
      const tz = this.state.beaconTarget.z * this.worldScale;
      const dist = Math.hypot(tx - this.playerX, tz - this.playerZ);

      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(tx, 0, tz);
      const s = 1 + Math.sin(elapsed * 4) * 0.08;
      this.beaconRing.scale.set(s, s, 1);
      this.beaconArrow.position.y = 5.4 + Math.sin(elapsed * 3.6) * 0.45;
      this.beaconArrow.rotation.y += dt * 1.8;

      if (dist > 3.2 && !this.state.dialogueNpcId && !this.state.phoneOpen) {
        const ang = Math.atan2(tx - this.playerX, tz - this.playerZ);
        this.guideArrow.visible = true;
        this.guideArrow.position.set(
          this.playerX + Math.sin(ang) * 0.35,
          2.65 + Math.sin(elapsed * 4) * 0.08,
          this.playerZ + Math.cos(ang) * 0.35
        );
        this.guideArrow.rotation.y = ang;
      } else {
        this.guideArrow.visible = false;
      }
    } else {
      this.beaconGroup.visible = false;
      this.guideArrow.visible = false;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life));
    }

    // Player movement & camera choreography
    const rig = this.playerRig;
    const isPlaying = this.state.screen === 'playing';
    const isFrozen =
      !isPlaying ||
      this.state.dialogueNpcId !== null ||
      this.state.phoneOpen ||
      Boolean(this.state.modalOpen);

    if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);

    // Troublemaker (Maling / Preman) dynamic spawn & AI loop
    if (isPlaying && !this.state.modalOpen && !this.state.dialogueNpcId && !this.state.phoneOpen) {
      if (!this.activeThreat) {
        this.threatSpawnCooldown -= dt;
        if (this.threatSpawnCooldown <= 0) {
          this.spawnTroublemaker();
        }
      } else {
        const t = this.activeThreat;
        t.life -= dt;
        if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);

        if (t.stunTimer > 0) {
          t.stunTimer = Math.max(0, t.stunTimer - dt);
          t.vx *= 0.88;
          t.vz *= 0.88;
          t.rig.root.rotation.x = THREE.MathUtils.damp(t.rig.root.rotation.x, -Math.PI * 0.44, 12, dt);
          t.rig.root.position.y = THREE.MathUtils.damp(t.rig.root.position.y, 0.22, 12, dt);
        } else {
          t.rig.root.rotation.x = THREE.MathUtils.damp(t.rig.root.rotation.x, 0, 10, dt);
          t.rig.root.position.y = THREE.MathUtils.damp(t.rig.root.position.y, 0, 10, dt);
          const distP = Math.hypot(t.x - this.playerX, t.z - this.playerZ);
          if (t.kind === 'maling' && distP < 12) {
            // Maling flees erratically when chased
            t.wanderAngle = Math.atan2(t.x - this.playerX, t.z - this.playerZ) + Math.sin(elapsed * 4) * 0.4;
          } else {
            t.wanderTimer -= dt;
            if (t.wanderTimer <= 0) {
              t.wanderTimer = 1.6 + Math.random() * 1.4;
              if (distP > 22) {
                t.wanderAngle = Math.atan2(this.playerX - t.x, this.playerZ - t.z);
              } else {
                t.wanderAngle = Math.random() * Math.PI * 2;
              }
            }
          }
          const spd = t.kind === 'maling' ? 3.5 : 2.3;
          t.vx = THREE.MathUtils.lerp(t.vx, Math.sin(t.wanderAngle) * spd, Math.min(1, dt * 5));
          t.vz = THREE.MathUtils.lerp(t.vz, Math.cos(t.wanderAngle) * spd, Math.min(1, dt * 5));
          t.rig.root.rotation.y = Math.atan2(t.vx, t.vz);
          t.walkTime += dt * (t.kind === 'maling' ? 12 : 8);
          const sw = Math.sin(t.walkTime) * 0.55;
          t.rig.leftLeg.rotation.x = sw;
          t.rig.rightLeg.rotation.x = -sw;
          t.rig.leftArm.rotation.x = -sw * 0.8;
          t.rig.rightArm.rotation.x = sw * 0.8;
        }

        const tnx = t.x + t.vx * dt;
        const tnz = t.z + t.vz * dt;
        if (!this.collidersCheckSlide(tnx, t.z)) t.x = tnx;
        if (!this.collidersCheckSlide(t.x, tnz)) t.z = tnz;
        t.rig.root.position.set(t.x, t.rig.root.position.y, t.z);

        if (t.life <= 0) {
          const kind = t.kind;
          this.clearActiveThreat();
          this.threatSpawnCooldown = 45 + Math.random() * 20;
          this.callbacks.onThreatEvent?.({ type: 'escaped', kind });
        }
      }
    }

    let moving = false;
    let isSprinting = false;

    if (!isFrozen && rig) {
      if (this.playerStaggerTimer > 0) {
        const knx = this.playerX + this.knockVx * dt;
        const knz = this.playerZ + this.knockVz * dt;
        if (!this.collidersCheckSlide(knx, this.playerZ)) this.playerX = knx;
        if (!this.collidersCheckSlide(this.playerX, knz)) this.playerZ = knz;
        this.knockVx *= Math.pow(0.08, dt);
        this.knockVz *= Math.pow(0.08, dt);
      }

      if (this.slideTimer > 0.14) {
        // Active forward slide dash lunge
        const slideSpeed = 9.5;
        const snx = this.playerX + this.slideDirX * slideSpeed * dt;
        const snz = this.playerZ + this.slideDirZ * slideSpeed * dt;
        if (!this.collidersCheckSlide(snx, this.playerZ)) this.playerX = snx;
        if (!this.collidersCheckSlide(this.playerX, snz)) this.playerZ = snz;
        // Continuous slide hit check while lunging
        if (this.activeThreat && this.activeThreat.stunTimer <= 0.1) {
          this.checkThreatHit(2.4, 2, true);
        }
      }

      let ix = this.joyX;
      let iy = this.joyY;
      if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;

      const mag = Math.hypot(ix, iy);
      if (mag > 0.08 && this.slideTimer <= 0.14) {
        moving = true;
        ix /= Math.max(1, mag);
        iy /= Math.max(1, mag);
        isSprinting = this.sprintHeld || this.keys.has('shift');

        // Camera-relative ground direction
        _vFwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
        _vRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
        _vMove.set(0, 0, 0).addScaledVector(_vFwd, -iy).addScaledVector(_vRight, ix).normalize();

        // Guaranteed escape if player ever starts overlapping a building after map update
        if (this.collidersCheckSlide(this.playerX, this.playerZ)) {
          this.ensurePlayerUnstuck(true);
        }

        const prof = ROLES_BY_ID[this.playerRole];
        const speed = prof.costume.moveSpeed * (isSprinting ? prof.costume.sprintMultiplier : 1);
        const nx = this.playerX + _vMove.x * speed * dt;
        const nz = this.playerZ + _vMove.z * speed * dt;
        const canX = !this.collidersCheckSlide(nx, this.playerZ);
        const canZ = !this.collidersCheckSlide(this.playerX, nz);
        if (canX) this.playerX = nx;
        if (canZ) this.playerZ = nz;
        if (!canX && !canZ && !this.collidersCheckSlide(nx, nz)) {
          this.playerX = nx;
          this.playerZ = nz;
        }

        const targetYaw = Math.atan2(_vMove.x, _vMove.z);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 12);
      }
    }

    if (rig) {
      rig.root.position.set(this.playerX, 0, this.playerZ);
      rig.root.rotation.y = this.playerYaw;

      if (this.playerStaggerTimer > 0.08) {
        // Knocked back by passing car/motorbike!
        rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.25, 16, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -0.82, 16, dt);
        rig.leftArm.rotation.x = -1.1;
        rig.rightArm.rotation.x = -0.9;
      } else if (this.slideTimer > 0.05) {
        // Low sliding tackle pose!
        rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.34, 18, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -0.95, 18, dt);
        rig.rightLeg.rotation.x = -1.2;
        rig.leftLeg.rotation.x = -0.35;
        if (rig.leftLowerLeg) rig.leftLowerLeg.rotation.x = 0.85;
        if (rig.rightLowerLeg) rig.rightLowerLeg.rotation.x = 0.1;
        rig.leftArm.rotation.x = 0.5;
        rig.rightArm.rotation.x = -0.4;
      } else if (moving) {
        this.walkTime += dt * (isSprinting ? 14 : 9.5);
        const swing = Math.sin(this.walkTime) * (isSprinting ? 0.72 : 0.48);
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        if (rig.leftLowerLeg) {
          rig.leftLowerLeg.rotation.x = Math.max(0, -Math.sin(this.walkTime + 0.5)) * (isSprinting ? 0.95 : 0.62);
        }
        if (rig.rightLowerLeg) {
          rig.rightLowerLeg.rotation.x = Math.max(0, Math.sin(this.walkTime + 0.5)) * (isSprinting ? 0.95 : 0.62);
        }
        rig.leftArm.rotation.x = -swing * 0.85;
        if (rig.leftForearm) {
          rig.leftForearm.rotation.x = isSprinting
            ? -0.95 - Math.max(0, swing) * 0.25
            : -0.35 - Math.max(0, swing) * 0.35;
        }
        rig.bodyPivot.position.y = Math.abs(Math.cos(this.walkTime)) * (isSprinting ? 0.08 : 0.055);
        rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, swing * 0.14, 12, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, isSprinting ? 0.11 : 0.03, 10, dt);
        if (rig.headGroup) {
          rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, -swing * 0.1, 10, dt);
        }
      } else {
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
        if (rig.leftLowerLeg) rig.leftLowerLeg.rotation.x = THREE.MathUtils.damp(rig.leftLowerLeg.rotation.x, 0, 10, dt);
        if (rig.rightLowerLeg) rig.rightLowerLeg.rotation.x = THREE.MathUtils.damp(rig.rightLowerLeg.rotation.x, 0, 10, dt);
        rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 10, dt);
        if (rig.leftForearm) rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.22, 10, dt);
        rig.bodyPivot.position.y = Math.sin(elapsed * 2.5) * 0.02;
        rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, 0, 10, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 10, dt);
        if (rig.headGroup) {
          rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, Math.sin(elapsed * 0.9) * 0.06, 6, dt);
        }
      }

      // Signature In-Hand 3D Smartphone pose, glowing WA alert & crisp punch jab!
      if (this.punchTimer > 0.04) {
        rig.rightArm.rotation.x = -1.55;
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.15;
        rig.bodyPivot.rotation.y = -0.35;
      } else {
        const raisingPhone = this.state.phoneOpen || this.state.phoneAlertPulse;
        const targetArmX = raisingPhone ? -0.92 : moving ? Math.sin(this.walkTime + 0.5) * 0.25 : -0.32;
        const targetForearmX = raisingPhone ? -0.82 : moving ? (isSprinting ? -0.88 : -0.45) : -0.38;
        rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetArmX, 10, dt);
        if (rig.rightForearm) {
          rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, targetForearmX, 10, dt);
        }
      }
      if (rig.phoneScreenMat) {
        const glow = this.state.phoneAlertPulse
          ? 2.4 + Math.sin(elapsed * 14) * 0.8
          : this.state.phoneOpen
            ? 1.5
            : 0.22;
        rig.phoneScreenMat.emissiveIntensity = glow;
        rig.phoneScreenMat.emissive.setHex(this.state.phoneAlertPulse ? 0x25d366 : 0x67e8f9);
      }
    }

    // Camera choreography
    if (this.state.screen === 'title') {
      this.titleOrbit += dt * 0.28;
      const dist = 5.4;
      _vCamDesired.set(
        this.playerX + Math.sin(this.titleOrbit) * dist,
        2.5,
        this.playerZ + Math.cos(this.titleOrbit) * dist
      );
      _vCamTarget.set(this.playerX, 1.3, this.playerZ);
      this.camera.position.lerp(_vCamDesired, Math.min(1, dt * 4));
      this.camera.lookAt(_vCamTarget);
    } else if (this.state.dialogueNpcId) {
      const npc = this.npcRigs.find((n) => n.id === this.state.dialogueNpcId);
      if (npc) {
        const midX = (this.playerX + npc.x) / 2;
        const midZ = (this.playerZ + npc.z) / 2;
        const ang = Math.atan2(npc.x - this.playerX, npc.z - this.playerZ) + 0.85;
        _vCamDesired.set(midX + Math.sin(ang) * 4.8, 2.55, midZ + Math.cos(ang) * 4.8);
        _vCamTarget.set(midX, 1.35, midZ);
        this.camera.position.lerp(_vCamDesired, Math.min(1, dt * 6));
        this.camera.lookAt(_vCamTarget);
      }
    } else {
      // Smoothly damped zoom distance + zero-lag orbit + gentle pitch lift when a wall blocks behind player
      this.camDist = THREE.MathUtils.damp(this.camDist, this.camDistTarget, 12, dt);
      const effectivePitch = THREE.MathUtils.clamp(this.camPitch + this.camPitchOffset, 0.22, 1.14);
      const horiz = Math.cos(effectivePitch) * this.camDist;
      const vert = Math.sin(effectivePitch) * this.camDist + 1.4;
      _vCamDesired.set(
        this.playerX + Math.sin(this.camYaw) * horiz,
        vert,
        this.playerZ + Math.cos(this.camYaw) * horiz
      );
      _vCamTarget.set(this.playerX, 1.35, this.playerZ);
      this.camera.position.lerp(_vCamDesired, 1 - Math.exp(-22 * dt));
      this.camera.lookAt(_vCamTarget);
    }

    // Fade out any buildings caught between camera & player (X-Ray narrow alley visibility)
    const isBlocked = this.updateBuildingOcclusion(
      dt,
      this.state.screen === 'playing' && !this.state.dialogueNpcId
    );
    const desiredLift = isBlocked && this.camMode === 'normal' ? 0.26 : 0;
    this.camPitchOffset = THREE.MathUtils.damp(this.camPitchOffset, desiredLift, 5, dt);

    // Emit prompt & throttled telemetry
    const prompt = this.findClosestPrompt();
    const promptKey = prompt ? `${prompt.id}_${prompt.actionText}` : '';
    if (promptKey !== this.lastPromptKey) {
      this.lastPromptKey = promptKey;
      this.callbacks.onPromptChange(prompt);
    }

    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.08) {
      this.telemetryTimer = 0;
      this.callbacks.onTelemetry({
        x: this.playerX / this.worldScale,
        z: this.playerZ / this.worldScale,
        yaw: this.playerYaw,
        sprinting: isSprinting && moving,
      });
    }

      this.renderer.render(this.scene, this.camera);
    } catch (err) {
      console.error('[KampungEngine] tick error:', err);
    } finally {
      if (!this.disposed) {
        if (this.isSoftwareGl) {
          this.afterDraw(this.tick);
        } else {
          this.frameId = requestAnimationFrame(this.tick);
        }
      }
    }
  };

  private ensurePlayerUnstuck(preferRoad: boolean) {
    if (!this.collidersCheckSlide(this.playerX, this.playerZ)) return;

    // 1. Try snapping cleanly onto the closest free spot along a real OSM street/gang
    if (preferRoad && this.map.roads.length > 0) {
      let best: { dist: number; x: number; z: number } | null = null;
      for (const road of this.map.roads) {
        for (let i = 0; i < road.points.length - 1; i++) {
          const a = road.points[i];
          const b = road.points[i + 1];
          for (let s = 0; s <= 4; s++) {
            const t = s / 4;
            const px = a.x + (b.x - a.x) * t;
            const pz = a.z + (b.z - a.z) * t;
            if (!this.collidersCheckSlide(px, pz)) {
              const d = Math.hypot(px - this.playerX, pz - this.playerZ);
              if (!best || d < best.dist) best = { dist: d, x: px, z: pz };
            }
          }
        }
      }
      if (best) {
        this.playerX = best.x;
        this.playerZ = best.z;
        return;
      }
    }

    // 2. Spiral search outward to guarantee player never stays trapped even inside huge landmarks
    const maxSearchRadius = Math.min(180, Math.max(40, this.map.radius * 0.6));
    let radius = 0.8;
    while (radius <= maxSearchRadius) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const cx = this.playerX + Math.cos(ang) * radius;
        const cz = this.playerZ + Math.sin(ang) * radius;
        if (!this.collidersCheckSlide(cx, cz)) {
          this.playerX = cx;
          this.playerZ = cz;
          return;
        }
      }
      radius += radius < 28 ? 1.0 : 3.5;
    }
  }

  private collidersCheckSlide(x: number, z: number) {
    const pad = 0.34;
    if (Math.abs(x) > this.map.radius - 1 || Math.abs(z) > this.map.radius - 1) return true;
    const padSq = pad * pad;
    return this.colliders.some((c) => {
      if (x + pad < c.minX || x - pad > c.maxX || z + pad < c.minZ || z - pad > c.maxZ) {
        return false;
      }
      if (c.kind === 'box') return true;
      if (pointInPolygon(x, z, c.points)) return true;
      const pts = c.points;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (pointToSegmentDistSq(x, z, a.x, a.z, b.x, b.z) < padSq) return true;
      }
      return false;
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    for (const entry of this.peerMeshes.values()) {
      entry.label.material.map?.dispose();
      entry.label.material.dispose();
    }
    this.peerMeshes.clear();
    this.textures.dispose();
    this.pmrem.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
