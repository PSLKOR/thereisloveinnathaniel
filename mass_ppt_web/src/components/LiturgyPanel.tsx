import React from 'react';
import { Calendar, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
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
  onUpdateConfig: (patch: Partial<MassConfigState>) => void;
}

export const LiturgyPanel: React.FC<LiturgyPanelProps> = ({
  bundle,
  day,
  config,
  psalm,
  acclamation,
  savedPlanDates,
  onChangeDate,
  onUpdateConfig,
}) => {
  const rules = resolveLiturgicalRules(day);
  const todayIso = getTodayIso();
  const thisSunday = getUpcomingSundayIso(todayIso);
  const colorMeta = LITURGICAL_COLORS[day?.color ?? 'green'];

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

      {/* 1. 날짜 선택 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={14} /> 미사 날짜 선택
          </span>
          <span className="badge">
            {bundle.fromDate.slice(2)} ~ {bundle.toDate.slice(2)}
          </span>
        </div>

        <input
          type="date"
          className="input"
          min={bundle.fromDate}
          max={bundle.toDate}
          value={config.date}
          onChange={(e) => e.target.value && onChangeDate(e.target.value)}
        />

        <div className="chip-row">
          <button
            className={`chip ${config.date === thisSunday ? 'active' : ''}`}
            onClick={() => onChangeDate(thisSunday)}
          >
            이번 주일
          </button>
          <button
            className={`chip ${config.date === '2026-12-06' ? 'active' : ''}`}
            onClick={() => onChangeDate('2026-12-06')}
          >
            12/6 대림2주일 (PPT원본)
          </button>
          <button
            className={`chip ${config.date === '2027-02-14' ? 'active' : ''}`}
            onClick={() => onChangeDate('2027-02-14')}
          >
            사순1주일
          </button>
          <button
            className={`chip ${config.date === '2027-03-28' ? 'active' : ''}`}
            onClick={() => onChangeDate('2027-03-28')}
          >
            부활대축일
          </button>
          <button
            className={`chip ${config.date === '2027-05-16' ? 'active' : ''}`}
            onClick={() => onChangeDate('2027-05-16')}
          >
            성령강림
          </button>
        </div>

        {savedPlanDates.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#059669', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <CheckCircle2 size={12} /> 저장된 미사 날짜 ({savedPlanDates.length})
            </div>
            <div className="chip-row">
              {savedPlanDates.map((d) => (
                <button
                  key={d}
                  className={`chip ${config.date === d ? 'active' : ''}`}
                  onClick={() => onChangeDate(d)}
                >
                  {d.slice(5)} 저장본
                </button>
              ))}
            </div>
          </div>
        )}

        {day ? (
          <div
            style={{
              background: '#fff',
              border: '1px solid var(--border)',
              borderRadius: 9,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <strong style={{ fontSize: 13.5 }}>{day.liturgicalTitle}</strong>
              <span className="badge badge-accent">
                {SEASON_LABELS[day.season]} · {colorMeta.name}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {formatKoreanDate(day.date)} {day.subtitle ? `· ${day.subtitle}` : ''}
            </div>
            {day.gospel?.citation && (
              <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
                <div>
                  <strong>제1독서</strong>: {day.firstReading?.citation?.replace(/^▥\s*/, '') || '-'}
                </div>
                <div>
                  <strong>복음</strong>: {day.gospel.citation.replace(/^✠\s*/, '')}
                </div>
              </div>
            )}
            {day.extractedThemes && day.extractedThemes.length > 0 && (
              <div className="chip-row" style={{ marginTop: 2 }}>
                {day.extractedThemes.map((t) => (
                  <span key={t} className="badge">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: '#b45309' }}>
            선택한 날짜의 매일미사 데이터가 번들에 없습니다. 아래에서 직접 입력할 수 있습니다.
          </div>
        )}
      </div>

      {/* 2. 전례 시기 자동 규칙 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} /> 전례 자동 규칙
          </span>
          <span className="badge badge-ok">자동 적용 중</span>
        </div>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div>
            <div className="toggle-row-title">대영광송 포함</div>
            <div className="toggle-row-sub">{rules.gloriaReason}</div>
          </div>
          <input
            type="checkbox"
            checked={config.includeGloria}
            onChange={(e) =>
              onUpdateConfig({
                includeGloria: e.target.checked,
                autoGloria: false,
              })
            }
          />
        </label>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div>
            <div className="toggle-row-title">사순 복음 환호송 모드 (알렐루야 생략)</div>
            <div className="toggle-row-sub">{rules.acclamationReason}</div>
          </div>
          <input
            type="checkbox"
            checked={config.isLentAcclamation}
            onChange={(e) =>
              onUpdateConfig({
                isLentAcclamation: e.target.checked,
                autoLentAcclamation: false,
                acclamationOverride: null,
              })
            }
          />
        </label>

        <div className="toggle-row" style={{ flexDirection: 'column', gap: 6 }}>
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between' }}>
            <span className="toggle-row-title">부속가</span>
            <span style={{ fontSize: 11, color: 'var(--text-subtle)' }}>{rules.sequenceReason}</span>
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

        <div className="toggle-row" style={{ flexDirection: 'column', gap: 6 }}>
          <span className="toggle-row-title">신경 선택</span>
          <select
            className="select"
            value={config.creed}
            onChange={(e) => onUpdateConfig({ creed: e.target.value as CreedType })}
          >
            <option value="nicene">니케아-콘스탄티노폴리스 신경 (기본)</option>
            <option value="apostles">사도 신경</option>
          </select>
        </div>

        <div className="toggle-row" style={{ flexDirection: 'column', gap: 8 }}>
          <label
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <div>
              <div className="toggle-row-title">컨텐츠 사이 공백 페이지 삽입</div>
              <div className="toggle-row-sub">
                기도·대기화면·성가·미사곡 사이에 아무것도 안 뜨는 빈 화면 1장 추가
              </div>
            </div>
            <input
              type="checkbox"
              checked={config.insertBlankBetweenContents}
              onChange={(e) =>
                onUpdateConfig({ insertBlankBetweenContents: e.target.checked })
              }
            />
          </label>
          {config.insertBlankBetweenContents && (
            <div className="chip-row" style={{ width: '100%' }}>
              {(['black', 'white'] as BlankSlideColor[]).map((color) => (
                <button
                  key={color}
                  className={`chip ${config.blankSlideColor === color ? 'active' : ''}`}
                  onClick={() => onUpdateConfig({ blankSlideColor: color })}
                >
                  {color === 'black' ? '검정 공백 (화면 꺼짐 · 추천)' : '흰색 공백'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. 화답송 & 복음 환호송 세부 편집 */}
      <div className="section-card">
        <div className="section-card-title">
          <span>화답송 · 복음 환호송 편집</span>
          {(config.psalmOverride || config.acclamationOverride) && (
            <button
              className="btn btn-sm"
              onClick={() =>
                onUpdateConfig({ psalmOverride: null, acclamationOverride: null })
              }
            >
              <RotateCcw size={12} /> 원본 복원
            </button>
          )}
        </div>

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
      </div>
    </>
  );
};
