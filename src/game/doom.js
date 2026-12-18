import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function shortAngle(from, to, t) {
  let d = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * t;
}

function makeCapeGeometry() {
  const cols = 16;
  const rows = 22;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const width = lerp(0.64, 1.32, Math.pow(v, 0.82));
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const x = (u - 0.5) * 2 * width;
      const y = 0.9 - v * 1.97;
      const z = -0.34 - 0.22 * Math.sin(v * Math.PI) + 0.06 * Math.sin(u * Math.PI * 4 + v * 3.0) * (0.25 + v);
      positions.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, cols, rows };
}

function makeTrimGeometry(cols, rows) {
  // A gold band that follows the bottom edge of the cape.
  const positions = [];
  const indices = [];
  const rowStart = rows - 1;
  for (let i = 0; i <= cols; i++) {
    const v0 = rowStart / rows;
    const v1 = 1;
    const u = i / cols;
    const w0 = lerp(0.64, 1.32, Math.pow(v0, 0.82));
    const w1 = lerp(0.64, 1.32, Math.pow(v1, 0.82));
    const z0 = -0.34 - 0.22 * Math.sin(v0 * Math.PI) + 0.06 * Math.sin(u * Math.PI * 4 + v0 * 3.0) * (0.25 + v0);
    const z1 = -0.34 - 0.22 * Math.sin(v1 * Math.PI) + 0.06 * Math.sin(u * Math.PI * 4 + v1 * 3.0) * (0.25 + v1);
    positions.push((u - 0.5) * 2 * w0, 0.9 - v0 * 1.97, z0 - 0.01);
    positions.push((u - 0.5) * 2 * w1, 0.9 - v1 * 1.97, z1 - 0.01);
  }
  for (let i = 0; i < cols; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class Doom {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.root = new THREE.Group();
    this.root.name = 'doom';
    scene.add(this.root);

    this.basePos = new THREE.Vector3(0, 0, -4.8);
    this.yaw = 0;
    this.targetYaw = 0;
    this.action = 'idle';
    this.actionT = 0;
    this.actionDur = 0;
    this.actionCb = null;
    this.actionFired = false;
    this.hitFlash = 0;
    this.hitKick = 0;
    this.moveSpeed = 0;
    this.walkTime = 0;
    this.deathT = 0;
    this.orbVisible = true;
    this.hitMeshes = [];
    this.armorMats = [];

    this.build();
    this.root.position.copy(this.basePos);
  }

  mat(opts) {
    const m = new THREE.MeshStandardMaterial({
      envMapIntensity: 1.15,
      ...opts,
    });
    if (m.emissive && opts.flash !== false) this.armorMats.push(m);
    return m;
  }

  addMesh(parent, geo, mat, part = 'body', opts = {}) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    mesh.userData.part = part;
    parent.add(mesh);
    if (opts.hit !== false) this.hitMeshes.push(mesh);
    return mesh;
  }

  rounded(w, h, d, r = 0.05, seg = 3) {
    return new RoundedBoxGeometry(w, h, d, seg, r);
  }

  build() {
    const T = this.textures;
    const armorMap = T.cloth.map;
    const armor = this.mat({ color: 0xa9b6b2, metalness: 0.96, roughness: 0.27, envMapIntensity: 1.35, emissive: 0x55ffb0, emissiveIntensity: 0 });
    const armorDark = this.mat({ color: 0x3c4946, metalness: 0.92, roughness: 0.36, envMapIntensity: 1.15, emissive: 0x55ffb0, emissiveIntensity: 0 });
    const gold = this.mat({ color: 0xc79f55, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.4, emissive: 0x55ffb0, emissiveIntensity: 0 });
    const leather = this.mat({ color: 0x1d1713, metalness: 0.15, roughness: 0.74, envMapIntensity: 0.5, emissive: 0x55ffb0, emissiveIntensity: 0 });
    const cloth = this.mat({
      map: T.cloth.map,
      normalMap: T.cloth.normalMap,
      color: 0x3a8a66,
      metalness: 0.03,
      roughness: 0.94,
      side: THREE.DoubleSide,
      envMapIntensity: 0.35,
      emissive: 0x1d8f5f,
      emissiveIntensity: 0.08,
    });
    const clothDark = this.mat({
      map: T.cloth.map,
      normalMap: T.cloth.normalMap,
      color: 0x1c4b38,
      metalness: 0.03,
      roughness: 0.95,
      side: THREE.DoubleSide,
      envMapIntensity: 0.3,
      emissive: 0x145b3c,
      emissiveIntensity: 0.08,
    });
    const glow = new THREE.MeshBasicMaterial({ color: 0xb8ffe0, toneMapped: false });
    const glowGreen = new THREE.MeshBasicMaterial({ color: 0x5cffa8, toneMapped: false });
    const black = new THREE.MeshStandardMaterial({ color: 0x050807, roughness: 0.55, metalness: 0.4 });

    this.mats = { armor, armorDark, gold, cloth, clothDark, glow, glowGreen };

    // ---------- Hips and legs ----------
    this.hips = new THREE.Group();
    this.hips.position.y = 1.16;
    this.root.add(this.hips);

    this.addMesh(this.hips, this.rounded(0.78, 0.32, 0.5, 0.1), armorDark, 'body');
    this.addMesh(this.hips, this.rounded(0.34, 0.72, 0.08, 0.03), cloth, 'body').position.set(0, -0.48, 0.31);
    const tabardTrim = this.addMesh(this.hips, this.rounded(0.37, 0.075, 0.09, 0.025), gold, 'body');
    tabardTrim.position.set(0, -0.83, 0.315);
    const tabardGem = this.addMesh(this.hips, new THREE.OctahedronGeometry(0.085, 0), gold, 'body');
    tabardGem.position.set(0, -0.36, 0.365);
    tabardGem.scale.set(1, 1.35, 0.45);

    // Belt
    const belt = this.addMesh(this.hips, new THREE.TorusGeometry(0.43, 0.075, 8, 28), leather, 'body');
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1, 0.8, 1);
    belt.position.y = 0.06;
    const buckle = this.addMesh(this.hips, this.rounded(0.3, 0.24, 0.12, 0.04), gold, 'body');
    buckle.position.set(0, 0.06, 0.35);
    const buckleGem = this.addMesh(this.hips, new THREE.OctahedronGeometry(0.07, 0), glowGreen, 'body', { castShadow: false });
    buckleGem.position.set(0, 0.06, 0.425);
    buckleGem.scale.set(0.8, 1.15, 0.35);
    buckleGem.castShadow = false;

    // Tassets
    for (const side of [-1, 1]) {
      const t = this.addMesh(this.hips, this.rounded(0.27, 0.48, 0.09, 0.035), armorDark, 'body');
      t.position.set(side * 0.245, -0.24, 0.32);
      t.rotation.x = -0.1;
      t.rotation.z = side * 0.08;
      const edge = this.addMesh(this.hips, this.rounded(0.29, 0.06, 0.1, 0.02), gold, 'body');
      edge.position.set(side * 0.245, -0.475, 0.345);
      edge.rotation.z = side * 0.08;

      const sidePlate = this.addMesh(this.hips, this.rounded(0.1, 0.52, 0.38, 0.035), armorDark, 'body');
      sidePlate.position.set(side * 0.45, -0.22, 0.02);
      sidePlate.rotation.z = side * 0.12;
      const sideEdge = this.addMesh(this.hips, this.rounded(0.11, 0.06, 0.4, 0.02), gold, 'body');
      sideEdge.position.set(side * 0.48, -0.475, 0.02);
      sideEdge.rotation.z = side * 0.12;
    }

    // Legs
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.26, -0.06, 0);
      this.hips.add(hip);

      const thigh = this.addMesh(hip, new THREE.CylinderGeometry(0.18, 0.16, 0.5, 12), clothDark, 'body');
      thigh.position.y = -0.27;
      const thighPlate = this.addMesh(hip, this.rounded(0.3, 0.36, 0.16, 0.06), armor, 'body');
      thighPlate.position.set(0, -0.28, 0.1);

      const knee = new THREE.Group();
      knee.position.y = -0.53;
      hip.add(knee);
      const kneeCap = this.addMesh(knee, new THREE.SphereGeometry(0.19, 16, 12), armor, 'body');
      kneeCap.scale.set(1, 1.12, 0.95);
      kneeCap.position.set(0, -0.02, 0.06);
      const kneeTrim = this.addMesh(knee, new THREE.TorusGeometry(0.165, 0.035, 8, 20), gold, 'body');
      kneeTrim.rotation.x = Math.PI / 2;
      kneeTrim.position.set(0, -0.02, 0.06);

      const greave = this.addMesh(knee, new THREE.CylinderGeometry(0.17, 0.13, 0.46, 12), armor, 'body');
      greave.position.y = -0.26;
      const shin = this.addMesh(knee, this.rounded(0.23, 0.36, 0.1, 0.04), armorDark, 'body');
      shin.position.set(0, -0.27, 0.12);
      const shinTrim = this.addMesh(knee, this.rounded(0.25, 0.055, 0.11, 0.02), gold, 'body');
      shinTrim.position.set(0, -0.44, 0.125);

      const foot = this.addMesh(knee, this.rounded(0.29, 0.2, 0.52, 0.07), armorDark, 'body');
      foot.position.set(0, -0.42, 0.11);
      const toe = this.addMesh(knee, this.rounded(0.26, 0.14, 0.22, 0.05), armor, 'body');
      toe.position.set(0, -0.44, 0.3);

      this.legs.push({ hip, knee, side });
    }

    // ---------- Torso ----------
    this.torso = new THREE.Group();
    this.torso.position.y = 1.16;
    this.root.add(this.torso);

    // Breastplate using a lathe profile
    const profile = [
      [0.33, 0.08],
      [0.42, 0.2],
      [0.51, 0.46],
      [0.56, 0.68],
      [0.5, 0.82],
      [0.36, 0.88],
      [0.2, 0.9],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const chestGeo = new THREE.LatheGeometry(profile, 24);
    chestGeo.scale(1, 1, 0.74);
    const chest = this.addMesh(this.torso, chestGeo, armor, 'body');
    chest.position.y = 0.04;

    // Abdominal plates
    for (let i = 0; i < 3; i++) {
      const ab = this.addMesh(this.torso, this.rounded(0.52 - i * 0.02, 0.13, 0.16, 0.05), armorDark, 'body');
      ab.position.set(0, 0.18 + i * 0.125, 0.255 + i * 0.022);
      ab.rotation.x = -0.08;
    }

    // Pectoral plates
    for (const side of [-1, 1]) {
      const pec = this.addMesh(this.torso, this.rounded(0.43, 0.3, 0.16, 0.07), armor, 'body');
      pec.position.set(side * 0.235, 0.66, 0.275);
      pec.rotation.x = -0.12;
      pec.rotation.z = side * -0.06;
      const trim = this.addMesh(this.torso, this.rounded(0.44, 0.045, 0.17, 0.018), gold, 'body');
      trim.position.set(side * 0.235, 0.52, 0.28);
      trim.rotation.z = side * -0.06;
    }

    // Center emblem
    const emblem = this.addMesh(this.torso, new THREE.OctahedronGeometry(0.145, 0), gold, 'body');
    emblem.position.set(0, 0.63, 0.365);
    emblem.scale.set(0.9, 1.35, 0.42);
    const gem = this.addMesh(this.torso, new THREE.OctahedronGeometry(0.07, 0), glowGreen, 'body');
    gem.position.set(0, 0.63, 0.42);
    gem.scale.set(0.85, 1.2, 0.35);
    gem.castShadow = false;

    // Gorget / collar
    const collar = this.addMesh(this.torso, new THREE.TorusGeometry(0.32, 0.085, 10, 26), gold, 'body');
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.89, 0.02);
    collar.scale.set(1, 0.86, 1);
    const neck = this.addMesh(this.torso, new THREE.CylinderGeometry(0.16, 0.19, 0.24, 12), leather, 'body');
    neck.position.set(0, 0.97, 0);

    // ---------- Shoulders and arms ----------
    this.arms = {};
    for (const side of [-1, 1]) {
      // Pauldron sits on the torso so it stays with the shoulder line.
      const pauldron = this.addMesh(this.torso, new THREE.SphereGeometry(0.31, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), armor, 'body');
      pauldron.position.set(side * 0.62, 0.82, 0);
      pauldron.scale.set(1.15, 0.95, 1.0);
      pauldron.rotation.z = side * -0.18;
      const pauldronTrim = this.addMesh(this.torso, new THREE.TorusGeometry(0.3, 0.045, 8, 24), gold, 'body');
      pauldronTrim.rotation.x = Math.PI / 2;
      pauldronTrim.rotation.z = side * -0.18;
      pauldronTrim.position.set(side * 0.63, 0.79, 0);
      pauldronTrim.scale.set(1.1, 1.0, 0.95);
      const spike = this.addMesh(this.torso, new THREE.ConeGeometry(0.1, 0.38, 8), gold, 'body');
      spike.position.set(side * 0.78, 1.02, -0.02);
      spike.rotation.z = side * -0.5;

      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.62, 0.76, 0);
      this.torso.add(shoulder);

      const upper = this.addMesh(shoulder, new THREE.CylinderGeometry(0.165, 0.14, 0.5, 12), armorDark, 'body');
      upper.position.y = -0.28;
      const upperBand = this.addMesh(shoulder, new THREE.TorusGeometry(0.155, 0.035, 8, 20), gold, 'body');
      upperBand.rotation.x = Math.PI / 2;
      upperBand.position.y = -0.45;

      const forearm = new THREE.Group();
      forearm.position.y = -0.56;
      shoulder.add(forearm);

      const elbow = this.addMesh(forearm, new THREE.SphereGeometry(0.175, 16, 12), armor, 'body');
      elbow.position.y = 0.0;
      const gauntlet = this.addMesh(forearm, new THREE.CylinderGeometry(0.19, 0.155, 0.5, 12), armor, 'body');
      gauntlet.position.y = -0.28;
      const gauntletTrim = this.addMesh(forearm, new THREE.TorusGeometry(0.185, 0.04, 8, 20), gold, 'body');
      gauntletTrim.rotation.x = Math.PI / 2;
      gauntletTrim.position.y = -0.1;
      const gauntletTrim2 = this.addMesh(forearm, new THREE.TorusGeometry(0.16, 0.035, 8, 20), gold, 'body');
      gauntletTrim2.rotation.x = Math.PI / 2;
      gauntletTrim2.position.y = -0.48;

      const hand = this.addMesh(forearm, this.rounded(0.23, 0.25, 0.22, 0.07), armorDark, 'body');
      hand.position.set(0, -0.64, 0.02);
      for (let f = 0; f < 4; f++) {
        const finger = this.addMesh(forearm, this.rounded(0.045, 0.19, 0.06, 0.018), armor, 'body');
        finger.position.set(-0.075 + f * 0.05, -0.79, 0.04);
        finger.rotation.x = 0.25;
      }
      const thumb = this.addMesh(forearm, this.rounded(0.06, 0.15, 0.07, 0.02), armor, 'body');
      thumb.position.set(side * -0.13, -0.66, 0.06);
      thumb.rotation.z = side * -0.5;

      this.arms[side] = { shoulder, forearm, hand };
    }
    this.rightArm = this.arms[-1];
    this.leftArm = this.arms[1];

    // Magic orb in the right hand
    this.orb = new THREE.Group();
    this.orb.position.set(0, -0.74, 0.08);
    this.rightArm.forearm.add(this.orb);
    const orbCore = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12), new THREE.MeshBasicMaterial({ color: 0xe9fff4, toneMapped: false }));
    this.orb.add(orbCore);
    const orbGlowMat = new THREE.SpriteMaterial({
      map: T.glow,
      color: 0x5dffae,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.orbGlow = new THREE.Sprite(orbGlowMat);
    this.orbGlow.scale.setScalar(1.25);
    this.orb.add(this.orbGlow);
    const orbGlow2 = new THREE.Sprite(orbGlowMat.clone());
    orbGlow2.material.opacity = 0.32;
    orbGlow2.scale.setScalar(2.4);
    this.orb.add(orbGlow2);
    this.orbLights = [];

    // ---------- Cape ----------
    const capeData = makeCapeGeometry();
    this.capeGeo = capeData.geo;
    this.capeBase = new Float32Array(this.capeGeo.attributes.position.array);
    this.capeCols = capeData.cols;
    this.capeRows = capeData.rows;
    this.cape = new THREE.Mesh(this.capeGeo, cloth);
    this.cape.castShadow = true;
    this.cape.frustumCulled = false;
    this.torso.add(this.cape);
    this.capeTrimGeo = makeTrimGeometry(capeData.cols, capeData.rows);
    this.capeTrimBase = new Float32Array(this.capeTrimGeo.attributes.position.array);
    this.capeTrim = new THREE.Mesh(this.capeTrimGeo, gold);
    this.capeTrim.frustumCulled = false;
    this.torso.add(this.capeTrim);

    // Mantle over the shoulders
    const mantle = this.addMesh(this.torso, this.rounded(1.06, 0.2, 0.72, 0.09), clothDark, 'body');
    mantle.position.set(0, 0.87, -0.08);
    mantle.rotation.x = 0.12;
    const clasp = this.addMesh(this.torso, new THREE.OctahedronGeometry(0.125, 0), gold, 'body');
    clasp.position.set(0, 0.86, 0.4);
    clasp.scale.set(1.25, 0.9, 0.5);
    const claspGem = this.addMesh(this.torso, new THREE.SphereGeometry(0.05, 12, 8), glowGreen, 'body');
    claspGem.position.set(0, 0.86, 0.47);
    claspGem.castShadow = false;
    for (const side of [-1, 1]) {
      const chain = this.addMesh(this.torso, this.rounded(0.56, 0.055, 0.06, 0.02), gold, 'body');
      chain.position.set(side * 0.3, 0.86, 0.37);
      chain.rotation.z = side * 0.16;
    }

    // ---------- Head ----------
    this.head = new THREE.Group();
    this.head.position.set(0, 0.99, 0.02);
    this.torso.add(this.head);
    const H = this.head;

    // Head base (hidden mostly by the hood and mask)
    const baseHead = this.addMesh(H, new THREE.SphereGeometry(0.255, 24, 18), armorDark, 'head');
    baseHead.position.set(0, 0.3, 0.0);
    baseHead.scale.set(0.92, 1.1, 0.95);

    // Face plate
    const face = this.addMesh(H, new THREE.SphereGeometry(0.25, 28, 20), armor, 'head');
    face.position.set(0, 0.29, 0.17);
    face.scale.set(0.84, 1.08, 0.58);

    // Cheek plates
    for (const side of [-1, 1]) {
      const cheek = this.addMesh(H, this.rounded(0.16, 0.2, 0.1, 0.035), armorDark, 'head');
      cheek.position.set(side * 0.155, 0.24, 0.31);
      cheek.rotation.z = side * 0.12;
      cheek.rotation.y = side * -0.28;
    }

    // Brows, eye sockets, glowing eyes
    for (const side of [-1, 1]) {
      const brow = this.addMesh(H, this.rounded(0.24, 0.07, 0.095, 0.026), armorDark, 'head');
      brow.position.set(side * 0.12, 0.425, 0.315);
      brow.rotation.z = side * -0.3;
      brow.rotation.y = side * -0.12;
      const socket = this.addMesh(H, this.rounded(0.185, 0.085, 0.06, 0.02), black, 'head');
      socket.position.set(side * 0.115, 0.36, 0.335);
      socket.rotation.z = side * -0.25;
      socket.rotation.y = side * -0.12;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), glow);
      eye.scale.set(1.45, 0.55, 0.5);
      eye.position.set(side * 0.115, 0.36, 0.372);
      eye.rotation.z = side * -0.25;
      eye.rotation.y = side * -0.12;
      H.add(eye);
      const eyeGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: T.glow, color: 0x66ffb4, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      );
      eyeGlow.scale.setScalar(0.34);
      eyeGlow.position.set(side * 0.115, 0.36, 0.4);
      H.add(eyeGlow);
    }
    this.eyeGlows = [];

    // Nose bridge
    const nose = this.addMesh(H, this.rounded(0.07, 0.27, 0.11, 0.025), armor, 'head');
    nose.position.set(0, 0.325, 0.335);
    nose.rotation.x = -0.06;

    // Jaw and mouth grille
    const jaw = this.addMesh(H, this.rounded(0.31, 0.21, 0.13, 0.06), armorDark, 'head');
    jaw.position.set(0, 0.14, 0.31);
    const chin = this.addMesh(H, this.rounded(0.22, 0.11, 0.12, 0.04), armor, 'head');
    chin.position.set(0, 0.055, 0.31);
    const grille = this.addMesh(H, this.rounded(0.22, 0.115, 0.05, 0.02), black, 'head');
    grille.position.set(0, 0.15, 0.375);
    for (let i = -2; i <= 2; i++) {
      const bar = this.addMesh(H, this.rounded(0.02, 0.105, 0.025, 0.008), gold, 'head');
      bar.position.set(i * 0.042, 0.15, 0.405);
    }
    const grilleBar = this.addMesh(H, this.rounded(0.21, 0.018, 0.025, 0.008), gold, 'head');
    grilleBar.position.set(0, 0.15, 0.407);

    // Rivets
    for (const side of [-1, 1]) {
      for (const y of [0.2, 0.29]) {
        const rivet = this.addMesh(H, new THREE.SphereGeometry(0.025, 8, 6), gold, 'head');
        rivet.position.set(side * 0.225, y, 0.28);
        rivet.castShadow = false;
      }
    }

    // Hood
    const hood = this.addMesh(H, new THREE.SphereGeometry(0.43, 26, 20), cloth, 'head');
    hood.scale.set(0.98, 1.08, 0.92);
    hood.position.set(0, 0.36, -0.12);
    const hoodPeak = this.addMesh(H, new THREE.ConeGeometry(0.24, 0.58, 16), cloth, 'head');
    hoodPeak.position.set(0, 0.77, -0.15);
    hoodPeak.rotation.x = -0.3;
    for (const side of [-1, 1]) {
      const drape = this.addMesh(H, this.rounded(0.16, 0.62, 0.32, 0.07), cloth, 'head');
      drape.position.set(side * 0.325, 0.08, -0.04);
      drape.rotation.z = side * -0.13;
      const drapeTrim = this.addMesh(H, this.rounded(0.17, 0.06, 0.33, 0.025), gold, 'head');
      drapeTrim.position.set(side * 0.355, -0.21, -0.04);
      drapeTrim.rotation.z = side * -0.13;
    }
    // Hood rim framing the face
    const rim = this.addMesh(H, new THREE.TorusGeometry(0.335, 0.07, 10, 30), clothDark, 'head');
    rim.position.set(0, 0.34, 0.12);
    rim.scale.set(0.95, 1.15, 0.75);
  }

  setPosition(x, z) {
    this.basePos.set(x, 0, z);
  }

  lookAt(x, z, dt, instant = false) {
    this.targetYaw = Math.atan2(x - this.basePos.x, z - this.basePos.z);
    if (instant) {
      this.yaw = this.targetYaw;
    } else {
      this.yaw = shortAngle(this.yaw, this.targetYaw, 1 - Math.exp(-6.5 * dt));
    }
  }

  cast(duration, onFire) {
    if (this.action !== 'idle') return false;
    this.action = 'cast';
    this.actionT = 0;
    this.actionDur = duration;
    this.actionCb = onFire;
    this.actionFired = false;
    this.orbVisible = true;
    return true;
  }

  slam(duration, onFire) {
    if (this.action !== 'idle') return false;
    this.action = 'slam';
    this.actionT = 0;
    this.actionDur = duration;
    this.actionCb = onFire;
    this.actionFired = false;
    return true;
  }

  vanish(onDone, duration = 0.42) {
    if (this.action === 'dead' || this.action === 'vanish') return false;
    this.action = 'vanish';
    this.actionT = 0;
    this.actionDur = duration;
    this.actionCb = onDone;
    this.actionFired = false;
    return true;
  }

  appear(duration = 0.46) {
    this.action = 'appear';
    this.actionT = 0;
    this.actionDur = duration;
    this.actionCb = null;
    this.actionFired = false;
    this.root.visible = true;
    this.root.scale.setScalar(0.01);
  }

  hit() {
    if (this.action === 'dead') return;
    this.hitFlash = 1;
    this.hitKick = 1;
    this.orbGlow.scale.setScalar(1.9);
  }

  die() {
    this.action = 'dead';
    this.actionT = 0;
    this.deathT = 0;
    this.orbVisible = false;
  }

  alive() {
    return this.action !== 'dead';
  }

  canBeHit() {
    return this.action !== 'dead' && this.action !== 'vanish' && this.action !== 'appear' && this.action !== 'hidden';
  }

  reset() {
    this.action = 'idle';
    this.actionT = 0;
    this.deathT = 0;
    this.hitFlash = 0;
    this.hitKick = 0;
    this.moveSpeed = 0;
    this.orbVisible = true;
    this.root.visible = true;
    this.root.scale.setScalar(1);
    this.root.rotation.set(0, 0, 0);
    this.root.position.copy(this.basePos);
    this.yaw = 0;
    this.targetYaw = 0;
    for (const m of this.armorMats) m.emissiveIntensity = 0;
  }

  updateCape(time) {
    const pos = this.capeGeo.attributes.position;
    const arr = pos.array;
    const base = this.capeBase;
    for (let i = 0; i < arr.length / 3; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      const z = base[i * 3 + 2];
      const hang = Math.max(0, (0.9 - y) / 1.97);
      arr[i * 3] = x + Math.sin(time * 1.2 + y * 2.2 + x * 1.4) * 0.06 * hang;
      arr[i * 3 + 2] = z - Math.abs(Math.sin(time * 1.5 + x * 2.1 + y * 1.2)) * 0.12 * hang - 0.04 * hang;
    }
    pos.needsUpdate = true;
    this.capeGeo.computeVertexNormals();

    const tpos = this.capeTrimGeo.attributes.position;
    const tarr = tpos.array;
    const tbase = this.capeTrimBase;
    for (let i = 0; i < tarr.length / 3; i++) {
      const x = tbase[i * 3];
      const y = tbase[i * 3 + 1];
      const z = tbase[i * 3 + 2];
      const hang = 0.97;
      tarr[i * 3] = x + Math.sin(time * 1.2 + y * 2.2 + x * 1.4) * 0.06 * hang;
      tarr[i * 3 + 2] = z - Math.abs(Math.sin(time * 1.5 + x * 2.1 + y * 1.2)) * 0.12 * hang - 0.04 * hang;
    }
    tpos.needsUpdate = true;
    this.capeTrimGeo.computeVertexNormals();
  }

  update(dt, time) {
    this.hitFlash = Math.max(0, this.hitFlash - dt * 5.2);
    this.hitKick = Math.max(0, this.hitKick - dt * 4.8);
    const flash = this.hitFlash;
    for (const m of this.armorMats) {
      m.emissiveIntensity = Math.max(m === this.mats.armor || m === this.mats.armorDark ? 1.1 * flash : 0.55 * flash, m === this.mats.cloth ? 0.08 : 0);
    }

    // Death animation
    if (this.action === 'dead') {
      this.deathT += dt;
      const t = this.deathT;
      const stagger = smooth(0, 0.65, t);
      const fall = smooth(0.65, 1.65, t);
      this.torso.rotation.x = 0.38 * stagger * (1 - fall) - 0.15 * fall;
      this.torso.rotation.z = 0.16 * fall;
      this.torso.position.y = 1.16 - 0.14 * stagger * (1 - fall);
      this.root.rotation.x = -fall * 1.42;
      this.root.position.y = -0.12 * fall;
      this.root.position.z = this.basePos.z - 0.5 * fall;
      this.rightArm.shoulder.rotation.x = lerp(-0.5, -0.2, fall);
      this.rightArm.forearm.rotation.x = lerp(-1.0, -0.2, fall);
      this.leftArm.shoulder.rotation.x = lerp(0.1, -0.25, fall);
      this.leftArm.shoulder.rotation.z = lerp(0.14, 0.5, fall);
      this.legs[0].hip.rotation.x = 0.35 * stagger * (1 - fall) - 0.2 * fall;
      this.legs[1].hip.rotation.x = -0.15 * stagger * (1 - fall) + 0.15 * fall;
      this.legs[0].knee.rotation.x = 0.7 * stagger * (1 - fall);
      this.legs[1].knee.rotation.x = 0.4 * stagger * (1 - fall);
      this.orb.visible = false;
      this.updateCape(time);
      return;
    }

    // Teleport vanish / appear
    if (this.action === 'vanish') {
      this.actionT += dt;
      const p = clamp01(this.actionT / this.actionDur);
      this.root.visible = true;
      this.root.scale.setScalar(Math.max(0.001, 1 - p * p));
      this.root.rotation.y = this.yaw + p * 6.5;
      this.root.rotation.x = 0;
      this.root.position.set(this.basePos.x, this.basePos.y + p * 0.5, this.basePos.z);
      this.orb.visible = true;
      this.updateCape(time);
      if (p >= 1) {
        this.root.visible = false;
        this.action = 'hidden';
        const cb = this.actionCb;
        this.actionCb = null;
        if (cb) cb();
      }
      return;
    }
    if (this.action === 'appear') {
      this.actionT += dt;
      const p = clamp01(this.actionT / this.actionDur);
      const s = 1 - Math.pow(1 - p, 3);
      this.root.visible = true;
      this.root.scale.setScalar(Math.max(0.01, s));
      this.root.rotation.y = this.yaw - (1 - p) * 5.5;
      this.root.position.set(this.basePos.x, this.basePos.y, this.basePos.z);
      this.resetPose();
      this.orb.visible = true;
      this.orb.scale.setScalar(1 + (1 - p) * 1.4);
      this.updateCape(time);
      if (p >= 1) {
        this.root.scale.setScalar(1);
        this.root.rotation.y = this.yaw;
        this.action = 'idle';
        this.actionT = 0;
      }
      return;
    }

    this.root.visible = true;
    this.root.scale.setScalar(1);
    this.root.rotation.x = 0;
    this.root.position.set(this.basePos.x, this.basePos.y, this.basePos.z);

    // Default idle pose values
    const breathe = Math.sin(time * 1.45);
    const moving = this.moveSpeed > 0.05;
    const canMove = this.action === 'idle';
    this.walkTime += dt * 7.5 * (canMove ? this.moveSpeed : 0);
    const walk = Math.sin(this.walkTime) * 0.38 * (canMove ? this.moveSpeed : 0);

    let rsX = -0.5 + 0.04 * breathe;
    let rsZ = -0.16;
    let rsY = 0.1;
    let rfX = -1.02 + 0.05 * Math.sin(time * 1.45 + 0.5);
    let lsX = 0.08 + 0.035 * Math.sin(time * 1.45 + 0.8);
    let lsZ = 0.14;
    let lsY = -0.06;
    let lfX = -0.2;
    let torsoX = 0.025 * Math.sin(time * 1.1) - 0.02 * this.moveSpeed;
    let torsoZ = 0;
    let torsoY = 0;
    let headX = 0.03 * Math.sin(time * 0.9);
    let headY = 0;
    let bobY = moving ? Math.abs(Math.sin(this.walkTime)) * 0.035 * this.moveSpeed : 0;
    let squat = 0;
    let orbScale = 1 + 0.08 * Math.sin(time * 3.0);
    let showOrb = true;

    if (canMove) {
      localWalk: {
        rsX += walk * 0.3;
        lsX -= walk * 0.45;
        this.legs[0].hip.rotation.x = walk;
        this.legs[1].hip.rotation.x = -walk;
        this.legs[0].knee.rotation.x = Math.max(0, -walk) * 0.8;
        this.legs[1].knee.rotation.x = Math.max(0, walk) * 0.8;
        break localWalk;
      }
    } else {
      this.legs[0].hip.rotation.x *= 0.85;
      this.legs[1].hip.rotation.x *= 0.85;
      this.legs[0].knee.rotation.x *= 0.85;
      this.legs[1].knee.rotation.x *= 0.85;
    }

    if (this.action === 'cast') {
      this.actionT += dt;
      const p = clamp01(this.actionT / this.actionDur);
      const w = smooth(0, 0.42, p) * (1 - smooth(0.86, 1.0, p));
      rsX = lerp(rsX, -1.62, w);
      rsZ = lerp(rsZ, -0.04, w);
      rsY = lerp(rsY, 0.02, w);
      rfX = lerp(rfX, -0.12, w);
      torsoX = lerp(torsoX, -0.07, w);
      headX = lerp(headX, -0.06, w);
      const grow = Math.sin(Math.min(1, p / 0.72) * Math.PI * 0.5);
      orbScale = lerp(orbScale, 1 + 2.4 * grow, w);
      if (p >= 0.72) {
        showOrb = false;
        if (!this.actionFired) {
          this.actionFired = true;
          const cb = this.actionCb;
          this.actionCb = null;
          if (cb) cb();
        }
      }
      if (p >= 1) {
        this.action = 'idle';
        this.actionT = 0;
      }
    } else if (this.action === 'slam') {
      this.actionT += dt;
      const p = clamp01(this.actionT / this.actionDur);
      const wind = smooth(0, 0.45, p);
      const strike = smooth(0.55, 0.67, p);
      const recover = smooth(0.8, 1.0, p);
      const up = wind * (1 - strike);
      const down = strike * (1 - recover);
      const w = smooth(0, 0.2, p) * (1 - recover);
      rsX = lerp(rsX, -2.55 * up - 0.55 * down - 0.5 * (1 - up - down) * -1, w);
      lsX = lerp(lsX, -2.55 * up - 0.55 * down, w);
      rsZ = lerp(rsZ, -0.28, up * w);
      lsZ = lerp(lsZ, 0.28, up * w);
      rfX = lerp(rfX, -0.25, w);
      lfX = lerp(lfX, -0.25, w);
      torsoX = lerp(torsoX, -0.22 * up + 0.46 * down, w);
      bobY += -0.16 * down;
      squat = down;
      orbScale = 1 + 1.6 * up;
      showOrb = up < 0.35;
      if (p >= 0.67 && !this.actionFired) {
        this.actionFired = true;
        const cb = this.actionCb;
        this.actionCb = null;
        if (cb) cb();
      }
      if (p >= 1) {
        this.action = 'idle';
        this.actionT = 0;
      }
    }

    // Apply pose
    this.torso.position.y = 1.16 + bobY;
    this.torso.rotation.x = torsoX - 0.16 * this.hitKick;
    this.torso.rotation.z = torsoZ + 0.05 * this.hitKick;
    this.torso.rotation.y = torsoY;
    this.head.rotation.x = headX + 0.08 * this.hitKick;
    this.head.rotation.y = headY;

    this.rightArm.shoulder.rotation.set(rsX, rsY, rsZ);
    this.rightArm.forearm.rotation.x = rfX;
    this.leftArm.shoulder.rotation.set(lsX, lsY, lsZ);
    this.leftArm.forearm.rotation.x = lfX;

    if (squat > 0) {
      this.legs[0].hip.rotation.x += -0.5 * squat;
      this.legs[1].hip.rotation.x += -0.5 * squat;
      this.legs[0].knee.rotation.x += 1.0 * squat;
      this.legs[1].knee.rotation.x += 1.0 * squat;
    }

    this.orb.visible = showOrb && this.orbVisible;
    this.orb.scale.setScalar(orbScale);
    this.orbGlow.material.opacity = 0.8 + 0.15 * Math.sin(time * 6.0);

    this.root.rotation.y = this.yaw;
    this.updateCape(time);
  }

  resetPose() {
    this.torso.position.y = 1.16;
    this.torso.rotation.set(0.02, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.rightArm.shoulder.rotation.set(-0.5, 0.1, -0.16);
    this.rightArm.forearm.rotation.x = -1.02;
    this.leftArm.shoulder.rotation.set(0.08, -0.06, 0.14);
    this.leftArm.forearm.rotation.x = -0.2;
    for (const l of this.legs) {
      l.hip.rotation.x = 0;
      l.knee.rotation.x = 0;
    }
    this.orb.visible = true;
    this.orb.scale.setScalar(1);
  }
}
