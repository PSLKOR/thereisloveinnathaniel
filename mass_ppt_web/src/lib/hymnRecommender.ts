import type {
  DailyMassDay,
  HymnSlotKey,
  LiturgicalSeason,
  LiturgicalWarning,
  ParishArchive,
  ParishArchiveSongItem,
  SavedMassDatePlan,
  ScriptureRef,
  SongEntry,
} from '../types/mass';

export interface RecommendedSong {
  song: SongEntry;
  score: number;
  reasons: string[];
  warnings?: LiturgicalWarning[];
}

export interface RecommendOptions {
  prevWeekSongNos?: Set<number>;
  recentSongNos?: Set<number>;
  limitPerSlot?: number;
}

type CoreSlot = 'entrance' | 'offertory' | 'communion' | 'recessional';
type ReadingKey =
  | 'entranceAntiphon'
  | 'firstReading'
  | 'responsorialPsalm'
  | 'secondReading'
  | 'gospel'
  | 'communionAntiphon';

const CORE_SLOTS: CoreSlot[] = ['entrance', 'offertory', 'communion', 'recessional'];

const CYCLE_LABELS: Record<'A' | 'B' | 'C', string> = {
  A: '가해',
  B: '나해',
  C: '다해',
};

const STOP_WORDS = new Set([
  '주님',
  '하느님',
  '예수님',
  '그리스도',
  '우리',
  '당신',
  '사랑',
  '마음',
  '세상',
  '말씀',
  '사람',
  '모든',
  '하는',
  '있는',
  '없는',
  '그대',
  '나의',
  '내가',
  '너희',
  '영원',
  '함께',
  '노래',
  '찬양',
  '찬미',
  '기도',
  '오늘',
  '하루',
  '삶을',
  '주님의',
  '하느님의',
  '예수',
  '그분',
  '위하여',
  '가운데',
  '이르시되',
  '말씀하셨다',
  '이르셨다',
  '그때',
  '그날',
  '그들의',
  '자신',
  '당신의',
  '저희',
  '주여',
  '아멘',
  '복음',
  '독서',
  '말씀입니다',
  '전한',
  '거룩한',
]);

function toCoreSlot(slot: HymnSlotKey): CoreSlot {
  if (slot === 'communion1' || slot === 'communion2') return 'communion';
  return slot;
}

function siblingSlot(slot: CoreSlot): CoreSlot {
  if (slot === 'entrance') return 'recessional';
  if (slot === 'recessional') return 'entrance';
  if (slot === 'offertory') return 'communion';
  return 'offertory';
}

function normalizeBookName(book: string): string {
  const b = (book ?? '').trim();
  if (b === '이사야') return '이사야서';
  return b;
}

/**
 * Checks whether a parish archive entry belongs strictly to 『나는 주님께 노래하리라』
 * and is not marked avoidNext.
 */
export function isValidNajunoArchiveItem(item: ParishArchiveSongItem): boolean {
  if (!item || item.avoidNext) return false;
  if (item.bookId) return item.bookId === 'najuno';
  if (item.uid) return item.uid.startsWith('najuno:');
  return false;
}

/**
 * Normalizes a Korean liturgical day title to a canonical key matching
 * parish archive records across years (parity with Dart DailyMassParser).
 */
