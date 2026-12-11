/**
 * 기도문 · 신경 · 부속가 · 화답송 · 복음 환호송 공통 타이포그래피.
 *
 * PPTX 내보내기(pptxExporter)와 웹 미리보기(SlideView)가 같은 값과 계산식을
 * 쓰도록 한 곳에서 관리한다.
 */
import type { TextTypographyConfig } from '../types/mass';

/** 16:9 슬라이드 가로 길이 (13.333in = 960pt) */
export const SLIDE_WIDTH_PT = 960;

export const PRAYER_TYPO = {
  /** 제목 기본 크기 (바탕 굵게) */
  titlePt: 28,
  /** 본문 기본 크기 — 모든 기본 기도문은 이 크기로 들어가도록 분할되어 있음 */
  bodyPt: 28,
  /** 넘칠 때 줄일 수 있는 최소 크기 */
  minBodyPt: 18,
  /** 줄 간격 배수 (글자 크기 × 1.5) */
  lineHeight: 1.5,
  /** 자간 기본값 (pt) */
  letterSpacingPt: 0,
  /** 문단(○/● 한 줄 단위) 사이 추가 간격 */
  paraGapPt: 6,
  /** 하단 안내문(고개 숙임 등) */
  footerPt: 18,
  /** 본문 상자 (inch) */
  bodyX: 0.75,
  bodyY: 1.3,
  bodyW: 13.333 - 1.5,
  bodyHWithFooter: 5.05,
  bodyHNoFooter: 5.65,
} as const;

export const DEFAULT_TYPOGRAPHY: TextTypographyConfig = {
  fontSizePt: PRAYER_TYPO.bodyPt,
  lineHeight: PRAYER_TYPO.lineHeight,
  letterSpacingPt: PRAYER_TYPO.letterSpacingPt,
  paraGapPt: PRAYER_TYPO.paraGapPt,
  titleSizePt: PRAYER_TYPO.titlePt,
  autoFitOverflow: true,
  applyToLiturgicalReadings: true,
};

export const TYPOGRAPHY_LIMITS = {
  fontSizePt: { min: 20, max: 36, step: 1 },
  lineHeight: { min: 1.1, max: 2.2, step: 0.05 },
  letterSpacingPt: { min: -2, max: 4, step: 0.2 },
  paraGapPt: { min: 0, max: 20, step: 2 },
  titleSizePt: { min: 22, max: 36, step: 1 },
} as const;

export interface TypographyPreset {
  id: string;
  label: string;
  description: string;
  values: Partial<TextTypographyConfig>;
}

