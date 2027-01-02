import React, { useEffect, useRef } from 'react';

interface IntroOverlayProps {
  title?: string;
  onFinish: () => void;
}

interface Cell {
  x: number;
  y: number;
  char: string;
  interval: number;
  nextChangeAt: number;
  normDist: number;
  jitter: number;
  baseAlpha: number;
  tint: number; // 0 = cool cyan, 1 = bright ice-white
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const TOTAL_DURATION_MS = 3050;
const ANIMATION_SPEED = 0.75; // ~25% slower overall (~4.07s real time)
const SKIP_FADE_MS = 180;
const CYAN_FILL_STYLES = Array.from(
  { length: 26 },
  (_, i) => `rgba(116, 224, 248, ${((i / 25) * 0.86).toFixed(2)})`,
);
const ICE_FILL_STYLES = Array.from(
  { length: 26 },
  (_, i) => `rgba(218, 252, 255, ${(i / 25).toFixed(2)})`,
);

function randomGlyph(): string {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeInOutQuad(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
}

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  title = '影藏海報',
  onFinish,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(false);
  const skipStartRef = useRef<number | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const triggerSkip = () => {
    if (finishedRef.current || skipStartRef.current !== null) return;
    skipStartRef.current = performance.now();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      onFinishRef.current();
      return;
    }

    const titleChars = Array.from(title);
    const titleLength = titleChars.length;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let cells: Cell[] = [];
    let cellFontSize = 15;
    let titleFontSize = 52;
    let titleSpacing = 66;

    // Scramble state for center title slots
    const slotChars = titleChars.map(() => randomGlyph());
    const slotNextChange = titleChars.map((_, i) => 40 + i * 18);
    // Left-to-right lock-in timestamps across the ~3s timeline
    const lockStartMs = 1220;
    const lockStepMs = 230;
    const lockTimes = titleChars.map((_, i) => lockStartMs + i * lockStepMs);

    const buildGrid = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Adaptive sizing (~20% smaller glyphs/title) with tighter spacing for denser coverage
      const minSide = Math.min(width, height);
      cellFontSize = Math.max(10, Math.min(14, Math.round((minSide / 26) * 0.8)));
      const stepX = Math.max(12, Math.round(cellFontSize * 1.15));
      const stepY = Math.max(13, Math.round(cellFontSize * 1.28));

      const rawTitleSize = Math.round((width / Math.max(titleLength + 2.4, 5.8)) * 0.8);
      const maxFitTitleSize = Math.floor(
        (width * 0.88) / Math.max(1, (titleLength - 1) * 1.28 + 1),
      );
      titleFontSize = Math.max(24, Math.min(58, rawTitleSize, maxFitTitleSize));
      titleSpacing = Math.round(titleFontSize * 1.28);

      const cols = Math.ceil(width / stepX) + 2;
      const rows = Math.ceil(height / stepY) + 2;
      const offsetX = (width - (cols - 1) * stepX) / 2;
      const offsetY = (height - (rows - 1) * stepY) / 2;

      const cx = width / 2;
      const cy = height / 2;
      const maxDist = Math.hypot(cx, cy) || 1;
      const nextCells: Cell[] = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = offsetX + c * stepX;
          const y = offsetY + r * stepY;
          const dist = Math.hypot(x - cx, y - cy);
          const normDist = dist / maxDist;
          nextCells.push({
            x,
            y,
            char: randomGlyph(),
            // Varied independent cycling speeds (fast crisp shimmer vs. slower pulse)
            interval: 38 + Math.random() * 195,
            nextChangeAt: Math.random() * 140,
            normDist,
            jitter: (Math.random() - 0.5) * 0.16,
            baseAlpha: 0.34 + Math.random() * 0.58,
            tint: Math.random() > 0.62 ? 1 : 0,
          });
        }
      }

      cells = nextCells;
    };

    buildGrid();

    const handleResize = () => buildGrid();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerSkip();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);

    const startTime = performance.now();
    let rafId = 0;

    const finish = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onFinishRef.current();
    };

    const renderFrame = (now: number) => {
      if (finishedRef.current) return;

      const elapsed = (now - startTime) * ANIMATION_SPEED;

      // Global overlay alpha (handles final fade-out or fast skip fade)
      let globalAlpha = 1;
      if (skipStartRef.current !== null) {
        const skipProgress = (now - skipStartRef.current) / SKIP_FADE_MS;
        globalAlpha = 1 - easeOutCubic(skipProgress);
        if (skipProgress >= 1) {
          finish();
          return;
        }
      } else if (elapsed >= 2600) {
        const outProgress = (elapsed - 2600) / (TOTAL_DURATION_MS - 2600);
        globalAlpha = 1 - easeInOutQuad(outProgress);
        if (elapsed >= TOTAL_DURATION_MS) {
          finish();
          return;
        }
      }

      // Fade entire overlay (background + canvas + hint) for smooth reveal
      const overlayEl = containerRef.current;
      if (overlayEl) {
        overlayEl.style.opacity = String(Math.max(0, Math.min(1, globalAlpha)));
      }

      // Deep black cinema canvas
      ctx.fillStyle = '#030508';
      ctx.fillRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;

      // Subtle atmospheric radial cyan core glow behind the center title
      const coreGlowStrength =
        elapsed < 220
          ? easeOutCubic(elapsed / 220) * 0.28
          : elapsed < 2150
            ? 0.28 + ((elapsed - 220) / 1930) * 0.22
            : 0.5;
      const gradRadius = Math.max(160, Math.min(width, height) * 0.52);
      const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, gradRadius);
      grad.addColorStop(0, `rgba(110, 238, 255, ${(coreGlowStrength * 0.34).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(42, 185, 220, ${(coreGlowStrength * 0.14).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(3, 5, 8, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Matrix fade-in (0–280ms) and outer-to-inner collapse (320–1520ms)
      const introIn = easeOutCubic(elapsed / 280);
      const collapseProgress = Math.max(0, Math.min(1, (elapsed - 320) / 1200));
      // Active wave sweeps inward from normDist 1.15 -> 0.0
      const waveRadius = 1.15 - collapseProgress * 1.18;

      ctx.font = `500 ${cellFontSize}px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Reuse pre-allocated fill style strings and avoid redundant state writes on mobile
      let lastFillStyle = '';
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];

        if (elapsed >= cell.nextChangeAt) {
          cell.char = randomGlyph();
          cell.nextChangeAt = elapsed + cell.interval;
        }

        const effectiveDist = cell.normDist + cell.jitter;
        // Outside the wave fades out smoothly; just inside the wave edge gets a crisp bright flash
        const waveDelta = waveRadius - effectiveDist;
        if (waveDelta <= -0.18) continue;

        let life = 1;
        if (waveDelta < 0.16) {
          life = Math.max(0, (waveDelta + 0.18) / 0.34);
        }

        // Dim characters directly underneath the center title once title starts locking in
        const titleFadeUnder =
          elapsed > 1050 && Math.abs(cell.y - cy) < titleFontSize * 0.85 && Math.abs(cell.x - cx) < titleSpacing * titleLength * 0.58
            ? Math.max(0, 1 - (elapsed - 1050) / 280)
            : 1;

        // Subtle cyan-white shimmer when a glyph is on the dissolving edge
        const edgeBoost = collapseProgress > 0 && waveDelta > -0.05 && waveDelta < 0.16 ? 0.35 : 0;
        const alpha = Math.min(1, (cell.baseAlpha * life + edgeBoost * life) * introIn * titleFadeUnder);

        if (alpha < 0.03) continue;

        const styleIdx = Math.min(25, Math.max(0, Math.round(alpha * 25)));
        const nextFill =
          edgeBoost > 0 || cell.tint === 1 ? ICE_FILL_STYLES[styleIdx] : CYAN_FILL_STYLES[styleIdx];
        if (nextFill !== lastFillStyle) {
          ctx.fillStyle = nextFill;
          lastFillStyle = nextFill;
        }
        ctx.fillText(cell.char, cell.x, cell.y);
      }

      // Center title slots: keep scrambling, then lock left-to-right into app name
      if (elapsed >= 760) {
        const titleAppear = easeOutCubic((elapsed - 760) / 360);
        const totalWidth = (titleLength - 1) * titleSpacing;
        const startX = cx - totalWidth / 2;

        // Subtle ambient bloom halo for title area after all letters lock
        const allLockedAt = lockTimes[lockTimes.length - 1] ?? 1900;
        const postLockBoost =
          elapsed >= allLockedAt
            ? 0.5 + 0.5 * Math.sin(((elapsed - allLockedAt) / 480) * Math.PI)
            : 0;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let i = 0; i < titleLength; i++) {
          const x = startX + i * titleSpacing;
          const locked = elapsed >= lockTimes[i];

          if (!locked) {
            if (elapsed >= slotNextChange[i]) {
              slotChars[i] = randomGlyph();
              slotNextChange[i] = elapsed + 42 + (i % 2) * 14;
            }

            // Crisp cycling placeholder glyph at center scale
            ctx.save();
            ctx.font = `600 ${Math.round(titleFontSize * 0.82)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
            ctx.fillStyle = `rgba(166, 242, 255, ${(titleAppear * 0.9).toFixed(3)})`;
            ctx.shadowColor = 'rgba(110, 238, 255, 0.75)';
            ctx.shadowBlur = 14;
            ctx.fillText(slotChars[i], x, cy);
            ctx.restore();
          } else {
            const sinceLock = elapsed - lockTimes[i];
            const settle = easeOutCubic(sinceLock / 260);
            const flash = Math.max(0, 1 - sinceLock / 340);
            const scale = 1.08 - settle * 0.08;
            const blur = 14 + flash * 16 + postLockBoost * 8;

            ctx.save();
            ctx.translate(x, cy);
            ctx.scale(scale, scale);
            ctx.font = `700 ${titleFontSize}px "Noto Sans TC", "Plus Jakarta Sans", system-ui, sans-serif`;
            ctx.shadowColor = `rgba(130, 242, 255, ${(0.55 + flash * 0.35 + postLockBoost * 0.2).toFixed(3)})`;
            ctx.shadowBlur = blur;
            ctx.fillStyle = flash > 0.2 ? '#f4feff' : '#e8fbff';
            ctx.fillText(titleChars[i], 0, 0);
            ctx.restore();
          }
        }

        // Minimalist original glowing hairline rule beneath locked title
        if (elapsed >= lockStartMs) {
          const lineProgress = easeOutCubic((elapsed - lockStartMs) / 920);
          const halfLine = (totalWidth * 0.62 + titleFontSize * 0.35) * lineProgress;
          const lineY = cy + titleFontSize * 0.82;

          ctx.save();
          const lineGrad = ctx.createLinearGradient(cx - halfLine, lineY, cx + halfLine, lineY);
          lineGrad.addColorStop(0, 'rgba(116, 232, 255, 0)');
          lineGrad.addColorStop(0.5, `rgba(210, 250, 255, ${(0.55 + postLockBoost * 0.25).toFixed(3)})`);
          lineGrad.addColorStop(1, 'rgba(116, 232, 255, 0)');
          ctx.fillStyle = lineGrad;
          ctx.fillRect(cx - halfLine, lineY, halfLine * 2, 1.5);
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [title]);

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label={`跳過 ${title} 開場動畫`}
      onClick={triggerSkip}
      className="fixed inset-0 z-[100] bg-[#030508] select-none cursor-pointer touch-manipulation"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <span className="pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 pb-safe text-[11px] tracking-[0.2em] text-[#a6eaf8]/50">
        點擊跳過
      </span>
    </div>
  );
};
