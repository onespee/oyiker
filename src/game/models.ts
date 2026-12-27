import * as THREE from 'three';
import { AnyNpcId, MapBuilding, RoleCostume } from './types';
import { NpcProfile } from './dialogues';
import { ProceduralTextures } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftLowerLeg?: THREE.Group;
  rightLowerLeg?: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm?: THREE.Group;
  rightForearm?: THREE.Group;
  phoneScreen?: THREE.Mesh;
  phoneScreenMat?: THREE.MeshStandardMaterial;
  carriedProp?: THREE.Mesh;
  flashlightCone?: THREE.Mesh;
}

const _faceTexCache = new Map<string, THREE.CanvasTexture>();
const _pantsTexCache = new Map<string, THREE.CanvasTexture>();
const _hairTexCache = new Map<string, THREE.CanvasTexture>();

function hexCss(num: number): string {
  return `#${num.toString(16).padStart(6, '0')}`;
}

function shadeHex(num: number, factor: number): string {
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function getFaceTexture(
  skin: number,
  hair: number,
  hasMustache: boolean,
  isFemale: boolean
): THREE.CanvasTexture {
  const key = `${skin}_${hair}_${hasMustache ? 1 : 0}_${isFemale ? 1 : 0}`;
  const cached = _faceTexCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Base skin tone
  ctx.fillStyle = hexCss(skin);
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient occlusion shading around jaw, temples, and neck edge
  const gradV = ctx.createLinearGradient(0, 0, 0, h);
  gradV.addColorStop(0, shadeHex(skin, 0.86));
  gradV.addColorStop(0.25, 'rgba(0,0,0,0)');
  gradV.addColorStop(0.76, 'rgba(0,0,0,0)');
  gradV.addColorStop(1, shadeHex(skin, 0.72));
  ctx.fillStyle = gradV;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;

  // Soft cheek contour & warmth
  for (const side of [-1, 1]) {
    const chx = cx + side * 19;
    const chy = cy + 8;
    const cg = ctx.createRadialGradient(chx, chy, 1, chx, chy, 14);
    cg.addColorStop(0, isFemale ? 'rgba(210, 95, 105, 0.28)' : 'rgba(180, 95, 70, 0.16)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(chx, chy, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle eye socket shading
  for (const side of [-1, 1]) {
    const ex = cx + side * 13;
    const ey = cy - 7;
    const eg = ctx.createRadialGradient(ex, ey, 1, ex, ey, 11);
    eg.addColorStop(0, 'rgba(40, 20, 12, 0.24)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(ex, ey, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = shadeHex(hair, 0.9);
  ctx.lineWidth = isFemale ? 2.4 : 3.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * 6, cy - 14);
    ctx.quadraticCurveTo(cx + side * 13, cy - 17, cx + side * 20, cy - 13);
    ctx.stroke();
  }

  // Eyes (natural sclera + dark iris + subtle lash line)
  for (const side of [-1, 1]) {
    const ex = cx + side * 13;
    const ey = cy - 7;
    ctx.fillStyle = '#ece9e4';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 5.2, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#241812';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(ex - 0.8, ey - 0.8, 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1d1410';
    ctx.lineWidth = isFemale ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.2, 5.4, 3.1, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  // Nose bridge shadow & nostrils
  const ng = ctx.createLinearGradient(cx - 5, cy, cx + 5, cy);
  ng.addColorStop(0, 'rgba(50,25,12,0.16)');
  ng.addColorStop(0.5, 'rgba(255,245,230,0.18)');
  ng.addColorStop(1, 'rgba(50,25,12,0.16)');
  ctx.fillStyle = ng;
  ctx.fillRect(cx - 4.5, cy - 8, 9, 18);

  ctx.fillStyle = 'rgba(35, 18, 10, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx - 3.2, cy + 9.5, 2.0, 1.2, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 3.2, cy + 9.5, 2.0, 1.2, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Lips & mouth
  ctx.fillStyle = isFemale ? 'rgba(175, 76, 82, 0.72)' : 'rgba(145, 78, 64, 0.62)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 20.5, 9.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(65, 28, 22, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 8.5, cy + 20.2);
  ctx.quadraticCurveTo(cx, cy + 21.8, cx + 8.5, cy + 20.2);
  ctx.stroke();

  // Chin shadow
  ctx.fillStyle = 'rgba(35, 18, 10, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 27.5, 7, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Painted mustache shadow for extra depth under 3D mustache
  if (hasMustache) {
    ctx.fillStyle = shadeHex(hair, 0.85);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14.5, 11.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle side hairline shadow along back/sides of head
  ctx.fillStyle = shadeHex(hair, 0.85);
  ctx.globalAlpha = 0.22;
  ctx.fillRect(0, 0, w, 34);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _faceTexCache.set(key, tex);
  return tex;
}

function getPantsTexture(baseColor: number): THREE.CanvasTexture {
  const key = `${baseColor}`;
  const cached = _pantsTexCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = hexCss(baseColor);
  ctx.fillRect(0, 0, 128, 128);

  // Subtle denim/fabric vertical weave & thigh/knee fade (GTA SA style)
  const fade = ctx.createLinearGradient(0, 0, 128, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0.22)');
  fade.addColorStop(0.28, 'rgba(255,255,255,0.12)');
  fade.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  fade.addColorStop(0.72, 'rgba(255,255,255,0.10)');
  fade.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 5);
  }

  // Side seam stitch
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(2, 0, 2, 128);
  ctx.fillRect(124, 0, 2, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(5, 0, 1, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _pantsTexCache.set(key, tex);
  return tex;
}

function getHairTexture(hairColor: number): THREE.CanvasTexture {
  const key = `${hairColor}`;
  const cached = _hairTexCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hexCss(hairColor);
  ctx.fillRect(0, 0, 128, 128);

  // Subtle textured hair curls / strands highlight
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const r = 1.5 + Math.random() * 3.5;
    ctx.fillStyle = i % 5 === 0 ? shadeHex(hairColor, 1.55) : shadeHex(hairColor, 0.7);
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _hairTexCache.set(key, tex);
  return tex;
}

export function buildCharacterRig(
  costume: RoleCostume,
  textures: ProceduralTextures,
  withPhone: boolean
): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const isFemale = Boolean(costume.isDaster || costume.hasHijab || costume.hasToteBag);

  const skinMat = new THREE.MeshStandardMaterial({ color: costume.skin, roughness: 0.68, metalness: 0.02 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture(costume.skin, costume.hair, Boolean(costume.hasMustache), isFemale),
    roughness: 0.66,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: costume.shirt,
    roughness: 0.84,
    map: costume.isDaster ? textures.daster : undefined,
  });
  const lowerMat = new THREE.MeshStandardMaterial({
    color: costume.isSarung || costume.isDaster ? costume.lower : 0xffffff,
    roughness: 0.9,
    map: costume.isSarung
      ? textures.sarung
      : costume.isDaster
        ? textures.daster
        : getPantsTexture(costume.lower),
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: costume.accent, roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getHairTexture(costume.hair),
    roughness: 0.92,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: costume.footwear, roughness: 0.56, metalness: 0.06 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.72 });

  // Ground contact shadow disk
  const shadowGeo = new THREE.CircleGeometry(0.42, 20);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // Rounded shoe builder (sole rests at y = -0.045 relative to shoe center)
  const makeShoe = (parent: THREE.Group, yOffset: number) => {
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, yOffset, 0.03);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), shoeMat);
    upper.scale.set(0.86, 0.56, 1.48);
    upper.position.set(0, 0.006, 0.01);
    upper.castShadow = true;
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.026, 12), soleMat);
    sole.scale.set(0.95, 1, 1.55);
    sole.position.set(0, -0.032, 0.01);
    shoeGroup.add(upper, sole);
    parent.add(shoeGroup);
  };

  // --- Articulated Legs (hip at y = 0.88, knee at -0.40, ground at y = 0.00) ---
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.102, 0.88, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.102, 0.88, 0);

  const leftLowerLeg = new THREE.Group();
  leftLowerLeg.position.set(0, -0.4, 0);
  const rightLowerLeg = new THREE.Group();
  rightLowerLeg.position.set(0, -0.4, 0);

  leftLeg.add(leftLowerLeg);
  rightLeg.add(rightLowerLeg);

  if (costume.isSarung || costume.isDaster) {
    // Ankle & feet visible underneath draped sarung / daster
    const ankleGeo = new THREE.CylinderGeometry(0.056, 0.052, 0.16, 10);
    const lAnkle = new THREE.Mesh(ankleGeo, skinMat);
    lAnkle.position.y = -0.34;
    const rAnkle = new THREE.Mesh(ankleGeo, skinMat);
    rAnkle.position.y = -0.34;
    leftLowerLeg.add(lAnkle);
    rightLowerLeg.add(rAnkle);

    makeShoe(leftLowerLeg, -0.435);
    makeShoe(rightLowerLeg, -0.435);

    const skirtProfile = costume.isSarung
      ? [
          new THREE.Vector2(0.0, 0.14),
          new THREE.Vector2(0.24, 0.14),
          new THREE.Vector2(0.25, 0.34),
          new THREE.Vector2(0.22, 0.62),
          new THREE.Vector2(0.185, 0.88),
          new THREE.Vector2(0.0, 0.88),
        ]
      : [
          new THREE.Vector2(0.0, 0.15),
          new THREE.Vector2(0.32, 0.15),
          new THREE.Vector2(0.26, 0.42),
          new THREE.Vector2(0.2, 0.68),
          new THREE.Vector2(0.165, 0.9),
          new THREE.Vector2(0.0, 0.9),
        ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtProfile, 16), lowerMat);
    skirt.scale.set(1.02, 1, 0.82);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
  } else {
    // Full contoured jeans/trousers with hip, thigh, knee cap & tapered shin
    const hipGeo = new THREE.SphereGeometry(0.104, 12, 10);
    const thighGeo = new THREE.CylinderGeometry(0.102, 0.084, 0.42, 14);
    const kneeGeo = new THREE.SphereGeometry(0.082, 12, 10);
    const calfGeo = new THREE.CylinderGeometry(0.082, 0.068, 0.4, 14);

    for (const [leg, lower] of [
      [leftLeg, leftLowerLeg],
      [rightLeg, rightLowerLeg],
    ] as const) {
      const hip = new THREE.Mesh(hipGeo, lowerMat);
      hip.scale.set(1.0, 0.95, 1.05);
      leg.add(hip);

      const thigh = new THREE.Mesh(thighGeo, lowerMat);
      thigh.position.y = -0.2;
      thigh.castShadow = true;
      thigh.receiveShadow = true;
      leg.add(thigh);

      const knee = new THREE.Mesh(kneeGeo, lowerMat);
      lower.add(knee);

      const calf = new THREE.Mesh(calfGeo, lowerMat);
      calf.position.y = -0.2;
      calf.castShadow = true;
      calf.receiveShadow = true;
      lower.add(calf);

      makeShoe(lower, -0.435);
    }

    // Rounded pelvis bridging both hips cleanly
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), lowerMat);
    pelvis.scale.set(1.12, 0.62, 0.84);
    pelvis.position.y = 0.88;
    pelvis.castShadow = true;
    bodyPivot.add(pelvis);
  }

  bodyPivot.add(leftLeg, rightLeg);

  // --- Contoured Humanoid Torso (LatheGeometry: waist -> chest -> shoulders) ---
  const shoulderW = isFemale ? 0.215 : 0.245;
  const chestW = isFemale ? 0.195 : 0.225;
  const waistW = isFemale ? 0.155 : 0.182;
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.84),
    new THREE.Vector2(waistW * 1.06, 0.86),
    new THREE.Vector2(waistW, 0.96),
    new THREE.Vector2(chestW, 1.18),
    new THREE.Vector2(shoulderW, 1.32),
    new THREE.Vector2(shoulderW * 0.72, 1.39),
    new THREE.Vector2(0.088, 1.41),
    new THREE.Vector2(0.0, 1.41),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 18), shirtMat);
  torso.scale.set(1.06, 1, isFemale ? 0.68 : 0.72);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Subtle shirt collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.016, 8, 16), shirtMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.405, 0.01);
  bodyPivot.add(collar);

  // Belt / waist detail
  if (costume.isSarung) {
    const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.198, 0.075, 16), accentMat);
    fold.scale.set(1.04, 1, 0.82);
    fold.position.y = 0.89;
    fold.castShadow = true;
    bodyPivot.add(fold);
  } else if (!costume.isDaster) {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(waistW * 1.08, waistW * 1.1, 0.055, 16), darkMat);
    belt.scale.set(1.06, 1, 0.78);
    belt.position.y = 0.91;
    bodyPivot.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.048, 0.025), accentMat);
    buckle.position.set(0, 0.91, waistW * 0.82);
    bodyPivot.add(buckle);
  }

  // Backpack for Anak / courier
  if (costume.hasBackpack) {
    const pack = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), accentMat);
    pack.scale.set(0.92, 1.15, 0.56);
    pack.position.set(0, 1.15, -0.19);
    pack.castShadow = true;
    bodyPivot.add(pack);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.03), accentMat);
      strap.position.set(side * 0.12, 1.21, 0.11);
      strap.rotation.x = -0.25;
      bodyPivot.add(strap);
    }
  }

  // Tote bag for Mbak-mbak or Shopping bag for Ibu
  if (costume.hasToteBag) {
    const tote = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.24), accentMat);
    tote.position.set(-0.27, 0.92, -0.02);
    tote.castShadow = true;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 6, 12, Math.PI), accentMat);
    strap.rotation.y = Math.PI / 2;
    strap.position.set(-0.25, 1.07, -0.02);
    bodyPivot.add(tote, strap);
  } else if (costume.hasShoppingBag) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.22), accentMat);
    bag.position.set(-0.29, 0.84, 0.04);
    bag.castShadow = true;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 6, 12, Math.PI), accentMat);
    handle.rotation.y = Math.PI / 2;
    handle.position.set(-0.29, 0.97, 0.04);
    bodyPivot.add(bag, handle);
  }

  // --- Neck & Rounded Sculpted Head with Painted Face Texture ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.078, 0.14, 12), skinMat);
  neck.position.set(0, 1.44, 0.005);
  neck.castShadow = true;
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.59, 0.01);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.162, 22, 18), faceMat);
  headMesh.scale.set(0.86, 1.06, 0.96);
  // Rotate so canvas texture center (u = 0.5) faces directly +Z
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle 3D nose for strong profile / 3/4 GTA silhouette
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat);
  nose.scale.set(0.75, 1.05, 1.15);
  nose.position.set(0, -0.012, 0.155);
  headGroup.add(nose);

  // Sculpted ears
  if (!costume.hasHijab) {
    const earGeo = new THREE.SphereGeometry(0.032, 8, 8);
    const lEar = new THREE.Mesh(earGeo, skinMat);
    lEar.scale.set(0.48, 1.1, 0.85);
    lEar.position.set(-0.138, 0.0, -0.01);
    const rEar = new THREE.Mesh(earGeo, skinMat);
    rEar.scale.set(0.48, 1.1, 0.85);
    rEar.position.set(0.138, 0.0, -0.01);
    headGroup.add(lEar, rEar);
  }

  // Subtle 3D mustache
  if (costume.hasMustache) {
    const stache = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), hairMat);
    stache.rotation.z = Math.PI / 2;
    stache.scale.set(1, 1, 0.7);
    stache.position.set(0, -0.048, 0.146);
    headGroup.add(stache);
  }

  // Hair / Peci / Hijab / Backwards Cap fitted cleanly to rounded skull
  if (costume.hasHijab) {
    const hijabDome = new THREE.Mesh(new THREE.SphereGeometry(0.172, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), accentMat);
    hijabDome.scale.set(0.92, 1.06, 1.02);
    hijabDome.position.set(0, 0.015, -0.018);
    hijabDome.rotation.x = -0.26;
    hijabDome.castShadow = true;

    const hijabDrape = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.21, 0.24, 16), accentMat);
    hijabDrape.scale.set(1.0, 1, 0.85);
    hijabDrape.position.set(0, -0.15, -0.03);
    hijabDrape.castShadow = true;
    headGroup.add(hijabDome, hijabDrape);
  } else if (costume.hasPeci) {
    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.164, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    hairBack.scale.set(0.88, 1.02, 0.98);
    hairBack.rotation.x = -0.5;
    hairBack.position.set(0, 0.015, -0.015);
    const peci = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.138, 0.11, 18), darkMat);
    peci.scale.set(0.94, 1, 1.15);
    peci.position.set(0, 0.13, -0.005);
    peci.rotation.x = -0.08;
    peci.castShadow = true;
    headGroup.add(hairBack, peci);
  } else if (costume.hasCapBack) {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.166, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      accentMat
    );
    capDome.scale.set(0.9, 1.02, 1.02);
    capDome.position.set(0, 0.035, -0.005);
    capDome.castShadow = true;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.135, 0.02, 14, 1, false, Math.PI * 0.5, Math.PI), accentMat);
    brim.position.set(0, 0.045, -0.14);
    brim.rotation.x = 0.12;
    headGroup.add(capDome, brim);
  } else {
    // Textured short curly/cropped hair cap (matching GTA / Bangun Ngalam silhouette)
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.168, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hairCap.scale.set(0.9, 1.06, 1.0);
    hairCap.rotation.x = -0.32;
    hairCap.position.set(0, 0.02, -0.012);
    hairCap.castShadow = true;
    headGroup.add(hairCap);

    // Subtle textured crown puffs for natural volume
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), hairMat);
      puff.position.set(Math.cos(ang) * 0.072, 0.145, Math.sin(ang) * 0.072 - 0.01);
      puff.scale.set(1.15, 0.72, 1.05);
      headGroup.add(puff);
    }
  }

  bodyPivot.add(headGroup);

  // --- Articulated Arms (shoulder cap -> sleeve -> elbow -> bare forearm -> contoured hand) ---
  const shoulderGeo = new THREE.SphereGeometry(0.076, 12, 10);
  const sleeveGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.18, 12);
  const bicepGeo = new THREE.CylinderGeometry(0.054, 0.048, 0.14, 10);
  const elbowGeo = new THREE.SphereGeometry(0.046, 10, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.047, 0.036, 0.25, 10);
  const palmGeo = new THREE.SphereGeometry(0.042, 10, 8);

  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderW + 0.02), 1.32, 0);

    const shoulderCap = new THREE.Mesh(shoulderGeo, shirtMat);
    shoulderCap.scale.set(1.0, 0.96, 0.96);
    shoulderCap.castShadow = true;
    arm.add(shoulderCap);

    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.y = -0.085;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const bicep = new THREE.Mesh(bicepGeo, skinMat);
    bicep.position.y = -0.21;
    bicep.castShadow = true;
    arm.add(bicep);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.28, 0);

    const elbow = new THREE.Mesh(elbowGeo, skinMat);
    forearm.add(elbow);

    const forearmMesh = new THREE.Mesh(forearmGeo, skinMat);
    forearmMesh.position.y = -0.125;
    forearmMesh.castShadow = true;
    forearm.add(forearmMesh);

    const hand = new THREE.Mesh(palmGeo, skinMat);
    hand.scale.set(0.75, 1.32, 1.02);
    hand.position.set(0, -0.275, 0.008);
    hand.castShadow = true;
    forearm.add(hand);

    arm.add(forearm);
    // Natural slightly relaxed arm hang away from torso
    arm.rotation.z = side * 0.09;
    forearm.rotation.x = -0.22;
    return { arm, forearm };
  };

  const { arm: leftArm, forearm: leftForearm } = buildArm(-1);
  const { arm: rightArm, forearm: rightForearm } = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  let phoneScreen: THREE.Mesh | undefined;
  let phoneScreenMat: THREE.MeshStandardMaterial | undefined;
  let flashlightCone: THREE.Mesh | undefined;

  if (withPhone) {
    // 3D Smartphone held in right forearm hand
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(0.01, -0.29, 0.06);
    phoneGroup.rotation.x = -Math.PI * 0.35;

    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.21, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.35, metalness: 0.55 })
    );
    phoneBody.castShadow = true;
    phoneGroup.add(phoneBody);

    phoneScreenMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x25a366,
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });
    phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.175), phoneScreenMat);
    phoneScreen.position.z = 0.012;
    phoneGroup.add(phoneScreen);
    rightForearm.add(phoneGroup);

    // Night patrol flashlight cone on left hand (visible at night)
    const coneGeo = new THREE.ConeGeometry(1.1, 4.5, 12, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 2.25);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    flashlightCone = new THREE.Mesh(coneGeo, coneMat);
    flashlightCone.position.set(0, -0.24, 0.06);
    flashlightCone.visible = false;
    leftForearm.add(flashlightCone);
  }

  // Carried quest item slot (gas LPG melon / paket / kecap)
  const carriedProp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.45, metalness: 0.15 })
  );
  carriedProp.position.set(-0.3, 0.9, 0.18);
  carriedProp.visible = false;
  carriedProp.castShadow = true;
  bodyPivot.add(carriedProp);

  root.scale.setScalar(costume.scale);
  return {
    root,
    bodyPivot,
    headGroup,
    leftLeg,
    rightLeg,
    leftLowerLeg,
    rightLowerLeg,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    phoneScreen,
    phoneScreenMat,
    carriedProp,
    flashlightCone,
  };
}

