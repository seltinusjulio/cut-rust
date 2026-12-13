import type { Locale } from '../types/editor';

export interface Translations {
  // Onboarding
  onboardingSubtitle: string;
  onboardingNewProject: string;
  onboardingOpenProject: string;
  onboardingImportTemplate: string;
  onboardingDemoProjects: string;
  onboardingRecent: string;
  onboardingNoRecent: string;
  onboardingChooseTemplate: string;
  onboardingChooseHint: string;
  onboardingResumeActive: string;
  onboardingResumeHint: string;
  onboardingBlankPresetTitle: string;
  onboardingDropHint: string;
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
  menuNewBlankProject: string;
  menuOpenProjectFile: string;
  menuChangeTemplate: string;
  menuRenderVideo: string;
  unsavedChangesLabel: string;
  savedStatusLabel: string;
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

  // Templates & Slots tab
  templatesHeading: string;
  applyTemplate: string;
  activeTemplateSlots: string;
  replaceSlotMedia: string;
  slotDuration: string;
  importTemplateFile: string;
  importProjectFile: string;
  templateAppliedNotice: string;
  templateGalleryTitle: string;
  templateGallerySubtitle: string;
  changeTemplateBtn: string;
  chooseTemplateBtn: string;
  saveAsTemplateBtn: string;
  nonTemplateTitle: string;
  nonTemplateHint: string;
  slotStatusDefault: string;
  slotStatusReplaced: string;
  slotResetToDefault: string;
  slotDropHint: string;
  slotSubtabVideo: string;
  slotSubtabText: string;
  activeTextSlots: string;
  noTextSlotsHint: string;
  textSlotDropHint: string;
  confirmApplyTemplateTitle: string;
  confirmApplyTemplateDesc: string;
  confirmApplyTemplateBtn: string;
  cancelBtn: string;

  // Media tab
  mediaHeading: string;
  mediaSubtabAssets: string;
  mediaSubtabLinked: string;
  mediaFilterAll: string;
  mediaFilterVideo: string;
  mediaFilterAudio: string;
  importLocalMedia: string;
  addToTimeline: string;
  assignToSelected: string;
  noMediaEmpty: string;
  noMediaInFilter: string;
  mediaSearchPlaceholder: string;
  mediaSearchNoResults: string;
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
  visualOnlyTransitionHint: string;
  pluginTransitionsLabel: string;

  // Color & LUT tab
  colorHeading: string;
  addColorLayer: string;
  selectColorLayer: string;
  colorLayerActiveHint: string;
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
  pluginVisualOnlyHint: string;

  // Preview monitor
  proxyQuarter: string;
  proxyHalf: string;
  proxyFull: string;
  previewQualityShort: string;
  enterFullscreen: string;
  exitFullscreen: string;
  scaleHandleHint: string;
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
  zoomToFit: string;
  expandTimeline: string;
  collapseTimeline: string;
  toggleTrackVisibility: string;
  toggleTrackLock: string;
  toggleTrackMute: string;
  toggleTrackSolo: string;
  audioBadge: string;
  masterMute: string;
  masterUnmute: string;
  stereoMeterLabel: string;
  rippleDelete: string;
  copyClips: string;
  pasteClips: string;
  addTrack: string;
  addVideoTrack: string;
  addTextTrack: string;
  addAudioTrack: string;
  removeTrack: string;
  addMarker: string;
  removeMarkerHint: string;
  markIn: string;
  markOut: string;
  clearInOut: string;
  multiSelectCount: string;
  inOutRangeBadge: string;

  // Nested / Linked Projects (Live Link)
  nestedSectionTitle: string;
  nestedSaveCurrentBtn: string;
  nestedImportRcprojBtn: string;
  nestedEditSourceBtn: string;
  nestedSyncDurationBtn: string;
  nestedReturnParentBtn: string;
  nestedEditingBanner: string;
  nestedAudioSection: string;
  nestedCycleBlocked: string;
  nestedSyncedToast: string;
  nestedSavedToast: string;
  nestedAddedToast: string;
  nestedBadge: string;
  nestedLiveLinkLabel: string;
  nestedReadOnlyBadge: string;
  nestedReadOnlyHint: string;
  nestedOpenBtn: string;
  nestedSourceDurationLabel: string;
  nestedClipsCountLabel: string;
  nestedEmptyLibrary: string;

  // Agent-Native Command API & Semantic Metadata
  agentApiBtn: string;
  agentModalTitle: string;
  agentModalSubtitle: string;
  agentTabRunner: string;
  agentTabDigest: string;
  agentTabSchema: string;
  agentRecipesLabel: string;
  agentDryRunBtn: string;
  agentApplyBtn: string;
  agentUndoBatchBtn: string;
  agentCopyJsonBtn: string;
  agentCopiedToast: string;
  agentAppliedToast: string;
  agentCaptureSheetBtn: string;
  agentDiffTitle: string;
  agentValidationOk: string;
  agentValidationError: string;
  semanticRoleLabel: string;
  semanticRoleNone: string;
  agentNotesLabel: string;
  agentNotesPlaceholder: string;
  agentTabAudit: string;
  agentAutoFixAllBtn: string;
  agentFixOneBtn: string;
  agentAuditClean: string;
  agentDownloadSchemaBtn: string;
  agentSchemaTabManifest: string;
  agentSchemaTabRcproj: string;
  agentSessionLogTitle: string;
  agentSessionLogEmpty: string;
  agentTransportStatus: string;
  auditDrawerTitle: string;
  auditDrawerToggle: string;
  agentSchemaBtn: string;
  agentSchemaModalTitle: string;
  settingsTabIntegrations: string;
  settingsIntegrationsDesc: string;
  settingsOpenSchemaBtn: string;
  settingsOpenDrawerBtn: string;

