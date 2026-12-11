export type Locale = 'id' | 'en';
export type ThemeMode = 'dark' | 'light';

export type ResolutionPresetId =
  | '4k-uhd'
  | '4k-dci'
  | '8k-uhd'
  | '1080p-fhd'
  | '4k-vertical'
  | '2k-square';

export interface ResolutionSpec {
  id: ResolutionPresetId;
  label: string;
  width: number;
  height: number;
  aspectLabel: string;
}

export type PreviewQuality = 'quarter' | 'half' | 'full';

export type TrackType = 'video' | 'color' | 'text' | 'audio';

export interface Track {
  id: string;
  code: string;
  nameId: string;
  nameEn: string;
  type: TrackType;
  visible: boolean;
  locked: boolean;
  muted?: boolean;
  solo?: boolean;
  gain?: number; // 0..2 linear track gain (default 1)
}

export interface TransformConfig {
  x: number;
  y: number;
  scale: number; // percentage, 100 = 1.0
  rotation: number; // degrees
  opacity: number; // 0 to 100
  flipH: boolean;
  flipV: boolean;
}

export type BuiltInTransitionType =
  | 'none'
  | 'cross-dissolve'
  | 'soft-dissolve'
  | 'gentle-glow-fade'
  | 'punch-in-cut'
  | 'dip-black'
  | 'dip-white'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'zoom-in'
  | 'wipe-right'
  | 'luma-flash';

export type TransitionType = BuiltInTransitionType | `plugin:${string}`;

export type EasingType = 'linear' | 'ease-in-out' | 'expo-out' | 'cubic-out';

export interface ParsedCubeLut {
  title: string;
  size: number;
  // Flattened RGB triplets in [0..1], length = size^3 * 3
  data: number[];
}

export interface ColorGradeConfig {
  lutId: string; // built-in id or 'custom' or 'none'
  customLutName?: string;
  customLut?: ParsedCubeLut;
  lutIntensity: number; // 0..100
  exposure: number; // -2.0 .. +2.0 EV
  contrast: number; // -100 .. +100
  saturation: number; // -100 .. +100
  temperature: number; // -100 .. +100
  tint: number; // -100 .. +100
  highlights: number; // -100 .. +100
  shadows: number; // -100 .. +100
  vignette: number; // 0 .. 100
}

export type TextPresetCategory = 'subtitle' | 'title' | 'lower-third' | 'promo';

export type TextAnimationType =
  | 'none'
  | 'fade'
  | 'slide-up'
  | 'slide-left'
  | 'pop-scale'
  | 'typewriter'
  | 'wipe';

export interface TextConfig {
  category: TextPresetCategory;
  presetId: string;
  content: string;
  subContent: string;
  metaContent?: string;
  fontSize: number; // relative to 1080p height baseline
  fontWeight: 500 | 600 | 700;
  color: string;
  accentColor: string;
  bgColor: string;
  bgOpacity: number; // 0..100
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  borderRadius: number;
  styleVariant:
    | 'subtitle-bar'
    | 'subtitle-outline'
    | 'subtitle-minimal'
    | 'scripture-quote'
    | 'title-hero'
    | 'title-split'
    | 'title-editorial'
    | 'title-liturgy'
    | 'lower-broadcast'
    | 'lower-speaker'
    | 'lower-line'
    | 'lower-pastor'
    | 'promo-flash'
    | 'promo-ticker'
    | 'promo-cta'
    | 'outro-sacred';
  animationIn: TextAnimationType;
  animationOut: TextAnimationType;
}

export interface KenBurnsConfig {
  enabled: boolean;
  startScale: number;
  endScale: number;
  panX: number; // px delta
  panY: number; // px delta
}

export type AudioSynthPreset =
  | 'piano-reflection'
  | 'ambient-pad'
  | 'narration-warm'
  | 'cinematic-drone';

export interface AudioClipConfig {
  volume: number; // 0..200 percent (100 = 0 dB)
  muted: boolean;
  pan: number; // -100 (L) .. 0 (C) .. +100 (R)
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  ducking?: number; // 0..100 % auto-duck reduction when voice track A1 is active
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  width: number;
  height: number;
  duration: number;
  fps: number;
  codec: string;
  isUserUploaded?: boolean;
  waveformPeaks?: number[]; // normalized 0..1 peak envelope bins
  audioSynthPreset?: AudioSynthPreset;
}

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'soft-light'
  | 'difference';

export interface CropConfig {
  top: number; // 0..45 percent
  right: number; // 0..45 percent
  bottom: number; // 0..45 percent
  left: number; // 0..45 percent
}

