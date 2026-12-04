import type { ColorGradeConfig, LutPresetDefinition, ParsedCubeLut } from '../types/editor';
import { clamp } from './timecode';

export const BUILTIN_LUTS: LutPresetDefinition[] = [
  {
    id: 'none',
    name: 'Rec.709 Neutral',
    subtitleId: 'Warna asli tanpa LUT',
    subtitleEn: 'Original color without LUT',
    tintRgb: [0, 0, 0],
    contrastBoost: 0,
    saturationBoost: 0,
    shadowTint: [0, 0, 0],
    highlightTint: [0, 0, 0],
    swatchColors: ['#52525b', '#a1a1aa', '#e4e4e7'],
  },
  {
    id: 'teal-orange-cinema',
    name: 'Nusantara Teal & Amber',
    subtitleId: 'Sinematik bayangan dingin, highlight hangat',
    subtitleEn: 'Cinematic cool shadows, warm highlights',
    tintRgb: [4, 2, -4],
    contrastBoost: 14,
    saturationBoost: 8,
    shadowTint: [-14, 6, 16],
    highlightTint: [18, 8, -12],
    swatchColors: ['#0f4c5c', '#d97706', '#fef3c7'],
  },
  {
    id: 'kodak-2383-warm',
    name: 'Film 2383 Warm Print',
    subtitleId: 'Kontras film 35mm dengan warna kulit alami',
    subtitleEn: '35mm print contrast with rich organic skin tones',
    tintRgb: [8, 3, -6],
    contrastBoost: 18,
    saturationBoost: 4,
    shadowTint: [-6, -2, 8],
    highlightTint: [14, 10, -8],
    swatchColors: ['#292524', '#b45309', '#fde68a'],
  },
  {
    id: 'eterna-muted',
    name: 'Eterna Documentary',
    subtitleId: 'Nada lembut dan dynamic range luas',
    subtitleEn: 'Soft tonal roll-off and wide latitude',
    tintRgb: [-2, 4, 2],
    contrastBoost: -8,
    saturationBoost: -18,
    shadowTint: [2, 6, 8],
    highlightTint: [4, 4, 0],
    swatchColors: ['#334155', '#64748b', '#cbd5e1'],
  },
  {
    id: 'noir-silver',
    name: 'Silver Noir Mono',
    subtitleId: 'Hitam-putih kontras tinggi bergaya editorial',
    subtitleEn: 'High-contrast editorial monochrome',
    tintRgb: [0, 0, 0],
    contrastBoost: 28,
    saturationBoost: -100,
    shadowTint: [-4, -4, -2],
    highlightTint: [6, 6, 4],
    swatchColors: ['#09090b', '#52525b', '#f4f4f5'],
  },
  {
    id: 'broadcast-vivid',
    name: 'Broadcast Vivid 4K',
    subtitleId: 'Tajam dan bersih untuk komersial & promo',
    subtitleEn: 'Crisp commercial punch for product promos',
    tintRgb: [2, 2, 2],
    contrastBoost: 12,
    saturationBoost: 20,
    shadowTint: [-4, -2, 2],
    highlightTint: [6, 6, 6],
    swatchColors: ['#1d4ed8', '#0284c7', '#f59e0b'],
  },
  {
    id: 'sacred-warm-cinema',
    name: 'Warm Sacred Cinema',
    subtitleId: 'Warna kulit & jubah cokelat hangat menyatu dengan B-Roll Alkitab',
    subtitleEn: 'Warm balanced skin tones & brown habit matching biblical B-roll',
    tintRgb: [5, 2, -4],
    contrastBoost: 9,
    saturationBoost: -4,
    shadowTint: [-4, -2, 6],
    highlightTint: [12, 8, -6],
    swatchColors: ['#3b2a22', '#b07d44', '#f3dfb6'],
  },
  {
    id: 'church-tungsten-fix',
    name: 'Koreksi Tungsten Altar',
    subtitleId: 'Menetralkan lampu altar kekuningan agar kulit tetap natural',
    subtitleEn: 'Neutralizes warm tungsten altar lights for natural skin tones',
    tintRgb: [-10, -2, 12],
    contrastBoost: 6,
    saturationBoost: -8,
    shadowTint: [-4, 0, 8],
    highlightTint: [-8, -2, 10],
    swatchColors: ['#2c3545', '#8c8378', '#e6e4df'],
  },
  {
    id: 'hall-fluorescent-fix',
    name: 'Koreksi Neon Aula',
    subtitleId: 'Menghilangkan semburat hijau neon & menjinakkan dinding putih',
    subtitleEn: 'Removes green fluorescent cast and softens bright white walls',
    tintRgb: [7, -9, 4],
    contrastBoost: 10,
    saturationBoost: 5,
    shadowTint: [2, -4, 4],
    highlightTint: [6, -6, -2],
    swatchColors: ['#3d2e38', '#a6877c', '#f2e8df'],
  },
  {
    id: 'liturgy-advent-purple',
    name: 'Liturgi Ungu (Adven)',
    subtitleId: 'Nuansa ungu-violet lembut khas masa Adven & Prapaskah',
    subtitleEn: 'Soft liturgical violet tone for Advent & Lent bumpers',
    tintRgb: [8, -8, 18],
    contrastBoost: 11,
    saturationBoost: -6,
    shadowTint: [10, -10, 22],
    highlightTint: [8, 2, 12],
    swatchColors: ['#2e1d4a', '#6b4c9a', '#d8cce8'],
  },
  {
    id: 'liturgy-easter-gold',
    name: 'Liturgi Emas (Paskah)',
    subtitleId: 'Highlight emas hangat & lembut untuk Paskah dan Hari Raya',
    subtitleEn: 'Soft luminous golden warmth for Easter & Solemnities',
    tintRgb: [10, 6, -10],
    contrastBoost: 8,
    saturationBoost: 6,
    shadowTint: [4, 2, -4],
    highlightTint: [18, 14, -12],
    swatchColors: ['#5c4520', '#d4a342', '#fff4d6'],
  },
];

