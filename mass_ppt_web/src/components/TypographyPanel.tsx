import React, { useMemo } from 'react';
import { Eye, Minus, Plus, RotateCcw, SlidersHorizontal, Sparkles, Type } from 'lucide-react';
import type { SlideModel, TextTypographyConfig } from '../types/mass';
import {
  DEFAULT_TYPOGRAPHY,
  TYPOGRAPHY_LIMITS,
  TYPOGRAPHY_PRESETS,
  estimateBodyHeightPt,
  normalizeTypography,
  pickPrayerBodyPt,
  prayerBodyBoxHeightPt,
} from '../lib/slideTypography';

interface TypographyPanelProps {
  typography: TextTypographyConfig;
  slides: SlideModel[];
  currentSlide: SlideModel | null;
  onUpdateTypography: (patch: Partial<TextTypographyConfig>) => void;
  onResetTypography: () => void;
  onJumpToSlide: (slideId: string) => void;
}

interface SliderControlProps {
  label: string;
  hint?: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  hint,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
}) => {
  const roundStep = (v: number) => Math.round(v * 100) / 100;
  const dec = () => onChange(Math.max(min, roundStep(value - step)));
  const inc = () => onChange(Math.min(max, roundStep(value + step)));

  return (
    <div className="typo-control">
      <div className="typo-control-head">
        <div>
          <span className="typo-control-label">{label}</span>
          {hint && <span className="typo-control-hint">{hint}</span>}
        </div>
        <span className="typo-value-pill">{valueLabel}</span>
      </div>
      <div className="typo-slider-row">
        <button
          type="button"
          className="btn-icon typo-step-btn"
          onClick={dec}
          disabled={value <= min}
          title={`${label} 줄이기`}
          aria-label={`${label} 줄이기`}
        >
          <Minus size={13} />
        </button>
        <input
          type="range"
          className="typo-range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
        />
        <button
          type="button"
          className="btn-icon typo-step-btn"
          onClick={inc}
          disabled={value >= max}
          title={`${label} 키우기`}
          aria-label={`${label} 키우기`}
        >
          <Plus size={13} />
        </button>
      </div>
    </div>
  );
};