export function buildNpcGroup(npc: NpcProfile, textures: ProceduralTextures): {
  id: AnyNpcId;
  rig: CharacterRig;
  marker: THREE.Mesh;
} {
  const costume: RoleCostume = {
    skin: npc.skin,
    shirt: npc.shirt,
    lower: npc.lower,
    accent: npc.isFemale ? 0xf4d35e : 0x22252a,
    hair: npc.hair,
    footwear: 0x4e3629,
    scale: npc.isFemale ? 0.95 : 1.0,
    isSarung: npc.id === 'pak_jai',
    isDaster: npc.id === 'bu_loloh',
    hasPeci: npc.hasPeci,
    hasMustache: npc.hasMustache,
    hasHijab: npc.hasHijab,
    hasShoppingBag: npc.hasApron,
    moveSpeed: 0,
    sprintMultiplier: 1,
  };
  const rig = buildCharacterRig(costume, textures, false);

  // Bu Loloh's signature sapu lidi broom!
  if (npc.hasBroom) {
    const broomGroup = new THREE.Group();
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.35, 6),
      new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.9 })
    );
    stick.position.y = -0.15;
    const head = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.42, 7),
      new THREE.MeshStandardMaterial({ color: 0xd4a359, roughness: 0.95 })
    );
    head.position.y = -0.82;
    broomGroup.add(stick, head);
    broomGroup.position.set(0.06, -0.35, 0.14);
    broomGroup.rotation.z = -0.25;
    rig.rightArm.add(broomGroup);
  }

  // Subtle floating diamond indicator above NPC head
  const markerMat = new THREE.MeshStandardMaterial({
    color: npc.accentColor,
    emissive: npc.accentColor,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), markerMat);
  marker.position.set(0, 2.35, 0);
  rig.root.add(marker);

  rig.root.position.set(npc.x, 0, npc.z);
  rig.root.rotation.y = npc.rotY;

  return { id: npc.id, rig, marker };
}