  // Right Inspector
  inspectorTitle: string;
  clipNameLabel: string;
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
  endTime: string;
  speed: string;
  transitionIn: string;
  transitionOut: string;
  easingCurve: string;
  primaryText: string;
  secondaryText: string;
  metaText: string;
  fontSize: string;
  textAlignLabel: string;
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
  kenBurnsStart: string;
  kenBurnsEnd: string;
  kenBurnsPanX: string;
  kenBurnsPanY: string;
  replaceVideoSource: string;
  activePluginsSection: string;
  noActivePluginsHint: string;
  clipTagsSection: string;
  projectSummaryTitle: string;
  projectSummaryDuration: string;
  projectSummaryClips: string;
  projectSummaryTracks: string;
  projectSummaryLut: string;
  audioSection: string;
  audioSource: string;
  importLocalAudio: string;
  audioVolume: string;
  audioMuteClip: string;
  audioPan: string;
  audioFadeIn: string;
  audioFadeOut: string;
  audioDucking: string;
  audioDuckingHint: string;
  audioDuckingSourceNote: string;
  resetAudio: string;
  audioPanCenter: string;
  blendModeLabel: string;
  cropSection: string;
  cropTop: string;
  cropBottom: string;
  cropLeft: string;
  cropRight: string;
  resetCrop: string;
  keyframeToggle: string;
  keyframePrev: string;
  keyframeNext: string;
  keyframeClear: string;
  keyframeActiveHint: string;
  importSubtitleBtn: string;
  exportSrtBtn: string;
  exportVttBtn: string;
  subtitleExportCardTitle: string;
  subtitleExportCardDesc: string;

  // Export & Save Modal
  exportModalTitle: string;
  exportTabVideo: string;
  exportTabFiles: string;
  exportTabWindows: string;
  renderVideoTitle: string;
  renderVideoDesc: string;
  exportRangeLabel: string;
  exportRangeFull: string;
  exportRangeInOut: string;
  exportRangeNoInOutHint: string;
  exportQualityLabel: string;
  exportQualityHigh: string;
  exportQualityBalanced: string;
  exportQualityCompact: string;
  exportEstSizeLabel: string;
  exportDurationLabel: string;
  exportEmptyTimelineWarning: string;
  exportRenderSuccess: string;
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
    onboardingDemoProjects: 'Proyek Demo',
    onboardingRecent: 'Terakhir Dibuka',
    onboardingNoRecent: 'Belum ada proyek tersimpan.',
    onboardingChooseTemplate: 'Mulai dari Template',
    onboardingChooseHint: 'Susunan klip, teks, transisi, dan layer LUT sudah siap — tinggal isi sumber video Anda.',
    onboardingResumeActive: 'Lanjutkan Proyek Aktif',
    onboardingResumeHint: 'Kembali ke ruang edit terakhir',
    onboardingBlankPresetTitle: 'Format Proyek Kosong',
    onboardingDropHint: 'Tarik & lepas berkas proyek, template, video, atau audio ke jendela ini.',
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
    menuNewBlankProject: 'Proyek Baru (Kosong)',
    menuOpenProjectFile: 'Buka Proyek (.rcproj)…',
    menuChangeTemplate: 'Ganti Template…',
    menuRenderVideo: 'Render Video…',
    unsavedChangesLabel: 'Belum disimpan',
    savedStatusLabel: 'Tersimpan',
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
    dropOverlayHint: 'Mendukung Video, Audio (.mp3/.wav), Foto, Subtitle (.srt/.vtt), Proyek (.rcproj), Template (.rctpl), LUT (.cube), dan Plug-in (.rcplug)',

    tabTemplates: 'Slot',
    tabMedia: 'Media',
    tabText: 'Teks',
    tabTransitions: 'Transisi',
    tabColor: 'Warna',
    tabPlugins: 'Plug-in',