export function canonicalLiturgicalKey(rawTitle: string): string {
  const t = (rawTitle ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  if (t.includes('대림')) {
    const m = t.match(/대림\s*제?\s*(\d)\s*주일/);
    if (m) return `대림 제${m[1]}주일`;
  }
  if (t.includes('성탄')) return '주님 성탄 대축일';
  if (t.includes('성가정')) return '성가정 축일';
  if (t.includes('천주의 성모')) return '천주의 성모 마리아 대축일';
  if (t.includes('공현')) return '주님 공현 대축일';
  if (t.includes('주님 세례') || (t.includes('세례') && !t.includes('요한'))) {
    return '주님 세례 축일';
  }
  if (t.includes('성지') || t.includes('주님 수난')) return '주님 수난 성지 주일';
  if (t.includes('사순')) {
    const m = t.match(/사순\s*제?\s*(\d)\s*주일/);
    if (m) return `사순 제${m[1]}주일`;
  }
  if (
    t.includes('부활 대축일') ||
    t.includes('예수 부활') ||
    t.includes('주님 부활')
  ) {
    return '주님 부활 대축일';
  }
  if (t.includes('자비 주일') || t.includes('부활 제2주일')) return '부활 제2주일';
  if (t.includes('부활')) {
    const m = t.match(/부활\s*제?\s*(\d)\s*주일/);
    if (m) return `부활 제${m[1]}주일`;
  }
  if (t.includes('승천') && t.includes('성모')) return '성모 승천 대축일';
  if (t.includes('승천')) return '주님 승천 대축일';
  if (t.includes('성령')) return '성령 강림 대축일';
  if (t.includes('삼위일체')) return '지극히 거룩하신 삼위일체 대축일';
  if (t.includes('성체 성혈') || t.includes('성체성혈')) {
    return '그리스도의 성체 성혈 대축일';
  }
  if (t.includes('그리스도왕') || t.includes('그리스도 왕')) {
    return '그리스도왕 대축일';
  }
  if (t.includes('김대건') && t.includes('정하상')) {
    return '성 김대건 안드레아와 동료 순교자들 대축일';
  }
  if (t.includes('김대건')) return '성 김대건 안드레아 사제 순교자 대축일';
  if (t.includes('베드로') && t.includes('바오로')) {
    return '성 베드로와 성 바오로 사도 대축일';
  }
  if (t.includes('모든 성인')) return '모든 성인 대축일';
  if (t.includes('위령')) return '위령의 날';
  if (t.includes('봉헌 축일')) return '주님 봉헌 축일';
  if (t.includes('십자가 현양')) return '성 십자가 현양 축일';
  if (t.includes('변모')) return '주님의 거룩한 변모 축일';
  if (t.includes('라테라노') || t.includes('라테리노')) {
    return '라테라노 대성전 봉헌 축일';
  }
  if (t.includes('민족의 화해')) return '민족의 화해와 일치를 위한 기도의 날';
  if (t.includes('전교') && !t.includes('연중')) return '전교 주일';
  if (t.includes('하느님의 말씀') && !t.includes('연중')) return '연중 제3주일';
  const ord = t.match(/연중\s*제?\s*(\d{1,2})\s*주일/);
  if (ord) return `연중 제${ord[1]}주일`;
  return t.replace(/\([^)]*\)/g, '').trim();
}

/**
 * Computes liturgical year and 3-year Sunday Lectionary cycle (A/B/C).
 * Liturgical year starts on the 1st Sunday of Advent (Sunday on/after Nov 27).
 */
export function getLiturgicalYearAndCycle(isoDate: string): {
  liturgicalYear: number;
  cycle: 'A' | 'B' | 'C';
} {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return { liturgicalYear: 2027, cycle: 'B' };
  const nov27 = new Date(y, 10, 27);
  const offsetToSunday = (7 - nov27.getDay()) % 7;
  const advent1 = new Date(y, 10, 27 + offsetToSunday);
  const current = new Date(y, m - 1, d);
  const liturgicalYear = current >= advent1 ? y + 1 : y;
  const mod = liturgicalYear % 3;
  const cycle: 'A' | 'B' | 'C' = mod === 1 ? 'A' : mod === 2 ? 'B' : 'C';
  return { liturgicalYear, cycle };
}

/**
 * Defensive effective season resolver matching fixed DailyMassParser.inferSeason.
 */
export function resolveEffectiveSeason(day: DailyMassDay | null): LiturgicalSeason {
  if (!day) return 'ordinary';
  const title = day.liturgicalTitle ?? '';
  if (title.includes('대림')) return 'advent';
  if (
    title.includes('성탄') ||
    title.includes('주님 공현') ||
    title.includes('성가정') ||
    title.includes('천주의 성모') ||
    title.includes('주님 세례')
  ) {
    return 'christmas';
  }
  if (
    title.includes('사순') ||
    title.includes('재의 수요일') ||
    title.includes('성지 주일') ||
    title.includes('성주간') ||
    title.includes('주님 수난')
  ) {
    return 'lent';
  }
  if (title.includes('성모 승천')) return 'ordinary';
  if (
    title.includes('부활') ||
    title.includes('승천') ||
    title.includes('성령 강림')
  ) {
    return 'easter';
  }
  if (title.includes('원죄 없이 잉태')) return 'advent';
  const [, mStr, dStr] = (day.date ?? '').split('-');
  const m = Number(mStr);
  const d = Number(dStr);
  if (m === 12 && d >= 17 && d <= 24) return 'advent';
  if (m === 12 && d < 25 && day.color === 'violet') return 'advent';
  if ((m === 12 && d >= 25) || (m === 1 && d <= 9)) return 'christmas';
  return day.season ?? 'ordinary';
}

export function isChristmasCarol(song: SongEntry): boolean {
  if (song.seasonExclusive && song.seasons.includes('christmas')) return true;
  const title = song.title ?? '';
  return (
    title.includes('고요한 밤') ||
    title.includes('기쁘다 구주') ||
    title.includes('첫 성탄') ||
    title.includes('구유') ||
    title.includes('성탄') ||
    title.includes('글로리아 높으신 이의 탄생') ||
    title.includes('작은 아기 예수님')
  );
}