export function buildExtrudedHouse(
  b: MapBuilding,
  textures: ProceduralTextures,
  windowMats: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  // Center shape around origin for easy roof & bounds math
  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: b.height,
    bevelEnabled: false,
  });
  extrudeGeo.rotateX(-Math.PI / 2);

  const wallMat = new THREE.MeshStandardMaterial({
    color: b.wallColor ?? 0xe8dfd1,
    map: textures.plaster,
    roughness: 0.9,
  });
  const wallMesh = new THREE.Mesh(extrudeGeo, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  g.add(wallMesh);

  // Measure bounding box for pitched roof
  extrudeGeo.computeBoundingBox();
  const bb = extrudeGeo.boundingBox!;
  const w = Math.max(2.5, bb.max.x - bb.min.x);
  const d = Math.max(2.5, bb.max.z - bb.min.z);

  const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.9, 4);
  roofGeo.rotateY(Math.PI / 4);
  roofGeo.scale(w / Math.max(w, d) + 0.14, 1, d / Math.max(w, d) + 0.14);
  const roofMat = new THREE.MeshStandardMaterial({
    color: b.roofColor ?? 0xa14d3a,
    map: textures.roof,
    roughness: 0.85,
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set((bb.min.x + bb.max.x) / 2, b.height + 0.9, (bb.min.z + bb.max.z) / 2);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Simple door + window on south-facing side
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.12), doorMat);
  door.position.set(0, 1.0, bb.max.z + 0.04);
  g.add(door);

  const winMat = new THREE.MeshStandardMaterial({
    color: 0x4b6375,
    emissive: 0xffd166,
    emissiveIntensity: 0.05,
    roughness: 0.25,
    metalness: 0.2,
  });
  windowMats.push(winMat);
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 0.12), winMat);
  win.position.set(w * 0.22, 1.75, bb.max.z + 0.04);
  g.add(win);

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildLandmarkZone(
  b: MapBuilding,
  accentHex: number,
  fillHex: number
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const pad = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: fillHex,
      roughness: 0.94,
      transparent: true,
      opacity: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  pad.position.y = 0.06;
  pad.receiveShadow = true;
  g.add(pad);

  // Subtle low perimeter curb so users clearly recognize the campus/school boundary
  const borderMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.72,
    metalness: 0.1,
  });
  for (let i = 0; i < b.polygon.length; i++) {
    const p0 = b.polygon[i];
    const p1 = b.polygon[(i + 1) % b.polygon.length];
    const ax = p0.x - b.cx;
    const az = p0.z - b.cz;
    const bx = p1.x - b.cx;
    const bz = p1.z - b.cz;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) continue;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, len + 0.35), borderMat);
    curb.position.set((ax + bx) / 2, 0.22, (az + bz) / 2);
    curb.rotation.y = Math.atan2(dx, dz);
    curb.receiveShadow = true;
    g.add(curb);
  }

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildMallLandmark(
  b: MapBuilding,
  wallHex: number,
  accentHex: number,
  textures: ProceduralTextures,
  windowMats: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const h = Math.max(6.5, b.height);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  bodyGeo.rotateX(-Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: wallHex,
    map: textures.plaster,
    roughness: 0.72,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Colored upper fascia / parapet trim band
  const bandGeo = new THREE.ExtrudeGeometry(shape, { depth: Math.min(2.2, h * 0.2), bevelEnabled: false });
  bandGeo.rotateX(-Math.PI / 2);
  const bandMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.42,
    metalness: 0.2,
  });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.y = h - Math.min(2.0, h * 0.18);
  band.scale.set(1.015, 1, 1.015);
  g.add(band);

  // Subtle lit glass band midway up for commercial/campus depth
  const glassGeo = new THREE.ExtrudeGeometry(shape, { depth: Math.min(2.6, h * 0.28), bevelEnabled: false });
  glassGeo.rotateX(-Math.PI / 2);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3b607a,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.08,
    roughness: 0.22,
    metalness: 0.45,
  });
  windowMats.push(glassMat);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.y = h * 0.36;
  glass.scale.set(1.01, 1, 1.01);
  g.add(glass);

  // Flat roof slab slightly inset
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false });
  roofGeo.rotateX(-Math.PI / 2);
  const roof = new THREE.Mesh(
    roofGeo,
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
  );
  roof.position.y = h + 0.05;
  roof.receiveShadow = true;
  g.add(roof);

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildDomeLandmark(
  b: MapBuilding,
  textures: ProceduralTextures
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const baseH = Math.max(7, b.height * 0.52);
  const baseGeo = new THREE.ExtrudeGeometry(shape, { depth: baseH, bevelEnabled: false });
  baseGeo.rotateX(-Math.PI / 2);
  baseGeo.computeBoundingBox();
  const bb = baseGeo.boundingBox!;
  const bw = Math.max(8, bb.max.x - bb.min.x);
  const bd = Math.max(8, bb.max.z - bb.min.z);

  const base = new THREE.Mesh(
    baseGeo,
    new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      map: textures.plaster,
      roughness: 0.72,
    })
  );
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const rx = bw * 0.46;
  const rz = bd * 0.46;
  const domeGeo = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.scale(rx, Math.max(10, b.height * 0.75), rz);
  const dome = new THREE.Mesh(
    domeGeo,
    new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.36,
      metalness: 0.25,
    })
  );
  dome.position.set((bb.min.x + bb.max.x) / 2, baseH - 0.5, (bb.min.z + bb.max.z) / 2);
  dome.castShadow = true;
  dome.receiveShadow = true;
  g.add(dome);

  // Accent ring rim under dome
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(rx * 1.01, rx * 1.03, 1.35, 24),
    new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.38, metalness: 0.45 })
  );
  ring.scale.set(1, 1, rz / rx);
  ring.position.set((bb.min.x + bb.max.x) / 2, baseH, (bb.min.z + bb.max.z) / 2);
  g.add(ring);

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildPoskamling(
  textures: ProceduralTextures,
  level = 1
): {
  group: THREE.Group;
  kentonganMesh: THREE.Mesh;
  lampBulb: THREE.MeshStandardMaterial;
} {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6d4c3d, roughness: 0.88 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xb99863, roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7b756d, roughness: 0.92 });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee1,
    map: textures.plaster,
    roughness: 0.85,
  });
  const greenRoofMat = new THREE.MeshStandardMaterial({ color: 0x2f6b4b, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.35, metalness: 0.45 });

  // Hanging light bulb material (shared across terrace lanterns so night glow stays synced)
  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffc857,
    emissiveIntensity: lv >= 2 ? 0.55 : 0.2,
    roughness: 0.2,
  });

  if (lv === 3) {
    // Lv 3: Balai RT 2 Lantai with enclosed lower hall, upper open balcony, tiled hip roof & red-white flagpole
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.5, 5.4), stoneMat);
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.9), stoneMat);
    step.position.set(0, 0.125, 3.05);
    step.receiveShadow = true;
    g.add(step);

    // Ground floor enclosed Balai RT hall
    const lowerHall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.75, 4.4), creamMat);
    lowerHall.position.y = 1.875;
    lowerHall.castShadow = true;
    lowerHall.receiveShadow = true;
    g.add(lowerHall);

    const trimLower = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.24, 4.7), greenRoofMat);
    trimLower.position.y = 3.28;
    g.add(trimLower);

    // Double wood door + warm illuminated front windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 0.14), woodMat);
    door.position.set(0, 1.5, 2.22);
    g.add(door);

    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffc857,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    [-1.85, 1.85].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 0.12), winMat);
      w.position.set(wx, 1.85, 2.22);
      g.add(w);
    });

    // Second floor slab & balcony parapet
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.26, 5.1), stoneMat);
    floor2.position.y = 3.45;
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    g.add(floor2);

    const railFront = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.72, 0.14), woodMat);
    railFront.position.set(0, 3.94, 2.42);
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.72, 0.14), woodMat);
    railBack.position.set(0, 3.94, -2.42);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 4.9), woodMat);
    railL.position.set(-3.08, 3.94, 0);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 4.9), woodMat);
    railR.position.set(3.08, 3.94, 0);
    const railCap = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.1, 0.22), goldMat);
    railCap.position.set(0, 4.32, 2.42);
    g.add(railFront, railBack, railL, railR, railCap);

    // Upper open pavilion pillars
    [
      [-2.85, -2.15],
      [2.85, -2.15],
      [-2.85, 2.15],
      [2.85, 2.15],
      [0, -2.15],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.45, 0.24), creamMat);
      p.position.set(px, 4.8, pz);
      p.castShadow = true;
      g.add(p);
    });

    // Upper back wall panel & bench
    const upperBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.4, 0.22), creamMat);
    upperBack.position.set(0, 4.8, -2.15);
    g.add(upperBack);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 1.0), bambooMat);
    bench.position.set(0, 4.0, -1.35);
    g.add(bench);

    // Grand tiered hip roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.9, 4), greenRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.16, 1, 0.92);
    roof.position.y = 6.95;
    roof.castShadow = true;
    g.add(roof);

    const roofFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
    roofFinial.position.y = 8.0;
    g.add(roofFinial);

    // Signboard on balcony fascia
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 0.95),
      new THREE.MeshStandardMaterial({ map: textures.signPoskamling, roughness: 0.45 })
    );
    sign.position.set(0, 3.72, 2.55);
    g.add(sign);

    // Twin front lanterns
    [-2.55, 2.55].forEach((lx) => {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lampBulb);
      globe.position.set(lx, 2.75, 2.52);
      g.add(globe);
    });
    const upperBulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), lampBulb);
    upperBulb.position.set(0, 5.75, 0);
    g.add(upperBulb);

    // Red-white Indonesian flagpole beside entrance
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.65 })
    );
    pole.position.set(3.55, 3.1, 2.45);
    pole.castShadow = true;
    g.add(pole);
    const flagRed = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.6 })
    );
    flagRed.position.set(4.15, 5.85, 2.45);
    const flagWhite = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
    );
    flagWhite.position.set(4.15, 5.47, 2.45);
    g.add(flagRed, flagWhite);

    // Hanging Kentongan on ground porch
    const kentonganMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 1.0, 10),
      new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.65 })
    );
    kentonganMesh.position.set(-2.5, 2.0, 2.5);
    kentonganMesh.castShadow = true;
    g.add(kentonganMesh);

    return { group: g, kentonganMesh, lampBulb };
  }

  // Raised floor platform (Lv 2 wider stone terrace)
  const baseW = lv === 2 ? 5.6 : 4.4;
  const baseD = lv === 2 ? 4.4 : 3.6;
  const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, 0.45, baseD), stoneMat);
  base.position.y = 0.225;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  if (lv === 2) {
    // Low cream wainscot walls & trim
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.3, 0.22), creamMat);
    backWall.position.set(0, 1.1, -1.85);
    backWall.castShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 3.6), creamMat);
    leftWall.position.set(-2.45, 0.92, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 3.6), creamMat);
    rightWall.position.set(2.45, 0.92, 0);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.95, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x2a6f4e, roughness: 0.6 })
    );
    board.position.set(1.6, 1.75, -1.7);
    g.add(backWall, leftWall, rightWall, board);
  }

  // 4 pillars
  const pxSpan = lv === 2 ? 2.4 : 1.9;
  const pzSpan = lv === 2 ? 1.85 : 1.5;
  const pillarGeo = new THREE.BoxGeometry(lv === 2 ? 0.28 : 0.24, 2.8, lv === 2 ? 0.28 : 0.24);
  [
    [-pxSpan, -pzSpan],
    [pxSpan, -pzSpan],
    [-pxSpan, pzSpan],
    [pxSpan, pzSpan],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pillarGeo, lv === 2 ? creamMat : woodMat);
    p.position.set(px, 1.8, pz);
    p.castShadow = true;
    g.add(p);
  });

  // Bench inside
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(lv === 2 ? 4.2 : 3.4, 0.16, 1.1),
    bambooMat
  );
  bench.position.set(0, 0.85, lv === 2 ? -1.2 : -1.0);
  bench.castShadow = true;
  g.add(bench);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(lv === 2 ? 4.25 : 3.5, lv === 2 ? 1.7 : 1.5, 4),
    greenRoofMat
  );
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1, 0.9);
  roof.position.y = lv === 2 ? 3.85 : 3.7;
  roof.castShadow = true;
  g.add(roof);

  if (lv === 2) {
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldMat);
    cap.position.y = 4.78;
    g.add(cap);
    [-pxSpan, pxSpan].forEach((lx) => {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lampBulb);
      globe.position.set(lx, 2.75, pzSpan + 0.18);
      g.add(globe);
    });
  }

  // Signboard
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(lv === 2 ? 3.2 : 2.8, lv === 2 ? 0.92 : 0.85),
    new THREE.MeshStandardMaterial({ map: textures.signPoskamling, roughness: 0.5 })
  );
  sign.position.set(0, 3.05, pzSpan + 0.16);
  g.add(sign);

  // Hanging Kentongan!
  const kentonganMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.95, 10),
    new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.7 })
  );
  kentonganMesh.position.set(lv === 2 ? -1.75 : -1.35, 2.15, pzSpan - 0.15);
  kentonganMesh.castShadow = true;
  g.add(kentonganMesh);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lampBulb);
  bulb.position.set(0, 2.95, 0);
  g.add(bulb);

  return { group: g, kentonganMesh, lampBulb };
}

