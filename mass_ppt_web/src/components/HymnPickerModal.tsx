import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DailyMassDay,
  HymnSlotKey,
  LiturgicalSeason,
  ParishArchive,
  SongEntry,
} from '../types/mass';
import {
  isValidNajunoArchiveItem,
  recommendHymnsForSlot,
  type RecommendOptions,
  validateSongForSlot,
} from '../lib/hymnRecommender';
import { SEASON_LABELS } from '../lib/liturgyEngine';

interface HymnPickerModalProps {
  open: boolean;
  initialSlot: HymnSlotKey;
  autoAdvanceDefault: boolean;
  day: DailyMassDay | null;
  songs: SongEntry[];
  songMap: Map<number, SongEntry>;
  archive: ParishArchive | null;
  selectedSongs: Record<HymnSlotKey, number | null>;
  pdfPageOffset: number;
  recentOpts?: RecommendOptions;
  onClose: () => void;
  onSelectSong: (slotKey: HymnSlotKey, songNo: number | null) => void;
}

const SLOTS: Array<{ key: HymnSlotKey; label: string; short: string; optional?: boolean }> = [
  { key: 'entrance', label: '입당성가', short: '입당' },
  { key: 'offertory', label: '봉헌성가', short: '봉헌' },
  { key: 'communion1', label: '성체성가 1', short: '성체 1' },
  { key: 'communion2', label: '성체성가 2', short: '성체 2', optional: true },
  { key: 'recessional', label: '파견성가', short: '파견' },
];

type FilterMode =
  | 'recommended'
  | 'all'
  | 'parish'
  | 'marian'
  | `season:${LiturgicalSeason}`;

type SortMode = 'recommended' | 'number' | 'title';

function toCoreSlot(slot: HymnSlotKey): 'entrance' | 'offertory' | 'communion' | 'recessional' {
  if (slot === 'communion1' || slot === 'communion2') return 'communion';
  return slot;
}