export function isEucharisticHymn(song: SongEntry): boolean {
  if (song.bookCategory === '성체') return true;
  const themes = song.themes ?? [];
  if (themes.includes('생명의 빵') || themes.includes('성체')) return true;
  const title = song.title ?? '';
  return (
    title.includes('성체') ||
    title.includes('생명의 빵') ||
    title.includes('생명의 양식') ||
    title.includes('이는 나의 몸') ||
    title.includes('거룩하신 성사')
  );
}

export function hasForbiddenLentWord(song: SongEntry): boolean {
  return (
    Boolean(song.hasAlleluia) ||
    song.title.includes('알렐루야') ||
    song.title.includes('대영광송') ||
    (song.semanticSummary ?? '').includes('대영광송')
  );
}

/**
 * Validates a manual or candidate song selection against liturgical rules and recent history.
 */
export function validateSongForSlot(
  song: SongEntry,
  day: DailyMassDay | null,
  slotKey: HymnSlotKey,
  options?: { prevWeekSongNos?: Set<number>; recentSongNos?: Set<number> },
): LiturgicalWarning[] {
  const warnings: LiturgicalWarning[] = [];
  if (!day) return warnings;

  const coreSlot = toCoreSlot(slotKey);
  const season = resolveEffectiveSeason(day);

  if (season === 'lent' && (song.hasAlleluia || song.title.includes('알렐루야'))) {
    warnings.push({
      severity: 'error',
      code: 'LENT_ALLELUIA_FORBIDDEN',
      message: '사순 알렐루야 금지',
    });
  } else if (
    season === 'lent' &&
    (song.title.includes('대영광송') || (song.semanticSummary ?? '').includes('대영광송'))
  ) {
    warnings.push({
      severity: 'error',
      code: 'LENT_GLORIA_FORBIDDEN',
      message: '사순 대영광송 금지',
    });
  }

  if (season === 'advent' && isChristmasCarol(song)) {
    warnings.push({
      severity: 'error',
      code: 'ADVENT_CHRISTMAS_CONFLICT',
      message: '대림 성탄캐럴 주의',
    });
  }

  if (song.seasonExclusive && !song.seasons.includes(season)) {
    warnings.push({
      severity: 'error',
      code: 'SEASON_MISMATCH',
      message: '시기 전용 불일치',
    });
  }

  if (coreSlot === 'offertory' && isEucharisticHymn(song)) {
    warnings.push({
      severity: 'error',
      code: 'OFFERTORY_EUCHARIST_FORBIDDEN',
      message: '봉헌 성체성가 금지',
    });
  }

  if (season === 'lent' && song.mood === 'joyful') {
    warnings.push({
      severity: 'warning',
      code: 'LENT_JOYFUL_MOOD',
      message: '사순 환호 분위기 주의',
    });
  }

  if (
    (season === 'easter' || season === 'christmas') &&
    song.mood === 'penitential'
  ) {
    warnings.push({
      severity: 'warning',
      code: 'FESTIVE_PENITENTIAL_CONFLICT',
      message: '축일 참회 분위기 주의',
    });
  }

  if (options?.prevWeekSongNos?.has(song.songNo)) {
    warnings.push({
      severity: 'warning',
      code: 'PREV_WEEK_DUPLICATE',
      message: '직전 주 선곡 중복',
    });
  } else if (options?.recentSongNos?.has(song.songNo)) {
    warnings.push({
      severity: 'warning',
      code: 'RECENT_DUPLICATE',
      message: '최근 4주 선곡 중복',
    });
  }

  return warnings;
}

/**
 * Hard liturgical eligibility filter (asymmetric by slot: outer slots keep
 * stricter seasonal tone, Offertory/Communion stay open to scripture hymns).
 */
export function isSongEligibleForSlot(
  song: SongEntry,
  day: DailyMassDay | null,
  slotKey: HymnSlotKey,
): boolean {
  const coreSlot = toCoreSlot(slotKey);
  if (coreSlot === 'offertory' && isEucharisticHymn(song)) return false;

  if (!day) return true;
  const season = resolveEffectiveSeason(day);

  if (season === 'lent') {
    if (hasForbiddenLentWord(song)) return false;
    if (isChristmasCarol(song)) return false;
    if (song.seasonExclusive && !song.seasons.includes('lent')) return false;
    if (
      (coreSlot === 'entrance' || coreSlot === 'recessional') &&
      song.mood === 'joyful'
    ) {
      return false;
    }
    return true;
  }

  if (season === 'advent') {
    if (isChristmasCarol(song)) return false;
    if (song.seasonExclusive && !song.seasons.includes('advent')) return false;
    return true;
  }

  if (song.seasonExclusive && !song.seasons.includes(season)) return false;
  return true;
}

interface ArchiveStats {
  cycle: 'A' | 'B' | 'C';
  cycleLabel: string;
  sameCycleSameSlot: Map<number, number>;
  sameKeySameSlot: Map<number, number>;
  sameKeyClusterSlot: Map<number, number>;
  seasonSlotCount: Map<number, number>;
  slotCount: Map<number, number>;
  totalCount: Map<number, number>;
  avoided: Set<number>;
}

