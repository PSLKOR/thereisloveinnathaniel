import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  ImagePlus,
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
  SongEntry,
} from '../types/mass';
import {
  pickDefaultSongsForDay,
  recommendHymnsForSlot,
} from '../lib/hymnRecommender';
import type { SplitScoreCacheEntry } from '../lib/slideDeckBuilder';

interface HymnsPanelProps {
  day: DailyMassDay | null;
  songs: SongEntry[];
  songMap: Map<number, SongEntry>;
  archive: ParishArchive | null;
  config: MassConfigState;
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
  { value: 3, label: '3줄씩 (추천)' },
  { value: 2, label: '2줄씩' },
  { value: 4, label: '4줄씩' },
  { value: 0, label: '분할 안 함' },
];

export const HymnsPanel: React.FC<HymnsPanelProps> = ({
  day,
  songs,
  songMap,
  archive,
  config,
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
  const [searchSlot, setSearchSlot] = useState<HymnSlotKey | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const recommendationsBySlot = useMemo(() => {
    const out: Record<HymnSlotKey, ReturnType<typeof recommendHymnsForSlot>> = {
      entrance: recommendHymnsForSlot(day, songs, archive, 'entrance', 4),
      offertory: recommendHymnsForSlot(day, songs, archive, 'offertory', 4),
      communion1: recommendHymnsForSlot(day, songs, archive, 'communion1', 4),
      communion2: recommendHymnsForSlot(day, songs, archive, 'communion2', 4),
      recessional: recommendHymnsForSlot(day, songs, archive, 'recessional', 4),
    };
    return out;
  }, [archive, day, songs]);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return songs.slice(0, 25);
    return songs
      .filter(
        (s) =>
          String(s.songNo).includes(q) ||
          s.title.toLowerCase().includes(q) ||
          (s.themes ?? []).some((t) => t.toLowerCase().includes(q)),
      )
      .slice(0, 30);
  }, [searchQuery, songs]);

  const handleSetSong = (slotKey: HymnSlotKey, songNo: number | null) => {
    onUpdateConfig({
      selectedSongs: {
        ...config.selectedSongs,
        [slotKey]: songNo,
      },
    });
    setSearchSlot(null);
    setSearchQuery('');
  };

  const handleAutoRecommendAll = () => {
    const next = pickDefaultSongsForDay(day, songs, archive);
    onUpdateConfig({ selectedSongs: next });
  };

  return (
    <>
      {/* 1. 기본 탑재 암호화 악보 & 로컬 PDF 연동 카드 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FileText size={14} /> 『나는 주님께 노래하리라』 악보
          </span>
          {pdfInfo.loaded ? (
            <span className="badge badge-ok">
              <CheckCircle2 size={11} /> 로컬 PDF {pdfInfo.numPages}p
            </span>
          ) : vaultInfo.unlocked ? (
            <span className="badge badge-ok">
              <CheckCircle2 size={11} /> 내장 {vaultInfo.totalPages}p 자동 연결
            </span>
          ) : (
            <span className="badge badge-warn">미연결</span>
          )}
        </div>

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
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>
            {pdfInfo.loaded
              ? pdfInfo.fileName
              : vaultInfo.unlocked
                ? `암호화 전곡 악보(${vaultInfo.totalPages}쪽) 기본 탑재 완료`
                : '로컬 PDF 선택 또는 드래그&드롭'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
            {vaultInfo.unlocked
              ? '별도 PDF 없이 선곡한 곡이 즉시 복호화됩니다. 다른 PDF로 덮어쓰려면 클릭하세요.'
              : '파일은 서버로 업로드되지 않고 브라우저 내에서만 악보 페이지를 추출합니다.'}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            fontSize: 12,
          }}
        >
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              checked={config.autoCropScores}
              onChange={(e) => onUpdateConfig({ autoCropScores: e.target.checked })}
            />
            스캔 여백 자동 자르기
          </label>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>쪽 보정:</span>
            <button
              className="btn btn-sm"
              onClick={() =>
                onUpdateConfig({ pdfPageOffset: config.pdfPageOffset - 1 })
              }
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
              className="btn btn-sm"
              onClick={() =>
                onUpdateConfig({ pdfPageOffset: config.pdfPageOffset + 1 })
              }
            >
              +
            </button>
          </div>
        </div>

        {/* 입·봉·성·파 악보 3줄씩 자동 분할 옵션 */}
        <div
          style={{
            borderTop: '1px solid var(--border)',
            paddingTop: 10,
            marginTop: 2,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Scissors size={13} /> 입·봉·성·파 악보 자동 분할
            </span>
            <span className="badge badge-accent">
              {config.scoreLinesPerSlide > 0
                ? `${config.scoreLinesPerSlide}줄씩 분할`
                : '쪽 전체'}
            </span>
          </div>

          <div className="chip-row">
            {SPLIT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                className={`chip ${config.scoreLinesPerSlide === opt.value ? 'active' : ''}`}
                onClick={() => onUpdateConfig({ scoreLinesPerSlide: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
            입당·봉헌·성체·파견 성가만 오선지 기준으로 자동 분할합니다. 미사곡(통상문)은 [미사곡·성화] 탭에서 업로드한 원본 그대로 표시됩니다.
          </div>
        </div>
      </div>

      {/* 2. 성가 4곡 자동 추천 + 수동 선곡 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} /> 주일 미사 성가 선곡
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <button className="btn btn-sm" onClick={handleAutoRecommendAll}>
              <Wand2 size={12} /> 추천곡
            </button>
            <button
              className={`btn btn-sm ${hasUnsavedChanges || !savedAt ? 'btn-primary' : ''}`}
              onClick={onSaveCurrentPlan}
              title="이 날짜의 성가 선곡과 설정을 브라우저에 저장"
            >
              <Save size={12} /> {savedAt && !hasUnsavedChanges ? '저장됨' : '저장'}
            </button>
          </div>
        </div>

        {savedAt ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              padding: '6px 9px',
              borderRadius: 8,
              background: hasUnsavedChanges ? '#fef9ec' : '#edf7f0',
              border: `1px solid ${hasUnsavedChanges ? '#ecd59a' : '#c4e3ce'}`,
              fontSize: 11,
              color: hasUnsavedChanges ? '#8a5a0e' : '#225937',
            }}
          >
            <span>
              {hasUnsavedChanges
                ? '변경 사항이 있습니다. [저장] 버튼을 누르면 유지됩니다.'
                : `✓ ${config.date} 선곡이 저장됨 (나갔다 들어와도 유지)`}
            </span>
            <button
              className="btn btn-sm"
              style={{ padding: '2px 7px', fontSize: 10.5 }}
              onClick={onResetSavedPlan}
              title="저장된 선곡을 삭제하고 자동 추천곡으로 되돌림"
            >
              <RotateCcw size={11} /> 초기화
            </button>
          </div>
        ) : (
          <div
            style={{
              fontSize: 11,
              color: 'var(--text-subtle)',
              background: 'var(--surface-soft)',
              padding: '6px 9px',
              borderRadius: 8,
            }}
          >
            성가를 고른 뒤 <strong>[저장]</strong> 버튼을 누르면 나갔다 들어와도 이 날짜의 선곡이 그대로 유지됩니다.
          </div>
        )}

        {SLOTS.map(({ key, label, optional }) => {
          const selectedNo = config.selectedSongs[key];
          const selectedSong = selectedNo ? songMap.get(selectedNo) : undefined;
          const hasCustomImg = Boolean(customSongImages[key]);
          const recs = recommendationsBySlot[key];
          const isSearching = searchSlot === key;

          // Compute split slide count for this 입·봉·성·파 slot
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
            <div
              key={key}
              style={{
                background: '#fff',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="badge badge-accent">{label}</span>
                  {selectedSong ? (
                    <strong style={{ fontSize: 13 }}>
                      {selectedSong.songNo}. {selectedSong.title}
                    </strong>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                      {optional ? '선택 안 함' : '곡을 선택하세요'}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      setSearchSlot(isSearching ? null : key);
                      setSearchQuery('');
                    }}
                    title="번호/제목으로 검색"
                  >
                    <Search size={12} />
                  </button>

                  <label
                    className="btn btn-sm"
                    style={{ cursor: 'pointer' }}
                    title="개별 악보 이미지 직접 넣기"
                  >
                    <ImagePlus size={12} />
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
                      className="btn btn-sm"
                      onClick={() => {
                        handleSetSong(key, null);
                        onClearCustomSongImage(key);
                      }}
                      title="비우기"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>

              {selectedSong && (
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--text-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>
                      PDF{' '}
                      {selectedSong.pdfPageStart
                        ? `${selectedSong.pdfPageStart + config.pdfPageOffset}${
                            selectedSong.pdfPageEnd &&
                            selectedSong.pdfPageEnd > selectedSong.pdfPageStart
                              ? `~${selectedSong.pdfPageEnd + config.pdfPageOffset}`
                              : ''
                          }쪽`
                        : '쪽 정보 없음'}
                    </span>
                    {splitSlideCount > 1 && (
                      <span
                        className="badge badge-ok"
                        style={{ fontSize: 10, padding: '1px 6px' }}
                      >
                        {config.scoreLinesPerSlide}줄 분할 · {splitSlideCount}장
                      </span>
                    )}
                  </span>
                  {hasCustomImg && (
                    <button
                      className="btn btn-sm btn-ghost"
                      style={{ color: '#be123c', padding: '1px 6px' }}
                      onClick={() => onClearCustomSongImage(key)}
                    >
                      직접 올린 이미지 제거
                    </button>
                  )}
                </div>
              )}

              {/* Search dropdown */}
              {isSearching && (
                <div
                  style={{
                    border: '1px solid var(--liturgical-border)',
                    borderRadius: 8,
                    padding: 8,
                    background: 'var(--surface-soft)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <input
                    className="input"
                    autoFocus
                    placeholder="번호 또는 제목 검색 (예: 266, 기다립니다)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <div
                    style={{
                      maxHeight: 165,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                    }}
                  >
                    {filteredSongs.map((s) => (
                      <button
                        key={s.songNo}
                        onClick={() => handleSetSong(key, s.songNo)}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '5px 8px',
                          borderRadius: 6,
                          border: 'none',
                          background:
                            s.songNo === selectedNo ? 'var(--liturgical-soft)' : '#fff',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: 12,
                        }}
                      >
                        <span>
                          <strong>{s.songNo}</strong> {s.title}
                        </span>
                        <span style={{ fontSize: 10.5, color: 'var(--text-subtle)' }}>
                          {s.pdfPageStart ? `p.${s.pdfPageStart}` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick AI / Liturgical recommendations */}
              <div className="chip-row">
                {recs.map((r) => (
                  <button
                    key={r.song.songNo}
                    className={`chip ${selectedNo === r.song.songNo ? 'active' : ''}`}
                    title={r.reasons.join(' · ') || r.song.semanticSummary}
                    onClick={() => handleSetSong(key, r.song.songNo)}
                  >
                    {r.song.songNo} {r.song.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}

        {/* 성호송 선택 */}
        <div
          style={{
            background: '#fff',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>성호송 번호</div>
            <div style={{ fontSize: 11, color: 'var(--text-subtle)' }}>
              기본: 362 삼위일체 (p.424)
            </div>
          </div>
          <input
            type="number"
            className="input"
            style={{ width: 92 }}
            value={config.signOfCrossSongNo ?? ''}
            onChange={(e) =>
              onUpdateConfig({
                signOfCrossSongNo: e.target.value ? Number(e.target.value) : null,
              })
            }
          />
        </div>
      </div>
    </>
  );
};
