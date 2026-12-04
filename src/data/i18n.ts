import type { Locale } from '../types/editor';

export interface Translations {
  // Onboarding
  onboardingSubtitle: string;
  onboardingNewProject: string;
  onboardingOpenProject: string;
  onboardingImportTemplate: string;
  onboardingRecent: string;
  onboardingNoRecent: string;
  onboardingChooseTemplate: string;
  onboardingChooseHint: string;
  catAll: string;
  catCinematic: string;
  catPromo: string;
  catBroadcast: string;
  catSocial: string;
  catHomily: string;

  // Desktop Menu Bar
  menuHome: string;
  menuFile: string;
  menuEdit: string;
  menuSettings: string;
  undo: string;
  redo: string;
  projectTitle: string;
  saveProject: string;
  saveTemplate: string;
  exportMenu: string;
  toggleLeftPanel: string;
  toggleRightPanel: string;
  toggleTimeline: string;

  // Settings Modal
  settingsModalTitle: string;
  settingsTabGeneral: string;
  settingsTabProject: string;
  settingsTabPerformance: string;
  settingsLanguageLabel: string;
  settingsThemeLabel: string;
  settingsThemeDark: string;
  settingsThemeLight: string;
  openProjectSettingsHint: string;
  openSettingsBtn: string;
  shortcutsModalTitle: string;
  dropOverlayTitle: string;
  dropOverlayHint: string;

  // Left library tabs
  tabTemplates: string;
  tabMedia: string;
  tabText: string;
  tabTransitions: string;
  tabColor: string;
  tabPlugins: string;

  // Templates tab
  templatesHeading: string;
  applyTemplate: string;
  activeTemplateSlots: string;
  replaceSlotMedia: string;
  slotDuration: string;
  importTemplateFile: string;
  importProjectFile: string;
  templateAppliedNotice: string;

  // Media tab
  mediaHeading: string;
  importLocalMedia: string;
  addToTimeline: string;
  assignToSelected: string;
  noMediaEmpty: string;
  dragToTimelineHint: string;

  // Text presets tab
  textHeading: string;
  textSubtitleCat: string;
  textTitleCat: string;
  textLowerThirdCat: string;
  textPromoCat: string;
  addTextAtPlayhead: string;
  applyStyleToSelected: string;

  // Transitions tab
  transitionsHeading: string;
  applyAsIn: string;
  applyAsOut: string;
  noClipSelectedForTransition: string;

  // Color & LUT tab
  colorHeading: string;
  addColorLayer: string;
  selectColorLayer: string;
  importCubeLut: string;
  downloadSampleCube: string;
  lutLoadedNotice: string;
  colorWheelsTitle: string;
  wheelShadows: string;
  wheelMidtones: string;
  wheelHighlights: string;
  rgbScopeTitle: string;

  // Plugins tab
  pluginsHeading: string;
  importPluginFile: string;
  createPlugin: string;
  downloadPluginFile: string;
  applyToClip: string;
  removeFromClip: string;
  pluginEnabled: string;
  pluginDisabled: string;

  // Preview monitor
  proxyQuarter: string;
  proxyHalf: string;
  proxyFull: string;
  safeGuides: string;
  compareLut: string;
  play: string;
  pause: string;
  stepBack: string;
  stepForward: string;
  jumpStart: string;
  jumpEnd: string;

  // Timeline
  timelineTitle: string;
  splitAtPlayhead: string;
  duplicateClip: string;
  deleteClip: string;
  snapToggle: string;
  zoomIn: string;
  zoomOut: string;
  expandTimeline: string;
  collapseTimeline: string;
  toggleTrackVisibility: string;
  toggleTrackLock: string;