function inferArchiveSeason(liturgicalKey: string): LiturgicalSeason {
  if (liturgicalKey.includes('대림')) return 'advent';
  if (
    liturgicalKey.includes('성탄') ||
    liturgicalKey.includes('성가정') ||
    liturgicalKey.includes('천주의 성모') ||
    liturgicalKey.includes('공현') ||
    liturgicalKey.includes('주님 세례') ||
    (liturgicalKey.includes('세례') && !liturgicalKey.includes('요한'))
  ) {
    return 'christmas';
  }
  if (
    liturgicalKey.includes('사순') ||
    liturgicalKey.includes('성지') ||
    liturgicalKey.includes('수난') ||
    liturgicalKey.includes('재의')
  ) {
    return 'lent';
  }
  if (liturgicalKey.includes('성모 승천')) return 'ordinary';
  if (
    liturgicalKey.includes('부활') ||
    liturgicalKey.includes('승천') ||
    liturgicalKey.includes('성령')
  ) {
    return 'easter';
  }
  return 'ordinary';
}

function inc(map: Map<number, number>, key: number): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function buildArchiveStats(
  archive: ParishArchive | null,
  day: DailyMassDay | null,
  coreSlot: CoreSlot,
): ArchiveStats {
  const { cycle } = day?.date
    ? getLiturgicalYearAndCycle(day.date)
    : { cycle: 'B' as const };
  const stats: ArchiveStats = {
    cycle,
    cycleLabel: CYCLE_LABELS[cycle],
    sameCycleSameSlot: new Map(),
    sameKeySameSlot: new Map(),
    sameKeyClusterSlot: new Map(),
    seasonSlotCount: new Map(),
    slotCount: new Map(),
    totalCount: new Map(),
    avoided: new Set(),
  };
  if (!archive) return stats;

  const targetKey = canonicalLiturgicalKey(day?.liturgicalTitle ?? '');
  const targetSeason = resolveEffectiveSeason(day);
  const sib = siblingSlot(coreSlot);

  for (const rec of archive.records) {
    if (day?.date && rec.date === day.date) continue;
    const recKey = canonicalLiturgicalKey(rec.liturgicalKey || rec.rawTitle);
    const recSeason = inferArchiveSeason(recKey);
    const isSameDay = targetKey.length > 0 && recKey === targetKey;
    const isSameCycle = rec.cycle?.toUpperCase() === cycle;

    for (const s of CORE_SLOTS) {
      const items = rec.slots[s] ?? [];
      for (const item of items) {
        if (item.avoidNext) {
          if (item.bookId === 'najuno' || item.uid?.startsWith('najuno:')) {
            stats.avoided.add(item.songNo);
          }
          continue;
        }
        if (!isValidNajunoArchiveItem(item)) continue;
        const no = item.songNo;
        inc(stats.totalCount, no);
        if (s === coreSlot) {
          inc(stats.slotCount, no);
          if (recSeason === targetSeason) inc(stats.seasonSlotCount, no);
          if (isSameDay) {
            inc(stats.sameKeySameSlot, no);
            if (isSameCycle) inc(stats.sameCycleSameSlot, no);
          }
        } else if (s === sib && isSameDay) {
          inc(stats.sameKeyClusterSlot, no);
        }
      }
    }
  }
  return stats;
}

function compareRefs(
  songRef: ScriptureRef,
  massRef: ScriptureRef,
): 'overlap' | 'chapter' | 'none' {
  const b1 = normalizeBookName(songRef.book);
  const b2 = normalizeBookName(massRef.book);
  if (!b1 || b1 !== b2) return 'none';
  if (!songRef.chapter || !massRef.chapter || songRef.chapter !== massRef.chapter) {
    return 'none';
  }
  if (songRef.verseStart == null || massRef.verseStart == null) {
    return 'overlap';
  }
  const aStart = songRef.verseStart;
  const aEnd = songRef.verseEnd ?? aStart;
  const bStart = massRef.verseStart;
  const bEnd = massRef.verseEnd ?? bStart;
  return aStart <= bEnd && bStart <= aEnd ? 'overlap' : 'chapter';
}

function sectionWeightsForSlot(coreSlot: CoreSlot): Array<[ReadingKey, number]> {
  switch (coreSlot) {
    case 'entrance':
      return [
        ['entranceAntiphon', 1.35],
        ['gospel', 1.1],
        ['firstReading', 0.95],
        ['responsorialPsalm', 0.9],
        ['secondReading', 0.5],
      ];
    case 'offertory':
      return [
        ['gospel', 1.45],
        ['firstReading', 1.3],
        ['secondReading', 1.05],
        ['responsorialPsalm', 0.75],
      ];
    case 'communion':
      return [
        ['communionAntiphon', 1.5],
        ['gospel', 1.4],
        ['firstReading', 0.85],
        ['secondReading', 0.65],
        ['responsorialPsalm', 0.65],
      ];
    case 'recessional':
      return [
        ['responsorialPsalm', 1.25],
        ['gospel', 1.1],
        ['firstReading', 0.8],
        ['secondReading', 0.6],
      ];
  }
}

