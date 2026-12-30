import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ImagePlus,
  ListMusic,
  RotateCcw,
  Save,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  DailyMassDay,
  HymnSlotKey,
  MassConfigState,
  ParishArchive,
  SavedMassDatePlan,
  SongEntry,
} from '../types/mass';
import {
  collectRecentSongsFromPlans,
  pickDefaultSongsForDay,
  recommendAllSlotsForDay,
  validateSongForSlot,
} from '../lib/hymnRecommender';
import type { SplitScoreCacheEntry } from '../lib/slideDeckBuilder';
import { HymnPickerModal } from './HymnPickerModal';

interface HymnsPanelProps {
  day: DailyMassDay | null;
  songs: SongEntry[];
  songMap: Map<number, SongEntry>;
  archive: ParishArchive | null;
  config: MassConfigState;
  savedPlans?: Record<string, SavedMassDatePlan>;
  vaultInfo: { unlocked: boolean; totalPages: number };
  pdfInfo: { loaded: boolean; fileName: string | null; numPages: number };
  customSongImages: Record<string, string>;
  splitScoreCache: Record<string, SplitScoreCacheEntry>;
  savedAt: number | null;
  hasUnsavedChanges: boolean;
  onSaveCurrentPlan: () => void;
  onResetSavedPlan: () => void;
  onSelectPdfFile: (file: File) => void;
  onUpdateConfig: (patch: Partial<MassConfigState>) => void;
  onUploadCustomSongImage: (slotKey: HymnSlotKey, file: File) => void;
  onClearCustomSongImage: (slotKey: HymnSlotKey) => void;
}

const SLOTS: Array<{ key: HymnSlotKey; label: string; optional?: boolean }> = [
  { key: 'entrance', label: '입당성가' },
  { key: 'offertory', label: '봉헌성가' },
  { key: 'communion1', label: '성체성가 1' },
  { key: 'communion2', label: '성체성가 2', optional: true },
  { key: 'recessional', label: '파견성가' },
];

const SPLIT_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 3, label: '3줄 (추천)' },
  { value: 2, label: '2줄' },
  { value: 4, label: '4줄' },
  { value: 0, label: '전체' },
];

