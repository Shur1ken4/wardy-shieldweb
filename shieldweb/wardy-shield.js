// Wardy 3D Block-Assembled Shield Canvas Renderer (zero dependencies, CSP-clean).
// Adapted from Shur1ken4's signature Wardy block-shield geometry:
// - Assembles out of a swirling block cloud on entry
// - Two runs of #00F29B phosphor emerald light orbit the perimeter
// - Two glowing block-slit eyes follow the visitor's cursor or active input, blink naturally,
//   nod emerald on ALLOW, and burst/brace crimson on BLOCK.

const BLOCK_SIZE = 0.0155;
const BLINK_EVERY_MS = 5200;
const BLINK_FOR_MS = 130;
const PULSE_MS = 1250;
const BURST_MS = 1050;
const ASSEMBLE_MS = 550;

const PULSE_COLORS = {
  ALLOW: [0.02, 0.48, 0.32],   // #057A52 deep emerald (pops on #F2F2F0 stone)
  REVIEW: [0.71, 0.33, 0.04],  // #B45309 warm amber
  BLOCK: [0.76, 0.25, 0.05],   // #C2410C terracotta vermilion
};

const HIGHLIGHT_COLORS = {
  ALLOW: [0, 0.84, 0.56],      // #00D68F Wardy emerald highlight
  REVIEW: [0.96, 0.62, 0.04],  // #F59E0B amber highlight
  BLOCK: [0.98, 0.34, 0.16],   // #F9572A vermilion highlight
};