    templatesHeading: 'Slot Template',
    applyTemplate: 'Muat',
    activeTemplateSlots: 'Slot Video Aktif',
    replaceSlotMedia: 'Ganti Video',
    slotDuration: 'Durasi',
    importTemplateFile: 'Impor .rctpl',
    importProjectFile: 'Buka .rcproj',
    templateAppliedNotice: 'Template dimuat',
    templateGalleryTitle: 'Galeri Template',
    templateGallerySubtitle: 'Pilih struktur klip, teks, transisi, dan color grade siap pakai untuk proyek ini.',
    changeTemplateBtn: 'Ganti Template…',
    chooseTemplateBtn: 'Pilih Template…',
    saveAsTemplateBtn: 'Simpan jadi Template',
    nonTemplateTitle: 'Timeline Kustom',
    nonTemplateHint: 'Proyek ini tidak terikat ke slot template. Pilih template dari galeri atau simpan susunan saat ini sebagai .rctpl.',
    slotStatusDefault: 'Bawaan',
    slotStatusReplaced: 'Terganti',
    slotResetToDefault: 'Kembalikan ke media bawaan template',
    slotDropHint: 'Klik slot untuk lompat ke klip · seret media untuk mengganti.',
    slotSubtabVideo: 'Video',
    slotSubtabText: 'Teks',
    activeTextSlots: 'Slot Teks Template',
    noTextSlotsHint: 'Template ini tidak memiliki layer teks. Tambahkan teks dari tab Teks.',
    textSlotDropHint: 'Ketik langsung untuk mengubah teks, atau klik kartu untuk mengatur gaya di Inspektor.',
    confirmApplyTemplateTitle: 'Ganti timeline dengan template',
    confirmApplyTemplateDesc: 'Seluruh klip dan susunan pada timeline saat ini akan diganti oleh template pilihan Anda.',
    confirmApplyTemplateBtn: 'Terapkan & Ganti Timeline',
    cancelBtn: 'Batal',

    mediaHeading: 'Media',
    mediaSubtabAssets: 'Media',
    mediaSubtabLinked: 'Proyek Tertaut',
    mediaFilterAll: 'Semua',
    mediaFilterVideo: 'Video',
    mediaFilterAudio: 'Audio',
    importLocalMedia: 'Impor',
    addToTimeline: '+ Timeline',
    assignToSelected: 'Ke Slot',
    noMediaEmpty: 'Belum ada media.',
    noMediaInFilter: 'Tidak ada berkas pada kategori ini.',
    mediaSearchPlaceholder: 'Cari media…',
    mediaSearchNoResults: 'Tidak ada media yang cocok.',
    dragToTimelineHint: 'Seret media langsung ke timeline atau slot.',

    textHeading: 'Preset Teks',
    textSubtitleCat: 'Subtitle',
    textTitleCat: 'Judul',
    textLowerThirdCat: 'Lower Third',
    textPromoCat: 'Promosi',
    addTextAtPlayhead: '+ Tambah',
    applyStyleToSelected: 'Terapkan Gaya',

    transitionsHeading: 'Transisi',
    applyAsIn: 'Masuk',
    applyAsOut: 'Keluar',
    noClipSelectedForTransition: 'Pilih klip visual dulu',
    visualOnlyTransitionHint: 'Transisi visual hanya berlaku untuk klip video, teks, atau warna. Gunakan Fade In/Out di Inspektor Audio.',
    pluginTransitionsLabel: 'Plug-in Transisi (.rcplug)',

    colorHeading: 'Color & LUT (Layer C1)',
    addColorLayer: '+ Layer',
    selectColorLayer: 'Pilih Layer C1',
    colorLayerActiveHint: 'Layer C1 aktif di Inspektor →',
    importCubeLut: 'Impor .cube',
    downloadSampleCube: 'Unduh Contoh .cube',
    lutLoadedNotice: 'LUT 3D .cube diterapkan',
    colorWheelsTitle: 'Color Wheels',
    wheelShadows: 'Lift',
    wheelMidtones: 'Gamma',
    wheelHighlights: 'Gain',
    rgbScopeTitle: 'Histogram RGB',

    pluginsHeading: 'Plug-in (.rcplug)',
    importPluginFile: 'Impor .rcplug',
    createPlugin: '+ Buat',
    downloadPluginFile: 'Unduh berkas .rcplug',
    applyToClip: 'Terapkan',
    removeFromClip: 'Lepas',
    pluginEnabled: 'Aktif',
    pluginDisabled: 'Mati',
    pluginVisualOnlyHint: 'Efek plug-in visual hanya dapat dipasang pada klip video, teks, atau warna.',

    proxyQuarter: '1/4',
    proxyHalf: '1/2',
    proxyFull: 'Penuh',
    previewQualityShort: 'Pratinjau',
    enterFullscreen: 'Layar Penuh',
    exitFullscreen: 'Keluar Layar Penuh (Esc)',
    scaleHandleHint: 'Seret untuk ubah skala',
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
    zoomToFit: 'Pas ke Layar',
    expandTimeline: 'Perluas Timeline',
    collapseTimeline: 'Ciutkan Timeline',
    toggleTrackVisibility: 'Visibilitas Layer',
    toggleTrackLock: 'Kunci Layer',
    toggleTrackMute: 'Bisukan Track (Mute)',
    toggleTrackSolo: 'Solo Track',
    audioBadge: 'AUDIO',
    masterMute: 'Bisukan Master Audio',
    masterUnmute: 'Aktifkan Master Audio',
    stereoMeterLabel: 'Level Audio Stereo (dB)',
    rippleDelete: 'Ripple',
    copyClips: 'Salin',
    pasteClips: 'Tempel',
    addTrack: '+ Track',
    addVideoTrack: '+ Track Video',
    addTextTrack: '+ Track Teks',
    addAudioTrack: '+ Track Audio',
    removeTrack: 'Hapus Track',
    addMarker: 'Marker',
    removeMarkerHint: 'Klik: lompat • Klik kanan: hapus',
    markIn: 'Tandai In (I)',
    markOut: 'Tandai Out (O)',
    clearInOut: 'Hapus Rentang In/Out (Alt+X)',
    multiSelectCount: 'klip dipilih',
    inOutRangeBadge: 'Rentang I/O',

