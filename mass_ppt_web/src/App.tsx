import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  Moon,
  Music,
  Play,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type {
  DailyMassBundle,
  HymnSlotKey,
  MassConfigState,
  NajunoCatalog,
  OrdinaryAssetKey,
  ParishArchive,
  SongEntry,
  StoredImageAsset,
} from './types/mass';
import {
  LITURGICAL_COLORS,
  pickInitialDate,
  resolveLiturgicalRules,
} from './lib/liturgyEngine';
import { pickDefaultSongsForDay } from './lib/hymnRecommender';
import { DEFAULT_NOTICE_CONFIG, PRAYER_PRESETS } from './lib/prayersData';
import { buildSlideDeck, DEFAULT_ORDINARY_PAGES } from './lib/slideDeckBuilder';
import { pdfExtractor } from './lib/pdfScoreExtractor';
import {
  deleteStoredAsset,
  loadAllStoredAssets,
  loadSavedPrefs,
  readImageFileAsAsset,
  savePrefs,
  saveStoredAsset,
  type ExtractedPptxImage,
} from './lib/assetStore';
import { exportDeckToPptx } from './lib/pptxExporter';
import { scoreVault } from './lib/scoreVault';
import { SlideView } from './components/SlideView';
import { PresentationModal } from './components/PresentationModal';
import { PasswordGate } from './components/PasswordGate';
import { LiturgyPanel } from './components/LiturgyPanel';
import { HymnsPanel } from './components/HymnsPanel';
import { AssetsPanel } from './components/AssetsPanel';
import { PrayersPanel } from './components/PrayersPanel';

type LeftTab = 'liturgy' | 'hymns' | 'assets' | 'prayers';

const DEFAULT_PREFS = {
  theme: 'light' as const,
  ordinaryComposer: '신상옥',
  signOfCrossSongNo: 362,
  pdfPageOffset: 0,
  autoCropScores: true,
  creed: 'apostles' as const,
  includeEndingNotice: true,
  enabledPrayersBefore: PRAYER_PRESETS.filter(
    (p) => p.category === 'before' && p.defaultEnabled,
  ).map((p) => p.id),
  enabledPrayersAfter: PRAYER_PRESETS.filter(
    (p) => p.category === 'after' && p.defaultEnabled,
  ).map((p) => p.id),
  notice: DEFAULT_NOTICE_CONFIG,
};

