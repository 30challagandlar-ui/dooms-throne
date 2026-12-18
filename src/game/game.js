import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createAllTextures } from './textures.js';
import { createWorld } from './world.js';
import { Doom } from './doom.js';
import { Avenger } from './avengers.js';
import { createWeapon } from './weapon.js';
import { Effects } from './effects.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';

const PLAYER_RADIUS = 9.45;
const ENEMY_RADIUS = 9.05;
const FIRE_INTERVAL_GOD = 0.115;

// Doom's spells grow stronger as his power grows. Each tier is a new spell.
const MAGIC_TIERS = [
  { name: 'ARC BOLT', minPower: 0, interval: 0.15, dmg: 14, crit: 24, splash: 0, splashDmg: 0, burst: 8, color: 0x8dffc8 },
  { name: 'HEX BLAST', minPower: 34, interval: 0.132, dmg: 19, crit: 31, splash: 1.5, splashDmg: 8, burst: 11, color: 0xd8ff9a },
  { name: 'SOULFIRE', minPower: 67, interval: 0.118, dmg: 26, crit: 40, splash: 2.2, splashDmg: 14, burst: 13, color: 0xffc45c },
];
const GOD_TIER = { name: 'GODBLAST', interval: FIRE_INTERVAL_GOD, dmg: 48, crit: 72, splash: 3.3, splashDmg: 26, burst: 18, color: 0xffe6a8 };
const DASH_TIME = 0.18;
const DASH_COOLDOWN = 2.2;
const DASH_COOLDOWN_GOD = 1.05;
const DASH_SPEED = 16;
const DASH_SPEED_GOD = 19;
const PLAYER_SPEED = 5.3;
const PLAYER_SPEED_GOD = 7.0;
const NOVA_COOLDOWN = 6.0;
const NOVA_COOLDOWN_GOD = 3.2;
const ASCEND_DAY = 5;
const TOTAL_ASCENSION_ENEMIES = 14;

const DAY_WAVES = [
  ['captain', 'hawkeye'],
  ['ironman', 'widow'],
  ['thor', 'captain', 'hawkeye'],
  ['hulk', 'ironman', 'captain'],
  ['wanda', 'thor', 'hulk', 'ironman'],
];

const GOD_WAVES = [
  ['thor', 'hulk', 'ironman', 'wanda'],
  ['captain', 'hawkeye', 'widow', 'ironman', 'hulk'],
  ['thor', 'wanda', 'ironman', 'widow'],
  ['hulk', 'captain', 'thor', 'hawkeye', 'wanda'],
  ['ironman', 'thor', 'hulk', 'wanda', 'captain'],
];

const DAY_LINES = [
  'Captain America. Hawkeye. Earth sends its mascots.',
  'Stark and Romanoff. I have already calculated your defeat.',
  'The Odinson brings his hammer. I have something greater.',
  'The beast and the armored fool. This will be brief.',
  'The witch, the thunderer, the monster and the machine. Good. I need worthy fuel.',
];

const SPAWN_SPOTS = [
  [-4.2, -3.4],
  [4.2, -3.4],
  [0, -6.2],
  [-5.6, 1.2],
  [5.6, 1.2],
];