    nestedSectionTitle: 'Proyek Tertaut (Live Link)',
    nestedSaveCurrentBtn: 'Simpan ke Pustaka',
    nestedImportRcprojBtn: 'Tautkan .rcproj',
    nestedEditSourceBtn: 'Sunting Proyek Sumber',
    nestedSyncDurationBtn: 'Sinkronkan Durasi',
    nestedReturnParentBtn: 'Kembali & Sinkronkan',
    nestedEditingBanner: 'Menyunting Proyek Sumber (Live Link)',
    nestedAudioSection: 'Audio Proyek Tertaut',
    nestedCycleBlocked: 'Tidak bisa menautkan proyek ini karena akan membentuk referensi melingkar.',
    nestedSyncedToast: 'Proyek tertaut disinkronkan dengan versi terbaru',
    nestedSavedToast: 'Proyek disimpan ke Pustaka Proyek Tertaut',
    nestedAddedToast: 'Proyek tertaut ditambahkan ke timeline',
    nestedBadge: 'LINK',
    nestedLiveLinkLabel: 'Tautan Langsung · Hanya-Baca',
    nestedReadOnlyBadge: 'Hanya-Baca',
    nestedReadOnlyHint: 'Isi proyek tertaut terkunci di sini. Buka proyek sumber secara terpisah dari Beranda untuk menyuntingnya.',
    nestedOpenBtn: 'Buka',
    nestedSourceDurationLabel: 'Durasi Sumber',
    nestedClipsCountLabel: 'klip',
    nestedEmptyLibrary: 'Simpan proyek tahap 1 agar bisa ditautkan ke proyek tahap 2.',

    agentApiBtn: 'Agent API',
    agentModalTitle: 'RustCut Agent Bridge & Command API',
    agentModalSubtitle: 'Jalankan perintah JSON deterministik (Dry-Run + 1× Undo), inspeksi Timeline Digest, dan salin skema MCP.',
    agentTabRunner: 'Command Runner',
    agentTabDigest: 'Timeline Digest & Frame',
    agentTabSchema: 'Skema MCP & Bridge',
    agentRecipesLabel: 'Resep Otomatisasi',
    agentDryRunBtn: 'Uji (Dry-Run)',
    agentApplyBtn: 'Terapkan (1× Undo)',
    agentUndoBatchBtn: 'Urungkan',
    agentCopyJsonBtn: 'Salin JSON',
    agentCopiedToast: 'JSON disalin ke papan klip',
    agentAppliedToast: 'Batch perintah agent diterapkan (1× Undo)',
    agentCaptureSheetBtn: 'Ambil Cuplikan Frame',
    agentDiffTitle: 'Pratinjau Perubahan (Diff)',
    agentValidationOk: 'Valid — siap diterapkan secara atomik',
    agentValidationError: 'Validasi gagal — tidak ada perubahan diterapkan',
    semanticRoleLabel: 'Peran Semantik (Agent)',
    semanticRoleNone: 'Otomatis / Umum',
    agentNotesLabel: 'Catatan Semantik / Agent',
    agentNotesPlaceholder: 'Contoh: B-Roll saat pembicara bahas studi kasus...',
    agentTabAudit: 'Audit & Validasi',
    agentAutoFixAllBtn: 'Perbaiki Semua (1× Undo)',
    agentFixOneBtn: 'Perbaiki',
    agentAuditClean: 'Proyek bersih — seluruh struktur, tautan, dan metadata semantik valid.',
    agentDownloadSchemaBtn: 'Unduh .schema.json',
    agentSchemaTabManifest: 'Manifest MCP',
    agentSchemaTabRcproj: 'Skema .rcproj (JSON Schema)',
    agentSessionLogTitle: 'Riwayat Batch Agent (Sesi Ini)',
    agentSessionLogEmpty: 'Belum ada batch perintah agent yang dijalankan pada sesi ini.',
    agentTransportStatus: 'Jembatan Aktif: window.__RUSTCUT_AGENT__ · postMessage RPC · WebMCP',
    auditDrawerTitle: 'Audit & Otomasi',
    auditDrawerToggle: 'Panel Audit & Otomasi (Ctrl+Shift+A)',
    agentSchemaBtn: 'Skema & Bridge',
    agentSchemaModalTitle: 'Skema MCP, JSON Schema & Jembatan Agent',
    settingsTabIntegrations: 'Integrasi',
    settingsIntegrationsDesc:
      'Hubungkan AI agent eksternal atau skrip otomasi ke RustCut melalui jembatan deterministik, JSON Schema .rcproj, dan postMessage RPC.',
    settingsOpenSchemaBtn: 'Buka Skema & Bridge',
    settingsOpenDrawerBtn: 'Buka Panel Audit & Otomasi',

