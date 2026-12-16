import type { ProjectDocument } from '../types/editor';
import {
  DEFAULT_COLOR_GRADE,
  DEFAULT_TRACKS,
  DEFAULT_TRANSFORM,
  INITIAL_MEDIA_ASSETS,
} from '../data/presets';

export const PROJECT_LIBRARY_STORAGE_KEY = 'rustcut_project_library_v1';
export const SEED_STAGE1_PROJECT_ID = 'proj_stage1_aroll_master';
export const DEMO_STAGE2_LIVELINK_ID = 'proj_demo_stage2_livelink';
export const DEMO_AUDIT_WORKSHOP_ID = 'proj_demo_audit_workshop';

export const SEED_DEMO_PROJECT_IDS = new Set<string>([
  DEMO_STAGE2_LIVELINK_ID,
  SEED_STAGE1_PROJECT_ID,
  DEMO_AUDIT_WORKSHOP_ID,
]);

const LEGACY_STAGE1_TIMESTAMP = '2026-01-01T00:00:00.000Z';
const SEED_STAGE1_TIMESTAMP = '2026-03-01T00:00:00.000Z';
const UPGRADABLE_SEED_TIMESTAMPS = new Set<string>([
  LEGACY_STAGE1_TIMESTAMP,
  '2026-02-01T00:00:00.000Z',
  '2026-02-02T00:00:00.000Z',
  '2026-02-03T00:00:00.000Z',
]);
const MAX_SAVED_PROJECTS = 12;

/**
 * Deterministic Stage 1 ("A-Roll Master") project seeded on first launch so users can
 * immediately experience inserting a Stage 1 project into Stage 2, editing Stage 1,
 * and seeing Stage 2 auto-sync without re-exporting.
 *
 * Preserves exact ID, clip IDs (`s1_v1_take1`, `s1_v1_take2`, `s1_c1_grade`, `s1_a1_mic`),
 * and 8.0s total duration for deterministic Live-Link sync contracts.
 */
export function createSeedStage1Project(): ProjectDocument {
  return {
    fileType: 'rustcut-project',
    schemaVersion: '1.0.0',
    id: SEED_STAGE1_PROJECT_ID,
    name: 'Tahap 1 · A-Roll Master',
    updatedAt: SEED_STAGE1_TIMESTAMP,
    settings: {
      resolutionId: '4k-uhd',
      fps: 30,
      previewQuality: 'half',
      showSafeGuides: false,
      snapEnabled: true,
    },
    tracks: DEFAULT_TRACKS.map((t) => ({ ...t })),
    media: INITIAL_MEDIA_ASSETS.map((m) => ({ ...m })),
    clips: [
      {
        id: 's1_v1_take1',
        trackId: 'track-v1',
        type: 'video',
        name: 'A-Roll Take 1 · Studio Bersih',
        mediaId: 'media-podcast-studio',
        startTime: 0,
        duration: 4,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'soft-dissolve',
        transitionInDuration: 0.4,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
        semanticRole: 'a-roll',
        agentNotes: 'Take 1 A-Roll wawancara studio dengan video MP4 nyata sebagai sumber Live Link Tahap 2.',
      },
      {
        id: 's1_v1_take2',
        trackId: 'track-v1',
        type: 'video',
        name: 'A-Roll Take 2 · Kapel Mastered',
        mediaId: 'media-chapel',
        startTime: 4,
        duration: 4,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.35,
        transitionOut: 'soft-dissolve',
        transitionOutDuration: 0.4,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
        semanticRole: 'a-roll',
        agentNotes: 'Take 2 A-Roll kapel dengan nyala lilin altar dan sinar kaca patri bergerak.',
      },
      {
        id: 's1_c1_grade',
        trackId: 'track-c1',
        type: 'color',
        name: 'Master Grade · Sacred Warm Cinema',
        startTime: 0,
        duration: 8,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        colorGrade: {
          ...DEFAULT_COLOR_GRADE,
          lutId: 'sacred-warm-cinema',
          lutIntensity: 62,
          contrast: 10,
          saturation: 6,
          vignette: 18,
        },
        activePluginIds: [],
        semanticRole: 'color-grade',
        agentNotes: 'Color grade dasar Tahap 1 untuk konsistensi warna kulit.',
      },
      {
        id: 's1_a1_mic',
        trackId: 'track-a1',
        type: 'audio',
        name: 'Mic Studio Master (Clean)',
        mediaId: 'audio-narration-sample',
        startTime: 0,
        duration: 8,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        audio: {
          volume: 112,
          muted: false,
          pan: 0,
          fadeIn: 0.25,
          fadeOut: 0.4,
          ducking: 0,
        },
        activePluginIds: [],
        semanticRole: 'voice',
        agentNotes: 'Audio dialog master bersih yang ikut tersinkron ke Tahap 2.',
      },
    ],
    markers: [
      {
        id: 'm_s1_1',
        time: 0,
        label: 'Take 1 · Studio A-Roll',
        color: 'sky',
        semanticTag: 'chapter',
      },
      {
        id: 'm_s1_2',
        time: 4.0,
        label: 'Take 2 · Kapel A-Roll',
        color: 'amber',
        semanticTag: 'cut',
      },
    ],
    inOutRange: { inTime: null, outTime: null },
  };
}