export function buildWarungMbaSri(textures: ProceduralTextures): {
  group: THREE.Group;
  lampBulb: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 3.2, 3.8),
    new THREE.MeshStandardMaterial({ color: 0xf4e4c1, map: textures.plaster, roughness: 0.88 })
  );
  body.position.y = 1.6;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 0.35, 4.8),
    new THREE.MeshStandardMaterial({ color: 0x9b2c2c, roughness: 0.8 })
  );
  roof.position.set(0, 3.35, 0.35);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  g.add(roof);

  // Striped awning front
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.14, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x2e7d5f, roughness: 0.72 })
  );
  awning.position.set(0, 2.35, 2.55);
  awning.rotation.x = 0.28;
  awning.castShadow = true;
  g.add(awning);

  // Wooden counter
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.95, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x8d5b4c, roughness: 0.82 })
  );
  counter.position.set(0, 0.475, 2.1);
  counter.castShadow = true;
  g.add(counter);

  // Stacked LPG 3kg Melon tanks (green!)
  const lpgMat = new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.42, metalness: 0.22 });
  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 10), lpgMat);
    tank.position.set(-1.95 + (i % 2) * 0.48, i === 2 ? 0.63 : 0.21, 2.25);
    tank.castShadow = true;
    g.add(tank);
  }

  // Blue Galon air
  const galonMat = new THREE.MeshStandardMaterial({
    color: 0x2980b9,
    roughness: 0.25,
    metalness: 0.1,
  });
  const galon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.56, 10), galonMat);
  galon.position.set(1.95, 0.28, 2.25);
  galon.castShadow = true;
  g.add(galon);

  // Signboard
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.95),
    new THREE.MeshStandardMaterial({ map: textures.signWarung, roughness: 0.5 })
  );
  sign.position.set(0, 3.05, 2.78);
  g.add(sign);

  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffd166,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lampBulb);
  bulb.position.set(0, 2.2, 2.55);
  g.add(bulb);

  return { group: g, lampBulb };
}