export function parseCubeLut(cubeText: string, fallbackTitle = 'Custom LUT'): ParsedCubeLut {
  const lines = cubeText.split(/\r?\n/);
  let title = fallbackTitle;
  let size = 0;
  const data: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.toUpperCase().startsWith('TITLE')) {
      const match = line.match(/TITLE\s+"?([^"]+)"?/i);
      if (match?.[1]) title = match[1].trim();
      continue;
    }

    if (line.toUpperCase().startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      const parsed = Number.parseInt(parts[1] ?? '0', 10);
      if (Number.isFinite(parsed) && parsed >= 2 && parsed <= 65) {
        size = parsed;
      }
      continue;
    }

    if (
      line.toUpperCase().startsWith('DOMAIN_MIN') ||
      line.toUpperCase().startsWith('DOMAIN_MAX') ||
      line.toUpperCase().startsWith('LUT_1D_SIZE')
    ) {
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number.parseFloat(parts[0]);
      const g = Number.parseFloat(parts[1]);
      const b = Number.parseFloat(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        data.push(clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1));
      }
    }
  }

  if (size < 2) {
    const inferred = Math.round(Math.cbrt(data.length / 3));
    if (inferred >= 2 && inferred * inferred * inferred * 3 === data.length) {
      size = inferred;
    } else {
      throw new Error('Invalid .cube file: missing or unsupported LUT_3D_SIZE');
    }
  }

  const expectedLen = size * size * size * 3;
  if (data.length < expectedLen) {
    throw new Error(
      `Incomplete .cube LUT data: expected ${expectedLen / 3} entries, got ${data.length / 3}`
    );
  }

  return {
    title,
    size,
    data: data.slice(0, expectedLen),
  };
}

export function sampleLut3D(
  lut: ParsedCubeLut,
  rIn: number,
  gIn: number,
  bIn: number
): [number, number, number] {
  const s = lut.size;
  const maxIdx = s - 1;
  const r = clamp(rIn, 0, 1) * maxIdx;
  const g = clamp(gIn, 0, 1) * maxIdx;
  const b = clamp(bIn, 0, 1) * maxIdx;

  const r0 = Math.floor(r);
  const g0 = Math.floor(g);
  const b0 = Math.floor(b);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);

  const fr = r - r0;
  const fg = g - g0;
  const fb = b - b0;

  // Standard Adobe .cube ordering: Red changes fastest, then Green, then Blue
  const idx = (ri: number, gi: number, bi: number) => (bi * s * s + gi * s + ri) * 3;

  const c000 = idx(r0, g0, b0);
  const c100 = idx(r1, g0, b0);
  const c010 = idx(r0, g1, b0);
  const c110 = idx(r1, g1, b0);
  const c001 = idx(r0, g0, b1);
  const c101 = idx(r1, g0, b1);
  const c011 = idx(r0, g1, b1);
  const c111 = idx(r1, g1, b1);

  const d = lut.data;
  const out: [number, number, number] = [0, 0, 0];

  for (let ch = 0; ch < 3; ch++) {
    const c00 = d[c000 + ch] * (1 - fr) + d[c100 + ch] * fr;
    const c10 = d[c010 + ch] * (1 - fr) + d[c110 + ch] * fr;
    const c01 = d[c001 + ch] * (1 - fr) + d[c101 + ch] * fr;
    const c11 = d[c011 + ch] * (1 - fr) + d[c111 + ch] * fr;

    const c0 = c00 * (1 - fg) + c10 * fg;
    const c1 = c01 * (1 - fg) + c11 * fg;

    out[ch] = clamp(c0 * (1 - fb) + c1 * fb, 0, 1);
  }

  return out;
}