/**
 * Showcase Demo 2: Lossless Multi-Stage Packaging (Stage 2 Live Link).
 * Embeds `proj_stage1_aroll_master` directly on V1 between 4K intro/outro bumpers,
 * adds an animated keyframed V2 B-Roll PiP, titles/lower-third, C1 LUT grade,
 * and auto-ducking A2 piano music — 100% Audit-Clean out of the box.
 */
export function createDemoStage2LiveLinkProject(): ProjectDocument {
  const stage1 = createSeedStage1Project();

  return {
    fileType: 'rustcut-project',
    schemaVersion: '1.0.0',
    id: DEMO_STAGE2_LIVELINK_ID,
    name: 'Demo · Kemasan Tahap 2 (Live Link)',
    updatedAt: '2026-03-02T00:00:00.000Z',
    settings: {
      resolutionId: '4k-uhd',
      fps: 30,
      previewQuality: 'half',
      showSafeGuides: false,
      snapEnabled: true,
    },
    tracks: DEFAULT_TRACKS.map((t) => ({ ...t })),
    media: INITIAL_MEDIA_ASSETS.map((m) => ({ ...m })),
    clips: [
      {
        id: 'demo2_v1_bumper_in',
        trackId: 'track-v1',
        type: 'video',
        name: 'Bumper Pembuka · Skyline Kota',
        mediaId: 'media-skyline-aerial',
        startTime: 0,
        duration: 2.0,
        trimIn: 0.5,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'dip-black',
        transitionInDuration: 0.45,
        transitionOut: 'cross-dissolve',
        transitionOutDuration: 0.4,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
        semanticRole: 'bumper-in',
        agentNotes: 'Video drone cakrawala kota senja dengan awan, aliran sungai, dan arus kendaraan bergerak.',
      },
      {
        id: 'demo2_v1_livelink',
        trackId: 'track-v1',
        type: 'video',
        name: 'LINK · Tahap 1 A-Roll Master',
        startTime: 2.0,
        duration: 8.0,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.4,
        transitionOut: 'cross-dissolve',
        transitionOutDuration: 0.4,
        transitionEasing: 'ease-in-out',
        linkedProjectId: SEED_STAGE1_PROJECT_ID,
        linkedProjectName: stage1.name,
        linkedSourceDuration: 8.0,
        linkedProjectSnapshot: stage1,
        linkedAudioGain: 100,
        linkedAudioMuted: false,
        activePluginIds: [],
        semanticRole: 'nested-master',
        agentNotes: 'Referensi Live Link hanya-baca ke Tahap 1. Sunting Tahap 1 secara terpisah dari Beranda lalu sinkronkan.',
      },
      {
        id: 'demo2_v1_bumper_out',
        trackId: 'track-v1',
        type: 'video',
        name: 'Bumper Penutup · Ombak Pesisir',
        mediaId: 'media-coast',
        startTime: 10.0,
        duration: 2.0,
        trimIn: 1.5,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.4,
        transitionOut: 'dip-black',
        transitionOutDuration: 0.6,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
        semanticRole: 'bumper-out',
        agentNotes: 'Video ombak pesisir vulkanik bergerak setelah klip Live Link selesai.',
      },
      {
        id: 'demo2_v2_broll_pip',
        trackId: 'track-v2',
        type: 'video',
        name: 'B-Roll PiP · Kronograf Berjalan',
        mediaId: 'media-watch-macro',
        startTime: 4.5,
        duration: 3.2,
        trimIn: 0.4,
        speed: 1,
        transform: {
          ...DEFAULT_TRANSFORM,
          x: 420,
          y: -175,
          scale: 36,
          opacity: 100,
        },
        crop: { left: 6, right: 6, top: 8, bottom: 8 },
        keyframes: [
          { id: 'kf_d2_1', time: 0, x: 510, y: -175, scale: 32, rotation: 0, opacity: 0, easing: 'cubic-out' },
          { id: 'kf_d2_2', time: 0.55, x: 420, y: -175, scale: 36, rotation: 0, opacity: 100, easing: 'ease-in-out' },
          { id: 'kf_d2_3', time: 2.65, x: 420, y: -175, scale: 38, rotation: 0, opacity: 100, easing: 'ease-in-out' },
          { id: 'kf_d2_4', time: 3.2, x: 495, y: -175, scale: 34, rotation: 0, opacity: 0, easing: 'cubic-out' },
        ],
        transitionIn: 'soft-dissolve',
        transitionInDuration: 0.35,
        transitionOut: 'soft-dissolve',
        transitionOutDuration: 0.35,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
        semanticRole: 'b-roll',
        agentNotes: 'Overlay video B-Roll V2 (jarum kronograf berdetak aktif) dengan keyframe dan crop rapi.',
      },
      {
        id: 'demo2_c1_grade',
        trackId: 'track-c1',
        type: 'color',
        name: 'Finishing Grade · Warm Broadcast',
        startTime: 0,
        duration: 12.0,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        colorGrade: {
          ...DEFAULT_COLOR_GRADE,
          lutId: 'sacred-warm-cinema',
          lutIntensity: 56,
          contrast: 8,
          saturation: 5,
          vignette: 14,
        },
        activePluginIds: ['plug-sacred-vignette'],
        semanticRole: 'color-grade',
        agentNotes: 'Color grade kemasan akhir plus plugin vignette lembut.',
      },
      {
        id: 'demo2_t2_opener',
        trackId: 'track-t2',
        type: 'text',
        name: 'Judul Pembuka Tahap 2',
        startTime: 0.2,
        duration: 1.9,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'soft-dissolve',
        transitionInDuration: 0.3,
        transitionOut: 'soft-dissolve',
        transitionOutDuration: 0.3,
        transitionEasing: 'ease-in-out',
        text: {
          category: 'title',
          presetId: 'title-hero',
          content: 'EDISI KHUSUS · TAHAP 2',
          subContent: 'ALUR KERJA LIVE LINK 4K TANPA RENDER ULANG',
          fontSize: 64,
          fontWeight: 700,
          color: '#F5EFE6',
          accentColor: '#E59A3C',
          bgColor: '#0E0E0E',
          bgOpacity: 0,
          align: 'center',
          letterSpacing: 3,
          borderRadius: 0,
          styleVariant: 'title-hero',
          animationIn: 'fade',
          animationOut: 'fade',
        },
        activePluginIds: [],
        semanticRole: 'title',
        agentNotes: 'Judul pembuka kemasan akhir di atas bumper V1.',
      },
      {
        id: 'demo2_t1_lower3',
        trackId: 'track-t1',
        type: 'text',
        name: 'Lower Third Pembicara',
        startTime: 2.25,
        duration: 2.15,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'soft-dissolve',
        transitionInDuration: 0.25,
        transitionOut: 'soft-dissolve',
        transitionOutDuration: 0.25,
        transitionEasing: 'ease-in-out',
        text: {
          category: 'lower-third',
          presetId: 'lower-broadcast',
          content: 'Studio Utama · A-Roll Master',
          subContent: 'Tersinkron Live Link dari Tahap 1 · 4K 30fps',
          fontSize: 34,
          fontWeight: 700,
          color: '#FFFFFF',
          accentColor: '#E59A3C',
          bgColor: '#12151E',
          bgOpacity: 88,
          align: 'left',
          letterSpacing: 0.4,
          borderRadius: 4,
          styleVariant: 'lower-broadcast',
          animationIn: 'slide-left',
          animationOut: 'fade',
        },
        activePluginIds: [],
        semanticRole: 'lower-third',
        agentNotes: 'Lower-third di atas segmen Live Link Tahap 1.',
      },
      {
        id: 'demo2_t2_outro',
        trackId: 'track-t2',
        type: 'text',
        name: 'Kartu Penutup Tahap 2',
        startTime: 10.2,
        duration: 1.6,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'soft-dissolve',
        transitionInDuration: 0.25,
        transitionOut: 'dip-black',
        transitionOutDuration: 0.35,
        transitionEasing: 'ease-in-out',
        text: {
          category: 'promo',
          presetId: 'outro-sacred',
          content: 'Master 4K · Sinkronisasi Langsung',
          subContent: 'Referensi Hanya-Baca · Sunting Tahap 1 Secara Terpisah dari Beranda',
          fontSize: 42,
          fontWeight: 600,
          color: '#F5EFE6',
          accentColor: '#E59A3C',
          bgColor: '#121212',
          bgOpacity: 76,
          align: 'center',
          letterSpacing: 1,
          borderRadius: 4,
          styleVariant: 'outro-sacred',
          animationIn: 'fade',
          animationOut: 'fade',
        },
        activePluginIds: [],
        semanticRole: 'bumper-out',
        agentNotes: 'Kartu penutup kemasan Tahap 2.',
      },
      {
        id: 'demo2_a2_music',
        trackId: 'track-a2',
        type: 'audio',
        name: 'Musik Latar · Refleksi Piano (Ducking)',
        mediaId: 'audio-piano-reflection',
        startTime: 0,
        duration: 12.0,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        audio: {
          volume: 58,
          muted: false,
          pan: 0,
          fadeIn: 0.8,
          fadeOut: 1.5,
          ducking: 45,
        },
        activePluginIds: [],
        semanticRole: 'music',
        agentNotes: 'Musik latar dengan auto-ducking aktif saat dialog Tahap 1 berbicara.',
      },
    ],
    markers: [
      {
        id: 'm_d2_1',
        time: 0,
        label: 'Bumper Pembuka',
        color: 'sky',
        semanticTag: 'chapter',
      },
      {
        id: 'm_d2_2',
        time: 2.0,
        label: 'Live Link · Tahap 1 Master',
        color: 'amber',
        semanticTag: 'chapter',
      },
      {
        id: 'm_d2_3',
        time: 4.5,
        label: 'B-Roll PiP Keyframe V2',
        color: 'teal',
        semanticTag: 'b-roll-cue',
      },
      {
        id: 'm_d2_4',
        time: 10.0,
        label: 'Bumper Penutup',
        color: 'rose',
        semanticTag: 'chapter',
      },
    ],
    inOutRange: { inTime: null, outTime: null },
  };
}