export function buildMusala(textures: ProceduralTextures, level = 1): THREE.Group {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    map: textures.plaster,
    roughness: 0.84,
  });
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x1b6e44,
    roughness: 0.42,
    metalness: 0.2,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf2b705,
    roughness: 0.28,
    metalness: 0.72,
  });
  const tileMat = new THREE.MeshStandardMaterial({ color: 0xd8dfd9, roughness: 0.85 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: lv >= 2 ? 0.35 : 0.1,
    roughness: 0.3,
  });

  if (lv === 3) {
    // Lv 3: Masjid Agung 2 Lantai + Menara Berkubah Emas
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.36, 9.2), tileMat);
    courtyard.position.y = 0.18;
    courtyard.receiveShadow = true;
    g.add(courtyard);

    // Ground floor main hall
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.6, 6.8), wallMat);
    floor1.position.y = 2.16;
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    g.add(floor1);

    // Mid green-gold frieze band
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.38, 7.2), greenMat);
    frieze.position.y = 4.02;
    const friezeGold = new THREE.Mesh(new THREE.BoxGeometry(8.72, 0.14, 7.32), goldMat);
    friezeGold.position.y = 4.26;
    g.add(frieze, friezeGold);

    // Second floor hall + roof parapet
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.0, 6.2), wallMat);
    floor2.position.y = 5.75;
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    g.add(floor2);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(8.05, 0.34, 6.65), greenMat);
    parapet.position.y = 7.35;
    const parapetGold = new THREE.Mesh(new THREE.BoxGeometry(8.15, 0.12, 6.75), goldMat);
    parapetGold.position.y = 7.56;
    g.add(parapet, parapetGold);

    // Grand main ribbed golden-green dome
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.7, 16), wallMat);
    domeBase.position.y = 7.85;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.45, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      goldMat
    );
    dome.position.y = 8.1;
    dome.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.35, 8), goldMat);
    spire.position.y = 11.15;
    g.add(domeBase, dome, spire);

    // Two small flanking green domes
    [-2.8, 2.8].forEach((dx) => {
      const sd = new THREE.Mesh(
        new THREE.SphereGeometry(0.82, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        greenMat
      );
      sd.position.set(dx, 7.6, 1.9);
      const ss = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 8), goldMat);
      ss.position.set(dx, 8.65, 1.9);
      g.add(sd, ss);
    });

    // Tall corner Menara (minaret)
    const mx = 4.55;
    const mz = 2.85;
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9.6, 1.5), wallMat);
    towerBase.position.set(mx, 4.98, mz);
    towerBase.castShadow = true;
    const towerBand = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.4, 1.72), greenMat);
    towerBand.position.set(mx, 9.6, mz);
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.28, 12), goldMat);
    gallery.position.set(mx, 9.95, mz);
    const towerTop = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.65, 1.6, 12), wallMat);
    towerTop.position.set(mx, 10.85, mz);
    const towerDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      goldMat
    );
    towerDome.position.set(mx, 11.6, mz);
    const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.85, 8), goldMat);
    towerSpire.position.set(mx, 12.65, mz);
    g.add(towerBase, towerBand, gallery, towerTop, towerDome, towerSpire);

    // Front portico columns
    [-3.1, -1.55, 1.55, 3.1].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.4, 10), wallMat);
      col.position.set(cx, 2.0, 4.15);
      col.castShadow = true;
      g.add(col);
    });
    const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 1.45), greenMat);
    porticoRoof.position.set(0, 3.85, 4.05);
    g.add(porticoRoof);

    // Windows on both stories
    [-2.4, 0, 2.4].forEach((wx) => {
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.14), winMat);
      w2.position.set(wx, 5.8, 3.14);
      g.add(w2);
      if (wx !== 0) {
        const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.14), winMat);
        w1.position.set(wx, 2.15, 3.44);
        g.add(w1);
      }
    });

    const door = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.18), greenMat);
    door.position.set(0, 1.65, 3.44);
    g.add(door);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.95),
      new THREE.MeshStandardMaterial({ map: textures.signMusala, roughness: 0.45 })
    );
    sign.position.set(0, 4.65, 3.72);
    g.add(sign);

    return g;
  }

  // Lv 1 & Lv 2
  if (lv === 2) {
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.26, 7.6), tileMat);
    courtyard.position.y = 0.13;
    courtyard.receiveShadow = true;
    g.add(courtyard);
  }

  const baseW = lv === 2 ? 7.6 : 6.8;
  const baseH = lv === 2 ? 4.0 : 3.6;
  const baseD = lv === 2 ? 6.4 : 5.8;
  const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), wallMat);
  base.position.y = baseH / 2 + (lv === 2 ? 0.26 : 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  if (lv === 2) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(baseW + 0.35, 0.26, baseD + 0.35), greenMat);
    band.position.y = baseH + 0.26;
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(baseW + 0.42, 0.1, baseD + 0.42), goldMat);
    goldBand.position.y = baseH + 0.42;
    g.add(band, goldBand);

    // Front portico columns
    [-2.5, -1.25, 1.25, 2.5].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.4, 8), wallMat);
      col.position.set(cx, 1.95, baseD / 2 + 0.72);
      col.castShadow = true;
      g.add(col);
    });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.22, 1.3), greenMat);
    canopy.position.set(0, 3.7, baseD / 2 + 0.65);
    g.add(canopy);

    // Arched glowing side windows
    [-2.1, 2.1].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.3, 0.12), winMat);
      w.position.set(wx, 2.1, baseD / 2 + 0.05);
      g.add(w);
    });
  }

  const domeY = baseH + (lv === 2 ? 0.42 : 0);
  const domeR = lv === 2 ? 2.1 : 1.75;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(domeR, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    greenMat
  );
  dome.position.y = domeY;
  dome.castShadow = true;
  g.add(dome);

  if (lv === 2) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(domeR, 0.12, 8, 24), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = domeY + 0.05;
    g.add(collar);
  }

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, lv === 2 ? 1.0 : 0.8, 8), goldMat);
  spire.position.y = domeY + domeR + 0.28;
  g.add(spire);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(lv === 2 ? 3.5 : 3.2, 0.9),
    new THREE.MeshStandardMaterial({ map: textures.signMusala, roughness: 0.5 })
  );
  sign.position.set(0, lv === 2 ? 3.2 : 2.9, baseD / 2 + (lv === 2 ? 0.1 : 0.05));
  g.add(sign);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 2.1, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x2f5233, roughness: 0.7 })
  );
  door.position.set(0, 1.05 + (lv === 2 ? 0.26 : 0), baseD / 2 + 0.02);
  g.add(door);

  return g;
}

export function buildRumahPemain(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 3.5, 5.2),
    new THREE.MeshStandardMaterial({ color: 0xdce6df, map: textures.plaster, roughness: 0.88 })
  );
  walls.position.y = 1.75;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.2, 1.9, 4),
    new THREE.MeshStandardMaterial({ color: 0x8d4030, map: textures.roof, roughness: 0.84 })
  );
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.05, 1, 0.82);
  roof.position.y = 4.4;
  roof.castShadow = true;
  g.add(roof);

  // Porch canopy + door
  const porch = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.16, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.8 })
  );
  porch.position.set(0, 2.45, 3.3);
  porch.rotation.x = 0.12;
  porch.castShadow = true;
  g.add(porch);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 2.1, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x734a2d, roughness: 0.78 })
  );
  door.position.set(0, 1.05, 2.62);
  g.add(door);

  // Kitchen corner LPG spot outside terrace side
  const stoveSpot = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.65, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xc2b8a3, roughness: 0.9 })
  );
  stoveSpot.position.set(2.3, 0.325, 2.9);
  stoveSpot.castShadow = true;
  g.add(stoveSpot);

  return g;
}

export function buildPortalGang(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd94e4e, roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.55 });

  [-2.9, 2.9].forEach((px) => {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.0, 0.32), poleMat);
    p1.position.set(px, 1.0, 0);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.0, 0.32), whiteMat);
    p2.position.set(px, 3.0, 0);
    p2.castShadow = true;
    g.add(p1, p2);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.32, 0.38), poleMat);
  beam.position.set(0, 4.0, 0);
  beam.castShadow = true;
  g.add(beam);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.1),
    new THREE.MeshStandardMaterial({ map: textures.signPortal, roughness: 0.45, side: THREE.DoubleSide })
  );
  sign.position.set(0, 4.15, 0.22);
  g.add(sign);

  return g;
}

export function buildGapura(label = 'GAPURA', spanWidth = 7.4, level = 1): THREE.Group {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const g = new THREE.Group();
  const span = Math.min(13.5, Math.max(6.2, spanWidth));
  const half = span / 2;

  const redMat = new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.52 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.5 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.3, metalness: 0.45 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffc857,
    emissiveIntensity: lv >= 2 ? 0.95 : 0.2,
    roughness: 0.2,
  });

  // Stepped Merah-Putih entrance pillars with stone base & gold finial cap
  const pillarOffsets = lv === 3 ? [-half, half, -half - 1.35, half + 1.35] : [-half, half];
  pillarOffsets.forEach((px, idx) => {
    const isOuter = idx >= 2;
    const hScale = isOuter ? 0.78 : lv === 3 ? 1.18 : 1.0;
    const wScale = isOuter ? 0.82 : lv >= 2 ? 1.12 : 1.0;

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(0.92 * wScale, 0.55, 0.92 * wScale),
      baseMat
    );
    plinth.position.set(px, 0.275, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const lowerH = 1.9 * hScale;
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(0.66 * wScale, lowerH, 0.66 * wScale),
      redMat
    );
    lower.position.set(px, 0.55 + lowerH / 2, 0);
    lower.castShadow = true;

    const midTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.84 * wScale, lv >= 2 ? 0.2 : 0.16, 0.84 * wScale),
      goldMat
    );
    midTrim.position.set(px, 0.55 + lowerH + 0.08, 0);

    const upperH = 1.7 * hScale;
    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(0.62 * wScale, upperH, 0.62 * wScale),
      whiteMat
    );
    upper.position.set(px, 0.55 + lowerH + 0.16 + upperH / 2, 0);
    upper.castShadow = true;

    const capY = 0.55 + lowerH + 0.16 + upperH + 0.11;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.92 * wScale, 0.22, 0.92 * wScale),
      redMat
    );
    cap.position.set(px, capY, 0);
    cap.castShadow = true;

    const finial = new THREE.Mesh(
      new THREE.ConeGeometry(0.28 * wScale, 0.72 * hScale, 4),
      goldMat
    );
    finial.position.set(px, capY + 0.45 * hScale, 0);
    finial.rotation.y = Math.PI / 4;

    g.add(plinth, lower, midTrim, upper, cap, finial);

    if (lv >= 2 && !isOuter) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), lanternMat);
      lantern.position.set(px, 0.55 + lowerH + 0.42, 0.52);
      g.add(lantern);
      const lanternBack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), lanternMat);
      lanternBack.position.set(px, 0.55 + lowerH + 0.42, -0.52);
      g.add(lanternBack);
    }
  });

  // Overhead crossbeam & classic stepped crest
  const beamY = lv === 3 ? 5.0 : 4.35;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + (lv === 3 ? 3.8 : 1.1), 0.44, 0.58), redMat);
  beam.position.set(0, beamY, 0);
  beam.castShadow = true;

  const beamTrim = new THREE.Mesh(
    new THREE.BoxGeometry(span + (lv === 3 ? 4.0 : 1.25), lv >= 2 ? 0.18 : 0.14, 0.66),
    goldMat
  );
  beamTrim.position.set(0, beamY + 0.28, 0);

  const crestY = beamY + 0.7;
  const crest = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(5.6, span * (lv === 3 ? 0.74 : 0.68)), 0.76, 0.46),
    whiteMat
  );
  crest.position.set(0, crestY, 0);
  crest.castShadow = true;

  const crestTop = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(6.0, span * (lv === 3 ? 0.78 : 0.72)), 0.18, 0.54),
    redMat
  );
  crestTop.position.set(0, crestY + 0.42, 0);

  const centerFinial = new THREE.Mesh(
    new THREE.OctahedronGeometry(lv === 3 ? 0.36 : 0.28, 0),
    goldMat
  );
  centerFinial.position.set(0, crestY + (lv === 3 ? 1.15 : 0.76), 0);

  g.add(beam, beamTrim, crest, crestTop, centerFinial);

  if (lv === 3) {
    // Elevated grand crown arch & festive glowing string bulbs
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(3.8, span * 0.48), 0.46, 0.38),
      goldMat
    );
    crown.position.set(0, crestY + 0.74, 0);
    g.add(crown);

    const bulbCount = 7;
    for (let i = 0; i < bulbCount; i++) {
      const t = (i / (bulbCount - 1)) - 0.5;
      const bx = t * span * 0.88;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lanternMat);
      bulb.position.set(bx, beamY - 0.32, 0.24);
      g.add(bulb);
    }
  }

  // Double-sided custom signboard showing the exact Gapura label
  const cleanText = (label.trim() || 'GAPURA').slice(0, 26);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c93b3b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanText, canvas.width / 2, canvas.height / 2 + 2);

  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.needsUpdate = true;

  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const signW = Math.min(5.2, span * (lv === 3 ? 0.7 : 0.64));
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(signW, 1.02), signMat);
  signFront.position.set(0, crestY, 0.25);
  const signBack = new THREE.Mesh(new THREE.PlaneGeometry(signW, 1.02), signMat);
  signBack.position.set(0, crestY, -0.25);
  signBack.rotation.y = Math.PI;
  g.add(signFront, signBack);

  return g;
}

