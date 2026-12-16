import type {
  Clip,
  ColorGradeConfig,
  RcPlugin,
  MediaAsset,
  ProjectDocument,
  ResolutionSpec,
  TextConfig,
} from '../types/editor';
import { RESOLUTION_PRESETS } from '../data/presets';
import { applyColorGradeToPixel } from './lutParser';
import {
  computeClipTransitionState,
  evaluateActiveClipsAtTime,
} from './timelineEngine';
import {
  getProjectContentDuration,
  MAX_NEST_DEPTH,
  resolveLinkedProject,
} from './nestedProjectEngine';
import {
  blendModeToCanvasOp,
  evaluateTransformAtLocalTime,
  hasActiveCrop,
  normalizeCrop,
} from './keyframeEngine';
import { clamp } from './timecode';

export interface MediaElementCache {
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
  offscreenCanvases?: HTMLCanvasElement[];
}

export function getPreviewCanvasDimensions(
  resolution: ResolutionSpec,
  quality: ProjectDocument['settings']['previewQuality']
): { width: number; height: number } {
  // Keep browser canvas super crisp yet ultra-lightweight & responsive
  const maxLongEdge = quality === 'quarter' ? 480 : quality === 'half' ? 854 : 1280;
  const aspect = resolution.width / resolution.height;
  if (aspect >= 1) {
    const width = maxLongEdge;
    const height = Math.max(180, Math.round(width / aspect));
    return { width, height };
  }
  const height = maxLongEdge;
  const width = Math.max(180, Math.round(height * aspect));
  return { width, height };
}

export interface RgbHistogramBins {
  r: number[];
  g: number[];
  b: number[];
}

export function computeRgbHistogram(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  binsCount = 32
): RgbHistogramBins {
  const rBins = new Array<number>(binsCount).fill(0);
  const gBins = new Array<number>(binsCount).fill(0);
  const bBins = new Array<number>(binsCount).fill(0);

  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const stride = 16; // sample every 4th pixel for smooth real-time scopes
    let maxVal = 1;

    for (let i = 0; i < data.length; i += stride) {
      const rIdx = Math.min(binsCount - 1, (data[i] * binsCount) >> 8);
      const gIdx = Math.min(binsCount - 1, (data[i + 1] * binsCount) >> 8);
      const bIdx = Math.min(binsCount - 1, (data[i + 2] * binsCount) >> 8);
      rBins[rIdx] += 1;
      gBins[gIdx] += 1;
      bBins[bIdx] += 1;
    }

    for (let i = 0; i < binsCount; i++) {
      if (rBins[i] > maxVal) maxVal = rBins[i];
      if (gBins[i] > maxVal) maxVal = gBins[i];
      if (bBins[i] > maxVal) maxVal = bBins[i];
    }

    for (let i = 0; i < binsCount; i++) {
      rBins[i] = rBins[i] / maxVal;
      gBins[i] = gBins[i] / maxVal;
      bBins[i] = bBins[i] / maxVal;
    }
  } catch {
    // Tainted canvas fallback returns zeroed histogram
  }

  return { r: rBins, g: gBins, b: bBins };
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: ProjectDocument,
  time: number,
  cache: MediaElementCache,
  plugins: RcPlugin[],
  isPlaying: boolean,
  lutSplitRatio: number | null = null,
  linkedProjects?: ReadonlyMap<string, ProjectDocument>,
  nestVisited?: ReadonlySet<string>,
  nestDepth = 0
): void {
  const resolution =
    RESOLUTION_PRESETS.find((r) => r.id === project.settings.resolutionId) ?? RESOLUTION_PRESETS[0];

  const activeVisited = nestVisited ?? new Set<string>([project.id]);

  // Clear frame to true studio reference black
  ctx.save();
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, width, height);

  const { videoClips, colorClips, textClips } = evaluateActiveClipsAtTime(
    project.tracks,
    project.clips,
    time
  );

  const mediaMap = new Map(project.media.map((m) => [m.id, m]));
  const enabledPlugins = new Map(plugins.filter((p) => p.enabled).map((p) => [p.id, p]));
  const scaleFactor = height / 1080;

  // 1. Render Video Layers (bottom-up: V1 then V2)
  for (const clip of videoClips) {
    renderVideoClip(
      ctx,
      width,
      height,
      clip,
      clip.mediaId ? mediaMap.get(clip.mediaId) : undefined,
      time,
      cache,
      scaleFactor,
      plugins,
      enabledPlugins,
      isPlaying,
      linkedProjects,
      activeVisited,
      nestDepth
    );
  }

  // 2. Render Dedicated Color Grading & 3D LUT Adjustment Layers (C1)
  const splitStartX =
    lutSplitRatio !== null ? Math.round(clamp(lutSplitRatio, 0.05, 0.95) * width) : 0;

  for (const colorClip of colorClips) {
    if (!colorClip.colorGrade) continue;
    const { inProgress, outProgress } = computeClipTransitionState(colorClip, time);
    const transOpacity = inProgress * (1 - outProgress);
    const layerOpacity = clamp((colorClip.transform.opacity / 100) * transOpacity, 0, 1);
    applyColorGradeLayerToCanvas(
      ctx,
      width,
      height,
      colorClip.colorGrade,
      layerOpacity,
      splitStartX
    );

    // Apply any visual filter plugins attached to the color layer
    if (colorClip.activePluginIds.length > 0) {
      ctx.save();
      if (splitStartX > 0) {
        ctx.beginPath();
        ctx.rect(splitStartX, 0, width - splitStartX, height);
        ctx.clip();
      }
      for (const pid of colorClip.activePluginIds) {
        const plugin = enabledPlugins.get(pid);
        if (plugin) applyPluginVisualPass(ctx, width, height, plugin, time);
      }
      ctx.restore();
    }
  }

  // 3. Render Text & Promo Graphics Layers (T1 then T2)
  for (const textClip of textClips) {
    if (!textClip.text) continue;
    renderTextClip(ctx, width, height, textClip, textClip.text, time, scaleFactor);
  }

  // 4. Optional Safe Area & Rule-of-Thirds Guides
  if (project.settings.showSafeGuides) {
    drawSafeAreaGuides(ctx, width, height, resolution.aspectLabel);
  }

  // 5. Before / After LUT Split Divider
  if (lutSplitRatio !== null) {
    drawLutSplitDivider(ctx, width, height, splitStartX);
  }

  ctx.restore();
}

