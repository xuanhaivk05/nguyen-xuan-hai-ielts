import type { CustomPromptImage } from '@/types/contracts';

const ALLOWED_MIME_TYPES = new Set<CustomPromptImage['mimeType']>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const MAX_DIMENSION = 1600;
const MAX_BASE64_LENGTH = 5_500_000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image format.'));
    img.src = src;
  });
}

export interface ProcessedUploadImage extends CustomPromptImage {
  previewDataUrl: string;
  fileName: string;
}

/**
 * Reads an uploaded/dropped image file and scales down oversized screenshots/photos
 * via canvas so payloads stay fast and well below serverless limits.
 */
export async function processUploadedPromptImage(file: File): Promise<ProcessedUploadImage> {
  const rawMime = file.type.toLowerCase();
  const mimeType: CustomPromptImage['mimeType'] = ALLOWED_MIME_TYPES.has(
    rawMime as CustomPromptImage['mimeType'],
  )
    ? (rawMime as CustomPromptImage['mimeType'])
    : 'image/png';

  const dataUrl = await readFileAsDataUrl(file);
  const commaIdx = dataUrl.indexOf(',');
  const rawBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

  // Attempt canvas downscale when running in a full browser environment (skip if canvas unavailable)
  if (typeof document !== 'undefined' && mimeType !== 'image/gif') {
    try {
      const img = await loadImage(dataUrl);
      const { naturalWidth, naturalHeight } = img;
      const needsResize =
        naturalWidth > MAX_DIMENSION ||
        naturalHeight > MAX_DIMENSION ||
        rawBase64.length > MAX_BASE64_LENGTH;

      if (needsResize && naturalWidth > 0 && naturalHeight > 0) {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(naturalWidth, naturalHeight));
        const targetW = Math.max(1, Math.round(naturalWidth * scale));
        const targetH = Math.max(1, Math.round(naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const outMime = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
          const compressedUrl = canvas.toDataURL(outMime, 0.88);
          const outComma = compressedUrl.indexOf(',');
          const outBase64 = outComma >= 0 ? compressedUrl.slice(outComma + 1) : compressedUrl;
          return {
            base64: outBase64,
            mimeType: outMime,
            previewDataUrl: compressedUrl,
            fileName: file.name,
          };
        }
      }
    } catch {
      // Fall back to original file bytes if canvas resizing is unsupported (e.g. jsdom)
    }
  }

  return {
    base64: rawBase64,
    mimeType,
    previewDataUrl: dataUrl,
    fileName: file.name,
  };
}