export const TYPOGRAPHY_PRESETS: TypographyPreset[] = [
  {
    id: 'default',
    label: '기본 균형',
    description: '28pt · 줄간격 1.50 · 자간 0',
    values: {
      fontSizePt: 28,
      lineHeight: 1.5,
      letterSpacingPt: 0,
      paraGapPt: 6,
      titleSizePt: 28,
    },
  },
  {
    id: 'large',
    label: '크게·시원하게',
    description: '30pt · 줄간격 1.55 · 자간 +0.4',
    values: {
      fontSizePt: 30,
      lineHeight: 1.55,
      letterSpacingPt: 0.4,
      paraGapPt: 8,
      titleSizePt: 30,
    },
  },
  {
    id: 'compact',
    label: '조밀하게',
    description: '25pt · 줄간격 1.35 · 자간 -0.4',
    values: {
      fontSizePt: 25,
      lineHeight: 1.35,
      letterSpacingPt: -0.4,
      paraGapPt: 4,
      titleSizePt: 26,
    },
  },
  {
    id: 'airy',
    label: '넓은 줄·자간',
    description: '27pt · 줄간격 1.65 · 자간 +1.0',
    values: {
      fontSizePt: 27,
      lineHeight: 1.65,
      letterSpacingPt: 1.0,
      paraGapPt: 10,
      titleSizePt: 28,
    },
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function normalizeTypography(
  raw?: Partial<TextTypographyConfig> | null,
): TextTypographyConfig {
  const src = raw ?? {};
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;

  return {
    fontSizePt: Math.round(
      num(
        src.fontSizePt,
        DEFAULT_TYPOGRAPHY.fontSizePt,
        TYPOGRAPHY_LIMITS.fontSizePt.min,
        TYPOGRAPHY_LIMITS.fontSizePt.max,
      ),
    ),
    lineHeight:
      Math.round(
        num(
          src.lineHeight,
          DEFAULT_TYPOGRAPHY.lineHeight,
          TYPOGRAPHY_LIMITS.lineHeight.min,
          TYPOGRAPHY_LIMITS.lineHeight.max,
        ) * 100,
      ) / 100,
    letterSpacingPt:
      Math.round(
        num(
          src.letterSpacingPt,
          DEFAULT_TYPOGRAPHY.letterSpacingPt,
          TYPOGRAPHY_LIMITS.letterSpacingPt.min,
          TYPOGRAPHY_LIMITS.letterSpacingPt.max,
        ) * 10,
      ) / 10,
    paraGapPt: Math.round(
      num(
        src.paraGapPt,
        DEFAULT_TYPOGRAPHY.paraGapPt,
        TYPOGRAPHY_LIMITS.paraGapPt.min,
        TYPOGRAPHY_LIMITS.paraGapPt.max,
      ),
    ),
    titleSizePt: Math.round(
      num(
        src.titleSizePt,
        DEFAULT_TYPOGRAPHY.titleSizePt,
        TYPOGRAPHY_LIMITS.titleSizePt.min,
        TYPOGRAPHY_LIMITS.titleSizePt.max,
      ),
    ),
    autoFitOverflow:
      typeof src.autoFitOverflow === 'boolean'
        ? src.autoFitOverflow
        : DEFAULT_TYPOGRAPHY.autoFitOverflow,
    applyToLiturgicalReadings:
      typeof src.applyToLiturgicalReadings === 'boolean'
        ? src.applyToLiturgicalReadings
        : DEFAULT_TYPOGRAPHY.applyToLiturgicalReadings,
  };
}

/** 본문 텍스트 상자 좌우 기본 여백(0.1in × 2)을 뺀 실제 줄 폭 */
const BODY_TEXT_WIDTH_PT = (PRAYER_TYPO.bodyW - 0.2) * 72;
/** 상하 기본 여백(0.05in × 2) */
const BODY_V_INSET_PT = 0.1 * 72;

/** 글자 하나의 대략적인 폭 (em 단위, 맑은 고딕 굵게 기준 · 보수적으로 추정) */
function charEm(c: string): number {
  if (/[\uac00-\ud7a3\u3131-\u318e]/.test(c)) return 0.96;
  if (c === ' ') return 0.28;
  if (/[○●◎╋“”‘’~]/.test(c)) return 0.96;
  if (/[.,·:;!?()\-'"]/.test(c)) return 0.33;
  return 0.58;
}

/** 한 문단이 주어진 크기·자간에서 몇 줄로 줄바꿈되는지 (어절 단위 줄바꿈) 추정 */
export function estimateWrappedRows(
  line: string,
  fontPt: number,
  widthPt = BODY_TEXT_WIDTH_PT,
  letterSpacingPt = 0,
): number {
  const words = line.split(/(?<= )/);
  let rows = 1;
  let cur = 0;
  for (const w of words) {
    const ww = [...w].reduce(
      (sum, c) => sum + Math.max(2, charEm(c) * fontPt + letterSpacingPt),
      0,
    );
    if (cur > 0 && cur + ww > widthPt) {
      rows += 1;
      cur = ww;
    } else {
      cur += ww;
    }
  }
  return rows;
}

/** 본문 전체 높이(pt) 추정 */
export function estimateBodyHeightPt(
  lines: string[],
  fontPt: number,
  typo: Pick<TextTypographyConfig, 'lineHeight' | 'letterSpacingPt' | 'paraGapPt'> = DEFAULT_TYPOGRAPHY,
): number {
  const rows = lines.reduce(
    (sum, l) => sum + estimateWrappedRows(l, fontPt, BODY_TEXT_WIDTH_PT, typo.letterSpacingPt),
    0,
  );
  const gaps = Math.max(0, lines.length - 1) * typo.paraGapPt;
  return rows * fontPt * typo.lineHeight + gaps + BODY_V_INSET_PT;
}

/** 본문 상자 높이(pt) */
export function prayerBodyBoxHeightPt(hasFooter: boolean): number {
  return (hasFooter ? PRAYER_TYPO.bodyHWithFooter : PRAYER_TYPO.bodyHNoFooter) * 72;
}

/**
 * 기도문 본문 글자 크기 결정.
 * 사용자 지정 크기를 기본으로 쓰고, autoFitOverflow가 켜져 있을 때만
 * 상자를 넘치는 슬라이드를 2pt씩 줄인다(최소 18pt).
 */
export function pickPrayerBodyPt(
  lines: string[],
  hasFooter: boolean,
  typo: TextTypographyConfig = DEFAULT_TYPOGRAPHY,
): number {
  let pt: number = typo.fontSizePt;
  if (!typo.autoFitOverflow) return pt;
  const limit = prayerBodyBoxHeightPt(hasFooter);
  while (pt > PRAYER_TYPO.minBodyPt && estimateBodyHeightPt(lines, pt, typo) > limit) {
    pt -= 2;
  }
  return pt;
}

/** pt → 미리보기 컨테이너 단위(cqw) */
export function ptToCqw(pt: number): string {
  return `${((pt / SLIDE_WIDTH_PT) * 100).toFixed(3)}cqw`;
}
