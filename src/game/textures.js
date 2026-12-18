import * as THREE from 'three';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(source, renderer, { srgb = true, repeat = null, clamp = false } = {}) {
  const tex = new THREE.CanvasTexture(source);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  if (clamp) {
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

function heightToNormal(source, strength = 2.2) {
  const w = source.width;
  const h = source.height;
  const src = source.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const lum = (x, y) => {
    const xx = Math.max(0, Math.min(w - 1, x));
    const yy = Math.max(0, Math.min(h - 1, y));
    return src[(yy * w + xx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (lum(x + 1, y) - lum(x - 1, y)) * strength;
      const dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * w + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function speckle(ctx, size, count, seed, colors, maxAlpha = 0.16) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = r() * size;
    const y = r() * size;
    const s = 0.5 + r() * 2.2;
    ctx.globalAlpha = r() * maxAlpha;
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    ctx.fillRect(x, y, s, s);
  }
  ctx.globalAlpha = 1;
}

function cracks(ctx, size, count, seed, color = 'rgba(0,0,0,0.5)', width = 1.2) {
  const r = rng(seed);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x = r() * size;
    let y = r() * size;
    ctx.lineWidth = width * (0.5 + r());
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 3 + Math.floor(r() * 5);
    for (let j = 0; j < steps; j++) {
      x += (r() - 0.5) * size * 0.09;
      y += (r() - 0.5) * size * 0.09;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

export function createGlowTexture(renderer) {
  const c = canvas(128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.24)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(c, renderer, { clamp: true });
}

export function createSmokeTexture(renderer) {
  const c = canvas(128);
  const ctx = c.getContext('2d');
  const r = rng(77);
  for (let i = 0; i < 16; i++) {
    const x = 34 + r() * 60;
    const y = 34 + r() * 60;
    const rad = 18 + r() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  return toTexture(c, renderer, { clamp: true });
}

export function createStoneTextures(renderer) {
  const size = 512;
  const color = canvas(size);
  const height = canvas(size);
  const rough = canvas(size);
  const c = color.getContext('2d');
  const h = height.getContext('2d');
  const ro = rough.getContext('2d');

  c.fillStyle = '#1b2421';
  c.fillRect(0, 0, size, size);
  h.fillStyle = '#4a4a4a';
  h.fillRect(0, 0, size, size);
  ro.fillStyle = '#c8c8c8';
  ro.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;
  const r = rng(21);
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 ? bw * 0.5 : 0;
    for (let col = -1; col < cols + 1; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const v = 0.72 + r() * 0.5;
      c.fillStyle = `rgb(${Math.floor(38 * v)}, ${Math.floor(52 * v)}, ${Math.floor(46 * v)})`;
      c.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      const hv = Math.floor(100 + r() * 70);
      h.fillStyle = `rgb(${hv},${hv},${hv})`;
      h.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      const rv = Math.floor(170 + r() * 70);
      ro.fillStyle = `rgb(${rv},${rv},${rv})`;
      ro.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      // bevel highlight
      c.fillStyle = 'rgba(180,220,200,0.06)';
      c.fillRect(x + 3, y + 3, bw - 6, 2);
      c.fillStyle = 'rgba(0,0,0,0.22)';
      c.fillRect(x + 3, y + bh - 5, bw - 6, 2);
    }
  }
  // mortar lines
  c.strokeStyle = 'rgba(2,6,5,0.85)';
  c.lineWidth = 3;
  h.strokeStyle = '#1a1a1a';
  h.lineWidth = 4;
  for (let row = 0; row <= rows; row++) {
    c.beginPath();
    c.moveTo(0, row * bh);
    c.lineTo(size, row * bh);
    c.stroke();
    h.beginPath();
    h.moveTo(0, row * bh);
    h.lineTo(size, row * bh);
    h.stroke();
  }
  speckle(c, size, 9000, 5, ['#9fb8a8', '#000000', '#3c6b55', '#7a8f84'], 0.14);
  speckle(h, size, 5000, 5, ['#ffffff', '#000000'], 0.2);
  cracks(c, size, 18, 9, 'rgba(0,0,0,0.55)', 1.3);
  cracks(h, size, 18, 9, 'rgba(0,0,0,0.8)', 1.6);
  // moss
  const mr = rng(31);
  for (let i = 0; i < 26; i++) {
    const x = mr() * size;
    const y = mr() * size;
    const rad = 18 + mr() * 46;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(40,105,70,0.2)');
    g.addColorStop(1, 'rgba(40,105,70,0)');
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  return {
    map: toTexture(color, renderer, { repeat: [1, 1] }),
    normalMap: toTexture(heightToNormal(height, 2.4), renderer, { srgb: false, repeat: [1, 1] }),
    roughnessMap: toTexture(rough, renderer, { srgb: false, repeat: [1, 1] }),
  };
}

function drawFloor(ctx, size, mode) {
  const half = size / 2;
  const r = rng(101);
  const isColor = mode === 'color';
  const isHeight = mode === 'height';
  const isRough = mode === 'rough';

  if (isColor) {
    const g = ctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, '#2a3832');
    g.addColorStop(0.45, '#1b2622');
    g.addColorStop(0.82, '#111916');
    g.addColorStop(1, '#070c0a');
    ctx.fillStyle = g;
  } else if (isHeight) {
    ctx.fillStyle = '#8a8a8a';
  } else {
    ctx.fillStyle = '#d2d2d2';
  }
  ctx.fillRect(0, 0, size, size);

  // concentric stone bands
  const bands = [0.14, 0.27, 0.42, 0.58, 0.74, 0.9, 1.0];
  for (let b = 0; b < bands.length - 1; b++) {
    const r0 = bands[b] * half;
    const r1 = bands[b + 1] * half;
    const segs = 18 + b * 6;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const v = 0.72 + r() * 0.5;
      if (isColor) {
        ctx.fillStyle = `rgba(${Math.floor(42 * v)}, ${Math.floor(58 * v)}, ${Math.floor(50 * v)}, 0.55)`;
      } else if (isHeight) {
        const hv = Math.floor(110 + r() * 40);
        ctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      } else {
        const rv = Math.floor(185 + r() * 50);
        ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      }
      ctx.beginPath();
      ctx.arc(half, half, r1 - 2, a0 + 0.006, a1 - 0.006);
      ctx.arc(half, half, r0 + 2, a1 - 0.006, a0 + 0.006, true);
      ctx.closePath();
      ctx.fill();
    }
  }

  // joints
  ctx.strokeStyle = isColor ? 'rgba(2,6,5,0.8)' : isHeight ? '#1c1c1c' : '#8a8a8a';
  ctx.lineWidth = Math.max(1.5, size * 0.004);
  for (const rr of bands) {
    ctx.beginPath();
    ctx.arc(half, half, rr * half, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let b = 0; b < bands.length - 1; b++) {
    const segs = 18 + b * 6;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(half + Math.cos(a) * bands[b] * half, half + Math.sin(a) * bands[b] * half);
      ctx.lineTo(half + Math.cos(a) * bands[b + 1] * half, half + Math.sin(a) * bands[b + 1] * half);
      ctx.stroke();
    }
  }

  // inlay rings
  const ring = (rr, w, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(half, half, rr * half, 0, Math.PI * 2);
    ctx.stroke();
  };
  if (isColor) {
    ring(0.705, size * 0.006, 'rgba(190,150,80,0.55)');
    ring(0.69, size * 0.002, 'rgba(109,255,176,0.35)');
    ring(0.915, size * 0.005, 'rgba(190,150,80,0.42)');
    ring(0.155, size * 0.008, 'rgba(109,255,176,0.45)');
    // rune ticks
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r0 = 0.72 * half;
      const r1 = (i % 4 === 0 ? 0.755 : 0.742) * half;
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(246,223,164,0.55)' : 'rgba(109,255,176,0.38)';
      ctx.lineWidth = size * 0.0035;
      ctx.beginPath();
      ctx.moveTo(half + Math.cos(a) * r0, half + Math.sin(a) * r0);
      ctx.lineTo(half + Math.cos(a) * r1, half + Math.sin(a) * r1);
      ctx.stroke();
    }
  } else if (isHeight) {
    ring(0.705, size * 0.012, '#3a3a3a');
    ring(0.915, size * 0.01, '#3a3a3a');
    ring(0.155, size * 0.014, '#303030');
  }

  if (isColor) {
    speckle(ctx, size, 26000, 13, ['#b8d0c0', '#000000', '#3f6a55', '#7a8f84'], 0.12);
    cracks(ctx, size, 46, 17, 'rgba(0,0,0,0.5)', 1.4);
  } else if (isHeight) {
    speckle(ctx, size, 9000, 13, ['#ffffff', '#000000'], 0.22);
    cracks(ctx, size, 46, 17, 'rgba(0,0,0,0.8)', 1.8);
  } else {
    speckle(ctx, size, 9000, 13, ['#ffffff', '#777777'], 0.2);
  }
}

export function createFloorTextures(renderer) {
  const color = canvas(1024);
  drawFloor(color.getContext('2d'), 1024, 'color');
  const height = canvas(512);
  drawFloor(height.getContext('2d'), 512, 'height');
  const rough = canvas(512);
  drawFloor(rough.getContext('2d'), 512, 'rough');
  return {
    map: toTexture(color, renderer, { clamp: true }),
    normalMap: toTexture(heightToNormal(height, 2.6), renderer, { srgb: false, clamp: true }),
    roughnessMap: toTexture(rough, renderer, { srgb: false, clamp: true }),
  };
}

export function createClothTextures(renderer) {
  const size = 256;
  const color = canvas(size);
  const height = canvas(size);
  const c = color.getContext('2d');
  const h = height.getContext('2d');
  c.fillStyle = '#0f3a2a';
  c.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  const r = rng(55);
  for (let y = 0; y < size; y += 4) {
    c.fillStyle = y % 8 === 0 ? 'rgba(120,220,170,0.07)' : 'rgba(0,0,0,0.14)';
    c.fillRect(0, y, size, 2);
    h.fillStyle = y % 8 === 0 ? '#a8a8a8' : '#5c5c5c';
    h.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    c.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(120,220,170,0.04)';
    c.fillRect(x, 0, 2, size);
    h.fillStyle = x % 8 === 0 ? '#6a6a6a' : '#9a9a9a';
    h.fillRect(x, 0, 2, size);
  }
  speckle(c, size, 5000, 3, ['#8fffc8', '#000000'], 0.1);
  return {
    map: toTexture(color, renderer, { repeat: [2, 2] }),
    normalMap: toTexture(heightToNormal(height, 1.4), renderer, { srgb: false, repeat: [2, 2] }),
  };
}

export function createBannerTexture(renderer) {
  const w = 256;
  const h = 512;
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0d3325');
  g.addColorStop(0.55, '#0a2a1f');
  g.addColorStop(1, '#061a13');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // weave
  const r = rng(8);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(140,255,200,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 6);
  }

  // borders
  ctx.strokeStyle = '#c9a45c';
  ctx.lineWidth = 7;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.strokeStyle = 'rgba(246,223,164,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // hood
  ctx.fillStyle = '#123f2d';
  ctx.beginPath();
  ctx.moveTo(128, 66);
  ctx.bezierCurveTo(188, 66, 208, 118, 200, 190);
  ctx.bezierCurveTo(194, 238, 168, 270, 128, 286);
  ctx.bezierCurveTo(88, 270, 62, 238, 56, 190);
  ctx.bezierCurveTo(48, 118, 68, 66, 128, 66);
  ctx.fill();
  ctx.strokeStyle = '#d8b36a';
  ctx.lineWidth = 3;
  ctx.stroke();

  // face plate
  const fg = ctx.createLinearGradient(0, 110, 0, 270);
  fg.addColorStop(0, '#d7e0dc');
  fg.addColorStop(0.45, '#8b9a94');
  fg.addColorStop(1, '#3d4a45');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(128, 108);
  ctx.bezierCurveTo(164, 108, 176, 140, 172, 184);
  ctx.bezierCurveTo(170, 226, 154, 262, 128, 272);
  ctx.bezierCurveTo(102, 262, 86, 226, 84, 184);
  ctx.bezierCurveTo(80, 140, 92, 108, 128, 108);
  ctx.fill();
  ctx.strokeStyle = '#1b2521';
  ctx.lineWidth = 3;
  ctx.stroke();

  // brow
  ctx.fillStyle = '#2b3732';
  ctx.beginPath();
  ctx.moveTo(92, 154);
  ctx.lineTo(124, 164);
  ctx.lineTo(128, 172);
  ctx.lineTo(132, 164);
  ctx.lineTo(164, 154);
  ctx.lineTo(160, 166);
  ctx.lineTo(132, 180);
  ctx.lineTo(124, 180);
  ctx.lineTo(96, 166);
  ctx.closePath();
  ctx.fill();

  // eyes
  ctx.fillStyle = '#0a1511';
  ctx.beginPath();
  ctx.ellipse(109, 184, 14, 7, -0.2, 0, Math.PI * 2);
  ctx.ellipse(147, 184, 14, 7, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = '#6dffb0';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#9dffcb';
  ctx.beginPath();
  ctx.ellipse(109, 184, 7, 3.2, -0.2, 0, Math.PI * 2);
  ctx.ellipse(147, 184, 7, 3.2, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // mouth grille
  ctx.fillStyle = '#1a2420';
  ctx.fillRect(108, 220, 40, 24);
  ctx.strokeStyle = '#9fb0a8';
  ctx.lineWidth = 2;
  for (let x = 114; x <= 144; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 222);
    ctx.lineTo(x, 242);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(108, 231);
  ctx.lineTo(148, 231);
  ctx.stroke();

  // text
  ctx.fillStyle = '#e8c987';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DOOM', 128, 344);
  ctx.fillStyle = 'rgba(246,223,164,0.6)';
  ctx.fillRect(58, 372, 140, 2);
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillStyle = 'rgba(180,255,220,0.75)';
  ctx.fillText('LATVERIA', 128, 394);

  // bottom fringe
  ctx.fillStyle = '#c9a45c';
  for (let x = 12; x < w - 12; x += 12) {
    ctx.fillRect(x, h - 22, 6, 10);
  }
  return toTexture(c, renderer, { clamp: true });
}

export function createWindowTexture(renderer, variant = 0) {
  const w = 256;
  const h = 512;
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const palettes = [
    ['#0d5c46', '#1fa878', '#f0c56a', '#0a3b3a'],
    ['#0b4a5a', '#1b9a9a', '#e8b35a', '#123a2a'],
    ['#174d35', '#4bd18f', '#f6dfa4', '#0b2f3a'],
  ];
  const pal = palettes[variant % palettes.length];

  const arch = () => {
    ctx.beginPath();
    ctx.moveTo(30, 492);
    ctx.lineTo(30, 190);
    ctx.quadraticCurveTo(34, 80, 128, 20);
    ctx.quadraticCurveTo(222, 80, 226, 190);
    ctx.lineTo(226, 492);
    ctx.closePath();
  };

  ctx.save();
  arch();
  ctx.clip();
  const g = ctx.createLinearGradient(0, 20, 0, 500);
  g.addColorStop(0, pal[2]);
  g.addColorStop(0.28, pal[1]);
  g.addColorStop(0.62, pal[0]);
  g.addColorStop(1, pal[3]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // glass panes
  const r = rng(40 + variant);
  for (let y = 20; y < 500; y += 46) {
    for (let x = 20; x < 240; x += 42) {
      ctx.fillStyle = `rgba(${Math.floor(120 + r() * 120)}, ${Math.floor(180 + r() * 70)}, ${Math.floor(130 + r() * 100)}, ${0.08 + r() * 0.16})`;
      ctx.fillRect(x, y, 40, 44);
    }
  }
  // rosette
  ctx.fillStyle = 'rgba(246,223,164,0.8)';
  ctx.beginPath();
  ctx.arc(128, 150, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,60,45,0.85)';
  ctx.beginPath();
  ctx.arc(128, 150, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(109,255,176,0.9)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(128 + Math.cos(a) * 17, 150 + Math.sin(a) * 17, 8, 4, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f6dfa4';
  ctx.beginPath();
  ctx.arc(128, 150, 7, 0, Math.PI * 2);
  ctx.fill();

  // leading
  ctx.strokeStyle = 'rgba(4,10,8,0.92)';
  ctx.lineWidth = 5;
  for (const x of [84, 128, 172]) {
    ctx.beginPath();
    ctx.moveTo(x, 20);
    ctx.lineTo(x, 500);
    ctx.stroke();
  }
  for (const y of [230, 300, 370, 440]) {
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(236, y);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  for (let y = 230; y < 500; y += 70) {
    ctx.beginPath();
    ctx.moveTo(30, y);
    ctx.lineTo(84, y + 70);
    ctx.moveTo(226, y);
    ctx.lineTo(172, y + 70);
    ctx.stroke();
  }
  // glow
  const gl = ctx.createRadialGradient(128, 150, 10, 128, 150, 260);
  gl.addColorStop(0, 'rgba(255,255,255,0.32)');
  gl.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  gl.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // frame
  ctx.strokeStyle = '#b58f4f';
  ctx.lineWidth = 8;
  arch();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineWidth = 3;
  arch();
  ctx.stroke();

  return toTexture(c, renderer, { clamp: true });
}

export function createShieldTexture(renderer) {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const rings = [
    [126, '#b32024'],
    [100, '#ece9e2'],
    [74, '#b32024'],
    [48, '#1d3b86'],
  ];
  for (const [r, col] of rings) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cx, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Five-point star
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 38 : 16;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cx + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  // Scratches and shine
  const r = rng(303);
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    const x = 30 + r() * 196;
    const y = 30 + r() * 196;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 24, y + (r() - 0.5) * 24);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(90, 80, 10, cx, cx, 130);
  g.addColorStop(0, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cx, 126, 0, Math.PI * 2);
  ctx.fill();
  return toTexture(c, renderer, { clamp: true });
}

export function createAllTextures(renderer) {
  return {
    glow: createGlowTexture(renderer),
    smoke: createSmokeTexture(renderer),
    stone: createStoneTextures(renderer),
    floor: createFloorTextures(renderer),
    cloth: createClothTextures(renderer),
    banner: createBannerTexture(renderer),
    shield: createShieldTexture(renderer),
    windows: [0, 1, 2].map((v) => createWindowTexture(renderer, v)),
  };
}