export const TypographyPanel: React.FC<TypographyPanelProps> = ({
  typography,
  slides,
  currentSlide,
  onUpdateTypography,
  onResetTypography,
  onJumpToSlide,
}) => {
  const typo = useMemo(() => normalizeTypography(typography), [typography]);

  const isTextSlide = (s: SlideModel | null) =>
    Boolean(
      s &&
        (s.kind === 'prayer' ||
          s.kind === 'creed' ||
          s.kind === 'sequence' ||
          (typo.applyToLiturgicalReadings &&
            (s.kind === 'psalm' || s.kind === 'acclamation'))),
    );

  // 현재 덱의 기도문·신경·부속가 슬라이드 적합도 실시간 진단
  const diagnostics = useMemo(() => {
    const prayerSlides = slides.filter(
      (s) => s.kind === 'prayer' || s.kind === 'creed' || s.kind === 'sequence',
    );
    let exactCount = 0;
    let shrunkCount = 0;
    let overflowCount = 0;
    let firstShrunkOrOverflow: SlideModel | null = null;

    for (const s of prayerSlides) {
      const lines = s.lines ?? [];
      const hasFooter = Boolean(s.footerNote);
      const picked = pickPrayerBodyPt(lines, hasFooter, typo);
      const estH = estimateBodyHeightPt(lines, picked, typo);
      const limit = prayerBodyBoxHeightPt(hasFooter);

      if (picked < typo.fontSizePt) {
        shrunkCount += 1;
        if (!firstShrunkOrOverflow) firstShrunkOrOverflow = s;
      } else if (estH > limit) {
        overflowCount += 1;
        if (!firstShrunkOrOverflow) firstShrunkOrOverflow = s;
      } else {
        exactCount += 1;
      }
    }

    const firstPrayer = prayerSlides[0] ?? null;
    return {
      total: prayerSlides.length,
      exactCount,
      shrunkCount,
      overflowCount,
      firstPrayer,
      firstShrunkOrOverflow,
    };
  }, [slides, typo]);

  const isDefault =
    typo.fontSizePt === DEFAULT_TYPOGRAPHY.fontSizePt &&
    typo.lineHeight === DEFAULT_TYPOGRAPHY.lineHeight &&
    typo.letterSpacingPt === DEFAULT_TYPOGRAPHY.letterSpacingPt &&
    typo.paraGapPt === DEFAULT_TYPOGRAPHY.paraGapPt &&
    typo.titleSizePt === DEFAULT_TYPOGRAPHY.titleSizePt &&
    typo.autoFitOverflow === DEFAULT_TYPOGRAPHY.autoFitOverflow &&
    typo.applyToLiturgicalReadings === DEFAULT_TYPOGRAPHY.applyToLiturgicalReadings;

  const lineSpacingPt = Math.round(typo.fontSizePt * typo.lineHeight);
  const letterSpacingLabel =
    typo.letterSpacingPt > 0
      ? `+${typo.letterSpacingPt.toFixed(1)}pt`
      : `${typo.letterSpacingPt.toFixed(1)}pt`;

  return (
    <>
      {/* 현재 슬라이드가 악보/성화면 기도문으로 바로 점프 안내 */}
      {!isTextSlide(currentSlide) && diagnostics.firstPrayer && (
        <div className="typo-preview-hint">
          <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--text-secondary)' }}>
            지금은 <strong>{currentSlide?.label ?? '이미지'}</strong> 슬라이드를 보고 있습니다.
            기도문으로 이동하면 변화를 바로 확인할 수 있습니다.
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => onJumpToSlide(diagnostics.firstPrayer!.id)}
          >
            <Eye size={13} /> 기도문 미리보기로 이동
          </button>
        </div>
      )}

      {/* 1. 빠른 프리셋 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} /> 빠른 프리셋
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onResetTypography}
            disabled={isDefault}
            style={{ padding: '3px 8px', fontSize: 11.5 }}
          >
            <RotateCcw size={12} /> 기본값
          </button>
        </div>

        <div className="typo-preset-grid">
          {TYPOGRAPHY_PRESETS.map((preset) => {
            const active =
              preset.values.fontSizePt === typo.fontSizePt &&
              preset.values.lineHeight === typo.lineHeight &&
              preset.values.letterSpacingPt === typo.letterSpacingPt &&
              preset.values.paraGapPt === typo.paraGapPt &&
              preset.values.titleSizePt === typo.titleSizePt;
            const sampleSize = Math.round(((preset.values.fontSizePt ?? 28) / 28) * 14);
            const sampleTrack = `${((preset.values.letterSpacingPt ?? 0) * 0.45).toFixed(2)}px`;
            return (
              <button
                key={preset.id}
                type="button"
                className={`typo-preset-btn ${active ? 'active' : ''}`}
                onClick={() => onUpdateTypography(preset.values)}
              >
                <span className="typo-preset-name">{preset.label}</span>
                <span
                  className="typo-preset-sample"
                  style={{ fontSize: sampleSize, letterSpacing: sampleTrack }}
                >
                  가나다 아멘
                </span>
                <span className="typo-preset-desc">{preset.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 글자 크기 · 줄간격 · 자간 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Type size={14} /> 글자 크기 · 줄간격 · 자간
          </span>
          <span className="badge badge-accent">PPTX · 미리보기 동시 반영</span>
        </div>

        <SliderControl
          label="글자 크기"
          hint="본문"
          valueLabel={`${typo.fontSizePt}pt`}
          value={typo.fontSizePt}
          min={TYPOGRAPHY_LIMITS.fontSizePt.min}
          max={TYPOGRAPHY_LIMITS.fontSizePt.max}
          step={TYPOGRAPHY_LIMITS.fontSizePt.step}
          onChange={(v) => onUpdateTypography({ fontSizePt: v })}
        />

        <SliderControl
          label="줄 간격"
          hint="행간"
          valueLabel={`${typo.lineHeight.toFixed(2)}배 (${lineSpacingPt}pt)`}
          value={typo.lineHeight}
          min={TYPOGRAPHY_LIMITS.lineHeight.min}
          max={TYPOGRAPHY_LIMITS.lineHeight.max}
          step={TYPOGRAPHY_LIMITS.lineHeight.step}
          onChange={(v) => onUpdateTypography({ lineHeight: v })}
        />

        <SliderControl
          label="자간"
          hint={
            typo.letterSpacingPt < 0
              ? '좁게'
              : typo.letterSpacingPt > 0
                ? '넓게'
                : '표준'
          }
          valueLabel={letterSpacingLabel}
          value={typo.letterSpacingPt}
          min={TYPOGRAPHY_LIMITS.letterSpacingPt.min}
          max={TYPOGRAPHY_LIMITS.letterSpacingPt.max}
          step={TYPOGRAPHY_LIMITS.letterSpacingPt.step}
          onChange={(v) => onUpdateTypography({ letterSpacingPt: v })}
        />
      </div>

      {/* 3. 문단 간격 · 제목 크기 · 적용 옵션 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <SlidersHorizontal size={14} /> 세부 간격 · 적용 범위
          </span>
        </div>

        <SliderControl
          label="문단 간격"
          hint="○ / ● 줄 사이"
          valueLabel={`${typo.paraGapPt}pt`}
          value={typo.paraGapPt}
          min={TYPOGRAPHY_LIMITS.paraGapPt.min}
          max={TYPOGRAPHY_LIMITS.paraGapPt.max}
          step={TYPOGRAPHY_LIMITS.paraGapPt.step}
          onChange={(v) => onUpdateTypography({ paraGapPt: v })}
        />

        <SliderControl
          label="제목 크기"
          hint="상단 <기도문>"
          valueLabel={`${typo.titleSizePt}pt`}
          value={typo.titleSizePt}
          min={TYPOGRAPHY_LIMITS.titleSizePt.min}
          max={TYPOGRAPHY_LIMITS.titleSizePt.max}
          step={TYPOGRAPHY_LIMITS.titleSizePt.step}
          onChange={(v) => onUpdateTypography({ titleSizePt: v })}
        />

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div style={{ minWidth: 0 }}>
            <div className="toggle-row-title">화답송 · 복음 환호송에도 함께 적용</div>
            <div className="toggle-row-sub">
              기도문·신경·부속가 외에 화답송·복음 환호송 글자에도 동일 적용
            </div>
          </div>
          <span className="switch-control">
            <input
              type="checkbox"
              className="switch-input"
              checked={typo.applyToLiturgicalReadings}
              onChange={(e) =>
                onUpdateTypography({ applyToLiturgicalReadings: e.target.checked })
              }
            />
            <span className="switch-track" />
          </span>
        </label>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div style={{ minWidth: 0 }}>
            <div className="toggle-row-title">상자 넘침 시 자동 축소</div>
            <div className="toggle-row-sub">
              글자를 크게 키웠을 때 화면을 벗어나는 장만 자동으로 2pt씩 축소
            </div>
          </div>
          <span className="switch-control">
            <input
              type="checkbox"
              className="switch-input"
              checked={typo.autoFitOverflow}
              onChange={(e) => onUpdateTypography({ autoFitOverflow: e.target.checked })}
            />
            <span className="switch-track" />
          </span>
        </label>
      </div>

      {/* 4. 현재 미사 덱 가독성 진단 */}
      {diagnostics.total > 0 && (
        <div className="section-card">
          <div className="section-card-title">
            <span>현재 미사 기도문 적용 상태</span>
            <span
              className={`badge ${
                diagnostics.overflowCount > 0
                  ? 'badge-warn'
                  : diagnostics.shrunkCount > 0
                    ? 'badge-warn'
                    : 'badge-ok'
              }`}
            >
              {diagnostics.exactCount}/{diagnostics.total}장 {typo.fontSizePt}pt
            </span>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            {diagnostics.overflowCount > 0 ? (
              <>
                현재 크기({typo.fontSizePt}pt)에서{' '}
                <strong style={{ color: '#9c5b0b' }}>
                  {diagnostics.overflowCount}장
                </strong>
                이 하단을 넘칠 수 있습니다. 글자 크기·줄간격을 조금 줄이거나{' '}
                <strong>자동 축소</strong>를 켜세요.
              </>
            ) : diagnostics.shrunkCount > 0 ? (
              <>
                총 {diagnostics.total}장 중{' '}
                <strong>{diagnostics.exactCount}장</strong>은 {typo.fontSizePt}pt 그대로,{' '}
                <strong style={{ color: '#9c5b0b' }}>{diagnostics.shrunkCount}장</strong>은
                잘림 방지를 위해 자동 축소됩니다.
              </>
            ) : (
              <>
                현재 덱의 모든 기도문·신경·부속가 <strong>{diagnostics.total}장</strong>이
                설정하신 <strong>{typo.fontSizePt}pt</strong> 그대로 여유롭게 들어갑니다.
              </>
            )}
          </div>

          {diagnostics.firstShrunkOrOverflow && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => onJumpToSlide(diagnostics.firstShrunkOrOverflow!.id)}
            >
              <Eye size={13} /> 해당 슬라이드 확인 ({diagnostics.firstShrunkOrOverflow.label})
            </button>
          )}
        </div>
      )}
    </>
  );
};