export function buildTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.32, 2.4, 7),
    new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.94 })
  );
  trunk.position.y = 1.2;
  trunk.castShadow = true;
  g.add(trunk);

  const foliageColors = [0x3d6e3a, 0x4f8240, 0x5c8f46];
  [
    [0, 3.1, 0, 1.35],
    [-0.7, 2.8, 0.3, 0.9],
    [0.68, 2.75, -0.35, 0.95],
  ].forEach(([fx, fy, fz, r], i) => {
    const leaf = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      new THREE.MeshStandardMaterial({ color: foliageColors[i % foliageColors.length], roughness: 0.88 })
    );
    leaf.position.set(fx, fy, fz);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    g.add(leaf);
  });

  g.scale.setScalar(scale);
  return g;
}

export function buildStreetLamp(level = 1): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
} {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const g = new THREE.Group();
  const poleH = lv === 3 ? 5.8 : lv === 2 ? 5.0 : 4.4;
  const poleMat = new THREE.MeshStandardMaterial({
    color: lv === 3 ? 0x1f2937 : 0x3b424c,
    roughness: 0.4,
    metalness: 0.7,
  });
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(lv === 3 ? 0.09 : 0.08, lv === 3 ? 0.16 : 0.12, poleH, 8),
    poleMat
  );
  pole.position.y = poleH / 2;
  pole.castShadow = true;
  g.add(pole);

  if (lv >= 2) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.55, 8), poleMat);
    collar.position.y = 0.275;
    g.add(collar);
  }

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: lv >= 2 ? 0xffd166 : 0xf5b700,
    emissiveIntensity: lv === 3 ? 0.35 : 0.15,
    roughness: 0.2,
  });

  if (lv === 3) {
    // Double-arm Boulevard PJU pole
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.1), poleMat);
    arm.position.set(0, poleH - 0.1, 0);
    g.add(arm);
    [-1.08, 1.08].forEach((bx) => {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.26), poleMat);
      cap.position.set(bx, poleH - 0.04, 0);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bulbMat);
      bulb.position.set(bx, poleH - 0.2, 0);
      g.add(cap, bulb);
    });
  } else {
    const armLen = lv === 2 ? 1.2 : 0.95;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.08, 0.08), poleMat);
    arm.position.set(armLen / 2, poleH - 0.05, 0);
    g.add(arm);
    if (lv === 2) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.24), poleMat);
      head.position.set(armLen - 0.1, poleH - 0.01, 0);
      g.add(head);
    }
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(lv === 2 ? 0.24 : 0.22, 8, 8), bulbMat);
    bulb.position.set(armLen - 0.12, poleH - 0.22, 0);
    g.add(bulb);
  }

  return { group: g, bulbMat };
}

export function buildMotorMatic(color: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 1.55), bodyMat);
  body.position.set(0, 0.55, 0);
  body.castShadow = true;
  g.add(body);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.75), darkMat);
  seat.position.set(0, 0.88, -0.2);
  g.add(seat);

  const front = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.32), bodyMat);
  front.position.set(0, 0.92, 0.65);
  front.rotation.x = -0.15;
  g.add(front);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.07), darkMat);
  bar.position.set(0, 1.24, 0.58);
  g.add(bar);

  [0.62, -0.58].forEach((wz) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12), darkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.26, wz);
    wheel.castShadow = true;
    g.add(wheel);
  });

  return g;
}

export function buildGotSpot(): { group: THREE.Group; trashGroup: THREE.Group } {
  const g = new THREE.Group();
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x8e9299, roughness: 0.92 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3b6e68, roughness: 0.3, metalness: 0.2 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 1.2), curbMat);
  base.position.y = 0.04;
  base.receiveShadow = true;
  g.add(base);

  const water = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.09, 0.75), waterMat);
  water.position.y = 0.06;
  g.add(water);

  const trashGroup = new THREE.Group();
  const trashColors = [0xd94e4e, 0xe8d5b7, 0x3b82f6, 0x6b8e23];
  for (let i = 0; i < 6; i++) {
    const piece = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22 + (i % 2) * 0.06, 0),
      new THREE.MeshStandardMaterial({ color: trashColors[i % trashColors.length], roughness: 0.85 })
    );
    piece.position.set(-1.1 + i * 0.44, 0.22, ((i % 2) - 0.5) * 0.28);
    piece.castShadow = true;
    trashGroup.add(piece);
  }
  g.add(trashGroup);

  return { group: g, trashGroup };
}

export function buildJemuran(): { group: THREE.Group; clothesGroup: THREE.Group } {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.7 });
  [-1.2, 1.2].forEach((px) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), poleMat);
    p.position.set(px, 0.8, 0);
    g.add(p);
  });
  const line = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.03, 0.03), poleMat);
  line.position.set(0, 1.5, 0);
  g.add(line);

  const clothesGroup = new THREE.Group();
  [0xc85570, 0xf2b705, 0x3b82f6].forEach((col, i) => {
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.62, 0.06),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
    );
    cloth.position.set(-0.75 + i * 0.75, 1.18, 0);
    cloth.castShadow = true;
    clothesGroup.add(cloth);
  });
  g.add(clothesGroup);
  return { group: g, clothesGroup };
}

export function buildCat(): THREE.Group {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0xe68a2e, roughness: 0.88 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.52), fur);
  body.position.y = 0.24;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), fur);
  head.position.set(0, 0.36, 0.28);
  g.add(head);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), fur);
  tail.position.set(0, 0.42, -0.26);
  tail.rotation.x = -0.35;
  g.add(tail);
  return g;
}

export function buildRuko(
  width: number,
  depth: number,
  height: number,
  textures: ProceduralTextures
): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(4.5, width);
  const d = Math.max(4.0, depth);
  const h = Math.max(4.8, height + 1.2);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, map: textures.plaster, roughness: 0.78 })
  );
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Parapet fascia roof trim
  const roofTrim = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
  );
  roofTrim.position.y = h + 0.1;
  roofTrim.castShadow = true;
  g.add(roofTrim);

  // Front rolling door + canopy
  const shutter = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w * 0.65, 3.8), 2.3, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.45 })
  );
  shutter.position.set(0, 1.15, d / 2 + 0.05);
  g.add(shutter);

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w * 0.9, 5.2), 0.16, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 })
  );
  canopy.position.set(0, 2.55, d / 2 + 0.55);
  canopy.rotation.x = 0.12;
  g.add(canopy);

  return g;
}

const SAFE_BILLBOARD_URL_RE = /^\/api\/uploads\/billboard\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/;