    inspectorTitle: 'Inspektor',
    clipNameLabel: 'Nama Klip',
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
    endTime: 'Selesai',
    speed: 'Kecepatan',
    transitionIn: 'Masuk',
    transitionOut: 'Keluar',
    easingCurve: 'Kurva',
    primaryText: 'Teks Utama',
    secondaryText: 'Subjudul',
    metaText: 'Header Liturgi / Info',
    fontSize: 'Ukuran',
    textAlignLabel: 'Rata',
    textColor: 'Teks',
    accentColor: 'Aksen',
    bgColor: 'Latar',
    bgOpacity: 'Op. Latar',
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
    kenBurnsStart: 'Zoom Awal',
    kenBurnsEnd: 'Zoom Akhir',
    kenBurnsPanX: 'Geser X',
    kenBurnsPanY: 'Geser Y',
    replaceVideoSource: 'Sumber Media Slot',
    activePluginsSection: 'Efek Plug-in Aktif',
    noActivePluginsHint: 'Belum ada plug-in terpasang pada klip ini.',
    clipTagsSection: 'Tag & Catatan Klip',
    projectSummaryTitle: 'Ringkasan Proyek',
    projectSummaryDuration: 'Total Durasi',
    projectSummaryClips: 'Jumlah Klip',
    projectSummaryTracks: 'Jumlah Track',
    projectSummaryLut: 'LUT Aktif',
    audioSection: 'Audio & Mixing',
    audioSource: 'Sumber Audio',
    importLocalAudio: 'Unggah Audio (.mp3/.wav)',
    audioVolume: 'Volume / Gain',
    audioMuteClip: 'Bisukan Klip',
    audioPan: 'Stereo Pan',
    audioFadeIn: 'Fade In',
    audioFadeOut: 'Fade Out',
    audioDucking: 'Auto-Ducking (A1)',
    audioDuckingHint: 'Otomatis meredam musik latar ketika klip suara di A1 aktif.',
    audioDuckingSourceNote: 'Track A1 menjadi pemicu otomatis untuk meredam musik latar di A2+.',
    resetAudio: 'Reset Audio',
    audioPanCenter: 'Tengah',
    blendModeLabel: 'Mode Campuran',
    cropSection: 'Crop / Potong Bingkai',
    cropTop: 'Atas',
    cropBottom: 'Bawah',
    cropLeft: 'Kiri',
    cropRight: 'Kanan',
    resetCrop: 'Reset',
    keyframeToggle: 'Tambah / Hapus Keyframe',
    keyframePrev: 'Keyframe Sebelumnya',
    keyframeNext: 'Keyframe Berikutnya',
    keyframeClear: 'Hapus Semua Keyframe',
    keyframeActiveHint: 'Auto-keyframe aktif',
    importSubtitleBtn: 'Impor .srt/.vtt',
    exportSrtBtn: 'Ekspor .srt',
    exportVttBtn: 'Ekspor .vtt',
    subtitleExportCardTitle: 'Ekspor Subtitle (.srt / .vtt)',
    subtitleExportCardDesc: 'Mengekspor seluruh klip teks di timeline menjadi berkas takarir SubRip (.srt) atau WebVTT (.vtt).',

    exportModalTitle: 'Ekspor & Simpan',
    exportTabVideo: 'Render Video',
    exportTabFiles: 'Proyek & Template',
    exportTabWindows: 'Rilis Windows (Rust)',
    renderVideoTitle: 'Render Master Video',
    renderVideoDesc: 'Merekam komposisi timeline lengkap dengan transisi, teks, dan layer Color/LUT.',
    exportRangeLabel: 'Rentang Render',
    exportRangeFull: 'Seluruh Timeline',
    exportRangeInOut: 'Rentang In–Out',
    exportRangeNoInOutHint: 'Tandai In (I) & Out (O) di timeline untuk merender sebagian.',
    exportQualityLabel: 'Kualitas Video',
    exportQualityHigh: 'Tinggi (Master)',
    exportQualityBalanced: 'Seimbang (Web)',
    exportQualityCompact: 'Ringan (Pratinjau)',
    exportEstSizeLabel: 'Estimasi',
    exportDurationLabel: 'Durasi',
    exportEmptyTimelineWarning: 'Timeline masih kosong. Tambahkan minimal 1 klip sebelum merender.',
    exportRenderSuccess: 'Render selesai — berkas .webm berhasil diunduh',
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
    windowsReleaseDesc: 'Setiap commit/merge ke branch main otomatis menjalankan pengujian, mem-build installer desktop Windows x64 (.exe & .msi), dan menerbitkannya ke GitHub Releases.',
    windowsInstallerLabel: 'Installer Desktop Windows (NSIS .exe & WiX .msi)',
    windowsPortableLabel: 'Otomasi GitHub Actions (Rilis otomatis di main)',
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
    onboardingDemoProjects: 'Demo Projects',
    onboardingRecent: 'Recent Projects',
    onboardingNoRecent: 'No saved projects yet.',
    onboardingChooseTemplate: 'Start from a Template',
    onboardingChooseHint: 'Pre-timed clips, typography, transitions, and LUT layers ready for your footage.',
    onboardingResumeActive: 'Resume Active Project',
    onboardingResumeHint: 'Return to your open edit workspace',
    onboardingBlankPresetTitle: 'Blank Project Format',
    onboardingDropHint: 'Drag & drop project, template, video, or audio files anywhere here.',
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
    menuNewBlankProject: 'New Blank Project',
    menuOpenProjectFile: 'Open Project (.rcproj)…',
    menuChangeTemplate: 'Change Template…',
    menuRenderVideo: 'Render Video…',
    unsavedChangesLabel: 'Unsaved',
    savedStatusLabel: 'Saved',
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
    dropOverlayHint: 'Supports Video, Audio (.mp3/.wav), Image, Subtitles (.srt/.vtt), Project (.rcproj), Template (.rctpl), 3D LUT (.cube), and Plugin (.rcplug)',