function scatter(a, b) {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function shieldOutline(x, y) {
  const a = Math.sqrt(x * x + 0.0003);
  const side = y < 0.05 ? Math.hypot(a + 0.3965, y - 0.05) - 1.2165 : a - 0.82;
  const top = a * 0.33 + (y - 1) * 0.944;
  const h = Math.max(0.08 - Math.abs(side - top), 0) / 0.08;
  return Math.max(side, top) + h * h * 0.02;
}

export function shieldBlocks(spacing = 0.034) {
  const back = [];
  const front = [];
  for (let gridY = -1.3; gridY <= 1.1; gridY += spacing) {
    for (let gridX = -0.95; gridX <= 0.95; gridX += spacing) {
      const edge = shieldOutline(gridX, gridY);
      if (edge > -0.02 || edge < -0.28) continue;
      const seed = scatter(gridX, gridY);
      const around = Math.atan2(gridY + 0.1, gridX) / (Math.PI * 2) + 0.5;
      const depth = 0.03 + 0.09 * Math.sqrt(Math.max(0, 1 - ((edge + 0.15) / 0.13) ** 2));
      back.push({ x: gridX, y: gridY, z: -depth, around, seed });
      front.push({ x: gridX, y: gridY, z: depth, around, seed });
    }
  }
  return [...back, ...front];
}

function project(x, y, z, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = cy * x - sy * z;
  const z1 = sy * x + cy * z;
  const y2 = cp * y + sp * z1;
  const z2 = -sp * y + cp * z1;
  const near = 1.6 / (4.2 - z2);
  return { x: x1 * near, y: y2 * near, near };
}

function ramp(baseColor, highlightColor, steps = 12) {
  const obsidian = [0.047, 0.071, 0.075]; // #0C1213 warm obsidian core
  return Array.from({ length: steps }, (_, index) => {
    const level = index / (steps - 1);
    const ch = (i) => {
      if (level < 0.62) {
        const t = level / 0.62;
        return Math.round((obsidian[i] + (baseColor[i] - obsidian[i]) * t) * 255);
      }
      const t = (level - 0.62) / 0.38;
      return Math.round((baseColor[i] + (highlightColor[i] - baseColor[i]) * t) * 255);
    };
    return `rgb(${ch(0)},${ch(1)},${ch(2)})`;
  });
}

function blockLevel(block, time) {
  const shape = 0.3 + 0.32 * (block.y * 0.55 + block.x * 0.25 + 0.5);
  if (block.z < 0) return Math.max(0, Math.min(1, shape * 0.34));
  const run = (block.around - time * 0.075 + 10) % 1;
  const secondRun = (block.around - time * 0.075 + 10.5) % 1;
  const light = Math.max(run < 0.095 ? 1 - run / 0.095 : 0, secondRun < 0.055 ? 1 - secondRun / 0.055 : 0);
  const sparkle = (block.seed * 37 + time * 0.5) % 1 < 0.012 ? 0.48 : 0;
  return Math.max(0, Math.min(1, shape + light * 0.72 + sparkle));
}

function eyeBlocks(rows, lookX, lookY) {
  const spacing = 0.03;
  const out = [];
  for (const side of [-1, 1]) {
    for (let col = -5; col <= 5; col += 1) {
      for (let row = 0; row < rows; row += 1) {
        out.push({
          x: side * 0.26 + col * spacing + lookX * 0.075,
          y: 0.17 + (row - (rows - 1) / 2) * spacing + side * col * spacing * 0.07 + lookY * 0.06,
        });
      }
    }
  }
  return out;
}

const RAMPS = {
  ALLOW: ramp(PULSE_COLORS.ALLOW, HIGHLIGHT_COLORS.ALLOW),
  REVIEW: ramp(PULSE_COLORS.REVIEW, HIGHLIGHT_COLORS.REVIEW),
  BLOCK: ramp(PULSE_COLORS.BLOCK, HIGHLIGHT_COLORS.BLOCK),
};

export class WardyShieldCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.blocks = shieldBlocks(0.033);
    this.startedAt = performance.now();
    this.assembleStart = performance.now();
    this.pointer = { x: 0, y: 0, active: false };
    this.look = { x: 0, y: 0 };
    this.watching = null;
    this.pulseState = null;
    this.mood = "ALLOW";
    this.excite = 0.9;
    this.ratio = 1;
    this.frame = 0;
    this.running = false;
    this.reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  mount() {
    if (!this.canvas || !this.ctx || typeof window === "undefined") return this;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.active = true;
    }, { passive: true });
    document.addEventListener("focusin", (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        this.watching = e.target;
      }
    });
    document.addEventListener("focusout", () => {
      this.watching = null;
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.stop();
      else this.start();
    });
    this.canvas.addEventListener("click", () => {
      this.assembleStart = performance.now();
      this.excite = 1;
      if (!this.running) this.draw(performance.now());
    });

    if (this.reducedMotion) {
      this.assembleStart = -99999;
      this.draw(performance.now());
    } else {
      this.start();
    }
    return this;
  }

  pulse(kind = "ALLOW") {
    const norm = kind === "BLOCK" ? "BLOCK" : (kind === "REVIEW" ? "REVIEW" : "ALLOW");
    this.mood = norm;
    this.pulseState = { kind: norm, start: performance.now() };
    this.excite = 1;
    if (this.reducedMotion) this.draw(performance.now());
  }

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(220, rect.width || 320);
    this.height = Math.max(220, rect.height || 320);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
  }

  start() {
    if (this.running || this.reducedMotion) return;
    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      this.draw(now);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  draw(now) {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.width || 440;
    const h = this.height || 420;
    const unit = Math.min(w, h) * 1.02;
    const cx = w / 2;
    const floatY = Math.sin(time * 1.15) * 6;
    const cy = h * 0.49 + floatY;
    const time = 4 + (now - this.startedAt) / 1000;
    const clamp = (v) => Math.max(-1, Math.min(1, v));

    const canvasRect = this.canvas.getBoundingClientRect();
    const screenCx = canvasRect.left + cx;
    const screenCy = canvasRect.top + cy;
    const watchBox = this.watching?.getBoundingClientRect();
    const targetX = watchBox ? watchBox.left + watchBox.width / 2 : (this.pointer.active ? this.pointer.x : screenCx);
    const targetY = watchBox ? watchBox.top + watchBox.height / 2 : (this.pointer.active ? this.pointer.y : screenCy);

    this.look.x += (clamp((targetX - screenCx) / 360) - this.look.x) * 0.11;
    this.look.y += (clamp((screenCy - targetY) / 300) - this.look.y) * 0.11;
    this.excite *= 0.94;

    const yaw = Math.sin(time * 0.34) * 0.28 + this.look.x * 0.28;
    const pitch = Math.sin(time * 0.22) * 0.08 - this.look.y * 0.15;

    // Entry assembly whirlpool -> snaps cleanly into the 3D shield
    const assembleT = Math.min(1, Math.max(0.28, (now - this.assembleStart) / ASSEMBLE_MS));
    const ease = 1 - (1 - assembleT) ** 3;
    const spread = (1 - ease) * 0.45;

    const p = this.pulseState;
    const elapsed = p ? now - p.start : 0;
    if (p && elapsed >= PULSE_MS) this.pulseState = null;
    const strength = p ? Math.sin(Math.min(1, elapsed / PULSE_MS) * Math.PI) : 0;
    const waveFront = p ? (elapsed / PULSE_MS) * 2.4 : 0;
    const burst = p?.kind === "BLOCK" && elapsed < BURST_MS ? Math.sin((elapsed / BURST_MS) * Math.PI) ** 2 : 0;
    const nodY = p?.kind === "ALLOW" && elapsed < 420 ? Math.sin((elapsed / 420) * Math.PI) * 5 : 0;

    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const activeKind = p ? p.kind : this.mood;
    const rgb = HIGHLIGHT_COLORS[activeKind].map((c) => Math.round(c * 255)).join(",");
    const haloAlpha = 0.035 + strength * 0.08 + this.excite * 0.025;
    const halo = ctx.createRadialGradient(cx, cy, unit * 0.04, cx, cy, unit * 0.52);
    halo.addColorStop(0, `rgba(${rgb},${haloAlpha.toFixed(3)})`);
    halo.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    const baseRamp = RAMPS[this.mood] || RAMPS.ALLOW;
    const pulseRamp = p ? RAMPS[p.kind] : baseRamp;
    const topIdx = baseRamp.length - 1;

    const localPtrX = this.pointer.x - canvasRect.left;
    const localPtrY = this.pointer.y - canvasRect.top;
    const reach = unit * 0.24;

    for (let i = 0; i < this.blocks.length; i += 1) {
      const b = this.blocks[i];
      let bx = b.x;
      let by = b.y;
      let bz = b.z;

      if (burst > 0) {
        const ang = b.seed * Math.PI * 2;
        const dist = burst * (0.09 + b.seed * 0.26);
        bx += Math.cos(ang) * dist;
        by += Math.sin(ang) * dist;
        bz += (b.seed - 0.5) * burst * 0.45;
      }
      if (spread > 0.001) {
        const turn = b.seed * 7.3 + i * 0.57;
        const radius = 0.36 + ((i * 0.37) % 1) * 0.68;
        const ang = turn + spread * Math.PI * 2.2;
        bx += (Math.cos(ang) * radius * 1.2 - bx) * spread;
        by += (Math.sin(ang) * radius * 0.9 - by) * spread;
        bz += ((b.seed - 0.5) * 0.85 - bz) * spread;
      }

      const seen = project(bx, by, bz, yaw, pitch);
      let sx = cx + seen.x * unit;
      let sy = cy - seen.y * unit + nodY;

      if (this.pointer.active) {
        const dx = sx - localPtrX;
        const dy = sy - localPtrY;
        const d = Math.hypot(dx, dy);
        if (d > 0 && d < reach) {
          const push = ((1 - d / reach) ** 2) * 14;
          sx += (dx / d) * push;
          sy += (dy / d) * push;
        }
      }

      const isFront = b.z > 0;
      const lvl = Math.min(1, blockLevel(b, time) + (isFront ? this.excite * 0.2 : 0));
      const inWave = Boolean(p) && strength > 0.02 && Math.hypot(b.x, b.y) < waveFront;
      ctx.globalAlpha = isFront ? 1 : 0.42;
      ctx.fillStyle = (inWave ? pulseRamp : baseRamp)[Math.round(lvl * topIdx)];
      const side = BLOCK_SIZE * unit * seen.near * (isFront ? 1.52 : 1.08);
      ctx.fillRect(sx - side / 2, sy - side / 2, side, side);
    }

    // Reactive glowing block-slit eyes
    const blinking = (now - this.startedAt) % BLINK_EVERY_MS < BLINK_FOR_MS;
    const glaring = this.mood === "BLOCK" || burst > 0;
    const rows = blinking ? 1 : (glaring ? 2 : 3);
    ctx.globalAlpha = Math.max(0, 1 - spread * 1.4);
    ctx.fillStyle = this.mood === "BLOCK" ? "#C2410C" : (this.mood === "REVIEW" ? "#B45309" : "#00C482");
    ctx.shadowColor = "rgba(12, 18, 19, 0.24)";
    ctx.shadowBlur = 8;
    for (const eye of eyeBlocks(rows, this.look.x, this.look.y)) {
      const seen = project(eye.x, eye.y, 0.045, yaw, pitch);
      const side = BLOCK_SIZE * unit * seen.near * 2.05;
      ctx.fillRect(cx + seen.x * unit - side / 2, cy - seen.y * unit + nodY - side / 2, side, side);
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}
