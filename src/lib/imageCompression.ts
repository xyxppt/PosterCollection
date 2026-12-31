import { type CompressedImage, FIELD_LIMITS } from '../types/poster';

let webpSupportedCache: boolean | null = null;

function supportsWebP(): boolean {
  if (webpSupportedCache !== null) return webpSupportedCache;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    webpSupportedCache = canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    webpSupportedCache = false;
  }
  return webpSupportedCache;
}

async function decodeImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('無法讀取圖片檔案，請確認格式是否為 JPEG、PNG 或 WebP。'));
    };
    img.src = objectUrl;
  });
}

async function encodeScaled(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
  maxChars: number,
  initialQuality: number,
): Promise<CompressedImage> {
  const mimeType: 'image/webp' | 'image/jpeg' = supportsWebP() ? 'image/webp' : 'image/jpeg';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('瀏覽器不支援圖片壓縮處理。');
  }

  let scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  let quality = initialQuality;

  for (let attempt = 0; attempt < 10; attempt++) {
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);

    const dataUrl = canvas.toDataURL(mimeType, quality);
    if (dataUrl.length <= maxChars && dataUrl.length <= FIELD_LIMITS.mediaMaxChars) {
      return {
        dataUrl,
        mimeType,
        width,
        height,
        sizeBytes: dataUrl.length,
      };
    }

    if (quality > 0.45) {
      quality = Math.max(0.4, quality - 0.12);
    } else {
      scale *= 0.8;
    }
  }

  // Final aggressive pass
  const width = Math.max(1, Math.round(srcWidth * Math.min(scale, 0.5)));
  const height = Math.max(1, Math.round(srcHeight * Math.min(scale, 0.5)));
  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(source, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.45);
  if (dataUrl.length > FIELD_LIMITS.mediaMaxChars) {
    throw new Error('圖片檔案過大，壓縮後仍超過儲存上限，請換一張較小的照片。');
  }

  return {
    dataUrl,
    mimeType: 'image/jpeg',
    width,
    height,
    sizeBytes: dataUrl.length,
  };
}

export async function compressPosterFile(file: File): Promise<{
  poster: CompressedImage;
  thumb: CompressedImage;
}> {
  const decoded = await decodeImageSource(file);
  try {
    const [poster, thumb] = await Promise.all([
      encodeScaled(decoded.source, decoded.width, decoded.height, 1280, 480000, 0.82),
      encodeScaled(decoded.source, decoded.width, decoded.height, 380, 90000, 0.74),
    ]);
    return { poster, thumb };
  } finally {
    decoded.cleanup();
  }
}

export async function compressTicketFile(file: File): Promise<CompressedImage> {
  const decoded = await decodeImageSource(file);
  try {
    return await encodeScaled(decoded.source, decoded.width, decoded.height, 1200, 420000, 0.78);
  } finally {
    decoded.cleanup();
  }
}

export function formatByteSize(chars: number): string {
  // Base64 length ≈ 4/3 raw byte size
  const kb = Math.round((chars * 0.75) / 1024);
  return `${kb} KB`;
}
