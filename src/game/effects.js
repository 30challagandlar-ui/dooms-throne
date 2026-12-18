import * as THREE from 'three';

const MAX_PARTICLES = 700;

export class Effects {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.particles = [];
    this.rings = [];
    this.telegraphs = [];
    this.bolts = [];
    this.smokes = [];
    this.flashes = [];
    this.tracers = [];

    // ---------- Glow particle system ----------
    this.pos = new Float32Array(MAX_PARTICLES * 3);
    this.col = new Float32Array(MAX_PARTICLES * 3);
    this.size = new Float32Array(MAX_PARTICLES);
    this.alpha = new Float32Array(MAX_PARTICLES);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        uniform float uScale;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uScale * (300.0 / max(0.1, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.5, 0.0, d);
          core = core * core + smoothstep(0.18, 0.0, d) * 0.7;
          gl_FragColor = vec4(vColor * core * 1.8, core * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.pointsMat = mat;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    this.geo = geo;

    this.smokeGroup = new THREE.Group();
    scene.add(this.smokeGroup);
  }

  setViewport(height, pixelRatio) {
    this.pointsMat.uniforms.uScale.value = (height * pixelRatio) / 900;
  }

  spawnBurst(pos, opts = {}) {
    const {
      count = 18,
      colors = [0x7dffbf, 0xd8ffe9, 0x2bd17f],
      speed = 5,
      spread = 1,
      size = 0.5,
      life = 0.7,
      gravity = -4,
      drag = 2.2,
      dir = null,
      upBias = 0.4,
    } = opts;
    const colorObjs = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      let vx = Math.sin(phi) * Math.cos(theta);
      let vy = Math.cos(phi) + upBias;
      let vz = Math.sin(phi) * Math.sin(theta);
      if (dir) {
        vx = dir.x + vx * spread;
        vy = dir.y + vy * spread;
        vz = dir.z + vz * spread;
      }
      const s = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        pos: pos.clone(),
        vel: new THREE.Vector3(vx * s, vy * s, vz * s),
        life: life * (0.55 + Math.random() * 0.6),
        maxLife: life,
        size: size * (0.5 + Math.random() * 0.9),
        color: colorObjs[Math.floor(Math.random() * colorObjs.length)],
        gravity,
        drag,
      });
    }
  }

  spawnTrail(pos, color = 0x6dffb0, size = 0.34) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5),
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      size: size * (0.5 + Math.random() * 0.6),
      color: new THREE.Color(color),
      gravity: 0,
      drag: 1.2,
    });
  }

  spawnSmoke(pos, count = 7, color = 0x1a3a2c, scale = 1.4) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.smoke,
        color,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 1.4, (Math.random() - 0.5) * 0.8));
      const s = scale * (0.6 + Math.random() * 0.9);
      sprite.scale.setScalar(s);
      this.smokeGroup.add(sprite);
      this.smokes.push({
        sprite,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 1.1, (Math.random() - 0.5) * 1.2),
        life: 0.7 + Math.random() * 0.6,
        maxLife: 1.3,
        grow: 0.8 + Math.random() * 0.8,
        baseScale: s,
        baseOpacity: 0.62,
      });
    }
  }

  createOrb(color = 0x6dffb0, size = 0.2) {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xeafff4, toneMapped: false });
    const core = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), coreMat);
    group.add(core);
    const glowMat = new THREE.SpriteMaterial({
      map: this.textures.glow,
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.setScalar(size * 8.5);
    group.add(glow);
    group.userData = { coreMat, glowMat, glow, core };
    return group;
  }

  disposeOrb(group) {
    if (!group) return;
    const d = group.userData || {};
    if (d.coreMat) d.coreMat.dispose();
    if (d.glowMat) d.glowMat.dispose();
    if (d.core && d.core.geometry) d.core.geometry.dispose();
  }

  spawnRing(pos, { color = 0x6dffb0, maxRadius = 6, duration = 0.5, thickness = 0.07, startRadius = 0.4, y = 0.07 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, thickness, 8, 72), mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(pos.x, y, pos.z);
    mesh.scale.setScalar(startRadius);
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, t: 0, duration, startRadius, maxRadius, geo: mesh.geometry });
  }

  spawnTelegraph(pos, radius, duration, onFire) {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.045, pos.z);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff8a3d,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const discGeo = new THREE.CircleGeometry(radius, 48);
    const disc = new THREE.Mesh(discGeo, mat);
    disc.rotation.x = -Math.PI / 2;
    group.add(disc);
    const ringGeo = new THREE.RingGeometry(radius * 0.88, radius, 56);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffb26b,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    group.add(ring);
    this.scene.add(group);
    this.telegraphs.push({ group, mat, ringMat, discGeo, ringGeo, t: 0, duration, onFire, radius });
  }

  spawnLightning(pos, radius = 1.8, color = 0x9dffd0) {
    const group = new THREE.Group();
    const points = [];
    const top = new THREE.Vector3(pos.x + (Math.random() - 0.5) * 1.2, 13.5, pos.z + (Math.random() - 0.5) * 1.2);
    const bottom = new THREE.Vector3(pos.x, 0, pos.z);
    const segs = 11;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = Math.sin(Math.PI * t) * 1.1;
      points.push(
        new THREE.Vector3(
          top.x + (bottom.x - top.x) * t + (Math.random() - 0.5) * jitter,
          top.y + (bottom.y - top.y) * t,
          top.z + (bottom.z - top.z) * t + (Math.random() - 0.5) * jitter
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const coreGeo = new THREE.TubeGeometry(curve, 24, 0.055, 6, false);
    const core = new THREE.Mesh(coreGeo, mat);
    group.add(core);
    const outerMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const outerGeo = new THREE.TubeGeometry(curve, 24, 0.19, 6, false);
    const outer = new THREE.Mesh(outerGeo, outerMat);
    group.add(outer);

    // branches
    for (let b = 0; b < 2; b++) {
      const start = points[3 + Math.floor(Math.random() * 4)];
      const bp = [start.clone()];
      for (let i = 1; i <= 4; i++) {
        bp.push(start.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2 * i, -0.7 * i, (Math.random() - 0.5) * 2.2 * i)));
      }
      const bc = new THREE.CatmullRomCurve3(bp);
      const bg = new THREE.TubeGeometry(bc, 10, 0.03, 5, false);
      const bm = new THREE.Mesh(bg, mat);
      group.add(bm);
    }
    this.scene.add(group);

    const light = new THREE.PointLight(0x8dffc9, 95, 16, 2);
    light.position.set(pos.x, 4.5, pos.z);
    this.scene.add(light);

    this.bolts.push({ group, mat, outerMat, light, t: 0, duration: 0.34, coreGeo, outerGeo, extraGeos: [] });
    // basic branch geometries cleaned up via traversal
  }

  spawnExplosion(pos, color = 0x6dffb0, scale = 1) {
    this.spawnBurst(pos, {
      count: Math.floor(26 * scale),
      colors: [color, 0xeafff4, 0x2bd17f],
      speed: 6.5 * scale,
      spread: 1,
      size: 0.7 * scale,
      life: 0.8,
      gravity: -3.5,
      drag: 2.4,
    });
    this.spawnRing({ x: pos.x, z: pos.z }, { color, maxRadius: 2.5 * scale, duration: 0.48, thickness: 0.06, startRadius: 0.25 });
    this.spawnFlash(pos, color, 35 * scale, 0.25);
  }

  spawnTracer(from, to, color = 0x8dffc8) {
    const dir = to.clone().sub(from);
    const len = dir.length();
    if (len < 0.05) return;
    const geo = new THREE.CylinderGeometry(0.012, 0.012, len, 5, 1, true);
    geo.translate(0, len / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.scene.add(mesh);
    this.tracers.push({ mesh, mat, geo, t: 0, duration: 0.09 });
  }

  spawnFlash(pos, color = 0x6dffb0, intensity = 30, duration = 0.22) {
    const light = new THREE.PointLight(color, intensity, 12, 2);
    light.position.copy(pos);
    this.scene.add(light);
    this.flashes.push({ light, t: 0, duration, intensity });
  }

  update(dt, time, camera) {
    // Particles
    let n = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.vel.multiplyScalar(Math.exp(-p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.03) {
        p.pos.y = 0.03;
        p.vel.y = Math.abs(p.vel.y) * 0.25;
      }
    }
    n = Math.min(this.particles.length, MAX_PARTICLES);
    for (let i = 0; i < n; i++) {
      const p = this.particles[i];
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      this.pos[i * 3] = p.pos.x;
      this.pos[i * 3 + 1] = p.pos.y;
      this.pos[i * 3 + 2] = p.pos.z;
      this.col[i * 3] = p.color.r;
      this.col[i * 3 + 1] = p.color.g;
      this.col[i * 3 + 2] = p.color.b;
      this.size[i] = p.size * (0.45 + 0.55 * a);
      this.alpha[i] = a;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;

    // Smoke sprites
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.smokeGroup.remove(s.sprite);
        s.sprite.material.dispose();
        this.smokes.splice(i, 1);
        continue;
      }
      const k = 1 - s.life / s.maxLife;
      s.sprite.position.addScaledVector(s.vel, dt);
      s.vel.multiplyScalar(Math.exp(-0.8 * dt));
      s.sprite.scale.setScalar(s.baseScale * (1 + k * s.grow));
      s.sprite.material.opacity = s.baseOpacity * Math.sin(Math.min(1, (1 - s.life / s.maxLife) * 1.0) * Math.PI) * 0.9 + 0.05;
    }

    // Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const p = r.t / r.duration;
      if (p >= 1) {
        this.scene.remove(r.mesh);
        r.geo.dispose();
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - p, 2.2);
      const radius = r.startRadius + (r.maxRadius - r.startRadius) * ease;
      r.mesh.scale.setScalar(radius);
      r.mat.opacity = (1 - p) * 0.95;
    }

    // Telegraphs
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.t += dt;
      const p = Math.min(1, t.t / t.duration);
      const pulse = 0.5 + 0.5 * Math.sin(time * 22);
      t.mat.opacity = 0.16 + 0.14 * pulse + p * 0.18;
      t.ringMat.opacity = 0.55 + 0.4 * pulse;
      t.group.scale.setScalar(0.72 + 0.28 * p);
      if (t.t >= t.duration) {
        this.scene.remove(t.group);
        t.discGeo.dispose();
        t.ringGeo.dispose();
        t.mat.dispose();
        t.ringMat.dispose();
        this.telegraphs.splice(i, 1);
        if (t.onFire) t.onFire(t.radius);
      }
    }

    // Lightning bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      const p = b.t / b.duration;
      if (p >= 1) {
        this.scene.remove(b.group);
        b.group.traverse((o) => {
          if (o.isMesh) {
            o.geometry.dispose();
          }
        });
        b.mat.dispose();
        b.outerMat.dispose();
        this.scene.remove(b.light);
        this.bolts.splice(i, 1);
        continue;
      }
      const flicker = 0.6 + 0.4 * Math.random();
      b.mat.opacity = (1 - p) * flicker;
      b.outerMat.opacity = (1 - p) * 0.28 * flicker;
      b.light.intensity = 95 * (1 - p) * flicker;
    }

    // Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.t += dt;
      const p = tr.t / tr.duration;
      if (p >= 1) {
        this.scene.remove(tr.mesh);
        tr.geo.dispose();
        tr.mat.dispose();
        this.tracers.splice(i, 1);
        continue;
      }
      tr.mat.opacity = (1 - p) * 0.9;
    }

    // Flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t += dt;
      const p = f.t / f.duration;
      if (p >= 1) {
        this.scene.remove(f.light);
        this.flashes.splice(i, 1);
        continue;
      }
      f.light.intensity = f.intensity * (1 - p) * (1 - p);
    }
  }

  clear() {
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.geo.dispose();
      r.mat.dispose();
    }
    this.rings.length = 0;
    for (const t of this.telegraphs) {
      this.scene.remove(t.group);
      t.discGeo.dispose();
      t.ringGeo.dispose();
      t.mat.dispose();
      t.ringMat.dispose();
    }
    this.telegraphs.length = 0;
    for (const b of this.bolts) {
      this.scene.remove(b.group);
      this.scene.remove(b.light);
      b.group.traverse((o) => o.isMesh && o.geometry.dispose());
      b.mat.dispose();
      b.outerMat.dispose();
    }
    this.bolts.length = 0;
    for (const f of this.flashes) this.scene.remove(f.light);
    this.flashes.length = 0;
    for (const tr of this.tracers) {
      this.scene.remove(tr.mesh);
      tr.geo.dispose();
      tr.mat.dispose();
    }
    this.tracers.length = 0;
    for (const s of this.smokes) {
      this.smokeGroup.remove(s.sprite);
      s.sprite.material.dispose();
    }
    this.smokes.length = 0;
    this.particles.length = 0;
  }
}
