// Keyboard, mouse, pointer-lock and touch controls.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.enabled = false;
    this.locked = false;
    this.hadLock = false;
    this.firing = false;
    this.lookDX = 0;
    this.lookDY = 0;
    this.lookScale = 0.0022;
    this.dashRequested = false;
    this.novaRequested = false;
    this.joyX = 0;
    this.joyY = 0;
    this.joyPointer = null;
    this.lookPointer = null;
    this.lastLookX = 0;
    this.lastLookY = 0;
    this.onPause = null;
    this.onMute = null;
    this.onFullscreen = null;
    this.onFirstTouch = null;

    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const smallTouch = 'ontouchstart' in window && Math.min(window.innerWidth, window.innerHeight) < 820;
    this.isTouch = Boolean(coarse || smallTouch);
    document.body.classList.toggle('touch-device', this.isTouch);
    if (this.isTouch) this.lookScale = 0.0042;

    this.bindKeyboard();
    this.bindMouse();
    if (this.isTouch) this.bindTouch();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(code);
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.dashRequested = true;
      if (code === 'KeyQ' || code === 'KeyE') this.novaRequested = true;
      if (code === 'Escape' || code === 'KeyP') {
        if (this.onPause) this.onPause();
      }
      if (code === 'KeyM' && this.onMute) this.onMute();
      if (code === 'KeyF' && this.onFullscreen) this.onFullscreen();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => this.clear());
  }

  bindMouse() {
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.isTouch || !this.enabled) return;
      if (e.button === 0) {
        this.firing = true;
        if (!this.locked) this.requestLock();
      } else if (e.button === 2) {
        this.novaRequested = true;
      }
      e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (this.isTouch || !this.enabled) return;
      if (this.locked) {
        this.lookDX += e.movementX || 0;
        this.lookDY += e.movementY || 0;
      } else if (e.buttons & 1) {
        // Fallback drag-look when pointer lock is not available.
        this.lookDX += e.movementX || 0;
        this.lookDY += e.movementY || 0;
      }
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const nowLocked = document.pointerLockElement === this.canvas;
      const wasLocked = this.locked;
      this.locked = nowLocked;
      if (nowLocked) {
        this.hadLock = true;
      } else if (wasLocked && this.enabled && this.hadLock) {
        this.firing = false;
        if (this.onPause) this.onPause();
      }
    });
    document.addEventListener('pointerlockerror', () => {
      this.locked = false;
    });
  }

  bindTouch() {
    const joy = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    const lookZone = document.getElementById('look-zone');
    const fireBtn = document.getElementById('btn-fire');
    const dashBtn = document.getElementById('btn-dash');
    const novaBtn = document.getElementById('btn-nova');

    const updateJoy = (e) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const max = rect.width * 0.34;
      const len = Math.hypot(dx, dy);
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      this.joyX = dx / max;
      this.joyY = dy / max;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };

    joy.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.joyPointer = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      updateJoy(e);
    });
    joy.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointer) return;
      e.preventDefault();
      updateJoy(e);
    });
    const endJoy = (e) => {
      if (e.pointerId !== this.joyPointer) return;
      this.joyPointer = null;
      this.joyX = 0;
      this.joyY = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);

    lookZone.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.lookPointer = e.pointerId;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
      lookZone.setPointerCapture(e.pointerId);
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointer) return;
      e.preventDefault();
      this.lookDX += (e.clientX - this.lastLookX) * 1.35;
      this.lookDY += (e.clientY - this.lastLookY) * 1.35;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    });
    const endLook = (e) => {
      if (e.pointerId !== this.lookPointer) return;
      this.lookPointer = null;
    };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);

    fireBtn.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.firing = true;
      fireBtn.classList.add('pressed');
      fireBtn.setPointerCapture(e.pointerId);
    });
    const endFire = (e) => {
      e.preventDefault();
      this.firing = false;
      fireBtn.classList.remove('pressed');
    };
    fireBtn.addEventListener('pointerup', endFire);
    fireBtn.addEventListener('pointercancel', endFire);
    fireBtn.addEventListener('lostpointercapture', () => {
      this.firing = false;
      fireBtn.classList.remove('pressed');
    });

    dashBtn.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.dashRequested = true;
      dashBtn.classList.add('pressed');
      dashBtn.setPointerCapture(e.pointerId);
    });
    const endDash = () => dashBtn.classList.remove('pressed');
    dashBtn.addEventListener('pointerup', endDash);
    dashBtn.addEventListener('pointercancel', endDash);

    if (novaBtn) {
      novaBtn.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.novaRequested = true;
        novaBtn.classList.add('pressed');
        novaBtn.setPointerCapture(e.pointerId);
      });
      const endNova = () => novaBtn.classList.remove('pressed');
      novaBtn.addEventListener('pointerup', endNova);
      novaBtn.addEventListener('pointercancel', endNova);
      novaBtn.addEventListener('lostpointercapture', endNova);
    }
  }

  requestLock() {
    if (this.isTouch) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch {
      // Pointer lock is optional. Drag-look still works.
    }
  }

  exitLock() {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore.
      }
    }
  }

  consumeLook() {
    const dx = this.lookDX;
    const dy = this.lookDY;
    this.lookDX = 0;
    this.lookDY = 0;
    return { dx, dy };
  }

  consumeDash() {
    if (this.dashRequested) {
      this.dashRequested = false;
      return true;
    }
    return false;
  }

  consumeNova() {
    if (this.novaRequested) {
      this.novaRequested = false;
      return true;
    }
    return false;
  }

  getMove() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.isTouch) {
      x += this.joyX;
      y += -this.joyY;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  clear() {
    this.keys.clear();
    this.firing = false;
    this.joyX = 0;
    this.joyY = 0;
    this.joyPointer = null;
    this.lookPointer = null;
    this.dashRequested = false;
    this.novaRequested = false;
    const knob = document.getElementById('joystick-knob');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
    const fire = document.getElementById('btn-fire');
    if (fire) fire.classList.remove('pressed');
  }
}