export const HymnPickerModal: React.FC<HymnPickerModalProps> = ({
  open,
  initialSlot,
  autoAdvanceDefault,
  day,
  songs,
  songMap,
  archive,
  selectedSongs,
  pdfPageOffset,
  recentOpts,
  onClose,
  onSelectSong,
}) => {
  const [slot, setSlot] = useState<HymnSlotKey>(initialSlot);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('recommended');
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  const [continuousMode, setContinuousMode] = useState(autoAdvanceDefault);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setSlot(initialSlot);
    setQuery('');
    setFilterMode('recommended');
    setSortMode('recommended');
    setContinuousMode(autoAdvanceDefault);
    window.setTimeout(() => searchInputRef.current?.focus(), 40);
  }, [open, initialSlot, autoAdvanceDefault]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parishCounts = useMemo(() => {
    const counts = new Map<number, number>();
    const core = toCoreSlot(slot);
    if (!archive) return counts;
    for (const rec of archive.records) {
      for (const item of rec.slots[core] ?? []) {
        if (!isValidNajunoArchiveItem(item)) continue;
        counts.set(item.songNo, (counts.get(item.songNo) ?? 0) + 1);
      }
    }
    return counts;
  }, [archive, slot]);

  // Score all songs for this slot once per day/slot so we can show reasons even during search/sort
  const scoreMap = useMemo(() => {
    const recs = recommendHymnsForSlot(day, songs, archive, slot, songs.length, recentOpts);
    const map = new Map<number, { score: number; reasons: string[] }>();
    for (const r of recs) {
      map.set(r.song.songNo, { score: r.score, reasons: r.reasons });
    }
    return map;
  }, [archive, day, recentOpts, slot, songs]);

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isLent = day?.season === 'lent';

    let list = songs.filter((s) => {
      if (filterMode === 'recommended') {
        // Show recommended candidates (skip hard-excluded songs in recommend view unless searching)
        if (!q && !scoreMap.has(s.songNo)) return false;
      } else if (filterMode === 'parish') {
        if ((parishCounts.get(s.songNo) ?? 0) === 0) return false;
      } else if (filterMode === 'marian') {
        if (!s.isMarian) return false;
      } else if (filterMode.startsWith('season:')) {
        const target = filterMode.slice('season:'.length) as LiturgicalSeason;
        if (!s.seasons.includes(target)) return false;
      }

      if (!q) return true;
      return (
        String(s.songNo).includes(q) ||
        s.title.toLowerCase().includes(q) ||
        (s.themes ?? []).some((t) => t.toLowerCase().includes(q)) ||
        (s.scriptureRefs ?? []).some((ref) =>
          `${ref.book} ${ref.chapter ?? ''}`.toLowerCase().includes(q),
        ) ||
        (s.semanticSummary ?? '').toLowerCase().includes(q)
      );
    });

    // If user typed a query and got 0 in filtered recommended mode, broaden automatically only via explicit sort/all chip
    list = list.slice().sort((a, b) => {
      if (q) {
        const aExactNo = String(a.songNo) === q ? 1 : 0;
        const bExactNo = String(b.songNo) === q ? 1 : 0;
        if (aExactNo !== bExactNo) return bExactNo - aExactNo;

        const aTitleStart = a.title.toLowerCase().startsWith(q) ? 1 : 0;
        const bTitleStart = b.title.toLowerCase().startsWith(q) ? 1 : 0;
        if (aTitleStart !== bTitleStart) return bTitleStart - aTitleStart;
      }

      if (sortMode === 'number') return a.songNo - b.songNo;
      if (sortMode === 'title') return a.title.localeCompare(b.title, 'ko');

      const sa = scoreMap.get(a.songNo)?.score ?? -999;
      const sb = scoreMap.get(b.songNo)?.score ?? -999;
      if (sa !== sb) return sb - sa;
      return a.songNo - b.songNo;
    });

    // When recommended tab with no query, cap to top 60 for snappy rendering
    if (filterMode === 'recommended' && !q) {
      list = list.slice(0, 60);
    } else if (list.length > 180) {
      list = list.slice(0, 180);
    }

    // Tag lent warning if user manually browses 'all' and sees Alleluia songs during Lent
    return { items: list, isLent };
  }, [day?.season, filterMode, parishCounts, query, scoreMap, songs, sortMode]);

  if (!open) return null;

  const activeSlotMeta = SLOTS.find((s) => s.key === slot)!;
  const currentSelectedNo = selectedSongs[slot];

  const handlePick = (songNo: number) => {
    onSelectSong(slot, songNo);
    if (continuousMode) {
      const idx = SLOTS.findIndex((s) => s.key === slot);
      // Advance skipping optional communion2 unless already on communion2
      let nextSlot: HymnSlotKey | null = null;
      if (slot === 'communion1') nextSlot = 'recessional';
      else if (idx >= 0 && idx < SLOTS.length - 1) nextSlot = SLOTS[idx + 1].key;

      if (nextSlot) {
        setSlot(nextSlot);
        setQuery('');
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
        return;
      }
    }
    onClose();
  };

  return (
    <div
      className="hymn-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="hymn-modal-window"
        role="dialog"
        aria-modal="true"
        aria-label="성가 쉽게 선택하기"
      >
        <div className="hymn-modal-header">
          <div>
            <h2 className="custom-modal-title font-serif" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} style={{ color: 'var(--brand-gold)' }} />
              성가 쉽게 고르기 · {activeSlotMeta.label}
            </h2>
            <p className="custom-modal-sub">
              {day ? `${day.liturgicalTitle} 기준 추천` : '전체 카탈로그'} · 번호·제목·주제·성경 구절로 빠르게 검색하고 Enter로 바로 선택할 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label="닫기"
          >
            <X size={15} /> 닫기
          </button>
        </div>

        {/* Slot Tabs */}
        <div className="hymn-modal-slots" role="tablist" aria-label="성가 자리 선택">
          {SLOTS.map((s) => {
            const pickedNo = selectedSongs[s.key];
            const picked = pickedNo ? songMap.get(pickedNo) : null;
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={slot === s.key}
                className={`hymn-slot-tab ${slot === s.key ? 'active' : ''}`}
                onClick={() => {
                  setSlot(s.key);
                  setQuery('');
                  window.setTimeout(() => searchInputRef.current?.focus(), 20);
                }}
              >
                <span className="hymn-slot-tab-label">
                  {s.label}
                  {s.optional ? ' (선택)' : ''}
                </span>
                <span className="hymn-slot-tab-song">
                  {picked ? `${picked.songNo}. ${picked.title}` : '미선택'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Filters */}
        <div className="hymn-modal-toolbar">
          <div className="hymn-modal-search-row">
            <div className="film-search-wrap" style={{ flex: 1 }}>
              <Search size={16} className="film-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                className="input"
                style={{ paddingLeft: 36, paddingRight: 34, fontSize: 14 }}
                placeholder="곡 번호, 제목, 주제, 성경 구절 검색 (예: 266, 기다립니다, 이사야)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredSongs.items.length > 0) {
                    e.preventDefault();
                    handlePick(filteredSongs.items[0].songNo);
                  }
                }}
              />
              {query && (
                <button
                  type="button"
                  className="film-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="검색어 지우기"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <select
              className="select"
              style={{ width: 120, flexShrink: 0 }}
              aria-label="정렬 기준"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
            >
              <option value="recommended">추천순</option>
              <option value="number">번호순</option>
              <option value="title">제목순</option>
            </select>
          </div>

          <div className="chip-row">
            {(
              [
                { key: 'recommended', label: '오늘의 추천' },
                { key: 'all', label: `전체 (${songs.length})` },
                { key: 'parish', label: '청년회 애창곡' },
                ...(day
                  ? [
                      {
                        key: `season:${day.season}` as FilterMode,
                        label: SEASON_LABELS[day.season],
                      },
                    ]
                  : []),
                { key: 'marian', label: '성모성가' },
                ...(day?.season !== 'advent' ? [{ key: 'season:advent' as FilterMode, label: '대림' }] : []),
                ...(day?.season !== 'lent' ? [{ key: 'season:lent' as FilterMode, label: '사순' }] : []),
                ...(day?.season !== 'easter' ? [{ key: 'season:easter' as FilterMode, label: '부활' }] : []),
                ...(day?.season !== 'christmas' ? [{ key: 'season:christmas' as FilterMode, label: '성탄' }] : []),
              ] as Array<{ key: FilterMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={`chip ${filterMode === opt.key ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => setFilterMode(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Song List */}
        <div className="hymn-modal-list">
          {filteredSongs.items.length === 0 ? (
            <div style={{ padding: '36px 12px', textAlign: 'center', color: 'var(--text-subtle)' }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                조건에 맞는 성가가 없습니다.
              </div>
              {filterMode !== 'all' && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setFilterMode('all')}
                >
                  전체 곡({songs.length}곡)에서 다시 찾기
                </button>
              )}
            </div>
          ) : (
            filteredSongs.items.map((song) => {
              const active = song.songNo === currentSelectedNo;
              const rec = scoreMap.get(song.songNo);
              const hits = parishCounts.get(song.songNo) ?? 0;
              const warnings = validateSongForSlot(song, day, slot, recentOpts);

              return (
                <button
                  key={song.songNo}
                  type="button"
                  className={`hymn-option-row ${active ? 'active' : ''}`}
                  onClick={() => handlePick(song.songNo)}
                >
                  <div className="hymn-option-num">{song.songNo}</div>

                  <div className="hymn-option-body">
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <span className="hymn-option-title">{song.title}</span>
                      {song.pdfPageStart && (
                        <span className="badge" style={{ fontSize: 11, padding: '1px 7px' }}>
                          p.{song.pdfPageStart + pdfPageOffset}
                        </span>
                      )}
                      {warnings.map((w) => (
                        <span
                          key={w.code}
                          className="badge badge-warn"
                          style={{ fontSize: 11, padding: '1px 7px' }}
                        >
                          {w.message}
                        </span>
                      ))}
                      {song.isMarian && (
                        <span className="badge" style={{ fontSize: 11, padding: '1px 7px' }}>
                          성모성가
                        </span>
                      )}
                      {hits > 0 && (
                        <span className="badge badge-ok" style={{ fontSize: 11, padding: '1px 7px' }}>
                          청년회 {hits}회 선곡
                        </span>
                      )}
                    </div>

                    {((rec?.reasons && rec.reasons.length > 0) || (song.themes && song.themes.length > 0)) && (
                      <div className="chip-row" style={{ gap: 4 }}>
                        {(rec?.reasons ?? []).map((reason) => (
                          <span
                            key={reason}
                            className="badge badge-accent"
                            style={{ fontSize: 11, padding: '1px 7px' }}
                          >
                            {reason}
                          </span>
                        ))}
                        {(song.themes ?? []).slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="badge"
                            style={{ fontSize: 10.5, padding: '1px 6px' }}
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    {song.semanticSummary && (
                      <div className="hymn-option-summary">{song.semanticSummary}</div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'center', flexShrink: 0 }}>
                    {active ? (
                      <span className="badge badge-ok" style={{ padding: '4px 10px', fontSize: 12 }}>
                        <Check size={13} /> 선택됨
                      </span>
                    ) : (
                      <span className="btn btn-sm" style={{ pointerEvents: 'none' }}>
                        선택
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="hymn-modal-footer">
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--text-muted)',
            }}
          >
            <span className="switch-control">
              <input
                type="checkbox"
                className="switch-input"
                checked={continuousMode}
                onChange={(e) => setContinuousMode(e.target.checked)}
              />
              <span className="switch-track" />
            </span>
            연속 선곡 (선택하면 다음 파트로 자동 이동)
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {activeSlotMeta.optional && currentSelectedNo && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ color: '#9f1239' }}
                onClick={() => {
                  onSelectSong(slot, null);
                  onClose();
                }}
              >
                <Trash2 size={13} /> 이 자리 비우기
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={onClose}>
              완료
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