function createMinimarketSignTexture(rawLabel: string): THREE.CanvasTexture {
  const label = (rawLabel.trim() || 'INDOMARET').toUpperCase().slice(0, 20);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Iconic three-stripe minimarket fascia: Red, Blue, Yellow
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, canvas.width, 64);
  ctx.fillStyle = '#0b5cab';
  ctx.fillRect(0, 64, canvas.width, 136);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 200, canvas.width, 56);

  // Subtle crisp white divider hairlines between bands
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 62, canvas.width, 5);
  ctx.fillRect(0, 198, canvas.width, 5);

  // Brand name centered cleanly inside the blue fascia band
  ctx.font = '900 92px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#072c54';
  ctx.fillText(label, canvas.width / 2 + 3, 136);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, canvas.width / 2, 132);

  // Subtle yellow accent tagline strip
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#1e293b';
  ctx.fillText('MINIMARKET · BUKA SETIAP HARI', canvas.width / 2, 229);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMinimarket(
  width: number,
  depth: number,
  height: number,
  label: string,
  textures: ProceduralTextures,
  maxAnisotropy = 4
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[] } {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];

  const w = Math.max(7.2, width);
  const d = Math.max(6.0, depth);
  const h = Math.max(4.4, Math.min(6.4, height));

  // Front concrete sidewalk apron & mini parking bay
  const apronD = 2.6;
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.2, 0.08, d + apronD),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 })
  );
  apron.position.set(0, 0.04, apronD / 2 - 0.15);
  apron.receiveShadow = true;
  g.add(apron);

  // Painted parking bay stripes in front of store
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
  for (let i = -1; i <= 1; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 1.5), stripeMat);
    s.position.set(i * (w * 0.34), 0.09, d / 2 + 1.4);
    g.add(s);
  }

  // Yellow-black concrete parking curb wheel stops / bollards
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const bollardCap = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  for (const bx of [-w * 0.38, w * 0.38]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.68, 12), bollardMat);
    b.position.set(bx, 0.38, d / 2 + 0.65);
    b.castShadow = true;
    g.add(b);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), bollardCap);
    cap.position.set(bx, 0.72, d / 2 + 0.65);
    g.add(cap);
  }

  // Main ceramic-white building shell
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f8,
    map: textures.plaster,
    roughness: 0.72,
  });
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  mainBody.position.set(0, h / 2, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  // Lower blue plinth ceramic accent wrapped along building base
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x0b5cab, roughness: 0.52 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.55, d + 0.08), plinthMat);
  plinth.position.set(0, 0.275, 0);
  g.add(plinth);

  // Side accent stripes matching minimarket identity
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0b5cab, roughness: 0.45 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.3, 0.22, d + 0.3),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
  );
  roofCap.position.set(0, h + 0.11, 0);
  roofCap.castShadow = true;
  g.add(roofCap);

  // Front overhang fascia canopy (3-stripe wrap: Red / Blue / Yellow)
  const fasciaW = w + 0.7;
  const fasciaH = 1.25;
  const canopyDepth = 1.45;
  const fasciaY = Math.max(3.1, h - 0.6);
  const fasciaZ = d / 2 + canopyDepth / 2;

  const fasciaBacking = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW, fasciaH, canopyDepth),
    blueMat
  );
  fasciaBacking.position.set(0, fasciaY, fasciaZ);
  fasciaBacking.castShadow = true;
  g.add(fasciaBacking);

  // Top red band & bottom yellow band along canopy sides
  const topRed = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW + 0.04, fasciaH * 0.25, canopyDepth + 0.04),
    redMat
  );
  topRed.position.set(0, fasciaY + fasciaH * 0.375, fasciaZ);
  g.add(topRed);

  const botYellow = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW + 0.04, fasciaH * 0.22, canopyDepth + 0.04),
    yellowMat
  );
  botYellow.position.set(0, fasciaY - fasciaH * 0.39, fasciaZ);
  g.add(botYellow);

  // High-contrast illuminated front signboard face
  const signTex = createMinimarketSignTexture(label);
  signTex.anisotropy = maxAnisotropy;
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: signTex,
    emissiveIntensity: 0.28,
    roughness: 0.32,
  });
  lampBulbs.push(signMat);

  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(fasciaW + 0.02, fasciaH + 0.02),
    signMat
  );
  signFace.position.set(0, fasciaY, fasciaZ + canopyDepth / 2 + 0.03);
  g.add(signFace);

  // Warm soffit downlights under the canopy overhang
  const soffitLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  lampBulbs.push(soffitLightMat);
  for (const lx of [-w * 0.32, 0, w * 0.32]) {
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.25), soffitLightMat);
    bulb.position.set(lx, fasciaY - fasciaH / 2 - 0.03, d / 2 + 0.65);
    g.add(bulb);
  }

  // Interior warm lit backdrop visible behind front glass storefront
  const glassW = w * 0.82;
  const glassH = Math.min(2.65, fasciaY - fasciaH / 2 - 0.12);
  const interiorBack = new THREE.Mesh(
    new THREE.PlaneGeometry(glassW - 0.15, glassH - 0.15),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.32,
      roughness: 0.85,
    })
  );
  interiorBack.position.set(0, glassH / 2 + 0.08, d / 2 + 0.02);
  g.add(interiorBack);

  // Miniature interior product shelves silhouette (colorful snacks/drinks blocks)
  const shelfColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b];
  for (let i = 0; i < 4; i++) {
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(glassW * 0.16, glassH * 0.52, 0.08),
      new THREE.MeshStandardMaterial({ color: shelfColors[i], roughness: 0.6 })
    );
    shelf.position.set(-glassW * 0.34 + i * (glassW * 0.22), glassH * 0.34, d / 2 + 0.06);
    g.add(shelf);
  }

  // Semi-transparent storefront glass pane
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(glassW, glassH),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.38,
      roughness: 0.08,
      metalness: 0.35,
      depthWrite: false,
    })
  );
  glassPane.position.set(0, glassH / 2 + 0.08, d / 2 + 0.11);
  g.add(glassPane);

  // Aluminum storefront frame mullions & central double sliding door handles
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.72,
    roughness: 0.28,
  });
  for (const mx of [-glassW / 2, -0.92, 0, 0.92, glassW / 2]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, glassH + 0.1, 0.12), mullionMat);
    m.position.set(mx, glassH / 2 + 0.08, d / 2 + 0.1);
    g.add(m);
  }
  const topMullion = new THREE.Mesh(new THREE.BoxGeometry(glassW + 0.1, 0.1, 0.12), mullionMat);
  topMullion.position.set(0, glassH + 0.1, d / 2 + 0.1);
  g.add(topMullion);
  for (const hx of [-0.14, 0.14]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.08), mullionMat);
    handle.position.set(hx, 1.15, d / 2 + 0.18);
    g.add(handle);
  }

  // Two side-wall AC condenser units + rooftop exhaust unit
  const acMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62 });
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  for (const az of [-d * 0.22, d * 0.16]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, 0.92), acMat);
    ac.position.set(w / 2 + 0.22, 2.5, az);
    ac.castShadow = true;
    g.add(ac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), fanMat);
    fan.rotation.z = Math.PI / 2;
    fan.position.set(w / 2 + 0.45, 2.5, az + 0.14);
    g.add(fan);
  }

  // Dual outdoor trash bins (green organic / blue non-organic)
  const binGreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.72, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 })
  );
  binGreen.position.set(-w * 0.44, 0.4, d / 2 + 0.35);
  binGreen.castShadow = true;
  g.add(binGreen);

  const binBlue = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.72, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 })
  );
  binBlue.position.set(-w * 0.44 + 0.52, 0.4, d / 2 + 0.35);
  binBlue.castShadow = true;
  g.add(binBlue);

  return { group: g, lampBulbs };
}

function createBillboardPlaceholderTexture(rawLabel: string): THREE.CanvasTexture {
  const title = (rawLabel.trim() || 'PASANG IKLAN').toUpperCase().slice(0, 26);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Amber inner border frame
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

  // Title text
  ctx.font = '900 76px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fcd34d';
  ctx.fillText(title, canvas.width / 2, 220);

  // Hint subtitle
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText('Ketuk billboard di peta untuk upload gambar', canvas.width / 2, 315);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildBillboard(
  width: number,
  height: number,
  label: string,
  imageUrl?: string,
  maxAnisotropy = 4
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[] } {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];

  const panelW = Math.max(4.8, Math.min(14, width));
  const panelH = Math.max(2.6, Math.min(6.4, panelW * 0.5));
  const poleH = Math.max(3.6, Math.min(9.5, height));
  const panelCenterY = poleH + panelH / 2;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.72,
    roughness: 0.36,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.55,
    roughness: 0.42,
  });

  // Grounded concrete footing pedestal
  const footing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 1.4), concreteMat);
  footing.position.set(0, 0.275, 0);
  footing.castShadow = true;
  footing.receiveShadow = true;
  g.add(footing);

  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.14, 16), frameMat);
  flange.position.set(0, 0.6, 0);
  g.add(flange);

  // Main galvanized steel monopole column
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.36, poleH + 0.15, 16),
    steelMat
  );
  pole.position.set(0, (poleH + 0.15) / 2 + 0.4, 0);
  pole.castShadow = true;
  g.add(pole);

  // Side ladder rungs along upper monopole for realism
  for (let i = 0; i < 6; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.04), steelMat);
    rung.position.set(0, 1.5 + i * 0.45, -0.36);
    g.add(rung);
  }

  // Horizontal steel support crossbeam & V-brace
  const beam = new THREE.Mesh(new THREE.BoxGeometry(panelW * 0.82, 0.24, 0.45), steelMat);
  beam.position.set(0, poleH + 0.05, 0);
  g.add(beam);

  // Main metallic cabinet frame
  const cabDepth = 0.52;
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(panelW + 0.32, panelH + 0.32, cabDepth),
    frameMat
  );
  cabinet.position.set(0, panelCenterY, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  g.add(cabinet);

  // Double-sided display face material (swaps cleanly when user image loads!)
  const placeholderTex = createBillboardPlaceholderTexture(label);
  placeholderTex.anisotropy = maxAnisotropy;
  const screenMat = new THREE.MeshStandardMaterial({
    map: placeholderTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: placeholderTex,
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  lampBulbs.push(screenMat);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), screenMat);
  frontFace.position.set(0, panelCenterY, cabDepth / 2 + 0.02);
  g.add(frontFace);

  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), screenMat);
  backFace.position.set(0, panelCenterY, -cabDepth / 2 - 0.02);
  backFace.rotation.y = Math.PI;
  g.add(backFace);

  // Overhead spotlight arms + glowing LED fixtures (front & back)
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3c4,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  lampBulbs.push(bulbMat);
  const lampCount = panelW >= 7.5 ? 3 : 2;
  for (let i = 0; i < lampCount; i++) {
    const t = (i / (lampCount - 1)) * 2 - 1;
    const lx = t * (panelW * 0.35);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.85), steelMat);
      arm.position.set(lx, panelCenterY + panelH / 2 + 0.22, side * (cabDepth / 2 + 0.4));
      g.add(arm);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.22), frameMat);
      hood.position.set(lx, panelCenterY + panelH / 2 + 0.18, side * (cabDepth / 2 + 0.78));
      g.add(hood);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.14), bulbMat);
      bulb.position.set(lx, panelCenterY + panelH / 2 + 0.13, side * (cabDepth / 2 + 0.78));
      g.add(bulb);
    }
  }

  // Safely load user-uploaded billboard image onto an aspect-preserving cover-fit canvas texture
  if (imageUrl && SAFE_BILLBOARD_URL_RE.test(imageUrl)) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 512;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      // Dark slate base behind image
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, c.width, c.height);

      // Cover-fit crop so any aspect ratio looks crisp & never distorted
      const targetRatio = c.width / c.height;
      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgRatio > targetRatio) {
        sw = img.naturalHeight * targetRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / targetRatio;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);

      const loadedTex = new THREE.CanvasTexture(c);
      loadedTex.colorSpace = THREE.SRGBColorSpace;
      loadedTex.anisotropy = maxAnisotropy;
      const prevMap = screenMat.map;
      screenMat.map = loadedTex;
      screenMat.emissiveMap = loadedTex;
      screenMat.needsUpdate = true;
      prevMap?.dispose();
    };
    img.src = imageUrl;
  }

  return { group: g, lampBulbs };
}

