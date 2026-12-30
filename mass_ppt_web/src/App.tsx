import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Lock,
  Moon,
  Music,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type {
  BlankSlideColor,
  CustomSlideItem,
  DailyMassBundle,
  HymnSlotKey,
  MassConfigState,
  MassSectionKey,
  NajunoCatalog,
  OrdinaryAssetKey,
  ParishArchive,
  PrayerPreset,
  SavedMassDatePlan,
  SlideLayoutKind,
  SongEntry,
  StoredImageAsset,
  TextTypographyConfig,
} from './types/mass';
import {
  LITURGICAL_COLORS,
  pickInitialDate,
  resolveLiturgicalRules,
  resolveMassDayVariant,
} from './lib/liturgyEngine';
import {
  collectRecentSongsFromPlans,
  pickDefaultSongsForDay,
} from './lib/hymnRecommender';
import { DEFAULT_NOTICE_CONFIG, PRAYER_PRESETS } from './lib/prayersData';
import {
  DEFAULT_TYPOGRAPHY,
  normalizeTypography,
} from './lib/slideTypography';
import {
  BUILT_IN_ORDINARY_SLIDES,
  buildSlideDeck,
  DEFAULT_ORDINARY_PAGES,
  type SplitScoreCacheEntry,
} from './lib/slideDeckBuilder';
import { pdfExtractor } from './lib/pdfScoreExtractor';
import {
  extractJejuJuboArtworkFromFile,
  loadJejuJuboManifest,
  resolveJejuJuboForDate,
  type JejuJuboManifest,
} from './lib/jejuJubo';
import { clearScoreSplitCache, splitScoreImage } from './lib/scoreSplitter';
import {
  deleteStoredAsset,
  loadAllSavedMassPlans,
  loadAllStoredAssets,
  loadCustomSlides,
  loadSavedPrefs,
  readImageFileAsAsset,
  saveAllMassPlans,
  saveCustomSlides,
  savePrefs,
  saveStoredAsset,
  type ExtractedPptxImage,
} from './lib/assetStore';
import { exportDeckToPptx } from './lib/pptxExporter';
import { scoreVault } from './lib/scoreVault';
import { SlideView } from './components/SlideView';
import { PresentationModal } from './components/PresentationModal';
import { CustomSlideModal } from './components/CustomSlideModal';
import { PasswordGate } from './components/PasswordGate';
import { LiturgyPanel } from './components/LiturgyPanel';
import { HymnsPanel } from './components/HymnsPanel';
import { AssetsPanel } from './components/AssetsPanel';
import { PrayersPanel } from './components/PrayersPanel';
import { TypographyPanel } from './components/TypographyPanel';

type LeftTab = 'liturgy' | 'hymns' | 'assets' | 'prayers' | 'typography';

function cloneDefaultPrayers(): PrayerPreset[] {
  return JSON.parse(JSON.stringify(PRAYER_PRESETS)) as PrayerPreset[];
}

function mergePrayersWithDefaults(saved?: PrayerPreset[]): PrayerPreset[] {
  if (!saved || !Array.isArray(saved) || saved.length === 0) {
    return cloneDefaultPrayers();
  }
  const byId = new Map<string, PrayerPreset>();
  for (const p of saved) byId.set(p.id, p);
  const merged: PrayerPreset[] = [...saved];
  for (const def of PRAYER_PRESETS) {
    if (!byId.has(def.id)) {
      merged.push(JSON.parse(JSON.stringify(def)) as PrayerPreset);
    }
  }
  return merged;
}

const DEFAULT_PREFS = {
  theme: 'light' as const,
  ordinaryComposer: '신상옥',
  signOfCrossSongNo: null as number | null,
  pdfPageOffset: 0,
  autoCropScores: true,
  scoreLinesPerSlide: 3,
  useJejuJuboArt: true,
  creed: 'nicene' as const,
  creedDefaultMigratedV2: false,
  prayerOrderMigratedV3: false,
  includeEndingArt: true,
  includeEndingNotice: true,
  insertBlankBetweenContents: true,
  blankSlideColor: 'black' as BlankSlideColor,
  prayers: cloneDefaultPrayers(),
  enabledPrayersBefore: PRAYER_PRESETS.filter(
    (p) => p.category === 'before' && p.defaultEnabled,
  ).map((p) => p.id),
  enabledPrayersBeforeRecessional: PRAYER_PRESETS.filter(
    (p) => p.category === 'before_recessional' && p.defaultEnabled,
  ).map((p) => p.id),
  enabledPrayersAfter: PRAYER_PRESETS.filter(
    (p) => p.category === 'after' && p.defaultEnabled,
  ).map((p) => p.id),
  notice: DEFAULT_NOTICE_CONFIG,
  typography: DEFAULT_TYPOGRAPHY,
  customSlideOrder: [] as string[],
};

const SLIDE_KIND_LABELS: Record<SlideLayoutKind, string> = {
  score: '악보',
  prayer: '기도',
  creed: '신경',
  sequence: '부속가',
  psalm: '화답송',
  acclamation: '환호송',
  image_full: '성화',
  notice: '안내',
  blank: '공백',
};

const FILM_SECTION_FILTERS: Array<{ key: 'all' | MassSectionKey | 'hidden'; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'before', label: '미사 전' },
  { key: 'introductory', label: '시작' },
  { key: 'word', label: '말씀' },
  { key: 'eucharist', label: '성찬' },
  { key: 'concluding', label: '마침' },
  { key: 'hidden', label: '숨김' },
];

