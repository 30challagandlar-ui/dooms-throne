// One-time patch: makes Doom cast spells from his gauntlet, and makes the
// spells grow stronger as his power grows.
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'src/game/game.js';
let src = readFileSync(file, 'utf8');

function rep(a, b) {
  if (!src.includes(a)) throw new Error('Pattern not found: ' + a.slice(0, 60));
  src = src.replace(a, b);
}

rep(
`const FIRE_INTERVAL = 0.15;
const FIRE_INTERVAL_GOD = 0.115;`,
`const FIRE_INTERVAL_GOD = 0.115;

// Doom's spells grow stronger as his power grows. Each tier is a new spell.
const MAGIC_TIERS = [
  { name: 'ARC BOLT', minPower: 0, interval: 0.15, dmg: 14, crit: 24, splash: 0, splashDmg: 0, burst: 8, color: 0x8dffc8 },
  { name: 'HEX BLAST', minPower: 34, interval: 0.132, dmg: 19, crit: 31, splash: 1.5, splashDmg: 8, burst: 11, color: 0xd8ff9a },
  { name: 'SOULFIRE', minPower: 67, interval: 0.118, dmg: 26, crit: 40, splash: 2.2, splashDmg: 14, burst: 13, color: 0xffc45c },
];
const GOD_TIER = { name: 'GODBLAST', interval: FIRE_INTERVAL_GOD, dmg: 48, crit: 72, splash: 3.3, splashDmg: 26, burst: 18, color: 0xffe6a8 };`
);

if (src.split(`    this.power = 0;\n    this.kills = 0;`).length !== 3) throw new Error('power/kills pattern count');
src = src.replaceAll(
`    this.power = 0;
    this.kills = 0;`,
`    this.power = 0;
    this.magicTierLevel = 0;
    this.kills = 0;`
);

rep(
`  updatePowerHud() {
    const pct = this.god ? 100 : Math.max(0, Math.min(100, this.power));
    this.ui.powerFill.style.width = \`\${pct}%\`;
    this.ui.powerText.textContent = this.god ? 'GOD' : \`\${Math.floor(pct)}%\`;
    this.ui.powerBar.setAttribute('aria-valuenow', String(Math.floor(pct)));
  }`,
`  magicTierIndex() {
    if (this.player.god) return MAGIC_TIERS.length;
    let idx = 0;
    for (let i = 0; i < MAGIC_TIERS.length; i++) {
      if (this.power >= MAGIC_TIERS[i].minPower) idx = i;
    }
    return idx;
  }

  magicTier() {
    const idx = this.magicTierIndex();
    return idx >= MAGIC_TIERS.length ? GOD_TIER : MAGIC_TIERS[idx];
  }

  updatePowerHud() {
    const pct = this.god ? 100 : Math.max(0, Math.min(100, this.power));
    this.ui.powerFill.style.width = \`\${pct}%\`;
    this.ui.powerText.textContent = this.god ? 'GOD' : \`\${Math.floor(pct)}%\`;
    this.ui.powerBar.setAttribute('aria-valuenow', String(Math.floor(pct)));
    if (!this.god) this.ui.powerLabel.textContent = \`POWER · \${this.magicTier().name}\`;
  }`
);

rep(
`    this.doom.root.visible = false;
    this.weapon.setGodMode(false);
    this.weapon.group.visible = true;`,
`    this.doom.root.visible = false;
    this.weapon.setGodMode(false);
    this.weapon.setPower(0);
    this.weapon.group.visible = true;`
);

rep(
`  doNova() {
    const p = this.player;
    const god = p.god;
    const radius = god ? 14 : 5.8;
    const dmg = god ? 180 : 62;`,
`  doNova() {
    const p = this.player;
    const god = p.god;
    const level = this.magicTierIndex();
    const radius = god ? 14 : 5.8 + level * 0.7;
    const dmg = god ? 180 : 62 + level * 12;`
);

