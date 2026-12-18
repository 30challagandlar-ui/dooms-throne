import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function shortAngle(from, to, t) {
  let d = ((to - from + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return from + d * t;
}

function starGeometry(outer, inner, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * TAU + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

export const AVENGER_DEFS = {
  ironman: {
    name: 'IRON MAN', hero: true, health: 210, damage: 11, speed: 2.1, radius: 0.55, range: 7.2, attack: 'ranged',
    cooldown: 1.7, windup: 0.5, projSpeed: 10.5, count: 2, fan: 0.16, color: 0xffb44a, tagHeight: 2.35, float: 0.16,
    restLeftX: -0.05, restLeftZ: 0.14, restLeftF: -0.25, restRightX: -0.1, restRightZ: -0.16, restRightF: -0.35,
  },
  thor: {
    name: 'THOR', hero: true, health: 350, damage: 15, speed: 1.9, radius: 0.66, range: 6.0, attack: 'lightning',
    cooldown: 2.3, windup: 0.66, projSpeed: 11, count: 1, fan: 0, color: 0x9fdcff, tagHeight: 2.4,
    restLeftX: 0.02, restLeftZ: 0.18, restLeftF: -0.3, restRightX: -0.42, restRightZ: -0.2, restRightF: -0.65,
  },
  hulk: {
    name: 'HULK', hero: true, health: 560, damage: 21, speed: 1.85, radius: 0.98, range: 2.55, attack: 'melee',
    cooldown: 1.95, windup: 0.85, meleeRadius: 3.7, color: 0x7be06d, tagHeight: 3.02,
    restLeftX: 0.05, restLeftZ: 0.3, restLeftF: -0.3, restRightX: 0.05, restRightZ: -0.3, restRightF: -0.3, twoHanded: true,
  },
  captain: {
    name: 'CAPTAIN AMERICA', hero: false, health: 160, damage: 11, speed: 2.65, radius: 0.55, range: 2.45, attack: 'melee',
    cooldown: 1.5, windup: 0.55, meleeRadius: 3.0, color: 0x7fb6ff, tagHeight: 2.3,
    restLeftX: -0.75, restLeftZ: 0.28, restLeftF: -1.05, restRightX: 0.02, restRightZ: -0.18, restRightF: -0.2,
  },
  widow: {
    name: 'BLACK WIDOW', hero: false, health: 135, damage: 9, speed: 4.15, radius: 0.48, range: 1.9, attack: 'melee',
    cooldown: 1.25, windup: 0.4, meleeRadius: 2.35, color: 0xff6a6a, tagHeight: 2.08, scale: 0.9, bulk: 0.86,
    restLeftX: -0.05, restLeftZ: 0.2, restLeftF: -0.5, restRightX: -0.05, restRightZ: -0.2, restRightF: -0.5,
  },
  hawkeye: {
    name: 'HAWKEYE', hero: false, health: 130, damage: 10, speed: 2.5, radius: 0.5, range: 8.4, attack: 'arrow',
    cooldown: 1.5, windup: 0.55, projSpeed: 16, count: 1, fan: 0, color: 0xffb04a, tagHeight: 2.28,
    restLeftX: -1.15, restLeftZ: 0.05, restLeftF: -0.12, restRightX: -0.2, restRightZ: -0.22, restRightF: -0.6,
  },
  wanda: {
    name: 'SCARLET WITCH', hero: true, health: 430, damage: 13, speed: 2.05, radius: 0.55, range: 6.8, attack: 'ranged',
    cooldown: 2.0, windup: 0.6, projSpeed: 9.5, count: 3, fan: 0.56, color: 0xff3b5c, tagHeight: 2.3, float: 0.18,
    restLeftX: -0.1, restLeftZ: 0.3, restLeftF: -0.55, restRightX: -0.1, restRightZ: -0.3, restRightF: -0.55, twoHanded: true,
  },
};

export class Avenger {
  constructor(scene, textures, type, { hpMul = 1, dmgMul = 1, spdMul = 1 } = {}) {
    this.scene = scene;
    this.textures = textures;
    this.type = type;
    this.def = AVENGER_DEFS[type];
    this.name = this.def.name;
    this.hero = this.def.hero;
    this.maxHealth = Math.round(this.def.health * hpMul);
    this.health = this.maxHealth;
    this.damage = this.def.damage * dmgMul;
    this.speed = this.def.speed * Math.min(1.25, spdMul);
    this.radius = this.def.radius;
    this.alive = true;
    this.dead = false;
    this.spawnT = 0;
    this.deathT = 0;
    this.basePos = new THREE.Vector3();
    this.yaw = 0;
    this.targetYaw = 0;
    this.action = 'idle';
    this.actionT = 0;
    this.actionDur = 0;
    this.actionCb = null;
    this.actionFired = false;
    this.attackTimer = 0.9 + Math.random() * 1.3;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeTimer = 1.2 + Math.random() * 1.8;
    this.moveSpeed = 0;
    this.walkTime = Math.random() * TAU;
    this.floatPhase = Math.random() * TAU;
    this.hitFlash = 0;
    this.hitKick = 0;
    this.hitMeshes = [];
    this.mats = [];
    this.capes = [];
    this.handGlows = [];
    this.tagEl = null;
    this.tagFill = null;

    this.root = new THREE.Group();
    this.root.name = `avenger-${type}`;
    scene.add(this.root);

    const builders = {
      ironman: () => this.buildIronMan(),
      thor: () => this.buildThor(),
      hulk: () => this.buildHulk(),
      captain: () => this.buildCaptain(),
      widow: () => this.buildWidow(),
      hawkeye: () => this.buildHawkeye(),
      wanda: () => this.buildWanda(),
    };
    builders[type]();

    this.root.scale.setScalar(0.001);
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    this.root.position.copy(this.basePos);
    void fwdX;
    void fwdZ;
  }

  // ---------- Helpers ----------
  mat(opts = {}) {
    const m = new THREE.MeshStandardMaterial({
      envMapIntensity: 1.05,
      emissive: 0x000000,
      emissiveIntensity: 0,
      ...opts,
    });
    this.mats.push({ m, base: m.emissive.clone(), baseI: m.emissiveIntensity });
    return m;
  }

  mesh(parent, geo, mat, part = 'body', hit = true, shadow = true) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = shadow;
    mesh.receiveShadow = false;
    mesh.userData.part = part;
    parent.add(mesh);
    if (hit) this.hitMeshes.push(mesh);
    return mesh;
  }

  box(w, h, d, r = 0.06, seg = 3) {
    return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) * 0.45));
  }

  basic(color) {
    return new THREE.MeshBasicMaterial({ color, toneMapped: false });
  }

  glow(parent, color, scale, x, y, z, opacity = 0.75, hit = false) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.glow,
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    s.scale.setScalar(scale);
    s.position.set(x, y, z);
    parent.add(s);
    return s;
  }

  addCape(parent, mat, width, length, topY = 0.72, z = -0.22, hit = false) {
    const segX = 6;
    const segY = 10;
    const geo = new THREE.PlaneGeometry(width, length, segX, segY);
    const pos = geo.attributes.position;
    const base = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const u = px / width + 0.5;
      const down = 1 - (py + length / 2) / length;
      const x = px * (0.82 + down * 0.35);
      const y = topY - down * length;
      const zz = z - 0.15 * Math.sin(down * Math.PI) - 0.05 * Math.sin(u * Math.PI * 3 + down * 4);
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = zz;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    geo.computeVertexNormals();
    const mesh = this.mesh(parent, geo, mat, 'body', hit, true);
    this.capes.push({ mesh, base, width, length, topY, z, geo });
    return mesh;
  }

  buildHumanoid(o) {
    const s = o.scale ?? 1;
    const b = o.bulk ?? 1;
    const body = new THREE.Group();
    body.scale.setScalar(s);
    this.root.add(body);

    const hips = new THREE.Group();
    hips.position.y = 0.97;
    body.add(hips);
    const torso = new THREE.Group();
    torso.position.y = 0.99;
    body.add(torso);

    const pelvis = this.mesh(hips, this.box(0.42 * b, 0.24, 0.28 * b, 0.09), o.pantsMat, 'body');
    pelvis.position.y = 0.0;
    const belt = this.mesh(hips, this.box(0.46 * b, 0.085, 0.32 * b, 0.03), o.trimMat, 'body');
    belt.position.y = 0.11;

    const chest = this.mesh(torso, this.box(0.56 * b, 0.6, 0.34 * b, 0.13), o.suitMat, 'body');
    chest.position.y = 0.37;

    const legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.17 * b, -0.05, 0);
      hips.add(hip);
      const thigh = this.mesh(hip, this.box(0.2 * b, 0.48, 0.22 * b, 0.075), o.pantsMat, 'body');
      thigh.position.y = -0.23;
      const knee = new THREE.Group();
      knee.position.y = -0.46;
      hip.add(knee);
      const shin = this.mesh(knee, this.box(0.17 * b, 0.42, 0.19 * b, 0.065), o.bootMat, 'body');
      shin.position.y = -0.2;
      const boot = this.mesh(knee, this.box(0.2 * b, 0.16, 0.34 * b, 0.065), o.bootMat, 'body');
      boot.position.set(0, -0.38, 0.06);
      legs.push({ hip, knee });
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.78, 0.02);
    torso.add(headGroup);
    const neck = this.mesh(headGroup, new THREE.CylinderGeometry(0.085, 0.105, 0.14, 10), o.neckMat ?? o.headMat, 'head');
    neck.position.y = 0.02;
    const head = this.mesh(headGroup, new THREE.SphereGeometry(0.2, 20, 16), o.headMat, 'head');
    head.position.y = 0.19;
    head.scale.set(o.headW ?? 0.9, o.headH ?? 1.08, o.headD ?? 0.96);

    const arms = {};
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (0.36 * b + 0.06), 0.6, 0);
      torso.add(shoulder);
      const pad = this.mesh(shoulder, new THREE.SphereGeometry(0.17 * b, 14, 10), o.suitMat, 'body');
      pad.scale.set(1.05, 0.95, 1.0);
      const upper = this.mesh(shoulder, this.box(0.17 * b, 0.38, 0.18 * b, 0.07), o.sleeveMat ?? o.suitMat, 'body');
      upper.position.y = -0.2;
      const forearm = new THREE.Group();
      forearm.position.y = -0.4;
      shoulder.add(forearm);
      const lower = this.mesh(forearm, this.box(0.155 * b, 0.36, 0.165 * b, 0.06), o.sleeveMat ?? o.suitMat, 'body');
      lower.position.y = -0.18;
      const glove = this.mesh(forearm, this.box(0.17 * b, 0.18, 0.17 * b, 0.06), o.gloveMat, 'body');
      glove.position.set(0, -0.39, 0.02);
      arms[side] = { shoulder, forearm, hand: glove };
    }

    this.parts = { body, hips, torso, headGroup, head, arms, legs, scale: s, bulk: b };
    return this.parts;
  }

  // ---------- Iron Man ----------
  buildIronMan() {
    const red = this.mat({ color: 0xb3241d, metalness: 0.92, roughness: 0.27, envMapIntensity: 1.35 });
    const redDark = this.mat({ color: 0x5c1512, metalness: 0.85, roughness: 0.36, envMapIntensity: 1.0 });
    const gold = this.mat({ color: 0xd9a441, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.4 });
    const glow = this.basic(0xbff7ff);
    const glowSoft = this.basic(0x7fe9ff);

    const p = this.buildHumanoid({
      scale: 1.0, bulk: 1.02, suitMat: red, pantsMat: redDark, trimMat: gold, bootMat: gold, gloveMat: gold,
      headMat: red, sleeveMat: red, neckMat: gold,
    });
    const { torso, headGroup, arms, legs, hips } = p;

    // Gold faceplate and glowing eyes
    const face = this.mesh(headGroup, this.box(0.25, 0.23, 0.1, 0.07), gold, 'head');
    face.position.set(0, 0.17, 0.16);
    for (const side of [-1, 1]) {
      const eye = this.mesh(headGroup, this.box(0.07, 0.028, 0.03, 0.012), glow, 'head', false, false);
      eye.position.set(side * 0.07, 0.205, 0.215);
      eye.rotation.z = side * 0.18;
    }
    const mouth = this.mesh(headGroup, this.box(0.12, 0.018, 0.025, 0.008), redDark, 'head', false, false);
    mouth.position.set(0, 0.1, 0.215);

    // Chest plate and arc reactor
    const plate = this.mesh(torso, this.box(0.46, 0.3, 0.07, 0.06), gold, 'body', false);
    plate.position.set(0, 0.44, 0.155);
    const reactorRing = this.mesh(torso, new THREE.TorusGeometry(0.115, 0.024, 8, 24), gold, 'body', false);
    reactorRing.position.set(0, 0.46, 0.195);
    const reactor = this.mesh(torso, new THREE.CircleGeometry(0.1, 24), glow, 'body', false, false);
    reactor.position.set(0, 0.46, 0.2);
    const reactorCore = this.mesh(torso, new THREE.CircleGeometry(0.045, 16), this.basic(0xffffff), 'body', false, false);
    reactorCore.position.set(0, 0.46, 0.205);
    this.glow(torso, 0x7fe9ff, 0.75, 0, 0.46, 0.26, 0.55);
    this.reactors = [reactor, reactorCore];

    // Gold accents on torso
    const stripeL = this.mesh(torso, this.box(0.06, 0.42, 0.06, 0.025), gold, 'body', false);
    stripeL.position.set(-0.245, 0.36, 0.15);
    const stripeR = stripeL.clone();
    stripeR.position.x = 0.245;
    torso.add(stripeR);

    // Repulsor palms
    for (const side of [-1, 1]) {
      const palm = this.mesh(arms[side].forearm, this.box(0.09, 0.03, 0.09, 0.03), glow, 'body', false, false);
      palm.position.set(0, -0.45, 0.09);
      this.glow(arms[side].forearm, 0x7fe9ff, 0.4, 0, -0.46, 0.12, 0.55);
    }

    // Boot jets
    for (const leg of legs) {
      this.glow(leg.knee, 0x7fe9ff, 0.65, 0, -0.44, 0, 0.55);
    }
    // Shoulder details
    for (const side of [-1, 1]) {
      const cap = this.mesh(torso, this.box(0.16, 0.12, 0.24, 0.05), gold, 'body', false);
      cap.position.set(side * 0.42, 0.71, 0);
      cap.rotation.z = side * -0.15;
    }
    void hips;
    void gold;
  }

  // ---------- Thor ----------
  buildThor() {
    const silver = this.mat({ color: 0xa9b6bd, metalness: 0.95, roughness: 0.25, envMapIntensity: 1.35 });
    const dark = this.mat({ color: 0x1c2a44, metalness: 0.35, roughness: 0.65, envMapIntensity: 0.7 });
    const gold = this.mat({ color: 0xd8b36a, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.4 });
    const skin = this.mat({ color: 0xd7a47e, roughness: 0.68, metalness: 0.02, envMapIntensity: 0.55 });
    const hair = this.mat({ color: 0xd9b25f, roughness: 0.78, metalness: 0.05, envMapIntensity: 0.6 });
    const redCloth = this.mat({ color: 0x8e1f1f, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.35, map: this.textures.cloth.map });
    const glow = this.basic(0xd6f4ff);

    const p = this.buildHumanoid({
      scale: 1.08, bulk: 1.12, suitMat: silver, pantsMat: dark, trimMat: gold, bootMat: dark, gloveMat: silver,
      headMat: silver, sleeveMat: silver, neckMat: skin,
    });
    const { torso, headGroup, arms } = p;

    // Face under the helmet
    const face = this.mesh(headGroup, new THREE.SphereGeometry(0.168, 18, 14), skin, 'head');
    face.position.set(0, 0.18, 0.085);
    face.scale.set(0.86, 1.0, 0.56);
    for (const side of [-1, 1]) {
      const eye = this.mesh(headGroup, this.box(0.055, 0.022, 0.03, 0.01), glow, 'head', false, false);
      eye.position.set(side * 0.06, 0.215, 0.178);
    }
    const beard = this.mesh(headGroup, this.box(0.19, 0.075, 0.07, 0.03), hair, 'head', false, false);
    beard.position.set(0, 0.085, 0.14);
    const brow = this.mesh(headGroup, this.box(0.25, 0.025, 0.04, 0.01), hair, 'head', false, false);
    brow.position.set(0, 0.24, 0.17);
    // Helmet wings
    for (const side of [-1, 1]) {
      const wing = this.mesh(headGroup, this.box(0.07, 0.3, 0.13, 0.03), silver, 'head', false);
      wing.position.set(side * 0.23, 0.3, -0.01);
      wing.rotation.z = side * -0.42;
      const tip = this.mesh(headGroup, new THREE.ConeGeometry(0.055, 0.22, 6), silver, 'head', false);
      tip.position.set(side * 0.32, 0.47, -0.01);
      tip.rotation.z = side * -0.42;
    }

    // Cape
    this.addCape(torso, redCloth, 0.98, 1.55, 0.72, -0.22);

    // Chest discs
    const discMat = this.mat({ color: 0xd7e3e8, metalness: 1, roughness: 0.2, envMapIntensity: 1.4 });
    for (const [x, y, r] of [[0, 0.52, 0.09], [-0.18, 0.42, 0.07], [0.18, 0.42, 0.07]]) {
      const disc = this.mesh(torso, new THREE.CircleGeometry(r, 20), discMat, 'body', false);
      disc.position.set(x, y, 0.178);
      const rim = this.mesh(torso, new THREE.TorusGeometry(r, 0.022, 8, 20), gold, 'body', false);
      rim.position.set(x, y, 0.185);
    }
    const beltGem = this.mesh(torso, new THREE.CircleGeometry(0.06, 16), this.basic(0x9fdcff), 'body', false, false);
    beltGem.position.set(0, 0.09, 0.155);
    void glow;

    // Hammer Mjolnir in the right hand
    const hammer = new THREE.Group();
    hammer.position.set(0, -0.46, 0.08);
    hammer.rotation.x = 0.2;
    arms[-1].forearm.add(hammer);
    const handle = this.mesh(hammer, new THREE.CylinderGeometry(0.03, 0.032, 0.72, 8), this.mat({ color: 0x4a3624, roughness: 0.8, metalness: 0.1 }), 'body', false);
    handle.position.y = -0.28;
    const pommel = this.mesh(hammer, new THREE.TorusGeometry(0.05, 0.018, 6, 14), gold, 'body', false);
    pommel.rotation.x = Math.PI / 2;
    pommel.position.y = 0.08;
    const headMat = this.mat({ color: 0x8d9aa2, metalness: 1, roughness: 0.24, envMapIntensity: 1.45 });
    const head = this.mesh(hammer, this.box(0.42, 0.25, 0.26, 0.055), headMat, 'body', false);
    head.position.y = -0.62;
    const band = this.mesh(hammer, this.box(0.44, 0.045, 0.28, 0.02), gold, 'body', false);
    band.position.y = -0.62;
    for (const side of [-1, 1]) {
      const rune = this.mesh(hammer, this.box(0.025, 0.15, 0.02, 0.008), this.basic(0x9fdcff), 'body', false, false);
      rune.position.set(side * 0.09, -0.62, 0.135);
    }
    this.glow(hammer, 0x7fd8ff, 0.95, 0, -0.62, 0, 0.5);
    void arms[1];
  }

  // ---------- Hulk ----------
  buildHulk() {
    const green = this.mat({ color: 0x5c9c48, roughness: 0.72, metalness: 0.04, envMapIntensity: 0.55 });
    const greenDark = this.mat({ color: 0x3f7034, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.5 });
    const purple = this.mat({ color: 0x4b2c6b, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.35 });
    const purpleDark = this.mat({ color: 0x2e1b42, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.3 });
    const hair = this.mat({ color: 0x151b12, roughness: 0.85, metalness: 0.05, envMapIntensity: 0.4 });
    const mouthMat = this.basic(0xf3e8c8);
    const eyeMat = this.basic(0xfff0a8);
    const glowGreen = this.basic(0x9dff8a);

    const body = new THREE.Group();
    this.root.add(body);

    // Shorts / hips
    const hips = new THREE.Group();
    hips.position.set(0, 1.13, 0);
    body.add(hips);
    const shorts = this.mesh(hips, this.box(1.06, 0.56, 0.72, 0.19), purple, 'body');
    shorts.position.y = 0.06;
    const tearL = this.mesh(hips, this.box(0.35, 0.22, 0.62, 0.12), purpleDark, 'body');
    tearL.position.set(-0.34, -0.32, 0);
    tearL.rotation.z = 0.12;
    const tearR = tearL.clone();
    tearR.position.x = 0.34;
    tearR.rotation.z = -0.12;
    hips.add(tearR);

    // Torso
    const torso = new THREE.Group();
    torso.position.set(0, 1.28, 0);
    body.add(torso);
    const chest = this.mesh(torso, this.box(1.3, 1.0, 0.82, 0.24), green, 'body');
    chest.position.y = 0.62;
    const trap = this.mesh(torso, this.box(0.9, 0.34, 0.62, 0.17), greenDark, 'body');
    trap.position.set(0, 1.12, -0.06);
    for (const side of [-1, 1]) {
      const pec = this.mesh(torso, new THREE.SphereGeometry(0.33, 16, 12), green, 'body');
      pec.scale.set(1.12, 0.72, 0.55);
      pec.position.set(side * 0.3, 0.86, 0.36);
      for (let i = 0; i < 3; i++) {
        const ab = this.mesh(torso, this.box(0.24, 0.15, 0.12, 0.055), greenDark, 'body');
        ab.position.set(side * 0.15, 0.46 - i * 0.17, 0.4);
      }
    }
    // Scars / veins
    for (let i = 0; i < 3; i++) {
      const vein = this.mesh(torso, this.box(0.05, 0.3 + i * 0.08, 0.04, 0.02), greenDark, 'body', false);
      vein.position.set(-0.42 + i * 0.1, 0.78 - i * 0.12, 0.42);
      vein.rotation.z = 0.35 - i * 0.25;
    }

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.32, 0.08);
    torso.add(headGroup);
    const head = this.mesh(headGroup, new THREE.SphereGeometry(0.25, 20, 16), green, 'head');
    head.scale.set(0.92, 1.02, 0.95);
    head.position.y = 0.2;
    const hairCap = this.mesh(headGroup, new THREE.SphereGeometry(0.255, 18, 10, 0, TAU, 0, Math.PI * 0.52), hair, 'head');
    hairCap.position.y = 0.22;
    hairCap.scale.set(0.95, 1.0, 0.98);
    for (const side of [-1, 1]) {
      const brow = this.mesh(headGroup, this.box(0.15, 0.035, 0.05, 0.012), hair, 'head', false, false);
      brow.position.set(side * 0.085, 0.25, 0.225);
      brow.rotation.z = side * 0.25;
      const eye = this.mesh(headGroup, new THREE.SphereGeometry(0.024, 8, 6), eyeMat, 'head', false, false);
      eye.position.set(side * 0.085, 0.215, 0.232);
      const cheek = this.mesh(headGroup, this.box(0.1, 0.06, 0.05, 0.02), greenDark, 'head', false, false);
      cheek.position.set(side * 0.11, 0.13, 0.215);
    }
    const mouth = this.mesh(headGroup, this.box(0.2, 0.075, 0.055, 0.025), purpleDark, 'head');
    mouth.position.set(0, 0.095, 0.225);
    const teeth = this.mesh(headGroup, this.box(0.17, 0.028, 0.025, 0.01), mouthMat, 'head', false, false);
    teeth.position.set(0, 0.115, 0.255);
    const teeth2 = teeth.clone();
    teeth2.position.y = 0.078;
    headGroup.add(teeth2);
    this.glow(headGroup, 0x9dff8a, 0.5, 0, 0.2, 0.28, 0.2);

    // Arms
    const arms = {};
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.76, 1.78, 0);
      torso.add(shoulder);
      const delt = this.mesh(shoulder, new THREE.SphereGeometry(0.36, 16, 12), green, 'body');
      delt.scale.set(1.05, 1.0, 1.0);
      const upper = this.mesh(shoulder, new THREE.CapsuleGeometry(0.23, 0.36, 6, 12), green, 'body');
      upper.position.y = -0.32;
      const forearm = new THREE.Group();
      forearm.position.y = -0.7;
      shoulder.add(forearm);
      const lower = this.mesh(forearm, new THREE.CapsuleGeometry(0.255, 0.36, 6, 12), green, 'body');
      lower.position.y = -0.26;
      const band = this.mesh(forearm, new THREE.TorusGeometry(0.245, 0.03, 6, 18), purpleDark, 'body', false);
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.06;
      const fist = this.mesh(forearm, new THREE.SphereGeometry(0.34, 16, 12), green, 'body');
      fist.position.set(0, -0.7, 0.08);
      fist.scale.set(1.0, 0.92, 1.08);
      for (let k = 0; k < 4; k++) {
        const knuckle = this.mesh(forearm, new THREE.SphereGeometry(0.1, 10, 8), greenDark, 'body', false);
        knuckle.position.set(-0.21 + k * 0.14, -0.72, 0.38);
      }
      arms[side] = { shoulder, forearm, hand: fist };
    }

    // Legs
    const legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.33, 1.08, 0);
      body.add(hip);
      const thigh = this.mesh(hip, new THREE.CapsuleGeometry(0.25, 0.36, 6, 12), purple, 'body');
      thigh.position.y = -0.28;
      const knee = new THREE.Group();
      knee.position.y = -0.58;
      hip.add(knee);
      const shin = this.mesh(knee, this.box(0.34, 0.48, 0.36, 0.13), green, 'body');
      shin.position.y = -0.22;
      const foot = this.mesh(knee, this.box(0.36, 0.18, 0.54, 0.08), greenDark, 'body');
      foot.position.set(0, -0.44, 0.1);
      legs.push({ hip, knee });
    }

    this.parts = { body, hips, torso, headGroup, head, arms, legs, scale: 1, bulk: 1.22 };
    void glowGreen;
  }

  // ---------- Captain America ----------
  buildCaptain() {
    const blue = this.mat({ color: 0x1e3f8a, roughness: 0.62, metalness: 0.14, envMapIntensity: 0.75 });
    const blueDark = this.mat({ color: 0x152c5e, roughness: 0.68, metalness: 0.12, envMapIntensity: 0.65 });
    const red = this.mat({ color: 0xb5272d, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.7 });
    const white = this.mat({ color: 0xe8ece8, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.7 });
    const silver = this.mat({ color: 0xc6ced2, metalness: 0.95, roughness: 0.24, envMapIntensity: 1.35 });
    const skin = this.mat({ color: 0xe0b091, roughness: 0.68, metalness: 0.02, envMapIntensity: 0.55 });
    const shieldMat = this.mat({ map: this.textures.shield, metalness: 0.55, roughness: 0.32, envMapIntensity: 1.1, side: THREE.DoubleSide });

    const p = this.buildHumanoid({
      scale: 1.02, bulk: 1.08, suitMat: blue, pantsMat: blueDark, trimMat: red, bootMat: red, gloveMat: red,
      headMat: blue, sleeveMat: blue, neckMat: skin,
    });
    const { torso, headGroup, arms, hips } = p;

    // Face and wings
    const face = this.mesh(headGroup, new THREE.SphereGeometry(0.17, 18, 14), skin, 'head');
    face.position.set(0, 0.18, 0.09);
    face.scale.set(0.85, 1.02, 0.55);
    const jaw = this.mesh(headGroup, this.box(0.2, 0.1, 0.1, 0.04), skin, 'head', false);
    jaw.position.set(0, 0.08, 0.12);
    for (const side of [-1, 1]) {
      const eye = this.mesh(headGroup, this.box(0.055, 0.022, 0.03, 0.01), this.basic(0x1b2633), 'head', false, false);
      eye.position.set(side * 0.06, 0.2, 0.182);
      const wing = this.mesh(headGroup, this.box(0.045, 0.2, 0.1, 0.02), white, 'head', false);
      wing.position.set(side * 0.215, 0.25, 0.0);
      wing.rotation.z = side * -0.22;
    }
    const brow = this.mesh(headGroup, this.box(0.1, 0.025, 0.04, 0.01), blue, 'head', false, false);
    brow.position.set(0, 0.255, 0.175);

    // Abdomen stripes
    for (let i = 0; i < 3; i++) {
      const stripe = this.mesh(torso, this.box(0.4, 0.065, 0.05, 0.022), i % 2 === 0 ? red : white, 'body', false);
      stripe.position.set(0, 0.2 - i * 0.08, 0.17);
    }

    // Chest star
    const star = this.mesh(torso, starGeometry(0.125, 0.052), white, 'body', false, false);
    star.position.set(0, 0.45, 0.185);
    const starRing = this.mesh(torso, new THREE.TorusGeometry(0.15, 0.016, 6, 24), white, 'body', false);
    starRing.position.set(0, 0.45, 0.18);

    // Belt pouches
    for (const side of [-1, 1]) {
      const pouch = this.mesh(hips, this.box(0.11, 0.13, 0.1, 0.03), this.mat({ color: 0x4a3320, roughness: 0.8, metalness: 0.05 }), 'body', false);
      pouch.position.set(side * 0.2, 0.06, 0.12);
    }

    // Round shield on the left forearm
    const shield = new THREE.Group();
    shield.position.set(0, -0.42, 0.16);
    arms[1].forearm.add(shield);
    const disc = this.mesh(shield, new THREE.CircleGeometry(0.5, 40), shieldMat, 'body', false);
    disc.position.z = 0.03;
    const back = this.mesh(shield, new THREE.CylinderGeometry(0.48, 0.48, 0.07, 32), silver, 'body', false);
    back.rotation.x = Math.PI / 2;
    back.position.z = -0.01;
    const rim = this.mesh(shield, new THREE.TorusGeometry(0.495, 0.028, 8, 40), silver, 'body', false);
    rim.position.z = 0.035;
    const straps = this.mesh(shield, this.box(0.13, 0.44, 0.05, 0.03), this.mat({ color: 0x3b2616, roughness: 0.8 }), 'body', false);
    straps.position.z = -0.08;
    this.glow(shield, 0x8fc4ff, 0.6, 0, 0, 0.3, 0.18);
    void arms[-1];
  }

  // ---------- Black Widow ----------
  buildWidow() {
    const black = this.mat({ color: 0x15191d, roughness: 0.52, metalness: 0.25, envMapIntensity: 0.85 });
    const dark = this.mat({ color: 0x0e1114, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.7 });
    const gold = this.mat({ color: 0xc9a25a, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.35 });
    const skin = this.mat({ color: 0xe3b69c, roughness: 0.66, metalness: 0.02, envMapIntensity: 0.55 });
    const hair = this.mat({ color: 0x9c2b24, roughness: 0.78, metalness: 0.05, envMapIntensity: 0.55 });
    const glow = this.basic(0x7fd8ff);
    const redGlow = this.basic(0xff5a50);

    const p = this.buildHumanoid({
      scale: 0.92, bulk: 0.86, suitMat: black, pantsMat: dark, trimMat: gold, bootMat: dark, gloveMat: dark,
      headMat: skin, sleeveMat: black, neckMat: skin, headW: 0.88, headH: 1.05, headD: 0.95,
    });
    const { torso, headGroup, arms, hips } = p;

    // Hair
    const cap = this.mesh(headGroup, new THREE.SphereGeometry(0.205, 18, 12, 0, TAU, 0, Math.PI * 0.6), hair, 'head');
    cap.position.set(0, 0.22, -0.02);
    cap.scale.set(0.95, 1.02, 1.02);
    for (const side of [-1, 1]) {
      const lock = this.mesh(headGroup, new THREE.CapsuleGeometry(0.065, 0.3, 4, 8), hair, 'head');
      lock.position.set(side * 0.16, 0.03, -0.02);
      lock.rotation.z = side * -0.12;
      const eye = this.mesh(headGroup, this.box(0.045, 0.018, 0.03, 0.008), this.basic(0x1b2633), 'head', false, false);
      eye.position.set(side * 0.055, 0.205, 0.178);
    }
    const backHair = this.mesh(headGroup, new THREE.CapsuleGeometry(0.1, 0.28, 4, 8), hair, 'head');
    backHair.position.set(0, -0.02, -0.13);

    // Widow belt emblem
    const buckle = this.mesh(hips, this.box(0.16, 0.1, 0.07, 0.03), redGlow, 'body', false, false);
    buckle.position.set(0, 0.11, 0.155);

    // Wrist bites and batons
    for (const side of [-1, 1]) {
      const wrist = this.mesh(arms[side].forearm, new THREE.TorusGeometry(0.1, 0.03, 8, 18), gold, 'body', false);
      wrist.rotation.x = Math.PI / 2;
      wrist.position.y = -0.31;
      const bite = this.mesh(arms[side].forearm, new THREE.CircleGeometry(0.045, 12), glow, 'body', false, false);
      bite.position.set(side * -0.085, -0.31, 0.02);
      bite.rotation.y = side * -Math.PI / 2;
      const baton = this.mesh(arms[side].forearm, new THREE.CylinderGeometry(0.022, 0.026, 0.62, 8), dark, 'body', false);
      baton.position.set(0, -0.7, 0.12);
      baton.rotation.x = 0.25;
      const tip = this.mesh(arms[side].forearm, new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), glow, 'body', false, false);
      tip.position.set(0, -1.02, 0.2);
      tip.rotation.x = 0.25;
    }
    void torso;
  }

  // ---------- Hawkeye ----------
  buildHawkeye() {
    const purple = this.mat({ color: 0x3b2352, roughness: 0.62, metalness: 0.14, envMapIntensity: 0.75 });
    const dark = this.mat({ color: 0x17141d, roughness: 0.66, metalness: 0.16, envMapIntensity: 0.7 });
    const gold = this.mat({ color: 0xc9a25a, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.35 });
    const skin = this.mat({ color: 0xd9a982, roughness: 0.68, metalness: 0.02, envMapIntensity: 0.55 });
    const hair = this.mat({ color: 0xb8914a, roughness: 0.8, metalness: 0.05, envMapIntensity: 0.5 });
    const bowMat = this.mat({ color: 0x2a2030, metalness: 0.5, roughness: 0.45, envMapIntensity: 0.9 });

    const p = this.buildHumanoid({
      scale: 1.0, bulk: 0.93, suitMat: purple, pantsMat: dark, trimMat: gold, bootMat: dark, gloveMat: dark,
      headMat: skin, sleeveMat: purple, neckMat: skin,
    });
    const { torso, headGroup, arms } = p;

    const hairCap = this.mesh(headGroup, new THREE.SphereGeometry(0.205, 18, 10, 0, TAU, 0, Math.PI * 0.56), hair, 'head');
    hairCap.position.set(0, 0.225, -0.015);
    hairCap.scale.set(0.94, 1.0, 1.0);
    for (const side of [-1, 1]) {
      const eye = this.mesh(headGroup, this.box(0.045, 0.018, 0.03, 0.008), this.basic(0x1b2633), 'head', false, false);
      eye.position.set(side * 0.055, 0.205, 0.18);
    }
    const quiver = this.mesh(torso, new THREE.CylinderGeometry(0.085, 0.095, 0.72, 10), dark, 'body', false);
    quiver.position.set(0.13, 0.5, -0.25);
    quiver.rotation.z = -0.28;
    const quiverTrim = this.mesh(torso, new THREE.TorusGeometry(0.095, 0.02, 6, 16), gold, 'body', false);
    quiverTrim.rotation.x = Math.PI / 2;
    quiverTrim.position.set(0.02, 0.82, -0.25);
    for (let i = 0; i < 3; i++) {
      const shaft = this.mesh(torso, new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), gold, 'body', false);
      shaft.position.set(0.0 + i * 0.04, 0.86, -0.25 - (i - 1) * 0.03);
      shaft.rotation.z = -0.28;
      const fletch = this.mesh(torso, new THREE.ConeGeometry(0.035, 0.1, 5), this.mat({ color: 0xb5272d, roughness: 0.8 }), 'body', false);
      fletch.position.set(-0.045 + i * 0.04, 1.08, -0.25 - (i - 1) * 0.03);
      fletch.rotation.z = -0.28;
    }

    // Bow in the left hand
    const bow = new THREE.Group();
    bow.position.set(0, -0.46, 0.18);
    arms[1].forearm.add(bow);
    const arc = this.mesh(bow, new THREE.TorusGeometry(0.42, 0.03, 8, 24, Math.PI), bowMat, 'body', false);
    arc.rotation.z = -Math.PI / 2;
    arc.rotation.y = -Math.PI / 2;
    const string = this.mesh(bow, new THREE.CylinderGeometry(0.006, 0.006, 0.84, 5), this.basic(0xe7e2d4), 'body', false, false);
    string.position.z = 0.0;
    const grip = this.mesh(bow, this.box(0.07, 0.2, 0.08, 0.03), gold, 'body', false);
    grip.position.set(0, 0, 0.46);
    this.glow(bow, 0xffb04a, 0.55, 0, 0, 0.46, 0.3);
    void arms[-1];
  }

  // ---------- Scarlet Witch ----------
  buildWanda() {
    const red = this.mat({ color: 0x7a1b2c, roughness: 0.6, metalness: 0.16, envMapIntensity: 0.8 });
    const dark = this.mat({ color: 0x241c23, roughness: 0.7, metalness: 0.1, envMapIntensity: 0.6 });
    const cloth = this.mat({ color: 0x8e1f33, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.35, map: this.textures.cloth.map });
    const gold = this.mat({ color: 0xd8b36a, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.4 });
    const skin = this.mat({ color: 0xe4b79d, roughness: 0.66, metalness: 0.02, envMapIntensity: 0.55 });
    const hair = this.mat({ color: 0x3a1c19, roughness: 0.82, metalness: 0.04, envMapIntensity: 0.5 });
    const redGlow = this.basic(0xff5266);
    const pinkGlow = this.basic(0xffd0d8);

    const p = this.buildHumanoid({
      scale: 0.97, bulk: 0.88, suitMat: red, pantsMat: dark, trimMat: gold, bootMat: dark, gloveMat: dark,
      headMat: skin, sleeveMat: red, neckMat: skin, headW: 0.88, headH: 1.05, headD: 0.95,
    });
    const { torso, headGroup, arms, hips } = p;

    // Hair and crown
    const cap = this.mesh(headGroup, new THREE.SphereGeometry(0.208, 18, 12, 0, TAU, 0, Math.PI * 0.62), hair, 'head');
    cap.position.set(0, 0.22, -0.02);
    cap.scale.set(0.98, 1.05, 1.03);
    for (const side of [-1, 1]) {
      const lock = this.mesh(headGroup, new THREE.CapsuleGeometry(0.07, 0.34, 4, 8), hair, 'head');
      lock.position.set(side * 0.17, 0.0, -0.03);
      lock.rotation.z = side * -0.12;
      const eye = this.mesh(headGroup, this.box(0.045, 0.02, 0.03, 0.008), this.basic(0x2a1a1d), 'head', false, false);
      eye.position.set(side * 0.055, 0.205, 0.178);
    }
    const backHair = this.mesh(headGroup, new THREE.CapsuleGeometry(0.11, 0.32, 4, 8), hair, 'head');
    backHair.position.set(0, -0.04, -0.14);
    const crown = this.mesh(headGroup, new THREE.TorusGeometry(0.168, 0.028, 8, 24), gold, 'head', false);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 0.315, 0.0);
    for (const [x, z, h] of [[-0.09, 0.13, 0.14], [0, 0.16, 0.18], [0.09, 0.13, 0.14]]) {
      const spike = this.mesh(headGroup, new THREE.ConeGeometry(0.035, h, 6), gold, 'head', false);
      spike.position.set(x, 0.34 + h * 0.35, z);
    }

    // Flowing red skirt
    const skirt = this.mesh(hips, new THREE.CylinderGeometry(0.26, 0.58, 0.86, 18, 1, true), cloth, 'body', true);
    skirt.position.y = -0.38;
    skirt.scale.z = 0.86;
    const hem = this.mesh(hips, new THREE.TorusGeometry(0.58, 0.025, 6, 28), gold, 'body', false);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = -0.8;
    hem.scale.z = 0.86;
    const beltGem = this.mesh(hips, this.box(0.14, 0.11, 0.07, 0.03), redGlow, 'body', false, false);
    beltGem.position.set(0, 0.11, 0.155);

    // Hex magic in both hands
    for (const side of [-1, 1]) {
      const orb = this.mesh(arms[side].forearm, new THREE.SphereGeometry(0.075, 12, 8), pinkGlow, 'body', false, false);
      orb.position.set(0, -0.5, 0.12);
      const g = this.glow(arms[side].forearm, 0xff3b5c, 0.75, 0, -0.5, 0.14, 0.85);
      this.handGlows.push(g);
    }
    this.aura = this.glow(torso, 0xff3b5c, 2.2, 0, 0.4, -0.12, 0.24);
    void torso;
    void redGlow;
  }

  // ---------- State / animation ----------
  setPos(x, z, y = 0) {
    this.basePos.set(x, y, z);
    this.root.position.copy(this.basePos);
  }

  lookAt(x, z, dt, instant = false) {
    this.targetYaw = Math.atan2(x - this.basePos.x, z - this.basePos.z);
    if (instant) this.yaw = this.targetYaw;
    else this.yaw = shortAngle(this.yaw, this.targetYaw, 1 - Math.exp(-7 * dt));
  }

  canBeHit() {
    return this.alive && this.spawnT > 0.2;
  }

  cast(dur, onFire) {
    if (!this.alive || this.action !== 'idle') return false;
    this.action = 'attack';
    this.actionT = 0;
    this.actionDur = dur;
    this.actionCb = onFire;
    this.actionFired = false;
    return true;
  }

  hit() {
    if (!this.alive) return;
    this.hitFlash = 1;
    this.hitKick = 1;
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    this.dead = true;
    this.deathT = 0;
    this.action = 'dead';
    this.actionCb = null;
  }

  removeFromScene() {
    this.scene.remove(this.root);
  }

  dispose() {
    this.scene.remove(this.root);
    const geos = new Set();
    const mats = new Set();
    this.root.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) geos.add(o.geometry);
        if (o.material) mats.add(o.material);
      } else if (o.isSprite && o.material) {
        mats.add(o.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    if (this.tagEl) {
      this.tagEl.remove();
      this.tagEl = null;
    }
  }

  updateCapes(time) {
    for (const c of this.capes) {
      const pos = c.geo.attributes.position;
      const arr = pos.array;
      const base = c.base;
      for (let i = 0; i < arr.length / 3; i++) {
        const x = base[i * 3];
        const y = base[i * 3 + 1];
        const down = clamp01((c.topY - y) / c.length);
        arr[i * 3 + 2] = base[i * 3 + 2] + Math.sin(time * 1.8 + x * 3.0 + y * 2.2) * 0.07 * (0.2 + down);
      }
      pos.needsUpdate = true;
      c.geo.computeVertexNormals();
    }
  }

  update(dt, time) {
    this.hitFlash = Math.max(0, this.hitFlash - dt * 5.0);
    this.hitKick = Math.max(0, this.hitKick - dt * 4.5);
    const flash = this.hitFlash;
    const tmp = this._tmpColor || (this._tmpColor = new THREE.Color());
    for (const rec of this.mats) {
      rec.m.emissive.copy(rec.base);
      if (flash > 0.002) rec.m.emissive.add(tmp.setRGB(0.28 * flash, 0.95 * flash, 0.6 * flash));
      rec.m.emissiveIntensity = rec.baseI + (flash > 0.002 ? 1.3 * flash : 0);
    }

    this.root.position.copy(this.basePos);

    if (this.dead) {
      this.deathT += dt;
      const fall = smooth(0, 0.85, this.deathT);
      this.root.rotation.y = this.yaw;
      this.root.rotation.x = -fall * 1.4;
      this.root.position.y = this.basePos.y + (this.def.float || 0) * (1 - fall) - 0.02 * fall;
      this.root.scale.setScalar(1);
      if (this.handGlows.length) for (const g of this.handGlows) g.material.opacity = Math.max(0, 0.85 * (1 - fall));
      if (this.aura) this.aura.material.opacity = Math.max(0, 0.24 * (1 - fall));
      this.updateCapes(time);
      return;
    }

    this.spawnT += dt;
    const spawnScale = Math.max(0.001, smooth(0, 0.45, this.spawnT));
    this.root.scale.setScalar(spawnScale);
    this.root.rotation.x = 0;
    this.root.rotation.y = this.yaw;
    const hover = this.def.float ? this.def.float + Math.sin(time * 2.2 + this.floatPhase) * 0.05 : 0;
    this.root.position.y = this.basePos.y + hover;

    const def = this.def;
    const parts = this.parts;
    const move = this.action === 'idle' && this.spawnT > 0.5 ? this.moveSpeed : 0;
    const canWalk = !def.float && move > 0.05;
    this.walkTime += dt * 7.5 * (canWalk ? move : 0);
    const swing = canWalk ? Math.sin(this.walkTime) * 0.45 * move : 0;

    // Legs
    parts.legs[0].hip.rotation.x = swing;
    parts.legs[1].hip.rotation.x = -swing;
    parts.legs[0].knee.rotation.x = Math.max(0, -swing) * 0.8;
    parts.legs[1].knee.rotation.x = Math.max(0, swing) * 0.8;
    if (def.float) {
      parts.legs[0].hip.rotation.x = 0.12 + Math.sin(time * 1.8 + this.floatPhase) * 0.05;
      parts.legs[1].hip.rotation.x = -0.08 + Math.sin(time * 1.8 + this.floatPhase + 0.5) * 0.05;
      parts.legs[0].knee.rotation.x = 0.18;
      parts.legs[1].knee.rotation.x = 0.14;
    }

    // Arms rest pose
    const lx = def.restLeftX;
    const lz = def.restLeftZ;
    const lf = def.restLeftF;
    const rx = def.restRightX;
    const rz = def.restRightZ;
    const rf = def.restRightF;
    let lsX = lx + (swing * 0.5) + Math.sin(time * 1.5 + this.floatPhase) * 0.03;
    let rsX = rx - (swing * 0.5) + Math.sin(time * 1.5 + 1.3) * 0.03;
    let lsZ = lz;
    let rsZ = rz;
    let lfX = lf + Math.sin(time * 1.3 + 0.5) * 0.04;
    let rfX = rf;
    let torsoX = 0.02 * Math.sin(time * 1.4) + (canWalk ? -0.05 * move : 0);
    let torsoZ = 0.03 * Math.sin(this.walkTime) * move;

    if (this.action === 'attack') {
      this.actionT += dt;
      const p = clamp01(this.actionT / this.actionDur);
      const wind = smooth(0, 0.42, p) * (1 - smooth(0.8, 1, p));
      const strike = smooth(0.5, 0.64, p) * (1 - smooth(0.8, 1, p));
      const w = Math.min(1, wind + strike);
      const melee = def.attack === 'melee';
      if (def.twoHanded) {
        const handTarget = -2.35 * wind - 0.55 * strike;
        lsX = lerp(lsX, handTarget, Math.min(1, w * 1.15));
        rsX = lerp(rsX, handTarget, Math.min(1, w * 1.15));
        lsZ = lerp(lsZ, 0.18, wind);
        rsZ = lerp(rsZ, -0.18, wind);
        lfX = lerp(lfX, -0.2, w);
        rfX = lerp(rfX, -0.2, w);
        torsoX = lerp(torsoX, -0.18 * wind + 0.42 * strike, w);
      } else if (def.attack === 'arrow') {
        lsX = lerp(lsX, -1.32, wind);
        lfX = lerp(lfX, -0.08, wind);
        rsX = lerp(rsX, -1.15, wind);
        rfX = lerp(rfX, -1.55, wind);
        torsoX = lerp(torsoX, -0.08 * wind + 0.08 * strike, w);
      } else {
        const handTarget = (melee ? -2.45 * wind - 0.5 * strike : -1.62 * wind - 0.22 * strike);
        rsX = lerp(rsX, handTarget, w);
        rsZ = lerp(rsZ, -0.08, wind);
        rfX = lerp(rfX, melee ? -0.2 : -0.08, w);
        torsoX = lerp(torsoX, melee ? -0.12 * wind + 0.28 * strike : -0.06 * wind + 0.05 * strike, w);
      }
      if (this.handGlows.length) {
        for (const g of this.handGlows) {
          const s = 0.75 + 1.1 * wind + 0.3 * strike;
          g.scale.setScalar(s);
          g.material.opacity = 0.65 + 0.3 * wind;
        }
      }
      if (p >= 0.58 && !this.actionFired) {
        this.actionFired = true;
        const cb = this.actionCb;
        this.actionCb = null;
        if (cb) cb();
      }
      if (p >= 1) {
        this.action = 'idle';
        this.actionT = 0;
        if (this.handGlows.length) for (const g of this.handGlows) g.material.opacity = 0.85;
      }
    } else {
      if (this.handGlows.length) {
        const pulse = 0.9 + 0.15 * Math.sin(time * 5 + this.floatPhase);
        for (const g of this.handGlows) {
          g.scale.setScalar(0.72 * pulse);
          g.material.opacity = 0.8;
        }
      }
    }

    // Hit flinch
    torsoX -= 0.22 * this.hitKick;
    torsoZ += Math.sin(time * 46) * 0.08 * this.hitKick;

    parts.torso.rotation.x = torsoX;
    parts.torso.rotation.z = torsoZ;
    parts.arms[1].shoulder.rotation.set(lsX, 0, lsZ);
    parts.arms[1].forearm.rotation.x = lfX;
    parts.arms[-1].shoulder.rotation.set(rsX, 0, rsZ);
    parts.arms[-1].forearm.rotation.x = rfX;

    if (this.aura) this.aura.material.opacity = 0.2 + 0.08 * Math.sin(time * 3 + this.floatPhase);
    this.updateCapes(time);
  }
}