/**
 * Showcase Demo 3: Interactive Audit & 1-Click Auto-Fix Workshop.
 * Contains realistic, 100% auto-fixable editorial issues (V1 timeline gap,
 * audio clipping risk at 165%, background music missing auto-ducking, untagged
 * semantic roles, and B-Roll cue markers) with zero fatal errors so users can
 * immediately test the Audit Drawer and 1× Undo Auto-Fix pipeline.
 */
export function createDemoAuditWorkshopProject(): ProjectDocument {
  return {
    fileType: 'rustcut-project',
    schemaVersion: '1.0.0',
    id: DEMO_AUDIT_WORKSHOP_ID,
    name: 'Demo · Latihan Audit & Perbaikan',
    updatedAt: '2026-03-03T00:00:00.000Z',
    settings: {
      resolutionId: '4k-uhd',
      fps: 30,
      previewQuality: 'half',
      showSafeGuides: false,
      snapEnabled: true,
    },
    tracks: DEFAULT_TRACKS.map((t) => ({ ...t })),
    media: INITIAL_MEDIA_ASSETS.map((m) => ({ ...m })),
    clips: [
      {
        id: 'audit_v1_1',
        trackId: 'track-v1',
        type: 'video',
        name: 'Adegan 1 · Asap Kawah Bromo',
        mediaId: 'media-bromo',
        startTime: 0,
        duration: 3.5,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'dip-black',
        transitionInDuration: 0.4,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
      },
      // Intentional 1.0s gap (3.5s – 4.5s) for V1_TIMELINE_GAP auto-fix demo
      {
        id: 'audit_v1_2',
        trackId: 'track-v1',
        type: 'video',
        name: 'Adegan 2 · Makro Jam Tangan',
        mediaId: 'media-watch-macro',
        startTime: 4.5,
        duration: 4.0,
        trimIn: 0.5,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.35,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
      },
      {
        id: 'audit_v1_3',
        trackId: 'track-v1',
        type: 'video',
        name: 'Adegan 3 · Hujan Kota Malam',
        mediaId: 'media-city',
        startTime: 8.5,
        duration: 2.0,
        trimIn: 0.5,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.35,
        transitionOut: 'dip-black',
        transitionOutDuration: 0.5,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
      },
      {
        id: 'audit_c1_grade',
        trackId: 'track-c1',
        type: 'color',
        name: 'Draf Grade · Teal & Orange',
        startTime: 0,
        duration: 10.5,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        colorGrade: {
          ...DEFAULT_COLOR_GRADE,
          lutId: 'teal-orange-cinema',
          lutIntensity: 64,
          contrast: 10,
          saturation: 6,
          vignette: 14,
        },
        activePluginIds: [],
      },
      {
        id: 'audit_t2_title',
        trackId: 'track-t2',
        type: 'text',
        name: 'Judul Draf Produksi',
        startTime: 0.4,
        duration: 2.8,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'soft-dissolve',
        transitionInDuration: 0.25,
        transitionOut: 'soft-dissolve',
        transitionOutDuration: 0.25,
        transitionEasing: 'ease-in-out',
        text: {
          category: 'title',
          presetId: 'title-editorial',
          content: 'DRAF PRODUKSI · LATIHAN AUDIT',
          subContent: 'BUKA PANEL AUDIT UNTUK PERBAIKAN OTOMATIS 1× UNDO',
          fontSize: 56,
          fontWeight: 700,
          color: '#F5EFE6',
          accentColor: '#E59A3C',
          bgColor: '#0E0E0E',
          bgOpacity: 0,
          align: 'center',
          letterSpacing: 2.4,
          borderRadius: 0,
          styleVariant: 'title-editorial',
          animationIn: 'fade',
          animationOut: 'fade',
        },
        activePluginIds: [],
      },
      {
        id: 'audit_a1_voice',
        trackId: 'track-a1',
        type: 'audio',
        name: 'Narasi Draf (Gain Terlalu Tinggi 165%)',
        mediaId: 'audio-narration-sample',
        startTime: 0.5,
        duration: 7.0,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        audio: {
          volume: 165, // Intentional AUDIO_CLIPPING_RISK (>140%)
          muted: false,
          pan: 0,
          fadeIn: 0.2,
          fadeOut: 0.3,
          ducking: 0,
        },
        activePluginIds: [],
      },
      {
        id: 'audit_a2_music',
        trackId: 'track-a2',
        type: 'audio',
        name: 'Musik Latar (Belum Auto-Ducking)',
        mediaId: 'audio-cinematic-swell',
        startTime: 0,
        duration: 10.5,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        audio: {
          volume: 78,
          muted: false,
          pan: 0,
          fadeIn: 0.6,
          fadeOut: 1.0,
          ducking: 0, // Intentional MUSIC_DUCKING_MISSING
        },
        activePluginIds: [],
      },
    ],
    markers: [
      {
        id: 'm_aud_1',
        time: 2.0,
        label: 'Cue B-Roll · Detail Produk',
        color: 'teal',
        semanticTag: 'b-roll-cue',
      },
      {
        id: 'm_aud_2',
        time: 3.5,
        label: 'Celah Hitam V1 (Perlu Rapatkan)',
        color: 'rose',
        semanticTag: 'review',
      },
      {
        id: 'm_aud_3',
        time: 6.2,
        label: 'Cue B-Roll · Lanskap Kota',
        color: 'teal',
        semanticTag: 'b-roll-cue',
      },
    ],
    inOutRange: { inTime: null, outTime: null },
  };
}

