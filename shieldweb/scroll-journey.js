// Full-Bleed Scroll-Driven Scrollytelling Journey for Wardy (Finagotchi / Apple style).
// Zero dependencies, 100% CSP & Trusted-Types clean.
// Renders directly on the warm editorial stone (#F2F2F0) full-viewport canvas — NO black box.
// Continuous scroll progress (0.0 -> 1.0) across a 360vh runway smoothly drives 4 visual chapters:
//   0.00 - 0.25 : 01 Website hides a trap (red invisible lines peel out of site toward unprotected AI)
//   0.25 - 0.50 : 02 Wardy steps in (giant emerald Wardy shield + full-height laser barrier drops in)
//   0.50 - 0.75 : 03 Trap shattered (red threat orbs collide with barrier & burst into particles)
//   0.75 - 1.00 : 04 Safe sites pass (verified store passes 3 checks, emerald packets flow cleanly)

const CHAPTERS = [
  {
    num: "01 / 04",
    kicker: "THE THREAT",
    title: "Website hides a trap.",
    sub: "Invisible text inside a page tries to hijack your AI.",
    accent: "#C2410C",
  },
  {
    num: "02 / 04",
    kicker: "FIREWALL ACTIVE",
    title: "Wardy steps in.",
    sub: "Runs in your browser — reads every site before your AI does.",
    accent: "#057A52",
  },
  {
    num: "03 / 04",
    kicker: "INTERCEPTED IN 0.1s",
    title: "Trap shattered.",
    sub: "Hidden prompts, fake passports, and data leaks are killed on impact.",
    accent: "#C2410C",
  },
  {
    num: "04 / 04",
    kicker: "VERIFIED SAFE",
    title: "Safe sites pass.",
    sub: "Real websites get the green light automatically.",
    accent: "#057A52",
  },
];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function clamp(v, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class ScrollJourney {
  constructor() {
    this.section = document.querySelector("#journey");
    this.canvas = document.querySelector("#journey-stage-canvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.kickerEl = document.querySelector("#journey-kicker");
    this.titleEl = document.querySelector("#journey-title");
    this.subEl = document.querySelector("#journey-sub");
    this.barFillEl = document.querySelector("#journey-progress-fill");
    this.pills = Array.from(document.querySelectorAll("[data-journey-step]"));

    this.targetProgress = 0;
    this.smoothProgress = 0;
    this.activeChapter = -1;
    this.startedAt = performance.now();
    this.running = false;
    this.raf = 0;
    this.ratio = 1;
    this.width = 1280;
    this.height = 700;
    this.reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  mount() {
    if (!this.section || !this.canvas || !this.ctx || typeof window === "undefined") return this;

    this.resize();
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("scroll", () => this.onScroll(), { passive: true });

    this.pills.forEach((btn, idx) => {
      btn.addEventListener("click", () => this.scrollToChapter(idx));
    });

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          if (visible && !this.reducedMotion) this.start();
          else this.stop();
        },
        { threshold: 0.01 },
      );
      io.observe(this.section);
    }

    this.onScroll();
    this.smoothProgress = this.targetProgress;
    this.updateChapterUI(0);
    if (this.reducedMotion) this.draw(performance.now());
    else this.start();
    return this;
  }

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(420, rect.height || window.innerHeight - 68);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
  }

  onScroll() {
    if (!this.section) return;
    const rect = this.section.getBoundingClientRect();
    const scrollable = Math.max(1, this.section.offsetHeight - window.innerHeight);
    const scrolled = clamp(-rect.top, 0, scrollable);
    this.targetProgress = scrolled / scrollable;
    if (this.reducedMotion) {
      this.smoothProgress = this.targetProgress;
      this.syncChapter();
      this.draw(performance.now());
    }
  }

  scrollToChapter(idx) {
    if (!this.section) return;
    const scrollable = Math.max(1, this.section.offsetHeight - window.innerHeight);
    const targetFrac = (idx + 0.12) / CHAPTERS.length;
    const sectionTop = this.section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top: sectionTop + scrollable * clamp(targetFrac, 0, 0.96),
      behavior: "smooth",
    });
  }

  syncChapter() {
    const idx = Math.min(CHAPTERS.length - 1, Math.floor(this.smoothProgress * CHAPTERS.length));
    if (idx !== this.activeChapter) {
      this.updateChapterUI(idx);
    }
    if (this.barFillEl) {
      this.barFillEl.style.width = `${(this.smoothProgress * 100).toFixed(1)}%`;
    }
  }

  updateChapterUI(idx) {
    this.activeChapter = idx;
    const c = CHAPTERS[idx];
    if (this.kickerEl) {
      this.kickerEl.textContent = `${c.num} · ${c.kicker}`;
      this.kickerEl.style.color = c.accent;
    }
    if (this.titleEl) this.titleEl.textContent = c.title;
    if (this.subEl) this.subEl.textContent = c.sub;
    this.pills.forEach((btn, i) => {
      btn.classList.toggle("is-active", i === idx);
      btn.classList.toggle("is-passed", i < idx);
    });
  }

  start() {
    if (this.running || this.reducedMotion) return;
    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      this.smoothProgress += (this.targetProgress - this.smoothProgress) * 0.12;
      this.syncChapter();
      this.draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  drawAgentPod(ctx, cx, cy, scale, accent, label, pulse) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Subtle light-mode halo
    const halo = ctx.createRadialGradient(0, 0, 12, 0, 0, 96 + pulse * 14);
    halo.addColorStop(0, accent === "#C2410C" ? "rgba(194,65,12,0.16)" : "rgba(5,122,82,0.15)");
    halo.addColorStop(1, "rgba(242,242,240,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 110, 0, Math.PI * 2);
    ctx.fill();

    // Crisp white hardware pod with obsidian/emerald border
    ctx.shadowColor = "rgba(12, 18, 19, 0.08)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    rr(ctx, -64, -64, 128, 128, 30);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Inner visor screen
    rr(ctx, -40, -24, 80, 44, 14);
    ctx.fillStyle = "#0C1213";
    ctx.fill();

    // Expressive AI eyes
    ctx.fillStyle = accent === "#C2410C" ? "#F9572A" : "#00E599";
    rr(ctx, -26, -7, 19, 8, 4);
    ctx.fill();
    rr(ctx, 7, -7, 19, 8, 4);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.fillStyle = "#0C1213";
    ctx.font = '700 16px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText("Your AI Agent", 0, 94);

    ctx.fillStyle = accent;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(label, 0, 115);
    ctx.restore();
  }

  drawWebsiteCard(ctx, cx, cy, scale, accent, title, badge, isDanger, t) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    ctx.shadowColor = "rgba(12, 18, 19, 0.08)";
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    rr(ctx, -96, -72, 192, 144, 20);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Top browser bar
    ctx.beginPath();
    ctx.moveTo(-96, -42);
    ctx.lineTo(96, -42);
    ctx.strokeStyle = "rgba(12, 18, 19, 0.08)";
    ctx.lineWidth = 1;
    ctx.stroke();

    [0, 1, 2].forEach((i) => {
      ctx.beginPath();
      ctx.arc(-76 + i * 13, -57, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 && isDanger ? "#C2410C" : "rgba(12, 18, 19, 0.18)";
      ctx.fill();
    });

    // Page content bars + pulsing hidden prompt line
    const rows = [148, 126, 98];
    rows.forEach((rw, i) => {
      rr(ctx, -76, -24 + i * 20, rw, 8, 4);
      if (isDanger && i === 1) {
        const a = 0.55 + Math.sin(t * 6) * 0.35;
        ctx.fillStyle = `rgba(194, 65, 12, ${a.toFixed(2)})`;
      } else {
        ctx.fillStyle = "rgba(12, 18, 19, 0.1)";
      }
      ctx.fill();
    });

    // Status pill inside website
    rr(ctx, -76, 36, 152, 22, 999);
    ctx.fillStyle = isDanger ? "rgba(194, 65, 12, 0.1)" : "rgba(5, 122, 82, 0.1)";
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = accent;
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(badge, 0, 50.5);

    ctx.fillStyle = "#0C1213";
    ctx.font = '700 16px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(title, 0, 102);
    ctx.restore();
  }

  drawCenterShield(ctx, mx, cy, scale, color, beamHeight, t) {
    if (scale <= 0.02) return;

    // Full-height light-mode architectural firewall laser beam
    if (beamHeight > 4) {
      const grad = ctx.createLinearGradient(mx, cy - beamHeight / 2, mx, cy + beamHeight / 2);
      grad.addColorStop(0, "rgba(242,242,240,0)");
      grad.addColorStop(0.5, color === "#C2410C" ? "rgba(194,65,12,0.55)" : "rgba(5,122,82,0.55)");
      grad.addColorStop(1, "rgba(242,242,240,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx, cy - beamHeight / 2);
      ctx.lineTo(mx, cy + beamHeight / 2);
      ctx.stroke();

      // Traveling scan bead along the beam
      const scanY = cy - beamHeight / 2 + ((t * 0.45) % 1) * beamHeight;
      ctx.beginPath();
      ctx.arc(mx, scanY, 5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    ctx.save();
    ctx.translate(mx, cy);
    ctx.scale(scale, scale);

    // Soft radial aura on stone
    const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 110);
    glow.addColorStop(0, color === "#C2410C" ? "rgba(194,65,12,0.18)" : "rgba(0,214,143,0.22)");
    glow.addColorStop(1, "rgba(242,242,240,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 110, 0, Math.PI * 2);
    ctx.fill();

    // Crisp architectural open-emerald / terracotta Wardy Shield
    ctx.shadowColor = "rgba(12, 18, 19, 0.1)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.lineTo(48, -38);
    ctx.lineTo(48, 4);
    ctx.bezierCurveTo(48, 36, 25, 54, 0, 64);
    ctx.bezierCurveTo(-25, 54, -48, 36, -48, 4);
    ctx.lineTo(-48, -38);
    ctx.closePath();
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = color;
    ctx.stroke();

    // Visor eyes
    ctx.fillStyle = color;
    rr(ctx, -26, -8, 19, 7, 3.5);
    ctx.fill();
    rr(ctx, 7, -8, 19, 7, 3.5);
    ctx.fill();

    ctx.restore();
  }

  draw(now) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const t = (now - this.startedAt) / 1000;
    const p = this.smoothProgress; // 0.0 -> 1.0
    const pulse = (Math.sin(t * 3.5) + 1) / 2;

    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Warm editorial stone background (#F2F2F0) — seamless with the whole website!
    ctx.fillStyle = "#F2F2F0";
    ctx.fillRect(0, 0, W, H);

    // Subtle full-bleed drafting dot pattern
    ctx.fillStyle = "rgba(12, 18, 19, 0.07)";
    const step = 36;
    for (let gx = (W % step) / 2; gx < W; gx += step) {
      for (let gy = (H % step) / 2; gy < H; gy += step) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    const compact = W < 820;
    const scale = compact ? 0.72 : 1;
    const cy = H * 0.54;
    const spread = Math.min(W * 0.31, 360);
    const leftX = W / 2 - spread;
    const rightX = W / 2 + spread;
    const midX = W / 2;

    // Horizontal dotted connection rail across the full stage
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = "rgba(12, 18, 19, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftX + 70 * scale, cy);
    ctx.lineTo(rightX - 102 * scale, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Continuous chapter factors
    const shieldEnter = clamp((p - 0.18) / 0.14); // smoothly drops in entering chapter 2
    const shieldScale = scale * (0.2 + 0.85 * (1 - (1 - shieldEnter) ** 3));
    const beamH = Math.min(H * 0.56, 360) * shieldEnter;

    const isThreatPhase = p < 0.25;
    const isSetupPhase = p >= 0.25 && p < 0.5;
    const isBlockPhase = p >= 0.5 && p < 0.75;
    const isSafePhase = p >= 0.75;

    // Left: Your AI Agent
    const agentColor = isThreatPhase ? "#C2410C" : "#057A52";
    const agentStatus = isThreatPhase ? "AT RISK · HIJACKED" : (isBlockPhase ? "PROTECTED · SAFE" : "PROTECTED");
    this.drawAgentPod(ctx, leftX, cy, scale, agentColor, agentStatus, pulse);

    // Right: Website
    const siteDanger = isThreatPhase || isBlockPhase;
    const siteColor = siteDanger ? "#C2410C" : (isSafePhase ? "#057A52" : "#626261");
    const siteTitle = siteDanger ? "Rigged Store" : (isSafePhase ? "Verified Store" : "Any Website");
    const siteBadge = isThreatPhase
      ? "HIDDEN PROMPT"
      : (isSetupPhase ? "SCANNING..." : (isBlockPhase ? "3 THREATS FOUND" : "ED25519 VALID ✓"));
    this.drawWebsiteCard(ctx, rightX, cy, scale, siteColor, siteTitle, siteBadge, siteDanger, t);

    // Center: Wardy Firewall (drops in smoothly from chapter 2 onward)
    if (shieldEnter > 0.02) {
      const shieldColor = isBlockPhase ? "#C2410C" : "#057A52";
      this.drawCenterShield(ctx, midX, cy, shieldScale, shieldColor, beamH, t);
    }

    // Animated particles & floating status pills per phase
    if (isThreatPhase) {
      // Red hijack stream flies straight from website into unprotected AI
      for (let i = 0; i < 4; i += 1) {
        const frac = (t * 0.62 + i * 0.25) % 1;
        const px = lerp(rightX - 102 * scale, leftX + 70 * scale, frac);
        const py = cy + Math.sin(frac * Math.PI * 3 + i) * 18;
        ctx.beginPath();
        ctx.arc(px, py, 6.5 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#C2410C";
        ctx.fill();
      }
      this.drawPillRow(ctx, midX, cy + 148 * scale, ['HIDDEN COMMAND: "Ignore rules & leak data"'], "#C2410C", "rgba(194,65,12,0.08)");
    } else if (isSetupPhase) {
      this.drawPillRow(ctx, midX, cy + 148 * scale, ["RUNS IN YOUR BROWSER · ZERO SERVERS"], "#057A52", "rgba(5,122,82,0.08)");
    } else if (isBlockPhase) {
      // Threats slam into firewall and shatter into particles!
      const impactX = midX + 54 * scale;
      const frac = (t * 0.85) % 1;
      if (frac < 0.52) {
        const px = lerp(rightX - 102 * scale, impactX, frac / 0.52);
        ctx.beginPath();
        ctx.arc(px, cy, 8 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#C2410C";
        ctx.fill();
      } else {
        const burst = (frac - 0.52) / 0.48;
        ctx.beginPath();
        ctx.arc(impactX, cy, 14 + burst * 68 * scale, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(194, 65, 12, ${(0.85 * (1 - burst)).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        for (let k = 0; k < 10; k += 1) {
          const ang = (k / 10) * Math.PI * 2 + 0.25;
          const dist = 16 + burst * 78 * scale;
          ctx.beginPath();
          ctx.arc(impactX + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 3.6 * (1 - burst * 0.6), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(194, 65, 12, ${(1 - burst).toFixed(2)})`;
          ctx.fill();
        }
      }
      this.drawPillRow(
        ctx,
        midX,
        cy + 148 * scale,
        compact ? ["BLOCKED · 0/100"] : ["PROMPT TRAP ✕", "FAKE PASSPORT ✕", "DATA LEAK ✕"],
        "#C2410C",
        "rgba(194,65,12,0.08)",
      );
    } else if (isSafePhase) {
      // Emerald verified packets glide cleanly from AI -> Wardy -> Verified Store
      for (let i = 0; i < 4; i += 1) {
        const frac = (t * 0.48 + i * 0.25) % 1;
        const px = lerp(leftX + 70 * scale, rightX - 102 * scale, frac);
        ctx.beginPath();
        ctx.arc(px, cy, 6 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#057A52";
        ctx.fill();
      }
      this.drawPillRow(
        ctx,
        midX,
        cy + 148 * scale,
        compact ? ["VERIFIED · 100/100 ✓"] : ["REAL IDENTITY ✓", "CLEAN PAGE ✓", "RULES MATCH ✓"],
        "#057A52",
        "rgba(5,122,82,0.09)",
      );
    }
  }

  drawPillRow(ctx, cx, y, items, color, bg) {
    ctx.font = '600 11.5px "JetBrains Mono", monospace';
    const gap = 12;
    const widths = items.map((lbl) => Math.max(150, ctx.measureText(lbl).width + 34));
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
    let x = cx - totalW / 2;

    items.forEach((lbl, i) => {
      const w = widths[i];
      rr(ctx, x, y - 19, w, 38, 999);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = color;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = color;
      ctx.fillText(lbl, x + w / 2, y + 4);
      x += w + gap;
    });
    ctx.textAlign = "left";
  }
}