export function applyColorGradeToPixel(
  r255: number,
  g255: number,
  b255: number,
  grade: ColorGradeConfig,
  layerOpacity = 1
): [number, number, number] {
  const alpha = clamp(layerOpacity, 0, 1);
  if (alpha <= 0.001) return [r255, g255, b255];

  let r = r255;
  let g = g255;
  let b = b255;

  // 1. Exposure (EV multiplier)
  if (grade.exposure !== 0) {
    const expMul = Math.pow(2, grade.exposure * 0.55);
    r *= expMul;
    g *= expMul;
    b *= expMul;
  }

  // 2. Temperature & Tint
  r += grade.temperature * 0.42;
  b -= grade.temperature * 0.42;
  g += grade.tint * 0.32;

  // 3. Highlights & Shadows tonal lift
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (grade.shadows !== 0) {
    const shadowWeight = Math.pow(1 - clamp(luma, 0, 1), 2);
    const shift = grade.shadows * 0.55 * shadowWeight;
    r += shift;
    g += shift;
    b += shift;
  }
  if (grade.highlights !== 0) {
    const hiWeight = Math.pow(clamp(luma, 0, 1), 2);
    const shift = grade.highlights * 0.55 * hiWeight;
    r += shift;
    g += shift;
    b += shift;
  }

  // 4. Built-in LUT or Custom 3D .cube LUT
  const lutMix = clamp(grade.lutIntensity / 100, 0, 1);
  let totalContrast = grade.contrast;
  let totalSaturation = grade.saturation;

  if (lutMix > 0) {
    if (grade.lutId === 'custom' && grade.customLut) {
      const [lr, lg, lb] = sampleLut3D(
        grade.customLut,
        clamp(r / 255, 0, 1),
        clamp(g / 255, 0, 1),
        clamp(b / 255, 0, 1)
      );
      r = r * (1 - lutMix) + lr * 255 * lutMix;
      g = g * (1 - lutMix) + lg * 255 * lutMix;
      b = b * (1 - lutMix) + lb * 255 * lutMix;
    } else if (grade.lutId !== 'none') {
      const preset = BUILTIN_LUTS.find((item) => item.id === grade.lutId);
      if (preset) {
        totalContrast += preset.contrastBoost * lutMix;
        totalSaturation += preset.saturationBoost * lutMix;
        const nLuma = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
        const sW = (1 - nLuma) * lutMix;
        const hW = nLuma * lutMix;
        r += (preset.tintRgb[0] * lutMix) + preset.shadowTint[0] * sW + preset.highlightTint[0] * hW;
        g += (preset.tintRgb[1] * lutMix) + preset.shadowTint[1] * sW + preset.highlightTint[1] * hW;
        b += (preset.tintRgb[2] * lutMix) + preset.shadowTint[2] * sW + preset.highlightTint[2] * hW;
      }
    }
  }

  // 5. Contrast
  if (totalContrast !== 0) {
    const cFactor = (100 + totalContrast) / 100;
    r = (r - 128) * cFactor + 128;
    g = (g - 128) * cFactor + 128;
    b = (b - 128) * cFactor + 128;
  }

  // 6. Saturation
  if (totalSaturation !== 0) {
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    const satMul = clamp(1 + totalSaturation / 100, 0, 2.5);
    r = gray + (r - gray) * satMul;
    g = gray + (g - gray) * satMul;
    b = gray + (b - gray) * satMul;
  }

  // Blend with layer opacity
  const outR = clamp(r255 * (1 - alpha) + r * alpha, 0, 255);
  const outG = clamp(g255 * (1 - alpha) + g * alpha, 0, 255);
  const outB = clamp(b255 * (1 - alpha) + b * alpha, 0, 255);
  return [Math.round(outR), Math.round(outG), Math.round(outB)];
}

export function generateSampleCubeLutText(title = 'RustCut Sunset 3D'): string {
  // Valid 2x2x2 Adobe .cube 3D LUT file (warm highlights, deep slate shadows)
  return [
    `TITLE "${title}"`,
    'LUT_3D_SIZE 2',
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
    '0.02 0.04 0.08',
    '0.96 0.14 0.06',
    '0.08 0.88 0.14',
    '1.00 0.94 0.18',
    '0.05 0.16 0.88',
    '0.95 0.24 0.78',
    '0.16 0.92 0.88',
    '1.00 0.98 0.92',
  ].join('\n');
}