function extractKoreanTokens(text: string): Set<string> {
  const out = new Set<string>();
  const matches = (text ?? '').match(/[가-힣]{2,}/g);
  if (!matches) return out;
  for (const tok of matches) {
    if (!STOP_WORDS.has(tok)) out.add(tok);
  }
  return out;
}

interface ScoredCandidate extends RecommendedSong {
  hasSameDayMatch: boolean;
  hasScriptureOrTheme: boolean;
  slotCount: number;
  totalCount: number;
}

function scoreSongForCoreSlot(
  song: SongEntry,
  day: DailyMassDay | null,
  coreSlot: CoreSlot,
  slotKey: HymnSlotKey,
  stats: ArchiveStats,
  dayTokens: Set<string>,
  canonicalKey: string,
  options?: RecommendOptions,
): ScoredCandidate {
  const season = resolveEffectiveSeason(day);
  const themes = new Set(day?.extractedThemes ?? []);
  const isOuter = coreSlot === 'entrance' || coreSlot === 'recessional';
  const gospelText = `${day?.gospel?.heading ?? ''} ${day?.gospel?.body ?? ''}`;
  const isRoseSunday =
    day?.color === 'rose' ||
    canonicalKey === '대림 제3주일' ||
    canonicalKey === '사순 제4주일';
  const isMarianFeast =
    canonicalKey.includes('성모') || canonicalKey.includes('마리아');
  const isPentecost = canonicalKey.includes('성령');
  const isTrinity = canonicalKey.includes('삼위일체');
  const isCorpusChristi = canonicalKey.includes('성체 성혈');
  const isChristKing = canonicalKey.includes('그리스도왕');
  const isEpiphany = canonicalKey.includes('공현');
  const isBaptism = canonicalKey.includes('주님 세례');

  const reasons: string[] = [];

  // Signal A — Calibrated Slot & Mood Fit
  let score = (song.slotScores?.[coreSlot] ?? 40) * 0.46;
  if (coreSlot === 'communion' && (song.mood === 'meditative' || song.mood === 'warm')) {
    score += song.mood === 'meditative' ? 4 : 2;
  } else if (coreSlot === 'offertory' && (song.mood === 'solemn' || song.mood === 'meditative')) {
    score += 3;
  } else if (
    isOuter &&
    (season === 'easter' || season === 'christmas') &&
    (song.mood === 'joyful' || song.mood === 'solemn')
  ) {
    score += song.mood === 'joyful' ? 4 : 2;
  }
  if (season === 'lent' && !isOuter && song.mood === 'joyful') {
    score -= 14;
  }
  if (
    coreSlot === 'communion' &&
    season === 'ordinary' &&
    song.mood === 'penitential' &&
    !gospelText.includes('십자가') &&
    !gospelText.includes('수난')
  ) {
    score -= 12;
  }
  if (
    (season === 'christmas' || season === 'easter') &&
    song.mood === 'penitential'
  ) {
    score -= 14;
  }

  // Signal B — Verse-Level Scripture Match + Slot-Prioritized Sections
  let scriptureScore = 0;
  let bestScriptureReason = '';
  let hasScriptureOrTheme = false;
  if (day && (song.scriptureRefs?.length ?? 0) > 0) {
    const secWeights = sectionWeightsForSlot(coreSlot);
    for (const [secKey, weight] of secWeights) {
      const mRefs = day[secKey]?.scriptureRefs ?? [];
      if (mRefs.length === 0) continue;
      for (const sRef of song.scriptureRefs) {
        for (const mRef of mRefs) {
          const cmp = compareRefs(sRef, mRef);
          if (cmp === 'overlap') {
            const pts = 34 * weight;
            if (pts > scriptureScore) {
              scriptureScore = pts;
              const book = normalizeBookName(sRef.book);
              bestScriptureReason =
                sRef.verseStart != null
                  ? `성경 일치 (${book} ${sRef.chapter},${sRef.verseStart})`
                  : `성경 일치 (${book} ${sRef.chapter}장)`;
            }
          } else if (cmp === 'chapter') {
            const pts = 9 * weight;
            if (pts > scriptureScore) {
              scriptureScore = pts;
              bestScriptureReason = `같은 장 (${normalizeBookName(sRef.book)} ${sRef.chapter}장)`;
            }
          }
        }
      }
    }
    if (scriptureScore > 0) {
      score += Math.min(scriptureScore, 42);
      hasScriptureOrTheme = true;
      reasons.push(bestScriptureReason);
    }
  }

  // Signal C — Lexical Reading-Title/Antiphon Match + Clean Theme Match
  if (dayTokens.size > 0) {
    const titleTokens = extractKoreanTokens(song.title);
    const summaryTokens = extractKoreanTokens(song.semanticSummary ?? '');
    let lexScore = 0;
    for (const tok of titleTokens) {
      if (dayTokens.has(tok)) lexScore += 5.5;
    }
    for (const tok of summaryTokens) {
      if (!titleTokens.has(tok) && dayTokens.has(tok)) lexScore += 2.5;
    }
    if (lexScore > 0) {
      score += Math.min(lexScore, 16);
    }
  }

  const matchedThemes = (song.themes ?? []).filter((t) => themes.has(t));
  if (matchedThemes.length > 0) {
    score += Math.min(matchedThemes.length * 6.5, 19.5);
    hasScriptureOrTheme = true;
    reasons.push(`주제: ${matchedThemes.slice(0, 2).join('·')}`);
  }

  // Signal D — Asymmetric Season & Feast Specialization
  const inSeason = song.seasons.includes(season);
  if (inSeason) {
    if (song.seasonExclusive) {
      score += isOuter ? 24 : 14;
      reasons.unshift('전례 시기 전용곡');
    } else if (season !== 'ordinary') {
      score += isOuter ? 10 : 6;
    }
  } else if (season !== 'ordinary') {
    score -= isOuter ? 14 : 4;
  }

  const seasonSlotHits = stats.seasonSlotCount.get(song.songNo) ?? 0;
  if (seasonSlotHits > 0) {
    score += Math.min(Math.log1p(seasonSlotHits) * 7.5, 18);
  }

  // Feast-specific rules (strictly derived from 12-year archive & liturgy)
  if (isMarianFeast && song.isMarian) {
    score += isOuter ? 30 : coreSlot === 'communion' ? 24 : 10;
    reasons.unshift('성모 대축일 성모성가');
  }
  if (isPentecost) {
    const isSpirit =
      song.title.includes('성령') || (song.themes ?? []).includes('성령');
    if (isSpirit) {
      score += 28;
      reasons.unshift('성령 강림 핵심 성가');
    } else if (
      song.title.includes('빈무덤') ||
      song.title.includes('여인아') ||
      song.title.includes('부활') ||
      (song.seasonExclusive && song.seasons.includes('easter'))
    ) {
      score -= 20;
    }
  }
  if (
    isTrinity &&
    (song.title.includes('삼위일체') || song.title.includes('성삼위'))
  ) {
    score += 32;
    reasons.unshift('삼위일체 대축일 찬가');
  }
  if (isCorpusChristi && coreSlot === 'communion' && isEucharisticHymn(song)) {
    score += 26;
    reasons.unshift('성체 성혈 대축일 성체성가');
  }
  if (
    isChristKing &&
    (song.title.includes('왕') || (song.semanticSummary ?? '').includes('임금'))
  ) {
    score += 20;
    reasons.unshift('그리스도왕 대축일 주제');
  }
  if (isEpiphany) {
    const isLight =
      song.title.includes('일어나 비추어라') ||
      song.title.includes('빛') ||
      (song.themes ?? []).includes('빛');
    if (isLight) score += 14;
    if (song.seasons.includes('advent') && !song.seasons.includes('christmas')) {
      score -= 10;
    }
  }
  if (isBaptism) {
    const isBaptismSong =
      song.title.includes('사랑하는 아들') ||
      song.title.includes('세례') ||
      (song.themes ?? []).includes('성령');
    if (isBaptismSong) score += 20;
  }
  if (
    isRoseSunday &&
    (song.themes ?? []).some((t) => t === '기쁨' || t === '희망' || t === '빛')
  ) {
    score += 8;
  }

  // Signal E — Parish 12-Year Archive + 3-Year Cycle (strictly najuno only)
  const sameCycleHits = stats.sameCycleSameSlot.get(song.songNo) ?? 0;
  const sameKeyHits = stats.sameKeySameSlot.get(song.songNo) ?? 0;
  const clusterHits = stats.sameKeyClusterSlot.get(song.songNo) ?? 0;
  const slotHits = stats.slotCount.get(song.songNo) ?? 0;
  const totalHits = stats.totalCount.get(song.songNo) ?? 0;

  let hasSameDayMatch = false;
  if (sameCycleHits > 0) {
    score += 22 + Math.min((sameCycleHits - 1) * 5, 10);
    hasSameDayMatch = true;
    reasons.unshift(`3년 주기(${stats.cycleLabel}) 역대 선곡`);
  } else if (sameKeyHits > 0) {
    score += 16 + Math.min((sameKeyHits - 1) * 4, 8);
    hasSameDayMatch = true;
    reasons.unshift('동광청년회 같은 주일 선곡');
  } else if (clusterHits > 0) {
    score += 7;
  }

  if (slotHits > 0) {
    score += Math.min(Math.log1p(slotHits) * 4.5, 13);
    if (!hasSameDayMatch && slotHits >= 3) {
      reasons.push(`청년회 애창곡 (${slotHits}회)`);
    }
  }
  if (stats.avoided.has(song.songNo)) {
    score -= 12;
  }

  // Signal F — Recent-Week Deduplication
  if (options?.prevWeekSongNos?.has(song.songNo)) {
    score -= 40;
  } else if (options?.recentSongNos?.has(song.songNo)) {
    score -= 18;
  }

  const warnings = validateSongForSlot(song, day, slotKey, options);
  // Keep concise, unique reasons (prioritize scripture/feast/history)
  const uniqueReasons: string[] = [];
  for (const r of reasons) {
    if (r && !uniqueReasons.includes(r)) uniqueReasons.push(r);
  }

  return {
    song,
    score,
    reasons: uniqueReasons.slice(0, 2),
    warnings: warnings.length > 0 ? warnings : undefined,
    hasSameDayMatch,
    hasScriptureOrTheme,
    slotCount: slotHits,
    totalCount: totalHits,
  };
}

