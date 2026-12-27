import * as THREE from 'three';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextures {
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  roof: THREE.CanvasTexture;
  sarung: THREE.CanvasTexture;
  daster: THREE.CanvasTexture;
  plaster: THREE.CanvasTexture;
  signPoskamling: THREE.CanvasTexture;
  signWarung: THREE.CanvasTexture;
  signPortal: THREE.CanvasTexture;
  signMusala: THREE.CanvasTexture;
  dispose: () => void;
}

function makeSignTexture(
  bg: string,
  border: string,
  line1: string,
  line2: string,
  textColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.fillStyle = textColor;
  ctx.font = 'bold 46px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, c.width / 2, 62);
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.globalAlpha = 0.88;
  ctx.fillText(line2, c.width / 2, 114);
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // Grass / kampung ground
  const grassC = document.createElement('canvas');
  grassC.width = 256;
  grassC.height = 256;
  const gCtx = grassC.getContext('2d')!;
  gCtx.fillStyle = '#5c7c44';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 2 + Math.random() * 5;
    gCtx.fillStyle = Math.random() > 0.5 ? '#698b4d' : '#4e6b38';
    gCtx.fillRect(x, y, s, s);
  }
  const grass = finalizeTexture(grassC, 22, 22, maxAnisotropy);

  // Clean neutral gray road surface (walkable streets & alleys)
  const roadC = document.createElement('canvas');
  roadC.width = 256;
  roadC.height = 256;
  const rCtx = roadC.getContext('2d')!;
  rCtx.fillStyle = '#9aa1aa';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const v = 144 + Math.floor(Math.random() * 24);
    rCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphalt = finalizeTexture(roadC, 10, 10, maxAnisotropy);

  // Genteng roof tiles
  const roofC = document.createElement('canvas');
  roofC.width = 256;
  roofC.height = 256;
  const rfCtx = roofC.getContext('2d')!;
  rfCtx.fillStyle = '#9c4c38';
  rfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      rfCtx.fillStyle = (x + y) % 64 === 0 ? '#a85641' : '#8e4330';
      rfCtx.fillRect(x + 2, y + 2, 28, 28);
      rfCtx.fillStyle = 'rgba(0,0,0,0.22)';
      rfCtx.fillRect(x, y + 29, 32, 3);
    }
  }
  const roof = finalizeTexture(roofC, 2, 2, maxAnisotropy);

  // Sarung plaid motif for Bapak
  const sarC = document.createElement('canvas');
  sarC.width = 128;
  sarC.height = 128;
  const sCtx = sarC.getContext('2d')!;
  sCtx.fillStyle = '#1b4b4c';
  sCtx.fillRect(0, 0, 128, 128);
  sCtx.fillStyle = '#256969';
  for (let i = 0; i < 128; i += 32) {
    sCtx.fillRect(i, 0, 14, 128);
    sCtx.fillRect(0, i, 128, 14);
  }
  sCtx.fillStyle = '#d9b44a';
  for (let i = 0; i < 128; i += 32) {
    sCtx.fillRect(i + 6, 0, 2, 128);
    sCtx.fillRect(0, i + 6, 128, 2);
  }
  sCtx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 16; i < 128; i += 32) {
    sCtx.fillRect(i, 0, 2, 128);
    sCtx.fillRect(0, i, 128, 2);
  }
  const sarung = finalizeTexture(sarC, 2, 1, maxAnisotropy);

  // Daster floral motif for Ibu
  const dasC = document.createElement('canvas');
  dasC.width = 128;
  dasC.height = 128;
  const dCtx = dasC.getContext('2d')!;
  dCtx.fillStyle = '#c85570';
  dCtx.fillRect(0, 0, 128, 128);
  const flowerSpots = [
    [20, 22],
    [68, 18],
    [104, 48],
    [40, 64],
    [82, 86],
    [18, 104],
    [108, 112],
  ];
  for (const [fx, fy] of flowerSpots) {
    dCtx.fillStyle = '#fde68a';
    for (let a = 0; a < 5; a++) {
      const ang = (a / 5) * Math.PI * 2;
      dCtx.beginPath();
      dCtx.arc(fx + Math.cos(ang) * 7, fy + Math.sin(ang) * 7, 4.2, 0, Math.PI * 2);
      dCtx.fill();
    }
    dCtx.fillStyle = '#b45309';
    dCtx.beginPath();
    dCtx.arc(fx, fy, 3.5, 0, Math.PI * 2);
    dCtx.fill();
  }
  const daster = finalizeTexture(dasC, 2, 1, maxAnisotropy);

  // Wall plaster
  const plC = document.createElement('canvas');
  plC.width = 128;
  plC.height = 128;
  const pCtx = plC.getContext('2d')!;
  pCtx.fillStyle = '#f2ede4';
  pCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    pCtx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)';
    pCtx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
  }
  const plaster = finalizeTexture(plC, 1, 1, maxAnisotropy);

  const signPoskamling = makeSignTexture(
    '#1f3a2e',
    '#f2b705',
    'POSKAMLING RT 01',
    'Dinoyo RW 05 · Ronda Malam',
    '#fef3c7',
    maxAnisotropy
  );
  const signWarung = makeSignTexture(
    '#9b2c2c',
    '#fef08a',
    'WARUNG MBA SRI',
    'Kopi · Gorengan · Gas LPG 3kg',
    '#ffffff',
    maxAnisotropy
  );
  const signPortal = makeSignTexture(
    '#1d242e',
    '#f2b705',
    'DINOYO RT 1 / RW 5',
    'Kec. Lowokwaru · Kota Malang',
    '#f4f6f8',
    maxAnisotropy
  );
  const signMusala = makeSignTexture(
    '#14532d',
    '#dcfce7',
    'MUSALA AL-IKHLAS',
    'RT 01 / RW 05 Dinoyo',
    '#ffffff',
    maxAnisotropy
  );

  return {
    grass,
    asphalt,
    roof,
    sarung,
    daster,
    plaster,
    signPoskamling,
    signWarung,
    signPortal,
    signMusala,
    dispose() {
      grass.dispose();
      asphalt.dispose();
      roof.dispose();
      sarung.dispose();
      daster.dispose();
      plaster.dispose();
      signPoskamling.dispose();
      signWarung.dispose();
      signPortal.dispose();
      signMusala.dispose();
    },
  };
}
