// Subtle 60fps full-viewport ambient motion backdrop for Wardy (zero dependencies, CSP-clean).
// Renders soft breathing aurora waves, drifting micro-nodes, and delicate connection filaments
// behind the glass UI. Reacts subtly to scroll, pointer drift, and Wardy ALLOW/BLOCK verdicts.

const NODE_COUNT = 34;

export class AmbientBackdrop {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.running = false;
    this.raf = 0;
    this.start = performance.now();
    this.scrollY = 0;
    this.pointer = { x: 0.5, y: 0.35 };
    this.targetPointer = { x: 0.5, y: 0.35 };
    this.tint = { r: 0, g: 242, b: 155 };
    this.targetTint = { r: 0, g: 242, b: 155 };
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    this.nodes = Array.from({ length: NODE_COUNT }, (_, i) => ({
      x: ((i * 73.13) % 100) / 100,
      y: ((i * 41.77) % 100) / 100,
      vx: (((i * 19.3) % 10) - 5) * 0.000045,
      vy: (((i * 29.7) % 10) - 5) * 0.00004,
      r: 1.1 + (i % 3) * 0.55,
      phase: i * 0.85,
    }));
  }

  mount() {
    if (!this.canvas || !this.ctx) return this;
    this.resize();

    window.addEventListener("resize", () => this.resize(), { passive: true });
    window.addEventListener("scroll", () => {
      this.scrollY = window.scrollY || 0;
    }, { passive: true });
    window.addEventListener("pointermove", (e) => {
      if (!this.width || !this.height) return;
      this.targetPointer.x = e.clientX / this.width;
      this.targetPointer.y = e.clientY / this.height;
    }, { passive: true });

    if (this.reducedMotion) {
      this.draw(performance.now());
      return this;
    }

    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      if (!document.hidden) this.draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    return this;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = window.innerWidth || 1280;
    this.height = window.innerHeight || 800;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setMood(verdict) {
    if (verdict === "BLOCK") {
      this.targetTint = { r: 255, g: 69, b: 100 };
    } else if (verdict === "REVIEW") {
      this.targetTint = { r: 255, g: 184, b: 46 };
    } else {
      this.targetTint = { r: 0, g: 242, b: 155 };
    }
  }

  draw(now) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const t = (now - this.start) / 1000;

    // Smoothly interpolate tint and pointer parallax
    this.tint.r += (this.targetTint.r - this.tint.r) * 0.04;
    this.tint.g += (this.targetTint.g - this.tint.g) * 0.04;
    this.tint.b += (this.targetTint.b - this.tint.b) * 0.04;
    this.pointer.x += (this.targetPointer.x - this.pointer.x) * 0.035;
    this.pointer.y += (this.targetPointer.y - this.pointer.y) * 0.035;

    const r = Math.round(this.tint.r);
    const g = Math.round(this.tint.g);
    const b = Math.round(this.tint.b);

    ctx.clearRect(0, 0, w, h);

    // 1. Slow breathing aurora orbs (parallax with scroll + pointer)
    const scrollShift = (this.scrollY * 0.09) % (h * 1.4);
    const orb1X = w * (0.5 + Math.sin(t * 0.16) * 0.14 + (this.pointer.x - 0.5) * 0.08);
    const orb1Y = h * 0.24 + Math.cos(t * 0.13) * 40 - scrollShift * 0.22;
    const g1 = ctx.createRadialGradient(orb1X, orb1Y, 10, orb1X, orb1Y, Math.max(w, h) * 0.48);
    g1.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.085)`);
    g1.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.022)`);
    g1.addColorStop(1, "rgba(5, 8, 12, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const orb2X = w * (0.18 + Math.cos(t * 0.11) * 0.1);
    const orb2Y = h * (0.72 + Math.sin(t * 0.14) * 0.1);
    const g2 = ctx.createRadialGradient(orb2X, orb2Y, 10, orb2X, orb2Y, Math.max(w, h) * 0.42);
    g2.addColorStop(0, "rgba(56, 189, 248, 0.05)");
    g2.addColorStop(1, "rgba(5, 8, 12, 0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // 2. Flowing ambient wave lines across the back
    ctx.lineWidth = 1;
    for (let wIdx = 0; wIdx < 2; wIdx += 1) {
      ctx.beginPath();
      const baseY = h * (0.34 + wIdx * 0.36);
      for (let x = 0; x <= w; x += 28) {
        const y = baseY
          + Math.sin(x * 0.0042 + t * (0.45 + wIdx * 0.15) + wIdx * 2) * 26
          + Math.cos(x * 0.0021 - t * 0.28) * 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${wIdx === 0 ? 0.055 : 0.035})`;
      ctx.stroke();
    }

    // 3. Drifting micro-nodes + subtle constellation filaments
    const px = (this.pointer.x - 0.5) * 24;
    const py = (this.pointer.y - 0.5) * 18;
    const pts = [];
    for (const n of this.nodes) {
      if (!this.reducedMotion) {
        n.x = (n.x + n.vx + 1) % 1;
        n.y = (n.y + n.vy + 1) % 1;
      }
      const x = n.x * w + px;
      const y = ((n.y * h - this.scrollY * 0.12) % h + h) % h + py;
      const alpha = 0.16 + 0.14 * Math.sin(t * 1.1 + n.phase);
      pts.push({ x, y, r: n.r, alpha });
    }

    // Filaments between nearby nodes
    ctx.lineWidth = 0.8;
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 24000) {
          const op = (1 - Math.sqrt(d2) / 155) * 0.09;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${op.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
    }

    // Draw nodes
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${p.alpha.toFixed(3)})`;
      ctx.fill();
    }
  }
}
