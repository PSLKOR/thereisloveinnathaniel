import type {
  DailyMassBundle,
  DailyMassDay,
  LiturgicalColor,
  LiturgicalSeason,
  MassReadingSlot,
  ParsedAcclamation,
  ParsedPsalm,
  SequenceType,
} from '../types/mass';

export const SEASON_LABELS: Record<LiturgicalSeason, string> = {
  advent: '대림 시기',
  christmas: '성탄 시기',
  lent: '사순 시기',
  easter: '부활 시기',
  ordinary: '연중 시기',
};

export const LITURGICAL_COLORS: Record<
  LiturgicalColor,
  { name: string; hex: string; softBg: string; border: string; text: string }
> = {
  violet: {
    name: '자주',
    hex: '#6B4E8A',
    softBg: '#F4EFF9',
    border: '#DFD2EC',
    text: '#543B70',
  },
  white: {
    name: '백색',
    hex: '#B37F2C',
    softBg: '#FDF6E7',
    border: '#EEDAA8',
    text: '#8C611B',
  },
  red: {
    name: '홍색',
    hex: '#AE4448',
    softBg: '#FBF0F0',
    border: '#ECCACA',
    text: '#8D3337',
  },
  green: {
    name: '녹색',
    hex: '#3E6B52',
    softBg: '#EEF5F0',
    border: '#CBE0D2',
    text: '#2E533F',
  },
  rose: {
    name: '장미',
    hex: '#B35977',
    softBg: '#FBF1F5',
    border: '#ECD0DB',
    text: '#8E415B',
  },
};