export const HymnsPanel: React.FC<HymnsPanelProps> = ({
  day,
  songs,
  songMap,
  archive,
  config,
  savedPlans,
  vaultInfo,
  pdfInfo,
  customSongImages,
  splitScoreCache,
  savedAt,
  hasUnsavedChanges,
  onSaveCurrentPlan,
  onResetSavedPlan,
  onSelectPdfFile,
  onUpdateConfig,
  onUploadCustomSongImage,
  onClearCustomSongImage,
}) => {
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pickerState, setPickerState] = useState<{
    open: boolean;
    slot: HymnSlotKey;
    continuous: boolean;
  }>({ open: false, slot: 'entrance', continuous: false });
  const [pdfAdvancedOpen, setPdfAdvancedOpen] = useState(
    !vaultInfo.unlocked && !pdfInfo.loaded,
  );

  const recentOpts = useMemo(
    () =>
      day ? collectRecentSongsFromPlans(savedPlans ?? {}, day.date) : undefined,
    [day, savedPlans],
  );

  const recommendationsBySlot = useMemo(() => {
    return recommendAllSlotsForDay(day, songs, archive, {
      ...recentOpts,
      limitPerSlot: 4,
    });
  }, [archive, day, recentOpts, songs]);

  const handleSetSong = (slotKey: HymnSlotKey, songNo: number | null) => {
    onUpdateConfig({
      selectedSongs: {
        ...config.selectedSongs,
        [slotKey]: songNo,
      },
    });
  };

  const handleAutoRecommendAll = () => {
    const next = pickDefaultSongsForDay(day, songs, archive, recentOpts);
    onUpdateConfig({ selectedSongs: next });
  };

  const openPickerFor = (slot: HymnSlotKey, continuous = false) => {
    setPickerState({ open: true, slot, continuous });
  };

  return (
    <>
      {/* 1. 성가 4~5곡 추천 + 쉬운 선택 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={15} /> 주일 미사 성가 선곡
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <button type="button" className="btn btn-sm" onClick={handleAutoRecommendAll}>
              <Wand2 size={13} /> 추천곡
            </button>
            <button
              type="button"
              className={`btn btn-sm ${hasUnsavedChanges || !savedAt ? 'btn-primary' : ''}`}
              onClick={onSaveCurrentPlan}
              title="이 날짜의 성가 선곡과 설정을 브라우저에 저장"
            >
              <Save size={13} /> {savedAt && !hasUnsavedChanges ? '저장됨' : '저장'}
            </button>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-dark"
          style={{ width: '100%' }}
          onClick={() => openPickerFor('entrance', true)}
        >
          <ListMusic size={15} /> 성가 한눈에 비교하고 순서대로 고르기
        </button>

        {savedAt ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 10px',
              borderRadius: 9,
              background: hasUnsavedChanges ? '#fef9ec' : '#e6f3eb',
              border: `1px solid ${hasUnsavedChanges ? '#e6c687' : '#b9d9c3'}`,
              fontSize: 12,
              fontWeight: 600,
              color: hasUnsavedChanges ? '#794f0f' : '#214e34',
            }}
          >
            <span>
              {hasUnsavedChanges
                ? '변경 사항이 있습니다. [저장]을 눌러 확정하세요.'
                : `✓ ${config.date} 선곡이 저장되었습니다`}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              style={{ padding: '3px 8px', fontSize: 11.5 }}
              onClick={onResetSavedPlan}
              title="저장된 선곡을 삭제하고 자동 추천곡으로 되돌림"
            >
              <RotateCcw size={11} /> 초기화
            </button>
          </div>
        ) : (
          <div
            style={{
              fontSize: 12,
              color: 'var(--text-subtle)',
              background: 'var(--surface-soft)',
              padding: '8px 10px',
              borderRadius: 9,
              lineHeight: 1.42,
            }}
          >
            곡을 고른 뒤 <strong>[저장]</strong>을 누르면 나갔다 들어와도 이 날짜 선곡이 유지됩니다.
          </div>
        )}

        {SLOTS.map(({ key, label, optional }) => {
          const selectedNo = config.selectedSongs[key];
          const selectedSong = selectedNo ? songMap.get(selectedNo) : undefined;
          const selectedWarnings = selectedSong
            ? validateSongForSlot(selectedSong, day, key, recentOpts)
            : [];
          const hasCustomImg = Boolean(customSongImages[key]);
          const recs = recommendationsBySlot[key];

          let splitSlideCount = 0;
          if (config.scoreLinesPerSlide > 0) {
            if (hasCustomImg) {
              splitSlideCount = splitScoreCache[`custom:${key}`]?.chunks.length ?? 0;
            } else if (selectedSong?.pdfPageStart) {
              const start = selectedSong.pdfPageStart + config.pdfPageOffset;
              const end = (selectedSong.pdfPageEnd ?? selectedSong.pdfPageStart) + config.pdfPageOffset;
              for (let p = start; p <= end; p++) {
                splitSlideCount += splitScoreCache[`p:${p}`]?.chunks.length ?? 0;
              }
            }
          }

          return (
            <div key={key} className="hymn-slot-card">
              <div className="hymn-slot-header">
                <button
                  type="button"
                  className="hymn-slot-pick-trigger"
                  onClick={() => openPickerFor(key, false)}
                  title={`${label} 검색·변경 창 열기`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge badge-accent">{label}</span>
                    {selectedSong && (
                      <span style={{ fontSize: 11.5, color: 'var(--text-subtle)', fontWeight: 600 }}>
                        {selectedSong.pdfPageStart
                          ? `PDF ${selectedSong.pdfPageStart + config.pdfPageOffset}${
                              selectedSong.pdfPageEnd &&
                              selectedSong.pdfPageEnd > selectedSong.pdfPageStart
                                ? `~${selectedSong.pdfPageEnd + config.pdfPageOffset}`
                                : ''
                            }쪽`
                          : '쪽 정보 없음'}
                      </span>
                    )}
                    {splitSlideCount > 1 && (
                      <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                        {splitSlideCount}장
                      </span>
                    )}
                    {selectedWarnings.map((w) => (
                      <span
                        key={w.code}
                        className="badge badge-warn"
                        style={{ fontSize: 10.5, padding: '1px 6px' }}
                        title={w.message}
                      >
                        {w.message}
                      </span>
                    ))}
                  </div>

                  {selectedSong ? (
                    <div className="hymn-selected-title">
                      <span className="hymn-selected-num">{selectedSong.songNo}</span>
                      {selectedSong.title}
                    </div>
                  ) : (
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-subtle)' }}>
                      {optional ? '선택 안 함 (필요 시 클릭)' : '클릭해서 곡을 선택하세요'}
                    </div>
                  )}
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => openPickerFor(key, false)}
                    title="번호·제목·주제로 넓게 검색"
                  >
                    <Search size={13} /> 변경
                  </button>

                  <label
                    className="btn btn-sm"
                    style={{ cursor: 'pointer', padding: '6px 8px' }}
                    title="개별 악보 이미지 직접 넣기"
                  >
                    <ImagePlus size={14} />
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onUploadCustomSongImage(key, f);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {(selectedNo || hasCustomImg) && optional && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '6px 8px' }}
                      onClick={() => {
                        handleSetSong(key, null);
                        onClearCustomSongImage(key);
                      }}
                      title="이 자리 비우기"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {hasCustomImg && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{ color: '#9f1239', padding: '2px 7px', fontSize: 12 }}
                    onClick={() => onClearCustomSongImage(key)}
                  >
                    직접 올린 악보 이미지 제거
                  </button>
                </div>
              )}

              {/* Quick Recommendations with visible reason */}
              <div className="hymn-rec-grid">
                {recs.map((r) => {
                  const active = selectedNo === r.song.songNo;
                  const reasonLabel =
                    r.reasons[0] ||
                    (r.song.themes?.[0] ? `주제: ${r.song.themes[0]}` : '전례 추천곡');
                  return (
                    <button
                      key={r.song.songNo}
                      type="button"
                      className={`hymn-rec-card ${active ? 'active' : ''}`}
                      title={`${r.song.songNo}. ${r.song.title} — ${r.reasons.join(' · ') || r.song.semanticSummary || ''}`}
                      onClick={() => handleSetSong(key, r.song.songNo)}
                    >
                      <div className="hymn-rec-card-top">
                        <span className="hymn-rec-no">{r.song.songNo}</span>
                        <span className="hymn-rec-title">{r.song.title}</span>
                      </div>
                      <span className="hymn-rec-reason">{reasonLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. 악보 자동 분할 + 암호화 악보/PDF 연결 설정 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Scissors size={15} /> 악보 자동 분할
          </span>
          <span className="badge badge-accent">
            {config.scoreLinesPerSlide > 0
              ? `${config.scoreLinesPerSlide}줄씩 분할`
              : '쪽 전체'}
          </span>
        </div>

        <div className="segmented" role="radiogroup" aria-label="입·봉·성·파 악보 자동 분할">
          {SPLIT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={config.scoreLinesPerSlide === opt.value}
              className={`segmented-btn ${config.scoreLinesPerSlide === opt.value ? 'active' : ''}`}
              onClick={() => onUpdateConfig({ scoreLinesPerSlide: opt.value })}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
          입당·봉헌·성체·파견 성가만 오선지 기준으로 자동 분할합니다. 미사곡은 원본 그대로 표시됩니다.
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <button
            type="button"
            className="section-collapse-btn"
            style={{ fontSize: 13 }}
            onClick={() => setPdfAdvancedOpen((v) => !v)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FileText size={14} />
              악보 PDF · 쪽 보정
              {pdfInfo.loaded ? (
                <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                  <CheckCircle2 size={10} /> 로컬 {pdfInfo.numPages}p
                </span>
              ) : vaultInfo.unlocked ? (
                <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                  <CheckCircle2 size={10} /> 내장 {vaultInfo.totalPages}p
                </span>
              ) : (
                <span className="badge badge-warn" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                  미연결
                </span>
              )}
            </span>
            {pdfAdvancedOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {pdfAdvancedOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onSelectPdfFile(file);
                  e.target.value = '';
                }}
              />

              <div
                className="dropzone"
                onClick={() => pdfInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file && file.type === 'application/pdf') {
                    onSelectPdfFile(file);
                  }
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                  {pdfInfo.loaded
                    ? pdfInfo.fileName
                    : vaultInfo.unlocked
                      ? `암호화 전곡 악보(${vaultInfo.totalPages}쪽) 기본 탑재 완료`
                      : '로컬 PDF 선택 또는 드래그&드롭'}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
                  {vaultInfo.unlocked
                    ? '다른 PDF 파일로 덮어쓰려면 여기를 클릭하세요.'
                    : '브라우저 내에서만 악보 페이지를 안전하게 추출합니다.'}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: 12.5,
                }}
              >
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <span className="switch-control">
                    <input
                      type="checkbox"
                      className="switch-input"
                      checked={config.autoCropScores}
                      onChange={(e) => onUpdateConfig({ autoCropScores: e.target.checked })}
                    />
                    <span className="switch-track" />
                  </span>
                  스캔 여백 자동 자르기
                </label>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>쪽 보정</span>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: 28, height: 28 }}
                    onClick={() =>
                      onUpdateConfig({ pdfPageOffset: config.pdfPageOffset - 1 })
                    }
                    aria-label="쪽 보정 감소"
                  >
                    -
                  </button>
                  <span
                    style={{
                      minWidth: 26,
                      textAlign: 'center',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {config.pdfPageOffset > 0
                      ? `+${config.pdfPageOffset}`
                      : config.pdfPageOffset}
                  </span>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: 28, height: 28 }}
                    onClick={() =>
                      onUpdateConfig({ pdfPageOffset: config.pdfPageOffset + 1 })
                    }
                    aria-label="쪽 보정 증가"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <HymnPickerModal
        open={pickerState.open}
        initialSlot={pickerState.slot}
        autoAdvanceDefault={pickerState.continuous}
        day={day}
        songs={songs}
        songMap={songMap}
        archive={archive}
        selectedSongs={config.selectedSongs}
        pdfPageOffset={config.pdfPageOffset}
        recentOpts={recentOpts}
        onClose={() => setPickerState((prev) => ({ ...prev, open: false }))}
        onSelectSong={handleSetSong}
      />
    </>
  );
};