export interface TransformKeyframe {
  id: string;
  time: number; // local seconds relative to clip.startTime (0..clip.duration)
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  easing: EasingType;
}

export interface Clip {
  id: string;
  trackId: string;
  type: TrackType;
  name: string;
  slotId?: string;
  slotLabelId?: string;
  slotLabelEn?: string;
  mediaId?: string;
  startTime: number; // seconds
  duration: number; // seconds
  trimIn: number; // seconds
  speed: number; // 0.25 .. 4.0
  transform: TransformConfig;
  crop?: CropConfig;
  blendMode?: BlendMode;
  keyframes?: TransformKeyframe[];
  transitionIn: TransitionType;
  transitionInDuration: number; // seconds
  transitionOut: TransitionType;
  transitionOutDuration: number; // seconds
  transitionEasing: EasingType;
  kenBurns?: KenBurnsConfig;
  colorGrade?: ColorGradeConfig;
  text?: TextConfig;
  audio?: AudioClipConfig;
  activePluginIds: string[];
  // Nested / Linked Project (Live Link) fields for lossless multi-stage workflows
  linkedProjectId?: string;
  linkedProjectName?: string;
  linkedSourceDuration?: number;
  linkedProjectSnapshot?: ProjectDocument;
  linkedAudioGain?: number; // 0..200 percent (default 100)
  linkedAudioMuted?: boolean;
}

export type MarkerColor = 'amber' | 'teal' | 'rose' | 'sky';

export interface TimelineMarker {
  id: string;
  time: number; // seconds
  label: string;
  color: MarkerColor;
}

export interface InOutRange {
  inTime: number | null;
  outTime: number | null;
}

export interface ProjectSettings {
  resolutionId: ResolutionPresetId;
  fps: 24 | 30 | 60;
  previewQuality: PreviewQuality;
  showSafeGuides: boolean;
  snapEnabled: boolean;
}

export interface ProjectDocument {
  fileType: 'rustcut-project';
  schemaVersion: '1.0.0';
  id: string;
  name: string;
  templateOriginId?: string;
  updatedAt: string;
  settings: ProjectSettings;
  tracks: Track[];
  clips: Clip[];
  media: MediaAsset[];
  markers?: TimelineMarker[];
  inOutRange?: InOutRange;
}

export interface TemplateSlotDefinition {
  slotId: string;
  clipId: string;
  labelId: string;
  labelEn: string;
  duration: number;
  defaultMediaId?: string;
}

export interface TemplateDocument {
  fileType: 'rustcut-template';
  schemaVersion: '1.0.0';
  id: string;
  nameId: string;
  nameEn: string;
  descriptionId: string;
  descriptionEn: string;
  category: 'cinematic' | 'promo' | 'broadcast' | 'social' | 'homily';
  thumbnailUrl?: string;
  settings: ProjectSettings;
  tracks: Track[];
  clips: Clip[]; // video clips preserve timing/transitions/animations, with mediaId optional
  slots: TemplateSlotDefinition[];
}

export type PluginCategory = 'transition' | 'text-preset' | 'effect' | 'lut-filter';

export interface PluginEffectConfig {
  // Visual effect / filter / transition parameters
  scanlineIntensity?: number; // 0..1
  chromaticShift?: number; // px
  halationStrength?: number; // 0..1
  grainAmount?: number; // 0..1
  rgbTint?: [number, number, number]; // -50..50
  glitchBlocks?: number; // 0..1
  letterboxRatio?: number; // 0..0.25
  softVignette?: number; // 0..1
  blurPillarFill?: number; // 0..1
  cornerWatermarkText?: string;
  // Optional text preset template
  textTemplate?: Partial<TextConfig>;
}

export interface RcPlugin {
  fileType: 'rustcut-plugin';
  schemaVersion: '1.0.0';
  id: string;
  name: string;
  author: string;
  version: string;
  category: PluginCategory;
  descriptionId: string;
  descriptionEn: string;
  enabled: boolean;
  builtIn?: boolean;
  config: PluginEffectConfig;
}

export type LeftPanelTab =
  | 'templates'
  | 'media'
  | 'text'
  | 'transitions'
  | 'color'
  | 'plugins';

export interface TextPresetDefinition {
  id: string;
  category: TextPresetCategory;
  nameId: string;
  nameEn: string;
  defaultDuration: number;
  defaultTransform: TransformConfig;
  config: TextConfig;
}

export interface LutPresetDefinition {
  id: string;
  name: string;
  subtitleId: string;
  subtitleEn: string;
  // Color matrix + tonal shifts for deterministic lightweight GPU/Canvas preview
  tintRgb: [number, number, number];
  contrastBoost: number;
  saturationBoost: number;
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
  swatchColors: [string, string, string];
}