export const App: React.FC = () => {
  const [bundle, setBundle] = useState<DailyMassBundle | null>(null);
  const [catalog, setCatalog] = useState<NajunoCatalog | null>(null);
  const [archive, setArchive] = useState<ParishArchive | null>(null);
  const [jejuJuboManifest, setJejuJuboManifest] = useState<JejuJuboManifest | null>(null);
  const [customJejuJuboArt, setCustomJejuJuboArt] = useState<{
    name: string;
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [customSlides, setCustomSlides] = useState<CustomSlideItem[]>([]);
  const [savedPlans, setSavedPlans] = useState<Record<string, SavedMassDatePlan>>({});
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [editingCustomSlide, setEditingCustomSlide] = useState<CustomSlideItem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<LeftTab>('liturgy');
  const [activeSlideId, setActiveSlideId] = useState<string | null>(null);
  const [filmQuery, setFilmQuery] = useState('');
  const [filmSection, setFilmSection] = useState<'all' | MassSectionKey | 'hidden'>('all');
  const [hideBlanksInFilmstrip, setHideBlanksInFilmstrip] = useState(true);
  const [filmViewMode, setFilmViewMode] = useState<'thumbs' | 'list'>('list');
  const activeFilmItemRef = useRef<HTMLDivElement | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [prefsDirty, setPrefsDirty] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [ordinaryAssets, setOrdinaryAssets] = useState<Record<string, StoredImageAsset>>({});
  const [customSongImages, setCustomSongImages] = useState<Record<string, string>>({});
  const [pdfPageCache, setPdfPageCache] = useState<Record<number, string>>({});
  const [splitScoreCache, setSplitScoreCache] = useState<Record<string, SplitScoreCacheEntry>>({});
  const [vaultState, setVaultState] = useState<{
    checking: boolean;
    hasVault: boolean;
    unlocked: boolean;
    totalPages: number;
    error: string | null;
  }>({
    checking: true,
    hasVault: false,
    unlocked: false,
    totalPages: 0,
    error: null,
  });
  const [vaultRetry, setVaultRetry] = useState(0);
  const [pdfInfo, setPdfInfo] = useState({
    loaded: false,
    fileName: null as string | null,
    numPages: 0,
  });

  const savedPrefs = useMemo(() => loadSavedPrefs(DEFAULT_PREFS), []);
  const [config, setConfig] = useState<MassConfigState>(() => ({
    date: '2026-12-06',
    massVariantId: null,
    includeGloria: false,
    autoGloria: true,
    isLentAcclamation: false,
    autoLentAcclamation: true,
    sequence: 'none',
    autoSequence: true,
    creed: savedPrefs.creedDefaultMigratedV2 ? savedPrefs.creed : 'nicene',
    theme: savedPrefs.theme,
    selectedSongs: {
      entrance: 266,
      offertory: 342,
      communion1: 304,
      communion2: null,
      recessional: 134,
    },
    signOfCrossSongNo: savedPrefs.signOfCrossSongNo,
    ordinaryComposer: savedPrefs.ordinaryComposer,
    prayers: savedPrefs.prayerOrderMigratedV3
      ? mergePrayersWithDefaults(savedPrefs.prayers)
      : cloneDefaultPrayers(),
    enabledPrayersBefore: savedPrefs.enabledPrayersBefore,
    enabledPrayersBeforeRecessional: savedPrefs.prayerOrderMigratedV3
      ? (savedPrefs.enabledPrayersBeforeRecessional ?? DEFAULT_PREFS.enabledPrayersBeforeRecessional)
      : DEFAULT_PREFS.enabledPrayersBeforeRecessional,
    enabledPrayersAfter: savedPrefs.prayerOrderMigratedV3
      ? savedPrefs.enabledPrayersAfter
      : DEFAULT_PREFS.enabledPrayersAfter,
    includeEndingArt: savedPrefs.includeEndingArt ?? true,
    includeEndingNotice: savedPrefs.includeEndingNotice,
    insertBlankBetweenContents: savedPrefs.insertBlankBetweenContents ?? true,
    blankSlideColor: savedPrefs.blankSlideColor ?? 'black',
    pdfPageOffset: savedPrefs.pdfPageOffset,
    autoCropScores: savedPrefs.autoCropScores,
    scoreLinesPerSlide: savedPrefs.scoreLinesPerSlide ?? 3,
    useJejuJuboArt: savedPrefs.useJejuJuboArt ?? true,
    jejuJuboDateOverride: null,
    psalmOverride: null,
    acclamationOverride: null,
    notice: savedPrefs.notice,
    typography: normalizeTypography(savedPrefs.typography),
    hiddenSlideIds: [],
    customSlideOrder: savedPrefs.customSlideOrder ?? [],
  }));

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Check encrypted score vault & session on mount
  useEffect(() => {
    let cancelled = false;
    async function initVault() {
      setVaultState((prev) => ({ ...prev, checking: true, error: null }));
      try {
        // loadManifest returns null only for an intentionally absent vault
        // (404); any other failure throws so we fail closed below.
        const manifest = await scoreVault.loadManifest();
        if (cancelled) return;
        if (!manifest) {
          setVaultState({
            checking: false,
            hasVault: false,
            unlocked: false,
            totalPages: 0,
            error: null,
          });
          return;
        }
        const restored = await scoreVault.tryRestoreSession();
        if (cancelled) return;
        setVaultState({
          checking: false,
          hasVault: true,
          unlocked: restored,
          totalPages: manifest.totalPages,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        // Fail closed: do not open the app without the gate on error.
        setVaultState({
          checking: false,
          hasVault: true,
          unlocked: false,
          totalPages: 0,
          error:
            err instanceof Error
              ? err.message
              : '암호화된 악보 보관함 정보를 불러오지 못했습니다.',
        });
      }
    }
    initVault();
    return () => {
      cancelled = true;
    };
  }, [vaultRetry]);

  // Load JSON datasets + IndexedDB assets once unlocked (or when no vault)
  useEffect(() => {
    if (vaultState.checking) return;
    if (vaultState.error) return;
    if (vaultState.hasVault && !vaultState.unlocked) return;
    if (bundle && catalog) return;
    let cancelled = false;
    async function boot() {
      try {
        const [
          bundleRes,
          catalogRes,
          archiveRes,
          assets,
          juboManifest,
          storedCustom,
          storedPlans,
        ] = await Promise.all([
          fetch('./data/daily_mass_bundle.json').then((r) => {
            if (!r.ok) throw new Error('매일미사 데이터를 불러올 수 없습니다.');
            return r.json() as Promise<DailyMassBundle>;
          }),
          fetch('./data/najuno_catalog.json').then((r) => {
            if (!r.ok) throw new Error('성가 카탈로그를 불러올 수 없습니다.');
            return r.json() as Promise<NajunoCatalog>;
          }),
          fetch('./data/parish_archive.json')
            .then((r) => (r.ok ? (r.json() as Promise<ParishArchive>) : null))
            .catch(() => null),
          loadAllStoredAssets(),
          loadJejuJuboManifest(),
          loadCustomSlides(),
          loadAllSavedMassPlans(),
        ]);

        if (cancelled) return;
        setBundle(bundleRes);
        setCatalog(catalogRes);
        setArchive(archiveRes);
        setOrdinaryAssets(assets);
        setJejuJuboManifest(juboManifest);
        setCustomSlides(storedCustom);
        setSavedPlans(storedPlans);

        const initialDate = pickInitialDate(bundleRes);
        const baseInitialDay = bundleRes.days[initialDate] ?? null;
        const saved = storedPlans[initialDate];
        const initialVariantId =
          saved?.massVariantId ?? baseInitialDay?.massVariants?.[0]?.id ?? null;
        const day = resolveMassDayVariant(baseInitialDay, initialVariantId);
        const rules = resolveLiturgicalRules(day);

        if (saved) {
          setCustomSongImages(saved.customSongImages ?? {});
          setConfig((prev) => ({
            ...prev,
            date: initialDate,
            massVariantId: initialVariantId,
            includeGloria: saved.includeGloria,
            autoGloria: saved.autoGloria,
            isLentAcclamation: saved.isLentAcclamation,
            autoLentAcclamation: saved.autoLentAcclamation,
            sequence: saved.sequence,
            autoSequence: saved.autoSequence,
            creed: saved.creed,
            selectedSongs: saved.selectedSongs,
            signOfCrossSongNo: saved.signOfCrossSongNo,
            jejuJuboDateOverride: saved.jejuJuboDateOverride ?? null,
            psalmOverride: saved.psalmOverride ?? null,
            acclamationOverride: saved.acclamationOverride ?? null,
            hiddenSlideIds: saved.hiddenSlideIds ?? [],
            customSlideOrder: saved.customSlideOrder ?? prev.customSlideOrder,
          }));
        } else {
          const initialSongs = pickDefaultSongsForDay(
            day,
            catalogRes.songs,
            archiveRes,
            collectRecentSongsFromPlans(storedPlans, initialDate),
          );
          setConfig((prev) => ({
            ...prev,
            date: initialDate,
            massVariantId: initialVariantId,
            includeGloria: rules.includeGloria,
            autoGloria: true,
            isLentAcclamation: rules.isLentAcclamation,
            autoLentAcclamation: true,
            sequence: rules.sequence,
            autoSequence: true,
            selectedSongs: initialSongs,
          }));
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : '데이터 로드 오류');
        }
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, [vaultState.checking, vaultState.hasVault, vaultState.unlocked, vaultState.error, bundle, catalog]);

  // Persist user preferences cleanly
  useEffect(() => {
    savePrefs({
      theme: config.theme,
      ordinaryComposer: config.ordinaryComposer,
      signOfCrossSongNo: config.signOfCrossSongNo,
      pdfPageOffset: config.pdfPageOffset,
      autoCropScores: config.autoCropScores,
      scoreLinesPerSlide: config.scoreLinesPerSlide,
      useJejuJuboArt: config.useJejuJuboArt,
      creed: config.creed,
      creedDefaultMigratedV2: true,
      prayerOrderMigratedV3: true,
      includeEndingArt: config.includeEndingArt,
      includeEndingNotice: config.includeEndingNotice,
      insertBlankBetweenContents: config.insertBlankBetweenContents,
      blankSlideColor: config.blankSlideColor,
      prayers: config.prayers,
      enabledPrayersBefore: config.enabledPrayersBefore,
      enabledPrayersBeforeRecessional: config.enabledPrayersBeforeRecessional,
      enabledPrayersAfter: config.enabledPrayersAfter,
      notice: config.notice,
      typography: config.typography,
      customSlideOrder: config.customSlideOrder,
    });
  }, [
    config.theme,
    config.ordinaryComposer,
    config.signOfCrossSongNo,
    config.pdfPageOffset,
    config.autoCropScores,
    config.scoreLinesPerSlide,
    config.useJejuJuboArt,
    config.creed,
    config.includeEndingArt,
    config.includeEndingNotice,
    config.insertBlankBetweenContents,
    config.blankSlideColor,
    config.prayers,
    config.enabledPrayersBefore,
    config.enabledPrayersBeforeRecessional,
    config.enabledPrayersAfter,
    config.notice,
    config.typography,
    config.customSlideOrder,
  ]);

  const songMap = useMemo(() => {
    const m = new Map<number, SongEntry>();
    for (const s of catalog?.songs ?? []) {
      m.set(s.songNo, s);
    }
    return m;
  }, [catalog]);

  const baseDay = useMemo(
    () => (bundle ? bundle.days[config.date] ?? null : null),
    [bundle, config.date],
  );

  const currentDay = useMemo(
    () => resolveMassDayVariant(baseDay, config.massVariantId),
    [baseDay, config.massVariantId],
  );

  // Resolve Jeju Diocese weekly bulletin (<가톨릭제주>) page-1 cover artwork for the selected Mass date
  const resolvedJejuJubo = useMemo(
    () => resolveJejuJuboForDate(jejuJuboManifest, config.date, config.jejuJuboDateOverride),
    [jejuJuboManifest, config.date, config.jejuJuboDateOverride],
  );

  const activeJejuJuboArtUrl = customJejuJuboArt?.dataUrl ?? resolvedJejuJubo?.entry.imagePath ?? null;
  const activeJejuJuboLabel = customJejuJuboArt
    ? `제주교구 주보 1면 · ${customJejuJuboArt.name}`
    : resolvedJejuJubo
      ? `제주교구 주보 1면 · ${resolvedJejuJubo.entry.title}`
      : null;

  // Sync dynamic liturgical theme colors on root element
  const colorMeta = LITURGICAL_COLORS[currentDay?.color ?? 'violet'];
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--liturgical', colorMeta.hex);
    root.style.setProperty('--liturgical-soft', colorMeta.softBg);
    root.style.setProperty('--liturgical-border', colorMeta.border);
    root.style.setProperty('--liturgical-text', colorMeta.text);
  }, [colorMeta]);

  // Hymn-only PDF pages (입·봉·성·파) — used for 3-line auto-splitting (Mass Ordinary is NEVER split)
  const hymnPdfPages = useMemo(() => {
    const pages = new Set<number>();
    const hymnNos = [
      config.selectedSongs.entrance,
      config.selectedSongs.offertory,
      config.selectedSongs.communion1,
      config.selectedSongs.communion2,
      config.selectedSongs.recessional,
    ];
    for (const no of hymnNos) {
      if (!no) continue;
      const s = songMap.get(no);
      if (!s?.pdfPageStart) continue;
      const start = s.pdfPageStart + config.pdfPageOffset;
      const end = (s.pdfPageEnd ?? s.pdfPageStart) + config.pdfPageOffset;
      for (let p = start; p <= end; p++) {
        if (p >= 1) pages.add(p);
      }
    }
    return [...pages].sort((a, b) => a - b);
  }, [config.selectedSongs, config.pdfPageOffset, songMap]);

  // Extract needed pages whenever local PDF is connected or selected songs/offset change
  const neededPdfPages = useMemo(() => {
    const pages = new Set<number>(hymnPdfPages);
    // Include fallback PDF Mass Ordinary pages only if not overridden or covered by built-in parish PPT slides
    for (const [key, pageList] of Object.entries(DEFAULT_ORDINARY_PAGES)) {
      if (!pageList) continue;
      if (key === 'gloria' && !config.includeGloria) continue;
      if (ordinaryAssets[key]) continue;
      if (BUILT_IN_ORDINARY_SLIDES[key as OrdinaryAssetKey]?.length) continue;
      for (const rawPage of pageList) {
        const p = rawPage + config.pdfPageOffset;
        if (p >= 1) pages.add(p);
      }
    }
    return [...pages].sort((a, b) => a - b);
  }, [
    hymnPdfPages,
    config.pdfPageOffset,
    config.includeGloria,
    ordinaryAssets,
  ]);

  useEffect(() => {
    if (neededPdfPages.length === 0) return;
    if (!pdfInfo.loaded && !vaultState.unlocked) return;
    let cancelled = false;

    async function extractNeeded() {
      const updates: Record<number, string> = {};
      if (pdfInfo.loaded) {
        for (const p of neededPdfPages) {
          const rendered = await pdfExtractor.renderPage(p, {
            scale: 2.0,
            autoCrop: config.autoCropScores,
          });
          if (cancelled) return;
          if (rendered) {
            updates[p] = rendered.dataUrl;
          }
        }
      } else if (vaultState.unlocked) {
        await Promise.all(
          neededPdfPages.map(async (p) => {
            const dataUrl = await scoreVault.decryptPage(p);
            if (!cancelled && dataUrl) {
              updates[p] = dataUrl;
            }
          }),
        );
      }

      if (!cancelled && Object.keys(updates).length > 0) {
        setPdfPageCache((prev) => ({ ...prev, ...updates }));
      }
    }
    extractNeeded();
    return () => {
      cancelled = true;
    };
  }, [pdfInfo.loaded, vaultState.unlocked, neededPdfPages, config.autoCropScores]);

  // Split ONLY 입·봉·성·파 hymn score pages into N-line slides (default 3 lines/staves per slide)
  useEffect(() => {
    if (config.scoreLinesPerSlide <= 0) {
      setSplitScoreCache({});
      return;
    }

    let cancelled = false;
    const sourceTag = pdfInfo.loaded ? `pdf:${pdfInfo.fileName}:${config.autoCropScores}` : 'vault';

    async function computeSplits() {
      const nextEntries: Record<string, SplitScoreCacheEntry> = {};

      // 1. Split selected hymn pages from vault or local PDF
      await Promise.all(
        hymnPdfPages.map(async (p) => {
          const rawUrl = pdfPageCache[p];
          if (!rawUrl) return;
          try {
            const res = await splitScoreImage(
              rawUrl,
              config.scoreLinesPerSlide,
              `${sourceTag}:p:${p}`,
            );
            if (!cancelled) {
              nextEntries[`p:${p}`] = {
                chunks: res.chunks,
                sliceMeta: res.sliceMeta,
              };
            }
          } catch {
            // Keep unsplit original on error
          }
        }),
      );

      // 2. Split custom-uploaded 입·봉·성·파 hymn images too
      const customEntries = Object.entries(customSongImages);
      await Promise.all(
        customEntries.map(async ([slotKey, dataUrl]) => {
          if (!dataUrl) return;
          try {
            const res = await splitScoreImage(
              dataUrl,
              config.scoreLinesPerSlide,
              `custom:${slotKey}:${dataUrl.length}:${dataUrl.slice(-24)}`,
            );
            if (!cancelled) {
              nextEntries[`custom:${slotKey}`] = {
                chunks: res.chunks,
                sliceMeta: res.sliceMeta,
              };
            }
          } catch {
            // Keep unsplit original on error
          }
        }),
      );

      if (!cancelled) {
        setSplitScoreCache(nextEntries);
      }
    }

    computeSplits();
    return () => {
      cancelled = true;
    };
  }, [
    hymnPdfPages,
    pdfPageCache,
    customSongImages,
    config.scoreLinesPerSlide,
    config.autoCropScores,
    pdfInfo.loaded,
    pdfInfo.fileName,
  ]);

  const handleUnlockVault = async (password: string) => {
    const ok = await scoreVault.unlockWithPassword(password);
    if (ok) {
      clearScoreSplitCache();
      setPdfPageCache({});
      setSplitScoreCache({});
      setVaultState((prev) => ({ ...prev, unlocked: true }));
      notify('인증 완료 · 암호화된 전곡 악보 보관함이 열렸습니다.');
    }
    return ok;
  };

  const handleLockVault = () => {
    scoreVault.lock();
    clearScoreSplitCache();
    setPdfPageCache({});
    setSplitScoreCache({});
    setVaultState((prev) => ({ ...prev, unlocked: false }));
  };

  const handleSelectPdfFile = async (file: File) => {
    try {
      const info = await pdfExtractor.loadFile(file);
      clearScoreSplitCache();
      setPdfPageCache({});
      setSplitScoreCache({});
      setPdfInfo({
        loaded: true,
        fileName: info.fileName,
        numPages: info.numPages,
      });
      notify(`PDF 연결 완료 (${info.numPages}쪽) — 선곡된 악보를 자동 추출합니다.`);
    } catch {
      notify('PDF 파일을 열지 못했습니다. 올바른 PDF 파일인지 확인해 주세요.');
    }
  };

  const handleChangeDate = (newDate: string) => {
    const rawDay = bundle?.days[newDate] ?? null;
    const saved = savedPlans[newDate];
    const nextVariantId =
      saved?.massVariantId ?? rawDay?.massVariants?.[0]?.id ?? null;
    const day = resolveMassDayVariant(rawDay, nextVariantId);

    if (saved) {
      setCustomSongImages(saved.customSongImages ?? {});
      setConfig((prev) => ({
        ...prev,
        date: newDate,
        massVariantId: nextVariantId,
        includeGloria: saved.includeGloria,
        autoGloria: saved.autoGloria,
        isLentAcclamation: saved.isLentAcclamation,
        autoLentAcclamation: saved.autoLentAcclamation,
        sequence: saved.sequence,
        autoSequence: saved.autoSequence,
        creed: saved.creed,
        selectedSongs: saved.selectedSongs,
        signOfCrossSongNo: saved.signOfCrossSongNo,
        jejuJuboDateOverride: saved.jejuJuboDateOverride ?? null,
        psalmOverride: saved.psalmOverride ?? null,
        acclamationOverride: saved.acclamationOverride ?? null,
        hiddenSlideIds: saved.hiddenSlideIds ?? [],
        customSlideOrder: saved.customSlideOrder ?? prev.customSlideOrder,
      }));
      notify(
        `저장해 둔 ${newDate}${day ? ` (${day.liturgicalTitle})` : ''} 성가 및 미사 설정을 불러왔습니다.`,
      );
      return;
    }

    const rules = resolveLiturgicalRules(day);
    const nextSongs = catalog
      ? pickDefaultSongsForDay(
          day,
          catalog.songs,
          archive,
          collectRecentSongsFromPlans(savedPlans, newDate),
        )
      : config.selectedSongs;

    setCustomSongImages({});
    setConfig((prev) => ({
      ...prev,
      date: newDate,
      massVariantId: nextVariantId,
      includeGloria: rules.includeGloria,
      autoGloria: true,
      isLentAcclamation: rules.isLentAcclamation,
      autoLentAcclamation: true,
      sequence: rules.sequence,
      autoSequence: true,
      selectedSongs: nextSongs,
      jejuJuboDateOverride: null,
      psalmOverride: null,
      acclamationOverride: null,
      hiddenSlideIds: [],
    }));
    if (day) {
      notify(`${day.liturgicalTitle} 전례 내용으로 자동 전환했습니다.`);
    }
  };

  const handleChangeMassVariant = (variantId: string) => {
    if (!baseDay?.massVariants || baseDay.massVariants.length === 0) return;
    const nextDay = resolveMassDayVariant(baseDay, variantId);
    const rules = resolveLiturgicalRules(nextDay);
    setConfig((prev) => ({
      ...prev,
      massVariantId: variantId,
      includeGloria: prev.autoGloria ? rules.includeGloria : prev.includeGloria,
      isLentAcclamation: prev.autoLentAcclamation
        ? rules.isLentAcclamation
        : prev.isLentAcclamation,
      sequence: prev.autoSequence ? rules.sequence : prev.sequence,
      psalmOverride: null,
      acclamationOverride: null,
    }));
    if (nextDay) {
      notify(`${nextDay.liturgicalTitle} 전례 내용으로 전환했습니다.`);
    }
  };

  const currentSavedPlan = savedPlans[config.date] ?? null;
  const savedPlanDates = useMemo(
    () => Object.keys(savedPlans).sort().reverse(),
    [savedPlans],
  );

  const hasUnsavedChanges = useMemo(() => {
    if (prefsDirty) return true;
    if (!currentSavedPlan) return true;
    const sameSongs =
      currentSavedPlan.selectedSongs.entrance === config.selectedSongs.entrance &&
      currentSavedPlan.selectedSongs.offertory === config.selectedSongs.offertory &&
      currentSavedPlan.selectedSongs.communion1 === config.selectedSongs.communion1 &&
      currentSavedPlan.selectedSongs.communion2 === config.selectedSongs.communion2 &&
      currentSavedPlan.selectedSongs.recessional === config.selectedSongs.recessional;
    if (!sameSongs) return true;
    if ((currentSavedPlan.massVariantId ?? null) !== (config.massVariantId ?? null)) {
      return true;
    }
    if (currentSavedPlan.includeGloria !== config.includeGloria) return true;
    if (currentSavedPlan.isLentAcclamation !== config.isLentAcclamation) return true;
    if (currentSavedPlan.sequence !== config.sequence) return true;
    if (currentSavedPlan.creed !== config.creed) return true;
    if ((currentSavedPlan.jejuJuboDateOverride ?? null) !== (config.jejuJuboDateOverride ?? null)) {
      return true;
    }
    if (
      JSON.stringify(currentSavedPlan.hiddenSlideIds ?? []) !==
      JSON.stringify(config.hiddenSlideIds ?? [])
    ) {
      return true;
    }
    if (
      JSON.stringify(currentSavedPlan.customSlideOrder ?? []) !==
      JSON.stringify(config.customSlideOrder ?? [])
    ) {
      return true;
    }
    if (
      JSON.stringify(currentSavedPlan.psalmOverride ?? null) !==
      JSON.stringify(config.psalmOverride ?? null)
    ) {
      return true;
    }
    if (
      JSON.stringify(currentSavedPlan.acclamationOverride ?? null) !==
      JSON.stringify(config.acclamationOverride ?? null)
    ) {
      return true;
    }
    if (
      JSON.stringify(currentSavedPlan.customSongImages ?? {}) !==
      JSON.stringify(customSongImages ?? {})
    ) {
      return true;
    }
    return false;
  }, [config, currentSavedPlan, customSongImages, prefsDirty]);

  const handleSaveCurrentPlan = useCallback(async () => {
    const plan: SavedMassDatePlan = {
      date: config.date,
      massVariantId: config.massVariantId ?? null,
      selectedSongs: { ...config.selectedSongs },
      customSongImages: { ...customSongImages },
      signOfCrossSongNo: config.signOfCrossSongNo,
      includeGloria: config.includeGloria,
      autoGloria: config.autoGloria,
      isLentAcclamation: config.isLentAcclamation,
      autoLentAcclamation: config.autoLentAcclamation,
      sequence: config.sequence,
      autoSequence: config.autoSequence,
      creed: config.creed,
      psalmOverride: config.psalmOverride ?? null,
      acclamationOverride: config.acclamationOverride ?? null,
      jejuJuboDateOverride: config.jejuJuboDateOverride ?? null,
      hiddenSlideIds: [...config.hiddenSlideIds],
      customSlideOrder: [...config.customSlideOrder],
      savedAt: Date.now(),
    };
    const nextPlans = { ...savedPlans, [config.date]: plan };
    try {
      savePrefs({
        theme: config.theme,
        ordinaryComposer: config.ordinaryComposer,
        signOfCrossSongNo: config.signOfCrossSongNo,
        pdfPageOffset: config.pdfPageOffset,
        autoCropScores: config.autoCropScores,
        scoreLinesPerSlide: config.scoreLinesPerSlide,
        useJejuJuboArt: config.useJejuJuboArt,
        creed: config.creed,
        creedDefaultMigratedV2: true,
        prayerOrderMigratedV3: true,
        includeEndingArt: config.includeEndingArt,
        includeEndingNotice: config.includeEndingNotice,
        insertBlankBetweenContents: config.insertBlankBetweenContents,
        blankSlideColor: config.blankSlideColor,
        prayers: config.prayers,
        enabledPrayersBefore: config.enabledPrayersBefore,
        enabledPrayersBeforeRecessional: config.enabledPrayersBeforeRecessional,
        enabledPrayersAfter: config.enabledPrayersAfter,
        notice: config.notice,
        typography: config.typography,
        customSlideOrder: config.customSlideOrder,
      });
      await saveAllMassPlans(nextPlans);
      setSavedPlans(nextPlans);
      setPrefsDirty(false);
      notify(`${config.date} 성가·기도문·슬라이드 순서를 모두 저장했습니다.`);
    } catch {
      notify('저장에 실패했습니다. 브라우저 저장 공간 권한을 확인해 주세요.');
    }
  }, [config, customSongImages, savedPlans, notify]);

  const handleResetSavedPlan = async () => {
    const nextPlans = { ...savedPlans };
    delete nextPlans[config.date];
    try {
      await saveAllMassPlans(nextPlans);
    } catch {
      // ignore storage errors on delete
    }
    setSavedPlans(nextPlans);

    const rawDay = bundle?.days[config.date] ?? null;
    const defaultVariantId = rawDay?.massVariants?.[0]?.id ?? null;
    const day = resolveMassDayVariant(rawDay, defaultVariantId);
    const rules = resolveLiturgicalRules(day);
    const nextSongs = catalog
      ? pickDefaultSongsForDay(
          day,
          catalog.songs,
          archive,
          collectRecentSongsFromPlans(nextPlans, config.date),
        )
      : config.selectedSongs;

    setCustomSongImages({});
    setConfig((prev) => ({
      ...prev,
      massVariantId: defaultVariantId,
      includeGloria: rules.includeGloria,
      autoGloria: true,
      isLentAcclamation: rules.isLentAcclamation,
      autoLentAcclamation: true,
      sequence: rules.sequence,
      autoSequence: true,
      selectedSongs: nextSongs,
      jejuJuboDateOverride: null,
      psalmOverride: null,
      acclamationOverride: null,
      hiddenSlideIds: [],
    }));
    notify(`${config.date} 저장본을 초기화하고 추천곡으로 되돌렸습니다.`);
  };

  const handleUpdateConfig = useCallback((patch: Partial<MassConfigState>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    const globalKeys: Array<keyof MassConfigState> = [
      'prayers',
      'enabledPrayersBefore',
      'enabledPrayersBeforeRecessional',
      'enabledPrayersAfter',
      'includeEndingArt',
      'includeEndingNotice',
      'notice',
      'customSlideOrder',
      'theme',
      'ordinaryComposer',
      'typography',
      'insertBlankBetweenContents',
      'blankSlideColor',
      'scoreLinesPerSlide',
      'useJejuJuboArt',
      'autoCropScores',
      'pdfPageOffset',
    ];
    if (globalKeys.some((k) => k in patch)) {
      setPrefsDirty(true);
    }
  }, []);

  const handleExportSettingsJson = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      prayers: config.prayers,
      enabledPrayersBefore: config.enabledPrayersBefore,
      enabledPrayersBeforeRecessional: config.enabledPrayersBeforeRecessional,
      enabledPrayersAfter: config.enabledPrayersAfter,
      includeEndingArt: config.includeEndingArt,
      includeEndingNotice: config.includeEndingNotice,
      notice: config.notice,
      customSlideOrder: config.customSlideOrder,
      creed: config.creed,
      ordinaryComposer: config.ordinaryComposer,
      theme: config.theme,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `나타나엘청년회_미사PPT설정_${config.date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('기도문·슬라이드 순서 설정 파일을 내보냈습니다.');
  };

  const handleImportSettingsJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const patch: Partial<MassConfigState> = {};
      if (Array.isArray(parsed.prayers)) {
        patch.prayers = mergePrayersWithDefaults(parsed.prayers as PrayerPreset[]);
      }
      if (Array.isArray(parsed.enabledPrayersBefore)) {
        patch.enabledPrayersBefore = parsed.enabledPrayersBefore as string[];
      }
      if (Array.isArray(parsed.enabledPrayersBeforeRecessional)) {
        patch.enabledPrayersBeforeRecessional =
          parsed.enabledPrayersBeforeRecessional as string[];
      }
      if (Array.isArray(parsed.enabledPrayersAfter)) {
        patch.enabledPrayersAfter = parsed.enabledPrayersAfter as string[];
      }
      if (typeof parsed.includeEndingArt === 'boolean') {
        patch.includeEndingArt = parsed.includeEndingArt;
      }
      if (typeof parsed.includeEndingNotice === 'boolean') {
        patch.includeEndingNotice = parsed.includeEndingNotice;
      }
      if (parsed.notice && typeof parsed.notice === 'object') {
        patch.notice = { ...DEFAULT_NOTICE_CONFIG, ...(parsed.notice as MassConfigState['notice']) };
      }
      if (Array.isArray(parsed.customSlideOrder)) {
        patch.customSlideOrder = parsed.customSlideOrder as string[];
      }
      if (parsed.creed === 'nicene' || parsed.creed === 'apostles') {
        patch.creed = parsed.creed;
      }
      if (typeof parsed.ordinaryComposer === 'string') {
        patch.ordinaryComposer = parsed.ordinaryComposer;
      }
      if (parsed.theme === 'light' || parsed.theme === 'dark') {
        patch.theme = parsed.theme;
      }
      handleUpdateConfig(patch);
      notify('설정 파일에서 기도문·공지·슬라이드 순서를 불러왔습니다. [저장]을 눌러 확정해 주세요.');
    } catch {
      notify('설정 파일(.json)을 읽지 못했습니다. 올바른 파일인지 확인해 주세요.');
    }
  };

  const handleUploadJejuJuboFile = async (file: File) => {
    try {
      const cropped = await extractJejuJuboArtworkFromFile(file);
      setCustomJejuJuboArt({
        name: file.name,
        dataUrl: cropped.dataUrl,
        width: cropped.width,
        height: cropped.height,
      });
      setConfig((prev) => ({ ...prev, useJejuJuboArt: true }));
      notify('제주교구 주보 1면 그림을 자동 크롭하여 성화 자리에 적용했습니다.');
    } catch {
      notify('주보 파일(PNG/JPG/PDF)에서 그림을 추출하지 못했습니다.');
    }
  };

  const handleClearCustomJejuJubo = () => {
    setCustomJejuJuboArt(null);
    notify('자동 연동된 제주교구 주보 1면 그림으로 복원했습니다.');
  };

  const handleUploadCustomSongImage = async (slotKey: HymnSlotKey, file: File) => {
    try {
      const asset = await readImageFileAsAsset(`slot-${slotKey}`, file);
      setCustomSongImages((prev) => ({ ...prev, [slotKey]: asset.dataUrl }));
      notify('개별 성가 악보 이미지를 적용했습니다.');
    } catch {
      notify('이미지를 읽을 수 없습니다.');
    }
  };

  const handleClearCustomSongImage = (slotKey: HymnSlotKey) => {
    setCustomSongImages((prev) => {
      const next = { ...prev };
      delete next[slotKey];
      return next;
    });
  };

  const handleUploadAsset = async (key: OrdinaryAssetKey, file: File) => {
    try {
      const asset = await readImageFileAsAsset(key, file);
      await saveStoredAsset(asset);
      setOrdinaryAssets((prev) => ({ ...prev, [key]: asset }));
      notify('이미지를 저장했습니다. 다음 방문에도 자동 유지됩니다.');
    } catch {
      notify('이미지를 저장하지 못했습니다.');
    }
  };

  const handleAssignExtractedImage = async (
    key: OrdinaryAssetKey,
    img: ExtractedPptxImage,
  ) => {
    const asset: StoredImageAsset = {
      key,
      name: img.fileName,
      dataUrl: img.dataUrl,
      width: img.width,
      height: img.height,
      updatedAt: Date.now(),
    };
    await saveStoredAsset(asset);
    setOrdinaryAssets((prev) => ({ ...prev, [key]: asset }));
    notify('선택한 슬롯에 이미지를 배정하고 저장했습니다.');
  };

  const handleDeleteAsset = async (key: OrdinaryAssetKey) => {
    await deleteStoredAsset(key);
    setOrdinaryAssets((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    notify('저장된 이미지를 삭제했습니다.');
  };

  const persistCustomSlides = useCallback((next: CustomSlideItem[]) => {
    setCustomSlides(next);
    void saveCustomSlides(next);
  }, []);

  const handleAddCustomSlides = (items: CustomSlideItem[]) => {
    const next = [...customSlides, ...items];
    persistCustomSlides(next);
    if (items[0]) setActiveSlideId(items[0].id);
    notify(
      items.length > 1
        ? `임의 슬라이드 ${items.length}장을 추가했습니다.`
        : `임의 슬라이드 '${items[0]?.label ?? ''}'을(를) 추가했습니다.`,
    );
  };

  const handleUpdateCustomSlide = (updated: CustomSlideItem) => {
    const next = customSlides.map((s) => (s.id === updated.id ? updated : s));
    persistCustomSlides(next);
    setActiveSlideId(updated.id);
    setEditingCustomSlide(null);
    notify('임의 슬라이드를 수정했습니다.');
  };

  const handleDeleteCustomSlide = (id: string) => {
    const next = customSlides.filter((s) => s.id !== id);
    persistCustomSlides(next);
    if (editingCustomSlide?.id === id) {
      setEditingCustomSlide(null);
    }
    notify('임의 슬라이드를 삭제했습니다.');
  };

  const handleMoveCustomSlide = (id: string, direction: 'up' | 'down') => {
    const idx = customSlides.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= customSlides.length) return;
    const next = [...customSlides];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    persistCustomSlides(next);
  };

  const openAddCustomSlideModal = () => {
    setEditingCustomSlide(null);
    setCustomModalOpen(true);
  };

  const openEditCustomSlideModal = (slideId: string) => {
    const target = customSlides.find((s) => s.id === slideId) ?? null;
    if (!target) return;
    setEditingCustomSlide(target);
    setCustomModalOpen(true);
  };

  // Build full slide deck
  const { slides: allSlides, psalm, acclamation } = useMemo(
    () =>
      buildSlideDeck({
        day: currentDay,
        config,
        songMap,
        pdfPageCache,
        splitScoreCache,
        customSongImages,
        ordinaryAssets,
        jejuJuboArtUrl: activeJejuJuboArtUrl,
        jejuJuboLabel: activeJejuJuboLabel,
        customSlides,
      }),
    [
      currentDay,
      config,
      songMap,
      pdfPageCache,
      splitScoreCache,
      customSongImages,
      ordinaryAssets,
      activeJejuJuboArtUrl,
      activeJejuJuboLabel,
      customSlides,
    ],
  );

  const activeSlides = useMemo(
    () => allSlides.filter((s) => !config.hiddenSlideIds.includes(s.id)),
    [allSlides, config.hiddenSlideIds],
  );

  const contentSlides = useMemo(
    () => allSlides.filter((s) => s.kind !== 'blank'),
    [allSlides],
  );

  const reorderContentSlides = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const ids = contentSlides.map((s) => s.id);
      const fromIdx = ids.indexOf(fromId);
      const toIdx = ids.indexOf(toId);
      if (fromIdx < 0 || toIdx < 0) return;
      const nextIds = [...ids];
      const [moved] = nextIds.splice(fromIdx, 1);
      nextIds.splice(toIdx, 0, moved);
      handleUpdateConfig({ customSlideOrder: nextIds });
      setActiveSlideId(fromId);
    },
    [contentSlides, handleUpdateConfig],
  );

  const moveContentSlideBy = useCallback(
    (slideId: string, delta: -1 | 1) => {
      const ids = contentSlides.map((s) => s.id);
      const idx = ids.indexOf(slideId);
      if (idx < 0) return;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= ids.length) return;
      const nextIds = [...ids];
      const [moved] = nextIds.splice(idx, 1);
      nextIds.splice(targetIdx, 0, moved);
      handleUpdateConfig({ customSlideOrder: nextIds });
      setActiveSlideId(slideId);
    },
    [contentSlides, handleUpdateConfig],
  );

  const handleResetSlideOrder = () => {
    handleUpdateConfig({ customSlideOrder: [] });
    notify('PPT 슬라이드 순서를 기본 미사 순서로 되돌렸습니다.');
  };

  const currentContentIndex = useMemo(() => {
    if (!activeSlideId) return -1;
    return contentSlides.findIndex((s) => s.id === activeSlideId);
  }, [activeSlideId, contentSlides]);

  const selectedIndex = useMemo(() => {
    if (!activeSlideId) return 0;
    const idx = allSlides.findIndex((s) => s.id === activeSlideId);
    return idx >= 0 ? idx : 0;
  }, [activeSlideId, allSlides]);

  const currentSlide = allSlides[selectedIndex] ?? null;
  const isCurrentHidden = currentSlide
    ? config.hiddenSlideIds.includes(currentSlide.id)
    : false;

  const toggleSlideHidden = (id: string) => {
    setConfig((prev) => {
      const exists = prev.hiddenSlideIds.includes(id);
      return {
        ...prev,
        hiddenSlideIds: exists
          ? prev.hiddenSlideIds.filter((x) => x !== id)
          : [...prev.hiddenSlideIds, id],
      };
    });
  };

  // Studio keyboard navigation & Ctrl+S save
  useEffect(() => {
    if (presenting || customModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveCurrentPlan();
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        const next = allSlides[Math.min(selectedIndex + 1, allSlides.length - 1)];
        if (next) setActiveSlideId(next.id);
      } else if (e.key === 'ArrowLeft') {
        const prev = allSlides[Math.max(selectedIndex - 1, 0)];
        if (prev) setActiveSlideId(prev.id);
      } else if (e.key === 'F5') {
        e.preventDefault();
        setPresenting(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allSlides, presenting, customModalOpen, selectedIndex, handleSaveCurrentPlan]);

  const handleExportPptx = async () => {
    if (activeSlides.length === 0) return;
    setExporting(true);
    try {
      const fileName = await exportDeckToPptx(activeSlides, {
        day: currentDay,
        date: config.date,
        theme: config.theme,
        liturgicalHex: colorMeta.hex,
        typography: config.typography,
      });
      notify(`PPTX 생성 완료: ${fileName}`);
    } catch (err) {
      notify(
        err instanceof Error
          ? `PPTX 생성 실패: ${err.message}`
          : 'PPTX 생성 중 오류가 발생했습니다.',
      );
    } finally {
      setExporting(false);
    }
  };

  // Auto-scroll the active item into view in the right filmstrip
  useEffect(() => {
    activeFilmItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeSlideId, filmViewMode]);

  const handlePreviewPrayer = useCallback(
    (prayerId: string) => {
      const target = allSlides.find((s) => s.contentGroup?.endsWith(`:${prayerId}`));
      if (target) {
        setActiveSlideId(target.id);
      } else {
        notify('이 기도문 슬라이드를 현재 덱에서 찾지 못했습니다.');
      }
    },
    [allSlides, notify],
  );

  // Filter & group slides by section for filmstrip
  const filteredFilmItems = useMemo(() => {
    const q = filmQuery.trim().toLowerCase();
    return allSlides
      .map((slide, index) => ({ slide, index }))
      .filter(({ slide, index }) => {
        if (hideBlanksInFilmstrip && slide.kind === 'blank' && filmSection !== 'hidden') {
          return false;
        }
        if (filmSection === 'hidden') {
          if (!config.hiddenSlideIds.includes(slide.id)) return false;
        } else if (filmSection !== 'all') {
          if (slide.section !== filmSection) return false;
        }
        if (!q) return true;
        return (
          String(index + 1).includes(q) ||
          slide.label.toLowerCase().includes(q) ||
          slide.sectionLabel.toLowerCase().includes(q) ||
          (slide.songNo ? String(slide.songNo).includes(q) : false) ||
          (slide.songTitle?.toLowerCase().includes(q) ?? false) ||
          (SLIDE_KIND_LABELS[slide.kind] ?? '').includes(q)
        );
      });
  }, [allSlides, config.hiddenSlideIds, filmQuery, filmSection, hideBlanksInFilmstrip]);

  const groupedSections = useMemo(() => {
    const groups: Array<{ sectionLabel: string; items: Array<{ slide: (typeof allSlides)[0]; index: number }> }> = [];
    filteredFilmItems.forEach(({ slide, index }) => {
      const last = groups[groups.length - 1];
      if (!last || last.sectionLabel !== slide.sectionLabel) {
        groups.push({ sectionLabel: slide.sectionLabel, items: [{ slide, index }] });
      } else {
        last.items.push({ slide, index });
      }
    });
    return groups;
  }, [filteredFilmItems]);

  if (vaultState.checking) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: 15,
          fontWeight: 600,
        }}
      >
        청년회 미사 PPT 스튜디오 보안 상태를 확인하는 중...
      </div>
    );
  }

  if (vaultState.error) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <h2>악보 보관함을 확인할 수 없습니다</h2>
        <p style={{ color: '#666' }}>{vaultState.error}</p>
        <p style={{ color: '#666' }}>
          보안을 위해 확인이 끝날 때까지 앱을 열지 않습니다.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setVaultRetry((v) => v + 1)}
        >
          다시 시도
        </button>
      </div>
    );
  }

  if (vaultState.hasVault && !vaultState.unlocked) {
    return (
      <PasswordGate
        totalPages={vaultState.totalPages}
        onUnlock={handleUnlockVault}
      />
    );
  }

  if (loadError) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <h2>데이터를 불러올 수 없습니다</h2>
        <p style={{ color: '#666' }}>{loadError}</p>
      </div>
    );
  }

  if (!bundle || !catalog) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: 15,
          fontWeight: 600,
        }}
      >
        매일미사 전례력 및 성가 카탈로그를 불러오는 중...
      </div>
    );
  }

  const startPresentationIndex = Math.max(
    0,
    activeSlides.findIndex((s) => s.id === currentSlide?.id),
  );

  return (
    <div className="app-shell">
      {/* ==================== Top Header ==================== */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">✝</div>
          <div>
            <div className="brand-title">동광성당 나타나엘 청년회</div>
            <div className="brand-sub">미사 PPT 스튜디오 · 매일미사 &amp; 성가 자동 연동</div>
          </div>
        </div>

        <div className="topbar-center">
          <nav className="app-switcher" aria-label="청년회 서비스 이동">
            <a className="app-switch-link" href="../" title="주일미사 성가 선곡 앱으로 이동">
              <Music size={13} /> 성가 선곡
            </a>
            <span className="app-switch-link active">
              <FileText size={13} /> 미사 PPT
            </span>
          </nav>

          <div className="liturgical-pill" title={currentDay?.liturgicalTitle}>
            <span className="liturgical-dot" />
            <span>{config.date}</span>
            <span>·</span>
            <span>{currentDay?.liturgicalTitle ?? '사용자 지정 미사'}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className={`btn btn-sm ${currentSavedPlan && !hasUnsavedChanges ? '' : 'btn-dark'}`}
            onClick={handleSaveCurrentPlan}
            title="현재 날짜의 성가 선곡 및 미사 설정을 브라우저에 저장 (Ctrl+S)"
          >
            {currentSavedPlan && !hasUnsavedChanges ? (
              <>
                <Check size={14} /> 저장됨
              </>
            ) : (
              <>
                <Save size={14} /> 저장
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={openAddCustomSlideModal}
            title="텍스트·이미지·악보 슬라이드를 임의로 추가"
          >
            <Plus size={14} /> 추가
            {customSlides.length > 0 ? ` (${customSlides.length})` : ''}
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setActiveTab('hymns')}
            title={
              vaultState.unlocked && !pdfInfo.loaded
                ? `암호화된 내장 악보 ${vaultState.totalPages}쪽 연결됨`
                : '악보 PDF 연결 상태'
            }
          >
            {vaultState.unlocked && !pdfInfo.loaded ? (
              <>
                <ShieldCheck size={14} /> 악보 {vaultState.totalPages}p
              </>
            ) : (
              <>
                <FileText size={14} /> {pdfInfo.loaded ? 'PDF 연결' : 'PDF'}
              </>
            )}
          </button>

          {vaultState.hasVault && vaultState.unlocked && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleLockVault}
              title="잠금 (공용 PC 사용 후 잠그기)"
            >
              <Lock size={13} /> 잠금
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              handleUpdateConfig({
                theme: config.theme === 'light' ? 'dark' : 'light',
              })
            }
            title="슬라이드 테마 전환 (밝은/어두운 화면)"
          >
            {config.theme === 'light' ? <Sun size={14} /> : <Moon size={14} />}
            {config.theme === 'light' ? '밝게' : '어둡게'}
          </button>

          <button
            type="button"
            className="btn btn-dark"
            onClick={() => setPresenting(true)}
            disabled={activeSlides.length === 0}
            title="브라우저 전체화면 발표 (F5)"
          >
            <Play size={14} /> 발표
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleExportPptx}
            disabled={exporting || activeSlides.length === 0}
          >
            <Download size={14} />
            {exporting ? '생성 중...' : '.pptx 다운로드'}
          </button>
        </div>
      </header>

      {/* ==================== Main 3-Pane Studio ==================== */}
      <div className="workspace">
        {/* Left Configuration Panel */}
        <aside className="left-panel">
          <nav className="panel-tabs">
            <button
              className={`panel-tab ${activeTab === 'liturgy' ? 'active' : ''}`}
              onClick={() => setActiveTab('liturgy')}
            >
              <CalendarDays size={16} />
              전례·날짜
            </button>
            <button
              className={`panel-tab ${activeTab === 'hymns' ? 'active' : ''}`}
              onClick={() => setActiveTab('hymns')}
            >
              <Music size={16} />
              성가·PDF
            </button>
            <button
              className={`panel-tab ${activeTab === 'assets' ? 'active' : ''}`}
              onClick={() => setActiveTab('assets')}
            >
              <ImageIcon size={16} />
              미사곡·성화
            </button>
            <button
              className={`panel-tab ${activeTab === 'prayers' ? 'active' : ''}`}
              onClick={() => setActiveTab('prayers')}
            >
              <BookOpen size={16} />
              기도·공지
            </button>
            <button
              className={`panel-tab ${activeTab === 'typography' ? 'active' : ''}`}
              onClick={() => setActiveTab('typography')}
            >
              <Type size={16} />
              글자·서식
            </button>
          </nav>

          <div className="panel-body">
            {activeTab === 'liturgy' && (
              <LiturgyPanel
                bundle={bundle}
                day={currentDay}
                config={config}
                psalm={psalm}
                acclamation={acclamation}
                savedPlanDates={savedPlanDates}
                onChangeDate={handleChangeDate}
                onChangeMassVariant={handleChangeMassVariant}
                onUpdateConfig={handleUpdateConfig}
              />
            )}
            {activeTab === 'hymns' && (
              <HymnsPanel
                day={currentDay}
                songs={catalog.songs}
                songMap={songMap}
                archive={archive}
                config={config}
                savedPlans={savedPlans}
                vaultInfo={{
                  unlocked: vaultState.unlocked,
                  totalPages: vaultState.totalPages,
                }}
                pdfInfo={pdfInfo}
                customSongImages={customSongImages}
                splitScoreCache={splitScoreCache}
                savedAt={currentSavedPlan?.savedAt ?? null}
                hasUnsavedChanges={hasUnsavedChanges}
                onSaveCurrentPlan={handleSaveCurrentPlan}
                onResetSavedPlan={handleResetSavedPlan}
                onSelectPdfFile={handleSelectPdfFile}
                onUpdateConfig={handleUpdateConfig}
                onUploadCustomSongImage={handleUploadCustomSongImage}
                onClearCustomSongImage={handleClearCustomSongImage}
              />
            )}
            {activeTab === 'assets' && (
              <AssetsPanel
                ordinaryAssets={ordinaryAssets}
                ordinaryComposer={config.ordinaryComposer}
                useJejuJuboArt={config.useJejuJuboArt}
                jejuJuboDateOverride={config.jejuJuboDateOverride}
                jejuJuboManifest={jejuJuboManifest}
                resolvedJejuJubo={resolvedJejuJubo}
                customJejuJuboArt={customJejuJuboArt}
                onToggleJejuJuboArt={(enabled) =>
                  handleUpdateConfig({ useJejuJuboArt: enabled })
                }
                onChangeJejuJuboOverride={(dateOverride) =>
                  handleUpdateConfig({ jejuJuboDateOverride: dateOverride })
                }
                onUploadJejuJuboFile={handleUploadJejuJuboFile}
                onClearCustomJejuJubo={handleClearCustomJejuJubo}
                onChangeComposer={(c) => handleUpdateConfig({ ordinaryComposer: c })}
                onUploadAsset={handleUploadAsset}
                onAssignExtractedImage={handleAssignExtractedImage}
                onDeleteAsset={handleDeleteAsset}
                onNotify={notify}
              />
            )}
            {activeTab === 'prayers' && (
              <PrayersPanel
                config={config}
                hasUnsavedChanges={hasUnsavedChanges}
                onUpdateConfig={handleUpdateConfig}
                onSaveAll={handleSaveCurrentPlan}
                onExportSettingsJson={handleExportSettingsJson}
                onImportSettingsJson={handleImportSettingsJson}
                onPreviewPrayer={handlePreviewPrayer}
              />
            )}
            {activeTab === 'typography' && (
              <TypographyPanel
                typography={config.typography}
                slides={activeSlides}
                currentSlide={currentSlide}
                onUpdateTypography={(patch: Partial<TextTypographyConfig>) =>
                  handleUpdateConfig({
                    typography: normalizeTypography({
                      ...config.typography,
                      ...patch,
                    }),
                  })
                }
                onResetTypography={() => {
                  handleUpdateConfig({ typography: { ...DEFAULT_TYPOGRAPHY } });
                  notify('글자 크기·줄간격·자간을 기본값으로 되돌렸습니다.');
                }}
                onJumpToSlide={(slideId) => setActiveSlideId(slideId)}
              />
            )}
          </div>
        </aside>

        {/* Center Live Slide Preview */}
        <main className="center-stage">
          <div className="stage-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="badge badge-accent">{currentSlide?.sectionLabel}</span>
              <strong
                style={{
                  fontSize: 13.5,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {currentSlide?.label}
              </strong>
              {currentSlide?.isCustom && (
                <span className="badge badge-ok">임의 추가</span>
              )}
              {isCurrentHidden && (
                <span className="badge badge-warn">숨김 처리됨 (발표·다운로드 제외)</span>
              )}
            </div>

            {currentSlide && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {currentSlide.kind !== 'blank' && (
                  <>
                    <button
                      className="btn btn-sm"
                      disabled={currentContentIndex <= 0}
                      onClick={() => moveContentSlideBy(currentSlide.id, -1)}
                      title="현재 슬라이드를 한 칸 앞으로 이동"
                    >
                      <ArrowUp size={12} /> 앞으로
                    </button>
                    <button
                      className="btn btn-sm"
                      disabled={
                        currentContentIndex < 0 ||
                        currentContentIndex >= contentSlides.length - 1
                      }
                      onClick={() => moveContentSlideBy(currentSlide.id, 1)}
                      title="현재 슬라이드를 한 칸 뒤로 이동"
                    >
                      <ArrowDown size={12} /> 뒤로
                    </button>
                  </>
                )}
                {currentSlide.isCustom && (
                  <>
                    <button
                      className="btn btn-sm"
                      onClick={() => openEditCustomSlideModal(currentSlide.id)}
                    >
                      <Pencil size={12} /> 편집
                    </button>
                    <button
                      className="btn btn-sm"
                      style={{ color: '#be123c' }}
                      onClick={() => handleDeleteCustomSlide(currentSlide.id)}
                    >
                      <Trash2 size={12} /> 삭제
                    </button>
                  </>
                )}
                <button
                  className="btn btn-sm"
                  onClick={openAddCustomSlideModal}
                  title="현재 슬라이드 바로 뒤에 임의 슬라이드 추가"
                >
                  <Plus size={12} /> 이 뒤에 추가
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => toggleSlideHidden(currentSlide.id)}
                >
                  {isCurrentHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                  {isCurrentHidden ? '이 슬라이드 다시 표시' : '이 슬라이드 숨기기'}
                </button>
              </div>
            )}
          </div>

          <div className="stage-canvas-wrap">
            {currentSlide && (
              <div
                className="stage-slide-frame"
                style={{ opacity: isCurrentHidden ? 0.56 : 1 }}
              >
                {isCurrentHidden && (
                  <div className="stage-hidden-banner">
                    <EyeOff size={14} /> 숨김 처리됨 · 발표·다운로드 제외
                  </div>
                )}
                <SlideView
                  slide={currentSlide}
                  theme={config.theme}
                  typography={config.typography}
                />
              </div>
            )}
          </div>

          <div className="stage-footer">
            <div style={{ fontSize: 12.5, color: 'var(--text-subtle)', whiteSpace: 'nowrap' }}>
              단축키: <strong>← / →</strong> 이동 · <strong>F5</strong> 발표
              <span className="stage-shortcut-extra">
                {' '}· 발표 중 <strong>B</strong> 끄기 / <strong>G</strong> 목차
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={selectedIndex <= 0}
                onClick={() => {
                  const prev = allSlides[selectedIndex - 1];
                  if (prev) setActiveSlideId(prev.id);
                }}
              >
                <ChevronLeft size={14} /> 이전
              </button>
              <select
                className="select stage-jump-select"
                aria-label="슬라이드 번호로 바로 이동"
                value={currentSlide?.id ?? ''}
                onChange={(e) => {
                  if (e.target.value) setActiveSlideId(e.target.value);
                }}
              >
                {allSlides.map((s, idx) => (
                  <option key={s.id} value={s.id}>
                    {idx + 1} / {allSlides.length} · {s.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm"
                disabled={selectedIndex >= allSlides.length - 1}
                onClick={() => {
                  const next = allSlides[selectedIndex + 1];
                  if (next) setActiveSlideId(next.id);
                }}
              >
                다음 <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </main>

        {/* Right Filmstrip */}
        <aside className="filmstrip">
          <div className="filmstrip-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>전체 슬라이드</span>
              <span className="badge badge-accent">
                {activeSlides.length}/{allSlides.length}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {config.customSlideOrder.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '4px 7px', fontSize: 11.5 }}
                  onClick={handleResetSlideOrder}
                  title="변경한 슬라이드 순서를 기본 미사 순서로 되돌리기"
                >
                  <RotateCcw size={11} /> 복원
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                onClick={openAddCustomSlideModal}
                title="임의 PPT 슬라이드 추가 창 열기"
              >
                <Plus size={12} /> 추가
              </button>
            </div>
          </div>

          <div className="filmstrip-controls">
            <div className="film-search-wrap">
              <Search size={14} className="film-search-icon" />
              <input
                type="text"
                className="input film-search-input"
                placeholder="번호 · 제목 · 유형 검색..."
                value={filmQuery}
                onChange={(e) => setFilmQuery(e.target.value)}
                aria-label="슬라이드 검색"
              />
              {filmQuery && (
                <button
                  type="button"
                  className="film-search-clear"
                  onClick={() => setFilmQuery('')}
                  aria-label="검색어 지우기"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="film-filter-chips" role="tablist" aria-label="미사 구역 필터">
              {FILM_SECTION_FILTERS.map((f) => {
                const count =
                  f.key === 'hidden'
                    ? config.hiddenSlideIds.length
                    : null;
                if (f.key === 'hidden' && count === 0 && filmSection !== 'hidden') return null;
                return (
                  <button
                    key={f.key}
                    type="button"
                    role="tab"
                    aria-selected={filmSection === f.key}
                    className={`film-chip ${filmSection === f.key ? 'active' : ''}`}
                    onClick={() => setFilmSection(f.key)}
                  >
                    {f.label}
                    {count !== null && count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="film-view-row">
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={hideBlanksInFilmstrip}
                  onChange={(e) => setHideBlanksInFilmstrip(e.target.checked)}
                />
                공백 숨기기
              </label>

              <div className="segmented" style={{ width: 'auto', padding: 2 }}>
                <button
                  type="button"
                  className={`segmented-btn ${filmViewMode === 'list' ? 'active' : ''}`}
                  style={{ padding: '4px 8px', fontSize: 11.5 }}
                  onClick={() => setFilmViewMode('list')}
                  title="목록 보기 (제목이 크게 보임)"
                >
                  <List size={12} /> 목록
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${filmViewMode === 'thumbs' ? 'active' : ''}`}
                  style={{ padding: '4px 8px', fontSize: 11.5 }}
                  onClick={() => setFilmViewMode('thumbs')}
                  title="썸네일 보기"
                >
                  <LayoutGrid size={12} /> 그림
                </button>
              </div>
            </div>
          </div>

          <div className="filmstrip-list">
            {groupedSections.length === 0 ? (
              <div style={{ padding: '24px 8px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-subtle)' }}>
                조건에 맞는 슬라이드가 없습니다.
              </div>
            ) : (
              groupedSections.map((group) => (
                <div key={group.sectionLabel} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div className="film-section-heading">
                    <span>{group.sectionLabel}</span>
                    <span>{group.items.length}장</span>
                  </div>
                  {group.items.map(({ slide, index }) => {
                    const hidden = config.hiddenSlideIds.includes(slide.id);
                    const active = index === selectedIndex;
                    const isBlank = slide.kind === 'blank';
                    const contentIdx = isBlank
                      ? -1
                      : contentSlides.findIndex((s) => s.id === slide.id);
                    const isDragOver = !isBlank && dragOverId === slide.id && draggingId !== slide.id;
                    const kindLabel = SLIDE_KIND_LABELS[slide.kind] ?? '';

                    const commonHandlers = {
                      role: 'button' as const,
                      tabIndex: 0,
                      draggable: !isBlank,
                      onDragStart: (e: React.DragEvent<HTMLDivElement>) => {
                        if (isBlank) return;
                        setDraggingId(slide.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', slide.id);
                      },
                      onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
                        if (isBlank || !draggingId || draggingId === slide.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverId !== slide.id) setDragOverId(slide.id);
                      },
                      onDragLeave: () => {
                        if (dragOverId === slide.id) setDragOverId(null);
                      },
                      onDrop: (e: React.DragEvent<HTMLDivElement>) => {
                        if (isBlank) return;
                        e.preventDefault();
                        const fromId = draggingId || e.dataTransfer.getData('text/plain');
                        if (fromId && fromId !== slide.id) {
                          reorderContentSlides(fromId, slide.id);
                        }
                        setDraggingId(null);
                        setDragOverId(null);
                      },
                      onDragEnd: () => {
                        setDraggingId(null);
                        setDragOverId(null);
                      },
                      onClick: () => setActiveSlideId(slide.id),
                      onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveSlideId(slide.id);
                        }
                      },
                    };

                    if (filmViewMode === 'list') {
                      return (
                        <div
                          key={slide.id}
                          ref={active ? activeFilmItemRef : undefined}
                          {...commonHandlers}
                          className={`film-list-item ${active ? 'active' : ''} ${hidden ? 'is-hidden' : ''} ${isDragOver ? 'drag-over' : ''}`}
                          title={`${index + 1}. ${slide.label} (${kindLabel})`}
                        >
                          <div className="film-meta-left" style={{ gap: 6 }}>
                            {!isBlank && (
                              <GripVertical
                                size={12}
                                className="film-grip"
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className="film-num"
                              style={active ? { background: 'var(--brand-olive)', color: '#fffdf9' } : undefined}
                            >
                              {index + 1}
                            </span>
                            <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span className="film-meta-label" style={{ fontWeight: active ? 800 : 600 }}>
                                {slide.label}
                              </span>
                              <div className="film-kind-row" style={{ justifyContent: 'flex-start' }}>
                                <span className={`film-kind-tag kind-${slide.kind}`}>{kindLabel}</span>
                                {slide.isCustom && (
                                  <span className="badge badge-ok" style={{ fontSize: 10, padding: '0px 5px' }}>
                                    추가
                                  </span>
                                )}
                                {hidden && <EyeOff size={11} style={{ color: 'var(--text-subtle)' }} />}
                              </div>
                            </div>
                          </div>

                          {!isBlank && (
                            <div className="film-reorder-btns">
                              <button
                                type="button"
                                className="film-mini-btn"
                                disabled={contentIdx <= 0}
                                title="한 칸 위로"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveContentSlideBy(slide.id, -1);
                                }}
                              >
                                <ArrowUp size={11} />
                              </button>
                              <button
                                type="button"
                                className="film-mini-btn"
                                disabled={
                                  contentIdx < 0 || contentIdx >= contentSlides.length - 1
                                }
                                title="한 칸 아래로"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveContentSlideBy(slide.id, 1);
                                }}
                              >
                                <ArrowDown size={11} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={slide.id}
                        ref={active ? activeFilmItemRef : undefined}
                        {...commonHandlers}
                        className={`film-item ${active ? 'active' : ''} ${hidden ? 'is-hidden' : ''} ${isDragOver ? 'drag-over' : ''}`}
                      >
                        <div className="film-thumb">
                          <SlideView
                            slide={slide}
                            theme={config.theme}
                            typography={config.typography}
                          />
                        </div>
                        <div className="film-meta">
                          <div className="film-meta-left">
                            {!isBlank && (
                              <GripVertical
                                size={12}
                                className="film-grip"
                                aria-hidden="true"
                              />
                            )}
                            <span className="film-num">{index + 1}</span>
                            <span className="film-meta-label" title={slide.label}>
                              {slide.label}
                            </span>
                          </div>
                        </div>
                        <div className="film-kind-row">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <span className={`film-kind-tag kind-${slide.kind}`}>{kindLabel}</span>
                            {slide.isCustom && (
                              <span
                                className="badge badge-ok"
                                style={{ fontSize: 10, padding: '0px 5px', flexShrink: 0 }}
                              >
                                추가
                              </span>
                            )}
                            {hidden && <EyeOff size={12} style={{ color: 'var(--text-subtle)' }} />}
                          </div>

                          {!isBlank && (
                            <div className="film-reorder-btns">
                              <button
                                type="button"
                                className="film-mini-btn"
                                disabled={contentIdx <= 0}
                                title="한 칸 위로"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveContentSlideBy(slide.id, -1);
                                }}
                              >
                                <ArrowUp size={11} />
                              </button>
                              <button
                                type="button"
                                className="film-mini-btn"
                                disabled={
                                  contentIdx < 0 || contentIdx >= contentSlides.length - 1
                                }
                                title="한 칸 아래로"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveContentSlideBy(slide.id, 1);
                                }}
                              >
                                <ArrowDown size={11} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Custom Slide Add / Edit Modal */}
      <CustomSlideModal
        open={customModalOpen}
        editingSlide={editingCustomSlide}
        defaultPlacement={(() => {
          if (!currentSlide) return 'end';
          if (currentSlide.kind !== 'blank') return `after:${currentSlide.id}`;
          for (let i = selectedIndex - 1; i >= 0; i--) {
            if (allSlides[i].kind !== 'blank') return `after:${allSlides[i].id}`;
          }
          return 'start';
        })()}
        allSlides={allSlides}
        customSlides={customSlides}
        theme={config.theme}
        typography={config.typography}
        onClose={() => {
          setCustomModalOpen(false);
          setEditingCustomSlide(null);
        }}
        onAddSlides={handleAddCustomSlides}
        onUpdateSlide={handleUpdateCustomSlide}
        onDeleteSlide={handleDeleteCustomSlide}
        onMoveSlide={handleMoveCustomSlide}
        onSelectForEdit={(item) => setEditingCustomSlide(item)}
      />

      {/* Fullscreen Presentation Modal */}
      {presenting && (
        <PresentationModal
          slides={activeSlides}
          initialIndex={startPresentationIndex}
          theme={config.theme}
          typography={config.typography}
          onClose={(lastIdx) => {
            setPresenting(false);
            const landed = activeSlides[lastIdx];
            if (landed) setActiveSlideId(landed.id);
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};

export default App;