export const App: React.FC = () => {
  const [bundle, setBundle] = useState<DailyMassBundle | null>(null);
  const [catalog, setCatalog] = useState<NajunoCatalog | null>(null);
  const [archive, setArchive] = useState<ParishArchive | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<LeftTab>('liturgy');
  const [activeSlideId, setActiveSlideId] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [ordinaryAssets, setOrdinaryAssets] = useState<Record<string, StoredImageAsset>>({});
  const [customSongImages, setCustomSongImages] = useState<Record<string, string>>({});
  const [pdfPageCache, setPdfPageCache] = useState<Record<number, string>>({});
  const [vaultState, setVaultState] = useState<{
    checking: boolean;
    hasVault: boolean;
    unlocked: boolean;
    totalPages: number;
  }>({
    checking: true,
    hasVault: false,
    unlocked: false,
    totalPages: 0,
  });
  const [pdfInfo, setPdfInfo] = useState({
    loaded: false,
    fileName: null as string | null,
    numPages: 0,
  });

  const savedPrefs = useMemo(() => loadSavedPrefs(DEFAULT_PREFS), []);
  const [config, setConfig] = useState<MassConfigState>(() => ({
    date: '2026-12-06',
    includeGloria: false,
    autoGloria: true,
    isLentAcclamation: false,
    autoLentAcclamation: true,
    sequence: 'none',
    autoSequence: true,
    creed: savedPrefs.creed,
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
    enabledPrayersBefore: savedPrefs.enabledPrayersBefore,
    enabledPrayersAfter: savedPrefs.enabledPrayersAfter,
    includeEndingNotice: savedPrefs.includeEndingNotice,
    pdfPageOffset: savedPrefs.pdfPageOffset,
    autoCropScores: savedPrefs.autoCropScores,
    psalmOverride: null,
    acclamationOverride: null,
    notice: savedPrefs.notice,
    hiddenSlideIds: [],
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
      const manifest = await scoreVault.loadManifest();
      if (cancelled) return;
      if (!manifest) {
        setVaultState({
          checking: false,
          hasVault: false,
          unlocked: false,
          totalPages: 0,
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
      });
    }
    initVault();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load JSON datasets + IndexedDB assets once unlocked (or when no vault)
  useEffect(() => {
    if (vaultState.checking) return;
    if (vaultState.hasVault && !vaultState.unlocked) return;
    if (bundle && catalog) return;
    let cancelled = false;
    async function boot() {
      try {
        const [bundleRes, catalogRes, archiveRes, assets] = await Promise.all([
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
        ]);

        if (cancelled) return;
        setBundle(bundleRes);
        setCatalog(catalogRes);
        setArchive(archiveRes);
        setOrdinaryAssets(assets);

        const initialDate = pickInitialDate(bundleRes);
        const day = bundleRes.days[initialDate] ?? null;
        const rules = resolveLiturgicalRules(day);
        const initialSongs = pickDefaultSongsForDay(day, catalogRes.songs, archiveRes);

        setConfig((prev) => ({
          ...prev,
          date: initialDate,
          includeGloria: rules.includeGloria,
          autoGloria: true,
          isLentAcclamation: rules.isLentAcclamation,
          autoLentAcclamation: true,
          sequence: rules.sequence,
          autoSequence: true,
          selectedSongs: initialSongs,
        }));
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
  }, [vaultState.checking, vaultState.hasVault, vaultState.unlocked, bundle, catalog]);

  // Persist user preferences cleanly
  useEffect(() => {
    savePrefs({
      theme: config.theme,
      ordinaryComposer: config.ordinaryComposer,
      signOfCrossSongNo: config.signOfCrossSongNo,
      pdfPageOffset: config.pdfPageOffset,
      autoCropScores: config.autoCropScores,
      creed: config.creed,
      includeEndingNotice: config.includeEndingNotice,
      enabledPrayersBefore: config.enabledPrayersBefore,
      enabledPrayersAfter: config.enabledPrayersAfter,
      notice: config.notice,
    });
  }, [
    config.theme,
    config.ordinaryComposer,
    config.signOfCrossSongNo,
    config.pdfPageOffset,
    config.autoCropScores,
    config.creed,
    config.includeEndingNotice,
    config.enabledPrayersBefore,
    config.enabledPrayersAfter,
    config.notice,
  ]);

  const songMap = useMemo(() => {
    const m = new Map<number, SongEntry>();
    for (const s of catalog?.songs ?? []) {
      m.set(s.songNo, s);
    }
    return m;
  }, [catalog]);

  const currentDay = useMemo(
    () => (bundle ? bundle.days[config.date] ?? null : null),
    [bundle, config.date],
  );

  // Sync dynamic liturgical theme colors on root element
  const colorMeta = LITURGICAL_COLORS[currentDay?.color ?? 'violet'];
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--liturgical', colorMeta.hex);
    root.style.setProperty('--liturgical-soft', colorMeta.softBg);
    root.style.setProperty('--liturgical-border', colorMeta.border);
    root.style.setProperty('--liturgical-text', colorMeta.text);
  }, [colorMeta]);

  // Extract needed pages whenever local PDF is connected or selected songs/offset change
  const neededPdfPages = useMemo(() => {
    const pages = new Set<number>();
    const songNos = [
      config.selectedSongs.entrance,
      config.selectedSongs.offertory,
      config.selectedSongs.communion1,
      config.selectedSongs.communion2,
      config.selectedSongs.recessional,
      config.signOfCrossSongNo,
    ];
    for (const no of songNos) {
      if (!no) continue;
      const s = songMap.get(no);
      if (!s?.pdfPageStart) continue;
      const start = s.pdfPageStart + config.pdfPageOffset;
      const end = (s.pdfPageEnd ?? s.pdfPageStart) + config.pdfPageOffset;
      for (let p = start; p <= end; p++) {
        if (p >= 1) pages.add(p);
      }
    }
    // Include built-in Mass Ordinary pages (신상옥 미사곡)
    for (const [key, pageList] of Object.entries(DEFAULT_ORDINARY_PAGES)) {
      if (!pageList) continue;
      if (key === 'gloria' && !config.includeGloria) continue;
      if (ordinaryAssets[key]) continue;
      for (const rawPage of pageList) {
        const p = rawPage + config.pdfPageOffset;
        if (p >= 1) pages.add(p);
      }
    }
    return [...pages].sort((a, b) => a - b);
  }, [
    config.selectedSongs,
    config.signOfCrossSongNo,
    config.pdfPageOffset,
    config.includeGloria,
    ordinaryAssets,
    songMap,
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

  const handleUnlockVault = async (password: string, rememberDevice: boolean) => {
    const ok = await scoreVault.unlockWithPassword(password, rememberDevice);
    if (ok) {
      setPdfPageCache({});
      setVaultState((prev) => ({ ...prev, unlocked: true }));
      notify('인증 완료 · 암호화된 전곡 악보 보관함이 열렸습니다.');
    }
    return ok;
  };

  const handleLockVault = () => {
    scoreVault.lock();
    setPdfPageCache({});
    setVaultState((prev) => ({ ...prev, unlocked: false }));
  };

  const handleSelectPdfFile = async (file: File) => {
    try {
      const info = await pdfExtractor.loadFile(file);
      setPdfPageCache({});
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
    const day = bundle?.days[newDate] ?? null;
    const rules = resolveLiturgicalRules(day);
    const nextSongs = catalog
      ? pickDefaultSongsForDay(day, catalog.songs, archive)
      : config.selectedSongs;

    setConfig((prev) => ({
      ...prev,
      date: newDate,
      includeGloria: rules.includeGloria,
      autoGloria: true,
      isLentAcclamation: rules.isLentAcclamation,
      autoLentAcclamation: true,
      sequence: rules.sequence,
      autoSequence: true,
      selectedSongs: nextSongs,
      psalmOverride: null,
      acclamationOverride: null,
    }));
    if (day) {
      notify(`${day.liturgicalTitle} 전례 내용으로 자동 전환했습니다.`);
    }
  };

  const handleUpdateConfig = (patch: Partial<MassConfigState>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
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

  // Build full slide deck
  const { slides: allSlides, psalm, acclamation } = useMemo(
    () =>
      buildSlideDeck({
        day: currentDay,
        config,
        songMap,
        pdfPageCache,
        customSongImages,
        ordinaryAssets,
      }),
    [currentDay, config, songMap, pdfPageCache, customSongImages, ordinaryAssets],
  );

  const activeSlides = useMemo(
    () => allSlides.filter((s) => !config.hiddenSlideIds.includes(s.id)),
    [allSlides, config.hiddenSlideIds],
  );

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

  // Studio keyboard navigation
  useEffect(() => {
    if (presenting) return;
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [allSlides, presenting, selectedIndex]);

  const handleExportPptx = async () => {
    if (activeSlides.length === 0) return;
    setExporting(true);
    try {
      const fileName = await exportDeckToPptx(activeSlides, {
        day: currentDay,
        date: config.date,
        theme: config.theme,
        liturgicalHex: colorMeta.hex,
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

  // Group slides by section for filmstrip
  const groupedSections = useMemo(() => {
    const groups: Array<{ sectionLabel: string; items: Array<{ slide: (typeof allSlides)[0]; index: number }> }> = [];
    allSlides.forEach((slide, index) => {
      const last = groups[groups.length - 1];
      if (!last || last.sectionLabel !== slide.sectionLabel) {
        groups.push({ sectionLabel: slide.sectionLabel, items: [{ slide, index }] });
      } else {
        last.items.push({ slide, index });
      }
    });
    return groups;
  }, [allSlides]);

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
            className="btn btn-sm"
            onClick={() => setActiveTab('hymns')}
            title="악보 연결 상태"
          >
            {vaultState.unlocked && !pdfInfo.loaded ? (
              <>
                <ShieldCheck size={14} /> 내장 악보 ({vaultState.totalPages}p)
              </>
            ) : (
              <>
                <FileText size={14} /> {pdfInfo.loaded ? 'PDF 연결됨' : 'PDF 연결'}
              </>
            )}
          </button>

          {vaultState.hasVault && vaultState.unlocked && (
            <button
              className="btn btn-sm"
              onClick={handleLockVault}
              title="잠금 (공용 PC 사용 후 잠그기)"
            >
              <Lock size={13} /> 잠금
            </button>
          )}

          <button
            className="btn btn-sm"
            onClick={() =>
              handleUpdateConfig({
                theme: config.theme === 'light' ? 'dark' : 'light',
              })
            }
            title="슬라이드 테마 전환 (화이트/다크)"
          >
            {config.theme === 'light' ? <Sun size={14} /> : <Moon size={14} />}
            {config.theme === 'light' ? '밝은 테마' : '어두운 테마'}
          </button>

          <button
            className="btn btn-dark"
            onClick={() => setPresenting(true)}
            disabled={activeSlides.length === 0}
            title="브라우저 전체화면 발표 (F5)"
          >
            <Play size={14} /> 전체화면 발표
          </button>

          <button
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
          </nav>

          <div className="panel-body">
            {activeTab === 'liturgy' && (
              <LiturgyPanel
                bundle={bundle}
                day={currentDay}
                config={config}
                psalm={psalm}
                acclamation={acclamation}
                onChangeDate={handleChangeDate}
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
                vaultInfo={{
                  unlocked: vaultState.unlocked,
                  totalPages: vaultState.totalPages,
                }}
                pdfInfo={pdfInfo}
                customSongImages={customSongImages}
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
                onUpdateConfig={handleUpdateConfig}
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
              {isCurrentHidden && (
                <span className="badge badge-warn">숨김 처리됨 (발표·다운로드 제외)</span>
              )}
            </div>

            {currentSlide && (
              <button
                className="btn btn-sm"
                onClick={() => toggleSlideHidden(currentSlide.id)}
              >
                {isCurrentHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                {isCurrentHidden ? '이 슬라이드 다시 표시' : '이 슬라이드 숨기기'}
              </button>
            )}
          </div>

          <div className="stage-canvas-wrap">
            {currentSlide && (
              <div
                className="stage-slide-frame"
                style={{ opacity: isCurrentHidden ? 0.52 : 1 }}
              >
                <SlideView slide={currentSlide} theme={config.theme} />
              </div>
            )}
          </div>

          <div className="stage-footer">
            <div style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
              단축키: <strong>← / →</strong> 슬라이드 이동 · <strong>F5</strong> 전체화면 발표 · 발표 중 <strong>B</strong> 화면 끄기 / <strong>G</strong> 목차 이동
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                className="btn btn-sm"
                disabled={selectedIndex <= 0}
                onClick={() => {
                  const prev = allSlides[selectedIndex - 1];
                  if (prev) setActiveSlideId(prev.id);
                }}
              >
                <ChevronLeft size={14} /> 이전
              </button>
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  minWidth: 66,
                  textAlign: 'center',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {selectedIndex + 1} / {allSlides.length}
              </span>
              <button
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
            <span>전체 슬라이드</span>
            <span className="badge badge-accent">
              발표 {activeSlides.length} / {allSlides.length}장
            </span>
          </div>

          <div className="filmstrip-list">
            {groupedSections.map((group) => (
              <div key={group.sectionLabel} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="film-section-heading">
                  <span>{group.sectionLabel}</span>
                  <span>{group.items.length}</span>
                </div>
                {group.items.map(({ slide, index }) => {
                  const hidden = config.hiddenSlideIds.includes(slide.id);
                  const active = index === selectedIndex;
                  return (
                    <button
                      key={slide.id}
                      className={`film-item ${active ? 'active' : ''} ${hidden ? 'is-hidden' : ''}`}
                      onClick={() => setActiveSlideId(slide.id)}
                    >
                      <div className="film-thumb">
                        <SlideView slide={slide} theme={config.theme} />
                      </div>
                      <div className="film-meta">
                        <span className="film-meta-label">
                          {index + 1}. {slide.label}
                        </span>
                        {hidden && <EyeOff size={11} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* Fullscreen Presentation Modal */}
      {presenting && (
        <PresentationModal
          slides={activeSlides}
          initialIndex={startPresentationIndex}
          theme={config.theme}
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