const els = (id) => document.getElementById(id);

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ui = {
      start: els('start-screen'),
      pause: els('pause-screen'),
      end: els('end-screen'),
      god: els('god-screen'),
      hud: els('hud'),
      playerPanel: els('player-panel'),
      playerTitle: els('player-title'),
      powerLabel: els('power-label'),
      powerText: els('power-text'),
      powerFill: els('power-fill'),
      powerBar: document.querySelector('.power-bar'),
      objectiveText: els('objective-text'),
      crosshair: els('crosshair'),
      hitmarker: els('hitmarker'),
      damageLayer: els('damage-layer'),
      damageFlash: els('damage-flash'),
      subtitle: els('subtitle'),
      phaseBanner: els('phase-banner'),
      enemyTags: els('enemy-tags'),
      playerFill: els('player-health-fill'),
      playerText: els('player-health-text'),
      playerBar: document.querySelector('.health-bar'),
      bossFill: els('boss-health-fill'),
      bossText: els('boss-health-text'),
      bossBar: document.querySelector('.boss-bar'),
      phaseLabel: els('boss-phase-label'),
      waveKicker: els('wave-kicker'),
      waveName: els('wave-name'),
      dashIndicator: els('dash-indicator'),
      dashFill: els('dash-fill'),
      novaIndicator: els('nova-indicator'),
      novaFill: els('nova-fill'),
      touchDash: els('btn-dash'),
      touchNova: els('btn-nova'),
      mute: els('btn-mute'),
      qualityNote: els('quality-note'),
      endCard: document.querySelector('.end-card'),
      endKicker: els('end-kicker'),
      endTitle: els('end-title'),
      endText: els('end-text'),
      statDays: els('stat-days'),
      statKills: els('stat-kills'),
      statGod: els('stat-god'),
      statAccuracy: els('stat-accuracy'),
    };

    this.qualityPref = 'auto';
    this.tier = 'high';
    this.quality = null;
    this.pixelRatio = 1;
    this.shadowSize = 0;
    this.time = 0;
    this.mode = 'menu';
    this.pauseGuard = 0;
    this.subtitleTimer = null;
    this.damageFlashTimer = null;
    this.fpsTime = 0;
    this.fpsFrames = 0;
    this.fpsWarmup = 2.0;
    this._lastHp = -1;

    // ---------- Renderer ----------
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // ---------- Scene ----------
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030807);
    this.scene.fog = new THREE.FogExp2(0x06110e, 0.02);

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 95);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(3, 2.2, 10);
    this.scene.add(this.camera);

    // Reflections from a tiny built-in scene. No image files are loaded.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const envRT = pmrem.fromScene(room, 0.04);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 0.48;
    room.dispose?.();
    pmrem.dispose();

    // ---------- Textures, world, actors ----------
    this.textures = createAllTextures(this.renderer);
    this.tier = this.qualityPref === 'auto' ? this.detectAutoTier() : this.qualityPref;

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.55, 0.72);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    const baseQuality = this.qualityFor(this.tier);
    this.world = createWorld(this.scene, this.renderer, this.textures, baseQuality);
    this.doom = new Doom(this.scene, this.textures);
    this.effects = new Effects(this.scene, this.textures);
    this.weapon = createWeapon(this.camera, this.textures);
    this.raycaster = new THREE.Raycaster();

    this.input = new Input(canvas);
    this.audio = new AudioEngine();
    this.muted = false;

    this.baseFov = this.input.isTouch ? 80 : 74;
    this.menuFov = this.input.isTouch ? 62 : 50;

    this.player = {
      pos: new THREE.Vector3(0, 0, 8.4),
      vel: new THREE.Vector2(),
      yaw: 0,
      pitch: 0,
      health: 100,
      maxHealth: 100,
      dashT: 0,
      dashCooldown: 0,
      dashDir: new THREE.Vector2(0, -1),
      invuln: 0,
      bobPhase: 0,
      eyeHeight: 1.7,
      novaCooldown: 0,
      god: false,
      lowSaid: false,
    };

    this.day = 1;
    this.godDay = 1;
    this.god = false;
    this.power = 0;
    this.magicTierLevel = 0;
    this.kills = 0;
    this.daysSurvived = 0;
    this.enemies = [];
    this.enemyProjectiles = [];
    this.waveActive = false;
    this.nextWaveTimer = 0;
    this.waveClearTimer = 0.7;
    this.waveTotalMax = 1;
    this.stats = { shotsFired: 0, shotsHit: 0 };
    this.elapsed = 0;
    this.fireCooldown = 0;
    this.recoilPitch = 0;
    this.dashFov = 0;
    this.shake = 0;
    this.endTimer = 0;
    this.endDuration = 1.1;
    this.menuAngle = 0.25;

    this.applyQuality(this.tier);
    this.bindUi();
    this.input.onPause = () => this.handlePauseKey();
    this.input.onMute = () => this.toggleMute();
    this.input.onFullscreen = () => this.toggleFullscreen();

    window.addEventListener('resize', () => {
      clearTimeout(this._resizeT);
      this._resizeT = setTimeout(() => this.applyQuality(this.tier), 120);
    });

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.mode === 'playing') this.pauseGame();
    });

    this.goMenu(true);
    this.tick = this.tick.bind(this);
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }

  // ---------- Quality ----------
  detectAutoTier() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const mem = navigator.deviceMemory || 4;
    const cores = navigator.hardwareConcurrency || 4;
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    if (coarse || small) return cores >= 6 && mem >= 4 ? 'medium' : 'lite';
    return cores >= 4 ? 'high' : 'medium';
  }

  qualityFor(tier) {
    const dpr = window.devicePixelRatio || 1;
    if (tier === 'high') {
      return { pixelRatio: Math.min(dpr, 2), shadowSize: 2048, shadows: true, bloom: true, bloomStrength: 0.55, bloomRadius: 0.55, bloomThreshold: 0.72, lights: 7, particles: 1, exposure: 1.12 };
    }
    if (tier === 'medium') {
      return { pixelRatio: Math.min(dpr, 1.5), shadowSize: 1024, shadows: true, bloom: true, bloomStrength: 0.46, bloomRadius: 0.5, bloomThreshold: 0.76, lights: 5, particles: 0.72, exposure: 1.1 };
    }
    return { pixelRatio: Math.min(dpr, 1), shadowSize: 512, shadows: false, bloom: false, bloomStrength: 0, bloomRadius: 0, bloomThreshold: 1, lights: 3, particles: 0.45, exposure: 1.08 };
  }

  applyQuality(tier) {
    const q = this.qualityFor(tier);
    this.tier = tier;
    this.quality = q;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.pixelRatio = pr;

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMappingExposure = q.exposure;
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);

    this.bloomPass.enabled = q.bloom;
    this.bloomPass.strength = q.bloomStrength;
    this.bloomPass.radius = q.bloomRadius;
    this.bloomPass.threshold = q.bloomThreshold;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const key = this.world.key;
    key.castShadow = q.shadows;
    if (this.shadowSize !== q.shadowSize) {
      this.shadowSize = q.shadowSize;
      key.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if (key.shadow.map) {
        key.shadow.map.dispose();
        key.shadow.map = null;
      }
      key.shadow.needsUpdate = true;
    }
    this.world.pointLights.forEach((p, i) => {
      p.light.visible = i < q.lights;
    });
    this.effects.setViewport(h, pr);
    this.updateQualityUi();
  }

  updateQualityUi() {
    document.querySelectorAll('.quality-switch button').forEach((b) => {
      b.classList.toggle('active', b.dataset.quality === this.qualityPref);
    });
    if (!this.ui.qualityNote) return;
    if (this.qualityPref === 'auto') {
      this.ui.qualityNote.textContent = `Auto picked ${this.tier.toUpperCase()} for this device. It steps down if the game slows.`;
    } else if (this.qualityPref === 'high') {
      this.ui.qualityNote.textContent = 'High adds sharp shadows, full glow, more lights and extra detail.';
    } else {
      this.ui.qualityNote.textContent = 'Lite turns off glow and shadows to save battery and run on weaker devices.';
    }
  }

  setQualityPreference(pref) {
    this.qualityPref = pref;
    const tier = pref === 'auto' ? this.detectAutoTier() : pref;
    this.fpsWarmup = 2.0;
    this.fpsTime = 0;
    this.fpsFrames = 0;
    this.applyQuality(tier);
  }

  monitorFps(dt) {
    if (this.qualityPref !== 'auto') return;
    if (this.fpsWarmup > 0) {
      this.fpsWarmup -= dt;
      return;
    }
    this.fpsTime += dt;
    this.fpsFrames++;
    if (this.fpsTime < 2.2) return;
    const fps = this.fpsFrames / this.fpsTime;
    this.fpsTime = 0;
    this.fpsFrames = 0;
    let next = this.tier;
    if (fps < 32 && this.tier === 'high') next = 'medium';
    else if (fps < 30 && this.tier === 'medium') next = 'lite';
    if (next !== this.tier) {
      this.fpsWarmup = 2.0;
      this.applyQuality(next);
    }
  }

  // ---------- UI ----------
  bindUi() {
    els('btn-start').addEventListener('click', () => this.startGame());
    els('btn-again').addEventListener('click', () => this.startGame());
    els('btn-end-menu').addEventListener('click', () => this.goMenu());
    els('btn-resume').addEventListener('click', () => this.resumeGame());
    els('btn-pause-restart').addEventListener('click', () => this.startGame());
    els('btn-pause-menu').addEventListener('click', () => this.goMenu());
    els('btn-reign').addEventListener('click', () => this.continueAsGod());
    els('btn-pause').addEventListener('click', () => this.handlePauseKey());
    els('btn-mute').addEventListener('click', () => this.toggleMute());
    els('btn-fullscreen').addEventListener('click', () => this.toggleFullscreen());
    if (!document.documentElement.requestFullscreen) els('btn-fullscreen').style.display = 'none';
    document.querySelectorAll('.quality-switch button').forEach((b) => {
      b.addEventListener('click', () => this.setQualityPreference(b.dataset.quality));
    });
  }

  handlePauseKey() {
    const now = performance.now();
    if (now < this.pauseGuard) return;
    if (this.mode === 'playing') this.pauseGame();
    else if (this.mode === 'paused') this.resumeGame();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.ui.mute.classList.toggle('muted', this.muted);
    this.ui.mute.setAttribute('aria-pressed', String(this.muted));
    this.ui.mute.title = this.muted ? 'Sound off (M)' : 'Sound on (M)';
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      const p = document.documentElement.requestFullscreen?.();
      if (p && p.catch) p.catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  }

  showSubtitle(speaker, text, duration = 3) {
    clearTimeout(this.subtitleTimer);
    this.ui.subtitle.innerHTML = `<b>${speaker}</b>${text}`;
    this.ui.subtitle.classList.add('show');
    this.subtitleTimer = setTimeout(() => this.ui.subtitle.classList.remove('show'), duration * 1000);
  }

  hideSubtitle() {
    clearTimeout(this.subtitleTimer);
    this.ui.subtitle.classList.remove('show');
  }

  showPhaseBanner(kicker, title) {
    const el = this.ui.phaseBanner;
    el.innerHTML = `<small>${kicker}</small>${title}`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  updatePlayerHud() {
    const p = this.player;
    const pct = Math.max(0, (p.health / p.maxHealth) * 100);
    this.ui.playerFill.style.width = `${pct}%`;
    this.ui.playerText.textContent = String(Math.ceil(Math.max(0, p.health)));
    this.ui.playerFill.classList.toggle('mid', pct <= 60 && pct > 28);
    this.ui.playerFill.classList.toggle('low', pct <= 28);
    this.ui.damageFlash.classList.toggle('low', p.health > 0 && pct <= 30);
    this.ui.playerBar.setAttribute('aria-valuenow', String(Math.ceil(p.health)));
    this.ui.playerBar.setAttribute('aria-valuemax', String(p.maxHealth));
  }

  magicTierIndex() {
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
    this.ui.powerFill.style.width = `${pct}%`;
    this.ui.powerText.textContent = this.god ? 'GOD' : `${Math.floor(pct)}%`;
    this.ui.powerBar.setAttribute('aria-valuenow', String(Math.floor(pct)));
    if (!this.god) this.ui.powerLabel.textContent = `POWER · ${this.magicTier().name}`;
  }

  updatePlayerIdentity() {
    const god = this.god;
    document.body.classList.toggle('god-mode', god);
    this.ui.playerPanel.classList.toggle('god', god);
    this.ui.playerTitle.textContent = god ? 'GOD-EMPEROR DOOM' : 'DOCTOR DOOM';
    this.ui.powerLabel.textContent = god ? 'GODHOOD · ETERNAL' : 'POWER · ASCENSION';
    this.ui.objectiveText.textContent = god ? 'Reign forever. They grow stronger. It will not help them.' : 'Break the Avengers. Become a god.';
  }

  aliveCount() {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }

  waveHealth() {
    let hp = 0;
    for (const e of this.enemies) if (e.alive) hp += Math.max(0, e.health);
    return hp;
  }

  updateWaveHud() {
    const alive = this.aliveCount();
    const kicker = this.god ? `GOD DAY ${this.godDay} · THE HEAVENS TREMBLE` : `DAY ${this.day} · EARTH'S MIGHTIEST HEROES`;
    this.ui.waveKicker.textContent = kicker;
    this.ui.waveName.textContent = 'THE AVENGERS';
    if (this.waveActive) {
      const pct = this.waveTotalMax > 0 ? clamp((this.waveHealth() / this.waveTotalMax) * 100, 0, 100) : 0;
      this.ui.bossFill.style.width = `${pct}%`;
      this.ui.phaseLabel.textContent = this.god ? 'YOUR POWER IS ABSOLUTE' : 'THEY GROW STRONGER EVERY DAY';
      this.ui.bossText.textContent = `${alive} ${alive === 1 ? 'ENEMY' : 'ENEMIES'}`;
      this.ui.bossBar.setAttribute('aria-valuenow', String(Math.floor(pct)));
    } else {
      this.ui.bossFill.style.width = '0%';
      this.ui.phaseLabel.textContent = 'NEXT WAVE INCOMING';
      this.ui.bossText.textContent = 'STANDBY';
      this.ui.bossBar.setAttribute('aria-valuenow', '0');
    }
  }

  updateNovaHud() {
    const god = this.player.god;
    const max = god ? NOVA_COOLDOWN_GOD : NOVA_COOLDOWN;
    const ready = 1 - clamp(this.player.novaCooldown / max, 0, 1);
    this.ui.novaFill.style.transform = `scaleX(${ready})`;
    this.ui.novaIndicator.classList.toggle('cooling', this.player.novaCooldown > 0);
    this.ui.touchNova.classList.toggle('cooling', this.player.novaCooldown > 0);
  }

  flashDamage() {
    const el = this.ui.damageFlash;
    clearTimeout(this.damageFlashTimer);
    el.classList.add('hit');
    this.damageFlashTimer = setTimeout(() => el.classList.remove('hit'), 160);
  }

  showHitmarker(crit) {
    const el = this.ui.hitmarker;
    el.classList.remove('show');
    el.classList.toggle('crit', crit);
    void el.offsetWidth;
    el.classList.add('show');
  }

  spawnDamageNumber(point, amount, crit) {
    const v = point.clone().project(this.camera);
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = `dmg-number${crit ? ' crit' : ''}`;
    el.textContent = crit ? `${amount}!` : String(amount);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.ui.damageLayer.appendChild(el);
    setTimeout(() => el.remove(), 760);
  }

  createEnemyTag(enemy) {
    const el = document.createElement('div');
    el.className = `enemy-tag${enemy.hero ? ' hero' : ''}`;
    el.innerHTML = `<span class="enemy-tag-name">${enemy.name}</span><span class="enemy-tag-bar"><i class="enemy-tag-fill"></i></span>`;
    this.ui.enemyTags.appendChild(el);
    enemy.tagEl = el;
    enemy.tagFill = el.querySelector('.enemy-tag-fill');
  }

  updateEnemyTags() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const v = this._tagVec || (this._tagVec = new THREE.Vector3());
    for (const e of this.enemies) {
      if (!e.tagEl) continue;
      if (!e.alive) {
        e.tagEl.style.display = 'none';
        continue;
      }
      v.set(e.basePos.x, e.def.tagHeight + (e.def.float || 0), e.basePos.z);
      v.project(this.camera);
      if (v.z > 1 || v.z < -1 || v.x < -1.25 || v.x > 1.25 || v.y < -1.25 || v.y > 1.25) {
        e.tagEl.style.display = 'none';
        continue;
      }
      e.tagEl.style.display = 'block';
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      e.tagEl.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
      if (e.tagFill) e.tagFill.style.width = `${clamp((e.health / e.maxHealth) * 100, 0, 100)}%`;
    }
  }

  // ---------- State changes ----------
  clearEnemies() {
    for (const e of this.enemies) e.dispose();
    this.enemies.length = 0;
    this.ui.enemyTags.innerHTML = '';
  }

  clearEnemyProjectiles() {
    for (const pr of this.enemyProjectiles) {
      this.scene.remove(pr.group);
      this.effects.disposeOrb(pr.group);
    }
    this.enemyProjectiles.length = 0;
  }

  resetFight() {
    this.clearEnemies();
    this.clearEnemyProjectiles();
    this.effects.clear();
    this.ui.damageLayer.innerHTML = '';
    this.ui.damageFlash.classList.remove('hit', 'low');
    this.ui.enemyTags.innerHTML = '';
    this.hideSubtitle();
    this.ui.phaseBanner.classList.remove('show');

    const p = this.player;
    p.pos.set(0, 0, 8.4);
    p.vel.set(0, 0);
    p.yaw = 0;
    p.pitch = 0;
    p.health = 100;
    p.maxHealth = 100;
    p.dashT = 0;
    p.dashCooldown = 0;
    p.invuln = 0;
    p.bobPhase = 0;
    p.eyeHeight = 1.7;
    p.novaCooldown = 0;
    p.god = false;
    p.lowSaid = false;
    p.godLowSaid = false;

    this.day = 1;
    this.godDay = 1;
    this.god = false;
    this.power = 0;
    this.magicTierLevel = 0;
    this.kills = 0;
    this.daysSurvived = 0;
    this.waveActive = false;
    this.nextWaveTimer = 1.5;
    this.waveClearTimer = 0.7;
    this.waveTotalMax = 1;
    this.stats = { shotsFired: 0, shotsHit: 0 };
    this.elapsed = 0;
    this.fireCooldown = 0;
    this.recoilPitch = 0;
    this.dashFov = 0;
    this.shake = 0;
    this.endTimer = 0;
    this.fpsWarmup = 2.0;
    this.fpsTime = 0;
    this.fpsFrames = 0;
    this._lastHp = -1;

    this.doom.root.visible = false;
    this.weapon.setGodMode(false);
    this.weapon.setPower(0);
    this.weapon.group.visible = true;
    this.input.clear();
    this.input.firing = false;
    this.ui.crosshair.classList.remove('firing');
    this.updatePlayerIdentity();
    this.updatePlayerHud();
    this.updatePowerHud();
    this.updateNovaHud();
    this.updateWaveHud();
    this.updateDashBar();
  }

  updateDashBar() {
    const p = this.player;
    const max = p.god ? DASH_COOLDOWN_GOD : DASH_COOLDOWN;
    const ready = 1 - clamp(p.dashCooldown / max, 0, 1);
    this.ui.dashFill.style.transform = `scaleX(${ready})`;
    this.ui.dashIndicator.classList.toggle('cooling', p.dashCooldown > 0);
    this.ui.touchDash.classList.toggle('cooling', p.dashCooldown > 0);
  }

  startGame() {
    this.audio.init();
    this.resetFight();
    this.mode = 'playing';
    this.input.enabled = true;
    this.pauseGuard = performance.now() + 250;
    this.ui.start.classList.add('hidden');
    this.ui.pause.classList.add('hidden');
    this.ui.end.classList.add('hidden');
    this.ui.god.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    if (!this.input.isTouch) this.input.requestLock();
    this.last = performance.now();
  }

  pauseGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.pauseGuard = performance.now() + 300;
    this.input.enabled = false;
    this.input.clear();
    this.input.firing = false;
    this.input.exitLock();
    this.ui.crosshair.classList.remove('firing');
    this.ui.pause.classList.remove('hidden');
  }

  resumeGame() {
    if (this.mode !== 'paused') return;
    this.audio.init();
    this.mode = 'playing';
    this.pauseGuard = performance.now() + 300;
    this.input.enabled = true;
    this.ui.pause.classList.add('hidden');
    if (!this.input.isTouch) this.input.requestLock();
    this.last = performance.now();
  }

  goMenu(first = false) {
    this.mode = 'menu';
    this.input.enabled = false;
    this.input.clear();
    this.input.firing = false;
    this.input.exitLock();
    this.clearEnemies();
    this.clearEnemyProjectiles();
    this.effects.clear();
    this.god = false;
    this.player.god = false;
    this.weapon.setGodMode(false);
    this.weapon.group.visible = false;
    this.doom.root.visible = true;
    this.doom.setPosition(0, -3.8);
    this.doom.reset();
    this.doom.lookAt(0, 12, 0, true);
    this.ui.hud.classList.add('hidden');
    this.ui.pause.classList.add('hidden');
    this.ui.end.classList.add('hidden');
    this.ui.god.classList.add('hidden');
    this.ui.start.classList.remove('hidden');
    this.ui.damageLayer.innerHTML = '';
    this.ui.damageFlash.classList.remove('hit', 'low');
    this.ui.phaseBanner.classList.remove('show');
    this.ui.endCard.classList.remove('defeat');
    document.body.classList.remove('god-mode');
    this.hideSubtitle();
    this.menuAngle = 0.25;
    this.camera.fov = this.menuFov;
    this.camera.updateProjectionMatrix();
    if (!first) this.last = performance.now();
  }

  triggerApotheosis() {
    const p = this.player;
    this.god = true;
    this.power = 100;
    p.god = true;
    p.maxHealth = 200;
    p.health = 200;
    p.novaCooldown = 0;
    p.eyeHeight = 2.3;
    p.vel.set(0, 0);
    p.invuln = 0.8;
    this.weapon.setGodMode(true);
    this.updatePlayerIdentity();
    this.updatePlayerHud();
    this.updatePowerHud();
    this.updateNovaHud();
    this.updateWaveHud();

    const pos = new THREE.Vector3(p.pos.x, 2.2, p.pos.z);
    this.effects.spawnRing({ x: pos.x, z: pos.z }, { color: 0xf6dfa4, maxRadius: 14, duration: 1.4, thickness: 0.14, startRadius: 0.5 });
    this.effects.spawnRing({ x: pos.x, z: pos.z }, { color: 0x9dffd0, maxRadius: 10, duration: 1.05, thickness: 0.08, startRadius: 0.4 });
    this.effects.spawnRing({ x: pos.x, z: pos.z }, { color: 0xffffff, maxRadius: 6, duration: 0.8, thickness: 0.05, startRadius: 0.3 });
    this.effects.spawnBurst(pos, { count: 70, colors: [0xf6dfa4, 0x9dffd0, 0xffffff], speed: 12, size: 0.9, life: 1.2, gravity: -1, drag: 1.8 });
    this.effects.spawnFlash(pos, 0xf6dfa4, 130, 0.6);
    this.addShake(1.0);
    this.audio.slam();
    this.audio.victory();

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const pt = new THREE.Vector3(Math.cos(a) * (3.5 + Math.random() * 3.5), 0, Math.sin(a) * (3.5 + Math.random() * 3.5));
      setTimeout(() => {
        if (this.mode !== 'god-reveal' && this.mode !== 'playing') return;
        this.effects.spawnLightning(pt, 1.6, 0xffe6a8);
        this.effects.spawnRing(pt, { color: 0xf6dfa4, maxRadius: 3.2, duration: 0.5, thickness: 0.07, startRadius: 0.3 });
        this.effects.spawnBurst(new THREE.Vector3(pt.x, 0.3, pt.z), { count: 20, colors: [0xf6dfa4, 0xffffff, 0x9dffd0], speed: 7, size: 0.6, life: 0.7, gravity: -5, drag: 2 });
      }, 250 + i * 160);
    }

    this.mode = 'god-reveal';
    this.pauseGuard = performance.now() + 400;
    this.input.enabled = false;
    this.input.clear();
    this.input.firing = false;
    this.input.exitLock();
    this.ui.crosshair.classList.remove('firing');
    this.ui.god.classList.remove('hidden');
    this.camera.position.set(p.pos.x, p.eyeHeight, p.pos.z);
    this.camera.rotation.set(p.pitch, p.yaw, 0);
    this.hideSubtitle();
  }

  continueAsGod() {
    if (this.mode !== 'god-reveal') return;
    this.audio.init();
    this.mode = 'playing';
    this.pauseGuard = performance.now() + 350;
    this.ui.god.classList.add('hidden');
    this.input.enabled = true;
    if (!this.input.isTouch) this.input.requestLock();
    this.godDay = 1;
    this.nextWaveTimer = 1.7;
    this.waveActive = false;
    this.waveClearTimer = 0.7;
    this.player.invuln = 0.6;
    this.updateWaveHud();
    this.fpsWarmup = 2.0;
    this.last = performance.now();
  }

  endGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'ending';
    this.endTimer = 1.15;
    this.endDuration = 1.15;
    this.input.enabled = false;
    this.input.clear();
    this.input.firing = false;
    this.input.exitLock();
    this.ui.crosshair.classList.remove('firing');
    this.clearEnemyProjectiles();
    this.audio.defeat();
    this.showSubtitle('DOCTOR DOOM', 'No... not like this...', 2.2);
  }

  showEndScreen() {
    this.mode = 'defeat';
    this.ui.endCard.classList.add('defeat');
    this.ui.endKicker.textContent = 'THE AVENGERS WIN';
    if (this.god) {
      const godDays = Math.max(0, this.daysSurvived - ASCEND_DAY);
      this.ui.endTitle.textContent = 'GODS CAN FALL';
      this.ui.endText.textContent = godDays > 0
        ? `You ruled as a god for ${godDays} god ${godDays === 1 ? 'day' : 'days'}, but the Avengers kept growing stronger. Your legend still burns.`
        : 'You became a god, but the Avengers kept growing stronger. Your legend still burns.';
    } else {
      this.ui.endTitle.textContent = 'THE THRONE FALLS';
      this.ui.endText.textContent = `The Avengers broke through on Day ${this.day}. Grow your power and return.`;
    }
    const acc = this.stats.shotsFired > 0 ? Math.round((this.stats.shotsHit / this.stats.shotsFired) * 100) : 0;
    this.ui.statDays.textContent = String(this.daysSurvived);
    this.ui.statKills.textContent = String(this.kills);
    this.ui.statGod.textContent = this.god ? 'YES' : 'NO';
    this.ui.statAccuracy.textContent = `${acc}%`;
    this.ui.end.classList.remove('hidden');
  }

  // ---------- Main loop ----------
  tick(now) {
    requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, Math.max(0.0001, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;

    if (this.mode === 'playing') {
      this.updatePlaying(dt);
    } else if (this.mode === 'menu') {
      this.updateMenu(dt);
    } else if (this.mode === 'god-reveal') {
      const p = this.player;
      this.camera.position.set(p.pos.x, p.eyeHeight + Math.sin(this.time * 0.9) * 0.03, p.pos.z);
      this.camera.rotation.set(p.pitch, p.yaw, 0);
    } else if (this.mode === 'ending') {
      this.updateEnding(dt);
    }

    if (this.mode !== 'paused') {
      this.world.update(dt, this.time);
      this.effects.update(dt, this.time, this.camera);
    }

    if (this.quality.bloom) this.composer.render();
    else this.renderer.render(this.scene, this.camera);

    if (this.mode === 'playing') this.monitorFps(dt);
  }

  updateMenu(dt) {
    this.menuAngle += dt * 0.05;
    const a = 0.3 + Math.sin(this.menuAngle) * 0.32;
    const rad = 10.7;
    const cx = Math.sin(a) * rad;
    const cz = Math.cos(a) * rad;
    this.camera.position.set(cx, 2.15 + Math.sin(this.time * 0.35) * 0.1, cz);
    this.camera.lookAt(-1.9, 2.05, -4.6);
    if (Math.abs(this.camera.fov - this.menuFov) > 0.05) {
      this.camera.fov = this.menuFov;
      this.camera.updateProjectionMatrix();
    }
    this.doom.lookAt(cx, cz, dt);
    this.doom.moveSpeed = 0;
    this.doom.update(dt, this.time);
  }

  moveToWorld(x, y, yaw) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return { x: x * c - y * s, y: -x * s - y * c };
  }

  clampToArena(pos, radius) {
    const r = Math.hypot(pos.x, pos.z);
    if (r > radius) {
      pos.x = (pos.x / r) * radius;
      pos.z = (pos.z / r) * radius;
    }
  }

  addShake(v) {
    this.shake = Math.min(1.35, Math.max(this.shake, v));
  }

  // ---------- Player update ----------
  updatePlaying(dt) {
    this.elapsed += dt;
    const p = this.player;
    const inp = this.input;
    const god = p.god;

    // Look
    const look = inp.consumeLook();
    p.yaw -= look.dx * inp.lookScale;
    p.pitch -= look.dy * inp.lookScale;
    p.pitch = Math.max(-1.05, Math.min(1.05, p.pitch));
    this.weapon.addLook(look.dx * inp.lookScale, look.dy * inp.lookScale);

    // Cooldowns
    const dashMax = god ? DASH_COOLDOWN_GOD : DASH_COOLDOWN;
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.novaCooldown = Math.max(0, p.novaCooldown - dt);

    if (inp.consumeNova() && p.novaCooldown <= 0) this.doNova();

    if (inp.consumeDash() && p.dashCooldown <= 0 && p.dashT <= 0) {
      const mv = inp.getMove();
      let dir = this.moveToWorld(mv.x, mv.y, p.yaw);
      if (Math.hypot(dir.x, dir.y) < 0.1) dir = { x: -Math.sin(p.yaw), y: -Math.cos(p.yaw) };
      const len = Math.hypot(dir.x, dir.y) || 1;
      p.dashDir.set(dir.x / len, dir.y / len);
      p.dashT = DASH_TIME;
      p.dashCooldown = dashMax;
      p.invuln = Math.max(p.invuln, DASH_TIME + 0.12);
      this.dashFov = 1;
      this.audio.dash();
      this.addShake(0.14);
      const col = god ? 0xffe6a8 : 0x8dffc8;
      this.effects.spawnRing(p.pos, { color: col, maxRadius: god ? 2.6 : 1.9, duration: 0.32, thickness: 0.04, startRadius: 0.2 });
      this.effects.spawnBurst(new THREE.Vector3(p.pos.x, p.eyeHeight - 0.6, p.pos.z), { count: god ? 18 : 12, speed: god ? 5 : 3.5, size: 0.38, life: 0.35, gravity: 0, colors: [col, 0xffffff] });
    }

    // Movement
    const mv = inp.getMove();
    let moving = false;
    const speed = god ? PLAYER_SPEED_GOD : PLAYER_SPEED;
    if (p.dashT > 0) {
      p.dashT -= dt;
      const ds = god ? DASH_SPEED_GOD : DASH_SPEED;
      p.pos.x += p.dashDir.x * ds * dt;
      p.pos.z += p.dashDir.y * ds * dt;
      moving = true;
    } else {
      const w = this.moveToWorld(mv.x, mv.y, p.yaw);
      const k = 1 - Math.exp(-11 * dt);
      p.vel.x += (w.x * speed - p.vel.x) * k;
      p.vel.y += (w.y * speed - p.vel.y) * k;
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.y * dt;
      moving = Math.hypot(p.vel.x, p.vel.y) > 0.7;
    }
    this.clampToArena(p.pos, PLAYER_RADIUS);

    // Levitation and health regeneration in god form
    const targetEye = god ? 2.3 : 1.7;
    p.eyeHeight += (targetEye - p.eyeHeight) * (1 - Math.exp(-6 * dt));
    if (god && p.health < p.maxHealth) {
      p.health = Math.min(p.maxHealth, p.health + 3 * dt);
      this.updatePlayerHud();
    }
    p.bobPhase += dt * (p.dashT > 0 ? 14 : 9.0) * (moving ? 1 : 0);
    const bob = Math.sin(p.bobPhase) * 0.032 * (moving ? 1 : 0);

    // Firing
    this.fireCooldown -= dt;
    if (inp.firing && this.fireCooldown <= 0) this.fireShot();
    this.ui.crosshair.classList.toggle('firing', inp.firing);

    // Enemies and projectiles
    this.updateEnemies(dt);
    this.updateEnemyProjectiles(dt);

    // Wave timing
    if (!this.waveActive) {
      if (this.nextWaveTimer > 0) {
        this.nextWaveTimer -= dt;
        if (this.nextWaveTimer <= 0 && this.mode === 'playing') this.spawnWave();
      }
    } else if (this.aliveCount() === 0) {
      this.waveClearTimer -= dt;
      if (this.waveClearTimer <= 0) {
        this.waveActive = false;
        this.onWaveCleared();
      }
    }

    // Camera
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const sh = this.shake * this.shake * 0.05;
    const sx = Math.sin(this.time * 67.3) * sh;
    const sy = Math.sin(this.time * 53.1 + 1.3) * sh;
    const sr = Math.sin(this.time * 41.7 + 2.1) * sh * 0.55;
    this.recoilPitch *= Math.exp(-11 * dt);
    const hover = god ? Math.sin(this.time * 1.3) * 0.05 : 0;
    this.camera.position.set(p.pos.x, p.eyeHeight + bob + hover + Math.sin(this.time * 31) * sh * 0.4, p.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(p.pitch + this.recoilPitch + sx, p.yaw + sy, sr);
    this.dashFov = Math.max(0, this.dashFov - dt * 4.5);
    const fov = this.baseFov + this.dashFov * 7 + (god ? 3 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.weapon.update(dt, this.time, { moving: moving && p.dashT <= 0 });
    this.updateDashBar();
    this.updateNovaHud();
    this.updateEnemyTags();

    if (god) {
      if (Math.random() < dt * 26) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.5 + Math.random() * 0.9;
        this.effects.spawnTrail(new THREE.Vector3(p.pos.x + Math.cos(a) * r, p.eyeHeight - 0.8 + Math.random() * 1.2, p.pos.z + Math.sin(a) * r), Math.random() < 0.5 ? 0xf6dfa4 : 0x9dffd0, 0.45);
      }
    }
  }

  // ---------- Waves ----------
  spawnWave() {
    const godWave = this.god;
    const types = godWave ? GOD_WAVES[(this.godDay - 1) % GOD_WAVES.length] : DAY_WAVES[Math.min(this.day - 1, DAY_WAVES.length - 1)];
    const hpMul = godWave ? 1.56 * (1 + 0.5 * this.godDay) : 1 + (this.day - 1) * 0.14;
    const dmgMul = godWave ? 1.48 * (1 + 0.16 * this.godDay) : 1 + (this.day - 1) * 0.12;
    const spdMul = godWave ? 1 + 0.025 * this.godDay : 1 + 0.03 * (this.day - 1);

    this.waveActive = true;
    this.waveClearTimer = 0.7;
    this.waveTotalMax = 1;
    let total = 0;

    types.forEach((type, i) => {
      const e = new Avenger(this.scene, this.textures, type, { hpMul, dmgMul, spdMul });
      const spot = SPAWN_SPOTS[i % SPAWN_SPOTS.length];
      const ox = (Math.random() - 0.5) * 0.8;
      const oz = (Math.random() - 0.5) * 0.7;
      const x = spot[0] + ox;
      const z = spot[1] + oz;
      e.setPos(x, z);
      e.lookAt(this.player.pos.x, this.player.pos.z, 0, true);
      e.attackTimer = 1.3 + Math.random() * 1.4;
      total += e.maxHealth;
      this.enemies.push(e);
      this.createEnemyTag(e);

      const base = new THREE.Vector3(x, 0, z);
      this.effects.spawnSmoke(new THREE.Vector3(x, 1.1, z), 9, 0x1c3a4a, 1.4);
      this.effects.spawnRing(base, { color: e.def.color, maxRadius: 2.1, duration: 0.55, thickness: 0.055, startRadius: 0.2 });
      this.effects.spawnBurst(new THREE.Vector3(x, 1.3, z), { count: 18, colors: [e.def.color, 0xffffff], speed: 4, size: 0.5, life: 0.55, gravity: 0.3 });
    });

    this.waveTotalMax = Math.max(1, total);
    this.updateWaveHud();
    this.audio.teleport();
    this.audio.cast();

    let line = null;
    if (!godWave) line = DAY_LINES[Math.min(this.day - 1, DAY_LINES.length - 1)];
    else if (this.godDay === 1) line = 'Heaven and Earth are mine. Let them come.';
    else if (this.godDay === 3) line = 'Stronger than yesterday. Still not enough.';
    if (line) this.showSubtitle('DOCTOR DOOM', line, 2.8);
  }

  onWaveCleared() {
    if (this.god) {
      const cleared = this.godDay;
      this.daysSurvived += 1;
      this.godDay += 1;
      this.player.health = this.player.maxHealth;
      this.player.novaCooldown = 0;
      this.updatePlayerHud();
      this.nextWaveTimer = 2.2;
      this.showPhaseBanner(`GOD DAY ${cleared} CLEARED`, 'YOUR REIGN CONTINUES');
      this.showSubtitle('DOCTOR DOOM', `God Day ${cleared} falls. Send stronger heroes.`, 2.4);
      this.audio.cast();
      this.updateWaveHud();
      return;
    }

    const cleared = this.day;
    this.daysSurvived += 1;
    if (cleared >= ASCEND_DAY || this.power >= 99.9) {
      this.triggerApotheosis();
      return;
    }

    this.day += 1;
    this.player.health = Math.min(this.player.maxHealth, this.player.health + 25);
    this.updatePlayerHud();
    this.nextWaveTimer = 2.2;
    this.showPhaseBanner(`DAY ${cleared} CLEARED`, 'THEY GROW STRONGER');
    this.showSubtitle('DOCTOR DOOM', `Day ${cleared} falls. Send stronger heroes.`, 2.4);
    this.effects.spawnRing({ x: this.player.pos.x, z: this.player.pos.z }, { color: 0x6dffb0, maxRadius: 2.4, duration: 0.6, thickness: 0.05, startRadius: 0.3 });
    this.effects.spawnBurst(new THREE.Vector3(this.player.pos.x, this.player.eyeHeight - 0.6, this.player.pos.z), { count: 16, colors: [0x6dffb0, 0xffffff], speed: 3.5, size: 0.45, life: 0.6, gravity: -2 });
    this.audio.cast();
    this.updateWaveHud();
  }

  // ---------- Enemy AI ----------
  updateEnemies(dt) {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        e.update(dt, this.time);
        if (e.deathT > 1.25) {
          e.dispose();
          this.enemies.splice(i, 1);
        }
        continue;
      }

      e.attackTimer -= dt;
      if (e.spawnT > 0.45) {
        const def = e.def;
        const melee = def.attack === 'melee';
        let dx = p.pos.x - e.basePos.x;
        let dz = p.pos.z - e.basePos.z;
        let dist = Math.hypot(dx, dz) || 0.001;
        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) {
          e.strafeTimer = 1.4 + Math.random() * 1.8;
          e.strafeDir = Math.random() < 0.5 ? -1 : 1;
        }

        let speed = e.speed;
        let mx = 0;
        let mz = 0;
        if (melee) {
          const stop = Math.max(1.4, def.range - 0.35);
          if (dist > stop) {
            mx = dx / dist;
            mz = dz / dist;
          } else {
            speed *= 0.35;
            mx = (-dz / dist) * e.strafeDir;
            mz = (dx / dist) * e.strafeDir;
          }
          if (e.action !== 'idle') {
            mx = 0;
            mz = 0;
          }
        } else {
          const desired = def.range;
          if (dist > desired + 0.8) {
            mx = dx / dist;
            mz = dz / dist;
          } else if (dist < desired - 1.5) {
            mx = -dx / dist;
            mz = -dz / dist;
          }
          const strafe = e.action === 'idle' ? 1 : 0;
          mx += (-dz / dist) * e.strafeDir * 0.65 * strafe;
          mz += (dx / dist) * e.strafeDir * 0.65 * strafe;
          if (e.action !== 'idle') {
            mx *= 0.15;
            mz *= 0.15;
          }
        }

        // Keep heroes from stacking on top of each other
        for (const o of this.enemies) {
          if (o === e || !o.alive) continue;
          const sx = e.basePos.x - o.basePos.x;
          const sz = e.basePos.z - o.basePos.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.001 && sd < e.radius + o.radius + 0.35) {
            mx += (sx / sd) * 0.9;
            mz += (sz / sd) * 0.9;
          }
        }
        const ml = Math.hypot(mx, mz);
        if (ml > 1) {
          mx /= ml;
          mz /= ml;
        }

        let nx = e.basePos.x + mx * speed * dt;
        let nz = e.basePos.z + mz * speed * dt;
        const nr = Math.hypot(nx, nz);
        if (nr > ENEMY_RADIUS) {
          nx = (nx / nr) * ENEMY_RADIUS;
          nz = (nz / nr) * ENEMY_RADIUS;
        }
        if (nz < -8.95) nz = -8.95;
        const pd = Math.hypot(nx - p.pos.x, nz - p.pos.z);
        const minD = e.radius + 0.55;
        if (pd < minD && pd > 0.001) {
          nx = p.pos.x + ((nx - p.pos.x) / pd) * minD;
          nz = p.pos.z + ((nz - p.pos.z) / pd) * minD;
        }

        e.setPos(nx, nz);
        e.lookAt(p.pos.x, p.pos.z, dt);
        e.moveSpeed = ml > 0.05 ? Math.min(1, speed / 2.4) : 0;

        const d2 = Math.hypot(p.pos.x - nx, p.pos.z - nz) || 0.001;
        if (e.attackTimer <= 0 && e.action === 'idle') {
          const trigger = melee ? def.range + 0.35 : def.range + 1.3;
          if (d2 <= trigger) this.startEnemyAttack(e);
          else e.attackTimer = 0.25;
        }
      } else {
        e.moveSpeed = 0;
      }
      e.update(dt, this.time);
    }
  }

  startEnemyAttack(e) {
    const def = e.def;
    e.attackTimer = def.cooldown * (0.88 + Math.random() * 0.35);
    const started = e.cast(def.windup, () => {
      if (this.mode !== 'playing' || !e.alive) return;
      this.resolveEnemyAttack(e);
    });
    if (!started) {
      e.attackTimer = 0.3;
      return;
    }
    if (def.attack === 'melee') {
      this.effects.spawnTelegraph(new THREE.Vector3(e.basePos.x, 0, e.basePos.z), def.meleeRadius, def.windup, null);
    }
  }

  resolveEnemyAttack(e) {
    const def = e.def;
    const p = this.player;
    const chestY = p.eyeHeight - 0.55;

    if (def.attack === 'melee') {
      const base = new THREE.Vector3(e.basePos.x, 0, e.basePos.z);
      const mr = def.meleeRadius;
      const heavy = e.type === 'hulk';
      this.effects.spawnRing(base, { color: def.color, maxRadius: mr, duration: 0.38, thickness: heavy ? 0.1 : 0.06, startRadius: 0.3 });
      if (heavy) {
        this.effects.spawnBurst(new THREE.Vector3(base.x, 0.25, base.z), { count: 32, colors: [def.color, 0xffffff, 0x6a4a2a], speed: 7.5, size: 0.6, life: 0.65, gravity: -6, drag: 2.2 });
        this.effects.spawnFlash(new THREE.Vector3(base.x, 0.8, base.z), def.color, 40, 0.25);
        this.addShake(0.65);
        this.audio.slam();
      } else {
        const fx = base.x + Math.sin(e.yaw) * 1.1;
        const fz = base.z + Math.cos(e.yaw) * 1.1;
        this.effects.spawnBurst(new THREE.Vector3(fx, 1.0, fz), { count: 12, colors: [def.color, 0xffffff], speed: 4.5, size: 0.35, life: 0.35, gravity: -2 });
        this.audio.hit(false);
      }
      const d = Math.hypot(p.pos.x - base.x, p.pos.z - base.z);
      if (d <= mr) this.enemyDamagePlayer(e.damage, base, heavy ? 2.0 : e.type === 'widow' ? 0.5 : 1.0);
      return;
    }

    const origin = new THREE.Vector3(
      e.basePos.x + Math.sin(e.yaw) * 0.55,
      def.tagHeight * 0.68 + (def.float || 0),
      e.basePos.z + Math.cos(e.yaw) * 0.55
    );
    const target = new THREE.Vector3(p.pos.x + p.vel.x * 0.12, chestY, p.pos.z + p.vel.y * 0.12);
    const baseDir = target.clone().sub(origin).normalize();

    if (def.attack === 'arrow') {
      this.createEnemyProjectile(e, origin, baseDir, def.projSpeed, def.color, 'arrow', e.damage);
      this.audio.shoot();
    } else {
      const count = def.count || 1;
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < count; i++) {
        const off = count > 1 ? (i / (count - 1) - 0.5) * def.fan : 0;
        const dir = baseDir.clone().applyAxisAngle(up, off);
        this.createEnemyProjectile(e, origin, dir, def.projSpeed, def.color, 'orb', e.damage);
      }
      this.audio.orb();
    }

    if (def.attack === 'lightning') {
      const st = p.pos.clone();
      const radius = 2.0;
      const dmg = e.damage * 1.15;
      const col = 0x8fd8ff;
      this.audio.cast();
      this.effects.spawnTelegraph(st, radius, 0.95, (r) => {
        this.effects.spawnLightning(st, r, col);
        this.effects.spawnRing(st, { color: col, maxRadius: r * 1.25, duration: 0.5, thickness: 0.08, startRadius: r * 0.3 });
        this.effects.spawnBurst(new THREE.Vector3(st.x, 0.3, st.z), { count: 34, colors: [col, 0xffffff, 0xd6f4ff], speed: 8, size: 0.6, life: 0.8, gravity: -7, drag: 2 });
        this.audio.lightning();
        this.addShake(0.5);
        if (this.mode === 'playing' && this.player.invuln <= 0 && this.player.dashT <= 0) {
          const d = Math.hypot(this.player.pos.x - st.x, this.player.pos.z - st.z);
          if (d < r * 0.92) this.enemyDamagePlayer(dmg, st.clone().setY(1.2), 0.5);
        }
      });
    }
  }

  createEnemyProjectile(owner, origin, dir, speed, color, kind, damage) {
    const orb = this.effects.createOrb(color, kind === 'arrow' ? 0.13 : 0.22);
    orb.position.copy(origin);
    this.scene.add(orb);
    this.enemyProjectiles.push({
      group: orb,
      owner,
      color,
      kind,
      damage,
      vel: dir.clone().normalize().multiplyScalar(speed),
      prev: origin.clone(),
      life: 6,
      trailTimer: 0,
    });
  }

  updateEnemyProjectiles(dt) {
    const p = this.player;
    const chestY = p.eyeHeight - 0.55;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const pr = this.enemyProjectiles[i];
      pr.life -= dt;
      pr.prev.copy(pr.group.position);
      pr.group.position.addScaledVector(pr.vel, dt);
      pr.trailTimer -= dt;
      if (pr.trailTimer <= 0) {
        pr.trailTimer = pr.kind === 'arrow' ? 0.022 : 0.035;
        this.effects.spawnTrail(pr.group.position, pr.color, pr.kind === 'arrow' ? 0.28 : 0.36);
      }
      const pos = pr.group.position;
      const dx = pos.x - pr.prev.x;
      const dy = pos.y - pr.prev.y;
      const dz = pos.z - pr.prev.z;
      const len2 = dx * dx + dy * dy + dz * dz || 1;
      let t = ((p.pos.x - pr.prev.x) * dx + (chestY - pr.prev.y) * dy + (p.pos.z - pr.prev.z) * dz) / len2;
      t = clamp(t, 0, 1);
      const cx = pr.prev.x + dx * t;
      const cy = pr.prev.y + dy * t;
      const cz = pr.prev.z + dz * t;
      const d = Math.hypot(cx - p.pos.x, cy - chestY, cz - p.pos.z);
      let remove = false;
      if (d < 0.68) {
        remove = true;
        const hitPos = new THREE.Vector3(cx, cy, cz);
        this.effects.spawnExplosion(hitPos, pr.color, pr.kind === 'arrow' ? 0.65 : 0.55);
        if (p.invuln <= 0 && p.dashT <= 0) this.enemyDamagePlayer(pr.damage, hitPos, 0.4);
      } else if (pos.y < 0.12) {
        remove = true;
        this.effects.spawnExplosion(new THREE.Vector3(pos.x, 0.08, pos.z), pr.color, 0.45);
      } else if (pos.length() > 19 || pr.life <= 0) {
        remove = true;
      }
      if (remove) {
        this.scene.remove(pr.group);
        this.effects.disposeOrb(pr.group);
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  enemyDamagePlayer(amount, sourcePos, knockback = 0.5) {
    let dmg = amount;
    if (this.god) dmg *= 0.35;
    this.damagePlayer(Math.max(1, Math.round(dmg)), sourcePos, knockback);
  }

  damagePlayer(amount, sourcePos, knockback = 0.5) {
    if (this.mode !== 'playing' || this.player.invuln > 0 || this.player.dashT > 0) return;
    const p = this.player;
    p.health = Math.max(0, p.health - amount);
    p.invuln = 0.55;
    this.addShake(0.65);
    this.audio.hurt();
    this.flashDamage();
    const dx = p.pos.x - sourcePos.x;
    const dz = p.pos.z - sourcePos.z;
    const len = Math.hypot(dx, dz) || 1;
    p.pos.x += (dx / len) * knockback;
    p.pos.z += (dz / len) * knockback;
    this.clampToArena(p.pos, PLAYER_RADIUS);
    this.updatePlayerHud();
    if (p.health > 0 && !p.lowSaid && !p.god && p.health <= 30) {
      p.lowSaid = true;
      this.showSubtitle('DOCTOR DOOM', 'Doom does not kneel!', 2.0);
    }
    if (p.health > 0 && p.god && p.health <= 70 && !p.godLowSaid) {
      p.godLowSaid = true;
      this.showSubtitle('DOCTOR DOOM', 'Even gods bleed. But I do not fall.', 2.2);
    }
    if (p.health <= 0) this.endGame();
  }

  // ---------- Doom's attacks ----------
  doNova() {
    const p = this.player;
    const god = p.god;
    const level = this.magicTierIndex();
    const radius = god ? 14 : 5.8 + level * 0.7;
    const dmg = god ? 180 : 62 + level * 12;
    p.novaCooldown = god ? NOVA_COOLDOWN_GOD : NOVA_COOLDOWN;
    this.addShake(god ? 0.9 : 0.55);
    this.audio.slam();
    if (god) this.audio.cast();

    const base = new THREE.Vector3(p.pos.x, 0, p.pos.z);
    const center = new THREE.Vector3(p.pos.x, p.eyeHeight - 0.3, p.pos.z);
    this.effects.spawnRing(base, { color: god ? 0xf6dfa4 : 0x8dffc8, maxRadius: radius, duration: god ? 0.85 : 0.55, thickness: god ? 0.14 : 0.1, startRadius: 0.5 });
    this.effects.spawnRing(base, { color: god ? 0x9dffd0 : 0xffffff, maxRadius: radius * 0.78, duration: god ? 0.7 : 0.45, thickness: god ? 0.08 : 0.05, startRadius: 0.4 });
    this.effects.spawnBurst(center, {
      count: god ? 58 : 32,
      colors: god ? [0xf6dfa4, 0x9dffd0, 0xffffff] : [0x8dffc8, 0xffffff, 0x2bd17f],
      speed: god ? 13 : 8,
      size: god ? 0.85 : 0.6,
      life: 0.9,
      gravity: god ? -1 : -4,
      drag: 2,
    });
    this.effects.spawnFlash(center, god ? 0xf6dfa4 : 0x8dffc8, god ? 110 : 50, 0.35);

    // The shockwave destroys nearby enemy attacks.
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const pr = this.enemyProjectiles[i];
      if (Math.hypot(pr.group.position.x - p.pos.x, pr.group.position.z - p.pos.z) <= radius + 1) {
        this.effects.spawnExplosion(pr.group.position, pr.color, 0.45);
        this.scene.remove(pr.group);
        this.effects.disposeOrb(pr.group);
        this.enemyProjectiles.splice(i, 1);
      }
    }

    for (const e of [...this.enemies]) {
      if (!e.alive) continue;
      const d = Math.hypot(e.basePos.x - p.pos.x, e.basePos.z - p.pos.z);
      if (d <= radius + e.radius * 0.3) {
        const chest = new THREE.Vector3(e.basePos.x, e.def.tagHeight * 0.58, e.basePos.z);
        if (god) {
          this.effects.spawnLightning(e.basePos.clone(), 1.4, 0x9dffd0);
          this.effects.spawnBurst(chest, { count: 20, colors: [0xf6dfa4, 0xffffff, 0x9dffd0], speed: 7, size: 0.7, life: 0.7, gravity: -2, drag: 2 });
        }
        this.damageEnemy(e, dmg, false, chest, true);
      }
    }
  }

  fireShot() {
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

  damageEnemy(enemy, amount, crit, hitPoint, silent = false) {
    if (!enemy.alive || this.mode !== 'playing') return;
    enemy.health -= amount;
    enemy.hit();
    if (hitPoint) this.spawnDamageNumber(hitPoint, Math.round(amount), crit);
    if (!silent) {
      this.showHitmarker(crit);
      this.audio.hit(crit);
      this.audio.doomHit();
    }
    if (enemy.health <= 0) {
      enemy.health = 0;
      this.killEnemy(enemy);
      return;
    }
    if (enemy.tagFill) enemy.tagFill.style.width = `${clamp((enemy.health / enemy.maxHealth) * 100, 0, 100)}%`;
    this.updateWaveHud();
  }

  checkPowerUpgrade() {
    const idx = this.magicTierIndex();
    if (idx <= this.magicTierLevel || idx >= MAGIC_TIERS.length) return;
    this.magicTierLevel = idx;
    this.weapon.setPower(idx);
    const tier = MAGIC_TIERS[idx];
    this.showPhaseBanner('YOUR POWER GROWS', `${tier.name} UNLOCKED`);
    this.showSubtitle('DOCTOR DOOM', `My magic sharpens. ${tier.name}!`, 2.2);
    this.audio.cast();
    const p = this.player;
    this.effects.spawnRing({ x: p.pos.x, z: p.pos.z }, { color: tier.color, maxRadius: 3.2, duration: 0.6, thickness: 0.07, startRadius: 0.3 });
    this.effects.spawnBurst(new THREE.Vector3(p.pos.x, p.eyeHeight - 0.6, p.pos.z), { count: 22, colors: [tier.color, 0xffffff], speed: 4.5, size: 0.5, life: 0.7, gravity: -2 });
  }

  killEnemy(enemy) {
    if (!enemy.alive) return;
    enemy.die();
    this.kills += 1;
    if (!this.god) {
      this.power = Math.min(100, this.power + 100 / TOTAL_ASCENSION_ENEMIES);
      this.updatePowerHud();
      this.checkPowerUpgrade();
    }
    const big = enemy.type === 'hulk';
    const chest = new THREE.Vector3(enemy.basePos.x, enemy.def.tagHeight * 0.58, enemy.basePos.z);
    this.effects.spawnExplosion(chest, enemy.def.color, big ? 1.35 : 0.85);
    this.effects.spawnRing({ x: enemy.basePos.x, z: enemy.basePos.z }, { color: enemy.def.color, maxRadius: big ? 5.2 : 2.6, duration: 0.55, thickness: 0.06, startRadius: 0.3 });
    this.effects.spawnBurst(chest, {
      count: big ? 34 : 22,
      colors: this.god ? [0xf6dfa4, 0xffffff, enemy.def.color] : [enemy.def.color, 0xffffff, 0xf6dfa4],
      speed: big ? 9 : 7,
      size: 0.6,
      life: 0.85,
      gravity: -4,
      drag: 2.2,
    });
    this.addShake(big ? 0.65 : 0.3);
    this.audio.slam();
    if (enemy.tagEl) enemy.tagEl.style.display = 'none';

    // Remove projectiles fired by this hero.
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const pr = this.enemyProjectiles[i];
      if (pr.owner === enemy) {
        this.effects.spawnExplosion(pr.group.position, pr.color, 0.35);
        this.scene.remove(pr.group);
        this.effects.disposeOrb(pr.group);
        this.enemyProjectiles.splice(i, 1);
      }
    }
    this.updateWaveHud();
  }

  updateEnding(dt) {
    const p = this.player;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const k = Math.min(1, 1 - Math.max(0, this.endTimer) / this.endDuration);
    this.camera.position.set(p.pos.x, p.eyeHeight - 1.05 * k, p.pos.z);
    this.camera.rotation.set(p.pitch - 0.18 * k, p.yaw, 0.36 * k);
    this.weapon.group.visible = false;
    for (const e of this.enemies) {
      e.moveSpeed = 0;
      e.update(dt, this.time);
    }
    this.endTimer -= dt;
    if (this.endTimer <= 0) this.showEndScreen();
  }
}
