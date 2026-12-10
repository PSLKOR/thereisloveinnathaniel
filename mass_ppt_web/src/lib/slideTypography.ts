/**
 * 기도문 · 신경 · 부속가 슬라이드 공통 타이포그래피.
 *
 * PPTX 내보내기(pptxExporter)와 웹 미리보기(SlideView)가 같은 값을 쓰도록
 * 한 곳에서 관리한다. 모든 기도문은 기본 본문 크기(28pt)로 통일하고,
 * 상자를 넘칠 때(주로 사용자 커스텀 슬라이드)만 2pt씩 줄인다.
 */

/** 16:9 슬라이드 가로 길이 (13.333in = 960pt) */
export const SLIDE_WIDTH_PT = 960;

export const PRAYER_TYPO = {
  /** 제목 (바탕 굵게) */
  titlePt: 28,
  /** 본문 기본 크기 — 모든 기본 기도문은 이 크기로 들어가도록 분할되어 있음 */
  bodyPt: 28,
  /** 넘칠 때 줄일 수 있는 최소 크기 */
  minBodyPt: 20,
  /** 줄 간격 배수 (글자 크기 × 1.5) */
  lineHeight: 1.5,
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

/** 한 문단이 주어진 크기에서 몇 줄로 줄바꿈되는지 (어절 단위 줄바꿈) 추정 */
export function estimateWrappedRows(line: string, fontPt: number, widthPt = BODY_TEXT_WIDTH_PT): number {
  const words = line.split(/(?<= )/);
  let rows = 1;
  let cur = 0;
  for (const w of words) {
    const ww = [...w].reduce((sum, c) => sum + charEm(c), 0) * fontPt;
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
export function estimateBodyHeightPt(lines: string[], fontPt: number): number {
  const rows = lines.reduce((sum, l) => sum + estimateWrappedRows(l, fontPt), 0);
  const gaps = Math.max(0, lines.length - 1) * PRAYER_TYPO.paraGapPt;
  return rows * fontPt * PRAYER_TYPO.lineHeight + gaps + BODY_V_INSET_PT;
}

/** 본문 상자 높이(pt) */
export function prayerBodyBoxHeightPt(hasFooter: boolean): number {
  return (hasFooter ? PRAYER_TYPO.bodyHWithFooter : PRAYER_TYPO.bodyHNoFooter) * 72;
}

/**
 * 기도문 본문 글자 크기 결정.
 * 기본 28pt, 상자를 넘칠 때만 2pt씩 줄인다(최소 20pt).
 */
export function pickPrayerBodyPt(lines: string[], hasFooter: boolean): number {
  const limit = prayerBodyBoxHeightPt(hasFooter);
  let pt: number = PRAYER_TYPO.bodyPt;
  while (pt > PRAYER_TYPO.minBodyPt && estimateBodyHeightPt(lines, pt) > limit) {
    pt -= 2;
  }
  return pt;
}

/** pt → 미리보기 컨테이너 단위(cqw) */
export function ptToCqw(pt: number): string {
  return `${((pt / SLIDE_WIDTH_PT) * 100).toFixed(3)}cqw`;
}