    tabTemplates: 'Slots',
    tabMedia: 'Media',
    tabText: 'Text',
    tabTransitions: 'Transitions',
    tabColor: 'Color',
    tabPlugins: 'Plugins',

    templatesHeading: 'Template Slots',
    applyTemplate: 'Load',
    activeTemplateSlots: 'Active Video Slots',
    replaceSlotMedia: 'Replace Video',
    slotDuration: 'Duration',
    importTemplateFile: 'Import .rctpl',
    importProjectFile: 'Open .rcproj',
    templateAppliedNotice: 'Template loaded',
    templateGalleryTitle: 'Template Gallery',
    templateGallerySubtitle: 'Choose a ready-made clip structure, text pack, transitions, and color grade for this project.',
    changeTemplateBtn: 'Change Template…',
    chooseTemplateBtn: 'Browse Templates…',
    saveAsTemplateBtn: 'Save as Template',
    nonTemplateTitle: 'Custom Timeline',
    nonTemplateHint: 'This project is not bound to template slots. Browse templates or save your current edit as a reusable .rctpl.',
    slotStatusDefault: 'Default',
    slotStatusReplaced: 'Replaced',
    slotResetToDefault: 'Restore template default footage',
    slotDropHint: 'Click a slot to jump to it · drop media to replace.',
    slotSubtabVideo: 'Video',
    slotSubtabText: 'Text',
    activeTextSlots: 'Template Text Slots',
    noTextSlotsHint: 'This template has no text layers. Add text from the Text tab.',
    textSlotDropHint: 'Type directly to edit copy, or click a card to fine-tune style in Inspector.',
    confirmApplyTemplateTitle: 'Replace timeline with template',
    confirmApplyTemplateDesc: 'All clips and layers in the current timeline will be replaced by the selected template.',
    confirmApplyTemplateBtn: 'Apply & Replace Timeline',
    cancelBtn: 'Cancel',

    mediaHeading: 'Media',
    mediaSubtabAssets: 'Media',
    mediaSubtabLinked: 'Linked Projects',
    mediaFilterAll: 'All',
    mediaFilterVideo: 'Video',
    mediaFilterAudio: 'Audio',
    importLocalMedia: 'Import',
    addToTimeline: '+ Timeline',
    assignToSelected: 'To Slot',
    noMediaEmpty: 'No media imported.',
    noMediaInFilter: 'No files in this category.',
    mediaSearchPlaceholder: 'Search media…',
    mediaSearchNoResults: 'No matching media.',
    dragToTimelineHint: 'Drag media onto any clip or slot.',

    textHeading: 'Text Presets',
    textSubtitleCat: 'Subtitles',
    textTitleCat: 'Titles',
    textLowerThirdCat: 'Lower 3rd',
    textPromoCat: 'Promo',
    addTextAtPlayhead: '+ Add',
    applyStyleToSelected: 'Apply Style',

    transitionsHeading: 'Transitions',
    applyAsIn: 'In',
    applyAsOut: 'Out',
    noClipSelectedForTransition: 'Select a visual clip first',
    visualOnlyTransitionHint: 'Visual transitions apply to video, text, or color clips. Use Fade In/Out in the Audio Inspector.',
    pluginTransitionsLabel: 'Transition Plugins (.rcplug)',

    colorHeading: 'Color & LUT (Layer C1)',
    addColorLayer: '+ Layer',
    selectColorLayer: 'Select Layer C1',
    colorLayerActiveHint: 'Layer C1 active in Inspector →',
    importCubeLut: 'Import .cube',
    downloadSampleCube: 'Download sample .cube',
    lutLoadedNotice: '3D .cube LUT applied',
    colorWheelsTitle: 'Color Wheels',
    wheelShadows: 'Lift',
    wheelMidtones: 'Gamma',
    wheelHighlights: 'Gain',
    rgbScopeTitle: 'RGB Histogram',

