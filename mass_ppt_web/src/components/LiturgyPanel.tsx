import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  BlankSlideColor,
  CreedType,
  DailyMassBundle,
  DailyMassDay,
  MassConfigState,
  ParsedAcclamation,
  ParsedPsalm,
  SequenceType,
} from '../types/mass';
import {
  formatKoreanDate,
  getTodayIso,
  getUpcomingSundayIso,
  LITURGICAL_COLORS,
  resolveLiturgicalRules,
  SEASON_LABELS,
} from '../lib/liturgyEngine';

interface LiturgyPanelProps {
  bundle: DailyMassBundle;
  day: DailyMassDay | null;
  config: MassConfigState;
  psalm: ParsedPsalm;
  acclamation: ParsedAcclamation;
  savedPlanDates: string[];
  onChangeDate: (date: string) => void;
  onChangeMassVariant: (variantId: string) => void;
  onUpdateConfig: (patch: Partial<MassConfigState>) => void;
}

type DateFilterKey = 'upcoming' | 'advent_christmas' | 'lent_easter' | 'ordinary' | 'saved';

function formatShortKoreanDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${m}/${d} (${weekdays[dt.getDay()]})`;
}

export const LiturgyPanel: React.FC<LiturgyPanelProps> = ({
  bundle,
  day,
  config,
  psalm,
  acclamation,
  savedPlanDates,
  onChangeDate,
  onChangeMassVariant,
  onUpdateConfig,
}) => {
  const rules = resolveLiturgicalRules(day);
  const todayIso = getTodayIso();
  const thisSunday = getUpcomingSundayIso(todayIso);
  const colorMeta = LITURGICAL_COLORS[day?.color ?? 'green'];
  const savedSet = useMemo(() => new Set(savedPlanDates), [savedPlanDates]);

  const [dateFilter, setDateFilter] = useState<DateFilterKey>('upcoming');
  const [sundayPickerOpen, setSundayPickerOpen] = useState(true);
  const [psalmEditorOpen, setPsalmEditorOpen] = useState(false);

  // All Sundays & solemnities available in the bundle (sorted chronologically)
  const majorDays = useMemo(() => {
    return Object.keys(bundle.days)
      .sort()
      .map((date) => bundle.days[date])
      .filter((d) => {
        if (!d) return false;
        const [y, m, dayNum] = d.date.split('-').map(Number);
        const isSunday = new Date(y, m - 1, dayNum).getDay() === 0;
        return isSunday || d.rank === 'solemnity';
      });
  }, [bundle.days]);

  const filteredMajorDays = useMemo(() => {
    if (dateFilter === 'saved') {
      return savedPlanDates
        .slice()
        .sort()
        .map((d) => bundle.days[d])
        .filter((item): item is DailyMassDay => Boolean(item));
    }
    if (dateFilter === 'advent_christmas') {
      return majorDays.filter((d) => d.season === 'advent' || d.season === 'christmas');
    }
    if (dateFilter === 'lent_easter') {
      return majorDays.filter((d) => d.season === 'lent' || d.season === 'easter');
    }
    if (dateFilter === 'ordinary') {
      return majorDays.filter((d) => d.season === 'ordinary');
    }
    // upcoming: show from ~2 weeks ago onward so recent & upcoming Sundays are one click away
    const baseDt = new Date();
    baseDt.setDate(baseDt.getDate() - 21);
    const cutoff = `${baseDt.getFullYear()}-${String(baseDt.getMonth() + 1).padStart(2, '0')}-${String(baseDt.getDate()).padStart(2, '0')}`;
    const upcoming = majorDays.filter((d) => d.date >= cutoff);
    return upcoming.length > 0 ? upcoming : majorDays;
  }, [bundle.days, dateFilter, majorDays, savedPlanDates]);

  const handleStepSunday = (direction: -1 | 1) => {
    if (majorDays.length === 0) return;
    if (direction === -1) {
      const prev = [...majorDays].reverse().find((d) => d.date < config.date);
      if (prev) onChangeDate(prev.date);
    } else {
      const next = majorDays.find((d) => d.date > config.date);
      if (next) onChangeDate(next.date);
    }
  };

  const hasPrevSunday = majorDays.some((d) => d.date < config.date);
  const hasNextSunday = majorDays.some((d) => d.date > config.date);

  const isRuleOverridden = !config.autoGloria || !config.autoLentAcclamation || !config.autoSequence;

  const handleResetAutoRules = () => {
    onUpdateConfig({
      includeGloria: rules.includeGloria,
      autoGloria: true,
      isLentAcclamation: rules.isLentAcclamation,
      autoLentAcclamation: true,
      sequence: rules.sequence,
      autoSequence: true,
      acclamationOverride: null,
    });
  };

  const handlePsalmEdit = (text: string) => {
    const blocks = text
      .split(/\n\s*\n/)
      .map((b) =>
        b
          .split('\n')
          .map((l) => l.trimEnd())
          .filter((l) => l.trim().length > 0),
      )
      .filter((b) => b.length > 0);
    onUpdateConfig({
      psalmOverride: {
        citation: psalm.citation,
        refrain: psalm.refrain,
        stanzas: blocks.length > 0 ? blocks : [['○ ... ◎']],
      },
    });
  };

  const handlePsalmRefrainEdit = (refrain: string) => {
    onUpdateConfig({
      psalmOverride: {
        ...psalm,
        refrain,
      },
    });
  };

  const handleAcclamationEdit = (verseText: string) => {
    onUpdateConfig({
      acclamationOverride: {
        ...acclamation,
        verseLines: verseText.split('\n').filter((l) => l.trim().length > 0),
      },
    });
  };

  const handleAcclamationRefrainEdit = (refrain: string) => {
    onUpdateConfig({
      acclamationOverride: {
        ...acclamation,
        refrain,
      },
    });
  };

  return (
    <>
      {/* 0. Canva 제주 아침 성당 히어로 카드 */}
      <div className="sanctuary-hero">
        <img
          src="./brand/banner-arch.jpg"
          alt="동광성당 나타나엘 청년회"
          className="sanctuary-hero-bg"
        />
        <div className="sanctuary-hero-content">
          <div className="sanctuary-hero-kicker">
            DONGKWANG YOUTH · {day ? SEASON_LABELS[day.season] : '청년미사'}
          </div>
          <div className="sanctuary-hero-title">
            {day?.liturgicalTitle ?? '동광성당 나타나엘 청년미사'}
          </div>
          <div className="sanctuary-hero-sub">
            {formatKoreanDate(config.date)}
          </div>
        </div>
      </div>

      {/* 1. 날짜 선택 + 주일·대축일 목록 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={15} /> 미사 날짜 선택
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChangeDate(thisSunday)}
            disabled={config.date === thisSunday}
          >
            이번 주일
          </button>
        </div>

        {/* 이전/다음 주일 스테퍼 + 직접 날짜 입력 */}
        <div className="date-stepper-row">
          <button
            type="button"
            className="btn date-step-btn"
            disabled={!hasPrevSunday}
            onClick={() => handleStepSunday(-1)}
            title="이전 주일 · 대축일로 이동"
          >
            <ChevronLeft size={14} /> 이전
          </button>
          <input
            type="date"
            className="input"
            aria-label="미사 날짜 직접 선택"
            min={bundle.fromDate}
            max={bundle.toDate}
            value={config.date}
            onChange={(e) => e.target.value && onChangeDate(e.target.value)}
            style={{ flex: 1, fontWeight: 600 }}
          />
          <button
            type="button"
            className="btn date-step-btn"
            disabled={!hasNextSunday}
            onClick={() => handleStepSunday(1)}
            title="다음 주일 · 대축일로 이동"
          >
            다음 <ChevronRight size={14} />
          </button>
        </div>

        {/* 선택된 날짜 전례 요약 카드 */}
        {day ? (
          <div className="liturgy-summary-card">
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div className="liturgy-summary-title">{day.liturgicalTitle}</div>
              <span className="badge badge-accent" style={{ flexShrink: 0 }}>
                <span
                  className="sunday-color-dot"
                  style={{ background: colorMeta.hex, width: 8, height: 8 }}
                />
                {SEASON_LABELS[day.season]} · {colorMeta.name}
              </span>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
              {formatKoreanDate(day.date)} {day.subtitle ? `· ${day.subtitle}` : ''}
            </div>
            {day.massVariants && day.massVariants.length > 1 && (
              <div className="mass-variant-switcher">
                <div className="mass-variant-label">미사 전례 선택 (화답송 · 복음 환호송 자동 전환)</div>
                <div className="mass-variant-group">
                  {day.massVariants.map((variant, idx) => {
                    const activeId = config.massVariantId ?? day.massVariants![0].id;
                    const isActive = variant.id === activeId || (!activeId && idx === 0);
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        className={`mass-variant-btn ${isActive ? 'active' : ''}`}
                        onClick={() => onChangeMassVariant(variant.id)}
                      >
                        {variant.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {day.gospel?.citation && (
              <div className="liturgy-readings">
                <div>
                  <strong>제1독서</strong> · {day.firstReading?.citation?.replace(/^▥\s*/, '') || '-'}
                </div>
                <div>
                  <strong>복음</strong> · {day.gospel.citation.replace(/^✠\s*/, '')}
                </div>
              </div>
            )}
            {day.extractedThemes && day.extractedThemes.length > 0 && (
              <div className="chip-row">
                {day.extractedThemes.map((t) => (
                  <span key={t} className="badge">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              fontSize: 12.5,
              color: '#8a5a0e',
              background: '#fef9ec',
              border: '1px solid #ecd59a',
              borderRadius: 9,
              padding: '8px 10px',
            }}
          >
            선택한 날짜의 매일미사 데이터가 번들에 없습니다. 아래에서 직접 입력할 수 있습니다.
          </div>
        )}

        {/* 주일 · 대축일 빠른 선택 목록 (접기/펼치기) */}
        <div
          style={{
            borderTop: '1px solid var(--border)',
            paddingTop: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <button
            type="button"
            className="section-collapse-btn"
            style={{ fontSize: 13 }}
            onClick={() => setSundayPickerOpen((v) => !v)}
          >
            <span>
              주일 · 대축일 쉽게 고르기 ({majorDays.length}일)
            </span>
            {sundayPickerOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {sundayPickerOpen && (
            <>
              <div className="film-filter-chips">
                {[
                  { key: 'upcoming' as const, label: '다가오는 주일' },
                  { key: 'advent_christmas' as const, label: '대림·성탄' },
                  { key: 'lent_easter' as const, label: '사순·부활' },
                  { key: 'ordinary' as const, label: '연중' },
                  ...(savedPlanDates.length > 0
                    ? [{ key: 'saved' as const, label: `저장됨 (${savedPlanDates.length})` }]
                    : []),
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`film-chip ${dateFilter === opt.key ? 'active' : ''}`}
                    onClick={() => setDateFilter(opt.key)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="sunday-picker-list">
                {filteredMajorDays.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-subtle)', padding: '6px 2px' }}>
                    해당 조건의 날짜가 없습니다.
                  </div>
                ) : (
                  filteredMajorDays.map((item) => {
                    const active = config.date === item.date;
                    const isSaved = savedSet.has(item.date);
                    const cMeta = LITURGICAL_COLORS[item.color ?? 'green'];
                    const isSample = item.date === '2026-12-06';
                    return (
                      <button
                        key={item.date}
                        type="button"
                        className={`sunday-row ${active ? 'active' : ''}`}
                        onClick={() => onChangeDate(item.date)}
                      >
                        <div className="sunday-row-left">
                          <span
                            className="sunday-color-dot"
                            style={{ background: cMeta.hex }}
                            title={`${SEASON_LABELS[item.season]} · ${cMeta.name}`}
                          />
                          <span className="sunday-row-date">
                            {formatShortKoreanDate(item.date)}
                          </span>
                          <span className="sunday-row-title" title={item.liturgicalTitle}>
                            {item.liturgicalTitle}
                          </span>
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                          {isSample && (
                            <span className="badge" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                              원본
                            </span>
                          )}
                          {isSaved && (
                            <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                              <CheckCircle2 size={10} /> 저장
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 2. 전례 시기 자동 규칙 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={15} /> 전례 자동 규칙
          </span>
          {isRuleOverridden ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleResetAutoRules}
            >
              <RotateCcw size={12} /> 자동 복원
            </button>
          ) : (
            <span className="badge badge-ok">자동 적용 중</span>
          )}
        </div>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div style={{ minWidth: 0 }}>
            <div className="toggle-row-title">
              대영광송 포함
              {!config.autoGloria && (
                <span className="badge badge-warn" style={{ marginLeft: 6, fontSize: 10.5, padding: '1px 6px' }}>
                  수동
                </span>
              )}
            </div>
            <div className="toggle-row-sub">{rules.gloriaReason}</div>
          </div>
          <span className="switch-control">
            <input
              type="checkbox"
              className="switch-input"
              checked={config.includeGloria}
              onChange={(e) =>
                onUpdateConfig({
                  includeGloria: e.target.checked,
                  autoGloria: false,
                })
              }
            />
            <span className="switch-track" />
          </span>
        </label>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div style={{ minWidth: 0 }}>
            <div className="toggle-row-title">
              사순 복음 환호송 모드
              {!config.autoLentAcclamation && (
                <span className="badge badge-warn" style={{ marginLeft: 6, fontSize: 10.5, padding: '1px 6px' }}>
                  수동
                </span>
              )}
            </div>
            <div className="toggle-row-sub">{rules.acclamationReason}</div>
          </div>
          <span className="switch-control">
            <input
              type="checkbox"
              className="switch-input"
              checked={config.isLentAcclamation}
              onChange={(e) =>
                onUpdateConfig({
                  isLentAcclamation: e.target.checked,
                  autoLentAcclamation: false,
                  acclamationOverride: null,
                })
              }
            />
            <span className="switch-track" />
          </span>
        </label>

        <div className="toggle-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 7 }}>
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="toggle-row-title">
              부속가
              {!config.autoSequence && (
                <span className="badge badge-warn" style={{ marginLeft: 6, fontSize: 10.5, padding: '1px 6px' }}>
                  수동
                </span>
              )}
            </span>
            <span style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>{rules.sequenceReason}</span>
          </div>
          <select
            className="select"
            value={config.sequence}
            onChange={(e) =>
              onUpdateConfig({
                sequence: e.target.value as SequenceType,
                autoSequence: false,
              })
            }
          >
            <option value="none">부속가 없음</option>
            <option value="easter">파스카 희생제물 (부활 대축일)</option>
            <option value="pentecost">오소서 성령님 (성령 강림)</option>
            <option value="corpus_short">천사의 빵 · 짧은 양식 (성체 성혈)</option>
            <option value="corpus_long">시온아 찬미하여라 · 긴 양식 (성체 성혈)</option>
          </select>
        </div>

        <div className="toggle-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 7 }}>
          <span className="toggle-row-title">신경 선택</span>
          <div className="segmented" role="radiogroup" aria-label="신경 선택">
            {(
              [
                { value: 'nicene', label: '니케아-콘스탄티노폴리스' },
                { value: 'apostles', label: '사도 신경' },
              ] as Array<{ value: CreedType; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={config.creed === opt.value}
                className={`segmented-btn ${config.creed === opt.value ? 'active' : ''}`}
                onClick={() => onUpdateConfig({ creed: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 9 }}>
          <label
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              cursor: 'pointer',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div className="toggle-row-title">컨텐츠 사이 공백 페이지 삽입</div>
              <div className="toggle-row-sub">
                기도·대기화면·성가·미사곡 사이에 빈 화면 1장 추가
              </div>
            </div>
            <span className="switch-control">
              <input
                type="checkbox"
                className="switch-input"
                checked={config.insertBlankBetweenContents}
                onChange={(e) =>
                  onUpdateConfig({ insertBlankBetweenContents: e.target.checked })
                }
              />
              <span className="switch-track" />
            </span>
          </label>
          {config.insertBlankBetweenContents && (
            <div className="segmented" role="radiogroup" aria-label="공백 페이지 색상">
              {(['black', 'white'] as BlankSlideColor[]).map((color) => (
                <button
                  key={color}
                  type="button"
                  role="radio"
                  aria-checked={config.blankSlideColor === color}
                  className={`segmented-btn ${config.blankSlideColor === color ? 'active' : ''}`}
                  onClick={() => onUpdateConfig({ blankSlideColor: color })}
                >
                  {color === 'black' ? '검정 공백 (추천)' : '흰색 공백'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. 화답송 & 복음 환호송 세부 편집 (접이식) */}
      <div className="section-card">
        <button
          type="button"
          className="section-collapse-btn"
          onClick={() => setPsalmEditorOpen((v) => !v)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            화답송 · 복음 환호송 편집
            {(config.psalmOverride || config.acclamationOverride) && (
              <span className="badge badge-warn" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                수정됨
              </span>
            )}
          </span>
          {psalmEditorOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {!psalmEditorOpen && (
          <div style={{ fontSize: 12.5, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <strong>화답송</strong>: {psalm.refrain}
            </div>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <strong>환호송</strong>: {acclamation.refrain}
            </div>
          </div>
        )}

        {psalmEditorOpen && (
          <>
            {(config.psalmOverride || config.acclamationOverride) && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() =>
                  onUpdateConfig({ psalmOverride: null, acclamationOverride: null })
                }
              >
                <RotateCcw size={12} /> 매일미사 원본 복원
              </button>
            )}

            <div>
              <label className="field-label">화답송 후렴 (◎)</label>
              <input
                className="input"
                value={psalm.refrain}
                onChange={(e) => handlePsalmRefrainEdit(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">
                화답송 각 절 (빈 줄로 슬라이드 분할 · 현재 {psalm.stanzas.length}장)
              </label>
              <textarea
                className="textarea"
                rows={6}
                value={psalm.stanzas.map((st) => st.join('\n')).join('\n\n')}
                onChange={(e) => handlePsalmEdit(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">복음 환호송 후렴</label>
              <input
                className="input"
                value={acclamation.refrain}
                onChange={(e) => handleAcclamationRefrainEdit(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">복음 환호송 구절 (○)</label>
              <textarea
                className="textarea"
                rows={3}
                value={acclamation.verseLines.join('\n')}
                onChange={(e) => handleAcclamationEdit(e.target.value)}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
};
