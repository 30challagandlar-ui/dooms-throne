import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function cloneTex(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function flameMaterial(outer, inner) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(outer) },
      uColorB: { value: new THREE.Color(inner) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        vec2 uv = vUv;
        float t = uTime * 1.7;
        float n = fbm(vec2(uv.x * 3.2 + 1.7, uv.y * 2.4 - t));
        float n2 = fbm(vec2(uv.x * 7.0, uv.y * 5.0 - t * 1.8));
        float x = (uv.x - 0.5) * 2.0 + (n - 0.5) * 0.7 * (1.0 - uv.y * 0.6);
        float width = mix(0.72, 0.04, pow(uv.y, 0.75));
        float body = smoothstep(width, width * 0.15, abs(x));
        float vert = smoothstep(0.0, 0.1, uv.y) * smoothstep(1.0, 0.32, uv.y + (n2 - 0.5) * 0.5);
        float a = body * vert;
        vec3 col = mix(uColorA, uColorB, smoothstep(0.05, 0.75, uv.y + (n - 0.5) * 0.3));
        gl_FragColor = vec4(col * (0.8 + a), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

function makeFlame(width, height, mats) {
  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  geo.translate(0, height / 2, 0);
  const group = new THREE.Group();
  const mat = mats.flameMat;
  for (let i = 0; i < 2; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.y = (i * Math.PI) / 2;
    mesh.renderOrder = 6;
    group.add(mesh);
  }
  return group;
}

function makeOculusMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uFlash; varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float swirl = 0.5 + 0.5 * sin(a * 5.0 - r * 9.0 + uTime * 1.1);
        float swirl2 = 0.5 + 0.5 * sin(a * 3.0 + r * 14.0 - uTime * 0.7);
        float n = swirl * 0.55 + swirl2 * 0.3 + 0.15 * sin(p.x * 9.0 + uTime) * sin(p.y * 9.0 - uTime * 0.6);
        vec3 col = mix(vec3(0.015, 0.09, 0.075), vec3(0.36, 0.95, 0.72), smoothstep(0.12, 0.92, n));
        col += vec3(0.75, 0.95, 0.9) * uFlash * (0.5 + 0.5 * swirl);
        float edge = smoothstep(1.0, 0.8, r);
        gl_FragColor = vec4(col * (1.0 + uFlash * 1.5) * edge, 1.0);
      }
    `,
    side: THREE.DoubleSide,
    fog: false,
  });
}

function makeMagicCircleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uBoost: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uBoost; varying vec2 vUv;
      float ring(float r, float c, float w) { return smoothstep(w, 0.0, abs(r - c)); }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float life = 0.8 + 0.2 * sin(uTime * 2.0);
        float alpha = 0.0;
        alpha += ring(r, 0.86, 0.006) * 0.9;
        alpha += ring(r, 0.82, 0.003) * 0.6;
        alpha += ring(r, 0.64, 0.004) * 0.65;
        alpha += ring(r, 0.40, 0.005) * 0.55;
        alpha += ring(r, 0.18, 0.006) * 0.7;
        float ticks = step(0.45, fract((a + uTime * 0.06) / 6.2831853 * 28.0));
        float band = smoothstep(0.66, 0.67, r) * smoothstep(0.80, 0.79, r);
        alpha += band * ticks * 0.55;
        float spokes = smoothstep(0.92, 1.0, cos((a - uTime * 0.045) * 6.0));
        float starBand = smoothstep(0.42, 0.40, r) * smoothstep(0.20, 0.22, r);
        alpha += starBand * spokes * 0.35;
        float glow = smoothstep(0.6, 0.0, r) * 0.1;
        alpha = (alpha + glow) * life * uBoost;
        vec3 col = mix(vec3(0.06, 0.62, 0.34), vec3(0.72, 1.0, 0.88), clamp(alpha * 1.6, 0.0, 1.0));
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

export function createWorld(scene, renderer, textures, quality = {}) {
  const shadows = quality.shadows !== false;
  const lightBudget = quality.lights ?? 7;
  const particleScale = quality.particles ?? 1;
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  let budget = lightBudget;
  const pointLights = [];
  const flameMats = [];
  const banners = [];
  const glows = [];

  const addPointLight = (color, intensity, distance, x, y, z) => {
    if (budget <= 0) return null;
    budget--;
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    scene.add(light);
    pointLights.push({ light, base: intensity, phase: Math.random() * TAU });
    return light;
  };

  // ---------- Materials ----------
  const floorTex = textures.floor;
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    normalMap: floorTex.normalMap,
    roughnessMap: floorTex.roughnessMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.92,
    metalness: 0.18,
    color: 0xb9c7be,
    envMapIntensity: 0.55,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: cloneTex(textures.stone.map, 8, 3),
    normalMap: cloneTex(textures.stone.normalMap, 8, 3),
    roughnessMap: cloneTex(textures.stone.roughnessMap, 8, 3),
    normalScale: new THREE.Vector2(1.1, 1.1),
    color: 0x7f9389,
    roughness: 1.0,
    metalness: 0.05,
    envMapIntensity: 0.3,
    side: THREE.BackSide,
  });

  const pillarMat = new THREE.MeshStandardMaterial({
    map: cloneTex(textures.stone.map, 1, 2.4),
    normalMap: cloneTex(textures.stone.normalMap, 1, 2.4),
    roughnessMap: cloneTex(textures.stone.roughnessMap, 1, 2.4),
    normalScale: new THREE.Vector2(1.3, 1.3),
    color: 0x93a59c,
    roughness: 0.94,
    metalness: 0.06,
    envMapIntensity: 0.4,
  });

  const darkStone = new THREE.MeshStandardMaterial({ color: 0x1c2522, roughness: 0.86, metalness: 0.12, envMapIntensity: 0.35 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2f3a36, roughness: 0.42, metalness: 0.92, envMapIntensity: 1.0 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xb48b4a, roughness: 0.3, metalness: 1.0, envMapIntensity: 1.15 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x1d1712, roughness: 0.85, metalness: 0.05 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x63ffb0, toneMapped: false });
  const greenCloth = new THREE.MeshStandardMaterial({
    map: textures.cloth.map,
    normalMap: textures.cloth.normalMap,
    color: 0x4b8f70,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // ---------- Lights ----------
  const hemi = new THREE.HemisphereLight(0x7fb9b4, 0x0a100d, 0.62);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0x2c4a3f, 0.36);
  scene.add(ambient);

  const key = new THREE.DirectionalLight(0xc4ecff, 2.35);
  key.position.set(6, 19, 9);
  key.target.position.set(0, 0.8, -2.5);
  key.castShadow = shadows;
  if (shadows) {
    const size = quality.shadowSize || 1024;
    key.shadow.mapSize.set(size, size);
    key.shadow.camera.left = -15;
    key.shadow.camera.right = 15;
    key.shadow.camera.top = 17;
    key.shadow.camera.bottom = -10;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 46;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.035;
    key.shadow.radius = 3;
  }
  scene.add(key);
  scene.add(key.target);
  const keyBase = key.intensity;

  const oculusLight = new THREE.SpotLight(0x78ffd0, 170, 32, 0.55, 0.9, 2);
  oculusLight.position.set(0, 14.2, 0);
  oculusLight.target.position.set(0, 0, 0);
  scene.add(oculusLight);
  scene.add(oculusLight.target);
  const spotBase = oculusLight.intensity;

  // ---------- Floor ----------
  const floor = new THREE.Mesh(new THREE.CircleGeometry(17.7, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const circleMat = makeMagicCircleMaterial();
  const circle = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 8.6), circleMat);
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.022;
  circle.renderOrder = 2;
  root.add(circle);

  // Outer stepped rim around the arena floor
  const rim = new THREE.Mesh(new THREE.TorusGeometry(15.6, 0.32, 10, 96), darkStone);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.06;
  root.add(rim);
  const rimTrim = new THREE.Mesh(new THREE.TorusGeometry(15.28, 0.04, 6, 96), trimMat);
  rimTrim.rotation.x = Math.PI / 2;
  rimTrim.position.y = 0.1;
  root.add(rimTrim);

  // ---------- Walls, ceiling, oculus ----------
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(17.5, 17.5, 16, 72, 1, true), wallMat);
  wall.position.y = 8;
  root.add(wall);

  for (const [y, tube, mat] of [
    [0.55, 0.22, darkStone],
    [4.7, 0.13, trimMat],
    [10.4, 0.2, darkStone],
    [14.7, 0.28, darkStone],
  ]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(17.28, tube, 8, 96), mat);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    root.add(band);
  }

  const ceiling = new THREE.Mesh(
    new THREE.CylinderGeometry(17.6, 17.6, 0.7, 72, 1, false),
    new THREE.MeshStandardMaterial({ color: 0x101815, roughness: 0.95, metalness: 0.05 })
  );
  ceiling.position.y = 15.35;
  root.add(ceiling);

  const oculusMat = makeOculusMaterial();
  const oculus = new THREE.Mesh(new THREE.CircleGeometry(3.5, 64), oculusMat);
  oculus.rotation.x = Math.PI / 2;
  oculus.position.y = 14.98;
  root.add(oculus);

  const oculusRing = new THREE.Mesh(new THREE.TorusGeometry(3.62, 0.3, 10, 72), trimMat);
  oculusRing.rotation.x = Math.PI / 2;
  oculusRing.position.y = 14.86;
  root.add(oculusRing);

  const beamGeo = new THREE.BoxGeometry(0.5, 0.45, 14.2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const beam = new THREE.Mesh(beamGeo, darkStone);
    beam.position.set(Math.sin(a) * 10.5, 14.78, Math.cos(a) * 10.5);
    beam.rotation.y = a;
    root.add(beam);
  }

  // Light shaft from the oculus
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float rays = 0.55 + 0.45 * sin(vUv.x * 62.0 + uTime * 0.25) * sin(vUv.x * 23.0 - uTime * 0.17);
        float dust = 0.6 + 0.4 * noise(vec2(vUv.x * 9.0 + uTime * 0.03, vUv.y * 5.0 - uTime * 0.08));
        float fade = mix(0.25, 1.0, vUv.y) * smoothstep(0.0, 0.18, vUv.y);
        float a = 0.075 * rays * dust * fade;
        vec3 col = mix(vec3(0.32, 0.95, 0.74), vec3(0.82, 1.0, 0.93), vUv.y);
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 7.4, 14.4, 40, 1, true), shaftMat);
  shaft.position.y = 7.25;
  shaft.renderOrder = 3;
  root.add(shaft);

  // ---------- Flames ----------
  const greenFlameMat = flameMaterial(0x27d77f, 0xeafff3);
  const amberFlameMat = flameMaterial(0xff6f1a, 0xfff0b8);
  flameMats.push(greenFlameMat, amberFlameMat);
  const makeFlameAt = (x, y, z, w, h, mat) => {
    const f = makeFlame(w, h, { flameMat: mat });
    f.position.set(x, y, z);
    root.add(f);
    return f;
  };

  // ---------- Pillars ----------
  const pillarAngles = [];
  const pillarLightSpots = [];
  for (let i = 0; i < 8; i++) pillarAngles.push((22.5 + i * 45) * (Math.PI / 180));
  const pillarRadius = 12.75;
  const baseGeo = new RoundedBoxGeometry(1.9, 0.5, 1.9, 3, 0.08);
  const base2Geo = new RoundedBoxGeometry(1.5, 0.42, 1.5, 3, 0.08);
  const shaftGeo = new THREE.CylinderGeometry(0.52, 0.66, 8.1, 16, 1);
  const capitalGeo = new THREE.CylinderGeometry(0.92, 0.54, 0.7, 16, 1);
  const capTopGeo = new RoundedBoxGeometry(1.7, 0.34, 1.7, 3, 0.07);
  const bowlGeo = new THREE.CylinderGeometry(0.62, 0.3, 0.42, 16, 1, true);
  const bowlBottomGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.08, 16);
  const bandGeo = new THREE.TorusGeometry(0.6, 0.055, 8, 24);

  pillarAngles.forEach((a, i) => {
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * pillarRadius, 0, Math.sin(a) * pillarRadius);
    root.add(g);

    const b1 = new THREE.Mesh(baseGeo, darkStone);
    b1.position.y = 0.25;
    b1.castShadow = true;
    b1.receiveShadow = true;
    g.add(b1);

    const b2 = new THREE.Mesh(base2Geo, pillarMat);
    b2.position.y = 0.71;
    b2.castShadow = true;
    b2.receiveShadow = true;
    g.add(b2);

    const shaftMesh = new THREE.Mesh(shaftGeo, pillarMat);
    shaftMesh.position.y = 4.98;
    shaftMesh.castShadow = true;
    shaftMesh.receiveShadow = true;
    g.add(shaftMesh);

    for (const y of [1.55, 4.4, 7.5, 8.95]) {
      const band = new THREE.Mesh(bandGeo, y === 4.4 ? trimMat : ironMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      band.scale.setScalar(y === 1.55 ? 1.12 : y === 8.95 ? 0.95 : 0.9);
      g.add(band);
    }

    const cap = new THREE.Mesh(capitalGeo, pillarMat);
    cap.position.y = 9.38;
    cap.castShadow = true;
    g.add(cap);
    const capTop = new THREE.Mesh(capTopGeo, darkStone);
    capTop.position.y = 9.9;
    capTop.castShadow = true;
    g.add(capTop);

    const bowl = new THREE.Mesh(bowlGeo, ironMat);
    bowl.position.y = 10.35;
    g.add(bowl);
    const bowlBottom = new THREE.Mesh(bowlBottomGeo, darkStone);
    bowlBottom.position.y = 10.16;
    g.add(bowlBottom);

    makeFlameAt(g.position.x, 10.5, g.position.z, 1.35, 2.3, greenFlameMat);

    if (i % 2 === 0) {
      pillarLightSpots.push([g.position.x * 0.84, 10.6, g.position.z * 0.84]);
    }
  });

  // ---------- Throne ----------
  const throne = new THREE.Group();
  throne.position.set(0, 0, -12.0);
  root.add(throne);

  const stepMat = new THREE.MeshStandardMaterial({ color: 0x262f2c, roughness: 0.8, metalness: 0.14, envMapIntensity: 0.45 });
  const steps = [
    [7.2, 0.36, 4.0, 0.18, 0.0, 2.0],
    [5.8, 0.36, 3.3, 0.54, -0.35, 1.3],
    [4.4, 0.36, 2.5, 0.9, -0.7, 0.55],
  ];
  for (const [w, h, d, y, z, frontZ] of steps) {
    const step = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.07), stepMat);
    step.position.set(0, y, z);
    step.receiveShadow = true;
    step.castShadow = true;
    throne.add(step);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.04, 0.06), glowMat);
    strip.position.set(0, y + 0.06, frontZ + 0.015);
    throne.add(strip);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w - 0.35, 0.03, 0.08), trimMat);
    trim.position.set(0, y - h / 2 + 0.05, frontZ + 0.02);
    throne.add(trim);
  }

  const chair = new THREE.Group();
  chair.position.set(0, 1.08, -0.9);
  throne.add(chair);

  const seat = new THREE.Mesh(new RoundedBoxGeometry(2.5, 0.48, 1.7, 4, 0.09), ironMat);
  seat.position.set(0, 0.72, 0.2);
  seat.castShadow = true;
  chair.add(seat);
  const seatCushion = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.16, 1.2, 3, 0.06), greenCloth);
  seatCushion.position.set(0, 1.0, 0.24);
  chair.add(seatCushion);

  const back = new THREE.Mesh(new RoundedBoxGeometry(3.0, 5.7, 0.64, 5, 0.12), darkStone);
  back.position.set(0, 3.5, -0.68);
  back.castShadow = true;
  back.receiveShadow = true;
  chair.add(back);
  const backPanel = new THREE.Mesh(new RoundedBoxGeometry(2.3, 4.7, 0.2, 4, 0.08), ironMat);
  backPanel.position.set(0, 3.45, -0.33);
  chair.add(backPanel);

  for (const x of [-1.62, 1.62]) {
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.34, 5.3, 12), darkStone);
    column.position.set(x, 3.3, -0.4);
    column.castShadow = true;
    chair.add(column);
    for (const y of [1.0, 4.1, 5.75]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.065, 8, 20), trimMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y, -0.4);
      chair.add(ring);
    }
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.5, 8), ironMat);
    spike.position.set(x, 6.75, -0.5);
    spike.castShadow = true;
    chair.add(spike);
  }
  const centerSpike = new THREE.Mesh(new THREE.ConeGeometry(0.3, 2.0, 8), ironMat);
  centerSpike.position.set(0, 7.2, -0.68);
  centerSpike.castShadow = true;
  chair.add(centerSpike);

  // Arm rests
  for (const x of [-1.28, 1.28]) {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.34, 1.8, 4, 0.06), ironMat);
    arm.position.set(x, 1.48, 0.16);
    arm.castShadow = true;
    chair.add(arm);
    const post = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.96, 0.36, 3, 0.06), darkStone);
    post.position.set(x, 0.96, 0.86);
    post.castShadow = true;
    chair.add(post);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 8), trimMat);
    claw.position.set(x, 1.6, 1.1);
    claw.rotation.x = Math.PI / 2;
    chair.add(claw);
  }

  // Hooded idol on the throne back
  const idolHood = new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 18), greenCloth);
  idolHood.scale.set(1.0, 1.28, 0.42);
  idolHood.position.set(0, 4.5, -0.2);
  chair.add(idolHood);
  const idolHoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.25, 16), greenCloth);
  idolHoodPeak.position.set(0, 5.75, -0.12);
  idolHoodPeak.rotation.x = -0.12;
  chair.add(idolHoodPeak);
  const idolFace = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), ironMat);
  idolFace.scale.set(0.82, 1.08, 0.42);
  idolFace.position.set(0, 4.38, 0.18);
  chair.add(idolFace);
  const idolBrow = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.12, 0.16, 3, 0.04), darkStone);
  idolBrow.position.set(0, 4.66, 0.42);
  chair.add(idolBrow);
  for (const x of [-0.24, 0.24]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), glowMat);
    eye.scale.set(1.5, 0.62, 0.45);
    eye.position.set(x, 4.5, 0.43);
    eye.rotation.z = x < 0 ? -0.2 : 0.2;
    chair.add(eye);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: textures.glow, color: 0x63ffb0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    glow.scale.setScalar(0.9);
    glow.position.set(x, 4.5, 0.5);
    chair.add(glow);
  }
  const idolMouth = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.26, 0.14, 3, 0.04), darkStone);
  idolMouth.position.set(0, 4.02, 0.4);
  chair.add(idolMouth);
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.03), trimMat);
    bar.position.set(i * 0.075, 4.02, 0.48);
    chair.add(bar);
  }
  for (const x of [-0.95, 0.95]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.8, 0.08), glowMat);
    strip.position.set(x, 3.25, -0.2);
    chair.add(strip);
  }

  // Throne light
  addPointLight(0x4dffae, 46, 17, 0, 4.4, -10.9);

  // ---------- Dais braziers ----------
  const makeBrazier = (x, z) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    root.add(g);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.22, 12), darkStone);
    foot.position.y = 0.11;
    g.add(foot);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.25, 12), ironMat);
    stem.position.y = 0.82;
    stem.castShadow = true;
    g.add(stem);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.32, 0.44, 16, 1, true), ironMat);
    bowl.position.y = 1.62;
    g.add(bowl);
    const bowlBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16), darkStone);
    bowlBottom.position.y = 1.42;
    g.add(bowlBottom);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.055, 8, 24), trimMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.84;
    g.add(band);
    makeFlameAt(x, 1.8, z, 1.5, 2.5, amberFlameMat);
    addPointLight(0xff9b45, 32, 12, x, 2.65, z);
  };
  makeBrazier(-4.15, -9.55);
  makeBrazier(4.15, -9.55);

  // Pillar lights come last so the important throne and brazier lights stay on in Lite mode.
  for (const [x, y, z] of pillarLightSpots) addPointLight(0x55ffb0, 34, 15, x, y, z);

  // ---------- Windows ----------
  const windowAngles = [0, 46, 134, 180, 226, 314].map((d) => (d * Math.PI) / 180);
  const frameGeo = new THREE.PlaneGeometry(4.25, 8.8);
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x050a08, fog: true });
  windowAngles.forEach((a, i) => {
    const ry = Math.atan2(-Math.cos(a), -Math.sin(a));
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(Math.cos(a) * 17.42, 7.25, Math.sin(a) * 17.42);
    frame.rotation.y = ry;
    root.add(frame);

    const winMat = new THREE.MeshBasicMaterial({
      map: textures.windows[i % textures.windows.length],
      transparent: true,
      alphaTest: 0.06,
      toneMapped: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 8.05), winMat);
    win.position.set(Math.cos(a) * 17.28, 7.25, Math.sin(a) * 17.28);
    win.rotation.y = ry;
    root.add(win);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glow,
        color: 0x4fffc0,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.scale.set(6.5, 10.5, 1);
    glow.position.set(Math.cos(a) * 16.6, 7.25, Math.sin(a) * 16.6);
    root.add(glow);
  });

  // ---------- Banners ----------
  const bannerAngles = [23, 157, 203, 337].map((d) => (d * Math.PI) / 180);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.banner,
    roughness: 0.9,
    metalness: 0.04,
    side: THREE.DoubleSide,
    emissive: 0x0a2a1c,
    emissiveIntensity: 0.45,
  });
  bannerAngles.forEach((a, idx) => {
    const segX = 8;
    const segY = 14;
    const geo = new THREE.PlaneGeometry(2.25, 5.4, segX, segY);
    const pos = geo.attributes.position;
    const base = new Float32Array(pos.array);
    const mesh = new THREE.Mesh(geo, bannerMat);
    mesh.castShadow = false;
    const group = new THREE.Group();
    group.position.set(Math.cos(a) * 16.9, 7.15, Math.sin(a) * 16.9);
    group.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    group.add(mesh);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 8), trimMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.y = 2.78;
    group.add(rod);
    for (const x of [-1.28, 1.28]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), trimMat);
      finial.position.set(x, 2.78, 0);
      group.add(finial);
    }
    root.add(group);
    banners.push({ mesh, base, segX, segY, phase: idx * 1.7 });
  });

  // ---------- Dust motes ----------
  const dustCount = Math.floor(420 * particleScale);
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = Math.random() * TAU;
    const r = Math.sqrt(Math.random()) * 13.5;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = 0.4 + Math.random() * 12.5;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: textures.glow,
    color: 0xaaffdb,
    size: 0.09,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  root.add(dust);

  // Extra glow sprites around the magic circle
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const g = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glow,
        color: 0x45ffa8,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    g.scale.setScalar(3.2);
    g.position.set(Math.cos(a) * 4.6, 0.5, Math.sin(a) * 4.6);
    root.add(g);
    glows.push({ sprite: g, phase: i * 1.3 });
  }

  let lightningTimer = 5 + Math.random() * 5;
  let flash = 0;
  let flashPulse = 0;

  function updateBanner(b, time) {
    const pos = b.mesh.geometry.attributes.position;
    const arr = pos.array;
    for (let i = 0; i < arr.length / 3; i++) {
      const x = b.base[i * 3];
      const y = b.base[i * 3 + 1];
      const hang = (2.7 - y) / 5.4;
      const z =
        Math.sin(x * 1.8 + time * 1.3 + b.phase) * 0.2 * hang +
        Math.sin(y * 1.6 + time * 0.9 + b.phase * 0.5) * 0.07 * hang;
      arr[i * 3 + 2] = z;
    }
    pos.needsUpdate = true;
    b.mesh.geometry.computeVertexNormals();
  }

  function update(dt, time) {
    for (const m of flameMats) m.uniforms.uTime.value = time;
    circleMat.uniforms.uTime.value = time;
    oculusMat.uniforms.uTime.value = time;
    shaftMat.uniforms.uTime.value = time;
    dust.rotation.y = time * 0.012;
    dust.position.y = Math.sin(time * 0.3) * 0.15;

    for (const b of banners) updateBanner(b, time);
    for (const g of glows) {
      const s = 3.0 + Math.sin(time * 1.6 + g.phase) * 0.5;
      g.sprite.scale.setScalar(s);
    }

    for (const p of pointLights) {
      const f = 0.86 + 0.1 * Math.sin(time * 9.0 + p.phase) + 0.06 * Math.sin(time * 23.0 + p.phase * 2.0);
      p.light.intensity = p.base * f * (1 + flash * 0.45);
    }

    lightningTimer -= dt;
    if (lightningTimer <= 0) {
      lightningTimer = 7 + Math.random() * 10;
      flash = 1;
      flashPulse = 0.18;
    }
    if (flash > 0) {
      flash = Math.max(0, flash - dt * 2.6);
      flashPulse -= dt;
      const pulse = flashPulse > 0 ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(time * 31.0));
      oculusMat.uniforms.uFlash.value = flash * pulse;
      key.intensity = keyBase + flash * pulse * 2.6;
      oculusLight.intensity = spotBase + flash * pulse * 90;
    } else {
      oculusMat.uniforms.uFlash.value = 0;
      key.intensity = keyBase;
      oculusLight.intensity = spotBase;
    }
  }

  return { root, update, key, oculusMat, circleMat, pointLights };
}