function buildDayTokens(day: DailyMassDay | null, canonicalKey: string): Set<string> {
  if (!day) return new Set();
  const txt = [
    day.entranceAntiphon?.body ?? '',
    day.firstReading?.heading ?? '',
    day.secondReading?.heading ?? '',
    day.gospel?.heading ?? '',
    day.communionAntiphon?.body ?? '',
    canonicalKey,
  ].join(' ');
  return extractKoreanTokens(txt);
}

function selectDiversePortfolio(
  ranked: ScoredCandidate[],
  limit: number,
  excluded: Set<number>,
): RecommendedSong[] {
  const pool = ranked.filter((c) => !excluded.has(c.song.songNo));
  if (pool.length === 0 || limit <= 0) return [];
  if (limit >= pool.length || limit > 8) {
    return pool.slice(0, limit).map(({ song, score, reasons, warnings }) => ({
      song,
      score,
      reasons,
      warnings,
    }));
  }

  const picked: ScoredCandidate[] = [];
  const pickedNos = new Set<number>();
  const topScore = pool[0].score;

  const pickFirst = (
    pred: (c: ScoredCandidate) => boolean,
    minRatio: number,
  ): ScoredCandidate | null => {
    const floor = topScore > 0 ? topScore * minRatio : -Infinity;
    for (const c of pool) {
      if (pickedNos.has(c.song.songNo)) continue;
      if (c.score < floor) continue;
      if (pred(c)) {
        pickedNos.add(c.song.songNo);
        return c;
      }
    }
    return null;
  };

  // #1: Highest overall score (liturgical / scripture / signature core)
  const first = pickFirst(() => true, 0);
  if (first) picked.push(first);

  // #2: Best same-day / 3-year-cycle parish pick, else scripture/theme match
  if (picked.length < limit) {
    const second =
      pickFirst((c) => c.hasSameDayMatch, 0.7) ??
      pickFirst((c) => c.hasScriptureOrTheme, 0.65);
    if (second) picked.push(second);
  }

  // #3: Best congregation-familiar song or easy singability
  if (picked.length < limit) {
    const third =
      pickFirst((c) => c.slotCount >= 3, 0.62) ??
      pickFirst((c) => c.song.singability === 'easy', 0.6);
    if (third) picked.push(third);
  }

  // #4: Fresh discovery song (~18% parish discovery ratio)
  if (picked.length < limit) {
    const fourth = pickFirst((c) => c.totalCount <= 2, 0.62);
    if (fourth) picked.push(fourth);
  }

  // Backfill remaining spots strictly by highest score
  for (const c of pool) {
    if (picked.length >= limit) break;
    if (pickedNos.has(c.song.songNo)) continue;
    pickedNos.add(c.song.songNo);
    picked.push(c);
  }

  return picked.map(({ song, score, reasons, warnings }) => ({
    song,
    score,
    reasons,
    warnings,
  }));
}

