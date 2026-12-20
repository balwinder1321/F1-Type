import * as THREE from 'three';

export function createCarbonFiberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14161A';
  ctx.fillRect(0, 0, 64, 64);

  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const even = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = even ? '#1F232A' : '#0E1014';
      ctx.fillRect(x, y, 7, 7);
      ctx.fillStyle = even ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.35)';
      ctx.fillRect(x + 1, y + 1, 5, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAsphaltTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  cctx.fillStyle = '#1C1F24';
  cctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#B8B8B8';
  rctx.fillRect(0, 0, size, size);

  // Mineral asphalt aggregate speckles
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 22000; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = 22 + Math.floor(rand() * 34);
    cctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    cctx.fillRect(x, y, 2, 2);

    const rv = 145 + Math.floor(rand() * 90);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Darker rubberized racing groove down center
  const groove = cctx.createLinearGradient(0, 0, size, 0);
  groove.addColorStop(0, 'rgba(0,0,0,0)');
  groove.addColorStop(0.28, 'rgba(8,10,12,0.32)');
  groove.addColorStop(0.5, 'rgba(6,8,10,0.45)');
  groove.addColorStop(0.72, 'rgba(8,10,12,0.32)');
  groove.addColorStop(1, 'rgba(0,0,0,0)');
  cctx.fillStyle = groove;
  cctx.fillRect(0, 0, size, size);

  // Subtle white track edge lines
  cctx.fillStyle = '#E5E7EB';
  cctx.fillRect(14, 0, 8, size);
  cctx.fillRect(size - 22, 0, 8, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 165);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 165);
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap };
}

export function createLightningDecalTexture(
  primaryBg: string,
  boltColor: string,
  flipX = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryBg;
  ctx.fillRect(0, 0, 512, 256);

  ctx.save();
  if (flipX) {
    ctx.translate(512, 0);
    ctx.scale(-1, 1);
  }

  // Sleek aerodynamic highlight curve matching reference silhouette
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, 178);
  ctx.quadraticCurveTo(240, 110, 460, 148);
  ctx.stroke();

  // Sharp green lightning symbol on the sidepod
  ctx.shadowColor = boltColor;
  ctx.shadowBlur = 12;
  ctx.fillStyle = boltColor;
  ctx.beginPath();
  ctx.moveTo(276, 46);
  ctx.lineTo(205, 134);
  ctx.lineTo(254, 134);
  ctx.lineTo(216, 214);
  ctx.lineTo(316, 110);
  ctx.lineTo(264, 110);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createCheckeredFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const cols = 8;
  const rows = 5;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#111318';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTyreTreadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#15171C';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4000; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle racing slick wear band
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(48, 0, 160, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