export function formatKoreanDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${y}년 ${m}월 ${d}일 (${weekdays[dt.getDay()]})`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getUpcomingSundayIso(baseIso = getTodayIso()): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const diff = (7 - dt.getDay()) % 7;
  dt.setDate(dt.getDate() + diff);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function pickInitialDate(bundle: DailyMassBundle): string {
  const upcomingSunday = getUpcomingSundayIso();
  if (bundle.days[upcomingSunday]) return upcomingSunday;
  const today = getTodayIso();
  if (bundle.days[today]) return today;
  const dates = Object.keys(bundle.days).sort();
  return dates[0] ?? '2026-12-06';
}

/**
 * Resolves the active Mass variant for dates with multiple proper Masses
 * (e.g. Christmas Dec 25: 낮 미사 / 밤 미사 / 새벽 미사; Dec 24: 아침 / 전야 미사).
 */
export function resolveMassDayVariant(
  day: DailyMassDay | null,
  variantId?: string | null,
): DailyMassDay | null {
  if (!day || !day.massVariants || day.massVariants.length === 0) return day;
  const chosen =
    (variantId ? day.massVariants.find((v) => v.id === variantId) : undefined) ??
    day.massVariants[0];
  if (!chosen) return day;
  const { id: _id, label: _label, ...fields } = chosen;
  return {
    ...day,
    ...fields,
    date: day.date,
    massVariants: day.massVariants,
  };
}

export interface LiturgicalRuleResult {
  includeGloria: boolean;
  gloriaReason: string;
  isLentAcclamation: boolean;
  acclamationReason: string;
  sequence: SequenceType;
  sequenceReason: string;
}

export function resolveLiturgicalRules(day: DailyMassDay | null): LiturgicalRuleResult {
  if (!day) {
    return {
      includeGloria: true,
      gloriaReason: '기본 주일 미사 기준',
      isLentAcclamation: false,
      acclamationReason: '일반 알렐루야 환호송',
      sequence: 'none',
      sequenceReason: '해당 없음',
    };
  }

  let includeGloria = false;
  let gloriaReason = '평일 미사 기본 생략';

  if (day.rank === 'solemnity' || day.rank === 'feast') {
    includeGloria = true;
    gloriaReason = `${day.rank === 'solemnity' ? '대축일' : '축일'}이므로 대영광송 포함`;
  } else if (day.season === 'advent' || day.season === 'lent') {
    includeGloria = false;
    gloriaReason = `${SEASON_LABELS[day.season]}이므로 대영광송 자동 생략`;
  } else if (day.rank === 'sunday') {
    includeGloria = true;
    gloriaReason = `${SEASON_LABELS[day.season]} 주일이므로 대영광송 포함`;
  }

  const acclamationBody = day.gospelAcclamation?.body ?? '';
  const hasAlleluiaWord = acclamationBody.includes('알렐루야');
  const isLentAcclamation =
    day.season === 'lent' || (acclamationBody.length > 0 && !hasAlleluiaWord);
  const acclamationReason = isLentAcclamation
    ? '사순 시기 — 알렐루야 생략 및 사순 환호송 자동 적용'
    : '알렐루야 악보 + 오늘의 복음 환호송 구절 적용';

  let sequence: SequenceType = 'none';
  let sequenceReason = '일반 주일/평일 (부속가 없음)';
  const title = day.liturgicalTitle;

  if (title.includes('부활 대축일') || title.includes('부활 팔일')) {
    sequence = 'easter';
    sequenceReason = '부활 대축일/팔일 축제 — 파스카 희생제물 자동 포함';
  } else if (title.includes('성령 강림')) {
    sequence = 'pentecost';
    sequenceReason = '성령 강림 대축일 — 오소서 성령님 자동 포함';
  } else if (title.includes('성체 성혈')) {
    sequence = 'corpus_short';
    sequenceReason = '성체 성혈 대축일 — 천사의 빵 자동 포함';
  }

  return {
    includeGloria,
    gloriaReason,
    isLentAcclamation,
    acclamationReason,
    sequence,
    sequenceReason,
  };
}

/**
 * Splits a Korean liturgical verse into balanced lines (~18-28 chars) for big-screen readability.
 */
function wrapLiturgicalVerse(rawText: string, maxChars = 27): string[] {
  const cleaned = rawText
    .replace(/\s+/g, ' ')
    .replace(/◎\s*$/, '')
    .trim();
  if (!cleaned) return [];

  // First split at sentence-ending punctuation while keeping punctuation
  const sentences = cleaned
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const lines: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      lines.push(sentence);
      continue;
    }

    // Try splitting at commas first
    const commaParts = sentence
      .split(/(?<=,)\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const part of commaParts) {
      if (part.length <= maxChars) {
        lines.push(part);
        continue;
      }

      // Word-wrap balanced Korean chunks
      const words = part.split(' ');
      let current = '';
      for (const word of words) {
        if (!current) {
          current = word;
        } else if ((current + ' ' + word).length <= maxChars) {
          current += ' ' + word;
        } else {
          lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
    }
  }

  return lines;
}

export function parseResponsorialPsalm(slot?: MassReadingSlot): ParsedPsalm {
  if (!slot || !slot.body) {
    return {
      citation: '시편',
      refrain: '◎ 주님, 저희에게 자비와 구원을 베풀어 주소서.',
      stanzas: [['○ 화답송 본문을 입력해 주세요. ◎']],
    };
  }

  const citation = slot.citation?.trim() || '';
  const body = slot.body.replace(/\s+/g, ' ').trim();

  // Split around ○ markers
  const parts = body.split('○').map((p) => p.trim()).filter(Boolean);

  let refrain = '';
  const stanzaRawList: string[] = [];

  if (parts.length > 0 && parts[0].startsWith('◎')) {
    refrain = parts[0].trim();
    stanzaRawList.push(...parts.slice(1));
  } else if (parts.length > 0) {
    // Fallback if refrain doesn't start with ◎
    refrain = `◎ ${parts[0]}`;
    stanzaRawList.push(...parts.slice(1));
  }

  const stanzas: string[][] = stanzaRawList.map((raw) => {
    const wrapped = wrapLiturgicalVerse(raw, 26);
    if (wrapped.length === 0) return ['○ ... ◎'];
    wrapped[0] = `○ ${wrapped[0]}`;
    for (let i = 1; i < wrapped.length; i++) {
      wrapped[i] = `   ${wrapped[i]}`;
    }
    wrapped[wrapped.length - 1] = `${wrapped[wrapped.length - 1]} ◎`;
    return wrapped;
  });

  if (stanzas.length === 0) {
    stanzas.push(['○ (화답송 절 데이터 없음) ◎']);
  }

  return {
    citation,
    refrain,
    stanzas,
  };
}

export function parseGospelAcclamation(
  slot: MassReadingSlot | undefined,
  isLentMode: boolean,
): ParsedAcclamation {
  const defaultLentRefrain = '◎ 그리스도님, 찬미와 영광 받으소서.';

  if (!slot || !slot.body) {
    return {
      isLentMode,
      refrain: isLentMode ? defaultLentRefrain : '◎ 알렐루야.',
      verseLines: ['○ 오늘의 복음 환호송 구절을 입력해 주세요.'],
      citation: slot?.citation,
    };
  }

  const body = slot.body.replace(/\s+/g, ' ').trim();
  const circleIdx = body.indexOf('○');

  let refrain = isLentMode ? defaultLentRefrain : '◎ 알렐루야.';
  let verseText = body;

  if (circleIdx !== -1) {
    const before = body.slice(0, circleIdx).trim();
    const after = body.slice(circleIdx + 1).trim();

    if (before) {
      const cleanedRefrain = before
        .replace(/^\(/, '')
        .replace(/\)$/, '')
        .trim();
      if (cleanedRefrain) {
        refrain = cleanedRefrain.startsWith('◎') ? cleanedRefrain : `◎ ${cleanedRefrain}`;
      }
    }

    // Remove trailing ◎ 알렐루야. or (◎ ...)
    verseText = after
      .replace(/\(?\s*◎[^)]*\)?\s*$/g, '')
      .trim();
  }

  const wrapped = wrapLiturgicalVerse(verseText, 27);
  const verseLines =
    wrapped.length > 0
      ? wrapped.map((line, idx) => (idx === 0 ? `○ ${line}` : `   ${line}`))
      : [`○ ${verseText}`];

  return {
    isLentMode,
    refrain,
    verseLines,
    citation: slot.citation,
  };
}