const shotStart = src.indexOf('  fireShot() {');
const shotEnd = src.indexOf('  damageEnemy(enemy, amount, crit, hitPoint, silent = false) {');
if (shotStart < 0 || shotEnd < 0 || shotEnd < shotStart) throw new Error('fireShot markers not found');
const newShot = `  fireShot() {
    const p = this.player;
    const god = p.god;
    const tier = this.magicTier();
    const level = this.magicTierIndex();
    this.stats.shotsFired++;
    this.fireCooldown = tier.interval;
    this.weapon.fire();
    this.audio.shoot();
    this.recoilPitch += god ? 0.017 : 0.014;
    this.addShake(god ? 0.07 : 0.055);

    // Aim with the current yaw/pitch so shots match the crosshair on this frame.
    const origin = new THREE.Vector3(p.pos.x, p.eyeHeight + (god ? Math.sin(this.time * 1.3) * 0.05 : 0), p.pos.z);
    const aimPitch = p.pitch + this.recoilPitch;
    const cp = Math.cos(aimPitch);
    const dir = new THREE.Vector3(-Math.sin(p.yaw) * cp, Math.sin(aimPitch), -Math.cos(p.yaw) * cp).normalize();
    const spread = Math.hypot(p.vel.x, p.vel.y) > 1.2 ? 0.006 : 0.0025;
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();
    const muzzle = this.weapon.getMuzzleWorld(new THREE.Vector3());
    const color = tier.color;

    const targets = [];
    for (const e of this.enemies) {
      if (!e.canBeHit()) continue;
      e.root.updateMatrixWorld(true);
      for (const m of e.hitMeshes) targets.push(m);
    }

    let hit = null;
    if (targets.length) {
      this.raycaster.set(origin, dir);
      this.raycaster.far = 48;
      const hits = this.raycaster.intersectObjects(targets, false);
      if (hits.length) hit = hits[0];
    }

    if (hit) {
      const enemy = this.enemies.find((e) => e.alive && e.hitMeshes.includes(hit.object));
      if (!enemy) return;
      this.stats.shotsHit++;
      const crit = hit.object.userData.part === 'head';
      const dmg = crit ? tier.crit : tier.dmg;
      const critColor = god ? [0xffe6a8, 0xffffff, 0x9dffd0] : [color, 0xffffff, 0xf6dfa4];

      this.effects.spawnTracer(muzzle, hit.point, color);
      this.effects.spawnBurst(hit.point, {
        count: crit ? tier.burst + 4 : tier.burst,
        colors: critColor,
        speed: god ? 7 : crit ? 5.2 : 3.8 + level * 0.4,
        size: god ? 0.65 : crit ? 0.5 : 0.4 + level * 0.05,
        life: 0.45,
        gravity: -2.5,
        drag: 3,
        dir: dir.clone().multiplyScalar(-0.16),
      });
      this.effects.spawnFlash(hit.point, god ? 0xffe3a0 : color, god ? 24 : crit ? 14 : 8 + level * 3, 0.12);

      // Stronger spells burst on impact and burn nearby enemies.
      if (tier.splash > 0) {
        this.effects.spawnRing({ x: hit.point.x, z: hit.point.z }, { color, maxRadius: tier.splash + 0.1, duration: god ? 0.38 : 0.3, thickness: god ? 0.07 : 0.05, startRadius: 0.2 });
        if (god) {
          this.effects.spawnBurst(hit.point, { count: 16, colors: [0xffe6a8, 0x9dffd0, 0xffffff], speed: 8, size: 0.6, life: 0.55, gravity: -3, drag: 2.6 });
        }
        for (const other of [...this.enemies]) {
          if (other === enemy || !other.alive) continue;
          const od = Math.hypot(other.basePos.x - hit.point.x, other.basePos.z - hit.point.z);
          if (od <= tier.splash) {
            const chest = new THREE.Vector3(other.basePos.x, other.def.tagHeight * 0.58, other.basePos.z);
            this.damageEnemy(other, tier.splashDmg, false, chest, true);
          }
        }
      }

      this.spawnDamageNumber(hit.point, dmg, crit);
      this.showHitmarker(crit);
      this.audio.hit(crit);
      this.audio.doomHit();
      this.damageEnemy(enemy, dmg, crit, null, false);
    } else {
      this.effects.spawnTracer(muzzle, origin.clone().addScaledVector(dir, god ? 36 : 28), color);
    }
  }

`;
src = src.slice(0, shotStart) + newShot + src.slice(shotEnd);

rep(
`  killEnemy(enemy) {`,
`  checkPowerUpgrade() {
    const idx = this.magicTierIndex();
    if (idx <= this.magicTierLevel || idx >= MAGIC_TIERS.length) return;
    this.magicTierLevel = idx;
    this.weapon.setPower(idx);
    const tier = MAGIC_TIERS[idx];
    this.showPhaseBanner('YOUR POWER GROWS', \`\${tier.name} UNLOCKED\`);
    this.showSubtitle('DOCTOR DOOM', \`My magic sharpens. \${tier.name}!\`, 2.2);
    this.audio.cast();
    const p = this.player;
    this.effects.spawnRing({ x: p.pos.x, z: p.pos.z }, { color: tier.color, maxRadius: 3.2, duration: 0.6, thickness: 0.07, startRadius: 0.3 });
    this.effects.spawnBurst(new THREE.Vector3(p.pos.x, p.eyeHeight - 0.6, p.pos.z), { count: 22, colors: [tier.color, 0xffffff], speed: 4.5, size: 0.5, life: 0.7, gravity: -2 });
  }

  killEnemy(enemy) {`
);

rep(
`    if (!this.god) {
      this.power = Math.min(100, this.power + 100 / TOTAL_ASCENSION_ENEMIES);
      this.updatePowerHud();
    }`,
`    if (!this.god) {
      this.power = Math.min(100, this.power + 100 / TOTAL_ASCENSION_ENEMIES);
      this.updatePowerHud();
      this.checkPowerUpgrade();
    }`
);

writeFileSync(file, src);
console.log('Patched', file);