function renderVideoClip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clip: Clip,
  media: MediaAsset | undefined,
  time: number,
  cache: MediaElementCache,
  scaleFactor: number,
  allPlugins: RcPlugin[],
  enabledPlugins: Map<string, RcPlugin>,
  isPlaying: boolean,
  linkedProjects?: ReadonlyMap<string, ProjectDocument>,
  nestVisited?: ReadonlySet<string>,
  nestDepth = 0
): void {
  const { inProgress, outProgress, localTime, normalizedTime } = computeClipTransitionState(
    clip,
    time
  );
  const effectiveTransform = evaluateTransformAtLocalTime(
    clip.transform,
    clip.keyframes,
    localTime
  );

  // Transition transforms & alpha
  let alpha = clamp(effectiveTransform.opacity / 100, 0, 1);
  let offsetX = effectiveTransform.x * scaleFactor;
  let offsetY = effectiveTransform.y * scaleFactor;
  let scale = effectiveTransform.scale / 100;
  let wipeRatio = 1;
  let flashOverlay: { color: string; alpha: number } | null = null;
  let glitchAmount = 0;

  // Apply Ken Burns smooth camera animation if enabled
  if (clip.kenBurns?.enabled) {
    const kbScale =
      (clip.kenBurns.startScale + (clip.kenBurns.endScale - clip.kenBurns.startScale) * normalizedTime) /
      100;
    scale *= kbScale;
    offsetX += clip.kenBurns.panX * normalizedTime * scaleFactor;
    offsetY += clip.kenBurns.panY * normalizedTime * scaleFactor;
  }

  // In-Transition evaluation
  if (inProgress < 1) {
    const inv = 1 - inProgress;
    switch (clip.transitionIn) {
      case 'cross-dissolve':
        alpha *= inProgress;
        break;
      case 'soft-dissolve': {
        // Smoother S-curve contemplative dissolve with subtle scale settle
        const smooth = inProgress * inProgress * (3 - 2 * inProgress);
        alpha *= smooth;
        scale *= 1.018 - 0.018 * smooth;
        break;
      }
      case 'gentle-glow-fade': {
        const smooth = inProgress * inProgress * (3 - 2 * inProgress);
        alpha *= smooth;
        flashOverlay = { color: '#F6E8CC', alpha: Math.sin(inv * Math.PI) * 0.28 };
        break;
      }
      case 'punch-in-cut': {
        // Subtle single-camera framing punch-in settle (100% -> 108% feel)
        const smooth = 1 - Math.pow(inv, 3);
        scale *= 0.96 + 0.04 * smooth;
        alpha *= Math.min(1, 0.72 + 0.28 * smooth);
        break;
      }
      case 'dip-black':
        alpha *= inProgress;
        flashOverlay = { color: '#000000', alpha: inv * 0.85 };
        break;
      case 'dip-white':
        alpha *= inProgress;
        flashOverlay = { color: '#FFFFFF', alpha: inv * 0.9 };
        break;
      case 'slide-left':
        offsetX += width * inv;
        break;
      case 'slide-right':
        offsetX -= width * inv;
        break;
      case 'slide-up':
        offsetY += height * inv;
        break;
      case 'zoom-in':
        scale *= 0.8 + 0.2 * inProgress;
        alpha *= inProgress;
        break;
      case 'wipe-right':
        wipeRatio = inProgress;
        break;
      case 'luma-flash':
        flashOverlay = { color: '#FFFBEB', alpha: Math.sin(inv * Math.PI) * 0.85 };
        break;
      default:
        if (clip.transitionIn.startsWith('plugin:')) {
          glitchAmount = inv;
          alpha *= Math.max(0.25, inProgress);
        }
        break;
    }
  }

  // Out-Transition evaluation
  if (outProgress > 0) {
    switch (clip.transitionOut) {
      case 'cross-dissolve':
        alpha *= 1 - outProgress;
        break;
      case 'soft-dissolve': {
        const smooth = outProgress * outProgress * (3 - 2 * outProgress);
        alpha *= 1 - smooth;
        scale *= 1 + 0.015 * smooth;
        break;
      }
      case 'gentle-glow-fade': {
        const smooth = outProgress * outProgress * (3 - 2 * outProgress);
        alpha *= 1 - smooth * 0.85;
        flashOverlay = { color: '#F6E8CC', alpha: Math.sin(outProgress * Math.PI) * 0.28 };
        break;
      }
      case 'punch-in-cut': {
        const smooth = outProgress * outProgress;
        scale *= 1 + 0.03 * smooth;
        alpha *= 1 - smooth * 0.35;
        break;
      }
      case 'dip-black':
        flashOverlay = { color: '#000000', alpha: outProgress };
        break;
      case 'dip-white':
        flashOverlay = { color: '#FFFFFF', alpha: outProgress };
        break;
      case 'slide-left':
        offsetX -= width * outProgress;
        break;
      case 'slide-right':
        offsetX += width * outProgress;
        break;
      case 'slide-up':
        offsetY -= height * outProgress;
        break;
      case 'zoom-in':
        scale *= 1 + 0.22 * outProgress;
        alpha *= 1 - outProgress;
        break;
      case 'wipe-right':
        wipeRatio = Math.min(wipeRatio, 1 - outProgress);
        break;
      case 'luma-flash':
        flashOverlay = { color: '#FFFBEB', alpha: Math.sin(outProgress * Math.PI) * 0.85 };
        break;
      default:
        if (clip.transitionOut.startsWith('plugin:')) {
          glitchAmount = Math.max(glitchAmount, outProgress);
          alpha *= 1 - outProgress * 0.7;
        }
        break;
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = blendModeToCanvasOp(clip.blendMode);
  if (wipeRatio < 0.999) {
    ctx.beginPath();
    ctx.rect(0, 0, width * clamp(wipeRatio, 0, 1), height);
    ctx.clip();
  }

  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(width / 2 + offsetX, height / 2 + offsetY);
  ctx.rotate((effectiveTransform.rotation * Math.PI) / 180);
  ctx.scale(
    scale * (effectiveTransform.flipH ? -1 : 1),
    scale * (effectiveTransform.flipV ? -1 : 1)
  );

  // Edge Crop in local clip space (keeps rotation/scale/flip/Ken Burns aligned)
  if (hasActiveCrop(clip.crop)) {
    const crop = normalizeCrop(clip.crop);
    const leftPx = -width / 2 + (width * crop.left) / 100;
    const topPx = -height / 2 + (height * crop.top) / 100;
    const cropW = Math.max(1, width * (1 - (crop.left + crop.right) / 100));
    const cropH = Math.max(1, height * (1 - (crop.top + crop.bottom) / 100));
    ctx.beginPath();
    ctx.rect(leftPx, topPx, cropW, cropH);
    ctx.clip();
  }

  // Draw Nested / Linked Project (Live Link) OR standard video/image frame
  let drewMedia = false;
  if (clip.linkedProjectId) {
    const subProject = resolveLinkedProject(clip, linkedProjects);
    const isBlockedByCycle = Boolean(subProject && nestVisited?.has(subProject.id));
    if (
      subProject &&
      !isBlockedByCycle &&
      nestDepth < MAX_NEST_DEPTH &&
      typeof document !== 'undefined'
    ) {
      if (!cache.offscreenCanvases) {
        cache.offscreenCanvases = [];
      }
      let offCanvas = cache.offscreenCanvases[nestDepth];
      if (!offCanvas) {
        offCanvas = document.createElement('canvas');
        cache.offscreenCanvases[nestDepth] = offCanvas;
      }
      if (offCanvas.width !== width || offCanvas.height !== height) {
        offCanvas.width = width;
        offCanvas.height = height;
      }
      const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
      if (offCtx) {
        const subDuration = Math.max(0.2, getProjectContentDuration(subProject.clips));
        const subTime = clamp(clip.trimIn + localTime * clip.speed, 0, subDuration);
        const nextVisited = new Set(nestVisited ?? []);
        nextVisited.add(subProject.id);

        // Suppress safe guides inside nested sub-compositions so guides only draw on host
        const subProjectClean: ProjectDocument = subProject.settings.showSafeGuides
          ? {
              ...subProject,
              settings: { ...subProject.settings, showSafeGuides: false },
            }
          : subProject;

        renderFrameToCanvas(
          offCtx,
          width,
          height,
          subProjectClean,
          subTime,
          cache,
          allPlugins,
          isPlaying,
          null,
          linkedProjects,
          nextVisited,
          nestDepth + 1
        );
        ctx.drawImage(offCanvas, -width / 2, -height / 2, width, height);
        drewMedia = true;
      }
    }
  } else if (media) {
    if (media.kind === 'video') {
      const videoEl = cache.videos.get(media.id);
      if (videoEl && videoEl.readyState >= 2) {
        const videoLen =
          Number.isFinite(videoEl.duration) && videoEl.duration > 0.2
            ? videoEl.duration
            : Math.max(0.5, media.duration);
        const targetVideoTime = (clip.trimIn + localTime * clip.speed) % videoLen;
        const drift = Math.abs(videoEl.currentTime - targetVideoTime);
        if (
          (!isPlaying && drift > 0.04 && !videoEl.seeking) ||
          (isPlaying && (videoEl.paused || drift > 0.35) && !videoEl.seeking)
        ) {
          try {
            videoEl.currentTime = targetVideoTime;
          } catch {
            // Ignore seek race on unloaded stream
          }
        }
        drawCoverElement(
          ctx,
          videoEl,
          videoEl.videoWidth || media.width || 1280,
          videoEl.videoHeight || media.height || 720,
          width,
          height
        );
        drewMedia = true;
      } else {
        const posterImg = cache.images.get(media.id);
        if (posterImg && posterImg.complete && posterImg.naturalWidth > 0) {
          drawCoverElement(ctx, posterImg, posterImg.naturalWidth, posterImg.naturalHeight, width, height);
          drewMedia = true;
        }
      }
    } else {
      const imgEl = cache.images.get(media.id);
      if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
        drawCoverElement(ctx, imgEl, imgEl.naturalWidth, imgEl.naturalHeight, width, height);
        drewMedia = true;
      }
    }
  }

  if (!drewMedia) {
    // Clean empty template slot placeholder visual (never broken)
    const grad = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2);
    grad.addColorStop(0, '#181C25');
    grad.addColorStop(1, '#0F1218');
    ctx.fillStyle = grad;
    ctx.fillRect(-width / 2, -height / 2, width, height);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(-width * 0.42, -height * 0.38, width * 0.84, height * 0.76);
    ctx.setLineDash([]);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 ${Math.round(28 * scaleFactor)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clip.slotLabelId ?? clip.name, 0, 0);
  }

  ctx.restore();

  // Apply clip-level visual plugins (e.g., CRT Scanlines, Anamorphic Letterbox, Indigo Night)
  for (const pid of clip.activePluginIds) {
    const plugin = enabledPlugins.get(pid);
    if (plugin) applyPluginVisualPass(ctx, width, height, plugin, time);
  }

  // Apply plugin transition glitch blocks if transitioning with a plugin
  if (glitchAmount > 0.02) {
    applyGlitchPass(ctx, width, height, glitchAmount);
  }

  if (flashOverlay && flashOverlay.alpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = clamp(flashOverlay.alpha, 0, 1);
    ctx.fillStyle = flashOverlay.color;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function drawCoverElement(
  ctx: CanvasRenderingContext2D,
  el: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): void {
  const srcAspect = srcW / Math.max(1, srcH);
  const dstAspect = dstW / Math.max(1, dstH);
  let drawW = dstW;
  let drawH = dstH;

  if (srcAspect > dstAspect) {
    drawH = dstH;
    drawW = dstH * srcAspect;
  } else {
    drawW = dstW;
    drawH = dstW / srcAspect;
  }

  ctx.drawImage(el, -drawW / 2, -drawH / 2, drawW, drawH);
}

function applyColorGradeLayerToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  grade: ColorGradeConfig,
  layerOpacity: number,
  splitStartX = 0
): void {
  if (layerOpacity <= 0.005) return;

  const startX = clamp(Math.round(splitStartX), 0, width);
  const regionW = width - startX;
  if (regionW <= 0) return;

  const isIdentity =
    grade.lutId === 'none' &&
    grade.exposure === 0 &&
    grade.contrast === 0 &&
    grade.saturation === 0 &&
    grade.temperature === 0 &&
    grade.tint === 0 &&
    grade.highlights === 0 &&
    grade.shadows === 0;

  if (!isIdentity) {
    try {
      const imgData = ctx.getImageData(startX, 0, regionW, height);
      const data = imgData.data;
      const len = data.length;
      for (let i = 0; i < len; i += 4) {
        const [r, g, b] = applyColorGradeToPixel(
          data[i],
          data[i + 1],
          data[i + 2],
          grade,
          layerOpacity
        );
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
      ctx.putImageData(imgData, startX, 0);
    } catch {
      // Fallback if tainted canvas
    }
  }

  // Radial vignette pass (clipped to graded side if split active)
  if (grade.vignette > 0) {
    const vigAlpha = clamp((grade.vignette / 100) * 0.78 * layerOpacity, 0, 0.85);
    const radius = Math.hypot(width, height) * 0.56;
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      radius * 0.42,
      width / 2,
      height / 2,
      radius
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${vigAlpha.toFixed(3)})`);
    ctx.save();
    if (startX > 0) {
      ctx.beginPath();
      ctx.rect(startX, 0, regionW, height);
      ctx.clip();
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function applyPluginVisualPass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plugin: RcPlugin,
  time: number
): void {
  const cfg = plugin.config;
  ctx.save();

  // Optional RGB tint filter
  if (cfg.rgbTint && (cfg.rgbTint[0] !== 0 || cfg.rgbTint[1] !== 0 || cfg.rgbTint[2] !== 0)) {
    const [r, g, b] = cfg.rgbTint;
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(${clamp(128 + r * 3, 0, 255)}, ${clamp(128 + g * 3, 0, 255)}, ${clamp(
      128 + b * 3,
      0,
      255
    )}, 0.42)`;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Film halation warm edge glow
  if (cfg.halationStrength && cfg.halationStrength > 0) {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.1,
      width * 0.5,
      height * 0.5,
      width * 0.75
    );
    grad.addColorStop(0, `rgba(255, 165, 90, ${(cfg.halationStrength * 0.16).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 110, 60, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Analog CRT scanlines
  if (cfg.scanlineIntensity && cfg.scanlineIntensity > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${(cfg.scanlineIntensity * 0.45).toFixed(3)})`;
    const step = Math.max(3, Math.round(height / 140));
    for (let y = 0; y < height; y += step * 2) {
      ctx.fillRect(0, y, width, Math.max(1, Math.floor(step * 0.8)));
    }
  }

  // Chromatic aberration edge lines
  if (cfg.chromaticShift && cfg.chromaticShift > 0) {
    const shift = cfg.chromaticShift;
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = 'rgba(255, 45, 85, 0.25)';
    ctx.lineWidth = shift;
    ctx.strokeRect(shift, 0, width - shift * 2, height);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.strokeRect(0, 0, width - shift, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Deterministic film grain dots
  if (cfg.grainAmount && cfg.grainAmount > 0) {
    const seed = Math.floor(time * 24) + 1;
    const count = Math.min(450, Math.round(cfg.grainAmount * 900));
    ctx.fillStyle = `rgba(255,255,255,${(cfg.grainAmount * 0.22).toFixed(3)})`;
    for (let i = 0; i < count; i++) {
      const gx = ((Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1 + 1) % 1;
      const gy = ((Math.sin(i * 93.9898 + seed * 19.133) * 28473.1234) % 1 + 1) % 1;
      ctx.fillRect(gx * width, gy * height, 1.5, 1.5);
    }
  }

  // Cinema Anamorphic Letterbox bars
  if (cfg.letterboxRatio && cfg.letterboxRatio > 0) {
    const barH = Math.round(height * clamp(cfg.letterboxRatio, 0, 0.25));
    ctx.fillStyle = '#040507';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  // Soft focusing vignette for busy sanctuary / altar backgrounds
  if (cfg.softVignette && cfg.softVignette > 0) {
    const vigAlpha = clamp(cfg.softVignette * 0.58, 0, 0.7);
    const radius = Math.hypot(width, height) * 0.54;
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      radius * 0.36,
      width * 0.5,
      height * 0.5,
      radius
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(10,8,14,${vigAlpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Soft diffused edge pillar-fill framing for classical biblical paintings / 4:3 B-roll
  if (cfg.blurPillarFill && cfg.blurPillarFill > 0) {
    const edgeW = Math.round(width * clamp(cfg.blurPillarFill * 0.14, 0.04, 0.16));
    const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
    leftGrad.addColorStop(0, 'rgba(14, 12, 18, 0.72)');
    leftGrad.addColorStop(1, 'rgba(14, 12, 18, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeW, height);

    const rightGrad = ctx.createLinearGradient(width - edgeW, 0, width, 0);
    rightGrad.addColorStop(0, 'rgba(14, 12, 18, 0)');
    rightGrad.addColorStop(1, 'rgba(14, 12, 18, 0.72)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - edgeW, 0, edgeW, height);
  }

  // Unobtrusive top-right liturgical watermark / channel bug inside 90% safe margin
  if (cfg.cornerWatermarkText && cfg.cornerWatermarkText.trim().length > 0) {
    const sf = height / 1080;
    const marginX = Math.round(width * 0.055);
    const marginY = Math.round(height * 0.06);
    const badgeR = Math.max(8, Math.round(14 * sf));
    const textSize = Math.max(9, Math.round(15 * sf));

    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.font = `600 ${textSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    const label = cfg.cornerWatermarkText.trim();
    const labelW = ctx.measureText(label).width;
    const pillW = labelW + badgeR * 2 + Math.round(22 * sf);
    const pillH = Math.max(22, Math.round(34 * sf));
    const pillX = width - marginX - pillW;
    const pillY = marginY;

    ctx.fillStyle = 'rgba(15, 13, 20, 0.48)';
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 4 * sf);
    ctx.fill();

    // Minimalist Tau cross mark on the left of the watermark bug
    const cx = pillX + Math.round(12 * sf) + badgeR * 0.55;
    const cy = pillY + pillH / 2;
    ctx.strokeStyle = '#E5B95C';
    ctx.lineWidth = Math.max(1.5, 2.2 * sf);
    ctx.beginPath();
    ctx.moveTo(cx - badgeR * 0.45, cy - badgeR * 0.35);
    ctx.lineTo(cx + badgeR * 0.45, cy - badgeR * 0.35);
    ctx.moveTo(cx, cy - badgeR * 0.35);
    ctx.lineTo(cx, cy + badgeR * 0.48);
    ctx.stroke();

    ctx.fillStyle = '#F5F1E8';
    ctx.fillText(label, pillX + pillW - Math.round(10 * sf), cy + 0.5);
    ctx.restore();
  }

  ctx.restore();
}

function applyGlitchPass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strength: number
): void {
  ctx.save();
  const strips = 6;
  const stripH = Math.ceil(height / strips);
  for (let i = 0; i < strips; i++) {
    if (i % 2 === 0) {
      const shift = Math.round((i % 3 === 0 ? 1 : -1) * 24 * strength);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(59, 130, 246, 0.24)' : 'rgba(244, 63, 94, 0.2)';
      ctx.fillRect(Math.max(0, shift), i * stripH, width - Math.abs(shift), stripH * 0.45);
    }
  }
  ctx.restore();
}

function renderTextClip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clip: Clip,
  text: TextConfig,
  time: number,
  scaleFactor: number
): void {
  const { inProgress, outProgress, localTime } = computeClipTransitionState(clip, time);
  const effectiveTransform = evaluateTransformAtLocalTime(
    clip.transform,
    clip.keyframes,
    localTime
  );
  const animInDur = Math.max(0.25, clip.transitionInDuration || 0.35);
  const animOutDur = Math.max(0.2, clip.transitionOutDuration || 0.3);

  const rawIn = text.animationIn === 'none' ? 1 : clamp(localTime / animInDur, 0, 1);
  const rawOut =
    text.animationOut === 'none'
      ? 0
      : clamp(1 - (clip.duration - localTime) / animOutDur, 0, 1);

  const visIn = Math.min(inProgress, rawIn);
  const visOut = Math.max(outProgress, rawOut);

  let alpha = clamp((effectiveTransform.opacity / 100) * visIn * (1 - visOut), 0, 1);
  let animOffsetX = 0;
  let animOffsetY = 0;
  let animScale = effectiveTransform.scale / 100;
  let displayContent = text.content;

  if (text.animationIn === 'slide-up' && visIn < 1) {
    animOffsetY += 36 * scaleFactor * (1 - visIn);
  } else if (text.animationIn === 'slide-left' && visIn < 1) {
    animOffsetX -= 64 * scaleFactor * (1 - visIn);
  } else if (text.animationIn === 'pop-scale' && visIn < 1) {
    animScale *= 0.78 + 0.22 * visIn;
  } else if (text.animationIn === 'typewriter' && visIn < 1) {
    const chars = Math.max(1, Math.floor(text.content.length * visIn));
    displayContent = text.content.slice(0, chars);
  }

  if (text.animationOut === 'slide-left' && visOut > 0) {
    animOffsetX -= 48 * scaleFactor * visOut;
  }

  ctx.save();
  ctx.globalCompositeOperation = blendModeToCanvasOp(clip.blendMode);
  ctx.globalAlpha = alpha;

  const cx = width / 2 + effectiveTransform.x * scaleFactor + animOffsetX;
  const cy = height / 2 + effectiveTransform.y * scaleFactor + animOffsetY;

  ctx.translate(cx, cy);
  ctx.rotate((effectiveTransform.rotation * Math.PI) / 180);
  ctx.scale(animScale, animScale);

  const fontSize = Math.max(12, Math.round(text.fontSize * scaleFactor));
  const subSize = Math.max(10, Math.round(fontSize * 0.44));
  const metaSize = Math.max(9, Math.round(fontSize * 0.34));
  const isItalicQuote = text.styleVariant === 'scripture-quote';
  const mainFontStyle = isItalicQuote ? 'italic ' : '';
  ctx.font = `${mainFontStyle}${text.fontWeight} ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = text.align;

  // Word-wrap long scripture quotes or titles cleanly within 78% of frame width
  const maxWrapWidth =
    text.styleVariant === 'scripture-quote'
      ? width * 0.56
      : text.styleVariant === 'title-liturgy' || text.styleVariant === 'outro-sacred'
        ? width * 0.78
        : width * 0.86;
  const wrappedLines = wrapCanvasText(ctx, displayContent, maxWrapWidth);
  const lineHeight = Math.round(fontSize * 1.24);
  const mainTextMaxW = wrappedLines.reduce((acc, ln) => Math.max(acc, ctx.measureText(ln).width), 0);

  ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
  const subMetrics = text.subContent ? ctx.measureText(text.subContent) : { width: 0 };

  const hasMeta = Boolean(text.metaContent && text.metaContent.trim().length > 0);
  ctx.font = `600 ${metaSize}px "Plus Jakarta Sans", sans-serif`;
  const metaMetrics = hasMeta ? ctx.measureText(text.metaContent!.trim()) : { width: 0 };

  const padX = Math.round((text.styleVariant === 'scripture-quote' ? 36 : 26) * scaleFactor);
  const padY = Math.round((text.styleVariant === 'title-liturgy' || text.styleVariant === 'outro-sacred' ? 24 : 18) * scaleFactor);
  const lineGap = Math.round(12 * scaleFactor);
  const metaGap = hasMeta ? Math.round(metaSize + 12 * scaleFactor) : 0;
  const maxTextWidth = Math.max(mainTextMaxW, subMetrics.width, metaMetrics.width);
  const boxW = maxTextWidth + padX * 2;
  const hasSub = Boolean(text.subContent && text.subContent.trim().length > 0);
  const mainBlockH = wrappedLines.length * lineHeight;
  const boxH =
    padY * 2 +
    metaGap +
    mainBlockH +
    (hasSub ? lineGap + subSize : 0) +
    (text.styleVariant === 'outro-sacred' ? Math.round(18 * scaleFactor) : 0);

  const boxLeft =
    text.align === 'left' ? -padX : text.align === 'right' ? -boxW + padX : -boxW / 2;
  const boxTop = -boxH / 2;

  // Wipe clip mask if requested
  if (text.animationIn === 'wipe' && visIn < 0.999) {
    ctx.beginPath();
    ctx.rect(boxLeft - 12, boxTop - 12, (boxW + 24) * visIn, boxH + 24);
    ctx.clip();
  }

  // Draw background plate based on variant & opacity
  if (text.bgOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = alpha * clamp(text.bgOpacity / 100, 0, 1);
    if (text.styleVariant === 'title-liturgy') {
      // Liturgical tonal plate with subtle depth gradient (purple/gold/neutral)
      const grad = ctx.createLinearGradient(boxLeft, boxTop, boxLeft + boxW, boxTop + boxH);
      grad.addColorStop(0, text.bgColor);
      grad.addColorStop(1, '#110E18');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = text.bgColor;
    }
    drawRoundedRect(ctx, boxLeft, boxTop, boxW, boxH, text.borderRadius * scaleFactor);
    ctx.fill();
    ctx.restore();
  }

  // Variant accents (Broadcast Lower Third, Split Title, Hairline, Liturgical Cards)
  if (
    text.styleVariant === 'lower-broadcast' ||
    text.styleVariant === 'lower-speaker' ||
    text.styleVariant === 'lower-pastor'
  ) {
    const barW =
      text.styleVariant === 'lower-pastor'
        ? Math.max(3, Math.round(4 * scaleFactor))
        : Math.max(4, Math.round(6 * scaleFactor));
    ctx.fillStyle = text.accentColor;
    ctx.fillRect(boxLeft, boxTop, barW, boxH);
    if (text.styleVariant === 'lower-pastor') {
      // Subtle top hairline border for refined liturgical broadcast finish
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(boxLeft + barW, boxTop, boxW - barW, 1);
    }
  } else if (text.styleVariant === 'lower-line') {
    ctx.fillStyle = text.accentColor;
    ctx.fillRect(boxLeft, boxTop + boxH - 2, boxW * 0.65, Math.max(2, 2.5 * scaleFactor));
  } else if (text.styleVariant === 'title-split') {
    ctx.fillStyle = text.accentColor;
    ctx.fillRect(
      -boxW * 0.24,
      boxTop + padY + mainBlockH + lineGap * 0.35,
      boxW * 0.48,
      Math.max(2, 3 * scaleFactor)
    );
  } else if (text.styleVariant === 'title-liturgy') {
    // Left liturgical accent bar + subtle horizontal rule between title & speaker attribution
    const barW = Math.max(4, Math.round(5 * scaleFactor));
    ctx.fillStyle = text.accentColor;
    if (text.align === 'left') {
      ctx.fillRect(boxLeft, boxTop + padY * 0.5, barW, boxH - padY);
    } else if (text.align === 'right') {
      ctx.fillRect(boxLeft + boxW - barW, boxTop + padY * 0.5, barW, boxH - padY);
    } else {
      ctx.fillRect(-boxW * 0.16, boxTop + padY + metaGap + mainBlockH + lineGap * 0.2, boxW * 0.32, Math.max(2, 2.5 * scaleFactor));
    }
  } else if (text.styleVariant === 'scripture-quote') {
    // Thin vertical gold/violet quotation accent on left + subtle top hairline
    const barW = Math.max(3, Math.round(4 * scaleFactor));
    ctx.fillStyle = text.accentColor;
    ctx.fillRect(boxLeft, boxTop + padY * 0.55, barW, boxH - padY * 1.1);
  } else if (text.styleVariant === 'outro-sacred') {
    // Minimalist cross mark centered above outro heading
    const crossY = boxTop + padY * 0.72;
    const crossHalf = Math.max(7, Math.round(10 * scaleFactor));
    ctx.strokeStyle = text.accentColor;
    ctx.lineWidth = Math.max(1.5, 2.5 * scaleFactor);
    ctx.beginPath();
    ctx.moveTo(-crossHalf, crossY);
    ctx.lineTo(crossHalf, crossY);
    ctx.moveTo(0, crossY);
    ctx.lineTo(0, crossY + crossHalf * 1.35);
    ctx.stroke();
  } else if (text.styleVariant === 'promo-ticker') {
    ctx.fillStyle = text.accentColor;
    ctx.fillRect(boxLeft, boxTop, boxW, Math.max(2, 3 * scaleFactor));
  }

  const extraTopOffset =
    text.styleVariant === 'outro-sacred' ? Math.round(18 * scaleFactor) : 0;

  // Draw Optional Top Meta / Liturgical Date Header
  if (hasMeta) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 4;
    ctx.font = `600 ${metaSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = text.accentColor;
    const metaY = boxTop + padY + extraTopOffset + metaSize * 0.45;
    ctx.fillText(text.metaContent!.trim(), 0, metaY);
  }

  // Draw Primary Text (with multi-line support)
  const mainStartY = boxTop + padY + extraTopOffset + metaGap + lineHeight * 0.5;
  ctx.font = `${mainFontStyle}${text.fontWeight} ${fontSize}px "Plus Jakarta Sans", sans-serif`;

  if (text.styleVariant === 'subtitle-outline') {
    ctx.lineWidth = Math.max(3, Math.round(6 * scaleFactor));
    ctx.strokeStyle = '#09090B';
    ctx.lineJoin = 'round';
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(4, 10 * scaleFactor);
    ctx.shadowOffsetY = Math.max(1, 2 * scaleFactor);
  }

  ctx.fillStyle = text.color;
  wrappedLines.forEach((line, idx) => {
    const ly = mainStartY + idx * lineHeight;
    if (text.styleVariant === 'subtitle-outline') {
      ctx.strokeText(line, 0, ly);
    }
    ctx.fillText(line, 0, ly);
  });

  // Draw Secondary / Subtitle / Verse Reference / Speaker Attribution Line
  if (hasSub) {
    ctx.shadowBlur = 4;
    ctx.font = `600 ${subSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle =
      text.styleVariant === 'promo-flash'
        ? '#18181B'
        : text.styleVariant === 'title-hero' ||
            text.styleVariant === 'scripture-quote' ||
            text.styleVariant === 'outro-sacred'
          ? text.accentColor
          : '#D4D4D8';
    const subY = boxTop + padY + extraTopOffset + metaGap + mainBlockH + lineGap + subSize * 0.45;
    ctx.fillText(text.subContent, 0, subY);
  }

  ctx.restore();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [text];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSafeAreaGuides(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aspectLabel: string
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);

  // Action safe (90%)
  ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
  // Title safe (80%)
  ctx.strokeStyle = 'rgba(229, 154, 60, 0.55)';
  ctx.strokeRect(width * 0.1, height * 0.1, width * 0.8, height * 0.8);

  // Rule of thirds crosshair
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.moveTo(width / 3, 0);
  ctx.lineTo(width / 3, height);
  ctx.moveTo((width * 2) / 3, 0);
  ctx.lineTo((width * 2) / 3, height);
  ctx.moveTo(0, height / 3);
  ctx.lineTo(width, height / 3);
  ctx.moveTo(0, (height * 2) / 3);
  ctx.lineTo(width, (height * 2) / 3);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText(`SAFE ${aspectLabel}`, width * 0.1 + 6, height * 0.1 + 14);
  ctx.restore();
}

function drawLutSplitDivider(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  splitX: number
): void {
  ctx.save();
  ctx.strokeStyle = '#E59A3C';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(splitX + 0.5, 0);
  ctx.lineTo(splitX + 0.5, height);
  ctx.stroke();

  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';

  const pad = 10;
  // Left "BEFORE" label
  ctx.fillStyle = 'rgba(12, 12, 12, 0.72)';
  ctx.fillRect(pad, pad, 62, 18);
  ctx.fillStyle = '#E0E0E0';
  ctx.textAlign = 'left';
  ctx.fillText('ORIGINAL', pad + 6, pad + 4);

  // Right "AFTER LUT" label
  ctx.fillStyle = 'rgba(12, 12, 12, 0.72)';
  ctx.fillRect(width - pad - 68, pad, 68, 18);
  ctx.fillStyle = '#E59A3C';
  ctx.textAlign = 'right';
  ctx.fillText('AFTER LUT', width - pad - 6, pad + 4);
  ctx.restore();
}