    pluginsHeading: 'Plugins (.rcplug)',
    importPluginFile: 'Import .rcplug',
    createPlugin: '+ New',
    downloadPluginFile: 'Download .rcplug file',
    applyToClip: 'Apply',
    removeFromClip: 'Remove',
    pluginEnabled: 'On',
    pluginDisabled: 'Off',
    pluginVisualOnlyHint: 'Visual effect plugins can only be applied to video, text, or color clips.',

    proxyQuarter: '1/4',
    proxyHalf: '1/2',
    proxyFull: 'Full',
    previewQualityShort: 'Preview',
    enterFullscreen: 'Fullscreen',
    exitFullscreen: 'Exit Fullscreen (Esc)',
    scaleHandleHint: 'Drag to scale',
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
    zoomToFit: 'Fit to View',
    expandTimeline: 'Expand Timeline',
    collapseTimeline: 'Collapse Timeline',
    toggleTrackVisibility: 'Layer Visibility',
    toggleTrackLock: 'Lock Layer',
    toggleTrackMute: 'Mute Track',
    toggleTrackSolo: 'Solo Track',
    audioBadge: 'AUDIO',
    masterMute: 'Mute Master Audio',
    masterUnmute: 'Unmute Master Audio',
    stereoMeterLabel: 'Stereo Audio Level (dB)',
    rippleDelete: 'Ripple',
    copyClips: 'Copy',
    pasteClips: 'Paste',
    addTrack: '+ Track',
    addVideoTrack: '+ Video Track',
    addTextTrack: '+ Text Track',
    addAudioTrack: '+ Audio Track',
    removeTrack: 'Remove Track',
    addMarker: 'Marker',
    removeMarkerHint: 'Click: jump • Right-click: remove',
    markIn: 'Mark In (I)',
    markOut: 'Mark Out (O)',
    clearInOut: 'Clear In/Out Range (Alt+X)',
    multiSelectCount: 'clips selected',
    inOutRangeBadge: 'I/O Range',

    nestedSectionTitle: 'Linked Projects (Live Link)',
    nestedSaveCurrentBtn: 'Save to Library',
    nestedImportRcprojBtn: 'Link .rcproj',
    nestedEditSourceBtn: 'Edit Source Project',
    nestedSyncDurationBtn: 'Sync Duration',
    nestedReturnParentBtn: 'Return & Sync',
    nestedEditingBanner: 'Editing Source Project (Live Link)',
    nestedAudioSection: 'Linked Project Audio',
    nestedCycleBlocked: 'Cannot link this project because it would create a circular reference.',
    nestedSyncedToast: 'Linked project synced to latest version',
    nestedSavedToast: 'Project saved to Linked Project Library',
    nestedAddedToast: 'Linked project added to timeline',
    nestedBadge: 'LINK',
    nestedLiveLinkLabel: 'Live Link · Read-Only',
    nestedReadOnlyBadge: 'Read-Only',
    nestedReadOnlyHint: 'Linked project contents are locked here. Open the source project separately from Home to edit it.',
    nestedOpenBtn: 'Open',
    nestedSourceDurationLabel: 'Source Duration',
    nestedClipsCountLabel: 'clips',
    nestedEmptyLibrary: 'Save a Stage 1 project to link it directly inside Stage 2.',

    agentApiBtn: 'Agent API',
    agentModalTitle: 'RustCut Agent Bridge & Command API',
    agentModalSubtitle: 'Execute deterministic JSON edit batches (Dry-Run + 1× Undo), inspect Timeline Digest, and copy MCP tool schemas.',
    agentTabRunner: 'Command Runner',
    agentTabDigest: 'Timeline Digest & Frames',
    agentTabSchema: 'MCP Schema & Bridge',
    agentRecipesLabel: 'Automation Recipes',
    agentDryRunBtn: 'Validate (Dry-Run)',
    agentApplyBtn: 'Apply Batch (1× Undo)',
    agentUndoBatchBtn: 'Undo',
    agentCopyJsonBtn: 'Copy JSON',
    agentCopiedToast: 'JSON copied to clipboard',
    agentAppliedToast: 'Agent command batch applied (1× Undo)',
    agentCaptureSheetBtn: 'Capture Frame Sheet',
    agentDiffTitle: 'Change Preview (Diff)',
    agentValidationOk: 'Valid — ready for atomic commit',
    agentValidationError: 'Validation failed — no changes applied',
    semanticRoleLabel: 'Semantic Role (Agent)',
    semanticRoleNone: 'Auto / General',
    agentNotesLabel: 'Semantic / Agent Notes',
    agentNotesPlaceholder: 'e.g. B-Roll cutaway during studio mic explanation...',
    agentTabAudit: 'Audit & Validate',
    agentAutoFixAllBtn: 'Auto-Fix All (1× Undo)',
    agentFixOneBtn: 'Fix',
    agentAuditClean: 'Project healthy — all structure, links, and semantic metadata passed.',
    agentDownloadSchemaBtn: 'Download .schema.json',
    agentSchemaTabManifest: 'MCP Manifest',
    agentSchemaTabRcproj: '.rcproj Schema (JSON Schema)',
    agentSessionLogTitle: 'Agent Batch Log (This Session)',
    agentSessionLogEmpty: 'No agent command batches dispatched in this session yet.',
    agentTransportStatus: 'Active Bridges: window.__RUSTCUT_AGENT__ · postMessage RPC · WebMCP',
    auditDrawerTitle: 'Audit & Automation',
    auditDrawerToggle: 'Audit & Automation Panel (Ctrl+Shift+A)',
    agentSchemaBtn: 'Schema & Bridge',
    agentSchemaModalTitle: 'MCP Schema, JSON Schema & Agent Bridge',
    settingsTabIntegrations: 'Integrations',
    settingsIntegrationsDesc:
      'Connect external AI agents or automation scripts to RustCut via the deterministic bridge, .rcproj JSON Schema, and postMessage RPC.',
    settingsOpenSchemaBtn: 'Open Schema & Bridge',
    settingsOpenDrawerBtn: 'Open Audit & Automation Panel',

