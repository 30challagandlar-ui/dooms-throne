import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createWeapon(camera, textures) {
  const group = new THREE.Group();
  group.name = 'arc-gauntlet';
  camera.add(group);

  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x2b3634, metalness: 0.95, roughness: 0.3, envMapIntensity: 1.3 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8e9c98, metalness: 0.95, roughness: 0.26, envMapIntensity: 1.4 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1.0, roughness: 0.25, envMapIntensity: 1.4 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x141a18, metalness: 0.2, roughness: 0.8, envMapIntensity: 0.4 });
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
  add(box(0.19, 0.2, 0.56, 0.06), gunmetal, 0, 0, 0.02);
  const band1 = add(new THREE.TorusGeometry(0.115, 0.022, 8, 20), gold, 0, 0, 0.16);
  band1.scale.set(1.0, 1.05, 1);
  const band2 = add(new THREE.TorusGeometry(0.108, 0.02, 8, 20), gold, 0, 0, -0.12);
  band2.scale.set(1.0, 1.05, 1);

  // Hand gripping the cannon
  add(box(0.2, 0.2, 0.24, 0.06), steel, 0, 0.02, -0.26);
  for (let i = 0; i < 3; i++) {
    add(box(0.055, 0.16, 0.075, 0.02), gunmetal, -0.115, 0.02, -0.2 - i * 0.07, 0.1, 0, 0.25);
  }
  add(box(0.06, 0.15, 0.08, 0.02), gunmetal, 0.1, -0.05, -0.27, 0.2, 0, -0.3);

  // Arc cannon body
  add(box(0.2, 0.17, 0.5, 0.05), gunmetal, 0, 0.09, -0.5);
  add(box(0.16, 0.055, 0.34, 0.025), steel, 0, 0.19, -0.5);
  add(box(0.12, 0.04, 0.12, 0.02), gold, 0, 0.225, -0.36);
  add(new THREE.SphereGeometry(0.022, 10, 8), glow, 0, 0.25, -0.36);

  // Side energy rails
  for (const side of [-1, 1]) {
    add(box(0.028, 0.035, 0.38, 0.012), glowDim, side * 0.105, 0.09, -0.52);
    add(box(0.04, 0.1, 0.16, 0.02), gold, side * 0.11, 0.09, -0.3);
  }

  // Barrel
  const barrel = add(new THREE.CylinderGeometry(0.062, 0.078, 0.36, 14), steel, 0, 0.09, -0.86, Math.PI / 2);
  barrel.castShadow = false;
  add(new THREE.TorusGeometry(0.07, 0.022, 8, 20), gold, 0, 0.09, -1.02);
  add(new THREE.TorusGeometry(0.078, 0.018, 8, 20), gold, 0, 0.09, -0.72);
  add(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 12), glow, 0, 0.09, -1.035, Math.PI / 2);

  // Three focusing prongs around the muzzle
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const px = Math.cos(a) * 0.095;
    const py = 0.09 + Math.sin(a) * 0.095;
    add(box(0.035, 0.035, 0.24, 0.012), i === 0 ? gold : gunmetal, px, py, -0.96);
    add(box(0.028, 0.028, 0.07, 0.01), glow, px * 0.86, 0.09 + (py - 0.09) * 0.86, -1.075);
  }

  // Muzzle glow sprite
  const muzzle = new THREE.Group();
  muzzle.position.set(0, 0.09, -1.07);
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

  // Godhood aura: golden-green light that wraps the gauntlet.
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

  const muzzleLight = new THREE.PointLight(0x6dffb0, 0, 4.5, 2);
  muzzleLight.position.set(0, 0.1, -0.95);
  group.add(muzzleLight);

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
    flashTimer = 0.065;
    flashMat.opacity = 1;
    flash.scale.setScalar(0.75 + Math.random() * 0.35);
    flash.material.rotation = Math.random() * Math.PI * 2;
    muzzleLight.intensity = 9;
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
      basePos.z + k * 0.085
    );
    group.rotation.set(
      baseRot.x + k * 0.13 + swayY * 0.7,
      baseRot.y + swayX * 1.4,
      baseRot.z + swayX * 0.8 + bobX * 0.6
    );

    if (flashTimer > 0) {
      flashTimer -= dt;
      const p = Math.max(0, flashTimer / 0.065);
      flashMat.opacity = p;
      flash.scale.setScalar(0.55 + p * 0.55 + Math.random() * 0.18);
      muzzleLight.intensity = 9 * p;
      if (flashTimer <= 0) {
        flashMat.opacity = 0;
        muzzleLight.intensity = 0;
      }
    }
    idleGlow.material.opacity = 0.42 + 0.14 * Math.sin(time * 4.2);
    if (godMode) {
      godMat.opacity = 0.42 + 0.12 * Math.sin(time * 5.0);
      godGlow.scale.setScalar(2.0 + 0.18 * Math.sin(time * 3.1));
    }
  }

  function setGodMode(on) {
    godMode = on;
    group.scale.setScalar(on ? 1.1 : 1);
    idleGlow.material.color.set(on ? 0xffe6a8 : 0x5cffb0);
    flashMat.color.set(on ? 0xfff0c0 : 0x8dffc8);
    muzzleLight.color.set(on ? 0xffdf9a : 0x6dffb0);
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

  return { group, muzzle, update, fire, addLook, getMuzzleWorld, setGodMode };
}