export function buildBuildingLabelSprite(text: string, accentHex = '#f2b705'): THREE.Sprite {
  const clean = text.trim().slice(0, 28) || 'Bangunan';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  // Rounded dark pill background
  const r = 24;
  ctx.fillStyle = 'rgba(18, 22, 28, 0.92)';
  ctx.beginPath();
  ctx.moveTo(r + 12, 16);
  ctx.lineTo(canvas.width - r - 12, 16);
  ctx.quadraticCurveTo(canvas.width - 12, 16, canvas.width - 12, r + 16);
  ctx.lineTo(canvas.width - 12, canvas.height - r - 16);
  ctx.quadraticCurveTo(canvas.width - 12, canvas.height - 16, canvas.width - r - 12, canvas.height - 16);
  ctx.lineTo(r + 12, canvas.height - 16);
  ctx.quadraticCurveTo(12, canvas.height - 16, 12, canvas.height - r - 16);
  ctx.lineTo(12, r + 16);
  ctx.quadraticCurveTo(12, 16, r + 12, 16);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.4, 1.18, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export function buildRoadLabelSprite(text: string, isCustom = false): THREE.Sprite {
  const clean = text.trim().slice(0, 26);
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 88;
  const ctx = canvas.getContext('2d')!;

  const r = 18;
  ctx.fillStyle = isCustom ? 'rgba(12, 42, 62, 0.9)' : 'rgba(28, 34, 42, 0.82)';
  ctx.beginPath();
  ctx.moveTo(r + 8, 12);
  ctx.lineTo(canvas.width - r - 8, 12);
  ctx.quadraticCurveTo(canvas.width - 8, 12, canvas.width - 8, r + 12);
  ctx.lineTo(canvas.width - 8, canvas.height - r - 12);
  ctx.quadraticCurveTo(canvas.width - 8, canvas.height - 12, canvas.width - r - 8, canvas.height - 12);
  ctx.lineTo(r + 8, canvas.height - 12);
  ctx.quadraticCurveTo(8, canvas.height - 12, 8, canvas.height - r - 12);
  ctx.lineTo(8, r + 12);
  ctx.quadraticCurveTo(8, 12, r + 8, 12);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = isCustom ? '#38bdf8' : 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = isCustom ? 5 : 3;
  ctx.stroke();

  ctx.fillStyle = isCustom ? '#e0f2fe' : '#f1f5f9';
  ctx.font = 'bold 32px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.6, 0.9, 1);
  sprite.renderOrder = 6;
  return sprite;
}

export function buildBalaiRt(
  label: string,
  textures: ProceduralTextures
): { group: THREE.Group; lampBulb: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();

  // Elevated tiled floor plinth
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: 0.85 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.36, 7.2), baseMat);
  base.position.y = 0.18;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // Front entrance step
  const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.7), baseMat);
  step.position.set(0, 0.09, 3.85);
  step.receiveShadow = true;
  g.add(step);

  // Back & side walls (open inviting front porch)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead5,
    map: textures.plaster,
    roughness: 0.86,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.1, 0.32), wallMat);
  backWall.position.set(0, 1.9, -3.25);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  const sideGeo = new THREE.BoxGeometry(0.32, 3.1, 3.6);
  [-3.95, 3.95].forEach((sx) => {
    const sw = new THREE.Mesh(sideGeo, wallMat);
    sw.position.set(sx, 1.9, -1.6);
    sw.castShadow = true;
    sw.receiveShadow = true;
    g.add(sw);
  });

  // Wooden accent dado wainscot on back wall
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x5d3a1a, roughness: 0.72 });
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(8.24, 0.9, 0.36), woodDark);
  wainscot.position.set(0, 0.8, -3.24);
  g.add(wainscot);

  // 4 carved Javanese porch pillars
  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.17, 3.15, 10);
  [
    [-3.7, 3.1],
    [-1.4, 3.1],
    [1.4, 3.1],
    [3.7, 3.1],
    [-3.7, 0.4],
    [3.7, 0.4],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(pillarGeo, woodDark);
    pillar.position.set(px, 1.92, pz);
    pillar.castShadow = true;
    g.add(pillar);
  });

  // Two-tier Limasan / Joglo terracotta roof
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x9e3f2d,
    map: textures.roof,
    roughness: 0.78,
  });
  const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 1.7, 4), roofMat);
  lowerRoof.rotation.y = Math.PI / 4;
  lowerRoof.scale.set(1.12, 1, 0.94);
  lowerRoof.position.y = 4.25;
  lowerRoof.castShadow = true;
  lowerRoof.receiveShadow = true;
  g.add(lowerRoof);

  const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.45, 4), roofMat);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.scale.set(1.18, 1, 0.9);
  upperRoof.position.y = 5.35;
  upperRoof.castShadow = true;
  g.add(upperRoof);

  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(8.9, 0.18, 7.3),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.25 })
  );
  trim.position.y = 3.48;
  g.add(trim);

  // Karambol Table (left side of porch)
  const kLegGeo = new THREE.BoxGeometry(0.1, 0.65, 0.1);
  const kCenter = { x: -2.0, z: 0.85 };
  [
    [-0.55, -0.55],
    [0.55, -0.55],
    [-0.55, 0.55],
    [0.55, 0.55],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(kLegGeo, woodDark);
    leg.position.set(kCenter.x + lx, 0.68, kCenter.z + lz);
    g.add(leg);
  });
  const kFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.42), woodDark);
  kFrame.position.set(kCenter.x, 1.03, kCenter.z);
  kFrame.castShadow = true;
  g.add(kFrame);
  const kFelt = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.04, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.85 })
  );
  kFelt.position.set(kCenter.x, 1.1, kCenter.z);
  g.add(kFelt);

  // Chess Table (right side of porch)
  const cCenter = { x: 2.0, z: 0.85 };
  [
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.45, 0.45],
    [0.45, 0.45],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(kLegGeo, woodDark);
    leg.position.set(cCenter.x + lx, 0.68, cCenter.z + lz);
    g.add(leg);
  });
  const cTable = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.1, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.65 })
  );
  cTable.position.set(cCenter.x, 1.02, cCenter.z);
  cTable.castShadow = true;
  g.add(cTable);
  const cBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.04, 0.76),
    new THREE.MeshStandardMaterial({ color: 0xf1e6d2, roughness: 0.75 })
  );
  cBoard.position.set(cCenter.x, 1.09, cCenter.z);
  g.add(cBoard);

  // Wooden signboard above front porch
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const ctx = signCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3b2410';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 46px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((label || 'BALAI RT').toUpperCase().slice(0, 18), 256, 52);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('KARAMBOL · CATUR', 256, 94);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.85, 0.14),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })
  );
  signMesh.position.set(0, 3.2, 3.35);
  g.add(signMesh);

  // Hanging lantern bulb
  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffc857,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), lampBulb);
  lantern.position.set(0, 3.0, 0.85);
  g.add(lantern);

  return { group: g, lampBulb };
}

export function buildTroublemakerRig(
  kind: 'maling' | 'preman',
  textures: ProceduralTextures
): { rig: CharacterRig; marker: THREE.Sprite } {
  const isMaling = kind === 'maling';
  const rig = buildCharacterRig(
    {
      skin: isMaling ? 0xbd8a66 : 0xb87f5a,
      shirt: isMaling ? 0x181c22 : 0x7f1d1d,
      lower: isMaling ? 0x262b33 : 0x1f2937,
      accent: isMaling ? 0x4b5563 : 0xf59e0b,
      hair: 0x111111,
      footwear: 0x111317,
      scale: isMaling ? 0.98 : 1.09,
      hasBackpack: isMaling,
      moveSpeed: isMaling ? 4.4 : 3.2,
      sprintMultiplier: 1.2,
    },
    textures,
    false
  );

  if (isMaling) {
    // Dark beanie/mask + loot sack on back
    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.165, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.9 })
    );
    mask.position.set(0, 0.04, 0.01);
    rig.headGroup?.add(mask);

    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x92744a, roughness: 0.95 })
    );
    sack.scale.set(0.95, 1.25, 0.82);
    sack.position.set(0, 0.18, -0.27);
    rig.bodyPivot.add(sack);
  } else {
    // Preman red headband
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.168, 0.028, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.65 })
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.09, 0);
    rig.headGroup?.add(band);
  }

  const marker = buildBuildingLabelSprite(
    isMaling ? 'MALING' : 'PREMAN',
    isMaling ? '#ef4444' : '#f97316'
  );
  marker.scale.set(3.1, 0.68, 1);
  marker.position.set(0, 2.52, 0);
  rig.root.add(marker);

  return { rig, marker };
}

export function buildVehicleMesh(
  kind: 'mobil' | 'motor',
  colorHex: number
): { group: THREE.Group; headlightMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe49e,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.4, roughness: 0.4 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.2 });

  if (kind === 'mobil') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.66, 3.65), bodyMat);
    body.position.set(0, 0.62, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.62, 1.95), bodyMat);
    cabin.position.set(0, 1.22, -0.18);
    cabin.castShadow = true;
    g.add(cabin);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.42, 1.72),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.15,
        metalness: 0.55,
      })
    );
    glass.position.set(0, 1.22, -0.16);
    g.add(glass);

    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });
    const fb = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 0.18), bumperMat);
    fb.position.set(0, 0.36, 1.82);
    g.add(fb);
    const rb = fb.clone();
    rb.position.z = -1.82;
    g.add(rb);

    const hlGeo = new THREE.BoxGeometry(0.32, 0.16, 0.08);
    for (const sx of [-0.56, 0.56]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(sx, 0.68, 1.84);
      g.add(hl);
      const tl = new THREE.Mesh(hlGeo, taillightMat);
      tl.position.set(sx, 0.7, -1.84);
      g.add(tl);
    }

    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10);
    rGeo.rotateZ(Math.PI / 2);
    const wheelOffsets: Array<[number, number]> = [
      [-0.84, 1.12],
      [0.84, 1.12],
      [-0.84, -1.12],
      [0.84, -1.12],
    ];
    for (const [wx, wz] of wheelOffsets) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(wx, 0.32, wz);
      w.castShadow = true;
      g.add(w);
      const r = new THREE.Mesh(rGeo, rimMat);
      r.position.set(wx, 0.32, wz);
      g.add(r);
    }
  } else {
    const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12);
    wGeo.rotateZ(Math.PI / 2);
    for (const wz of [0.68, -0.68]) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(0, 0.28, wz);
      w.castShadow = true;
      g.add(w);
    }

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 1.38), bodyMat);
    frame.position.set(0, 0.56, 0);
    frame.castShadow = true;
    g.add(frame);

    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.36), bodyMat);
    fairing.position.set(0, 0.84, 0.48);
    fairing.rotation.x = -0.18;
    g.add(fairing);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.08), rimMat);
    bar.position.set(0, 1.12, 0.44);
    g.add(bar);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.06), headlightMat);
    hl.position.set(0, 0.94, 0.68);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), taillightMat);
    tl.position.set(0, 0.68, -0.71);
    g.add(tl);

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.56, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
    );
    torso.position.set(0, 1.06, -0.08);
    torso.rotation.x = 0.16;
    torso.castShadow = true;
    g.add(torso);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35 })
    );
    helmet.position.set(0, 1.52, -0.02);
    helmet.castShadow = true;
    g.add(helmet);
  }

  return { group: g, headlightMat };
}

export function buildDamageMarkerSprite(label: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 56, 16);
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase().slice(0, 14), 128, 37);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.9, 1);
  sprite.renderOrder = 20;
  return sprite;
}