    inspectorTitle: 'Inspector',
    clipNameLabel: 'Clip Name',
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
    endTime: 'End',
    speed: 'Speed',
    transitionIn: 'In',
    transitionOut: 'Out',
    easingCurve: 'Curve',
    primaryText: 'Primary Text',
    secondaryText: 'Secondary',
    metaText: 'Liturgical Header / Meta',
    fontSize: 'Size',
    textAlignLabel: 'Align',
    textColor: 'Text',
    accentColor: 'Accent',
    bgColor: 'Fill',
    bgOpacity: 'Fill Op.',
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
    kenBurnsStart: 'Start Zoom',
    kenBurnsEnd: 'End Zoom',
    kenBurnsPanX: 'Pan X',
    kenBurnsPanY: 'Pan Y',
    replaceVideoSource: 'Slot Video Source',
    activePluginsSection: 'Active Plugins',
    noActivePluginsHint: 'No plugins attached to this clip.',
    clipTagsSection: 'Clip Tags & Notes',
    projectSummaryTitle: 'Project Summary',
    projectSummaryDuration: 'Total Duration',
    projectSummaryClips: 'Total Clips',
    projectSummaryTracks: 'Total Tracks',
    projectSummaryLut: 'Active LUT',
    audioSection: 'Audio & Mixing',
    audioSource: 'Audio Source',
    importLocalAudio: 'Upload Audio (.mp3/.wav)',
    audioVolume: 'Volume / Gain',
    audioMuteClip: 'Mute Clip',
    audioPan: 'Stereo Pan',
    audioFadeIn: 'Fade In',
    audioFadeOut: 'Fade Out',
    audioDucking: 'Auto-Ducking (A1)',
    audioDuckingHint: 'Automatically lowers music gain whenever an A1 voice clip is active.',
    audioDuckingSourceNote: 'Track A1 acts as the voice trigger that auto-ducks music on A2+.',
    resetAudio: 'Reset Audio',
    audioPanCenter: 'Center',
    blendModeLabel: 'Blend Mode',
    cropSection: 'Edge Crop',
    cropTop: 'Top',
    cropBottom: 'Bottom',
    cropLeft: 'Left',
    cropRight: 'Right',
    resetCrop: 'Reset',
    keyframeToggle: 'Add / Remove Keyframe',
    keyframePrev: 'Previous Keyframe',
    keyframeNext: 'Next Keyframe',
    keyframeClear: 'Clear All Keyframes',
    keyframeActiveHint: 'Auto-keyframe active',
    importSubtitleBtn: 'Import .srt/.vtt',
    exportSrtBtn: 'Export .srt',
    exportVttBtn: 'Export .vtt',
    subtitleExportCardTitle: 'Export Subtitles (.srt / .vtt)',
    subtitleExportCardDesc: 'Exports all timeline text clips into standard SubRip (.srt) or WebVTT (.vtt) caption files.',

    exportModalTitle: 'Export & Save',
    exportTabVideo: 'Render Video',
    exportTabFiles: 'Project & Template',
    exportTabWindows: 'Windows Build (Rust)',
    renderVideoTitle: 'Master Video Render',
    renderVideoDesc: 'Records the full timeline composition including transitions, text overlays, and Color/LUT layers.',
    exportRangeLabel: 'Render Range',
    exportRangeFull: 'Full Timeline',
    exportRangeInOut: 'In–Out Range',
    exportRangeNoInOutHint: 'Set In (I) & Out (O) points on the timeline to render a range.',
    exportQualityLabel: 'Video Quality',
    exportQualityHigh: 'High (Master)',
    exportQualityBalanced: 'Balanced (Web)',
    exportQualityCompact: 'Compact (Preview)',
    exportEstSizeLabel: 'Est. Size',
    exportDurationLabel: 'Span',
    exportEmptyTimelineWarning: 'Timeline is empty. Add at least 1 clip before rendering.',
    exportRenderSuccess: 'Render complete — .webm downloaded',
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
    windowsReleaseDesc: 'Every commit/merge to main automatically runs tests, builds Windows x64 desktop installers (.exe & .msi), and publishes them to GitHub Releases.',
    windowsInstallerLabel: 'Windows Desktop Installer (NSIS .exe & WiX .msi)',
    windowsPortableLabel: 'GitHub Actions Automation (Auto-release on main)',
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