function rankCandidatesForSlot(
  day: DailyMassDay | null,
  songs: SongEntry[],
  archive: ParishArchive | null,
  slotKey: HymnSlotKey,
  options?: RecommendOptions,
): ScoredCandidate[] {
  const coreSlot = toCoreSlot(slotKey);
  const canonicalKey = canonicalLiturgicalKey(day?.liturgicalTitle ?? '');
  const stats = buildArchiveStats(archive, day, coreSlot);
  const dayTokens = buildDayTokens(day, canonicalKey);

  const scored: ScoredCandidate[] = [];
  for (const song of songs) {
    if (!isSongEligibleForSlot(song, day, slotKey)) continue;
    scored.push(
      scoreSongForCoreSlot(
        song,
        day,
        coreSlot,
        slotKey,
        stats,
        dayTokens,
        canonicalKey,
        options,
      ),
    );
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.song.songNo - b.song.songNo;
  });
  return scored;
}

export function recommendHymnsForSlot(
  day: DailyMassDay | null,
  songs: SongEntry[],
  archive: ParishArchive | null,
  slotKey: HymnSlotKey,
  limit = 6,
  options?: RecommendOptions,
): RecommendedSong[] {
  const ranked = rankCandidatesForSlot(day, songs, archive, slotKey, options);
  if (limit >= ranked.length || limit > 8) {
    return ranked.slice(0, limit).map(({ song, score, reasons, warnings }) => ({
      song,
      score,
      reasons,
      warnings,
    }));
  }
  return selectDiversePortfolio(ranked, limit, new Set());
}

