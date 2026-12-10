(() => {
  'use strict';

  /* ======================================================================
     Configuracion
     ====================================================================== */
  const CONFIG = {
    track: '/static/music/cancion.mp3',
    phrase: 'I love you',
    wishes: [
      'Deseo guardado. Que se cumpla, Jessica.',
      'Que este año te sorprenda para bien.',
      'Que nunca te falten luz, risa ni cariño.',
      'Pedido y escuchado. Feliz cumpleaños.',
    ],
  };

  /* ======================================================================
     Utilidades
     ====================================================================== */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const TAU = Math.PI * 2;
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const TOUCH = window.matchMedia('(pointer: coarse)').matches;

  const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  const state = { level: 0, bass: 0, mid: 0, high: 0, quality: 1 };
  const pointer = { x: -9999, y: -9999, nx: 0.5, ny: 0.5, active: false, type: 'mouse' };

  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.nx = e.clientX / window.innerWidth;
      pointer.ny = e.clientY / window.innerHeight;
      pointer.active = true;
      pointer.type = e.pointerType;
    },
    { passive: true }
  );
  document.documentElement.addEventListener('pointerleave', () => { pointer.active = false; });
  window.addEventListener('blur', () => { pointer.active = false; });

  /* ======================================================================
     Reloj central: un solo requestAnimationFrame y control de calidad
     ====================================================================== */
  const Ticker = (() => {
    const subs = [];
    const qualityListeners = [];
    let last = 0;
    let started = 0;
    let ema = 16.7;
    let slow = 0;

    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const time = now / 1000;
      for (let i = 0; i < subs.length; i++) subs[i](dt, time);

      if (time - started > 4) {
        ema = ema * 0.95 + dt * 1000 * 0.05;
        slow = ema > 28 ? slow + dt : Math.max(0, slow - dt * 0.5);
        if (slow > 2.5 && state.quality > 0.45) {
          state.quality = Math.max(0.45, state.quality - 0.25);
          slow = 0;
          qualityListeners.forEach((fn) => fn(state.quality));
        }
      }
      requestAnimationFrame(step);
    };

    return {
      add: (fn) => subs.push(fn),
      onQuality: (fn) => qualityListeners.push(fn),
      start: () =>
        requestAnimationFrame((t) => {
          last = t;
          started = t / 1000;
          step(t);
        }),
    };
  })();

  /* ======================================================================
     Lluvia tipografica "I love you"
     ====================================================================== */
  class Rain {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.w = 0;
      this.h = 0;
      this.flareValue = 0;
      this.drops = [];
      this.sprites = [];
      this.tiers = [
        { share: 0.28, size: [11, 14], speed: [20, 32], blur: 1.3, alpha: [0.08, 0.12], depth: 0.2, colors: ['#7c3aed', '#8b5cf6', '#9d6bf7'] },
        { share: 0.32, size: [15, 20], speed: [34, 54], blur: 0.5, alpha: [0.11, 0.18], depth: 0.45, colors: ['#a78bfa', '#b794f6', '#a855f7'] },
        { share: 0.26, size: [24, 33], speed: [62, 96], blur: 0, alpha: [0.17, 0.27], depth: 0.8, colors: ['#c4b5fd', '#d8b4fe', '#c084fc'] },
        { share: 0.14, size: [42, 68], speed: [120, 175], blur: 5.5, alpha: [0.24, 0.35], depth: 1.4, colors: ['#e9d5ff', '#e879f9', '#c084fc'] },
      ];
      this.fonts = [
        (px) => `italic 500 ${px}px "Cormorant Garamond", Georgia, serif`,
        (px) => `300 ${px}px Manrope, "Segoe UI", system-ui, sans-serif`,
      ];
      this.resize();
      this.buildSprites();
      this.populate();
      window.addEventListener('resize', () => this.onResize());
      if (document.fonts && document.fonts.load) {
        Promise.all([
          document.fonts.load('italic 500 24px "Cormorant Garamond"'),
          document.fonts.load('300 24px Manrope'),
        ])
          .then(() => {
            this.buildSprites();
            this.drops.forEach((d) => { d.sp = this.sprites[d.ti][d.vi]; });
            if (REDUCED) this.frame(0, 0);
          })
          .catch(() => {});
      }
      if (REDUCED) this.frame(0, 0);
    }

    resize() {
      this.dpr = TOUCH ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
    }

    onResize() {
      const prevDpr = this.dpr;
      this.resize();
      if (prevDpr !== this.dpr) this.buildSprites();
      this.populate();
      if (REDUCED) this.frame(0, 0);
    }

    makeSprite(px, fontIndex, color, blur) {
      const dpr = this.dpr;
      const scratch = document.createElement('canvas').getContext('2d');
      scratch.font = this.fonts[fontIndex](px * dpr);
      const textW = Math.ceil(scratch.measureText(CONFIG.phrase).width);
      const pad = Math.ceil((blur * 3 + 3) * dpr);
      const cw = textW + pad * 2;
      const ch = Math.ceil(px * dpr * 1.5) + pad * 2;
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const x = c.getContext('2d');
      x.font = this.fonts[fontIndex](px * dpr);
      x.textBaseline = 'middle';
      x.fillStyle = color;
      if (blur > 0) {
        const off = 4000;
        x.shadowColor = color;
        x.shadowBlur = blur * 2 * dpr;
        x.shadowOffsetX = off;
        x.fillText(CONFIG.phrase, pad - off, ch / 2);
        x.fillText(CONFIG.phrase, pad - off, ch / 2);
      } else {
        x.fillText(CONFIG.phrase, pad, ch / 2);
      }
      return { canvas: c, w: cw / dpr, h: ch / dpr };
    }

    buildSprites() {
      this.sprites = this.tiers.map((t) => {
        const list = [];
        t.colors.forEach((color) => {
          [0, 1].forEach((fi) => {
            const px = (t.size[0] + t.size[1]) / 2;
            list.push({ ...this.makeSprite(px, fi, color, t.blur), px });
          });
        });
        return list;
      });
    }

    populate() {
      const total = Math.round(clamp((this.w * this.h) / 17000, 26, 120) * state.quality * (TOUCH ? 0.6 : 1));
      this.drops = [];
      this.tiers.forEach((t, ti) => {
        const n = Math.max(3, Math.round(total * t.share));
        for (let i = 0; i < n; i++) this.drops.push(this.makeDrop(ti, true));
      });
    }

    makeDrop(ti, initial) {
      const t = this.tiers[ti];
      const vi = (Math.random() * this.sprites[ti].length) | 0;
      const sp = this.sprites[ti][vi];
      const d = {
        ti, vi, sp,
        vy: rand(t.speed[0], t.speed[1]),
        alpha: rand(t.alpha[0], t.alpha[1]),
        scale: rand(t.size[0], t.size[1]) / sp.px,
        phase: rand(0, TAU),
        swayA: rand(2, 9) * (0.4 + t.depth * 0.5),
        swayF: rand(0.25, 0.7),
        rot: rand(-0.035, 0.035),
        vx: 0,
      };
      d.x = d.home = rand(-sp.w * 0.3, this.w - sp.w * 0.7);
      d.y = initial ? rand(-sp.h, this.h) : -sp.h - rand(0, this.h * 0.3);
      return d;
    }

    flare() { this.flareValue = 1; }

    frame(dt, time) {
      if (TOUCH && !REDUCED) { this.acc = (this.acc || 0) + dt; if (this.acc < 1 / 30) return; dt = this.acc; this.acc = 0; }
      const { ctx, dpr } = this;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      const boost = REDUCED ? 0 : 1 + state.level * 0.55 + this.flareValue * 1.3;
      const lift = state.level * 0.3 + this.flareValue * 0.6;
      this.flareValue = Math.max(0, this.flareValue - dt * 0.45);
      const ox = pointer.nx - 0.5;
      const oy = pointer.ny - 0.5;
      const reach = 170;
      const interact = pointer.active && FINE && !REDUCED;

      for (const d of this.drops) {
        const t = this.tiers[d.ti];
        const sw = d.sp.w * d.scale;
        const sh = d.sp.h * d.scale;
        d.y += d.vy * boost * dt;

        let near = 0;
        if (interact) {
          const dx = d.x + sw / 2 - pointer.x;
          const dy = d.y + sh / 2 - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < reach) {
            near = 1 - dist / reach;
            d.vx += (dx / (dist || 1)) * near * 520 * dt;
          }
        }
        d.vx += (d.home - d.x) * 1.4 * dt;
        d.vx *= Math.pow(0.05, dt);
        d.x += d.vx * dt;

        if (d.y > this.h + 12) {
          d.y = -sh - rand(0, 160);
          d.x = d.home = rand(-sw * 0.3, this.w - sw * 0.7);
          d.vx = 0;
        }

        const sx = d.x + Math.sin(time * d.swayF + d.phase) * d.swayA - ox * t.depth * 28;
        const sy = d.y - oy * t.depth * 14;
        const r = d.rot * Math.sin(time * 0.5 + d.phase);
        const cs = Math.cos(r) * dpr;
        const sn = Math.sin(r) * dpr;
        ctx.globalAlpha = clamp(d.alpha * (1 + lift + near * 0.35), 0.08, 0.35);
        ctx.setTransform(cs, sn, -sn, cs, (sx + sw / 2) * dpr, (sy + sh / 2) * dpr);
        ctx.drawImage(d.sp.canvas, -sw / 2, -sh / 2, sw, sh);
      }
      ctx.globalAlpha = 1;
    }

    start() {
      if (!REDUCED) Ticker.add((dt, time) => this.frame(dt, time));
      Ticker.onQuality(() => this.populate());
    }
  }

  /* ======================================================================
     Particulas reactivas: polvo, petalos, estelas del puntero y fuegos
     ====================================================================== */
  class FX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = TOUCH ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      this.w = 0;
      this.h = 0;
      this.cache = {};
      this.parts = [];
      this.motes = [];
      this.petals = [];
      this.palette = ['#c084fc', '#e879f9', '#a855f7', '#f5d0fe', '#ffffff', '#d8b4fe'];
      this.petalTints = [
        ['#fdf4ff', '#e9d5ff'],
        ['#f5d0fe', '#c084fc'],
        ['#e9d5ff', '#a78bfa'],
        ['#fbcfe8', '#e879f9'],
      ];
      this.lastX = null;
      this.lastY = null;
      this.resize();
      this.seedAmbient();
      window.addEventListener('resize', () => this.resize());
      if (!REDUCED) this.bindPointer();
    }

    resize() {
      this.dpr = TOUCH ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
    }

    sprite(kind, color) {
      const key = kind + color;
      if (this.cache[key]) return this.cache[key];
      const S = 64;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const x = c.getContext('2d');
      const [r, g, b] = hexToRgb(color);
      const grad = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      if (kind === 'dot') {
        grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
        grad.addColorStop(0.28, `rgba(${r},${g},${b},0.55)`);
      } else {
        grad.addColorStop(0, `rgba(${r},${g},${b},0.6)`);
        grad.addColorStop(0.2, `rgba(${r},${g},${b},0.25)`);
      }
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = grad;
      x.fillRect(0, 0, S, S);
      if (kind === 'star') {
        const m = S / 2;
        const R = S * 0.46;
        const q = S * 0.035;
        x.fillStyle = '#ffffff';
        x.beginPath();
        x.moveTo(m, m - R);
        x.quadraticCurveTo(m + q, m - q, m + R, m);
        x.quadraticCurveTo(m + q, m + q, m, m + R);
        x.quadraticCurveTo(m - q, m + q, m - R, m);
        x.quadraticCurveTo(m - q, m - q, m, m - R);
        x.fill();
      }
      return (this.cache[key] = c);
    }

    petalSprite(i) {
      const key = 'petal' + i;
      if (this.cache[key]) return this.cache[key];
      const c = document.createElement('canvas');
      c.width = 48;
      c.height = 72;
      const x = c.getContext('2d');
      const [a, b] = this.petalTints[i % this.petalTints.length];
      const g = x.createLinearGradient(0, 0, 0, 72);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(24, 3);
      x.bezierCurveTo(47, 22, 44, 54, 24, 69);
      x.bezierCurveTo(4, 54, 1, 22, 24, 3);
      x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.5)';
      x.lineWidth = 1.2;
      x.beginPath();
      x.moveTo(24, 10);
      x.lineTo(24, 62);
      x.stroke();
      return (this.cache[key] = c);
    }

    seedAmbient() {
      const motes = Math.round((FINE ? 46 : TOUCH ? 12 : 26) * state.quality);
      this.motes = Array.from({ length: motes }, () => this.makeMote(true));
      const petals = Math.round((FINE ? 9 : TOUCH ? 3 : 5) * state.quality);
      this.petals = Array.from({ length: petals }, () => this.makePetal(true, false));
    }

    makeMote(initial) {
      return {
        x: rand(0, this.w),
        y: initial ? rand(0, this.h) : this.h + 10,
        r: rand(1.2, 3.2),
        vy: rand(-18, -5),
        sway: rand(6, 22),
        freq: rand(0.3, 1),
        phase: rand(0, TAU),
        a: rand(0.25, 0.75),
        vx: 0,
        color: pick(this.palette),
      };
    }

    makePetal(initial, burst) {
      return {
        x: rand(0, this.w),
        y: initial ? rand(-this.h * 0.2, this.h) : rand(-60, -10),
        size: rand(9, 17),
        vy: burst ? rand(60, 130) : rand(20, 42),
        sway: rand(18, 48),
        freq: rand(0.4, 0.9),
        phase: rand(0, TAU),
        rot: rand(0, TAU),
        vr: rand(-1, 1),
        a: rand(0.5, 0.9),
        tint: (Math.random() * 4) | 0,
        once: !!burst,
      };
    }

    bindPointer() {
      window.addEventListener(
        'pointermove',
        (e) => {
          if (e.pointerType === 'touch') return;
          if (this.lastX === null) {
            this.lastX = e.clientX;
            this.lastY = e.clientY;
            return;
          }
          const dx = e.clientX - this.lastX;
          const dy = e.clientY - this.lastY;
          const dist = Math.hypot(dx, dy);
          const n = Math.min(3, Math.floor(dist / 16));
          for (let i = 0; i < n && this.parts.length < 420 * state.quality; i++) {
            const k = (i + 1) / (n + 1);
            this.spawn({
              x: this.lastX + dx * k + rand(-4, 4),
              y: this.lastY + dy * k + rand(-4, 4),
              vx: dx * 1.6 + rand(-24, 24),
              vy: dy * 1.6 + rand(-24, 24) - 10,
              life: rand(0.5, 1.1),
              size: rand(6, 13),
              g: -14,
              drag: 2.2,
              kind: Math.random() < 0.35 ? 'star' : 'dot',
              color: pick(this.palette),
              spin: rand(-2, 2),
            });
          }
          if (dist > 4) {
            this.lastX = e.clientX;
            this.lastY = e.clientY;
          }
        },
        { passive: true }
      );
      window.addEventListener(
        'pointerdown',
        (e) => {
          this.burst(e.clientX, e.clientY, { n: 14, speed: [60, 170], size: [6, 12], life: [0.5, 0.9], ring: true });
        },
        { passive: true }
      );
    }

    spawn(p) {
      p.max = p.life;
      p.rot = p.rot || rand(0, TAU);
      p.seed = rand(0, TAU);
      this.parts.push(p);
    }

    burst(x, y, o = {}) {
      const n = Math.round((o.n || 24) * (0.5 + state.quality * 0.5));
      const speed = o.speed || [70, 240];
      const life = o.life || [0.8, 1.5];
      const size = o.size || [7, 15];
      const colors = o.colors || this.palette;
      for (let i = 0; i < n; i++) {
        const a = o.ring ? (i / n) * TAU : rand(0, TAU);
        const v = o.ring ? (speed[0] + speed[1]) / 2 : rand(speed[0], speed[1]);
        this.spawn({
          x, y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: rand(life[0], life[1]),
          size: rand(size[0], size[1]),
          g: o.g === undefined ? 40 : o.g,
          drag: o.drag || 1.7,
          kind: Math.random() < (o.star === undefined ? 0.45 : o.star) ? 'star' : 'dot',
          color: pick(colors),
          spin: rand(-3, 3),
        });
      }
    }

    fireworks(count) {
      for (let i = 0; i < count; i++) {
        setTimeout(() => {
          const x = rand(this.w * 0.18, this.w * 0.82);
          const y = rand(this.h * 0.14, this.h * 0.5);
          const colors = pick([
            ['#e879f9', '#f5d0fe', '#ffffff'],
            ['#a855f7', '#c084fc', '#ffffff'],
            ['#c084fc', '#e879f9', '#d8b4fe', '#ffffff'],
          ]);
          this.burst(x, y, { n: 56, speed: [90, 280], life: [1, 1.9], size: [8, 17], g: 150, drag: 1.5, colors, star: 0.5 });
          this.burst(x, y, { n: 20, speed: [150, 150], life: [0.9, 1.3], size: [6, 10], g: 80, drag: 1.2, colors, ring: true, star: 0.2 });
        }, i * 460);
      }
    }

    petalShower(count) {
      for (let i = 0; i < count; i++) {
        setTimeout(() => {
          if (this.petals.length < 70) this.petals.push(this.makePetal(false, true));
        }, i * 70);
      }
    }

    celebrate() {
      this.fireworks(REDUCED ? 1 : TOUCH ? 2 : 3);
      this.petalShower(REDUCED ? 6 : 26);
    }

    frame(dt, time) {
      if (TOUCH) { this.acc = (this.acc || 0) + dt; if (this.acc < 1 / 30) return; dt = this.acc; this.acc = 0; }
      const { ctx, dpr } = this;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

      const interact = pointer.active && FINE;
      ctx.globalCompositeOperation = 'lighter';

      for (const m of this.motes) {
        if (interact) {
          const dx = m.x - pointer.x;
          const dy = m.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 150) m.vx += (dx / (dist || 1)) * (1 - dist / 150) * 480 * dt;
        }
        m.vx *= Math.pow(0.08, dt);
        m.x += m.vx * dt + Math.sin(time * m.freq + m.phase) * m.sway * dt;
        m.y += m.vy * dt;
        if (m.y < -12 || m.x < -20 || m.x > this.w + 20) Object.assign(m, this.makeMote(false));
        const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + m.phase * 3);
        const size = m.r * 5.2;
        ctx.globalAlpha = m.a * tw;
        ctx.setTransform(dpr, 0, 0, dpr, m.x * dpr, m.y * dpr);
        ctx.drawImage(this.sprite('dot', m.color), -size / 2, -size / 2, size, size);
      }

      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.parts[i] = this.parts[this.parts.length - 1];
          this.parts.pop();
          continue;
        }
        const k = p.life / p.max;
        p.vx *= Math.max(0, 1 - p.drag * dt);
        p.vy = p.vy * Math.max(0, 1 - p.drag * dt) + p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        const tw = p.kind === 'star' ? 0.7 + 0.3 * Math.sin(p.life * 22 + p.seed) : 1;
        const size = p.size * (0.35 + 0.65 * k) * (p.kind === 'star' ? 2.4 : 2.2);
        const c = Math.cos(p.rot);
        const s = Math.sin(p.rot);
        ctx.globalAlpha = Math.min(1, Math.pow(k, 0.7)) * tw;
        ctx.setTransform(c * dpr, s * dpr, -s * dpr, c * dpr, p.x * dpr, p.y * dpr);
        ctx.drawImage(this.sprite(p.kind, p.color), -size / 2, -size / 2, size, size);
      }

      ctx.globalCompositeOperation = 'source-over';
      for (let i = this.petals.length - 1; i >= 0; i--) {
        const p = this.petals[i];
        p.y += p.vy * dt;
        p.x += Math.sin(time * p.freq + p.phase) * p.sway * dt;
        p.rot += p.vr * dt;
        if (p.y > this.h + 30) {
          if (p.once) {
            this.petals.splice(i, 1);
            continue;
          }
          p.y = rand(-60, -10);
          p.x = rand(0, this.w);
        }
        const flip = Math.cos(time * p.freq * 2.2 + p.phase);
        const c = Math.cos(p.rot);
        const s = Math.sin(p.rot);
        const sx = flip * p.size;
        const sy = p.size * 1.5;
        ctx.globalAlpha = p.a * 0.85;
        ctx.setTransform(c * dpr * sx / p.size, s * dpr * sx / p.size, -s * dpr, c * dpr, p.x * dpr, p.y * dpr);
        ctx.drawImage(this.petalSprite(p.tint), -p.size / 2, -sy / 2, p.size, sy);
      }
      ctx.globalAlpha = 1;
    }

    start() {
      if (REDUCED) return;
      Ticker.add((dt, time) => this.frame(dt, time));
      Ticker.onQuality(() => this.seedAmbient());
    }
  }

  /* ======================================================================
     Jardin de lirios: arte botanico procedural en SVG
     ====================================================================== */
  const Garden = (() => {
    const NS = 'http://www.w3.org/2000/svg';
    let UID = 0;

    const f = (n) => Math.round(n * 100) / 100;
    const mk = (name, attrs, parent) => {
      const n = document.createElementNS(NS, name);
      if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(n);
      return n;
    };
    const css = (n, o) => {
      for (const k in o) n.style.setProperty('--' + k, o[k]);
      return n;
    };

    const seg = (pts) => {
      let d = '';
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[i + 2] || p2;
        d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
      }
      return d;
    };
    const open = (pts) => `M${f(pts[0][0])} ${f(pts[0][1])}${seg(pts)}`;
    const closed = (left, right) => {
      const back = right.slice().reverse();
      return `M${f(left[0][0])} ${f(left[0][1])}${seg(left)}${seg(back)}Z`;
    };
    const plen = (pts) => {
      let s = 0;
      for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      return s;
    };
    const dashLen = (pts) => f(plen(pts) * 1.08 + 6);
    const poly = (pts) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L');

    const bz = (P, t) => {
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]];
    };
    const bzd = (P, t) => {
      const u = 1 - t;
      return [
        3 * u * u * (P[1][0] - P[0][0]) + 6 * u * t * (P[2][0] - P[1][0]) + 3 * t * t * (P[3][0] - P[2][0]),
        3 * u * u * (P[1][1] - P[0][1]) + 6 * u * t * (P[2][1] - P[1][1]) + 3 * t * t * (P[3][1] - P[2][1]),
      ];
    };

    const sparkle = (r) => `M0 ${f(-r)}Q0 0 ${f(r)} 0Q0 0 0 ${f(r)}Q0 0 ${f(-r)} 0Q0 0 0 ${f(-r)}Z`;

    const PAL = {
      amethyst: {
        sepal: [[0, '#f6edff', 0.95], [0.24, '#dcbdff', 0.92], [0.62, '#a566f3', 0.9], [1, '#6d2bd9', 0.9]],
        petal: [[0, '#ffffff', 0.98], [0.2, '#efe0ff', 0.95], [0.58, '#c08ff9', 0.93], [1, '#8c47ee', 0.92]],
        stroke: '#f8f0ff', vein: '#6d28d9', spot: '#a21caf', glow: '#a855f7',
      },
      orchid: {
        sepal: [[0, '#fff1ff', 0.95], [0.25, '#f3b8fb', 0.92], [0.65, '#d34fe8', 0.9], [1, '#8e1ba0', 0.9]],
        petal: [[0, '#ffffff', 0.98], [0.2, '#fdd9ff', 0.95], [0.6, '#ea7bf5', 0.93], [1, '#b02cc4', 0.92]],
        stroke: '#fff0ff', vein: '#a21caf', spot: '#86198f', glow: '#e879f9',
      },
      moon: {
        sepal: [[0, '#ffffff', 0.96], [0.3, '#ede4ff', 0.94], [0.7, '#c4b0fb', 0.9], [1, '#9473f0', 0.9]],
        petal: [[0, '#ffffff', 1], [0.35, '#f6f0ff', 0.97], [0.75, '#d3c3ff', 0.93], [1, '#a98af5', 0.92]],
        stroke: '#ffffff', vein: '#7c3aed', spot: '#7e22ce', glow: '#c4b5fd',
      },
      royal: {
        sepal: [[0, '#e9d9ff', 0.95], [0.3, '#b184f7', 0.92], [0.7, '#7c3aed', 0.9], [1, '#4c1d95', 0.92]],
        petal: [[0, '#f4eaff', 0.97], [0.3, '#c49bfa', 0.94], [0.7, '#8b4df0', 0.92], [1, '#5b21b6', 0.92]],
        stroke: '#e9d5ff', vein: '#3b0f8c', spot: '#c026d3', glow: '#7c3aed',
      },
    };

    const sharedDefs = (defs, pid) => {
      const rg = (id, stops) => {
        const g = mk('radialGradient', { id: `${pid}-${id}` }, defs);
        stops.forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g));
      };
      const lg = (id, attrs, stops) => {
        const g = mk('linearGradient', { id: `${pid}-${id}`, ...attrs }, defs);
        stops.forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g));
      };
      Object.keys(PAL).forEach((k) => rg(`glow-${k}`, [[0, PAL[k].glow, 0.5], [0.5, PAL[k].glow, 0.16], [1, PAL[k].glow, 0]]));
      rg('throat', [[0, '#ffffff', 0.95], [0.45, '#fbe8ff', 0.5], [1, '#f0abfc', 0]]);
      lg('anther', { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, '#7e22ce', 1], [1, '#d946ef', 1]]);
      lg('leaf', { x1: 0, y1: 0.5, x2: 1, y2: 0.5 }, [[0, '#24165a', 0.96], [0.5, '#4a33a6', 0.93], [1, '#8f72f2', 0.9]]);
      lg('bud', { x1: 0, y1: 0.5, x2: 1, y2: 0.5 }, [[0, '#4c1d95', 1], [0.55, '#a855f7', 0.98], [1, '#f5d0fe', 0.96]]);
    };

    const tepalGeom = (sp) => {
      const N = sp.N;
      const s = Math.sqrt(1 - sp.k * sp.k);
      const P = (a, v, u) => [sp.k * v + s * a, u];
      const S = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const az = sp.phi + sp.bend * t * t;
        const r = sp.L * t * (1 - 0.1 * t);
        const a = sp.L * (sp.funnel * Math.sin(Math.PI * t) - sp.recurve * t * t * t);
        const w = sp.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 1.15) * (1 + sp.ripple * Math.sin(t * 13 + sp.phase) * Math.sin(Math.PI * t));
        S.push({ a, cv: r * Math.cos(az), cu: r * Math.sin(az), ev: -Math.sin(az), eu: Math.cos(az), w });
      }
      const left = [];
      const right = [];
      const mid = [];
      for (const q of S) {
        const ae = q.a - sp.cup * q.w;
        left.push(P(ae, q.cv + q.ev * q.w, q.cu + q.eu * q.w));
        right.push(P(ae, q.cv - q.ev * q.w, q.cu - q.eu * q.w));
        mid.push(P(q.a, q.cv, q.cu));
      }
      const at = (i, o) => {
        const q = S[i];
        return P(q.a - sp.cup * q.w * Math.abs(o), q.cv + q.ev * q.w * o, q.cu + q.eu * q.w * o);
      };
      const vein = (o, i0, i1) => {
        const out = [];
        for (let i = i0; i <= i1; i++) out.push(at(i, o));
        return out;
      };
      const ref = S[Math.round(N * 0.64)];
      return { left, right, mid, vein, at, depth: sp.k * ref.a - s * ref.cv, tip: left[N], N };
    };

    const stamenPts = (L, k, psi, lenF, curl) => {
      const s = Math.sqrt(1 - k * k);
      const pts = [];
      for (let j = 0; j <= 8; j++) {
        const t = j / 8;
        const r = L * (0.05 + 0.4 * lenF * Math.pow(t, 1.15));
        const a = L * (0.05 + 0.5 * lenF * t - 0.16 * curl * t * t);
        pts.push([k * r * Math.cos(psi) + s * a, r * Math.sin(psi)]);
      }
      return pts;
    };

    const flower = (svg, pid, cfg, rnd, t0) => {
      const R = (a, b) => a + (b - a) * rnd();
      const L = cfg.size;
      const k = cfg.k;
      const palName = cfg.pal;
      const pal = PAL[palName];
      const uid = ++UID;
      const detail = L > 74 ? 2 : L > 52 ? 1 : 0;
      const N = detail ? 14 : 10;

      const defs = svg.querySelector('defs');
      const grad = (id, stops) => {
        const g = mk('radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: f(L * 1.08) }, defs);
        stops.forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g));
        return `url(#${id})`;
      };
      const fillSepal = grad(`${pid}-fs${uid}`, pal.sepal);
      const fillPetal = grad(`${pid}-fp${uid}`, pal.petal);

      const root = mk('g', { transform: `translate(${f(cfg.x)} ${f(cfg.y)}) rotate(${f(cfg.rot)})` }, svg);
      const bdelay = `-${f(R(0, 6))}s`;

      const glowWrap = mk('g', { class: 'idle-glow' }, root);
      css(glowWrap, { bdelay });
      const glow = mk('circle', { r: f(L * 1.6), fill: `url(#${pid}-glow-${palName})`, class: 'fade' }, glowWrap);
      css(glow, { delay: `${f(t0 + 0.2)}s`, dur: '2.4s', o: 1 });

      const br = mk('g', { class: 'breathe' }, root);
      css(br, { bd: `${f(R(6, 9))}s`, bdelay });

      const spin = rnd() < 0.5 ? 1 : -1;
      const phase0 = R(0, 360);
      const tepals = [];
      for (let i = 0; i < 6; i++) {
        const outer = i % 2 === 0;
        const sp = {
          k, N,
          phi: rad(phase0 + i * 60 + R(-5, 5)),
          L: L * (outer ? 1 : 0.95) * R(0.94, 1.05),
          W: L * (outer ? 0.165 : 0.225) * R(0.93, 1.06),
          recurve: R(0.2, 0.36),
          funnel: outer ? 0.12 : 0.15,
          cup: outer ? 0.5 : 0.62,
          bend: R(-0.3, 0.3),
          ripple: outer ? 0.03 : 0.1,
          phase: R(0, 6.28),
        };
        tepals.push({ outer, sp, g: tepalGeom(sp) });
      }
      const byDepth = (a, b) => a.g.depth - b.g.depth;
      const order = [...tepals.filter((x) => x.outer).sort(byDepth), ...tepals.filter((x) => !x.outer).sort(byDepth)];

      const sw = f(Math.max(0.8, L / 95));
      order.forEach((tp, n) => {
        const dly = t0 + n * 0.13;
        const g = mk('g', { class: 'bloom' }, br);
        css(g, { delay: `${f(dly)}s`, dur: '1.9s', r0: `${f(spin * R(16, 36))}deg` });
        const outline = tp.g.left.concat(tp.g.right.slice().reverse());
        const d = closed(tp.g.left, tp.g.right);

        const fill = mk('path', { d, fill: tp.outer ? fillSepal : fillPetal, class: 'fade' }, g);
        css(fill, { delay: `${f(dly + 0.3)}s`, dur: '1.1s', o: 1 });

        const line = mk('path', { d, fill: 'none', stroke: pal.stroke, 'stroke-width': sw, 'stroke-linejoin': 'round', 'stroke-opacity': 0.92, class: 'draw' }, g);
        css(line, { len: dashLen(outline), delay: `${f(dly)}s`, dur: '1.5s' });

        const rib = tp.g.mid.slice(1, tp.g.N - 1);
        const midrib = mk('path', { d: open(rib), fill: 'none', stroke: pal.vein, 'stroke-opacity': tp.outer ? 0.5 : 0.38, 'stroke-width': f(sw * (tp.outer ? 1.5 : 1.1)), 'stroke-linecap': 'round', class: 'draw' }, g);
        css(midrib, { len: dashLen(rib), delay: `${f(dly + 0.55)}s`, dur: '0.9s' });

        if (detail >= 1) {
          const lines = [-0.6, -0.3, 0.3, 0.6].map((o) => tp.g.vein(o, 2, tp.g.N - 3));
          const maxL = Math.max(...lines.map(plen));
          const veins = mk('path', { d: lines.map(open).join(''), fill: 'none', stroke: pal.vein, 'stroke-opacity': 0.24, 'stroke-width': f(sw * 0.6), 'stroke-linecap': 'round', class: 'draw' }, g);
          css(veins, { len: f(maxL * 1.08 + 6), delay: `${f(dly + 0.7)}s`, dur: '1.1s' });
        }

        if (detail >= 2 && !tp.outer) {
          const pts = [];
          for (let q = 0; q < 8; q++) {
            const i = 2 + ((rnd() * 5) | 0);
            pts.push(tp.g.at(i, R(-0.7, 0.7)));
          }
          const spots = mk('path', { d: pts.map((p) => `M${f(p[0])} ${f(p[1])}h0`).join(''), fill: 'none', stroke: pal.spot, 'stroke-width': f(Math.max(1.4, L / 52)), 'stroke-linecap': 'round', class: 'fade' }, g);
          css(spots, { delay: `${f(dly + 1.1)}s`, dur: '0.9s', o: 0.75 });
        }
      });

      const throat = mk('circle', { r: f(L * 0.3), fill: `url(#${pid}-throat)`, class: 'fade' }, br);
      css(throat, { delay: `${f(t0 + 0.9)}s`, dur: '1.3s', o: 1 });

      const psi0 = R(0, TAU);
      for (let i = 0; i < 6; i++) {
        const psi = psi0 + (i * TAU) / 6 + R(-0.18, 0.18);
        const pts = stamenPts(L, k, psi, R(0.8, 1.05), R(0.6, 1.2));
        const dly = t0 + 1.25 + i * 0.09;
        const fil = mk('path', { d: open(pts), fill: 'none', stroke: '#f3e8ff', 'stroke-opacity': 0.92, 'stroke-width': f(Math.max(0.9, L / 72)), 'stroke-linecap': 'round', class: 'draw' }, br);
        css(fil, { len: dashLen(pts), delay: `${f(dly)}s`, dur: '1s' });
        const tip = pts[pts.length - 1];
        const prev = pts[pts.length - 2];
        const ang = deg(Math.atan2(tip[1] - prev[1], tip[0] - prev[0]));
        const ag = mk('g', { transform: `translate(${f(tip[0])} ${f(tip[1])}) rotate(${f(ang)})` }, br);
        const ap = mk('g', { class: 'pop' }, ag);
        css(ap, { delay: `${f(dly + 0.85)}s`, dur: '0.7s' });
        mk('ellipse', { rx: f(L * 0.085), ry: f(L * 0.03), fill: `url(#${pid}-anther)`, stroke: '#fbe8ff', 'stroke-opacity': 0.55, 'stroke-width': 0.6 }, ap);
        mk('ellipse', { cx: f(-L * 0.02), cy: f(-L * 0.011), rx: f(L * 0.03), ry: f(L * 0.009), fill: '#ffffff', 'fill-opacity': 0.55 }, ap);
      }

      const pistil = [];
      const psiP = R(-0.5, 0.5);
      const sK = Math.sqrt(1 - k * k);
      for (let j = 0; j <= 8; j++) {
        const t = j / 8;
        const a = L * 0.95 * Math.pow(t, 0.9);
        const r = L * 0.06 * Math.sin(Math.PI * t);
        pistil.push([k * r * Math.cos(psiP + 1.4) + sK * a, r * Math.sin(psiP + 1.4)]);
      }
      const pl = mk('path', { d: open(pistil), fill: 'none', stroke: '#fde7ff', 'stroke-width': f(Math.max(1.4, L / 48)), 'stroke-linecap': 'round', class: 'draw' }, br);
      css(pl, { len: dashLen(pistil), delay: `${f(t0 + 1.9)}s`, dur: '1.1s' });
      const pt = pistil[pistil.length - 1];
      const sg = mk('g', { transform: `translate(${f(pt[0])} ${f(pt[1])})` }, br);
      const sp2 = mk('g', { class: 'pop' }, sg);
      css(sp2, { delay: `${f(t0 + 2.9)}s`, dur: '0.8s' });
      [[0, -1], [0.87, 0.5], [-0.87, 0.5]].forEach(([dx, dy]) => {
        mk('circle', { cx: f(dx * L * 0.035), cy: f(dy * L * 0.035), r: f(Math.max(1.6, L * 0.032)), fill: '#f0abfc', stroke: '#ffffff', 'stroke-opacity': 0.6, 'stroke-width': 0.5 }, sp2);
      });

      order.slice(-3).forEach((tp, i) => {
        const [x, y] = tp.g.tip;
        const gg = mk('g', { transform: `translate(${f(x)} ${f(y)})` }, br);
        const gp = mk('path', { d: sparkle(L * (0.11 + 0.025 * i)), fill: '#ffffff', class: 'glint' }, gg);
        css(gp, { delay: `${f(t0 + 3 + i * 1.3 + R(0, 0.8))}s`, gdur: `${f(R(3.6, 5))}s` });
      });

      return t0 + 3.6;
    };

    const leaf = (svg, pid, c, rnd, t0, extra) => {
      const R = (a, b) => a + (b - a) * rnd();
      const N = 14;
      const cosA = Math.cos(rad(c.rot));
      const sgn = cosA === 0 ? (rnd() < 0.5 ? 1 : -1) : Math.sign(cosA);
      const bend = sgn * c.len * (0.1 + 0.2 * Math.abs(cosA) + (extra || 0)) * R(0.8, 1.2);
      const left = [];
      const right = [];
      const mid = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const x = c.len * t;
        const y = bend * 1.6 * t * t;
        const dy = 3.2 * bend * t;
        const m = Math.hypot(c.len, dy);
        const nx = -dy / m;
        const ny = c.len / m;
        const w = c.width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9);
        left.push([x + nx * w, y + ny * w]);
        right.push([x - nx * w, y - ny * w]);
        mid.push([x, y]);
      }
      const outline = left.concat(right.slice().reverse());
      const d = closed(left, right);
      const pos = mk('g', { transform: `translate(${f(c.x)} ${f(c.y)}) rotate(${f(c.rot)})` }, svg);
      const sway = mk('g', { class: 'idle-sway' }, pos);
      css(sway, { bd: `${f(R(7, 11))}s`, bdelay: `-${f(R(0, 8))}s` });
      const g = mk('g', { class: 'unfold' }, sway);
      css(g, { delay: `${f(t0)}s`, dur: '1.7s', r0: `${f(-sgn * R(10, 26))}deg` });

      const fill = mk('path', { d, fill: `url(#${pid}-leaf)`, class: 'fade' }, g);
      css(fill, { delay: `${f(t0 + 0.25)}s`, dur: '1.2s', o: 1 });
      const line = mk('path', { d, fill: 'none', stroke: '#b9a4fa', 'stroke-opacity': 0.6, 'stroke-width': 0.9, 'stroke-linejoin': 'round', class: 'draw' }, g);
      css(line, { len: dashLen(outline), delay: `${f(t0)}s`, dur: '1.5s' });
      const rib = mid.slice(1, N);
      const mr = mk('path', { d: open(rib), fill: 'none', stroke: '#e9d5ff', 'stroke-opacity': 0.5, 'stroke-width': 1, 'stroke-linecap': 'round', class: 'draw' }, g);
      css(mr, { len: dashLen(rib), delay: `${f(t0 + 0.5)}s`, dur: '1.1s' });

      if (c.len > 90) {
        const lines = [-0.55, 0.55].map((o) => {
          const out = [];
          for (let i = 2; i <= N - 2; i++) {
            const t = i / N;
            const x = c.len * t;
            const y = bend * 1.6 * t * t;
            const dy = 3.2 * bend * t;
            const m = Math.hypot(c.len, dy);
            const w = c.width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * o;
            out.push([x + (-dy / m) * w, y + (c.len / m) * w]);
          }
          return out;
        });
        const maxL = Math.max(...lines.map(plen));
        const ve = mk('path', { d: lines.map(open).join(''), fill: 'none', stroke: '#c4b5fd', 'stroke-opacity': 0.22, 'stroke-width': 0.7, class: 'draw' }, g);
        css(ve, { len: f(maxL * 1.08 + 6), delay: `${f(t0 + 0.7)}s`, dur: '1.2s' });
      }
      return t0 + 2.2;
    };

    const bud = (svg, pid, c, rnd, t0) => {
      const R = (a, b) => a + (b - a) * rnd();
      const N = 12;
      const Lb = c.len;
      const Wb = Lb * 0.2;
      const curve = R(-0.12, 0.12) * Lb;
      const left = [];
      const right = [];
      const mid = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const x = Lb * t;
        const y = curve * t * t;
        const dy = 2 * curve * t;
        const m = Math.hypot(Lb, dy);
        const w = Wb * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.68)), 0.9);
        left.push([x + (-dy / m) * w, y + (Lb / m) * w]);
        right.push([x - (-dy / m) * w, y - (Lb / m) * w]);
        mid.push([x, y]);
      }
      const outline = left.concat(right.slice().reverse());
      const d = closed(left, right);
      const pos = mk('g', { transform: `translate(${f(c.x)} ${f(c.y)}) rotate(${f(c.rot)})` }, svg);
      const g = mk('g', { class: 'unfold' }, pos);
      css(g, { delay: `${f(t0)}s`, dur: '1.6s', r0: `${f(R(-18, 18))}deg` });
      const fill = mk('path', { d, fill: `url(#${pid}-bud)`, class: 'fade' }, g);
      css(fill, { delay: `${f(t0 + 0.2)}s`, dur: '1.1s', o: 1 });
      const line = mk('path', { d, fill: 'none', stroke: '#f3e8ff', 'stroke-opacity': 0.8, 'stroke-width': 0.9, 'stroke-linejoin': 'round', class: 'draw' }, g);
      css(line, { len: dashLen(outline), delay: `${f(t0)}s`, dur: '1.3s' });
      const seams = [-0.5, 0, 0.5].map((o) => {
        const out = [];
        for (let i = 1; i < N; i++) {
          const t = i / N;
          const dy = 2 * curve * t;
          const m = Math.hypot(Lb, dy);
          const w = Wb * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.68)), 0.9) * o;
          out.push([Lb * t + (-dy / m) * w, curve * t * t + (Lb / m) * w]);
        }
        return out;
      });
      const maxL = Math.max(...seams.map(plen));
      const sm = mk('path', { d: seams.map(open).join(''), fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.32, 'stroke-width': 0.8, 'stroke-linecap': 'round', class: 'draw' }, g);
      css(sm, { len: f(maxL * 1.08 + 6), delay: `${f(t0 + 0.5)}s`, dur: '1s' });
      return t0 + 2;
    };

    const buildPlant = (host, key, spec) => {
      const [VW, VH] = spec.view;
      const rnd = rng(spec.seed);
      const R = (a, b) => a + (b - a) * rnd();
      const pid = `pl-${key}`;
      const svg = mk('svg', { viewBox: `0 0 ${VW} ${VH}`, 'aria-hidden': 'true', focusable: 'false' }, host);
      const defs = mk('defs', null, svg);
      sharedDefs(defs, pid);

      let end = 0;
      const t0 = spec.delay;

      const b = spec.basal;
      for (let i = 0; i < b.n; i++) {
        const ang = lerp(b.a[0], b.a[1], (i + R(-0.25, 0.25)) / (b.n - 1));
        const len = R(b.len[0], b.len[1]);
        end = Math.max(end, leaf(svg, pid, { x: b.x + R(-10, 10), y: b.y, rot: ang, len, width: len * 0.075 }, rnd, t0 + 0.2 + i * 0.16, 0.06));
      }

      spec.stems.forEach((s, si) => {
        const a0 = rad(s.a0);
        const a1 = rad(s.a1);
        const am = (a0 + a1) / 2;
        const h = s.len * 0.38;
        const P0 = [s.x, s.y];
        const P3 = [P0[0] + Math.cos(am) * s.len, P0[1] + Math.sin(am) * s.len];
        const P = [P0, [P0[0] + Math.cos(a0) * h, P0[1] + Math.sin(a0) * h], [P3[0] - Math.cos(a1) * h, P3[1] - Math.sin(a1) * h], P3];
        const dur = clamp(s.len / 200, 1.7, 3.6);
        const start = t0 + 0.5 + si * 0.45;
        const when = (t) => start + dur * Math.pow(t, 0.85);

        const nl = s.leaves || 0;
        for (let i = 0; i < nl; i++) {
          const t = clamp(lerp(0.1, 0.74, (i + R(-0.2, 0.2)) / Math.max(1, nl - 1)), 0.06, 0.8);
          const p = bz(P, t);
          const dv = bzd(P, t);
          const tang = deg(Math.atan2(dv[1], dv[0]));
          const side = i % 2 ? 1 : -1;
          const len = R(130, 200) * (1 - 0.5 * t) * (s.leafScale || 1);
          end = Math.max(end, leaf(svg, pid, { x: p[0], y: p[1], rot: tang + side * R(26, 54), len, width: len * 0.078 }, rnd, when(t) + 0.1, 0));
        }

        const N = 46;
        const w0 = s.w0 || 5.4;
        const w1 = s.w1 || 2.4;
        const center = [];
        const L = [];
        const Rr = [];
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          const p = bz(P, t);
          const dv = bzd(P, t);
          const m = Math.hypot(dv[0], dv[1]) || 1;
          const w = lerp(w0, w1, Math.pow(t, 0.85)) / 2;
          center.push(p);
          L.push([p[0] - (dv[1] / m) * w, p[1] + (dv[0] / m) * w]);
          Rr.push([p[0] + (dv[1] / m) * w, p[1] - (dv[0] / m) * w]);
        }
        const sid = `${pid}-sg${si}`;
        const grad = mk('linearGradient', { id: sid, gradientUnits: 'userSpaceOnUse', x1: f(P0[0]), y1: f(P0[1]), x2: f(P3[0]), y2: f(P3[1]) }, defs);
        mk('stop', { offset: 0, 'stop-color': '#2d1f78' }, grad);
        mk('stop', { offset: 0.55, 'stop-color': '#5a43c4' }, grad);
        mk('stop', { offset: 1, 'stop-color': '#9b7ff5' }, grad);
        const mid = `${pid}-sm${si}`;
        const mask = mk('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -400, y: -400, width: VW + 800, height: VH + 800 }, defs);
        const mp = mk('path', { d: poly(center), fill: 'none', stroke: '#ffffff', 'stroke-width': f(w0 + 8), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'draw' }, mask);
        css(mp, { len: dashLen(center), delay: `${f(start)}s`, dur: `${f(dur)}s`, 'draw-ease': 'cubic-bezier(0.3, 0.1, 0.3, 1)' });
        const sg = mk('g', { mask: `url(#${mid})` }, svg);
        mk('path', { d: poly(L) + 'L' + Rr.slice().reverse().map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z', fill: `url(#${sid})` }, sg);
        mk('path', { d: poly(L.slice(0, N - 2)), fill: 'none', stroke: '#d8c8ff', 'stroke-opacity': 0.5, 'stroke-width': 0.9, 'stroke-linecap': 'round' }, sg);
        end = Math.max(end, start + dur);

        (s.buds || []).forEach((bd, bi) => {
          const tt = bd.tip ? 1 : bd.t;
          const p = bz(P, tt);
          const dv = bzd(P, tt);
          const tang = Math.atan2(dv[1], dv[0]);
          const bt = when(tt) + 0.15;
          if (bd.tip) {
            end = Math.max(end, bud(svg, pid, { x: p[0], y: p[1], rot: deg(tang) + R(-8, 8), len: bd.len }, rnd, bt));
            return;
          }
          const out = tang + bd.side * rad(R(35, 50));
          const L2 = R(36, 54);
          const bang = out + wrapAngle(-Math.PI / 2 - out) * 0.5;
          const q = [p[0] + Math.cos(out) * L2, p[1] + Math.sin(out) * L2];
          const ped = [p, [p[0] + Math.cos(out) * L2 * 0.5, p[1] + Math.sin(out) * L2 * 0.5], [q[0] - Math.cos(bang) * L2 * 0.4, q[1] - Math.sin(bang) * L2 * 0.4], q];
          const pp = [];
          for (let i = 0; i <= 12; i++) pp.push(bz(ped, i / 12));
          const pe = mk('path', { d: poly(pp), fill: 'none', stroke: '#5a43c4', 'stroke-width': 2.4, 'stroke-linecap': 'round', class: 'draw' }, svg);
          css(pe, { len: dashLen(pp), delay: `${f(bt)}s`, dur: '0.9s' });
          end = Math.max(end, bud(svg, pid, { x: q[0], y: q[1], rot: deg(bang), len: bd.len }, rnd, bt + 0.7));
        });

        if (s.flower) {
          const fl = s.flower;
          end = Math.max(end, flower(svg, pid, { x: P3[0], y: P3[1], rot: deg(a1) + fl.turn, size: fl.size, k: fl.k, pal: fl.pal }, rnd, start + dur * 0.92));
        }
      });

      return end;
    };

    const BL = {
      view: [640, 860], seed: 7, delay: 0.1,
      basal: { x: 124, y: 872, n: 9, a: [-168, -14], len: [190, 340] },
      stems: [
        { x: 96, y: 872, a0: -98, a1: -92, len: 520, leaves: 5, flower: { size: 82, k: 0.58, pal: 'royal', turn: -8 }, buds: [{ t: 0.66, side: -1, len: 60 }, { t: 0.82, side: 1, len: 50 }] },
        { x: 150, y: 872, a0: -72, a1: -30, len: 330, leaves: 3, buds: [{ tip: true, len: 68 }, { t: 0.6, side: -1, len: 54 }] },
        { x: 132, y: 872, a0: -62, a1: -6, len: 500, leaves: 5, flower: { size: 96, k: 0.74, pal: 'orchid', turn: -14 }, buds: [{ t: 0.62, side: 1, len: 58 }] },
        { x: 114, y: 872, a0: -82, a1: -46, len: 672, leaves: 6, flower: { size: 118, k: 0.66, pal: 'amethyst', turn: 12 } },
      ],
    };

    const mirror = (spec, seed, o) => {
      const W = spec.view[0];
      const swap = { amethyst: 'orchid', orchid: 'moon', royal: 'amethyst', moon: 'royal' };
      return {
        ...spec, seed, delay: o.delay,
        basal: { ...spec.basal, x: W - spec.basal.x },
        stems: spec.stems.map((s) => ({
          ...s,
          x: W - s.x,
          a0: 180 - s.a0,
          a1: 180 - s.a1,
          len: s.len * o.len,
          flower: s.flower && { ...s.flower, pal: swap[s.flower.pal], turn: -s.flower.turn },
          buds: (s.buds || []).map((bd) => ({ ...bd, side: -bd.side })),
        })),
      };
    };

    const TL = {
      view: [520, 600], seed: 31, delay: 1.1,
      basal: { x: 30, y: -16, n: 5, a: [18, 96], len: [140, 230] },
      stems: [
        { x: 36, y: -16, a0: 74, a1: 18, len: 430, leaves: 4, w0: 4.4, w1: 2, flower: { size: 72, k: 0.7, pal: 'moon', turn: 34 }, buds: [{ t: 0.58, side: 1, len: 52 }] },
        { x: 18, y: -12, a0: 96, a1: 84, len: 360, leaves: 3, w0: 4.4, w1: 2, flower: { size: 56, k: 0.6, pal: 'amethyst', turn: 18 }, buds: [{ t: 0.66, side: -1, len: 46 }] },
        { x: 64, y: -14, a0: 66, a1: 38, len: 250, leaves: 2, w0: 3.8, w1: 1.8, buds: [{ tip: true, len: 58 }] },
      ],
    };

    const SPECS = {
      bl: BL,
      br: mirror(BL, 19, { delay: 0.6, len: 0.94 }),
      tl: TL,
      tr: mirror(TL, 47, { delay: 1.6, len: 0.92 }),
    };

    const grow = () => {
      const plants = $$('.plant[data-plant]');
      plants.forEach((el, i) => {
        const key = el.dataset.plant;
        const spec = SPECS[key];
        if (!spec) return;
        const build = () => {
          const end = buildPlant(el, key, spec);
          css(el, { sd: `${12 + i * 2}s`, sdelay: `-${i * 3}s` });
          el.classList.add('is-grown');
          setTimeout(() => el.classList.add('is-alive'), (REDUCED ? 0 : end + 0.8) * 1000);
        };
        if (TOUCH) setTimeout(build, 150 + i * 350);
        else build();
      });

      if (!REDUCED && FINE) {
        const state2 = plants.map((el) => ({ el, depth: parseFloat(el.dataset.depth) || 1, x: 0, y: 0 }));
        Ticker.add((dt) => {
          if (!pointer.active) return;
          const k = 1 - Math.pow(0.02, dt);
          for (const p of state2) {
            const tx = (pointer.nx - 0.5) * -26 * p.depth;
            const ty = (pointer.ny - 0.5) * -16 * p.depth;
            p.x = lerp(p.x, tx, k);
            p.y = lerp(p.y, ty, k);
            p.el.style.translate = `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`;
          }
        });
      }
    };

    return { grow };
  })();

  /* ======================================================================
     Interacciones: aura, inclinacion y botones magneticos
     ====================================================================== */
  const Interactions = {
    aura() {
      if (TOUCH) return;
      document.addEventListener(
        'pointermove',
        (e) => {
          const host = e.target instanceof Element ? e.target.closest('[data-aura]') : null;
          if (!host) return;
          const r = host.getBoundingClientRect();
          host.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
          host.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
        },
        { passive: true }
      );
    },

    tilt() {
      if (!FINE || REDUCED) return;
      const items = $$('[data-tilt]').map((el) => ({
        el,
        rx: 0, ry: 0, tx: 0, ty: 0,
        max: el.classList.contains('letter__card') ? 3.6 : 6,
        perspective: el.classList.contains('letter__card') ? 1600 : 1200,
        on: false,
      }));
      Ticker.add((dt) => {
        const k = 1 - Math.pow(0.001, dt);
        for (const it of items) {
          if (!it.on && Math.abs(it.rx) < 0.01 && Math.abs(it.ry) < 0.01 && !it.dirty) continue;
          it.rx = lerp(it.rx, it.tx, k);
          it.ry = lerp(it.ry, it.ty, k);
          if (!it.on && Math.abs(it.rx) < 0.01 && Math.abs(it.ry) < 0.01) {
            it.rx = it.ry = 0;
            it.dirty = false;
            it.el.style.transform = '';
            continue;
          }
          it.el.style.transform = `perspective(${it.perspective}px) rotateX(${it.rx.toFixed(3)}deg) rotateY(${it.ry.toFixed(3)}deg)`;
        }
      });
      items.forEach((it) => {
        it.el.addEventListener('pointermove', (e) => {
          const r = it.el.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5;
          const py = (e.clientY - r.top) / r.height - 0.5;
          it.tx = -py * 2 * it.max;
          it.ty = px * 2 * it.max;
          it.on = true;
          it.dirty = true;
        });
        it.el.addEventListener('pointerleave', () => {
          it.tx = 0;
          it.ty = 0;
          it.on = false;
        });
      });
    },

    magnetic() {
      if (!FINE || REDUCED) return;
      const items = $$('[data-magnetic]');
      let raf = 0;
      const reset = (el) => {
        el.style.setProperty('--tx', '0px');
        el.style.setProperty('--ty', '0px');
      };
      const update = () => {
        raf = 0;
        for (const el of items) {
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          const dx = pointer.x - (r.left + r.width / 2);
          const dy = pointer.y - (r.top + r.height / 2);
          const dist = Math.hypot(dx, dy);
          const reach = Math.max(r.width, r.height) * 0.85 + 34;
          if (pointer.active && dist < reach) {
            const k = 1 - dist / reach;
            el.style.setProperty('--tx', `${clamp(dx * 0.34 * (k + 0.3), -12, 12).toFixed(2)}px`);
            el.style.setProperty('--ty', `${clamp(dy * 0.34 * (k + 0.3), -12, 12).toFixed(2)}px`);
          } else reset(el);
        }
      };
      window.addEventListener('pointermove', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => items.forEach(reset));
    },

    init() {
      this.aura();
      this.tilt();
      this.magnetic();
    },
  };

  /* ======================================================================
     Texto: division en letras y palabras para animaciones escalonadas
     ====================================================================== */
  const splitText = (root, mode) => {
    let i = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(' '));
              return;
            }
            if (mode === 'chars') {
              const word = document.createElement('span');
              word.className = 'tw';
              word.setAttribute('aria-hidden', 'true');
              for (const ch of part) {
                const s = document.createElement('span');
                s.className = 'ch';
                s.style.setProperty('--ci', i++);
                s.textContent = ch;
                word.appendChild(s);
              }
              frag.appendChild(word);
            } else {
              const s = document.createElement('span');
              s.className = 'w';
              s.style.setProperty('--wi', i++);
              s.textContent = part;
              frag.appendChild(s);
            }
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) walk(child);
      });
    };
    walk(root);
    return i;
  };

  /* ======================================================================
     Reproductor de musica
     ====================================================================== */
  class Player {
    constructor() {
      this.root = $('#player');
      this.audio = $('#audio');
      this.playBtn = $('#playBtn');
      this.seek = $('#seek');
      this.vol = $('#vol');
      this.muteBtn = $('#muteBtn');
      this.cur = $('#timeCur');
      this.dur = $('#timeDur');
      this.status = $('#playerStatus');
      this.canvas = $('#wave');
      this.unavailable = false;
      this.dragging = false;
      this.ctxAudio = null;
      this.analyser = null;
      this.bins = null;
      this.graphFailed = false;
      this.amp = 0;
      this.statusTimer = 0;
      if (!this.audio || !this.root) return;
      this.init();
    }

    fmt(s) {
      if (!isFinite(s) || s < 0) return '0:00';
      return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    }

    init() {
      const a = this.audio;
      if (!a.getAttribute('src')) a.src = CONFIG.track;
      a.volume = clamp(this.vol.value / 100, 0, 1);

      this.paintRange(this.seek, 0);
      this.paintRange(this.vol, this.vol.value / 100);
      this.syncVolumeUi();

      a.addEventListener('loadedmetadata', () => { this.dur.textContent = this.fmt(a.duration); });
      a.addEventListener('durationchange', () => { this.dur.textContent = this.fmt(a.duration); });
      a.addEventListener('timeupdate', () => this.syncProgress());
      a.addEventListener('play', () => this.setPlaying(true));
      a.addEventListener('pause', () => this.setPlaying(false));
      a.addEventListener('ended', () => {
        this.setPlaying(false);
        a.currentTime = 0;
        this.syncProgress();
      });
      a.addEventListener('error', () => this.markUnavailable());
      a.addEventListener('volumechange', () => this.syncVolumeUi());

      this.playBtn.addEventListener('click', () => this.toggle());
      this.seek.addEventListener('pointerdown', () => { this.dragging = true; });
      window.addEventListener('pointerup', () => { this.dragging = false; });
      this.seek.addEventListener('input', () => {
        this.paintRange(this.seek, this.seek.value / 1000);
        if (isFinite(a.duration) && a.duration > 0) {
          a.currentTime = (this.seek.value / 1000) * a.duration;
          this.cur.textContent = this.fmt(a.currentTime);
        }
      });
      this.vol.addEventListener('input', () => {
        const v = this.vol.value / 100;
        a.volume = v;
        a.muted = v === 0;
        this.paintRange(this.vol, v);
      });
      this.muteBtn.addEventListener('click', () => {
        if (a.muted || a.volume === 0) {
          a.muted = false;
          if (a.volume === 0) {
            a.volume = 0.6;
            this.vol.value = 60;
            this.paintRange(this.vol, 0.6);
          }
        } else a.muted = true;
      });

      this.setupWave();
      Ticker.add((dt, time) => this.frame(dt, time));
      window.addEventListener('resize', () => this.setupWave());
    }

    paintRange(input, ratio) {
      input.style.setProperty('--pv', clamp(ratio, 0, 1).toFixed(4));
    }

    syncProgress() {
      const a = this.audio;
      if (this.dragging || !isFinite(a.duration) || a.duration <= 0) return;
      const ratio = a.currentTime / a.duration;
      this.seek.value = Math.round(ratio * 1000);
      this.paintRange(this.seek, ratio);
      this.cur.textContent = this.fmt(a.currentTime);
    }

    syncVolumeUi() {
      const a = this.audio;
      const muted = a.muted || a.volume === 0;
      this.root.classList.toggle('is-muted', muted);
      this.root.classList.toggle('is-vol-lo', !muted && a.volume < 0.5);
      this.muteBtn.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar');
    }

    setPlaying(on) {
      this.root.classList.toggle('is-playing', on);
      this.playBtn.setAttribute('aria-label', on ? 'Pausar' : 'Reproducir');
    }

    markUnavailable() {
      if (this.unavailable) return;
      this.unavailable = true;
      this.root.classList.add('is-unavailable');
      this.seek.disabled = true;
      this.dur.textContent = '--:--';
      this.playBtn.setAttribute('aria-disabled', 'true');
      console.info('Coloca tu cancion en static/music/cancion.mp3 para activar el reproductor.');
    }

    flash(msg, ms = 4200) {
      this.status.textContent = msg;
      clearTimeout(this.statusTimer);
      this.statusTimer = setTimeout(() => { this.status.textContent = ''; }, ms);
    }

    ensureGraph() {
      if (this.ctxAudio || this.graphFailed) {
        if (this.ctxAudio && this.ctxAudio.state === 'suspended') this.ctxAudio.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        this.graphFailed = true;
        return;
      }
      try {
        this.ctxAudio = new AC();
        const src = this.ctxAudio.createMediaElementSource(this.audio);
        this.analyser = this.ctxAudio.createAnalyser();
        this.analyser.fftSize = 128;
        this.analyser.smoothingTimeConstant = 0.82;
        src.connect(this.analyser);
        this.analyser.connect(this.ctxAudio.destination);
        this.bins = new Uint8Array(this.analyser.frequencyBinCount);
        if (this.ctxAudio.state === 'suspended') this.ctxAudio.resume().catch(() => {});
      } catch (err) {
        this.graphFailed = true;
        this.ctxAudio = null;
        this.analyser = null;
      }
    }

    async play() {
      if (this.unavailable) {
        this.flash('Canción no disponible por ahora');
        return;
      }
      this.ensureGraph();
      try {
        await this.audio.play();
      } catch (err) {
        if (err && err.name === 'NotAllowedError') return;
        this.markUnavailable();
        this.flash('Canción no disponible por ahora');
      }
    }

    toggle() {
      if (this.audio.paused) this.play();
      else this.audio.pause();
    }

    setupWave() {
      const c = this.canvas;
      if (!c) return;
      const dpr = TOUCH ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const r = c.getBoundingClientRect();
      this.idleDrawn = false;
      this.wave = { w: Math.max(40, r.width), h: Math.max(16, r.height), dpr };
      c.width = Math.round(this.wave.w * dpr);
      c.height = Math.round(this.wave.h * dpr);
      this.wctx = c.getContext('2d');
    }

    frame(dt, time) {
      const playing = !this.audio.paused && !this.audio.ended;
      let bass = 0;
      let mid = 0;
      let high = 0;

      if (playing) {
        if (this.analyser && this.bins) {
          this.analyser.getByteFrequencyData(this.bins);
          const avg = (from, to) => {
            let s = 0;
            for (let i = from; i < to; i++) s += this.bins[i];
            return s / ((to - from) * 255);
          };
          bass = avg(0, 6);
          mid = avg(6, 22);
          high = avg(22, 60);
        } else {
          bass = 0.45 + 0.3 * Math.sin(time * 3.1) * Math.sin(time * 1.3);
          mid = 0.4 + 0.25 * Math.sin(time * 4.7 + 1);
          high = 0.3 + 0.2 * Math.sin(time * 7.3 + 2);
        }
        if (!this.unavailable && !this.dragging) this.syncProgress();
      }

      const target = playing ? clamp(bass * 0.5 + mid * 0.35 + high * 0.15, 0, 1) : 0;
      const k = target > state.level ? 0.35 : 0.06;
      state.level = lerp(state.level, target, k);
      state.bass = lerp(state.bass, bass, 0.3);
      state.mid = lerp(state.mid, mid, 0.3);
      state.high = lerp(state.high, high, 0.3);

      const idle = TOUCH && !playing && state.level < 0.002;
      if (!idle || !this.idleDrawn) this.drawWave(time);
      this.idleDrawn = idle;
    }

    drawWave(time) {
      const { wctx: ctx, wave } = this;
      if (!ctx || !wave) return;
      const { w, h, dpr } = wave;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const amp = lerp(0.34, 1, clamp(state.level * 1.5, 0, 1));
      const mid = h / 2;
      const layers = [
        { c: 'rgba(124,58,237,0.95)', f: 1.35, s: 1.7, p: 0, a: 0.62 + state.bass * 1.1 },
        { c: 'rgba(192,132,252,0.9)', f: 2.1, s: -2.3, p: 1.7, a: 0.46 + state.mid * 1.2 },
        { c: 'rgba(232,121,249,0.85)', f: 3.2, s: 3, p: 3.1, a: 0.32 + state.high * 1.4 },
      ];
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const L of layers) {
        ctx.strokeStyle = L.c;
        ctx.shadowColor = L.c;
        ctx.shadowBlur = TOUCH ? 0 : 6 * dpr;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const u = x / w;
          const env = Math.pow(Math.sin(Math.PI * u), 1.4);
          const y = mid + Math.sin(u * TAU * L.f + time * L.s + L.p) * (mid - 3) * env * amp * L.a;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'destination-in';
      const fade = ctx.createLinearGradient(0, 0, w, 0);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(0.2, 'rgba(0,0,0,1)');
      fade.addColorStop(0.8, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* ======================================================================
     Carta: apertura del sobre y revelado del texto
     ====================================================================== */
  const Letter = {
    opened: false,
    wishIndex: 0,

    init(app) {
      this.app = app;
      this.stage = $('#stage');
      this.envelope = $('#envelope');
      this.seal = $('#seal');
      this.letter = $('#letter');
      this.scroll = $('#letterScroll');
      if (!this.seal || !this.letter) return;

      $$('[data-split]').forEach((el) => splitText(el, 'chars'));
      $$('[data-words]').forEach((el) => {
        const n = splitText(el, 'words');
        el.style.setProperty('--ws', `${clamp(1100 / Math.max(1, n), 10, 26).toFixed(1)}ms`);
      });

      this.seal.addEventListener('click', () => this.open());
      this.bindWish();
    },

    open() {
      if (this.opened) return;
      this.opened = true;
      const { app } = this;
      const slow = REDUCED ? 0.01 : 1;
      this.seal.setAttribute('aria-expanded', 'true');

      const r = this.seal.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      app.fx.burst(cx, cy, { n: 30, ring: true, speed: [200, 200], size: [8, 14], life: [0.8, 1.2], g: 20 });
      app.fx.burst(cx, cy, { n: 22, speed: [60, 260], size: [6, 14], life: [0.8, 1.5] });
      app.player.play();

      this.envelope.classList.add('is-opening');
      setTimeout(() => this.envelope.classList.add('is-rising'), 750 * slow);
      setTimeout(() => this.reveal(), 1800 * slow);
    },

    reveal() {
      this.stage.classList.add('is-open');
      this.letter.removeAttribute('inert');
      this.scroll.focus({ preventScroll: true });
      this.observe();
      this.app.fx.celebrate();
    },

    observe() {
      let first = true;
      const io = new IntersectionObserver(
        (entries) => {
          const base = first ? 1.05 : 0.05;
          let k = 0;
          entries.forEach((en) => {
            if (!en.isIntersecting) return;
            const el = en.target;
            if (el.hasAttribute('data-words')) el.style.setProperty('--wbase', `${(base + k * 0.1).toFixed(2)}s`);
            else el.style.setProperty('--rd', `${(base + k * 0.14).toFixed(2)}s`);
            el.classList.add('is-in');
            io.unobserve(el);
            k++;
          });
          if (k) first = false;
        },
        { root: this.scroll, threshold: 0.2 }
      );
      $$('[data-reveal], [data-words]', this.letter).forEach((el) => io.observe(el));
    },

    bindWish() {
      const btn = $('#wishBtn');
      const msg = $('#wishMsg');
      const label = $('#wishLabel');
      if (!btn) return;
      btn.addEventListener('click', () => {
        const { app } = this;
        document.body.classList.add('is-wish');
        setTimeout(() => document.body.classList.remove('is-wish'), 2800);
        const r = btn.getBoundingClientRect();
        app.fx.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 26, ring: true, speed: [170, 170], g: 30 });
        app.fx.fireworks(REDUCED ? 1 : TOUCH ? 2 : 4);
        app.rain.flare();
        msg.classList.remove('is-on');
        setTimeout(() => {
          msg.textContent = CONFIG.wishes[this.wishIndex % CONFIG.wishes.length];
          this.wishIndex++;
          msg.classList.add('is-on');
        }, 260);
        label.textContent = 'Pedir otro deseo';
      });
    },
  };

  /* ======================================================================
     Arranque
     ====================================================================== */
  const boot = () => {
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();

    const rain = new Rain($('#rain'));
    const fx = new FX($('#fx'));
    const player = new Player();
    const app = { rain, fx, player };

    Letter.init(app);
    Interactions.init();
    Garden.grow();
    rain.start();
    fx.start();
    Ticker.start();

    requestAnimationFrame(() => document.body.classList.add('is-ready'));
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