  // Right Inspector
  inspectorTitle: string;
  resolutionLabel: string;
  frameRateLabel: string;
  previewProxyLabel: string;
  transformSection: string;
  timingSection: string;
  transitionSection: string;
  textSection: string;
  colorSection: string;
  posX: string;
  posY: string;
  scale: string;
  rotation: string;
  opacity: string;
  flipH: string;
  flipV: string;
  resetTransform: string;
  startTime: string;
  duration: string;
  speed: string;
  transitionIn: string;
  transitionOut: string;
  easingCurve: string;
  primaryText: string;
  secondaryText: string;
  metaText: string;
  fontSize: string;
  textColor: string;
  accentColor: string;
  bgColor: string;
  bgOpacity: string;
  animIn: string;
  animOut: string;
  lutPreset: string;
  lutIntensity: string;
  exposure: string;
  contrast: string;
  saturation: string;
  temperature: string;
  tint: string;
  highlights: string;
  shadows: string;
  vignette: string;
  resetColor: string;
  kenBurnsToggle: string;
  replaceVideoSource: string;

  // Export & Save Modal
  exportModalTitle: string;
  exportTabVideo: string;
  exportTabFiles: string;
  exportTabWindows: string;
  renderVideoTitle: string;
  renderVideoDesc: string;
  startRenderBtn: string;
  renderingProgress: string;
  exportFramePng: string;
  projectFileCardTitle: string;
  projectFileCardDesc: string;
  downloadProjectBtn: string;
  templateFileCardTitle: string;
  templateFileCardDesc: string;
  templateNamePlaceholder: string;
  downloadTemplateBtn: string;
  windowsReleaseTitle: string;
  windowsReleaseDesc: string;
  windowsInstallerLabel: string;
  windowsPortableLabel: string;
  windowsGpuStackLabel: string;
  close: string;

  // Plugin Builder Modal
  pluginModalTitle: string;
  pluginNameLabel: string;
  pluginAuthorLabel: string;
  pluginCategoryLabel: string;
  pluginDescLabel: string;
  pluginScanlineLabel: string;
  pluginChromaticLabel: string;
  pluginHalationLabel: string;
  pluginLetterboxLabel: string;
  installAndDownloadPlugin: string;
}