/**
 * Returns the complete set of curated demo projects seeded into the local library:
 * 1. Stage 2 Live Link Packaging (nested timeline + V2 PiP + auto-ducking, 100% audit-clean)
 * 2. Stage 1 A-Roll Master (nested source timeline, 100% audit-clean)
 * 3. Audit & Auto-Fix Workshop (fixable gap + audio clipping + missing ducking + cues)
 */
export function createSeedDemoProjects(): ProjectDocument[] {
  return [
    createDemoStage2LiveLinkProject(),
    createSeedStage1Project(),
    createDemoAuditWorkshopProject(),
  ];
}

const BUILTIN_MEDIA_MAP = new Map(INITIAL_MEDIA_ASSETS.map((m) => [m.id, m]));

function mergeBuiltInMedia(doc: ProjectDocument): ProjectDocument {
  let changed = false;
  const existingIds = new Set<string>();
  const upgradedMedia = doc.media.map((m) => {
    existingIds.add(m.id);
    const builtIn = BUILTIN_MEDIA_MAP.get(m.id);
    if (
      builtIn &&
      !m.isUserUploaded &&
      (m.kind !== builtIn.kind || m.url !== builtIn.url || m.posterUrl !== builtIn.posterUrl)
    ) {
      changed = true;
      return { ...builtIn };
    }
    return m;
  });

  const missingBuiltIns = INITIAL_MEDIA_ASSETS.filter((m) => !existingIds.has(m.id)).map((m) => ({
    ...m,
  }));
  if (!changed && missingBuiltIns.length === 0) return doc;

  return {
    ...doc,
    media: [...upgradedMedia, ...missingBuiltIns],
  };
}

