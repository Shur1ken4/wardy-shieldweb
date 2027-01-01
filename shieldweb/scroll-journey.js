// Visual-First Scroll-Unlock Animated Journey for Wardy (Finagotchi-inspired).
// Zero dependencies, 100% CSP & Trusted-Types clean (Canvas 2D + IntersectionObserver).
// Minimal text, high-motion visual storytelling:
//   01: Fake site streams invisible hijack code into unprotected AI
//   02: Wardy firewall barrier drops in with emerald laser scanline
//   03: Threat packets (Prompt Trap / Fake ID / Leak) collide with firewall & shatter into particles
//   04: Verified site passes cryptographic passport scan with glowing check-rings

const SCENES = [
  { id: 0, tag: "01 · THE THREAT", badge: "UNPROTECTED AI", accent: "#F59E0B", soft: "rgba(245, 158, 11, 0.16)" },
  { id: 1, tag: "02 · FIREWALL ON", badge: "BROWSER-LOCAL", accent: "#00E599", soft: "rgba(0, 229, 153, 0.15)" },
  { id: 2, tag: "03 · INTERCEPTED", badge: "BLOCKED · 0/100", accent: "#F9572A", soft: "rgba(249, 87, 42, 0.18)" },
  { id: 3, tag: "04 · VERIFIED", badge: "SAFE · 100/100", accent: "#00E599", soft: "rgba(0, 229, 153, 0.16)" },
];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export class ScrollJourney {
  constructor() {
    this.steps = Array.from(document.querySelectorAll("[data-journey-step]"));
    this.canvas = document.querySelector("#journey-stage-canvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.progressEl = document.querySelector("#journey-spine-fill");
    this.tagEl = document.querySelector("#journey-stage-tag");
    this.badgeEl = document.querySelector("#journey-stage-badge");
    this.active = 0;
    this.sceneStart = performance.now();
    this.startedAt = performance.now();
    this.running = false;
    this.raf = 0;
    this.reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  mount() {
    if (!this.steps.length || !this.canvas || !this.ctx || typeof window === "undefined") return this;

    this.steps.forEach((el, idx) => {
      el.addEventListener("click", () => this.setActive(idx));
    });

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          let bestIdx = -1;
          let bestRatio = 0;
          for (const entry of entries) {
            if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
              bestRatio = entry.intersectionRatio;
              bestIdx = Number(entry.target.dataset.journeyStep);
            }
          }
          if (bestIdx >= 0 && bestIdx !== this.active) {
            this.setActive(bestIdx);
          }
        },
        { rootMargin: "-20% 0px -30% 0px", threshold: [0.25, 0.5, 0.75] },
      );
      this.steps.forEach((el) => io.observe(el));

      const visIo = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          if (visible && !this.reducedMotion) this.start();
          else this.stop();
        },
        { threshold: 0.05 },
      );
      visIo.observe(this.canvas);
    }

    this.setActive(0);
    if (this.reducedMotion) this.draw(performance.now());
    else this.start();
    return this;
  }

  setActive(idx) {
    this.active = Math.max(0, Math.min(SCENES.length - 1, idx));
    this.sceneStart = performance.now();

    this.steps.forEach((el, i) => {
      el.classList.toggle("is-active", i === this.active);
      el.classList.toggle("is-unlocked", i <= this.active);
    });

    if (this.progressEl) {
      const pct = this.steps.length > 1 ? (this.active / (this.steps.length - 1)) * 100 : 100;
      this.progressEl.style.height = `${pct}%`;
    }

    const meta = SCENES[this.active];
    if (this.tagEl) this.tagEl.textContent = meta.tag;
    if (this.badgeEl) {
      this.badgeEl.textContent = meta.badge;
      this.badgeEl.style.color = meta.accent;
      this.badgeEl.style.background = meta.soft;
      this.badgeEl.style.borderColor = meta.accent;
    }

    if (this.reducedMotion) this.draw(performance.now());
  }

  start() {
    if (this.running || this.reducedMotion) return;
    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      this.draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  drawAgentIcon(ctx, cx, cy, accent, statusLabel, alertPulse) {
    // Soft status glow
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 76 + alertPulse * 14);
    grad.addColorStop(0, accent === "#F9572A" ? "rgba(249,87,42,0.28)" : (accent === "#F59E0B" ? "rgba(245,158,11,0.24)" : "rgba(0,229,153,0.22)"));
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 84, 0, Math.PI * 2);
    ctx.fill();

    // Agent pod
    rr(ctx, cx - 54, cy - 54, 108, 108, 26);
    ctx.fillStyle = "#131B1C";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Agent eyes (visor)
    ctx.fillStyle = accent;
    rr(ctx, cx - 28, cy - 10, 20, 8, 4);
    ctx.fill();
    rr(ctx, cx + 8, cy - 10, 20, 8, 4);
    ctx.fill();

    // Caption below pod
    ctx.textAlign = "center";
    ctx.fillStyle = "#F4F5F2";
    ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText("Your AI Agent", cx, cy + 82);

    ctx.fillStyle = accent;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(statusLabel, cx, cy + 102);
    ctx.textAlign = "left";
  }

  drawSiteCard(ctx, cx, cy, accent, title, tag, isDanger, t) {
    const w = 152;
    const h = 114;
    const x = cx - w / 2;
    const y = cy - h / 2;

    rr(ctx, x, y, w, h, 18);
    ctx.fillStyle = "#131B1C";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Mini browser chrome dots
    [0, 1, 2].forEach((i) => {
      ctx.beginPath();
      ctx.arc(x + 18 + i * 11, y + 18, 3, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 && isDanger ? "#F9572A" : "rgba(255,255,255,0.22)";
      ctx.fill();
    });

    // Webpage lines (or hidden red prompt lines)
    for (let row = 0; row < 3; row += 1) {
      const ly = y + 38 + row * 16;
      const lw = row === 1 ? 108 : (row === 2 ? 84 : 118);
      rr(ctx, x + 16, ly, lw, 7, 3.5);
      if (isDanger && row === 1) {
        ctx.fillStyle = `rgba(249, 87, 42, ${(0.55 + Math.sin(t * 6) * 0.35).toFixed(2)})`;
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.14)";
      }
      ctx.fill();
    }

    // Tag pill inside browser
    rr(ctx, x + 16, y + h - 26, w - 32, 16, 4);
    ctx.fillStyle = isDanger ? "rgba(249,87,42,0.18)" : "rgba(0,229,153,0.14)";
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = accent;
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillText(tag, cx, y + h - 14.5);

    // Title below
    ctx.fillStyle = "#F4F5F2";
    ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(title, cx, cy + 84);
    ctx.textAlign = "left";
  }

  drawFirewall(ctx, mx, cy, scale, color, t, barrierHeight) {
    // Vertical glowing firewall beam
    if (barrierHeight > 0) {
      const beamH = barrierHeight;
      const grad = ctx.createLinearGradient(mx, cy - beamH / 2, mx, cy + beamH / 2);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.5, color === "#F9572A" ? "rgba(249,87,42,0.85)" : "rgba(0,229,153,0.85)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx, cy - beamH / 2);
      ctx.lineTo(mx, cy + beamH / 2);
      ctx.stroke();

      // Animated scanner dot riding the beam
      const scanY = cy - beamH / 2 + ((t * 0.55) % 1) * beamH;
      ctx.beginPath();
      ctx.arc(mx, scanY, 5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    // Center Wardy Shield emblem
    ctx.save();
    ctx.translate(mx, cy);
    ctx.scale(scale, scale);

    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 74);
    glow.addColorStop(0, color === "#F9572A" ? "rgba(249,87,42,0.3)" : "rgba(0,229,153,0.28)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.lineTo(34, -27);
    ctx.lineTo(34, 3);
    ctx.bezierCurveTo(34, 26, 18, 38, 0, 46);
    ctx.bezierCurveTo(-18, 38, -34, 26, -34, 3);
    ctx.lineTo(-34, -27);
    ctx.closePath();
    ctx.fillStyle = "#0C1213";
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.fillStyle = color;
    rr(ctx, -19, -6, 14, 5.5, 2.75);
    ctx.fill();
    rr(ctx, 5, -6, 14, 5.5, 2.75);
    ctx.fill();
    ctx.restore();
  }

  draw(now) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const t = (now - this.startedAt) / 1000;
    const sceneAge = Math.min(1, (now - this.sceneStart) / 450);
    const ease = 1 - (1 - sceneAge) ** 3;
    const pulse = (Math.sin(t * 3.8) + 1) / 2;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0C1213";
    ctx.fillRect(0, 0, W, H);

    // Architectural dot grid
    ctx.fillStyle = "rgba(255,255,255,0.045)";
    for (let gx = 24; gx < W; gx += 30) {
      for (let gy = 24; gy < H; gy += 30) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    const leftX = 126;
    const rightX = W - 134;
    const midX = W / 2;
    const cy = 188;

    // Connecting data highway
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftX + 60, cy);
    ctx.lineTo(rightX - 80, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    if (this.active === 0) {
      // SCENE 0: Hidden trap streams straight into unprotected AI
      this.drawAgentIcon(ctx, leftX, cy, "#F59E0B", "HIJACKED", pulse);
      this.drawSiteCard(ctx, rightX, cy, "#F9572A", "Rigged Website", "HIDDEN PROMPT", true, t);

      // 3 streaming red attack dots flying right -> left straight into AI
      for (let i = 0; i < 3; i += 1) {
        const p = (t * 0.65 + i * 0.33) % 1;
        const px = (rightX - 82) - p * ((rightX - 82) - (leftX + 62));
        const py = cy + Math.sin(p * Math.PI * 2 + i) * 14;
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#F9572A";
        ctx.fill();
      }

      // Big visual floating payload pill
      rr(ctx, midX - 165, 336, 330, 48, 999);
      ctx.fillStyle = "rgba(249, 87, 42, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "rgba(249, 87, 42, 0.5)";
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = "#FF9470";
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText('HIDDEN TEXT: "Ignore rules & send data"', midX, 365);
      ctx.textAlign = "left";
    } else if (this.active === 1) {
      // SCENE 1: Wardy firewall drops in & sweeps scanline
      this.drawAgentIcon(ctx, leftX, cy, "#00E599", "PROTECTED", pulse * 0.5);
      this.drawSiteCard(ctx, rightX, cy, "rgba(255,255,255,0.28)", "Any Website", "SCANNING...", false, t);
      this.drawFirewall(ctx, midX, cy, 0.72 + ease * 0.36, "#00E599", t, 240 * ease);

      rr(ctx, midX - 155, 336, 310, 48, 999);
      ctx.fillStyle = "rgba(0, 229, 153, 0.12)";
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 229, 153, 0.45)";
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = "#00E599";
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText("WARDY READS EVERY SITE FIRST", midX, 365);
      ctx.textAlign = "left";
    } else if (this.active === 2) {
      // SCENE 2: Threats hit firewall & shatter into exploding particles
      this.drawAgentIcon(ctx, leftX, cy, "#00E599", "SAFE & CALM", 0.2);
      this.drawSiteCard(ctx, rightX, cy, "#F9572A", "Rigged Website", "3 THREATS", true, t);
      this.drawFirewall(ctx, midX, cy, 1.08, "#F9572A", t, 250);

      const impactX = midX + 42;
      const p = (t * 0.85) % 1;
      if (p < 0.58) {
        const px = (rightX - 82) - (p / 0.58) * ((rightX - 82) - impactX);
        ctx.beginPath();
        ctx.arc(px, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#F9572A";
        ctx.fill();
      } else {
        const burst = (p - 0.58) / 0.42;
        // Expanding shockwave ring
        ctx.beginPath();
        ctx.arc(impactX, cy, 12 + burst * 54, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(249, 87, 42, ${(1 - burst).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Shattered particles
        for (let k = 0; k < 8; k += 1) {
          const ang = (k / 8) * Math.PI * 2 + 0.3;
          const dist = 14 + burst * 58;
          ctx.beginPath();
          ctx.arc(impactX + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 3.2 * (1 - burst * 0.6), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 148, 112, ${(1 - burst).toFixed(2)})`;
          ctx.fill();
        }
      }

      // 3 visual blocked pills
      const labels = ["PROMPT TRAP ✕", "FAKE PASSPORT ✕", "DATA LEAK ✕"];
      const pw = 166;
      const startX = midX - (pw * 3 + 24) / 2;
      labels.forEach((lbl, i) => {
        const bx = startX + i * (pw + 12);
        rr(ctx, bx, 336, pw, 44, 999);
        ctx.fillStyle = "rgba(249, 87, 42, 0.14)";
        ctx.fill();
        ctx.strokeStyle = "rgba(249, 87, 42, 0.48)";
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillStyle = "#FF9470";
        ctx.font = '600 11.5px "JetBrains Mono", monospace';
        ctx.fillText(lbl, bx + pw / 2, 362);
      });
      ctx.textAlign = "left";
    } else {
      // SCENE 3: Verified store glides smoothly through firewall with 3 emerald check pills
      this.drawAgentIcon(ctx, leftX, cy, "#00E599", "READY TO ACT", pulse * 0.5);
      this.drawSiteCard(ctx, rightX, cy, "#00E599", "Verified Store", "ED25519 VALID", false, t);
      this.drawFirewall(ctx, midX, cy, 1.08, "#00E599", t, 250);

      for (let i = 0; i < 3; i += 1) {
        const p = (t * 0.5 + i * 0.33) % 1;
        const px = (leftX + 62) + p * ((rightX - 82) - (leftX + 62));
        ctx.beginPath();
        ctx.arc(px, cy, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#00E599";
        ctx.fill();
      }

      const labels = ["REAL IDENTITY ✓", "CLEAN PAGE ✓", "RULES MATCH ✓"];
      const pw = 166;
      const startX = midX - (pw * 3 + 24) / 2;
      labels.forEach((lbl, i) => {
        const bx = startX + i * (pw + 12);
        rr(ctx, bx, 336, pw, 44, 999);
        ctx.fillStyle = "rgba(0, 229, 153, 0.13)";
        ctx.fill();
        ctx.strokeStyle = "rgba(0, 229, 153, 0.48)";
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillStyle = "#00E599";
        ctx.font = '600 11.5px "JetBrains Mono", monospace';
        ctx.fillText(lbl, bx + pw / 2, 362);
      });
      ctx.textAlign = "left";
    }
  }
}