export const DICTIONARY: Record<Locale, Translations> = {
  id: {
    onboardingSubtitle: 'Peluncur Proyek & Template',
    onboardingNewProject: 'Proyek Baru',
    onboardingOpenProject: 'Buka Proyek (.rcproj)',
    onboardingImportTemplate: 'Impor Template (.rctpl)',
    onboardingRecent: 'Terakhir Dibuka',
    onboardingNoRecent: 'Belum ada proyek tersimpan.',
    onboardingChooseTemplate: 'Mulai dari Template',
    onboardingChooseHint: 'Susunan klip, teks, transisi, dan layer LUT sudah siap — tinggal isi sumber video Anda.',
    catAll: 'Semua',
    catCinematic: 'Sinematik',
    catPromo: 'Promosi',
    catBroadcast: 'Siaran',
    catSocial: 'Vertikal',
    catHomily: 'Renungan',

    menuHome: 'Beranda',
    menuFile: 'Berkas',
    menuEdit: 'Sunting',
    menuSettings: 'Pengaturan',
    undo: 'Urungkan (Ctrl+Z)',
    redo: 'Ulangi (Ctrl+Y)',
    projectTitle: 'Nama Proyek',
    saveProject: 'Simpan Proyek (.rcproj)',
    saveTemplate: 'Ekspor Template (.rctpl)',
    exportMenu: 'Ekspor',
    toggleLeftPanel: 'Panel Pustaka',
    toggleRightPanel: 'Panel Inspektor',
    toggleTimeline: 'Panel Timeline',

    settingsModalTitle: 'Pengaturan',
    settingsTabGeneral: 'Umum',
    settingsTabProject: 'Proyek Master',
    settingsTabPerformance: 'Performa & Mesin',
    settingsLanguageLabel: 'Bahasa Antarmuka',
    settingsThemeLabel: 'Tampilan',
    settingsThemeDark: 'Gelap (Graphite Studio)',
    settingsThemeLight: 'Terang (Netral)',
    openProjectSettingsHint: 'Pilih klip di timeline untuk menyunting transformasi, transisi, teks, atau layer LUT.',
    openSettingsBtn: 'Buka Pengaturan Proyek',
    shortcutsModalTitle: 'Pintasan Keyboard & Navigasi',
    dropOverlayTitle: 'Lepaskan berkas untuk mengimpor',
    dropOverlayHint: 'Mendukung Video, Foto, Proyek (.rcproj), Template (.rctpl), LUT (.cube), dan Plug-in (.rcplug)',

    tabTemplates: 'Template',
    tabMedia: 'Media',
    tabText: 'Teks',
    tabTransitions: 'Transisi',
    tabColor: 'Warna',
    tabPlugins: 'Plug-in',

    templatesHeading: 'Template',
    applyTemplate: 'Muat',
    activeTemplateSlots: 'Slot Video Aktif',
    replaceSlotMedia: 'Ganti Video',
    slotDuration: 'Durasi',
    importTemplateFile: 'Impor .rctpl',
    importProjectFile: 'Buka .rcproj',
    templateAppliedNotice: 'Template dimuat',

    mediaHeading: 'Media',
    importLocalMedia: 'Impor Media',
    addToTimeline: '+ Timeline',
    assignToSelected: 'Ke Slot',
    noMediaEmpty: 'Belum ada media.',
    dragToTimelineHint: 'Seret media langsung ke klip atau slot.',

    textHeading: 'Preset Teks',
    textSubtitleCat: 'Subtitle',
    textTitleCat: 'Judul',
    textLowerThirdCat: 'Lower Third',
    textPromoCat: 'Promosi',
    addTextAtPlayhead: '+ Tambah',
    applyStyleToSelected: 'Terapkan',

    transitionsHeading: 'Transisi',
    applyAsIn: 'Masuk',
    applyAsOut: 'Keluar',
    noClipSelectedForTransition: 'Pilih klip di timeline terlebih dahulu.',

    colorHeading: 'Color & LUT (Layer C1)',
    addColorLayer: '+ Layer Warna',
    selectColorLayer: 'Pilih Layer C1',
    importCubeLut: 'Impor .cube',
    downloadSampleCube: 'Contoh .cube',
    lutLoadedNotice: 'LUT 3D .cube diterapkan',
    colorWheelsTitle: 'Color Wheels',
    wheelShadows: 'Lift',
    wheelMidtones: 'Gamma',
    wheelHighlights: 'Gain',
    rgbScopeTitle: 'Histogram RGB',

    pluginsHeading: 'Plug-in (.rcplug)',
    importPluginFile: 'Impor .rcplug',
    createPlugin: '+ Buat',
    downloadPluginFile: 'Ekspor',
    applyToClip: 'Terapkan',
    removeFromClip: 'Lepas',
    pluginEnabled: 'Aktif',
    pluginDisabled: 'Mati',

    proxyQuarter: '1/4',
    proxyHalf: '1/2',
    proxyFull: 'Penuh',
    safeGuides: 'Garis Aman',
    compareLut: 'Bandingkan LUT',
    play: 'Putar',
    pause: 'Jeda',
    stepBack: 'Frame Sebelumnya',
    stepForward: 'Frame Berikutnya',
    jumpStart: 'Awal',
    jumpEnd: 'Akhir',

    timelineTitle: 'Timeline',
    splitAtPlayhead: 'Potong',
    duplicateClip: 'Duplikat',
    deleteClip: 'Hapus',
    snapToggle: 'Snap',
    zoomIn: 'Perbesar Timeline',
    zoomOut: 'Perkecil Timeline',
    expandTimeline: 'Perluas Timeline',
    collapseTimeline: 'Ciutkan Timeline',
    toggleTrackVisibility: 'Visibilitas Layer',
    toggleTrackLock: 'Kunci Layer',

    inspectorTitle: 'Inspektor',
    resolutionLabel: 'Resolusi Master',
    frameRateLabel: 'Frame Rate',
    previewProxyLabel: 'Resolusi Preview Proxy',
    transformSection: 'Transformasi',
    timingSection: 'Waktu & Kecepatan',
    transitionSection: 'Transisi',
    textSection: 'Teks & Gaya',
    colorSection: 'Color Grading & LUT',
    posX: 'X',
    posY: 'Y',
    scale: 'Skala',
    rotation: 'Rotasi',
    opacity: 'Opasitas',
    flipH: 'Balik H',
    flipV: 'Balik V',
    resetTransform: 'Reset',
    startTime: 'Mulai',
    duration: 'Durasi',
    speed: 'Kecepatan',
    transitionIn: 'Masuk',
    transitionOut: 'Keluar',
    easingCurve: 'Kurva',
    primaryText: 'Teks Utama',
    secondaryText: 'Subjudul',
    metaText: 'Header Liturgi / Info',
    fontSize: 'Ukuran',
    textColor: 'Teks',
    accentColor: 'Aksen',
    bgColor: 'Latar',
    bgOpacity: 'Opasitas Latar',
    animIn: 'Animasi Masuk',
    animOut: 'Animasi Keluar',
    lutPreset: 'LUT 3D',
    lutIntensity: 'Intensitas',
    exposure: 'Eksposur',
    contrast: 'Kontras',
    saturation: 'Saturasi',
    temperature: 'Suhu',
    tint: 'Tint',
    highlights: 'Highlight',
    shadows: 'Bayangan',
    vignette: 'Vignette',
    resetColor: 'Reset',
    kenBurnsToggle: 'Gerak Kamera (Ken Burns)',
    replaceVideoSource: 'Sumber Media Slot',

    exportModalTitle: 'Ekspor & Simpan',
    exportTabVideo: 'Render Video',
    exportTabFiles: 'Proyek & Template',
    exportTabWindows: 'Rilis Windows (Rust)',
    renderVideoTitle: 'Render Master Video',
    renderVideoDesc: 'Merekam komposisi timeline lengkap dengan transisi, teks, dan layer Color/LUT.',
    startRenderBtn: 'Render Video (.webm)',
    renderingProgress: 'Merender...',
    exportFramePng: 'Frame PNG',
    projectFileCardTitle: 'Berkas Proyek Edit (.rcproj)',
    projectFileCardDesc: 'Menyimpan potongan timeline, media tertaut, koordinat presisi, dan pengaturan master.',
    downloadProjectBtn: 'Simpan .rcproj',
    templateFileCardTitle: 'Berkas Template Terpisah (.rctpl)',
    templateFileCardDesc: 'Menyimpan struktur slot, durasi klip, teks, transisi, dan LUT tanpa media pribadi.',
    templateNamePlaceholder: 'Nama template...',
    downloadTemplateBtn: 'Ekspor .rctpl',
    windowsReleaseTitle: 'Rilis Otomatis Windows (Rust + Tauri v2)',
    windowsReleaseDesc: 'Repositori menyertakan backend Rust + wgpu dan GitHub Actions untuk rilis Windows Installer & Portable.',
    windowsInstallerLabel: 'Installer Windows (NSIS .exe & WiX .msi)',
    windowsPortableLabel: 'Aplikasi Portable Windows (.zip mandiri)',
    windowsGpuStackLabel: 'Akselerasi GPU Native (wgpu DX12 / Vulkan)',
    close: 'Tutup',

    pluginModalTitle: 'Buat Plug-in (.rcplug)',
    pluginNameLabel: 'Nama Plug-in',
    pluginAuthorLabel: 'Pengembang',
    pluginCategoryLabel: 'Kategori',
    pluginDescLabel: 'Deskripsi',
    pluginScanlineLabel: 'Scanline',
    pluginChromaticLabel: 'Kromatik (px)',
    pluginHalationLabel: 'Halation',
    pluginLetterboxLabel: 'Letterbox',
    installAndDownloadPlugin: 'Pasang & Unduh .rcplug',
  },
  en: {
    onboardingSubtitle: 'Project & Template Launcher',
    onboardingNewProject: 'New Project',
    onboardingOpenProject: 'Open Project (.rcproj)',
    onboardingImportTemplate: 'Import Template (.rctpl)',
    onboardingRecent: 'Recent Projects',
    onboardingNoRecent: 'No saved projects yet.',
    onboardingChooseTemplate: 'Start from a Template',
    onboardingChooseHint: 'Pre-timed clips, typography, transitions, and LUT layers ready for your footage.',
    catAll: 'All',
    catCinematic: 'Cinematic',
    catPromo: 'Commercial',
    catBroadcast: 'Broadcast',
    catSocial: 'Vertical',
    catHomily: 'Homily',

    menuHome: 'Home',
    menuFile: 'File',
    menuEdit: 'Edit',
    menuSettings: 'Settings',
    undo: 'Undo (Ctrl+Z)',
    redo: 'Redo (Ctrl+Y)',
    projectTitle: 'Project Name',
    saveProject: 'Save Project (.rcproj)',
    saveTemplate: 'Export Template (.rctpl)',
    exportMenu: 'Export',
    toggleLeftPanel: 'Library Panel',
    toggleRightPanel: 'Inspector Panel',
    toggleTimeline: 'Timeline Panel',

    settingsModalTitle: 'Settings',
    settingsTabGeneral: 'General',
    settingsTabProject: 'Master Project',
    settingsTabPerformance: 'Performance & Engine',
    settingsLanguageLabel: 'Interface Language',
    settingsThemeLabel: 'Appearance',
    settingsThemeDark: 'Dark (Studio Graphite)',
    settingsThemeLight: 'Light (Neutral)',
    openProjectSettingsHint: 'Select a clip on the timeline to inspect transforms, transitions, typography, or LUT grading.',
    openSettingsBtn: 'Open Project Settings',
    shortcutsModalTitle: 'Keyboard Shortcuts & Navigation',
    dropOverlayTitle: 'Drop files to import',
    dropOverlayHint: 'Supports Video, Image, Project (.rcproj), Template (.rctpl), 3D LUT (.cube), and Plugin (.rcplug)',

    tabTemplates: 'Templates',
    tabMedia: 'Media',
    tabText: 'Text',
    tabTransitions: 'Transitions',
    tabColor: 'Color',
    tabPlugins: 'Plugins',

    templatesHeading: 'Templates',
    applyTemplate: 'Load',
    activeTemplateSlots: 'Active Video Slots',
    replaceSlotMedia: 'Replace Video',
    slotDuration: 'Duration',
    importTemplateFile: 'Import .rctpl',
    importProjectFile: 'Open .rcproj',
    templateAppliedNotice: 'Template loaded',

    mediaHeading: 'Media',
    importLocalMedia: 'Import Media',
    addToTimeline: '+ Timeline',
    assignToSelected: 'To Slot',
    noMediaEmpty: 'No media imported.',
    dragToTimelineHint: 'Drag media onto any clip or slot.',

    textHeading: 'Text Presets',
    textSubtitleCat: 'Subtitles',
    textTitleCat: 'Titles',
    textLowerThirdCat: 'Lower 3rd',
    textPromoCat: 'Promo',
    addTextAtPlayhead: '+ Add',
    applyStyleToSelected: 'Apply',

    transitionsHeading: 'Transitions',
    applyAsIn: 'In',
    applyAsOut: 'Out',
    noClipSelectedForTransition: 'Select a clip on the timeline first.',

    colorHeading: 'Color & LUT (Layer C1)',
    addColorLayer: '+ Color Layer',
    selectColorLayer: 'Select Layer C1',
    importCubeLut: 'Import .cube',
    downloadSampleCube: 'Sample .cube',
    lutLoadedNotice: '3D .cube LUT applied',
    colorWheelsTitle: 'Color Wheels',
    wheelShadows: 'Lift',
    wheelMidtones: 'Gamma',
    wheelHighlights: 'Gain',
    rgbScopeTitle: 'RGB Histogram',

    pluginsHeading: 'Plugins (.rcplug)',
    importPluginFile: 'Import .rcplug',
    createPlugin: '+ New',
    downloadPluginFile: 'Export',
    applyToClip: 'Apply',
    removeFromClip: 'Remove',
    pluginEnabled: 'On',
    pluginDisabled: 'Off',

    proxyQuarter: '1/4',
    proxyHalf: '1/2',
    proxyFull: 'Full',
    safeGuides: 'Guides',
    compareLut: 'LUT Split',
    play: 'Play',
    pause: 'Pause',
    stepBack: 'Previous Frame',
    stepForward: 'Next Frame',
    jumpStart: 'Start',
    jumpEnd: 'End',

    timelineTitle: 'Timeline',
    splitAtPlayhead: 'Split',
    duplicateClip: 'Duplicate',
    deleteClip: 'Delete',
    snapToggle: 'Snap',
    zoomIn: 'Zoom In Timeline',
    zoomOut: 'Zoom Out Timeline',
    expandTimeline: 'Expand Timeline',
    collapseTimeline: 'Collapse Timeline',
    toggleTrackVisibility: 'Layer Visibility',
    toggleTrackLock: 'Lock Layer',

    inspectorTitle: 'Inspector',
    resolutionLabel: 'Master Resolution',
    frameRateLabel: 'Frame Rate',
    previewProxyLabel: 'Proxy Preview Resolution',
    transformSection: 'Transform',
    timingSection: 'Timing & Speed',
    transitionSection: 'Transitions',
    textSection: 'Text & Style',
    colorSection: 'Color Grading & LUT',
    posX: 'X',
    posY: 'Y',
    scale: 'Scale',
    rotation: 'Rotation',
    opacity: 'Opacity',
    flipH: 'Flip H',
    flipV: 'Flip V',
    resetTransform: 'Reset',
    startTime: 'Start',
    duration: 'Duration',
    speed: 'Speed',
    transitionIn: 'In',
    transitionOut: 'Out',
    easingCurve: 'Curve',
    primaryText: 'Primary Text',
    secondaryText: 'Secondary',
    metaText: 'Liturgical Header / Meta',
    fontSize: 'Size',
    textColor: 'Text',
    accentColor: 'Accent',
    bgColor: 'Fill',
    bgOpacity: 'Fill Opacity',
    animIn: 'In Anim',
    animOut: 'Out Anim',
    lutPreset: '3D LUT',
    lutIntensity: 'Intensity',
    exposure: 'Exposure',
    contrast: 'Contrast',
    saturation: 'Saturation',
    temperature: 'Temp',
    tint: 'Tint',
    highlights: 'Highlights',
    shadows: 'Shadows',
    vignette: 'Vignette',
    resetColor: 'Reset',
    kenBurnsToggle: 'Camera Motion (Ken Burns)',
    replaceVideoSource: 'Slot Video Source',

    exportModalTitle: 'Export & Save',
    exportTabVideo: 'Render Video',
    exportTabFiles: 'Project & Template',
    exportTabWindows: 'Windows Build (Rust)',
    renderVideoTitle: 'Master Video Render',
    renderVideoDesc: 'Records the full timeline composition including transitions, text overlays, and Color/LUT layers.',
    startRenderBtn: 'Render Video (.webm)',
    renderingProgress: 'Rendering...',
    exportFramePng: 'PNG Frame',
    projectFileCardTitle: 'Edit Project File (.rcproj)',
    projectFileCardDesc: 'Saves timeline cuts, bound footage, precision coordinates, and master settings.',
    downloadProjectBtn: 'Save .rcproj',
    templateFileCardTitle: 'Separate Template File (.rctpl)',
    templateFileCardDesc: 'Exports slot timings, typography, transitions, and LUT layers without personal media.',
    templateNamePlaceholder: 'Template name...',
    downloadTemplateBtn: 'Export .rctpl',
    windowsReleaseTitle: 'Automated Windows Releases (Rust + Tauri v2)',
    windowsReleaseDesc: 'Repository includes native Rust + wgpu backend and GitHub Actions for Windows Installer & Portable builds.',
    windowsInstallerLabel: 'Windows Installer (NSIS .exe & WiX .msi)',
    windowsPortableLabel: 'Windows Portable App (standalone .zip)',
    windowsGpuStackLabel: 'Native GPU Acceleration (wgpu DX12 / Vulkan)',
    close: 'Close',

    pluginModalTitle: 'Create Plugin (.rcplug)',
    pluginNameLabel: 'Plugin Name',
    pluginAuthorLabel: 'Author',
    pluginCategoryLabel: 'Category',
    pluginDescLabel: 'Description',
    pluginScanlineLabel: 'Scanline',
    pluginChromaticLabel: 'Chromatic (px)',
    pluginHalationLabel: 'Halation',
    pluginLetterboxLabel: 'Letterbox',
    installAndDownloadPlugin: 'Install & Export .rcplug',
  },
};
