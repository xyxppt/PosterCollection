import { getTodayLocalDate, type PosterRecord } from '../types/poster';
import { fetchMediaDataUrl } from './posterService';

export interface ShareImageOptions {
  heading: string;
  contactNote: string;
  theme: 'dark' | 'light';
}

export interface GeneratedShareImage {
  dataUrl: string;
  blob: Blob;
  fileName: string;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

export async function generateExchangeShareImage(
  uid: string,
  posters: PosterRecord[],
  options: ShareImageOptions,
): Promise<GeneratedShareImage> {
  const isDark = options.theme === 'dark';
  const palette = isDark
    ? {
        bg: '#0c0d10',
        card: '#161920',
        border: 'rgba(244, 243, 239, 0.12)',
        ink: '#f4f3ef',
        muted: '#a1a3ad',
        accent: '#d9a441',
        placeholder: '#222630',
      }
    : {
        bg: '#f6f5f0',
        card: '#ffffff',
        border: 'rgba(24, 24, 27, 0.12)',
        ink: '#18181b',
        muted: '#5b5b63',
        accent: '#9a6d14',
        placeholder: '#e7e4db',
      };

  const width = 1080;
  const padX = 52;
  const cols = posters.length <= 2 ? Math.max(1, posters.length) : posters.length <= 4 ? 2 : 3;
  const gap = 26;
  const cardW = (width - padX * 2 - gap * (cols - 1)) / cols;
  const imgH = Math.round(cardW * 1.45);
  const textAreaH = cols === 1 ? 148 : 138;
  const cardH = imgH + textAreaH;
  const rows = Math.ceil(posters.length / cols);

  const headerH = options.contactNote.trim() ? 186 : 148;
  const footerH = 88;
  const height = headerH + rows * cardH + Math.max(0, rows - 1) * gap + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('無法建立分享圖片畫布。');

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = palette.accent;
  ctx.font = '600 22px "Noto Sans TC", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('影藏海報 · 交換清單', padX, 62);

  ctx.fillStyle = palette.ink;
  ctx.font = '700 44px "Noto Sans TC", "Plus Jakarta Sans", sans-serif';
  const heading = (options.heading.trim() || '可交換電影海報');
  ctx.fillText(truncateText(ctx, heading, width - padX * 2), padX, 118);

  if (options.contactNote.trim()) {
    ctx.fillStyle = palette.muted;
    ctx.font = '400 24px "Noto Sans TC", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, options.contactNote.trim(), width - padX * 2), padX, 158);
  }

  // Load images in parallel
  const loadedImages = await Promise.all(
    posters.map(async (p) => {
      const dataUrl = await fetchMediaDataUrl(uid, p.posterMediaId || p.posterThumbId);
      if (!dataUrl) return null;
      return loadHtmlImage(dataUrl);
    }),
  );

  // Draw poster cards
  posters.forEach((poster, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (cardW + gap);
    const y = headerH + row * (cardH + gap);

    drawRoundedRect(ctx, x, y, cardW, cardH, 20);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Image clip
    ctx.save();
    drawRoundedRect(ctx, x + 2, y + 2, cardW - 4, imgH - 2, 18);
    ctx.clip();

    const img = loadedImages[idx];
    if (img) {
      // Object-cover crop centered
      const targetRatio = cardW / imgH;
      const srcRatio = img.naturalWidth / img.naturalHeight;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (srcRatio > targetRatio) {
        sw = img.naturalHeight * targetRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / targetRatio;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, x, y, cardW, imgH);
    } else {
      ctx.fillStyle = palette.placeholder;
      ctx.fillRect(x, y, cardW, imgH);
    }
    ctx.restore();

    // Quantity tag when > 1
    if (poster.quantity > 1) {
      ctx.save();
      drawRoundedRect(ctx, x + cardW - 76, y + 14, 62, 34, 8);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 20px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`×${poster.quantity}`, x + cardW - 45, y + 38);
      ctx.restore();
    }

    // Card text
    const tx = x + 18;
    const maxTw = cardW - 36;
    ctx.textAlign = 'left';

    ctx.fillStyle = palette.ink;
    ctx.font = '700 24px "Noto Sans TC", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, poster.title, maxTw), tx, y + imgH + 38);

    const spec = [poster.weekLabel, poster.format, poster.size, poster.version]
      .filter(Boolean)
      .join(' · ') || poster.condition || '可交換';
    ctx.fillStyle = palette.muted;
    ctx.font = '400 18px "Noto Sans TC", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, spec, maxTw), tx, y + imgH + 72);

    const bottomNote = poster.tradeNote.trim()
      ? poster.tradeNote.trim()
      : poster.condition
        ? `品相：${poster.condition}`
        : '';
    if (bottomNote) {
      ctx.fillStyle = palette.accent;
      ctx.font = '500 18px "Noto Sans TC", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, bottomNote, maxTw), tx, y + imgH + 106);
    }
  });

  // Footer
  ctx.fillStyle = palette.muted;
  ctx.font = '400 20px "Noto Sans TC", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`共 ${posters.length} 款 · ${getTodayLocalDate()}`, padX, height - 34);
  ctx.textAlign = 'right';
  ctx.fillText('影藏海報', width - padX, height - 34);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('圖片輸出失敗。'))), 'image/png');
  });

  return {
    dataUrl,
    blob,
    fileName: `海報交換清單_${getTodayLocalDate()}.png`,
  };
}
