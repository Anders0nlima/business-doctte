/**
 * Utilitários de validação e redimensionamento de imagens de marca (logos, favicon e ícones PWA).
 * Funções geométricas e de validação são puras (testáveis via node:test).
 */

export const ALLOWED_BRAND_IMAGE_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

export const MAX_BRAND_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Valida tipo MIME e tamanho antes do upload ao Storage.
 */
export function validateBrandImageFile(file, maxBytes = MAX_BRAND_IMAGE_BYTES) {
  if (!file) {
    return { valid: false, error: 'Nenhum arquivo selecionado.' };
  }

  const mime = String(file.type || '').toLowerCase();
  if (!ALLOWED_BRAND_IMAGE_TYPES.includes(mime)) {
    return {
      valid: false,
      error: 'Formato não permitido. Utilize PNG, JPG, WEBP ou ICO (SVG é bloqueado por segurança).',
    };
  }

  if (Number(file.size) > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1).replace('.0', '');
    return {
      valid: false,
      error: `Arquivo muito grande. O limite máximo é ${maxMb} MB.`,
    };
  }

  return { valid: true, error: null };
}

/**
 * Calcula retângulo centralizado (aspect-fit) dentro de um quadrado alvo sem distorção.
 */
export function computeSquareContainedRect(srcWidth, srcHeight, targetSize, paddingRatio = 0.08) {
  const w = Math.max(1, Number(srcWidth) || 1);
  const h = Math.max(1, Number(srcHeight) || 1);
  const size = Math.max(16, Number(targetSize) || 192);
  const pad = Math.max(0, Math.min(0.3, Number(paddingRatio) || 0));

  const innerSize = size * (1 - pad * 2);
  const scale = Math.min(innerSize / w, innerSize / h);
  const drawWidth = Math.round(w * scale);
  const drawHeight = Math.round(h * scale);
  const x = Math.round((size - drawWidth) / 2);
  const y = Math.round((size - drawHeight) / 2);

  return { x, y, width: drawWidth, height: drawHeight, size };
}

function loadImageElementFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível decodificar a imagem enviada.'));
    };
    img.src = url;
  });
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Falha ao converter imagem para PNG.'));
        else resolve(blob);
      },
      'image/png',
      0.95
    );
  });
}

/**
 * Gera um Blob PNG quadrado redimensionado (ideal para ícones PWA e favicon).
 */
export async function generateSquarePngBlob(file, targetSize, { background = null, paddingRatio = 0.08 } = {}) {
  const img = await loadImageElementFromFile(file);
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico 2D indisponível neste navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, targetSize, targetSize);
  } else {
    ctx.clearRect(0, 0, targetSize, targetSize);
  }

  const rect = computeSquareContainedRect(img.naturalWidth || img.width, img.naturalHeight || img.height, targetSize, paddingRatio);
  ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height);
  return canvasToPngBlob(canvas);
}

/**
 * A partir de 1 único ícone quadrado enviado pelo cliente, gera o pacote completo PWA + Favicon.
 */
export async function generatePwaIconBundle(file) {
  const validation = validateBrandImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const [icon512Blob, icon192Blob, faviconBlob] = await Promise.all([
    generateSquarePngBlob(file, 512, { background: '#ffffff', paddingRatio: 0.08 }),
    generateSquarePngBlob(file, 192, { background: '#ffffff', paddingRatio: 0.08 }),
    generateSquarePngBlob(file, 64, { background: null, paddingRatio: 0.04 }),
  ]);

  return {
    icon512Blob,
    icon192Blob,
    faviconBlob,
  };
}
