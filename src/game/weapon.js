import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Doom's spell-casting gauntlet. He has no gun: he raises an armored hand
// and casts magic from his open palm. The glow changes as his power grows.
const TIER_COLORS = [0x8dffc8, 0xd8ff9a, 0xffc45c, 0xffe6a8];

export function createWeapon(camera, textures) {
  const group = new THREE.Group();
  group.name = 'doom-gauntlet';
  camera.add(group);

  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x2b3634, metalness: 0.95, roughness: 0.3, envMapIntensity: 1.3 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8e9c98, metalness: 0.95, roughness: 0.26, envMapIntensity: 1.4 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1.0, roughness: 0.25, envMapIntensity: 1.4 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x9dffd0, toneMapped: false });
  const glowDim = new THREE.MeshBasicMaterial({ color: 0x3fe895, toneMapped: false });

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };
  const box = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r);

  // Upper arm / shoulder entering from the lower right
  add(box(0.24, 0.28, 0.42, 0.07), gunmetal, 0.13, -0.2, 0.36, -0.28, -0.12, -0.16);
  add(box(0.2, 0.1, 0.3, 0.04), gold, 0.14, -0.1, 0.28, -0.28, -0.12, -0.16);

  // Forearm gauntlet
  add(box(0.19, 0.2, 0.52, 0.06), gunmetal, 0, 0, 0.06);
  const band1 = add(new THREE.TorusGeometry(0.115, 0.022, 8, 20), gold, 0, 0, 0.2);
  band1.scale.set(1.0, 1.05, 1);
  const band2 = add(new THREE.TorusGeometry(0.108, 0.02, 8, 20), gold, 0, 0, -0.1);
  band2.scale.set(1.0, 1.05, 1);

  // Armored wrist
  add(box(0.2, 0.19, 0.09, 0.03), gold, 0, 0.01, -0.2);

  // Open palm, facing forward
  add(box(0.21, 0.22, 0.075, 0.035), steel, 0, 0.03, -0.275, -0.18, 0, 0);
  add(box(0.15, 0.15, 0.025, 0.02), gunmetal, 0, 0.03, -0.318, -0.18, 0, 0);
  add(new THREE.TorusGeometry(0.058, 0.012, 8, 20), gold, 0, 0.03, -0.33, -0.18, 0, 0);

  // Four armored fingers, spread and raised slightly
  const fingerX = [-0.082, -0.028, 0.028, 0.082];
  const fingerLen = [0.15, 0.17, 0.165, 0.14];
  for (let i = 0; i < 4; i++) {
    const fx = fingerX[i];
    const len = fingerLen[i];
    add(box(0.045, len, 0.05, 0.016), gunmetal, fx, 0.15 - i * 0.004, -0.285, -0.42, 0, (i - 1.5) * -0.055);
    add(box(0.034, 0.045, 0.04, 0.012), gold, fx, 0.15 + len * 0.36, -0.33 - len * 0.12, -0.42, 0, (i - 1.5) * -0.055);
  }
  // Thumb
  add(box(0.052, 0.13, 0.055, 0.018), gunmetal, -0.135, 0.06, -0.27, -0.1, 0, 0.62);
  add(box(0.038, 0.045, 0.045, 0.014), gold, -0.172, 0.108, -0.285, -0.1, 0, 0.62);

  // Glowing spell seal set into the palm
  const seal = add(new THREE.TorusGeometry(0.045, 0.012, 8, 22), glow, 0, 0.03, -0.338, -0.18, 0, 0);
  seal.material = glowDim;

  // Palm node for spell effects
  const muzzle = new THREE.Group();
  muzzle.position.set(0, 0.03, -0.36);
  group.add(muzzle);

  const flashMat = new THREE.SpriteMaterial({
    map: textures.glow,
    color: 0x8dffc8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flash = new THREE.Sprite(flashMat);
  flash.scale.setScalar(0.01);
  muzzle.add(flash);

  const idleGlowMat = new THREE.SpriteMaterial({
    map: textures.glow,
    color: 0x5cffb0,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const idleGlow = new THREE.Sprite(idleGlowMat);
  idleGlow.scale.setScalar(0.42);
  muzzle.add(idleGlow);

  // Godhood aura: golden light that wraps the hand.
  const godMat = new THREE.SpriteMaterial({
    map: textures.glow,
    color: 0xffe3a0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const godGlow = new THREE.Sprite(godMat);
  godGlow.scale.setScalar(2.0);
  godGlow.position.set(0, 0.08, -0.48);
  group.add(godGlow);
  let godMode = false;
  let powerLevel = 0;

  const palmLight = new THREE.PointLight(0x6dffb0, 0, 4.5, 2);
  palmLight.position.set(0, 0.05, -0.36);
  group.add(palmLight);

  const basePos = new THREE.Vector3(0.37, -0.34, -0.62);
  const baseRot = new THREE.Euler(0.04, 0.13, -0.05);
  let kick = 0;
  let flashTimer = 0;
  let bobPhase = 0;
  let swayX = 0;
  let swayY = 0;
  let lookX = 0;
  let lookY = 0;

  function fire() {
    kick = 1;
    flashTimer = 0.075;
    flashMat.opacity = 1;
    flash.scale.setScalar((0.75 + powerLevel * 0.12) + Math.random() * 0.35);
    flash.material.rotation = Math.random() * Math.PI * 2;
    palmLight.intensity = 9 + powerLevel * 2;
  }

  function update(dt, time, state = {}) {
    const moving = state.moving ? 1 : 0;
    bobPhase += dt * 8.5 * moving;
    const bobX = Math.cos(bobPhase) * 0.012 * moving;
    const bobY = Math.abs(Math.sin(bobPhase)) * 0.012 * moving;

    // Look sway: lookX/lookY are accumulated look deltas in radians.
    swayX += (-lookX * 0.55 - swayX) * Math.min(1, dt * 9);
    swayY += (lookY * 0.45 - swayY) * Math.min(1, dt * 9);
    lookX = 0;
    lookY = 0;

    kick = Math.max(0, kick - dt * 9.5);
    const k = kick * kick;

    const idle = Math.sin(time * 1.7) * 0.004;
    group.position.set(
      basePos.x + swayX + bobX,
      basePos.y + swayY + bobY + idle - k * 0.012,
      basePos.z + k * 0.07
    );
    group.rotation.set(
      baseRot.x + k * 0.1 + swayY * 0.7,
      baseRot.y + swayX * 1.4,
      baseRot.z + swayX * 0.8 + bobX * 0.6
    );

    if (flashTimer > 0) {
      flashTimer -= dt;
      const p = Math.max(0, flashTimer / 0.075);
      flashMat.opacity = p;
      flash.scale.setScalar(0.55 + p * 0.55 + powerLevel * 0.12 + Math.random() * 0.18);
      palmLight.intensity = (9 + powerLevel * 2) * p;
      if (flashTimer <= 0) {
        flashMat.opacity = 0;
        palmLight.intensity = 0;
      }
    }
    idleGlow.material.opacity = 0.42 + 0.14 * Math.sin(time * 4.2);
    if (godMode) {
      godMat.opacity = 0.42 + 0.12 * Math.sin(time * 5.0);
      godGlow.scale.setScalar(2.0 + 0.18 * Math.sin(time * 3.1));
    }
  }

  // Change the spell glow as Doom's power grows (0 = first spell, 2 = strongest, 3 = god).
  function setPower(level) {
    powerLevel = Math.max(0, Math.min(3, level | 0));
    const col = TIER_COLORS[powerLevel];
    idleGlowMat.color.set(col);
    flashMat.color.set(powerLevel === 3 ? 0xfff0c0 : col);
    palmLight.color.set(powerLevel === 3 ? 0xffdf9a : col);
    glowDim.color.set(col);
    glow.color.set(col);
    idleGlow.scale.setScalar(0.42 + powerLevel * 0.09);
  }

  function setGodMode(on) {
    godMode = on;
    group.scale.setScalar(on ? 1.1 : 1);
    setPower(on ? 3 : powerLevel);
    godMat.opacity = on ? 0.45 : 0;
    gunmetal.emissive.set(on ? 0x4a3208 : 0x000000);
    steel.emissive.set(on ? 0x5c3d0a : 0x000000);
    gold.emissive.set(on ? 0x6b4300 : 0x000000);
    for (const m of [gunmetal, steel, gold]) {
      m.emissiveIntensity = on ? 0.7 : 0;
      m.needsUpdate = true;
    }
  }

  function addLook(dx, dy) {
    lookX += dx;
    lookY += dy;
  }

  function getMuzzleWorld(target) {
    muzzle.getWorldPosition(target);
    return target;
  }

  setPower(0);
  return { group, muzzle, update, fire, addLook, getMuzzleWorld, setGodMode, setPower };
}