export function loadSavedProjects(): ProjectDocument[] {
  const seeds = createSeedDemoProjects();
  const seedById = new Map(seeds.map((s) => [s.id, s]));
  if (typeof window === 'undefined') return seeds;

  try {
    const raw = window.localStorage.getItem(PROJECT_LIBRARY_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(PROJECT_LIBRARY_STORAGE_KEY, JSON.stringify(seeds));
      return seeds;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return seeds;

    let upgradedAny = false;
    const valid = parsed
      .filter(
        (item): item is ProjectDocument =>
          Boolean(item) &&
          item.fileType === 'rustcut-project' &&
          typeof item.id === 'string' &&
          Array.isArray(item.clips) &&
          Array.isArray(item.tracks)
      )
      .map((item) => {
        // Automatically upgrade untouched earlier demo seeds to real-video MP4 timelines
        if (SEED_DEMO_PROJECT_IDS.has(item.id) && UPGRADABLE_SEED_TIMESTAMPS.has(item.updatedAt)) {
          upgradedAny = true;
          return seedById.get(item.id) ?? createSeedStage1Project();
        }
        const refreshed = mergeBuiltInMedia(item);
        if (refreshed !== item) upgradedAny = true;
        return refreshed;
      });

    if (valid.length === 0) return seeds;

    // Ensure all curated demo projects are available alongside user-saved projects
    const existingIds = new Set(valid.map((p) => p.id));
    const missingSeeds = seeds.filter((seed) => !existingIds.has(seed.id));
    const merged = [...valid, ...missingSeeds].slice(0, MAX_SAVED_PROJECTS);

    if (missingSeeds.length > 0 || upgradedAny) {
      window.localStorage.setItem(PROJECT_LIBRARY_STORAGE_KEY, JSON.stringify(merged));
    }

    return merged;
  } catch {
    return seeds;
  }
}

export function saveProjectsToStorage(projects: ProjectDocument[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PROJECT_LIBRARY_STORAGE_KEY,
      JSON.stringify(projects.slice(0, MAX_SAVED_PROJECTS))
    );
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function upsertProjectInLibrary(
  projects: ProjectDocument[],
  doc: ProjectDocument
): ProjectDocument[] {
  const stamped: ProjectDocument = {
    ...doc,
    updatedAt: new Date().toISOString(),
  };
  const filtered = projects.filter((p) => p.id !== doc.id);
  return [stamped, ...filtered].slice(0, MAX_SAVED_PROJECTS);
}

export function removeProjectFromLibrary(
  projects: ProjectDocument[],
  projectId: string
): ProjectDocument[] {
  return projects.filter((p) => p.id !== projectId);
}
