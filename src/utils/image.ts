const MAX_IMAGE_SIDE = 1600;
const MAX_THUMB_SIDE = 420;
const IMAGE_QUALITY = 0.84;
const THUMB_QUALITY = 0.78;

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível decodificar a imagem selecionada.'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        // Fallback to JPEG if WebP encoding is unsupported in the browser
        if (mimeType !== 'image/jpeg') {
          canvas.toBlob(
            (fallbackBlob) => {
              if (fallbackBlob) {
                resolve(fallbackBlob);
              } else {
                reject(new Error('Falha ao comprimir a imagem no dispositivo.'));
              }
            },
            'image/jpeg',
            quality
          );
          return;
        }
        reject(new Error('Falha ao comprimir a imagem no dispositivo.'));
      },
      mimeType,
      quality
    );
  });
}

function drawResized(
  img: HTMLImageElement,
  maxSide: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  const scale = Math.min(1, maxSide / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico 2D indisponível neste navegador.');
  }

  ctx.drawImage(img, 0, 0, width, height);
  return { canvas, width, height };
}

export async function processProgressPhoto(file: File): Promise<{
  imageBlob: Blob;
  thumbnailBlob: Blob;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }

  const img = await loadImageElement(file);
  const preferredMime = 'image/webp';

  const main = drawResized(img, MAX_IMAGE_SIDE);
  const imageBlob = await canvasToBlob(main.canvas, preferredMime, IMAGE_QUALITY);

  const thumb = drawResized(img, MAX_THUMB_SIDE);
  const thumbnailBlob = await canvasToBlob(thumb.canvas, preferredMime, THUMB_QUALITY);

  return {
    imageBlob,
    thumbnailBlob,
    mimeType: imageBlob.type || 'image/jpeg',
    width: main.width,
    height: main.height,
    sizeBytes: imageBlob.size
  };
}

export async function createThumbnailFromBlob(blob: Blob): Promise<Blob> {
  try {
    const img = await loadImageElement(blob);
    const thumb = drawResized(img, MAX_THUMB_SIDE);
    return await canvasToBlob(thumb.canvas, 'image/webp', THUMB_QUALITY);
  } catch {
    // Graceful fallback in non-canvas environments (e.g., jsdom tests)
    return blob;
  }
}