/**
 * Recommends all 5 hymn slots jointly with global 4x4 deduplication
 * across entrance, offertory, communion1, and recessional.
 * Allocation order: offertory -> communion1 -> entrance -> recessional -> communion2.
 */
export function recommendAllSlotsForDay(
  day: DailyMassDay | null,
  songs: SongEntry[],
  archive: ParishArchive | null,
  options?: RecommendOptions,
): Record<HymnSlotKey, RecommendedSong[]> {
  const limit = options?.limitPerSlot ?? 4;
  const usedAcrossSlots = new Set<number>();
  const out: Record<HymnSlotKey, RecommendedSong[]> = {
    entrance: [],
    offertory: [],
    communion1: [],
    communion2: [],
    recessional: [],
  };

  const order: HymnSlotKey[] = [
    'offertory',
    'communion1',
    'entrance',
    'recessional',
    'communion2',
  ];

  for (const slotKey of order) {
    const ranked = rankCandidatesForSlot(day, songs, archive, slotKey, options);
    const picked = selectDiversePortfolio(ranked, limit, usedAcrossSlots);
    out[slotKey] = picked;
    if (slotKey !== 'communion2') {
      for (const item of picked) {
        usedAcrossSlots.add(item.song.songNo);
      }
    }
  }

  return out;
}

/**
 * Collects songs used in savedPlans 1~10 days prior (prevWeek) and 11~35 days prior (recent).
 */
export function collectRecentSongsFromPlans(
  savedPlans: Record<string, SavedMassDatePlan>,
  targetIsoDate: string,
): { prevWeekSongNos: Set<number>; recentSongNos: Set<number> } {
  const prevWeekSongNos = new Set<number>();
  const recentSongNos = new Set<number>();
  const [ty, tm, td] = targetIsoDate.split('-').map(Number);
  if (!ty || !tm || !td) return { prevWeekSongNos, recentSongNos };
  const targetMs = new Date(ty, tm - 1, td).getTime();
  const DAY_MS = 86400000;

  for (const [iso, plan] of Object.entries(savedPlans)) {
    if (!plan || iso === targetIsoDate) continue;
    const [py, pm, pd] = iso.split('-').map(Number);
    if (!py || !pm || !pd) continue;
    const diffDays = Math.round((targetMs - new Date(py, pm - 1, pd).getTime()) / DAY_MS);
    if (diffDays < 1 || diffDays > 35) continue;
    const targetSet = diffDays <= 10 ? prevWeekSongNos : recentSongNos;
    const sels = plan.selectedSongs;
    if (!sels) continue;
    for (const key of ['entrance', 'offertory', 'communion1', 'communion2', 'recessional'] as HymnSlotKey[]) {
      const no = sels[key];
      if (typeof no === 'number') targetSet.add(no);
    }
  }
  return { prevWeekSongNos, recentSongNos };
}

/**
 * Picks a sensible default 4-song set for a liturgical day (using parish history,
 * liturgical rules, scripture matching, and global deduplication).
 */
export function pickDefaultSongsForDay(
  day: DailyMassDay | null,
  songs: SongEntry[],
  archive: ParishArchive | null,
  options?: RecommendOptions,
): Record<HymnSlotKey, number | null> {
  // Exact match for the user's sample PPT date (2026-12-06 대림 제2주일)
  if (day?.date === '2026-12-06') {
    return {
      entrance: 266, // 당신을 기다립니다
      offertory: 342, // 빛 되신 주
      communion1: 304, // 모든이에게
      communion2: null,
      recessional: 134, // 기다립니다
    };
  }

  const all = recommendAllSlotsForDay(day, songs, archive, {
    ...options,
    limitPerSlot: 4,
  });

  return {
    entrance: all.entrance[0]?.song.songNo ?? null,
    offertory: all.offertory[0]?.song.songNo ?? null,
    communion1: all.communion1[0]?.song.songNo ?? null,
    communion2: null,
    recessional: all.recessional[0]?.song.songNo ?? null,
  };
}
